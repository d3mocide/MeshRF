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


def default_dem_dir():
    return os.environ.get("DEM_DIR") or os.path.join("/data", os.environ.get("ELEVATION_DATASET", "ned10m"))


def build_tile_manager():
    """TileManager for this process (the API and each scan worker build their own)."""
    dem = DemReader(default_dem_dir())
    if not dem.available:
        logger.error(
            f"No elevation files found in '{dem.dem_dir}'. Every terrain request will fail "
            "until the dataset's GeoTIFF/HGT files are there (./data/opentopodata/<dataset>/ "
            "on the host; see ELEVATION_GUIDE.md)."
        )
    return TileManager(dem)


class TileManager:
    def __init__(self, dem):
        self.dem = dem

    def status(self):
        return {"dir": self.dem.dem_dir, "files": self.dem.file_count}

    def _require_data(self):
        if not self.dem.available:
            raise ElevationUnavailable(
                f"No elevation data is loaded (no GeoTIFF/HGT files in '{self.dem.dem_dir}'). "
                "Put the dataset's files in ./data/opentopodata/<dataset>/ and restart rf-engine."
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
