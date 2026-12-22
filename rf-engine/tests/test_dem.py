"""Direct GeoTIFF sampling (dem.py) and the TileManager paths built on it.

Reference values come from analytic surfaces: bilinear interpolation of a
plane sampled at pixel centres reproduces the plane exactly, so any indexing,
half-pixel or orientation error shows up as a numeric mismatch.
"""

import numpy as np
import pytest
import rasterio
from fastapi.testclient import TestClient
from rasterio.transform import from_origin
from rasterio.warp import transform as warp_transform

from dem import DemReader
from errors import ElevationUnavailable
from tile_manager import TileManager

RES = 0.001  # degrees per pixel
NODATA = -999999.0
EAST_WEST = -122.002


def tile_at(lat, lon, z):
    """Web Mercator (x, y) of the tile containing lat/lon (slippy-map scheme)."""
    n = 2 ** z
    x = int((lon + 180.0) / 360.0 * n)
    y = int((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n)
    return x, y


def plane(lat, lon):
    return 1000.0 + 5000.0 * (lat - 45.0) - 3000.0 * (lon + 122.0)


def write_geographic(path, west, north, n=40, crs="EPSG:4326", hole=None):
    """n x n float32 GeoTIFF whose pixel centres hold plane(lat, lon)."""
    cols = west + (np.arange(n) + 0.5) * RES
    rows = north - (np.arange(n) + 0.5) * RES
    lat, lon = np.meshgrid(rows, cols, indexing="ij")
    data = plane(lat, lon).astype(np.float32)
    if hole is not None:
        data[hole] = NODATA
    with rasterio.open(path, "w", driver="GTiff", width=n, height=n, count=1, dtype="float32",
                       crs=crs, transform=from_origin(west, north, RES, RES), nodata=NODATA) as ds:
        ds.write(data, 1)


@pytest.fixture
def dem_dir(tmp_path):
    # Two files overlapping by 2 pixels, like NED's 6-pixel tile overlap:
    # west covers lon -122.040..-122.000, east -122.002..-121.962.
    write_geographic(tmp_path / "west.tif", -122.04, 45.02)
    write_geographic(tmp_path / "east.tif", EAST_WEST, 45.02, hole=(slice(10, 12), slice(10, 12)))
    return tmp_path


def test_bilinear_reproduces_plane_across_blocks_and_files(dem_dir):
    # Tiny blocks and cache so reads cross block edges and evict.
    dem = DemReader(str(dem_dir), block_size=4, max_blocks=3)
    rng = np.random.default_rng(1)
    lats = rng.uniform(44.9822, 45.0178, 500)
    lons = rng.uniform(-122.0378, -121.9642, 500)
    # Keep clear of the NODATA hole in east.tif.
    hole_lat = (lats < 45.02 - 9 * RES) & (lats > 45.02 - 13 * RES)
    hole_lon = (lons > EAST_WEST + 9 * RES) & (lons < EAST_WEST + 13 * RES)
    keep = ~(hole_lat & hole_lon)
    got = dem.sample(lats[keep], lons[keep])
    np.testing.assert_allclose(got, plane(lats[keep], lons[keep]), atol=1e-3)


def test_pixel_centre_value_is_exact(dem_dir):
    dem = DemReader(str(dem_dir))
    lat, lon = 45.02 - 5.5 * RES, -122.04 + 7.5 * RES
    assert dem.sample([lat], [lon])[0] == pytest.approx(plane(lat, lon), abs=1e-3)


def test_nodata_and_outside_are_nan_not_zero(dem_dir):
    dem = DemReader(str(dem_dir))
    in_hole = (45.02 - 10.5 * RES, EAST_WEST + 10.5 * RES)
    outside = (46.0, -122.0)
    got = dem.sample([in_hole[0], outside[0]], [in_hole[1], outside[1]])
    assert np.isnan(got).all()


def test_projected_crs(tmp_path):
    """A UTM file is sampled through a coordinate transform."""
    n, res_m = 50, 10.0
    west, north = 560000.0, 4985000.0
    xs = west + (np.arange(n) + 0.5) * res_m
    ys = north - (np.arange(n) + 0.5) * res_m
    y, x = np.meshgrid(ys, xs, indexing="ij")
    data = (0.01 * (x - west) + 0.02 * (north - y)).astype(np.float32)
    with rasterio.open(tmp_path / "utm.tif", "w", driver="GTiff", width=n, height=n, count=1,
                       dtype="float32", crs="EPSG:32610", transform=from_origin(west, north, res_m, res_m)) as ds:
        ds.write(data, 1)
    px, py = [west + 123.4, west + 321.0], [north - 222.2, north - 401.7]
    lons, lats = warp_transform("EPSG:32610", "EPSG:4326", px, py)
    got = DemReader(str(tmp_path)).sample(lats, lons)
    expected = [0.01 * (a - west) + 0.02 * (north - b) for a, b in zip(px, py)]
    np.testing.assert_allclose(got, expected, atol=1e-3)


def test_tile_grid_is_north_up(dem_dir):
    x, y = tile_at(45.0, -122.0, 14)
    grid = DemReader(str(dem_dir)).tile_grid(x, y, 14, size=16)
    col = grid[:, 8]
    col = col[~np.isnan(col)]
    assert col.size > 2 and np.all(np.diff(col) < 0)  # elevation rises with latitude


def test_missing_directory_is_unavailable(tmp_path):
    assert not DemReader(str(tmp_path / "nope")).available


# -- TileManager on top of the DEM ----------------------------------------------

@pytest.fixture
def tm(dem_dir, tmp_path):
    return TileManager(DemReader(str(dem_dir)))


def test_tile_manager_profile_and_point(tm):
    lat1, lon1, lat2, lon2 = 44.99, -122.03, 45.015, -121.99
    prof = tm.get_elevation_profile(lat1, lon1, lat2, lon2, samples=20)
    expected = plane(np.linspace(lat1, lat2, 20), np.linspace(lon1, lon2, 20))
    np.testing.assert_allclose(prof, expected, atol=1e-3)
    assert tm.get_elevation(45.0, -122.01) == pytest.approx(plane(45.0, -122.01), abs=1e-3)


def test_tile_manager_raises_instead_of_zero(tm):
    with pytest.raises(ElevationUnavailable):
        tm.get_elevation(46.0, -122.0)
    with pytest.raises(ElevationUnavailable):
        tm.get_elevations_batch([(45.0, -122.01), (45.02 - 10.5 * RES, EAST_WEST + 10.5 * RES)])


def test_tile_grid_fills_gaps_and_rejects_empty_tiles(tm):
    x, y = tile_at(45.0, -122.0, 14)  # partly covered
    grid = tm.get_interpolated_grid(x, y, 14, size=32)
    assert not np.isnan(grid).any()
    fx, fy = tile_at(10.0, 10.0, 14)
    with pytest.raises(ElevationUnavailable):
        tm.get_interpolated_grid(fx, fy, 14)


def test_no_data_loaded_gives_actionable_error(tmp_path):
    empty = TileManager(DemReader(str(tmp_path)))
    with pytest.raises(ElevationUnavailable, match="No elevation data is loaded"):
        empty.get_elevation(45.0, -122.0)
    with pytest.raises(ElevationUnavailable, match="No elevation data is loaded"):
        empty.get_interpolated_grid(0, 0, 1)
    assert empty.status()["files"] == 0


def test_http_mapping(tm, monkeypatch):
    import routers.analysis
    import routers.elevation
    from server import app
    monkeypatch.setattr(routers.elevation, "tile_manager", tm)
    monkeypatch.setattr(routers.analysis, "tile_manager", tm)
    client = TestClient(app)

    ok = client.post("/get-elevation", json={"lat": 45.0, "lon": -122.01})
    assert ok.status_code == 200
    assert ok.json()["elevation"] == pytest.approx(plane(45.0, -122.01), abs=1e-3)

    r = client.post("/get-elevation", json={"lat": 46.0, "lon": -122.0})
    assert r.status_code == 422 and r.json()["error"] == "elevation_unavailable"

    r = client.post("/elevation-batch", json={"locations": "45.0,-122.01|46.0,-122.0"})
    assert r.status_code == 422

    r = client.post("/calculate-link", json={"tx_lat": 45.0, "tx_lon": -122.01, "rx_lat": 46.0, "rx_lon": -122.0,
                                             "frequency_mhz": 915, "tx_height": 10, "rx_height": 2})
    assert r.status_code == 422

    assert client.get("/tiles/14/100/100.png").status_code == 404

    import server
    monkeypatch.setattr(server, "tile_manager", tm)
    health = client.get("/health").json()
    assert health["status"] == "ok" and health["elevation"]["files"] == 2


# -- where the files are looked for ---------------------------------------------

def _layout(root, sub):
    d = root.joinpath(*sub)
    d.mkdir(parents=True)
    write_geographic(d / "a.tif", -122.04, 45.02)


@pytest.mark.parametrize("sub", [("ned10m",), ("opentopodata", "ned10m")], ids=["2.0", "1.x"])
def test_finds_files_in_new_and_legacy_layout(tmp_path, monkeypatch, sub):
    import tile_manager
    _layout(tmp_path, sub)
    monkeypatch.setattr(tile_manager, "DATA_ROOT", str(tmp_path))
    monkeypatch.delenv("DEM_DIR", raising=False)
    monkeypatch.setenv("ELEVATION_DATASET", "ned10m")
    tm = tile_manager.build_tile_manager()
    assert tm.status() == {"dir": str(tmp_path.joinpath(*sub)), "files": 1}


def test_new_layout_wins_and_dem_dir_overrides(tmp_path, monkeypatch):
    import tile_manager
    _layout(tmp_path, ("ned10m",))
    _layout(tmp_path, ("opentopodata", "ned10m"))
    monkeypatch.setattr(tile_manager, "DATA_ROOT", str(tmp_path))
    monkeypatch.setenv("ELEVATION_DATASET", "ned10m")
    monkeypatch.delenv("DEM_DIR", raising=False)
    assert tile_manager.build_tile_manager().status()["dir"] == str(tmp_path / "ned10m")
    monkeypatch.setenv("DEM_DIR", str(tmp_path / "elsewhere"))
    assert tile_manager.dem_dir_candidates() == [str(tmp_path / "elsewhere")]
