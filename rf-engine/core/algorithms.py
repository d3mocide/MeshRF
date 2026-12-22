import numpy as np
import math
import heapq
import logging
import rf_physics
from errors import ElevationUnavailable
from rf_physics import haversine_distance, calculate_path_loss

logger = logging.getLogger(__name__)

_CHUNK_CELLS = 4096  # bounds memory: chunk * samples * 8 bytes per array


def _haversine_m(lat1, lon1, lat2, lon2):
    """rf_physics.haversine_distance, vectorised."""
    phi1, phi2 = np.radians(lat1), np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlmb = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(dlmb / 2) ** 2
    return rf_physics.EARTH_RADIUS_KM * 1000 * 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))


def _viewshed_exact(tile_manager, tx_lat, tx_lon, tx_h, radius_m, rx_h=2.0, freq_mhz=915.0, resolution_m=30, model='bullington', samples=15, k_factor=1.333):
    """
    Calculate viewshed for a single point.
    Returns: (lat_grid, lon_grid, visibility_grid)
    """
    # 1. Define Bounds
    lat_deg_per_m = 1 / 111320.0
    lon_deg_per_m = 1 / (111320.0 * math.cos(math.radians(tx_lat)))
    
    lat_radius = radius_m * lat_deg_per_m
    lon_radius = radius_m * lon_deg_per_m
    
    min_lat, max_lat = tx_lat - lat_radius, tx_lat + lat_radius
    min_lon, max_lon = tx_lon - lon_radius, tx_lon + lon_radius
    
    # 2. Define Grid Resolution
    # Use coarse grid for performance (e.g. 100m)
    if resolution_m < 100:
        logger.warning(f"resolution_m={resolution_m} is below minimum 100m; using 100m for performance.")
        resolution_m = 100
    eff_res_m = resolution_m
    
    rows = int((max_lat - min_lat) / (eff_res_m * lat_deg_per_m))
    cols = int((max_lon - min_lon) / (eff_res_m * lon_deg_per_m))
    
    # Safety Cap
    rows = min(rows, 250)
    cols = min(cols, 250)
    
    lats = np.linspace(min_lat, max_lat, rows)
    lons = np.linspace(min_lon, max_lon, cols)
    
    grid = np.zeros((rows, cols))

    # 3. Line of sight from the TX to every cell within the radius.
    # All profiles are sampled in one batched DEM read per chunk and tested
    # with numpy; same maths as rf_physics.analyze_link (visible iff the LOS
    # line clears terrain + earth bulge at every interior sample), without a
    # Python loop and a tiny elevation request per cell.
    lat_g, lon_g = np.meshgrid(lats, lons, indexing="ij")
    dist_g = _haversine_m(tx_lat, tx_lon, lat_g, lon_g)
    in_range = (dist_g <= radius_m) & (dist_g >= 10)
    cell_r, cell_c = np.nonzero(in_range)
    if cell_r.size == 0:
        return grid, lats, lons

    t = np.arange(samples, dtype=np.float64)
    r_eff_m = k_factor * rf_physics.EARTH_RADIUS_KM * 1000
    error_count = 0
    for lo in range(0, cell_r.size, _CHUNK_CELLS):
        r, c = cell_r[lo:lo + _CHUNK_CELLS], cell_c[lo:lo + _CHUNK_CELLS]
        lat2, lon2, dist = lats[r], lons[c], dist_g[r, c]
        # np.linspace(start, stop, n), row-wise: start + i*step, endpoint exact.
        p_lat = tx_lat + t[None, :] * ((lat2 - tx_lat) / (samples - 1))[:, None]
        p_lon = tx_lon + t[None, :] * ((lon2 - tx_lon) / (samples - 1))[:, None]
        p_lat[:, -1], p_lon[:, -1] = lat2, lon2
        elev = tile_manager.sample_elevations(p_lat.ravel(), p_lon.ravel()).reshape(p_lat.shape)

        bad = np.isnan(elev).any(axis=1)
        error_count += int(bad.sum())

        d1 = t[None, :] * (dist / (samples - 1))[:, None]
        d1[:, -1] = dist
        d2 = dist[:, None] - d1
        terrain = elev + d1 * d2 / (2 * r_eff_m)
        tx_alt = elev[:, 0] + tx_h
        rx_alt = elev[:, -1] + rx_h
        los = tx_alt[:, None] + t[None, :] * ((rx_alt - tx_alt) / (samples - 1))[:, None]
        los[:, -1] = rx_alt
        interior = (d1 >= 1) & (d2 >= 1)
        blocked = ((los - terrain < 0) & interior).any(axis=1)
        grid[r[~blocked & ~bad], c[~blocked & ~bad]] = 1.0

    if error_count:
        logger.warning(f"Viewshed: {error_count} cells have no elevation data on their path; marked not visible.")

    return grid, lats, lons

