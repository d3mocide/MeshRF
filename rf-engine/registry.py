"""Public mesh node registries (MeshCore, Meshtastic) as a map overlay.

Off unless NODE_REGISTRIES lists sources (e.g. "meshcore,meshtastic"): it is
the only feature that makes rf-engine call the internet.

Registry positions are self-reported, often rounded on purpose (Meshtastic's
position precision) and sometimes stale, and none of the sources report an
antenna height. So every node carries its position uncertainty and when it
was last heard, and nothing here invents a height. Positions are passed
through exactly as published; they are never refined.

Each source is fetched at most once per CACHE_TTL_S, in the background
(warmed at startup), and parsed into compact records held in memory
(rf-engine is a single worker). When a refresh fails, the last good copy
keeps being served and is marked stale.
"""

import gzip
import json
import logging
import os
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

CACHE_TTL_S = 600          # one fetch per source per 10 minutes, at most
RETRY_AFTER_ERROR_S = 120  # don't hammer a source that is down
FETCH_TIMEOUT_S = 30
MAX_BODY_BYTES = 128 * 1024 * 1024
USER_AGENT = "meshRF-rf-engine (+https://github.com/d3mocide/MeshRF)"
M_PER_DEG = 111_320.0      # metres per degree of latitude (and of longitude at the equator)
MAX_NAME_LEN = 64


@dataclass(frozen=True)
class Source:
    id: str
    label: str
    url: str
    attribution: str
    parse: object  # callable(raw_json) -> list[dict]


# --- helpers -----------------------------------------------------------------

def _clean_name(value):
    """Registry names are free text from strangers: strip control chars, cap length."""
    if not isinstance(value, str):
        return None
    cleaned = "".join(ch for ch in value if ch.isprintable()).strip()
    return cleaned[:MAX_NAME_LEN] or None


def _iso(epoch_s):
    if not epoch_s:
        return None
    return datetime.fromtimestamp(epoch_s, tz=timezone.utc).isoformat().replace("+00:00", "Z")


def _valid_position(lat, lon):
    return (
        isinstance(lat, (int, float)) and isinstance(lon, (int, float))
        and -90 <= lat <= 90 and -180 <= lon <= 180
        and not (lat == 0 and lon == 0)  # "no fix" placeholder, not a real node
    )


def decimal_precision_m(value):
    """Half the step of the last published decimal, in metres (MeshCore publishes
    rounded decimal degrees: 4 decimals -> +-5.6 m, 2 -> +-557 m). JSON drops
    trailing zeros, so 48.0700 reads as 2 decimals: this errs on the side of
    more uncertainty, never less."""
    text = repr(float(value))
    decimals = len(text.split(".")[1].rstrip("0")) if "." in text else 0
    return round(0.5 * 10 ** -decimals * M_PER_DEG, 1)


def meshtastic_precision_m(bits):
    """Uncertainty radius for Meshtastic's position_precision (bits of the
    1e-7-degree integer kept). The firmware truncates to a cell of
    2^(32-bits) * 1e-7 degrees and reports its centre, so the node is within
    half a cell: 13 bits -> +-2.9 km, 16 -> +-364 m, 32 = full precision.
    Matches the precision table in the Meshtastic docs (Configuration ->
    Channels -> Position precision: 13 = 2.9 km, 16 = 364 m, 19 = 45 m)."""
    if not isinstance(bits, int) or bits <= 0 or bits > 32:
        return None
    if bits == 32:
        return 1.0  # full precision: GPS error dominates
    cell_deg = (2 ** (32 - bits)) * 1e-7
    return round(cell_deg / 2 * M_PER_DEG, 1)


# --- MeshCore ----------------------------------------------------------------

# MeshCore advert types (ADV_TYPE_* in the MeshCore firmware).
MESHCORE_KINDS = {1: "companion", 2: "repeater", 3: "room_server", 4: "sensor"}
MESHCORE_INFRA = {"repeater", "room_server"}


