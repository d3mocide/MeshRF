# MeshRF v2.1.0 - Public Node Overlay & Production Map Fixes

**Release Date**: December 21, 2026
**Type**: Minor Release (Feature + Bug Fixes)
**Focus**: Plan links to repeaters that already exist by pulling public MeshCore and Meshtastic nodes onto the map, and fix the two nginx bugs that broke the map in 2.0.0 production deployments.

---

## 🎯 Overview

### 📍 Public Node Overlay
- **MeshCore and Meshtastic nodes on the map**: A **Public Nodes** toggle shows nodes from the MeshCore map and meshmap.net for the current view, with source, type and age filters. Defaults to infrastructure (repeaters, room servers, routers) heard in the last 30 days, so personal nodes at people's homes stay off the map.
- **Honest positions**: Each node is drawn with a circle showing how precisely its position is published. Meshtastic positions are often blurred to ±0.4–3 km; the node card warns when a position is too rough to plan with.
- **Use as Node A / B**: Start a link from a public node. Since no registry publishes antenna height, meshRF asks for the height above ground before placing it, with no made-up default.
- **Off unless you enable it**: Set `NODE_REGISTRIES=meshcore,meshtastic` on `rf-engine`. It is the only feature that contacts the internet. The engine refreshes each registry at most every 10 minutes and keeps the last good copy if one is unreachable. See [Documentation/node-registry.md](Documentation/node-registry.md).

### 🐛 Fixes for 2.0.0 Production Deployments
- **Basemaps returned 500 for every tile**: the nginx tile proxy set the CARTO host after a `rewrite ... break`, so tiles were requested from an empty host.
- **Map worker failed to load** (`Failed to load module script ... application/octet-stream`): nginx now serves MapLibre's `.mjs` worker as JavaScript.
- **Installed copies stuck on the old version**: the service worker now caches the map worker with the app that loads it, missing assets return a 404 instead of the app page, and `env-config.js` (deploy-time settings) is never frozen in the cache.

### 🧪 Release Gate & Unraid
- **Production smoke test**: `scripts/smoke-prod.sh` runs the real production images against synthetic terrain (nginx, the `/api` proxy, elevation, ITM, coverage, a headless browser). Images are only published once it passes on amd64 and arm64.
- **Unraid templates** for both containers, with a setup guide in [`unraid/`](unraid/README.md).

---

## 🔄 Upgrading from 2.0.0

Pull the new images (`ghcr.io/d3mocide/meshrf:v2.1.0` and `ghcr.io/d3mocide/meshrf-rf-engine:v2.1.0`, or `latest`) and recreate the containers. No configuration changes are required. To turn on the node overlay, add `NODE_REGISTRIES=meshcore,meshtastic` to `rf-engine`'s environment.

---

**Full Changelog**: [CHANGELOG.md](CHANGELOG.md)
**Previous Release**: [v2.0.0](https://github.com/d3mocide/MeshRF/releases/tag/v2.0.0)
