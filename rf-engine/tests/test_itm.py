"""Native ITM against NTIA's published point-to-point reference cases.

Source: NTIA/ITS Irregular Terrain Model, libmeshrf/vendor/itm/p2p.csv
(inputs, expected A__db) and pfls.csv (terrain profiles in PFL format).
The browser's WASM build is checked against the same cases in
src/utils/__tests__/itmReference.test.js, so server and browser agree.
"""

import csv
import os

import numpy as np
import pytest

import itm
import rf_physics

VENDOR = os.path.join(os.path.dirname(__file__), "..", "..", "libmeshrf", "vendor", "itm")


def _cases():
    with open(os.path.join(VENDOR, "p2p.csv")) as f:
        rows = list(csv.DictReader(f))
    with open(os.path.join(VENDOR, "pfls.csv")) as f:
        pfls = [[float(x) for x in line.split(",")] for line in f if line.strip()]
    return [(r, p) for r, p in zip(rows, pfls)]


CASES = _cases()


def test_library_loads():
    assert itm.available(), "build it with scripts/build-itm-native.sh"


@pytest.mark.parametrize("row,pfl", CASES, ids=[f"case{i + 1}" for i in range(len(CASES))])
def test_ntia_reference(row, pfl):
    elevations = pfl[2:]
    assert len(elevations) == int(pfl[0]) + 1
    res = itm.p2p_loss(
        elevations, pfl[1], float(row["f__mhz"]), float(row["h_tx__meter"]), float(row["h_rx__meter"]),
        polarization=int(row["pol"]), epsilon=float(row["epsilon"]), sigma=float(row["sigma"]),
        climate=int(row["climate"]), n_0=float(row["N_0"]), mdvar=int(row["mdvar"]),
        time_pct=float(row["time"]), loc_pct=float(row["location"]), sit_pct=float(row["situation"]),
    )
    # Published to 0.01 dB.
    assert res.loss_db == pytest.approx(float(row["A__db"]), abs=0.006)


def test_flat_terrain_matches_two_ray():
    # Same check as the WASM fix (#39): flat ground, 915 MHz, 5 km, 10 m / 2 m.
    # Plane-earth two-ray: 40 log10(d) - 20 log10(h1 h2) = 121.9 dB.
    res = itm.p2p_loss(np.full(51, 100.0), 100.0, 915, 10, 2)
    assert res.loss_db == pytest.approx(40 * np.log10(5000) - 20 * np.log10(20), abs=0.1)


def test_bad_inputs_raise():
    with pytest.raises(itm.ITMError) as e:
        itm.p2p_loss(np.full(11, 100.0), 100.0, 5.0, 10, 2)  # 5 MHz is below ITM's range
    assert e.value.code == 1009
    with pytest.raises(ValueError):
        itm.p2p_loss([100.0, float("nan"), 100.0], 100.0, 915, 10, 2)


# -- wired into rf-engine -------------------------------------------------------


def test_dispatcher_runs_real_itm_not_bullington():
    elevs = list(np.full(51, 100.0))
    itm_db = rf_physics.calculate_path_loss(5000, elevs, 915, 10, 2, model="itm")
    bull_db = rf_physics.calculate_path_loss(5000, elevs, 915, 10, 2, model="bullington")
    assert itm_db == pytest.approx(itm.p2p_loss(elevs, 100.0, 915, 10, 2).loss_db)
    assert abs(itm_db - bull_db) > 5  # FSPL+0 (Bullington, flat) vs two-ray (ITM)


def test_calculate_link_itm_uses_dense_profile(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    import routers.analysis
    from dem import DemReader
    from server import app
    from test_dem import write_geographic
    from tile_manager import TileManager

    write_geographic(tmp_path / "a.tif", -122.04, 45.02)
    write_geographic(tmp_path / "b.tif", -122.002, 45.02)
    tm = TileManager(DemReader(str(tmp_path)))
    monkeypatch.setattr(routers.analysis, "tile_manager", tm)
    client = TestClient(app)
    body = {"tx_lat": 45.005, "tx_lon": -122.035, "rx_lat": 44.985, "rx_lon": -121.97,
            "frequency_mhz": 915, "tx_height": 10, "rx_height": 2, "model": "itm",
            "epsilon": 15, "sigma": 0.005, "climate": 5}
    r = client.post("/calculate-link", json=body)
    assert r.status_code == 200, r.text
    data = r.json()

    dist_m = rf_physics.haversine_distance(45.005, -122.035, 44.985, -121.97)
    n = routers.analysis._profile_samples(dist_m)
    assert n > 500  # ~5.6 km at 10 m, not the old 100 points
    elevs = tm.get_elevation_profile(45.005, -122.035, 44.985, -121.97, samples=n)
    expected = itm.p2p_loss(elevs, dist_m / (n - 1), 915, 10, 2).loss_db
    assert data["path_loss_db"] == pytest.approx(expected, abs=1e-9)
    assert data["model_used"] == "itm"
    assert len(data["terrain_profile"]) == routers.analysis.CHART_POINTS
    assert max(data["profile"]) == pytest.approx(max(elevs))  # peak survives decimation

    r = client.post("/calculate-link", json={**body, "frequency_mhz": 5})
    assert r.status_code == 422 and "frequency" in r.json()["detail"]