def parse_meshcore(raw):
    nodes = []
    for n in raw.get("nodes", []) if isinstance(raw, dict) else []:
        lat, lon = n.get("latitude"), n.get("longitude")
        if not _valid_position(lat, lon):
            continue
        kind = MESHCORE_KINDS.get(n.get("type"), "unknown")
        params = n.get("params") or {}
        updated_ms = n.get("updated_at")
        nodes.append({
            "id": f"meshcore:{n.get('public_key', '')[:16]}",
            "source": "meshcore",
            "name": _clean_name(n.get("name")),
            "kind": kind,
            "infrastructure": kind in MESHCORE_INFRA,
            "lat": float(lat),
            "lon": float(lon),
            "position_precision_m": max(decimal_precision_m(lat), decimal_precision_m(lon)),
            "altitude_m": None,
            "last_heard": updated_ms / 1000 if isinstance(updated_ms, (int, float)) else None,
            "radio": {
                "freq_mhz": params.get("freq"),
                "bw_khz": params.get("bw"),
                "sf": params.get("sf"),
                "cr": params.get("cr"),
            } if params else None,
            "hw_model": None,
        })
    return nodes


# --- Meshtastic (meshmap.net) ---------------------------------------------------

MESHTASTIC_INFRA = {"ROUTER", "ROUTER_LATE", "REPEATER", "ROUTER_CLIENT"}


def parse_meshmap(raw):
    nodes = []
    for node_id, n in (raw.items() if isinstance(raw, dict) else []):
        lat_i, lon_i = n.get("latitude"), n.get("longitude")
        if not isinstance(lat_i, int) or not isinstance(lon_i, int):
            continue
        lat, lon = lat_i / 1e7, lon_i / 1e7
        if not _valid_position(lat, lon):
            continue
        role = n.get("role") or "UNKNOWN"
        seen = [t for t in (n.get("seenBy") or {}).values() if isinstance(t, (int, float))]
        last = max(seen + [n.get("lastMapReport") or 0]) or None
        alt = n.get("altitude")
        nodes.append({
            "id": f"meshtastic:{node_id}",
            "source": "meshtastic",
            "name": _clean_name(n.get("longName")) or _clean_name(n.get("shortName")),
            "kind": role.lower(),
            "infrastructure": role in MESHTASTIC_INFRA,
            "lat": lat,
            "lon": lon,
            "position_precision_m": meshtastic_precision_m(n.get("precision")),
            # GPS altitude above mean sea level, as reported (often a phone's
            # GPS). Not an antenna height above ground.
            "altitude_m": alt if isinstance(alt, (int, float)) else None,
            "last_heard": last,
            "radio": {
                "region": n.get("region"),
                "modem_preset": n.get("modemPreset"),
            } if n.get("region") or n.get("modemPreset") else None,
            "hw_model": n.get("hwModel"),
        })
    return nodes


SOURCES = {
    "meshcore": Source(
        id="meshcore",
        label="MeshCore",
        url="https://api.meshcore.nz/api/v1/map/nodes",
        attribution="MeshCore map (map.meshcore.dev)",
        parse=parse_meshcore,
    ),
    "meshtastic": Source(
        id="meshtastic",
        label="Meshtastic",
        url="https://meshmap.net/nodes.json",
        attribution="meshmap.net (nodes heard on the public Meshtastic MQTT)",
        parse=parse_meshmap,
    ),
}


# --- fetching and caching --------------------------------------------------------

def _fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=FETCH_TIMEOUT_S) as resp:
        body = resp.read(MAX_BODY_BYTES + 1)
        if len(body) > MAX_BODY_BYTES:
            raise ValueError(f"response larger than {MAX_BODY_BYTES // (1024 * 1024)} MB")
        if resp.headers.get("Content-Encoding") == "gzip":
            body = gzip.decompress(body)
    return json.loads(body)


@dataclass
class _Entry:
    nodes: list = field(default_factory=list)
    fetched_at: float = 0.0
    error: str = None
    error_at: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock)


