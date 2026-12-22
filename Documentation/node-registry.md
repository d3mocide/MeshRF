# Public Node Overlay (node registries)

Shows nodes from public registries on the map, so you can plan links to
repeaters that already exist. Off unless the RF Engine has
`NODE_REGISTRIES` set (e.g. `meshcore,meshtastic`). This is the only feature
that makes the engine contact the internet.

| Source id | Registry | What it has |
| --- | --- | --- |
| `meshcore` | MeshCore map (`api.meshcore.nz`) | Repeaters, room servers, companions, sensors. Positions to ~4 decimals. No altitude. |
| `meshtastic` | meshmap.net | Only nodes heard on the public Meshtastic MQTT. Positions usually blurred by the owner (±0.4–3 km). GPS altitude (MSL). |

The engine downloads each registry at most every 10 minutes, in the
background (the first download is started when the engine starts), and
keeps the last good copy if a registry is unreachable.

## In the app

1. Click **Public Nodes** in the map toolbar (it only appears when the engine
   has a source enabled). The filter button next to it picks sources, node
   types and maximum age.
2. Each node is drawn with a circle showing how precisely its position is
   known. Click a node for its details (type, uncertainty, last heard,
   radio settings).
3. **Use as Node A / Use as Node B** asks for the antenna height above
   ground before placing it. There is no default: guess it from the site
   (roof, mast, tower). Positions known only to ±500 m or worse are flagged
   in the card; treat any link to them as rough.
4. The map's bottom bar credits the registries whose nodes are on screen.

## What the numbers mean (read before using a node in a link)

- **Positions are as published.** `position_precision_m` is the radius the
  node is within. Meshtastic nodes are often only known to ±2.9 km, which
  makes them unusable as link endpoints; the UI must show that.
- **No antenna height.** No registry reports one. `altitude_m` (Meshtastic
  only) is GPS height above sea level, often from a phone; it is not a
  height above ground. When a registry node becomes a link endpoint, the
  user sets its antenna height.
- **Nodes go stale.** `last_heard` is when the registry last saw the node.
  The default filter drops anything older than 30 days.
- **Privacy.** By default only infrastructure (repeaters, room servers,
  Meshtastic `ROUTER`/`ROUTER_LATE`/`REPEATER`) is returned; personal
  nodes are often at someone's home.

## API

### `GET /api/nodes/registry/sources`

```json
{"sources": [
  {"id": "meshcore", "label": "MeshCore", "attribution": "MeshCore map (map.meshcore.dev)", "enabled": true},
  {"id": "meshtastic", "label": "Meshtastic", "attribution": "meshmap.net (...)", "enabled": false}
]}
```

Use it to decide whether to show the overlay toggle at all, and which
sources to offer.

### `GET /api/nodes/registry`

Query parameters:

| Param | Default | Notes |
| --- | --- | --- |
| `south`, `west`, `north`, `east` | required | Map bounds in degrees. Max 10° per side (422 otherwise: ask the user to zoom in). `west > east` means the box crosses the antimeridian. |
| `sources` | `meshcore,meshtastic` | Comma-separated ids. |
| `infra_only` | `true` | `false` also returns companions, clients, home bases. |
| `max_age_days` | `30` | `0` = no age filter. |
| `limit` | `2000` | Max 5000. Most recently heard first; `truncated: true` if cut. |

Rate limit: 30 requests/minute per client. Debounce map moves.

Response:

```json
{
  "nodes": [
    {
      "id": "meshcore:b89a47a368f6502b",
      "source": "meshcore",
      "name": "Hilltop Repeater",
      "kind": "repeater",
      "infrastructure": true,
      "lat": 45.5339,
      "lon": -122.836,
      "position_precision_m": 55.7,
      "altitude_m": null,
      "last_heard": "2026-12-22T06:03:00Z",
      "radio": {"freq_mhz": 910.525, "bw_khz": 62.5, "sf": 7, "cr": 5},
      "hw_model": null
    }
  ],
  "count": 1,
  "truncated": false,
  "sources": {
    "meshcore": {"status": "ok", "fetched_at": "2026-12-22T06:06:29Z", "error": null, "matched": 1,
                 "attribution": "MeshCore map (map.meshcore.dev)"}
  }
}
```

Field notes:

- `kind`: MeshCore `repeater`, `room_server`, `companion`, `sensor`;
  Meshtastic the lower-cased role (`router`, `router_late`, `client`,
  `client_base`, ...).
- `radio`: MeshCore `{freq_mhz, bw_khz, sf, cr}`; Meshtastic
  `{region, modem_preset}`; `null` if unknown.
- `name` is free text from strangers (control characters stripped, max 64
  chars). Render it as text, never as HTML.
- `sources[id].status`: `ok`; `stale` (refresh failed, serving the last good
  copy, see `error`); `error` (no data yet, see `error`); `disabled`
  (not in `NODE_REGISTRIES`); `unknown_source`.
- Show each source's `attribution` on the map while its nodes are visible.
