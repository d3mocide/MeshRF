# MeshRF v2.0.0 - Cartographic Studio 3D UI, Full-Resolution Native ITM & Two-Container Stack

**Release Date**: December 21, 2026
**Type**: Major Release (Breaking Architecture & UI Overhaul)
**Focus**: A ground-up 2.0 overhaul across the entire stack — replacing Leaflet + deck.gl with MapLibre GL JS 3D terrain and a new Cartographic Studio UI, rebuilding RF Coverage and link physics on native full-resolution 10 m terrain with NTIA ITM, and simplifying deployment from five containers down to two.

---

## 🎯 Overview

### 🗺️ Cartographic Studio UI & 3D Terrain
- **MapLibre GL JS + 3D Terrain**: One-click **3D** mode with on-screen tilt/rotate camera controls, toggleable DEM relief hillshade, OpenFreeMap vector basemaps (`Vector Topo (3D)`, `Vector Light`) alongside CARTO & Esri styles, and a custom WebGL **3D Airborne Link Beam** showing vertical clearance curtains, red obstruction zones, and the suspended 1st Fresnel lower arc.
- **GIS Dark & GIS Light Themes**: Rebuilt with Tailwind CSS v4 using floating detached island panels, an always-visible `Global / Node A · TX / Node B · RX` editing scope bar with live ERP readout, a unified top tool dock (`1–4` hotkeys) with offline coordinate + place search, interactive hover-scrubbed terrain profiles synced to a map marker, and collapsible mobile bottom sheets.
- **31 LoRa Hardware & 21 Radio Presets**: Grouped presets across Heltec, RAKwireless, Seeed Studio, LilyGO, high-power base stations, and community builds — plus **MeshCore**, **Meshtastic (US 915 & EU 868)**, and **Reticulum (RNode)** modem profiles with automatic TX power clamping.
- **Smooth GPU-Draped Overlays & RF Sim Controls**: Replaced sparse DeckGL dots with smooth GPU-draped RGBA bitmaps across RF Coverage, Viewshed, and Site Analysis Coverage Scans. Added a dedicated RF Coverage inspector with a `2–100 km` Max Radius slider, live radius ring, Recalculate button, grid cell-size readout (`cellM`), calibrated Link Margin legend, server error display, and live cursor `RSSI / Margin / SNR` hover telemetry.

### 📡 Full-Resolution Native ITM & Physics Fixes
- **Server-Side RF Coverage (`POST /coverage`)**: Replaced the sub-sampled zoom-10 browser coverage loop with native NTIA ITM running on `rf-engine` over full-resolution 10 m terrain — every grid cell filled, missing elevation left transparent instead of treated as sea level, radius up to 100 km (`~1.6 s` at 25 km, `~3.7 s` at 50 km).
- **True Native NTIA ITM on `/calculate-link` & `pfl[0]` Fix**: Fixed the C++ ITM wrapper's profile interval count bug (previously 45–200 dB too high; now validated against NTIA's five published `p2p.csv` reference cases within 0.02 dB), compiled real NTIA ITM natively in `rf-engine`, wired ground/climate/reliability parameters from the frontend, and upgraded link profiles to 10 m sampling up to 200 km.
- **25x Faster Radial-Sweep Multi-Site Viewshed**: Replaced coarse 15-sample checks with 10 m radial sweeps including earth curvature (matching brute-force 10 m checks within 0.3%, dropping a 3-site 5 km scan from `16.6 s` to `0.6 s`).
- **Native GeoTIFF Elevation Reads**: `rf-engine` reads local GeoTIFFs directly with bilinear interpolation (fixing 60–180 m summit clipping) and returns explicit HTTP 422 errors rather than inventing 0 m sea level when terrain data is missing.

### 🐳 Two-Container Stack & Security Hardening
- **Two Containers Instead of Five**: Removed OpenTopoData, Redis, and Celery (`app` + `rf-engine` only). Multi-Site scans run in an in-process `spawn` worker pool (`JOB_WORKERS`).
- **Zero Production npm Audit Findings**: Upgraded to Python 3.13, Node ≥ 22.12, Vite 8, Vitest 5, pinned Docker base digests, SHA-pinned GitHub Actions, hashed Python lockfiles, and Emscripten 7.0.5 reproducible WASM builds.

---

## 🔄 Upgrading from 1.x

1. Replace `docker-compose.yml` with the new two-service file (`app` and `rf-engine`).
2. Leave your elevation files where they are (`./data/<dataset>/` is preferred for new installs; the 1.x `./data/opentopodata/<dataset>/` layout continues to work automatically).
3. Run `docker compose up -d --remove-orphans` to remove the old `redis`, `worker`, and `opentopodata` containers.
4. Check `http://<host>/api/health` to confirm your elevation files are loaded. See [ELEVATION_GUIDE.md](ELEVATION_GUIDE.md) for details.

---

**Full Changelog**: [CHANGELOG.md](CHANGELOG.md)
**Previous Release**: [v1.17.1](https://github.com/d3mocide/MeshRF/releases/tag/v1.17.1)
