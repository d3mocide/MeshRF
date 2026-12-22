"""Node registry overlay (registry.py, routers/registry.py).

Fixtures are synthetic records shaped like the real responses of
api.meshcore.nz/api/v1/map/nodes and meshmap.net/nodes.json (checked
2026-12-22); no real node data is stored here.
"""

import pytest
from fastapi.testclient import TestClient

import registry as reg

NOW = 1_800_000_000.0  # fixed clock
DAY = 86400


def meshcore_payload():
    return {"nodes": [
        {"type": 2, "name": "Hilltop RPT", "public_key": "aa" * 32, "latitude": 45.5231, "longitude": -122.6765,
         "params": {"freq": 910.525, "bw": 62.5, "cr": 5, "sf": 7}, "updated_at": (NOW - 1 * DAY) * 1000,
         "uploaded_by": "aa" * 32},
        {"type": 1, "name": "someone's phone", "public_key": "bb" * 32, "latitude": 45.51, "longitude": -122.68,
         "params": {"freq": 910.525, "bw": 62.5, "cr": 5, "sf": 7}, "updated_at": (NOW - 1 * DAY) * 1000,
         "uploaded_by": "bb" * 32},
        {"type": 3, "name": "Old room\x00\x1b[31m", "public_key": "cc" * 32, "latitude": 45.6, "longitude": -122.5,
         "params": {}, "updated_at": (NOW - 400 * DAY) * 1000, "uploaded_by": "dd" * 32},
        {"type": 2, "name": "No fix", "public_key": "ee" * 32, "latitude": 0, "longitude": 0,
         "params": {}, "updated_at": NOW * 1000, "uploaded_by": "ee" * 32},
        {"type": 2, "name": "Far away", "public_key": "ff" * 32, "latitude": -36.85, "longitude": 174.76,
         "params": {}, "updated_at": NOW * 1000, "uploaded_by": "ff" * 32},
    ]}


def meshmap_payload():
    return {
        "1001": {"longName": "Ridge Router", "shortName": "RR", "hwModel": "RAK4631", "role": "ROUTER",
                 "latitude": 455200000, "longitude": -1226800000, "altitude": 410, "precision": 32,
                 "seenBy": {"msh/US/2/e/LongFast/!a": NOW - 3600, "msh/US/2/e/LongFast/!b": NOW - 60},
                 "region": "US", "modemPreset": "LONG_FAST"},
        "1002": {"longName": "Home base", "shortName": "HB", "hwModel": "HELTEC_V3", "role": "CLIENT_BASE",
                 "latitude": 455100000, "longitude": -1226700000, "precision": 13,
                 "seenBy": {"msh/US/2/e/LongFast/!a": NOW - 60}},
        "1003": {"longName": "Blurred router", "shortName": "BR", "hwModel": "RAK4631", "role": "ROUTER_LATE",
                 "latitude": 455300000, "longitude": -1226600000, "precision": 13,
                 "seenBy": {"msh/US/2/e/LongFast/!a": NOW - 60}},
    }


def make(enabled=("meshcore", "meshtastic"), fail=()):
    calls = []

    def fetch(url):
        calls.append(url)
        if any(f in url for f in fail):
            raise OSError("connection refused")
        return meshcore_payload() if "meshcore" in url else meshmap_payload()

    return reg.Registry(list(enabled), fetch=fetch, clock=lambda: NOW, spawn=lambda fn: fn()), calls


PDX = dict(south=45.0, west=-123.0, north=46.0, east=-122.0)


class TestPrecision:
    def test_meshtastic_bits_match_the_meshtastic_docs_table(self):
        # Meshtastic docs (position precision): 13 = 2.9 km, 15 = 729 m, 16 = 364 m, 19 = 45 m.
        assert reg.meshtastic_precision_m(13) == pytest.approx(2918, abs=5)
        assert reg.meshtastic_precision_m(15) == pytest.approx(730, abs=5)
        assert reg.meshtastic_precision_m(16) == pytest.approx(365, abs=5)
        assert reg.meshtastic_precision_m(19) == pytest.approx(45.6, abs=1)
        assert reg.meshtastic_precision_m(32) == 1.0
        assert reg.meshtastic_precision_m(None) is None
        assert reg.meshtastic_precision_m(0) is None

    def test_decimal_precision_is_half_the_last_digit(self):
        assert reg.decimal_precision_m(45.5231) == pytest.approx(5.6, abs=0.1)
        assert reg.decimal_precision_m(45.51) == pytest.approx(556.6, abs=1)
        assert reg.decimal_precision_m(45.0) == pytest.approx(55660, abs=10)


