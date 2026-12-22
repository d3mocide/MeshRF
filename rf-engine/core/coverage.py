"""RF coverage (received signal strength) around a transmitter, with NTIA ITM.

Method
------
Rays are cast from the TX; terrain along each is sampled every RAY_STEP_M
(the NED 1/3" resolution). Along every ray, ITM point-to-point is evaluated
once per output point, using the ray's terrain from the TX up to that point
(the PFL buffer is shared: ITM reads only pfl[0] + 1 elevations, so a prefix
is just a different pfl[0]). Each grid cell then takes the value of the
nearest ray sample. Rays are spaced so neighbours are at most one grid cell
apart at the radius.

Received power (dBm) = EIRP (TX power - cable loss + TX gain) + RX gain
- ITM basic transmission loss. Cells with no terrain data on their path,
or where ITM rejects the geometry, are NaN: unknown, not "no signal".

ITM calls release the GIL (ctypes), so rays are evaluated on a thread pool.
"""

import math
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import itm
from core.algorithms import _haversine_m
from errors import ElevationUnavailable

RAY_STEP_M = 10.0
MAX_GRID = 256          # cells per side
MIN_CELL_M = 30.0
MAX_RADIUS_M = 100_000.0


def coverage_grid_spec(tx_lat, tx_lon, radius_m):
    """Square grid (in metres) centred on the TX, <= MAX_GRID cells per side."""
    cell_m = max(2 * radius_m / MAX_GRID, MIN_CELL_M)
    n = int(math.ceil(2 * radius_m / cell_m))
    n += (n + 1) % 2  # odd, so the TX sits in the centre cell
    lat_deg_per_m = 1 / 111320.0
    lon_deg_per_m = 1 / (111320.0 * math.cos(math.radians(tx_lat)))
    half = n * cell_m / 2
    bounds = {
        "west": tx_lon - half * lon_deg_per_m, "east": tx_lon + half * lon_deg_per_m,
        "south": tx_lat - half * lat_deg_per_m, "north": tx_lat + half * lat_deg_per_m,
    }
    return n, cell_m, bounds, lat_deg_per_m, lon_deg_per_m


def calculate_coverage(tile_manager, tx_lat, tx_lon, tx_h_m, rx_h_m, freq_mhz, radius_m,
                       eirp_dbm, rx_gain_dbi=0.0, itm_params=None, workers=None):
    """Received power grid around the TX.

    Returns dict: dbm (n x n float32, row 0 = north, NaN = unknown),
    bounds {west, south, east, north}, cell_m, width, height.
    """
    if not 0 < radius_m <= MAX_RADIUS_M:
        raise ValueError(f"radius must be between 0 and {MAX_RADIUS_M / 1000:.0f} km")
    itm_params = dict(itm_params or {})
    n, cell_m, bounds, lat_dpm, lon_dpm = coverage_grid_spec(tx_lat, tx_lon, radius_m)

    # --- rays and their terrain ---
    n_rays = max(16, math.ceil(2 * math.pi * radius_m / cell_m))
    n_steps = math.ceil(radius_m / RAY_STEP_M) + 1
    az = np.arange(n_rays) * (2 * math.pi / n_rays)          # 0 = north, clockwise
    d = np.arange(n_steps) * RAY_STEP_M
    north = np.cos(az)[:, None] * d[None, :]
    east = np.sin(az)[:, None] * d[None, :]
    elev = tile_manager.sample_elevations((tx_lat + north * lat_dpm).ravel(),
                                          (tx_lon + east * lon_dpm).ravel()).reshape(n_rays, n_steps)
    if np.isnan(elev[0, 0]):
        raise ElevationUnavailable(f"No elevation data at the transmitter ({tx_lat:.5f}, {tx_lon:.5f}).")

    # Output points along each ray, one per grid cell of distance.
    out_d = np.arange(1, int(radius_m // cell_m) + 1) * cell_m
    out_k = np.rint(out_d / RAY_STEP_M).astype(int)           # terrain index of each output point
    # First NaN on each ray: everything from there outward is unknown.
    first_nan = np.where(np.isnan(elev).any(axis=1), np.argmax(np.isnan(elev), axis=1), n_steps)

    # Reject bad parameters once, with a clear message, rather than per cell.
    itm.p2p_loss(np.zeros(101), RAY_STEP_M, freq_mhz, tx_h_m, rx_h_m, **itm_params)

    loss = np.full((n_rays, out_k.size), np.nan)

    def run_ray(r):
        loss[r] = itm.ray_losses(elev[r], RAY_STEP_M, out_k, first_nan[r], freq_mhz, tx_h_m, rx_h_m,
                                 **itm_params)

    workers = workers or min(8, os.cpu_count() or 1)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(run_ray, range(n_rays)))

    # --- rasterise: each cell takes its nearest ray sample ---
    centres = (np.arange(n) - (n - 1) / 2) * cell_m
    dn = centres[::-1][:, None] * np.ones(n)[None, :]          # row 0 = north
    de = np.ones(n)[:, None] * centres[None, :]
    lat_g = tx_lat + dn * lat_dpm
    lon_g = tx_lon + de * lon_dpm
    dist = _haversine_m(tx_lat, tx_lon, lat_g, lon_g)
    ray = np.rint(np.mod(np.arctan2(de, dn), 2 * math.pi) / (2 * math.pi / n_rays)).astype(int) % n_rays
    j = np.rint(np.hypot(dn, de) / cell_m).astype(int) - 1
    dbm = np.full((n, n), np.nan, dtype=np.float32)
    ok = (dist <= radius_m) & (j >= 0) & (j < out_k.size)
    dbm[ok] = (eirp_dbm + rx_gain_dbi - loss[ray[ok], j[ok]]).astype(np.float32)
    # TX cell: received power right at the antenna is not meaningful; use the
    # nearest ring so the map has no hole.
    c = n // 2
    if out_k.size:
        dbm[c, c] = np.float32(eirp_dbm + rx_gain_dbi - np.nanmin(loss[:, 0])) if np.isfinite(loss[:, 0]).any() else np.nan

    return {"dbm": dbm, "bounds": bounds, "cell_m": cell_m, "width": n, "height": n,
            "rays": n_rays, "ray_step_m": RAY_STEP_M}
