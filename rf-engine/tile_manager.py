"""Elevation access for the rest of rf-engine.

Everything terrain-related (link profiles, scans, optimisation, the elevation
endpoints and the Terrain-RGB tiles) goes through TileManager, which samples
the elevation GeoTIFFs at full resolution via dem.DemReader.
"""

import logging
import os

import numpy as np
import scipy.ndimage

from dem import DemReader
from errors import ElevationUnavailable

logger = logging.getLogger(__name__)


DATA_ROOT = "/data"  # ./data on the host, mounted read-only


def dem_dir_candidates(env=os.environ, root=DATA_ROOT):
    """Folders to look for elevation files in, in order.

    DEM_DIR, if set, is the only candidate. Otherwise data/<dataset>/ (2.0
    layout), then data/opentopodata/<dataset>/ (1.x layout, from when files
    were served by the OpenTopoData container) so existing installs keep
    working without moving anything.
    """
    if env.get("DEM_DIR"):
        return [env["DEM_DIR"]]
    dataset = env.get("ELEVATION_DATASET", "ned10m")
    return [os.path.join(root, dataset), os.path.join(root, "opentopodata", dataset)]


def build_tile_manager():
    """TileManager for this process (the API and each scan worker build their own)."""
    candidates = dem_dir_candidates(os.environ, DATA_ROOT)
    for i, path in enumerate(candidates):
        dem = DemReader(path)
        if dem.available:
            if i > 0:
                logger.warning(
                    f"Using elevation files from the 1.x location '{path}'. This keeps working; "
                    f"to use the 2.0 layout, move the folder to '{candidates[0]}'."
                )
            return TileManager(dem)
    logger.error(
        f"No elevation files found in {' or '.join(repr(c) for c in candidates)}. Every terrain "
        "request will fail until the dataset's GeoTIFF/HGT files are in ./data/<dataset>/ "
        "on the host (see ELEVATION_GUIDE.md)."
    )
    return TileManager(DemReader(candidates[0]))


class TileManager:
    def __init__(self, dem):
        self.dem = dem

    def status(self):
        return {"dir": self.dem.dem_dir, "files": self.dem.file_count}

    def _require_data(self):
        if not self.dem.available:
            raise ElevationUnavailable(
                f"No elevation data is loaded (no GeoTIFF/HGT files in '{self.dem.dem_dir}'). "
                "Put the dataset's files in ./data/<dataset>/ and restart rf-engine."
            )

    def get_elevation(self, lat, lon):
        """Elevation in m at one point. Raises ElevationUnavailable if unknown."""
        return self.get_elevations_batch([(lat, lon)])[0]

    def get_elevation_profile(self, lat1, lon1, lat2, lon2, samples=50):
        """Elevations (m) at `samples` evenly spaced points from point 1 to point 2."""
        lats = np.linspace(lat1, lat2, samples)
        lons = np.linspace(lon1, lon2, samples)
        return self.get_elevations_batch(list(zip(lats, lons)))

    def get_elevations_batch(self, coords):
        """Elevations (m) for a list of (lat, lon).

        Raises ElevationUnavailable if any point has no elevation data (outside
        the dataset or in a NODATA void): a made-up height would give a
        plausible but wrong link result.
        """
        if not coords:
            return []
        self._require_data()
        lats, lons = np.asarray(coords, dtype=np.float64).T
        elevs = self.dem.sample(lats, lons)
        _raise_if_missing(elevs, coords)
        return elevs.tolist()

    def sample_elevations(self, lats, lons):
        """Elevations (m) as a numpy array, NaN where there is no data.

        For bulk callers (viewshed) that decide per point what missing data
        means. Everything else should use get_elevations_batch, which raises.
        """
        self._require_data()
        return self.dem.sample(lats, lons)

    def get_interpolated_grid(self, x, y, z, size=256):
        """(size, size) elevations for Web Mercator tile z/x/y, north row first."""
        self._require_data()
        grid = self.dem.tile_grid(x, y, z, size)
        return _fill_from_nearest(grid, f"tile {z}/{x}/{y}")


def _raise_if_missing(elevs, coords):
    missing = np.isnan(elevs)
    if missing.any():
        lat, lon = coords[int(np.argmax(missing))]
        raise ElevationUnavailable(
            f"No elevation data for {int(missing.sum())} of {len(coords)} points "
            f"(first at {lat:.5f}, {lon:.5f}). The location is outside the loaded "
            "elevation dataset or in a NODATA void."
        )


def _fill_from_nearest(grid, label):
    """Fill NaN cells of a map tile from the nearest valid cell.

    Terrain-RGB cannot carry "no data", and the RF coverage tool needs a full
    tile. Raises ElevationUnavailable when the tile has no data at all.
    """
    missing = np.isnan(grid)
    if not missing.any():
        return grid
    if missing.all():
        raise ElevationUnavailable(f"No elevation data in {label}.")
    _, (ri, ci) = scipy.ndimage.distance_transform_edt(missing, return_indices=True)
    logger.warning(f"{label}: filled {int(missing.sum())}/{grid.size} NODATA cells from nearest valid neighbour.")
    return grid[ri, ci]