class TestQuery:
    def test_infrastructure_only_by_default(self):
        r, _ = make()
        names = {n["name"] for n in r.query(["meshcore", "meshtastic"], **PDX)["nodes"]}
        # Phones and home bases are left out unless asked for; the 400-day-old
        # room server is past the 30-day default.
        assert names == {"Hilltop RPT", "Ridge Router", "Blurred router"}

    def test_all_kinds_and_ages_when_asked(self):
        r, _ = make()
        res = r.query(["meshcore", "meshtastic"], **PDX, infra_only=False, max_age_days=0)
        names = {n["name"] for n in res["nodes"]}
        assert {"someone's phone", "Home base", "Old room[31m"} <= names
        assert "No fix" not in names       # 0,0 is a missing position, not a node
        assert "Far away" not in names     # outside the box

    def test_normalised_fields(self):
        r, _ = make()
        nodes = {n["name"]: n for n in r.query(["meshcore", "meshtastic"], **PDX)["nodes"]}
        rpt = nodes["Hilltop RPT"]
        assert rpt["kind"] == "repeater" and rpt["infrastructure"] is True
        assert rpt["radio"] == {"freq_mhz": 910.525, "bw_khz": 62.5, "sf": 7, "cr": 5}
        assert rpt["altitude_m"] is None  # MeshCore publishes no altitude; none is invented
        assert rpt["last_heard"] == "2027-01-14T08:00:00Z"
        router = nodes["Ridge Router"]
        assert (router["lat"], router["lon"]) == (45.52, -122.68)
        assert router["position_precision_m"] == 1.0
        assert router["altitude_m"] == 410
        assert router["last_heard"] == "2027-01-15T07:59:00Z"  # newest seenBy
        assert nodes["Blurred router"]["position_precision_m"] == pytest.approx(2918, abs=5)

    def test_names_are_sanitised(self):
        r, _ = make()
        res = r.query(["meshcore"], **PDX, infra_only=False, max_age_days=0)
        old = next(n for n in res["nodes"] if n["id"] == "meshcore:" + "cc" * 8)
        assert old["name"] == "Old room[31m"  # control characters removed

    def test_most_recent_first_and_limit(self):
        r, _ = make()
        res = r.query(["meshcore", "meshtastic"], **PDX, limit=2)
        assert res["truncated"] is True and res["count"] == 2
        heard = [n["last_heard"] for n in res["nodes"]]
        assert heard == sorted(heard, reverse=True)

    def test_antimeridian_box(self):
        r, _ = make()
        res = r.query(["meshcore"], south=-40, west=170, north=-30, east=-170)
        assert [n["name"] for n in res["nodes"]] == ["Far away"]


class TestFetching:
    def test_cached_between_requests(self):
        r, calls = make(enabled=("meshcore",))
        r.query(["meshcore"], **PDX)
        r.query(["meshcore"], **PDX)
        assert len(calls) == 1

    def test_disabled_and_unknown_sources_are_reported_not_fetched(self):
        r, calls = make(enabled=("meshcore",))
        res = r.query(["meshtastic", "nope"], **PDX)
        assert res["sources"] == {"meshtastic": {"status": "disabled"}, "nope": {"status": "unknown_source"}}
        assert calls == []

    def test_failure_is_reported_per_source(self):
        r, _ = make(fail=("meshmap",))
        res = r.query(["meshcore", "meshtastic"], **PDX)
        assert res["sources"]["meshcore"]["status"] == "ok"
        assert res["sources"]["meshtastic"]["status"] == "error"
        assert "connection refused" in res["sources"]["meshtastic"]["error"]
        assert {n["source"] for n in res["nodes"]} == {"meshcore"}

    def test_stale_copy_is_served_when_a_refresh_fails(self):
        now = [NOW]
        fail = [False]

        def fetch(url):
            if fail[0]:
                raise OSError("timed out")
            return meshcore_payload()

        r = reg.Registry(["meshcore"], fetch=fetch, clock=lambda: now[0], spawn=lambda fn: fn())
        r.query(["meshcore"], **PDX)
        fail[0] = True
        now[0] += reg.CACHE_TTL_S + 1
        res = r.query(["meshcore"], **PDX)
        assert res["sources"]["meshcore"]["status"] == "stale"
        assert res["count"] == 1

    def test_expired_copy_is_served_while_refreshing_in_background(self):
        now, calls, spawned = [NOW], [], []

        def fetch(url):
            calls.append(url)
            return meshcore_payload()

        r = reg.Registry(["meshcore"], fetch=fetch, clock=lambda: now[0], spawn=spawned.append)
        r.query(["meshcore"], **PDX)          # first fetch: inline
        now[0] += reg.CACHE_TTL_S + 1
        res = r.query(["meshcore"], **PDX)    # expired: served, refresh queued
        assert res["count"] == 1 and len(calls) == 1 and len(spawned) == 1
        spawned[0]()
        assert len(calls) == 2

    def test_off_by_default(self):
        assert reg.Registry.from_env({}).enabled == []
        assert reg.Registry.from_env({"NODE_REGISTRIES": " MeshCore , bogus "}).enabled == ["meshcore"]


class TestEndpoint:
    @pytest.fixture
    def client(self, monkeypatch):
        import routers.registry as router
        from server import app
        r, _ = make()
        monkeypatch.setattr(router, "registry", r)
        return TestClient(app)

    def test_query(self, client):
        res = client.get("/nodes/registry", params={**PDX, "sources": "meshcore"})
        assert res.status_code == 200
        body = res.json()
        assert body["count"] == 1 and body["nodes"][0]["name"] == "Hilltop RPT"
        assert body["sources"]["meshcore"]["attribution"]

    def test_sources(self, client):
        res = client.get("/nodes/registry/sources").json()["sources"]
        assert {s["id"]: s["enabled"] for s in res} == {"meshcore": True, "meshtastic": True}

    @pytest.mark.parametrize("box", [
        dict(south=46, west=-123, north=45, east=-122),   # inverted
        dict(south=30, west=-123, north=46, east=-122),   # too tall
        dict(south=45, west=-140, north=46, east=-122),   # too wide
    ])
    def test_bad_boxes(self, client, box):
        assert client.get("/nodes/registry", params=box).status_code == 422
