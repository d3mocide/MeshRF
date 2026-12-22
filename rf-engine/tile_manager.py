import mercantile
import numpy as np
import scipy.ndimage
import logging
import os
import threading
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from collections import OrderedDict

from cache_layer import CacheLayer
from dem import DemReader
from elevation_client import ElevationClient
from errors import ElevationUnavailable
from grid_processor import GridProcessor

logger = logging.getLogger(__name__)


def default_dem_dir():
    return os.environ.get("DEM_DIR") or os.path.join("/data", os.environ.get("ELEVATION_DATASET", "ned10m"))


def build_tile_manager():
    """TileManager for this process.

    Reads the elevation GeoTIFFs in DEM_DIR directly at full resolution. If
    there are none, falls back to OpenTopoData (16x16 samples per zoom-12
    tile, ~460 m spacing), cached in TILE_CACHE_DIR, and says so loudly.
    """
    dem = DemReader(default_dem_dir())
    if not dem.available:
        logger.warning(
            "No elevation files found in DEM_DIR; falling back to OpenTopoData. "
            "Terrain will be sampled every ~460 m, which shaves peaks and ridges "
            "and makes link results unreliable. Mount the DEM files into rf-engine."
        )
        dem = None
    return TileManager(CacheLayer(os.environ.get("TILE_CACHE_DIR", "/app/cache/tiles")), dem=dem)


class TileManager:
    def __init__(self, cache_layer, dem=None):
        self.zoom = 12  # OpenTopoData fallback: 16x16 samples per zoom-12 tile
        self.dem = dem

        self.cache_layer = cache_layer
        self.elevation_client = ElevationClient() # manages its own executor
        
        # Executor for parallel tile retrieval (Cache/API coordination)
        self.tile_executor = ThreadPoolExecutor(max_workers=10, thread_name_prefix='tile_mgr_')
        
        # Request coalescing to prevent thundering herd (LRU-capped to prevent unbounded growth)
        self.tile_locks = OrderedDict()
        self._max_locks = 1000
        self.global_lock = threading.Lock()

    def get_tile_data(self, lat=None, lon=None, tile_x=None, tile_y=None, zoom=None):
        """
        Returns the raw data (elevation grid) for the tile.
        """
        if tile_x is None:
            if lat is None or lon is None:
                raise ValueError("Must provide either lat/lon or tile coordinates")
            tile = mercantile.tile(lon, lat, self.zoom)
            tile_x, tile_y, zoom = tile.x, tile.y, self.zoom
        
        zoom = zoom if zoom is not None else self.zoom
        tile_key = f"tile:{zoom}:{tile_x}:{tile_y}"
        
        # 1. Fast check cache
        data = self.cache_layer.get_tile(tile_key)
        if data:
            return data
            
        # 2. Cache miss - use lock to prevent redundant fetches
        with self.global_lock:
            if tile_key not in self.tile_locks:
                if len(self.tile_locks) >= self._max_locks:
                    self.tile_locks.popitem(last=False)  # Remove oldest
                self.tile_locks[tile_key] = threading.Lock()
            else:
                self.tile_locks.move_to_end(tile_key)  # Mark as recently used
            lock = self.tile_locks[tile_key]
            
        with lock:
            # Double check cache inside lock
            data = self.cache_layer.get_tile(tile_key)
            if data:
                return data
                
            logger.info(f"Cache miss for tile {tile_key}. Fetching from API.")
            data = self.elevation_client.fetch_tile(tile_x, tile_y, zoom)
            if data:
                self.cache_layer.cache_tile(tile_key, data)
        
        return data
    
    def shutdown(self):
        """Shutdown thread pools gracefully."""
        self.tile_executor.shutdown(wait=False)
        self.elevation_client.shutdown()
    
    def __del__(self):
        try:
            self.shutdown()
        except Exception:
            pass

    def get_elevation(self, lat, lon):
        """
        Get elevation for a specific coordinate. 
        Transparently handles caching and fetching tiles.
        """
        return self.get_elevations_batch([(lat, lon)])[0]

    def get_elevation_profile(self, lat1, lon1, lat2, lon2, samples=50):
        """
        Get elevation profile along a path between two points (Batch optimized).
        """
        lats = np.linspace(lat1, lat2, samples)
        lons = np.linspace(lon1, lon2, samples)
        coords = list(zip(lats, lons))
        
        return self.get_elevations_batch(coords)

    def get_interpolated_grid(self, x, y, z, size=256):
        """
        Returns a (size, size) numpy array of elevation data for the tile.
        """
        if self.dem is not None:
            grid = self.dem.tile_grid(x, y, z, size)
            return _fill_from_nearest(grid, f"tile {z}/{x}/{y}")
        data = self.get_tile_data(tile_x=x, tile_y=y, zoom=z)
        return GridProcessor.get_interpolated_grid(data, size)

    def get_elevations_batch(self, coords):
        """
        Efficiently get elevations for a list of (lat, lon) coordinates.
        Raises ElevationUnavailable if any point has no elevation data
        (outside the DEM, a NODATA void, or the elevation service failed):
        a made-up height would give a plausible but wrong link result.
        """
        if not coords:
            return []
        if self.dem is not None:
            lats, lons = np.asarray(coords, dtype=np.float64).T
            elevs = self.dem.sample(lats, lons)
            _raise_if_missing(elevs, coords)
            return elevs.tolist()

        # OpenTopoData fallback: group coordinates by tile, fetch tiles in parallel.
        # 1. Group coordinates by tile
        tile_to_coords = {}
        for lat, lon in coords:
            tile = mercantile.tile(lon, lat, self.zoom)
            tile_key = (tile.x, tile.y, self.zoom)
            if tile_key not in tile_to_coords:
                tile_to_coords[tile_key] = []
            tile_to_coords[tile_key].append((lat, lon))
            
        # 2. Fetch all unique tiles in parallel
        unique_tiles = list(tile_to_coords.keys())
        tile_data_map = {}
        
        def fetch_single_tile(tx, ty, tz):
            data = self.get_tile_data(tile_x=tx, tile_y=ty, zoom=tz)
            return (tx, ty, tz), data

        futures = [self.tile_executor.submit(fetch_single_tile, tx, ty, tz) for tx, ty, tz in unique_tiles]
        
        for future in futures:
            try:
                key, data = future.result(timeout=30)
            except (TimeoutError, Exception) as e:
                raise ElevationUnavailable(f"Elevation service failed: {e}") from e
            tile_data_map[key] = data
            
        # 3. Extract elevations
        results = []
        for lat, lon in coords:
            tile = mercantile.tile(lon, lat, self.zoom)
            tile_key = (tile.x, tile.y, self.zoom)
            data = tile_data_map.get(tile_key)
            
            if not data:
                raise ElevationUnavailable(
                    f"No elevation data for ({lat:.5f}, {lon:.5f}): the elevation service "
                    "returned nothing for its tile."
                )
            results.append(GridProcessor.extract_elevation_from_tile(data, lat, lon, tile))

        return results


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
