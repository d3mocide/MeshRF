"""Direct, full-resolution sampling of the elevation GeoTIFFs.

Reads the elevation files at their native resolution (~10 m for NED 1/3")
with bilinear interpolation. (rf-engine used to get terrain through
OpenTopoData as a 16x16 grid per zoom-12 tile, one sample every ~460 m, which
shaved 60-180 m off summits; don't put a coarser grid back in between.)

- Files are indexed once at startup (header only). Any CRS works: points are
  transformed into each file's CRS.
- Reads go through a small per-process block cache (one GDAL dataset handle per
  file, guarded by a lock), so a terrain profile or a 256x256 map tile touches a
  handful of blocks rather than reading per point.
- NODATA and points outside every file are returned as NaN. Callers decide what
  that means; it is never silently turned into 0 m. (In NED, ocean is stored as
  0.0, so NODATA really does mean "no measurement here", e.g. beyond the border.)
"""

import glob
import logging
import math
import os
import threading
from collections import OrderedDict

import numpy as np
import rasterio
from rasterio.warp import transform as warp_transform
from rasterio.warp import transform_bounds
from rasterio.windows import Window

logger = logging.getLogger(__name__)

WGS84 = "EPSG:4326"
DEM_EXTENSIONS = (".tif", ".tiff", ".hgt", ".vrt")


class _DemFile:
    __slots__ = ("path", "crs", "is_wgs84", "inv", "width", "height", "west", "south", "east", "north")

    def __init__(self, path, ds):
        self.path = path
        self.crs = ds.crs
        self.is_wgs84 = ds.crs.to_epsg() == 4326
        self.inv = ~ds.transform
        self.width = ds.width
        self.height = ds.height
        self.west, self.south, self.east, self.north = transform_bounds(ds.crs, WGS84, *ds.bounds)