RAY_STEP_M = 10.0  # NED 1/3" pixel size: sample every ray at the data's resolution


def _grid_axes(tx_lat, tx_lon, radius_m, resolution_m):
    lat_deg_per_m = 1 / 111320.0
    lon_deg_per_m = 1 / (111320.0 * math.cos(math.radians(tx_lat)))
    lat_radius, lon_radius = radius_m * lat_deg_per_m, radius_m * lon_deg_per_m
    min_lat, max_lat = tx_lat - lat_radius, tx_lat + lat_radius
    min_lon, max_lon = tx_lon - lon_radius, tx_lon + lon_radius
    resolution_m = max(resolution_m, 100)  # grid cells; terrain is sampled at ray_step_m
    rows = min(int((max_lat - min_lat) / (resolution_m * lat_deg_per_m)), 250)
    cols = min(int((max_lon - min_lon) / (resolution_m * lon_deg_per_m)), 250)
    lats = np.linspace(min_lat, max_lat, rows)
    lons = np.linspace(min_lon, max_lon, cols)
    return lats, lons, lat_deg_per_m, lon_deg_per_m


def calculate_viewshed(tile_manager, tx_lat, tx_lon, tx_h, radius_m, rx_h=2.0, freq_mhz=915.0,
                       resolution_m=30, model='bullington', k_factor=1.333, ray_step_m=RAY_STEP_M):
    """
    Visibility grid around a transmitter (radial sweep).

    A receiver rx_h above ground at distance D is visible if the straight
    line from the TX antenna clears terrain plus earth bulge d1*d2/(2*k*R)
    everywhere in between -- the criterion of rf_physics.analyze_link. With
    heights expressed relative to the TX's tangent plane (h' = h - d^2/2kR)
    that becomes a pure angle test: the target's elevation angle must be at
    least the steepest terrain angle seen before it. So each ray is sampled
    every ray_step_m (the DEM's resolution) and swept once with a running
    maximum; each grid cell takes the result at the nearest ray sample.
    Rays are spaced so neighbours are <= half a grid cell apart at the
    radius.

    Returns: (grid [rows, cols] of 0/1, lats [rows], lons [cols])
    """
    lats, lons, lat_deg_per_m, lon_deg_per_m = _grid_axes(tx_lat, tx_lon, radius_m, resolution_m)
    rows, cols = lats.size, lons.size
    grid = np.zeros((rows, cols))
    if rows == 0 or cols == 0:
        return grid, lats, lons
    cell_m = min((lats[1] - lats[0]) / lat_deg_per_m if rows > 1 else radius_m,
                 (lons[1] - lons[0]) / lon_deg_per_m if cols > 1 else radius_m)

    n_rays = max(8, math.ceil(2 * math.pi * radius_m / (cell_m / 2)))
    n_steps = math.ceil(radius_m / ray_step_m) + 1
    az = np.arange(n_rays) * (2 * math.pi / n_rays)           # 0 = north, clockwise
    d = np.arange(n_steps) * ray_step_m                         # m from TX
    north = np.cos(az)[:, None] * d[None, :]
    east = np.sin(az)[:, None] * d[None, :]
    elev = tile_manager.sample_elevations((tx_lat + north * lat_deg_per_m).ravel(),
                                          (tx_lon + east * lon_deg_per_m).ravel()).reshape(n_rays, n_steps)
    tx_ground = elev[0, 0]
    if np.isnan(tx_ground):
        raise ElevationUnavailable(f"No elevation data at the transmitter ({tx_lat:.5f}, {tx_lon:.5f}).")

    r_eff_m = k_factor * rf_physics.EARTH_RADIUS_KM * 1000
    drop = d ** 2 / (2 * r_eff_m)                               # tangent-plane correction
    tx_alt = tx_ground + tx_h
    with np.errstate(divide="ignore", invalid="ignore"):
        ground_slope = (elev - drop - tx_alt) / d               # NaN at d=0 and where no data
        target_slope = (elev + rx_h - drop - tx_alt) / d
    # NaN terrain must block (unknown), so it counts as +inf in the horizon.
    horizon_in = np.where(np.isnan(elev), np.inf, ground_slope)
    horizon_in[:, 0] = -np.inf
    # Steepest terrain strictly before each sample (exclusive running max).
    horizon = np.full_like(horizon_in, -np.inf)
    horizon[:, 1:] = np.maximum.accumulate(horizon_in, axis=1)[:, :-1]
    visible = (target_slope >= horizon) & ~np.isnan(elev)
    visible[:, 0] = True

    lat_g, lon_g = np.meshgrid(lats, lons, indexing="ij")
    dn = (lat_g - tx_lat) / lat_deg_per_m
    de = (lon_g - tx_lon) / lon_deg_per_m
    dist_g = _haversine_m(tx_lat, tx_lon, lat_g, lon_g)
    in_range = (dist_g <= radius_m) & (dist_g >= 10)
    ray = np.rint(np.mod(np.arctan2(de, dn), 2 * math.pi) / (2 * math.pi / n_rays)).astype(int) % n_rays
    step = np.minimum(np.rint(np.hypot(dn, de) / ray_step_m).astype(int), n_steps - 1)
    grid[in_range] = visible[ray[in_range], step[in_range]]

    unknown = int(np.isnan(elev).sum())
    if unknown:
        logger.warning(f"Viewshed: {unknown} ray samples have no elevation data; terrain beyond them is treated as not visible.")
    return grid, lats, lons