class Registry:
    def __init__(self, enabled, fetch=_fetch_json, clock=time.time, spawn=None):
        self.enabled = [s for s in enabled if s in SOURCES]
        self._fetch = fetch
        self._clock = clock
        self._spawn = spawn or (lambda fn: threading.Thread(target=fn, daemon=True).start())
        self._entries = {s: _Entry() for s in self.enabled}

    @classmethod
    def from_env(cls, env=os.environ):
        wanted = [s.strip().lower() for s in env.get("NODE_REGISTRIES", "").split(",") if s.strip()]
        unknown = [s for s in wanted if s not in SOURCES]
        if unknown:
            logger.warning(f"NODE_REGISTRIES: unknown source(s) {unknown}; known: {sorted(SOURCES)}")
        return cls(wanted)

    def _fetch_into(self, source_id):
        """Download and parse one source. Callers hold the entry's lock."""
        entry, src = self._entries[source_id], SOURCES[source_id]
        try:
            t0 = time.monotonic()
            nodes = src.parse(self._fetch(src.url))
            entry.nodes, entry.fetched_at, entry.error = nodes, self._clock(), None
            logger.info(f"Node registry {source_id}: {len(nodes)} nodes in {time.monotonic() - t0:.1f}s")
        except Exception as exc:  # network, HTTP, JSON: report, keep last good copy
            entry.error, entry.error_at = f"{type(exc).__name__}: {exc}"[:300], self._clock()
            logger.warning(f"Node registry {source_id} refresh failed: {entry.error}")

    def _background_refresh(self, source_id):
        entry = self._entries[source_id]
        if not entry.lock.acquire(blocking=False):
            return  # a refresh is already running
        try:
            self._fetch_into(source_id)
        finally:
            entry.lock.release()

    def _ensure(self, source_id):
        """Have data for a source. Only the very first fetch makes a request
        wait; after that an expired copy is served while a refresh runs in
        the background."""
        entry = self._entries[source_id]
        now = self._clock()
        if entry.error and now - entry.error_at < RETRY_AFTER_ERROR_S:
            return  # don't hammer a source that just failed
        if not entry.fetched_at:
            with entry.lock:  # concurrent first requests wait for one fetch
                if not entry.fetched_at:
                    self._fetch_into(source_id)
        elif now - entry.fetched_at >= CACHE_TTL_S:
            self._spawn(lambda: self._background_refresh(source_id))

    def warm(self):
        """Start fetching every enabled source in the background (at startup)."""
        for source_id in self.enabled:
            self._spawn(lambda s=source_id: self._background_refresh(s))

    def source_info(self):
        return [
            {"id": s.id, "label": s.label, "attribution": s.attribution, "enabled": s.id in self.enabled}
            for s in SOURCES.values()
        ]

    def query(self, sources, south, west, north, east, infra_only=True, max_age_days=30.0, limit=2000):
        now = self._clock()
        min_heard = now - max_age_days * 86400 if max_age_days else None
        out, status = [], {}
        for source_id in sources:
            src = SOURCES.get(source_id)
            if src is None:
                status[source_id] = {"status": "unknown_source"}
                continue
            if source_id not in self.enabled:
                status[source_id] = {"status": "disabled"}
                continue
            self._ensure(source_id)
            entry = self._entries[source_id]
            matched = [
                n for n in entry.nodes
                if south <= n["lat"] <= north and _in_lon_range(n["lon"], west, east)
                and (not infra_only or n["infrastructure"])
                and (min_heard is None or (n["last_heard"] or 0) >= min_heard)
            ]
            out.extend(matched)
            if entry.fetched_at:
                state = "stale" if entry.error else "ok"
            else:
                state = "error"
            status[source_id] = {
                "status": state,
                "fetched_at": _iso(entry.fetched_at),
                "error": entry.error,
                "matched": len(matched),
                "attribution": src.attribution,
            }
        out.sort(key=lambda n: -(n["last_heard"] or 0))  # most recently heard first
        truncated = len(out) > limit
        nodes = [dict(n, last_heard=_iso(n["last_heard"])) for n in out[:limit]]
        return {"nodes": nodes, "count": len(nodes), "truncated": truncated, "sources": status}


def _in_lon_range(lon, west, east):
    # A box crossing the antimeridian has west > east.
    return west <= lon <= east if west <= east else (lon >= west or lon <= east)


registry = Registry.from_env()