class DemReader:
    def __init__(self, dem_dir, block_size=256, max_blocks=512):
        self.dem_dir = dem_dir
        self.block = block_size
        self.max_blocks = max_blocks
        self._files = []
        self._handles = {}
        self._blocks = OrderedDict()
        self._lock = threading.Lock()
        self._index()

    @property
    def available(self):
        return bool(self._files)

    @property
    def file_count(self):
        return len(self._files)

    def _index(self):
        if not self.dem_dir or not os.path.isdir(self.dem_dir):
            logger.info(f"DEM directory '{self.dem_dir}' not found.")
            return
        paths = sorted(p for p in glob.glob(os.path.join(self.dem_dir, "**", "*"), recursive=True)
                       if p.lower().endswith(DEM_EXTENSIONS))
        for p in paths:
            try:
                with rasterio.open(p) as ds:
                    if ds.crs is None:
                        logger.warning(f"Skipping DEM file without a CRS: {p}")
                        continue
                    self._files.append(_DemFile(p, ds))
            except rasterio.RasterioIOError as e:
                logger.warning(f"Skipping unreadable DEM file {p}: {e}")
        if self._files:
            w = min(f.west for f in self._files); e = max(f.east for f in self._files)
            s = min(f.south for f in self._files); n = max(f.north for f in self._files)
            logger.warning(f"DEM: {len(self._files)} files from '{self.dem_dir}', "
                           f"covering lat {s:.2f}..{n:.2f}, lon {w:.2f}..{e:.2f}.")

    # -- sampling ---------------------------------------------------------------

    def sample(self, lats, lons):
        """Bilinear elevation at each (lat, lon) in degrees. NaN = no data."""
        lats = np.asarray(lats, dtype=np.float64).ravel()
        lons = np.asarray(lons, dtype=np.float64).ravel()
        out = np.full(lats.shape, np.nan)
        todo = np.ones(lats.shape, dtype=bool)
        if lats.size == 0:
            return out
        # Only files that intersect the query's bounding box.
        q_s, q_n, q_w, q_e = np.nanmin(lats), np.nanmax(lats), np.nanmin(lons), np.nanmax(lons)
        files = [(fi, f) for fi, f in enumerate(self._files)
                 if f.south <= q_n and f.north >= q_s and f.west <= q_e and f.east >= q_w]
        # Pass 1: only points that lie between pixel centres of a file, so they
        # interpolate fully inside it. Pass 2: points in the outer half-pixel
        # rim of a file that no neighbour covered get its edge value.
        for margin in (0.0, 0.5):
            for fi, f in files:
                if not todo.any():
                    return out
                idx = np.nonzero(todo & (lats >= f.south) & (lats <= f.north)
                                 & (lons >= f.west) & (lons <= f.east))[0]
                if idx.size == 0:
                    continue
                if f.is_wgs84:
                    xs, ys = lons[idx], lats[idx]
                else:
                    xs, ys = (np.asarray(v) for v in warp_transform(WGS84, f.crs, lons[idx], lats[idx]))
                a, b, c, d, e, g = f.inv[:6]
                # Fractional pixel index relative to pixel centres.
                cols = a * xs + b * ys + c - 0.5
                rows = d * xs + e * ys + g - 0.5
                inside = ((rows >= -margin) & (rows <= f.height - 1 + margin)
                          & (cols >= -margin) & (cols <= f.width - 1 + margin))
                idx, rows, cols = idx[inside], rows[inside], cols[inside]
                if idx.size == 0:
                    continue
                vals = self._bilinear(fi, f, rows, cols)
                ok = ~np.isnan(vals)
                out[idx[ok]] = vals[ok]
                todo[idx[ok]] = False
        return out

    def _bilinear(self, fi, f, rows, cols):
        rows = np.clip(rows, 0, f.height - 1)
        cols = np.clip(cols, 0, f.width - 1)
        r0 = np.minimum(np.floor(rows).astype(np.int64), max(f.height - 2, 0))
        c0 = np.minimum(np.floor(cols).astype(np.int64), max(f.width - 2, 0))
        fr, fc = rows - r0, cols - c0
        br, bc = r0 // self.block, c0 // self.block
        vals = np.empty(rows.shape)
        keys = br * (f.width // self.block + 2) + bc
        # Group points by block with one sort (a mask per block is O(blocks * n)).
        order = np.argsort(keys, kind="stable")
        bounds = np.flatnonzero(np.diff(keys[order])) + 1
        for sel in np.split(order, bounds):
            b_r, b_c = int(br[sel[0]]), int(bc[sel[0]])
            blk = self._get_block(fi, f, b_r, b_c)
            lr = r0[sel] - b_r * self.block
            lc = c0[sel] - b_c * self.block
            lr1 = np.minimum(lr + 1, blk.shape[0] - 1)
            lc1 = np.minimum(lc + 1, blk.shape[1] - 1)
            a, b = fr[sel], fc[sel]
            vals[sel] = (blk[lr, lc] * (1 - a) * (1 - b) + blk[lr, lc1] * (1 - a) * b
                         + blk[lr1, lc] * a * (1 - b) + blk[lr1, lc1] * a * b)
        return vals  # NaN wherever any of the four pixels is NODATA

    def _get_block(self, fi, f, b_r, b_c):
        """Block of block_size+1 rows/cols, so a pixel and its +1 neighbour always share a block."""
        key = (fi, b_r, b_c)
        with self._lock:
            blk = self._blocks.get(key)
            if blk is not None:
                self._blocks.move_to_end(key)
                return blk
            ds = self._handles.get(fi)
            if ds is None:
                ds = self._handles[fi] = rasterio.open(f.path)
            r_off, c_off = b_r * self.block, b_c * self.block
            win = Window(c_off, r_off, min(self.block + 1, f.width - c_off), min(self.block + 1, f.height - r_off))
            # float32: the source precision (NED is float32), half the memory of float64.
            blk = ds.read(1, window=win, masked=True).astype(np.float32).filled(np.nan)
            self._blocks[key] = blk
            while len(self._blocks) > self.max_blocks:
                self._blocks.popitem(last=False)
            return blk

    def tile_grid(self, x, y, z, size=256):
        """(size, size) elevations at Web Mercator pixel centres of tile z/x/y, north row first."""
        n = 2.0 ** z
        t = (np.arange(size) + 0.5) / size
        lons = (x + t) / n * 360.0 - 180.0
        lats = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + t) / n))))
        lat_grid, lon_grid = np.meshgrid(lats, lons, indexing="ij")
        return self.sample(lat_grid, lon_grid).reshape(size, size)
