"""Viewshed (core/algorithms.py) against analytic geometry and brute force.

References:
- Smooth earth: with effective radius kR (k = 4/3), a TX at height h1 and RX
  at h2 see each other out to d = sqrt(2 kR h1) + sqrt(2 kR h2), the
  standard radio-horizon formula (ITU-R P.834 / any propagation text), in
  the same parabolic-earth approximation analyze_link uses (bulge d1*d2/2kR).
- Knife edge: a wall taller than both antennas hides everything behind it.
- Brute force: the radial sweep must agree with checking every cell's own
  densely sampled line of sight (_viewshed_exact).
"""

import math

import numpy as np
import pytest

from core.algorithms import _viewshed_exact, calculate_viewshed
from errors import ElevationUnavailable

LAT0, LON0 = 45.0, -122.0
M_PER_DEG_LAT = 111320.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
R_EFF_M = 4 / 3 * 6371e3


class SyntheticTerrain:
    """Stands in for TileManager: terrain defined in metres north/east of LAT0/LON0."""

    def __init__(self, fn):
        self.fn = fn

    def sample_elevations(self, lats, lons):
        north = (np.asarray(lats) - LAT0) * M_PER_DEG_LAT
        east = (np.asarray(lons) - LON0) * M_PER_DEG_LON
        return np.asarray(self.fn(north, east), dtype=np.float64)


def cell_distances(lats, lons):
    lat_g, lon_g = np.meshgrid(lats, lons, indexing="ij")
    return np.hypot((lat_g - LAT0) * M_PER_DEG_LAT, (lon_g - LON0) * M_PER_DEG_LON)


def test_smooth_earth_ends_at_radio_horizon():
    tx_h, rx_h, radius = 10.0, 2.0, 25000.0
    horizon = math.sqrt(2 * R_EFF_M * tx_h) + math.sqrt(2 * R_EFF_M * rx_h)  # ~18.9 km
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, 300.0))
    grid, lats, lons = calculate_viewshed(tm, LAT0, LON0, tx_h, radius, rx_h=rx_h, resolution_m=200)
    d = cell_distances(lats, lons)
    in_range = (d >= 10) & (d <= radius)
    # Allow one grid cell plus one ray step of slack at the boundary.
    slack = 200 + 10
    assert grid[in_range & (d < horizon - slack)].all()
    assert not grid[in_range & (d > horizon + slack)].any()


def test_wall_casts_a_shadow():
    # 60 m wall, 20 m thick, 1 km north of the TX, spanning +/-2 km east-west.
    def terrain(n, e):
        wall = (n > 1000) & (n < 1020) & (np.abs(e) < 2000)
        return np.where(wall, 160.0, 100.0)

    grid, lats, lons = calculate_viewshed(SyntheticTerrain(terrain), LAT0, LON0, 10, 3000, resolution_m=100)
    lat_g, lon_g = np.meshgrid(lats, lons, indexing="ij")
    n = (lat_g - LAT0) * M_PER_DEG_LAT
    e = (lon_g - LON0) * M_PER_DEG_LON
    d = np.hypot(n, e)
    behind = (n > 1200) & (np.abs(e) < 300) & (d <= 3000)
    in_front = (n < -200) & (d <= 3000) & (d >= 10)
    assert behind.any() and not grid[behind].any()
    assert grid[in_front].all()


def test_transmitter_outside_data_raises():
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, np.nan))
    with pytest.raises(ElevationUnavailable):
        calculate_viewshed(tm, LAT0, LON0, 10, 2000, resolution_m=100)


def test_radial_sweep_matches_brute_force():
    # Rolling hills plus a ridge: plenty of partial shadowing.
    def terrain(n, e):
        return (200 + 40 * np.sin(n / 700) * np.cos(e / 900)
                + 120 * np.exp(-((n - 1500) ** 2 + (e - 800) ** 2) / 4e5))

    tm = SyntheticTerrain(terrain)
    radius = 5000
    exact, _, _ = _viewshed_exact(tm, LAT0, LON0, 8, radius, resolution_m=100, samples=math.ceil(radius / 10) + 1)
    fast, _, _ = calculate_viewshed(tm, LAT0, LON0, 8, radius, resolution_m=100)
    assert 0 < exact.sum() < (exact.size * 0.9)  # the case is not trivial
    assert abs(fast.sum() - exact.sum()) <= 0.02 * exact.sum()
    assert (fast != exact).sum() <= 0.06 * exact.sum()  # disagreements only along shadow edges
