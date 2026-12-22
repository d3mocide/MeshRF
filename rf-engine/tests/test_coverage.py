"""Server RF coverage (core/coverage.py).

ITM itself is checked against NTIA's reference cases in test_itm.py. Here:
- the batched ray helper gives exactly the same numbers as single ITM calls;
- each grid cell agrees with ITM run along the exact straight line from the
  TX to that cell (what the ray approximation costs);
- link budget arithmetic; unknown terrain stays unknown; bad input fails.
"""

import math

import numpy as np
import pytest

import itm
from core.coverage import RAY_STEP_M, calculate_coverage
from errors import ElevationUnavailable
from test_viewshed import LAT0, LON0, M_PER_DEG_LAT, M_PER_DEG_LON, SyntheticTerrain


def hills(n, e):
    return (300 + 60 * np.sin(n / 900) * np.cos(e / 1300)
            + 150 * np.exp(-((n - 2500) ** 2 + (e + 1500) ** 2) / 8e5))


def test_ray_helper_matches_single_calls():
    rng = np.random.default_rng(3)
    z = 250 + np.cumsum(rng.normal(0, 4, 800))
    out_k = np.array([5, 17, 100, 333, 799])
    batch = itm.ray_losses(z, RAY_STEP_M, out_k, z.size, 915, 10, 2)
    single = [itm.p2p_loss(z[: k + 1], RAY_STEP_M, 915, 10, 2).loss_db for k in out_k]
    np.testing.assert_allclose(batch, single, rtol=0, atol=1e-9)
    # Beyond the first missing elevation: NaN, not a number.
    cut = itm.ray_losses(z, RAY_STEP_M, out_k, 200, 915, 10, 2)
    assert np.isfinite(cut[:3]).all() and np.isnan(cut[3:]).all()


def test_link_budget_on_flat_ground():
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, 120.0))
    res = calculate_coverage(tm, LAT0, LON0, 10, 2, 915, 5000, eirp_dbm=24.15, rx_gain_dbi=3.0)
    dbm, cell = res["dbm"], res["cell_m"]
    c = res["width"] // 2
    for cells_east in (10, 40, 100):
        d = cells_east * cell
        expected = 24.15 + 3.0 - itm.p2p_loss(np.full(int(round(d / RAY_STEP_M)) + 1, 120.0),
                                               RAY_STEP_M, 915, 10, 2).loss_db
        assert dbm[c, c + cells_east] == pytest.approx(expected, abs=0.01)
    # Signal falls off with distance on flat ground.
    row = dbm[c, c + 1: c + 120]
    assert np.all(np.diff(row) < 0.01)


def test_cells_agree_with_exact_line_itm():
    tm = SyntheticTerrain(hills)
    radius = 6000
    res = calculate_coverage(tm, LAT0, LON0, 12, 2, 915, radius, eirp_dbm=30)
    dbm, n, cell = res["dbm"], res["width"], res["cell_m"]
    rng = np.random.default_rng(7)
    errs = []
    for _ in range(300):
        i, j = rng.integers(0, n, 2)
        dn, de = ((n - 1) / 2 - i) * cell, (j - (n - 1) / 2) * cell
        d = math.hypot(dn, de)
        if d < 3 * cell or d > radius - cell:
            continue
        steps = int(round(d / RAY_STEP_M))
        t = np.linspace(0, 1, steps + 1)
        z = hills(t * dn, t * de)
        truth = 30 - itm.p2p_loss(z, d / steps, 915, 12, 2).loss_db
        errs.append(dbm[i, j] - truth)
    errs = np.abs(np.array(errs))
    assert errs.size > 200
    # Nearest-ray sampling, not exact geometry: errors are concentrated along
    # shadow edges; the bulk must be small.
    assert np.median(errs) < 0.5
    assert np.percentile(errs, 90) < 3.0


def test_unknown_terrain_is_nan_not_signal():
    # No data more than 2 km east of the TX.
    tm = SyntheticTerrain(lambda n, e: np.where(e > 2000, np.nan, 200.0))
    res = calculate_coverage(tm, LAT0, LON0, 10, 2, 915, 4000, eirp_dbm=24)
    dbm, c, cell = res["dbm"], res["width"] // 2, res["cell_m"]
    assert np.isfinite(dbm[c, c + int(1500 / cell)])
    assert np.isnan(dbm[c, c + int(3000 / cell)])
    assert np.isfinite(dbm[c, c - int(3000 / cell)])  # west side unaffected


def test_transmitter_outside_data_raises():
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, np.nan))
    with pytest.raises(ElevationUnavailable):
        calculate_coverage(tm, LAT0, LON0, 10, 2, 915, 3000, eirp_dbm=24)


def test_bad_parameters_raise_once():
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, 100.0))
    with pytest.raises(itm.ITMError):
        calculate_coverage(tm, LAT0, LON0, 10, 2, 5, 3000, eirp_dbm=24)  # 5 MHz
    with pytest.raises(ValueError):
        calculate_coverage(tm, LAT0, LON0, 10, 2, 915, 500_000, eirp_dbm=24)


def test_grid_geometry():
    tm = SyntheticTerrain(lambda n, e: np.full_like(n, 100.0))
    res = calculate_coverage(tm, LAT0, LON0, 10, 2, 915, 25000, eirp_dbm=24)
    assert res["width"] == res["height"] and res["width"] % 2 == 1 and res["width"] <= 257
    b = res["bounds"]
    assert (b["north"] - LAT0) * M_PER_DEG_LAT == pytest.approx(res["width"] * res["cell_m"] / 2, rel=1e-6)
    assert (LON0 - b["west"]) * M_PER_DEG_LON == pytest.approx(res["width"] * res["cell_m"] / 2, rel=1e-6)
    # Outside the radius (grid corners) is NaN.
    assert np.isnan(res["dbm"][0, 0])


def test_endpoint(monkeypatch, tmp_path):
    import base64
    from fastapi.testclient import TestClient
    import routers.coverage
    from dem import DemReader
    from server import app
    from test_dem import write_geographic
    from tile_manager import TileManager

    write_geographic(tmp_path / "a.tif", -122.04, 45.02)
    write_geographic(tmp_path / "b.tif", -122.002, 45.02)
    monkeypatch.setattr(routers.coverage, "tile_manager", TileManager(DemReader(str(tmp_path))))
    client = TestClient(app)
    body = {"lat": 45.0, "lon": -122.0, "frequency_mhz": 915, "tx_power_dbm": 22, "tx_gain_dbi": 3,
            "tx_loss_db": 1, "rx_gain_dbi": 2, "radius_m": 1500}
    r = client.post("/coverage", json=body)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["eirp_dbm"] == 24
    grid = np.frombuffer(base64.b64decode(data["dbm_f32"]), dtype="<f4").reshape(data["height"], data["width"])
    assert np.isfinite(grid).sum() == data["stats"]["cells"] > 0
    assert data["stats"]["max_dbm"] < 24 + 2

    assert client.post("/coverage", json={**body, "frequency_mhz": 5}).status_code == 422
    assert client.post("/coverage", json={**body, "lat": 10.0}).status_code == 422  # no data
    assert client.post("/coverage", json={**body, "radius_m": 1e6}).status_code == 422