def greedy_coverage(tile_manager, candidates, n_select, radius_m=5000, rx_h=2.0, freq_mhz=915.0, model='bullington'):
    """
    Select N nodes that maximize coverage area.
    candidates: List of NodeConfig objects
    """
    selected_indices = []
    current_coverage = set() # Set of covered grid indices (global coordinate space?)
    
    # Pre-calculate individual viewsheds
    viewsheds = []
    for node in candidates:
        grid, grid_lats, grid_lons = calculate_viewshed(
            tile_manager, node.lat, node.lon, node.height, radius_m,
            rx_h=rx_h, freq_mhz=freq_mhz, model=model
        )
        # Store as set of "covered buckets" to allow union
        # Simple bucket hashing: (lat_idx, lon_idx) approx
        covered_points = set()
        rows, cols = grid.shape
        for r in range(rows):
            for c in range(cols):
                if grid[r, c] > 0:
                    # Create a unique spatially aware hash
                    # Round lat/lon to ~100m precision (3 decimal places)
                    lat_key = round(grid_lats[r], 3)
                    lon_key = round(grid_lons[c], 3)
                    covered_points.add((lat_key, lon_key))
        viewsheds.append(covered_points)
        
    # Greedy Selection
    for _ in range(n_select):
        best_idx = -1
        best_gain = 0
        
        for i in range(len(candidates)):
            if i in selected_indices: continue
            
            # Calculate gain (marginal coverage)
            new_points = viewsheds[i] - current_coverage
            gain = len(new_points)
            
            if gain > best_gain:
                best_gain = gain
                best_idx = i
                
        if best_idx != -1:
            selected_indices.append(best_idx)
            current_coverage.update(viewsheds[best_idx])
        else:
            break
            
    return [candidates[i] for i in selected_indices]
