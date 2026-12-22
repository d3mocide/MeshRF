# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.0] - 2026-12-21

Public node overlay, plus the fixes for 2.0.0's production map.

### Fixed

- **Browsers that had 2.0.0 installed kept failing after the fix.** The service worker kept serving the old app, which asked for a map worker file the server no longer had, and nginx answered with the app page instead of a 404. Missing `/assets/` files are now a 404, `index.html` and `sw.js` are always revalidated, the map worker is cached together with the app that loads it, and `env-config.js` is no longer frozen by the service worker (deploy-time settings apply on the next load).
- **The map's background worker failed to load in production ("Failed to load module script ... application/octet-stream").** nginx served MapLibre's `.mjs` worker without a JavaScript MIME type. It is now served as `text/javascript`.
- **Basemaps failed to load in 2.0.0 (every map tile returned 500).** The tile proxy set the CARTO host after a `rewrite ... break`, which stops nginx from running the `set`, so tiles were requested from an empty host. A test now checks this ordering in `nginx.conf`.

### Added

- **Unraid templates** for both containers, with a setup guide (`unraid/`).
- **Public node overlay (backend).** `GET /nodes/registry` returns public MeshCore and Meshtastic (meshmap.net) nodes for the map area, with position uncertainty and last-heard time. Off unless `NODE_REGISTRIES` is set, since it is the only feature that contacts the internet. Defaults to infrastructure nodes heard in the last 30 days. See [Documentation/node-registry.md](./Documentation/node-registry.md).
- **Public node overlay (UI).** Adds a map toolbar toggle (shown only for enabled registry sources) with source/type/age filters, debounced & padded viewport reloading under the 30 req/min limit, per-node position uncertainty circles, last-heard timestamps, on-map source attribution, plain-text rendering of stranger-authored names, and "Use as Node A/B" link placement that prompts for antenna height AGL.
- **Release gate.** `scripts/smoke-prod.sh` runs the production images (nginx, the `/api` proxy, ITM, coverage, a headless browser) against synthetic terrain. Images are only published after it passes on amd64 and arm64; it would have caught both 2.0.0 map bugs.

### Changed

- The sidebar version badge now comes from `package.json` instead of being hardcoded.

## [2.0.0] - 2026-12-21

meshRF 2.0: two containers instead of five, and terrain at the full resolution of your data.

### Upgrading from 1.x

1. Replace `docker-compose.yml` with the new one. It has two services, `app` and `rf-engine`.
2. Leave your elevation files where they are. `rf-engine` mounts `./data` read-only and reads the files itself. New installs put them in `./data/<dataset>/` (for example `./data/ned10m/`); the 1.x location `./data/opentopodata/<dataset>/` is still found, with a log note. To switch, move the folder: `mv data/opentopodata/ned10m data/ned10m`.
3. `docker compose up -d --remove-orphans` removes the old `redis`, `worker` and `opentopodata` containers.
4. Check `http://<host>/api/health`. It should report your file count; `"degraded"` means no elevation files were found. See [ELEVATION_GUIDE.md](./ELEVATION_GUIDE.md).

You can delete `./redis_data`, the `rf_cache` volume and `data/opentopodata/config.yaml`. `REDIS_*` and `ELEVATION_API_URL` are no longer used.

### Removed

- **The OpenTopoData container.** `rf-engine` reads the elevation files directly (see Fixed), so the separate elevation service, our fork of it (`d3mocide/opentopodata`, now archived), its image `meshrf-opentopodata` and the on-disk tile cache are gone. There is deliberately no fallback elevation source: without files, terrain requests fail with a clear error instead of returning coarse or made-up heights.
- **Redis and the Celery worker.** Multi-Site scans run in a process pool inside `rf-engine` (`JOB_WORKERS`, default 2), so other API requests stay responsive while a scan runs. The SSE progress protocol is unchanged.
  - Scan jobs are held in memory: a scan running during an engine restart reports an error and must be re-run. Unknown task ids now return an error event instead of staying "pending" forever.
- **Unused code.** These are no longer part of the project:
  - The browser RF coverage engine (`calculate_rf_coverage` in the WASM), which is replaced by the server-side engine.
  - The unbound WASM site planner and its worker handlers.
  - The broken native C++ test target (`libmeshrf/Dockerfile.test`, `main.cpp`).
  - `greedy_coverage` and unused models in `rf-engine`.
  - The icon generator script, along with stale sample files (`test_nodes.csv`, `rf-engine/test_optimize.json`, an old `public/rf-engine/meshrf/meshrf.js` copy).
  
  `public/meshrf.wasm` shrinks from 114 KB to 105 KB. ITM and viewshed outputs are byte-identical.

### Security

- **Production npm audit: 12 findings → 0.** Every high-severity finding came through `@deck.gl/geo-layers` (3D Tiles / glTF / texture loaders), which the app never imported; it and the also-unused `geotiff` were removed.
- `rf-engine` moved off Python 3.9, which stopped receiving security fixes in October 2025.
- Docker base images pinned by digest, GitHub Actions pinned to commit SHAs, Python installs verified against hashed lockfiles, and published images carry SBOM and provenance attestations.

### Fixed

- **RF Simulator UI & audit items (BUG-1–BUG-4, FEAT-1–FEAT-3)**: Removed per-load WASM timestamp cache-busting (`useWasmITM`), surfaced server/analysis errors in the RF Coverage inspector, replaced DeckGL dot rendering with a smooth GPU-draped RGBA bitmap overlay (rendering `-999` unknown cells as transparent), added a dedicated RF Coverage Max Radius slider (`2–100 km`) with live radius ring, Recalculate button, grid cell-size readout (`cellM`), and calibrated Link Margin legend, and forwarded ground/climate/reliability parameters to `/api/calculate-link` for server-side ITM.
- **UI & mobile polish**: Fixed Candidate Link Profile modal dismissing on internal clicks, Site Analysis `ScoringWeights` showing `0.5%` instead of `50%`, imperial/metric unit display inconsistencies across Viewshed/Results/Optimization/Environment controls, Multi-Site node creation failing over non-HTTPS LAN origins (`crypto.randomUUID` fallback), stale Viewshed observer antenna height on recalculate, and MapLibre scale bar overlap with mobile bottom sheets and guidance prompts.
- **RF Coverage rebuilt on the server.** The browser coverage engine used zoom-10 map tiles as terrain (one elevation every ~108 m), computed only every 4th pixel each way (dots ~430 m apart, the rest empty), and ran ITM once for every point along every path to keep only the last result. Coverage is now computed by rf-engine (`POST /coverage`) with NTIA ITM over the full-resolution elevation data: rays sampled every 10 m, every grid cell filled, areas without terrain data left blank instead of treated as sea level, radius up to 100 km. 25 km takes about 1.6 s, 50 km about 3.7 s.
- **The server's "ITM" model was Bullington.** `model: "itm"` on `/calculate-link` (Link Analysis with the server ITM option) silently returned FSPL plus Bullington knife-edge diffraction. rf-engine now runs NTIA's reference ITM, compiled from the same source as the browser engine; the two agree to 0.001 dB on real profiles, and both match NTIA's published reference cases. On a diffraction path (Bend → Tumalo Mountain) the difference is 33 dB (171 vs 138 dB). `/calculate-link` accepts `epsilon`, `sigma`, `climate`, `time_pct`, `loc_pct` and `sit_pct` for ITM.
- **Link analysis sampled terrain every ~370 m on long links.** `/calculate-link` used 100 profile points whatever the distance. It now samples every 10 m (up to 200 km) for the loss and clearance calculation, and returns at most 512 points for the chart, keeping the highest terrain in each segment so the worst obstruction stays visible.
- **ITM path loss was 45–200 dB too high (Link Analysis ITM, RF Coverage, batch ITM).** The C++ wrapper told ITM the profile had one more interval than it did, so ITM read an elevation past the end of the terrain profile (0 m, or past the buffer on the last point) and treated the receiver as sitting at sea level, buried under the real terrain. Flat terrain at 100 m elevation, 915 MHz, 5 km, 10 m/2 m antennas: 188.8 dB before, 121.9 dB now, which matches the plane-earth two-ray value. ITM is now checked against NTIA's five published point-to-point reference cases (within 0.02 dB; four of them were off by 65–114 dB before). Coverage maps will reach noticeably further than in 1.x. Viewshed was not affected.
- **Multi-Site coverage was overstated by 13–126% and took 5–25 s per site.** The server viewshed checked each grid cell's line of sight with only 15 terrain samples (one every ~330 m at 5 km), so ridges between samples were skipped, and it made one small elevation request per cell. It now uses a radial sweep: rays from the site, sampled every 10 m, with a running horizon angle that includes earth curvature. On real NED terrain the visible area matches a brute-force 10 m check within 0.3%, and a 10 km viewshed takes about 1 s instead of 25 s (a 3-site scan at 5 km: 16.6 s → 0.6 s). Coverage areas and site rankings will change, mostly downward.
- **Terrain was sampled every ~460 m, whatever data you supplied.** rf-engine asked OpenTopoData for a 16×16 grid per zoom-12 map tile and interpolated between those points. That shaved 60–180 m off summits (Mount Hood 3295 m instead of 3421 m, Shasta 4145 m instead of 4313 m) and could flip link verdicts: a 37 km Portland (Rocky Butte) → Larch Mountain link came out blocked with 17.3 dB of diffraction loss when the 10 m terrain gives clear line of sight. rf-engine now reads the elevation GeoTIFFs directly, at their native resolution (10 m for NED), with bilinear interpolation. It matches OpenTopoData's own full-resolution answer at every reference point tested. This affects link analysis, Multi-Site scans, site optimisation, the elevation endpoints and the terrain tiles behind RF Coverage.
- **Missing elevation no longer becomes 0 m.** Points outside the elevation data, NODATA voids and failed elevation lookups used to come back as sea level, so a link into an uncovered area looked like flat ground. The API now answers HTTP 422 (`"error": "elevation_unavailable"`) with a message naming the point; terrain tiles with no data at all return 404. Map tiles that are only partly covered still have their gaps filled from the nearest valid cell (Terrain-RGB has no "no data" value), and the engine logs it.
- **The app container exited if `rf-engine` (or, offline, the CARTO host) wasn't resolvable when nginx started.** Upstreams now resolve per request, so the UI comes up regardless of start order and recovers when the engine appears. `RF_ENGINE_URL` makes the backend location configurable (e.g. for Unraid).
- **UI-only changes never republished the app image.** The publish workflow's change filter missed `.jsx`, `.css`, `.wasm`, `nginx.conf` and `docker-entrypoint.sh`.
- Backend CI failed on every run because GitHub runners no longer provide Python 3.9.

### Changed

- **MeshRF 2.0 Cartographic Studio UI & MapLibre GL JS 3D Map**: Replaced Leaflet + deck.gl with MapLibre GL JS (`maplibre-gl`) and Tailwind CSS v4. Added floating detached island panels (`GIS Dark` default + `GIS Light` toggle), an always-visible `Global / Node A · TX / Node B · RX` scope bar with live ERP readout, a unified top tool dock with offline coordinate + place search (`1–4` hotkeys), interactive hover-scrubbed terrain profiles synced with a map marker, collapsible mobile bottom sheets, and smooth bilinear RGBA canvas rendering for RF Coverage, Viewshed, and Site Analysis heatmaps.
- **rf-engine**: Python 3.13 (Debian trixie). Dependencies are locked with hashes via `uv` (`requirements.in` → `requirements.txt`). Unused system packages (SPLAT!, system GDAL, compilers, BLAS) were dropped (rasterio brings its own GDAL), and the container runs as a non-root user. Path-loss and link-analysis output is bit-identical to the previous image across 14,833 test values.
- **Frontend**: Vite 8 (Rolldown), Vitest 5, MapLibre GL JS 6, Tailwind CSS 4, lucide-react 1, react-chartjs-2 6 and other current releases, all pinned to exact versions. Node ≥ 22.12 (`.nvmrc`: 24). ESLint stays on 9.x until `eslint-plugin-react` supports 10.
- **WASM build** pinned to Emscripten 7.0.5 and made reproducible (`scripts/build-wasm.sh`). The rebuilt engine is bit-identical in output to the previous binary across 123,264 ITM / coverage / viewshed values.
- Dependabot covers npm, pip, Docker base images and GitHub Actions: monthly, grouped, with a 7-day cooldown.

### Added

- **3D Terrain, Hillshade & Airborne 3D Link Beam**: One-click `3D` terrain mode with on-screen tilt/rotate camera controls, toggleable DEM relief hillshade, OpenFreeMap vector basemaps alongside CARTO/Esri styles, and a custom WebGL 3D link beam with vertical clearance curtain and suspended 1st Fresnel lower arc.
- **Expanded Hardware, Antenna & Radio Presets**: Added 31 grouped LoRa mesh boards (Heltec, RAKwireless, Seeed Studio, LilyGO, high-power base stations, community builds), expanded antenna presets, and 21 grouped radio presets spanning **MeshCore**, **Meshtastic (US 915 & EU 868)**, and **Reticulum (RNode)** with TX power auto-clamped to the selected board's max output.
- `wasmGolden.test.js`: 72 ITM cases, RF coverage and viewshed checked against captured values (±0.001 dB), so a compiler bump or refactor that changes the physics fails CI.
- `AGENTS.md` (with `CLAUDE.md` / `GEMINI.md` importing it) and skills for rebuilding the WASM engine, updating dependencies and cutting releases.

## [1.17.1] - 2026-09-13

### Added

- **CARTO Basemap API Key Support**: CARTO began requiring an API key for its raster basemaps in August 2026; without one the `dark`, `dark_green` and `light` styles render with an "API KEY REQUIRED" watermark. Set `CARTO_API_KEY` in `.env` (free key: <https://carto.com/basemaps/apikey/>). The key is applied **server-side only** — the browser requests tiles from a same-origin `/basemaps/...` path, and Nginx (production) or the Vite dev/preview server (development) appends the key on the way to CARTO. It is therefore absent from the JS bundle, from `env-config.js` and from anything visible in devtools. The variable is deliberately *not* `VITE_`-prefixed, since Vite inlines those into the client bundle.
  - Nginx caches proxied tiles locally (30 days, 512 MB) so repeat views do not spend the account's monthly quota, and the proxy clears any client-supplied query string so a caller cannot substitute their own key. The location regex only accepts well-formed `{style}/{z}/{x}/{y}.png` paths, so it cannot be driven as a general-purpose open proxy.
  - `nginx.conf` is now a template rendered by `docker-entrypoint.sh` at container start, so the key is supplied at deploy time rather than baked into the published image.
- `MAP_ZOOM` configures the initial zoom level, alongside the now-working `MAP_LAT` / `MAP_LNG`.
- `src/utils/runtimeConfig.js` centralizes runtime configuration lookups (`window._env_` → `import.meta.env.VITE_*` → default), with range validation for numeric settings and unit tests covering both layers.

### Fixed

- **Map center environment variables had no effect** ([#23](https://github.com/d3mocide/MeshRF/issues/23)): `MapContainer` hardcoded Portland, OR and never read `VITE_MAP_LAT` / `VITE_MAP_LNG`. Two separate faults were involved — the variables were unused in the source, and `VITE_`-prefixed variables are inlined by Vite at *build* time, so setting them in `docker-compose.yml` could never reach the prebuilt image regardless. The initial view now resolves through `runtimeConfig`, and `docker-entrypoint.sh` writes `MAP_LAT` / `MAP_LNG` / `MAP_ZOOM` into `env-config.js` at container start. `VITE_MAP_LAT` / `VITE_MAP_LNG` are still accepted as deprecated aliases. Invalid or out-of-range values now warn and fall back to the default instead of handing Leaflet a `NaN`.
- `public/env-config.js` no longer ships populated defaults. Because `window._env_` takes priority over `import.meta.env`, its baked-in values silently shadowed the `VITE_*` variables during `npm run dev` — part of why the map-center settings appeared to do nothing.
- `vite preview` had no proxy configuration, so a built app served through it lost both `/api` and basemap proxying. Both servers now share one proxy definition.
- `docker-entrypoint.sh` rendered `nginx.conf` with `envsubst`, which comes from gettext and is not guaranteed to be present in the nginx base image — a missing binary would crash-loop the container on every start. Rendering now uses `sed`, which is part of busybox, with the substitution escaped so an API key containing `&`, `|` or `\` still renders correctly.

### Changed

- **`.env.example` rewritten**. It previously documented only two elevation variables and omitted everything else the stack actually reads. It now covers the basemap key, frontend defaults, elevation, Redis and dev-only settings, and Compose substitutes from it (`${MAP_LAT:-45.5152}`), so one `.env` drives both the production and development stacks.
- `README.md` version corrected to match `package.json` (was pinned at v1.16.1), configuration table rebuilt — it listed a `dark_matter` style that does not exist and omitted `topo_dark`, `MAP_ZOOM`, `ELEVATION_*`, `REDIS_PASSWORD` and `ALLOWED_HOSTS` — and a Basemap API Key section added.
- `MAP_STYLES` moved out of the `MapContainer` render body; it was rebuilt on every render, and the repeated attribution strings are now shared constants.
- `ALLOWED_HOSTS` removed from `docker-compose.yml` and added to `docker-compose.dev.yml`. It is a Vite dev-server option and had no effect on the production image, which serves through Nginx.

### Removed

- `VITE_ELEVATION_DATASET` read from `src/utils/elevation.js`. The `/elevation-batch` endpoint ignores the `dataset` field in the request body — dataset selection is made server-side by the rf-engine's `ELEVATION_DATASET` — so the variable configured nothing.

### Documentation

- `Documentation/README.md` linked to `elevation-scan.md`, which has never existed; the tool is now Site Analysis. Added the missing Tool Interactions and PWA guide links, and `link-analyzer.md` to the README's documentation list.
- `interactions.md` had a duplicated step 3/4 from a copy-paste error, and still referred to the renamed "Elevation Scan" tool. Its closing tip recommended Hata for verifying links, which assumes flat terrain; it now points at Bullington/ITM.
- `hardware-settings.md` was missing the Lilygo T-Deck and Custom Device presets, misnamed "Station G2 (High Power)", and documented no cable types despite the cable loss calculator shipping six. Preset names and gains realigned with `src/data/presets.js`.
- `site-analyzer.md` Multi-Site section predated the Inter-Node Link Matrix, Mesh Topology, Marginal Coverage and per-node coverage colors that the README already advertised.
- `rf-simulator.md` did not mention that coverage is computed with WASM ITM, nor the Ground Type / Climate Zone / Reliability inputs. `link-analyzer.md` gained the Reliability parameter.

## [1.17.0] - 2026-08-06

### Added

- **Per-Node Coverage Visualization (P6-1)**: Multi-Site Analysis composite overlay now renders each selected node's coverage as a distinct color instead of one flat cyan mask, so overlapping/redundant sites are visually distinguishable. Simulation node markers and the Sites results table are color-matched to the same coverage patches.
- **Client-Side Hata & FSPL (P3-1)**: Okumura-Hata is now implemented in JavaScript (`src/utils/math/hata.js`), mirroring the Python engine term-for-term. The Link Analysis tool resolves the `fspl` and `hata` models locally instead of calling `/api/calculate-link`, so both remain usable with no backend -- including offline/PWA use. `bullington` and server-side `itm` still use the backend, which applies clutter height and k-factor to the terrain profile.
- **COST 231-Hata Extension (P4-2)**: Hata coverage extended from 150-1500 MHz to 150-2000 MHz. Selecting "Hata" automatically dispatches to COST 231 at or above 1500 MHz in both the frontend and `rf-engine`; `cost231` is also accepted as an explicit backend model. COST 231 defines only the 3 dB metropolitan correction, so choosing a suburban or rural environment above the crossover now raises an explicit warning rather than silently reusing the Okumura-Hata corrections.
- **WASM ITM for Batch Reports (P3-3)**: Batch Processing gained a propagation-model selector. Choosing Longley-Rice ITM runs the same WASM engine as Link Analysis over a 100-point terrain profile (vs 20 for Bullington), honouring Ground Type and Climate Zone, so batch numbers agree with single-link analysis. The engine loads lazily on selection, and a link that fails ITM falls back to Bullington instead of failing the report.
- **Per-Node Configs in Batch CSV (P3-4)**: Batch CSV import now accepts optional `Antenna_Height`, `Antenna_Gain`, `TX_Power`, `Device` and `Antenna` columns (with aliases such as `Height`/`AGL`/`Gain`/`Power`, and loose preset-name matching so `HELTEC_V3`, `heltec-v3` and `Heltec V3` all resolve). Values are merged over the global A/B config field-by-field; blank cells and existing three-column files behave exactly as before. The sidebar reports how many loaded nodes carry an override.
- Mesh report CSV now includes `Model`, `PathLoss_dB`, and the per-node TX/RX heights, gains and TX power, plus a progress bar while the report runs.
- **Probabilistic / Variability Modes (P4-6)**: ITM's time/location/situation variability was hardcoded to 50/50/50; it is now user-selectable via a **Reliability** control in the Environment sidebar -- Best Case (10/10/10), Typical (50/50/50, default) and Reliable (90/90/90). The mode applies to Link Analysis, RF Coverage and batch ITM reports, and batch rows record which mode produced them. On a synthetic ridge profile at 915 MHz this spans roughly 20 dB (193.5 / 203.8 / 213.7 dB).
  - Required C++ changes: `time_pct`, `loc_pct`, `sit_pct` and `mdvar` added to `LinkParameters`, exposed through Embind, and threaded into `calculate_rf_coverage` (which gained three trailing arguments). All default to the previously hardcoded values, so callers that ignore them are unchanged -- a call that never sets the new fields returns a bit-identical result to an explicit 50/50/50.
  - `public/meshrf.wasm`, `libmeshrf/js/meshrf.wasm` and `libmeshrf/js/meshrf.js` are regenerated. See ROADMAP.md P4-6 for the rebuild command.

### Changed

- **Backend**: Refactored `rf-engine/core/viewshed_proc.py` to share a single pixel-projection helper instead of three near-identical copies of the same coordinate-mapping logic.
- Added `eslint-plugin-react`'s `jsx-uses-vars` rule to `eslint.config.js` -- the previous config had no way to recognize JSX component usage, producing ~100 false-positive "unused import" warnings that were masking real ones.
- Added a `ci.yml` GitHub Actions workflow that runs frontend lint/test/build and the `rf-engine` pytest suite on every push and PR to `dev`/`main`.
- `useWasmITM` accepts an `enabled` flag so always-mounted panels can defer loading the WASM module until ITM is actually selected, keeping it off the startup path.
- Hata validity warnings in the Link Analysis panel are driven by a single `getHataValidity` helper instead of inline thresholds, so they track the active model variant.
- Mesh report export writes via a Blob instead of a `data:` URI and escapes CSV fields, so node names containing commas or quotes no longer corrupt the report.

### Fixed

- Bullington diffraction loss was never shown for the Hata model in `LinkLayer`: the check compared against `'Hata'` while the model value is lowercase `'hata'`, so the condition could never be true.

- Dead `elevation` variable, unused caught SSE-parse error, and stale `eslint-disable` directives now flagged/cleaned up now that lint output is trustworthy again.
- `ROADMAP.md` had a duplicated P5-6/P5-7 section from a copy-paste error.
- `README.md` linked to `Documentation/pwa-guide.md`, which never existed; the guide has been written.
- Resolved all production `npm audit` findings (critical `fast-xml-parser` via `@loaders.gl/xml`, high-severity `lodash`, moderate `protocol-buffers-schema`) and the dev-tooling findings (`vite`, `vitest`, `brace-expansion`).

### Removed

- Dropped `itmlogic` from `rf-engine/requirements.txt` -- it was declared but never imported (tracked as ROADMAP P4-1; re-add when that's implemented).

## [1.16.1] - 2026-02-26

### Fixed

- **UI Event Handlers**: Fixed a widespread bug where Leaflet's `disableClickPropagation` broke UI interactions in overlapping panels and controls. Updated `LinkAnalysisPanel`, `BatchNodesPanel`, `ViewshedControl`, `OptimizationResultsPanel`, `OptimizationSettingsPanel`, and `ProfileModal` to use React's capture-phase event handlers (`onClickCapture`, `onMouseDownCapture`, etc.) to bypass Leaflet's event stopping.

## [1.16.0] - 2026-02-26

### Changed

- **Major Codebase Refactoring**: Executed a comprehensive restructuring of both frontend and backend architectures to improve modularity, maintainability, and testing.
  - **Frontend Core**: Decomposed large monoliths (`MapContainer.jsx`, `Sidebar.jsx`) into focused sub-components. Implemented Facade pattern for global context (`RFContext.jsx`).
  - **Backend API**: Refactored `server.py` into modular API routers (`analysis.py`, `elevation.py`, `tasks.py`, `optimization.py`).
  - **Math & Physics Modules**: Split `rfMath.js` into targeted utility files (`fspl.js`, `fresnel.js`, `lora.js`, `bullington.js`, etc.) while maintaining backward compatibility.
  - **State & Hooks**: Standardized Web Worker communication with `useWorkerState.js` and abstracted tile fetching logic.
  - **Data Processing**: Consolidated all CSV parsing, importing, and exporting logic into dedicated utilities.

### Fixed

- **Link Analysis UI**: Resolved a click-through bug where adjusting settings in the Link Analysis floating panel would inadvertently interact with the map underneath and place new nodes.

## [1.15.5] - 2026-02-15

### Fixed

#### Backend (Python)

- **SSE Infinite Loop**: Added max iteration count (600 polls = 5 min timeout) to `/task/{task_id}/status` endpoint to prevent indefinite HTTP connections when tasks don't exist or workers die.
- **Silent Exception Swallowing**: Replaced bare `except` blocks in `calculate_viewshed` with structured logging, warning messages, and error count summaries.
- **False-Positive Perfect Links**: Added evaluation flag to `analyze_link` - if no points are evaluated, `min_clearance_ratio` is set to 0.0 to prevent misleading "perfect link" reports.
- **ThreadPoolExecutor Leaks**: Implemented `shutdown()` and `__del__()` methods in `TileManager` to gracefully terminate thread pools and prevent resource leaks.
- **Missing Timeouts**: Added 30-second timeouts to all `future.result()` calls with `TimeoutError` handling to prevent indefinite blocking.
- **Unbounded tile_locks Growth**: Replaced `tile_locks` dictionary with OrderedDict LRU cache capped at 1000 entries to prevent memory exhaustion.
- **Incorrect HTTP Status Codes**: Differentiated `ValueError` (400 Bad Request) from general `Exception` (500 Internal Server Error) in `/elevation-batch` endpoint error handling.

#### Frontend (React/JavaScript)

- **Stale Message Listeners**: Moved Web Worker message handler into `useEffect` in `useViewshedTool.js` to ensure proper cleanup with stable reference.
- **Stale Closures in Link Analysis**: Reverted to `configRef` pattern in `LinkLayer.jsx` to prevent infinite re-render loops while maintaining access to current config values.
- **Document Event Listener Leaks**: Implemented `cleanupRef` in `LinkAnalysisPanel.jsx` to track and remove document resize listeners on component unmount.
- **Missing HTTP Error Handling**: Added `response.ok` checks to all `fetch` calls in `rfService.js` to properly handle non-200 responses.
- **Silent WASM Load Failures**: Added `wasmError` state to `useRFCoverageTool.js` with early return checks and user-facing error feedback.
- **Scan Double-Submit Race**: Added `isScanning` guard check in `useSimulationStore.startScan` to prevent rapid double-click issues.
- **Missing React Imports**: Added `useRef` and `useEffect` to `LinkAnalysisPanel.jsx` imports (post-deployment fix).
- **Model Selection Not Recalculating**: Added `propagationSettings` to `useEffect` dependencies in `LinkLayer.jsx` so changing propagation models (Hata/Bullington/ITM) triggers automatic link recalculation.

#### WASM/C++

- **LinkParameters Constructor Error**: Fixed Emscripten bindings in `libmeshrf/src/bindings.cpp` - changed from `value_object` to `class_` with `.constructor<>()` to expose proper JavaScript constructor for ITM propagation calculations.

### Changed

- Rebuilt WASM module (`meshrf.wasm` 109KB, `meshrf.js` 48KB) with corrected bindings.

## [1.15.4] - 2026-02-12

### Fixed

- **Production Build Crash**: Fixed `docker-entrypoint.sh` having Windows CRLF line endings, which caused the frontend container to crash on startup. Added `.gitattributes` to enforce LF.
- **502 Bad Gateway**: Corrected `rf-engine` port in `docker-compose.yml` from `80` to `5001` to match the Nginx proxy configuration.

## [1.15.3] - 2026-02-12

### Security

- **Redis Authentication**: Enabled password protection (`requirepass`) for Redis and configured `rf-engine` / `rf-worker` to authenticate securely.
- **Frontend Hardening**: Removed `process.env` exposure from the frontend build to prevent environment variable leakage.
- **Input Validation**: Added Pydantic validators (`field_validator`) to `NodeConfig` to enforce coordinate bounds (`lat` [-90, 90], `lon` [-180, 180]).
- **Rate Limiting**: Implemented `slowapi` rate limits on expensive endpoints:
  - `/scan/start`: 5/minute
  - `/optimize-location`: 10/minute
  - `/elevation-batch`: 30/minute
- **Network Security**: Restricted CORS to localhost (`http://localhost`, `http://127.0.0.1`).
- **Output Encoding**: Added XML escaping to KML exports to prevent injection attacks.

### Fixed

- **Worker Connection Exhaustion**: Resolved `Error 99: Cannot assign requested address` in `rf-worker` by implementing a `redis.ConnectionPool` in `tasks/viewshed.py` and `tile_manager.py`.
- **Python Compatibility**: Fixed `int | None` type hint syntax to `Optional[int]` for Python 3.9 compatibility.

## [1.15.2] - 2026-02-11

### Fixed

- **Mobile Viewshed Layout**: Corrected the positioning of the Viewshed control panel on mobile devices, ensuring it anchors to the bottom of the screen (above the safe area) instead of overlapping the map.
- **Guidance Text**: Fixed a typo in the Viewshed guidance overlay ("Green Area" -> "Purple Area") to accurately reflect the tool's visual language.
- **Overlay Overlap**: Adjusted the top offset of guidance overlays on mobile to prevent collision with the top toolbar.

### Changed

- **UI Polish**: Condensed the "Greedy Optimization" toggle in the Multi-Site Manager into a compact single-line layout, saving valuable vertical screen space on mobile.
- **Advanced RF Settings**: Repositioned the floating "Advanced RF" settings box on mobile (bottom offset: `190px`) to sit comfortably above the bottom control panel without obstructing the view.

## [1.15.1] - 2026-02-11

### Fixed

- **Viewshed Clipping**: Implemented **Dynamic Grid Sizing** in the tile stitcher. The engine now intelligently calculates the required grid size (5x5, 7x7, etc.) based on the requested radius, preventing viewsheds from being clipped by the 3x3 data boundary at large distances.
- **Runtime Crash**: Resolved a critical crash ("Cannot convert undefined or null to object") caused by an incorrect Leaflet component usage (`L.Circle`) and added data safety guards to the DeckGL layer to prevent race conditions.
- **Radius Parameter**: Fixed a bug where the viewshed worker ignored the slider value and used a default distance.
- **Antenna Height**: Fixed an issue where the observer's antenna height would reset to the default (2m) when dragging the marker.

### Changed

- **Visual Clarity**: Disabled "Shadow" rendering (faint purple) for obstructed areas. Obstructed pixels are now transparent, creating a cleaner "Coverage Map" aesthetic where only valid signal areas are shown.
- **Radius Adjustment**: Increased default Multi-Site scan radius to **7.5 km** (up from 5km) for a better balance of range and performance.
- **UI Polish**: The Viewshed progress bar now fills to 100% and turns neon green upon successful completion.
- **Debug Indicators**: Added a **Cyan Dashed Circle** overlay to visually confirm the configured calculation radius on the map.

## [1.15.0] - 2026-02-10

### Added

- **Custom SVG Map Markers**: Replaced PNG marker icons with inline SVG for instant rendering with zero loading delay. Markers now feature the branded cyan color (`#00f2ff`) with drop shadows for visual depth.
- **Dark Glassmorphism UI Theme**: All Leaflet popups and tooltips now use custom dark glassmorphism styling with neon cyan borders and glow effects, consistent with the application's cyberpunk aesthetic.

### Changed

- **Viewshed Tool Theming**: Complete visual overhaul with consistent purple branding (`#a855f7`):
  - Purple viewshed overlay with transparency
  - Purple-themed distance slider with dynamic progress fill
  - Purple "Recalculate Viewshed" button with hover effects
- **Guidance Overlay Animations**: Replaced `fadeIn` animation with `slideUp` animation (0.3s ease-out) for bottom-anchored guidance overlays, providing more contextually appropriate entrance effects.
- **Default Antenna Height**: Updated default antenna height from 5 meters to 9.144 meters (30 feet) for more realistic baseline scenarios.

### Fixed

- **Recalculate Viewshed Button**: Fixed critical bug where the "Recalculate Viewshed" button was non-functional due to function signature mismatch. The `runViewshedAnalysis` function now correctly accepts both object pattern `({lat, lng}, maxDist)` and individual pattern `(lat, lng, height, maxDist)`.
- **Marker Drag Behavior**: Corrected the viewshed marker's `dragend` event handler to properly call analysis with the correct parameters.
- **Module Import Order**: Fixed ES6 module import warning by moving all imports to the top of `useViewshedTool.js`.
- **Click-Through Issue**: Resolved pointer-events issue with the ViewshedControl floating panel that was preventing map interactions.

### Removed

- **Redundant Tooltip**: Removed the permanent "Viewshed Observer" tooltip from the viewshed marker as it was redundant with the popup.
- **Debug Logging**: Cleaned up all debug console logs added during troubleshooting.

## [1.14.4] - 2026-02-10

### Fixed

- **Viewshed Clipping**: Resolved an issue where viewshed calculations were artificially clipped in the East-West direction at higher latitudes due to incorrect longitude degree conversion. The engine now uses latitude-aware scaling and supports larger grid sizes (up to 4096px).

## [1.14.3] - 2026-02-10

### Fixed

- **Multi-Site Coverage Regression**: Fixed a backend type-casting issue that caused the multi-site analysis to return 0 area coverage for all nodes.
- **Frontend Crash**: Resolved an `Invalid LatLng` error by correcting the backend's bounding box response format to match frontend expectations.
- **Missing Visualization**: Restored the Multi-Site coverage map overlay which was failing to render.

### Changed

- **Neon Theme Integration**: Updated the Multi-Site coverage overlay to generate in **Neon Cyan** (`#00f2ff`) with transparency, replacing the previous grayscale output to align with the application's cyberpunk aesthetic.

## [1.14.2] - 2026-02-10

### Fixed

- **Persistent UI Cleanup**: Ensured the purple background is removed once and for all by explicitly disabling shadow rendering in the viewshed shader.
- **Documentation**: Updated `README.md` with mesh planning features and versioning.

## [1.14.1] - 2026-02-10

### Fixed

- **Multi-Site Interface Cleanup**: Removed the solid purple "shadow" background from candidate sites to improve map readability.
- **Coverage Visuals Removal**: Removed the green composite coverage footprints from Multi-Site results to focus the UI on the new link topology graph.

## [1.14.0] - 2026-02-10

### Added

- **Inter-Node Link Matrix**: The Multi-Site scan now runs pairwise RF link analysis between every selected site after the viewshed completes. Each pair reports:
  - **Path Loss (dB)** — Bullington terrain-diffraction model using the same RF parameters as the rest of the tool.
  - **Fresnel Clearance %** — ratio of clearance to first Fresnel zone at the worst obstruction point.
  - **Status** — `Viable` (≥60% Fresnel), `Degraded` (0–60%), or `Blocked` (<0%).
  - **Distance** — haversine distance between the two sites (metric/imperial).
- **Marginal Coverage Metric**: Each site card now shows how much _unique_ area it contributes to the network — area not already covered by any other selected site. Low unique-coverage % flags redundant placements.
- **Connectivity Score**: Each site now displays how many of the other selected sites it can reach (viable + degraded links), giving an immediate indicator of network centrality.
- **Combined Coverage Total**: The results panel header now shows the total union area covered by all selected sites combined.
- **Mesh Topology Tab**: New "Topology" tab in the results panel features:
  - **Mesh Connectivity Score** — percentage of all node pairs reachable (direct or via relay).
  - Direct link breakdown by status (Viable / Degraded / Blocked).
  - **Multi-hop relay detection** — BFS pathfinding identifies pairs that cannot link directly but remain reachable through intermediate nodes, with hop counts.
  - All-pairs path table showing the shortest viable route between every combination of sites.
- **Link Lines on Map**: Colored polylines are now drawn between every site pair when results are displayed.
  - Solid cyan = viable direct link.
  - Dashed gold = degraded link (partial Fresnel obstruction).
  - Dashed red = blocked link (terrain obstruction).
- **Tab-aware Help**: The Help overlay now shows context-specific field definitions for whichever tab is active (Sites, Links, or Topology).
- **Node names in results**: Site names from CSV imports or manual entry are now preserved through the scan and displayed in all tabs.

### Changed

- **Results Panel redesigned** with three tabs replacing the single flat card list:
  - **Sites** — individual site metrics (elevation, total coverage, unique coverage %, link count).
  - **Links** — sorted link matrix (viable links first, blocked last).
  - **Topology** — mesh health overview and full path table.
- **Scan endpoint** now forwards frequency, rx height, K-factor, and clutter height into the Celery task so pairwise link analysis uses the correct RF parameters.
- **Panel width** increased to 380px to accommodate the new four-column metrics grid.

## [1.13.0] - 2026-02-09

### Added

- **Coverage Analysis Tool**: Replaced the legacy "Site Finder" with a powerful **Radial Scan** engine.
  - **Click-to-Scan**: Set a central Transmitter (TX) and drag to define a scan radius (1km - 20km).
  - **Heatmap Visualization**: Color-coded overlay showing signal quality across the entire scanned area.
  - **Best Signal Markers**: Top candidates are automatically identified and ranked.
- **Terrain Profile Modal**: Click any "Best Signal" marker to view an interactive cross-section of the terrain, including Fresnel zones and line-of-sight clearance.
- **Export Options**: Added dedicated buttons to export analysis results to **CSV** and **KML** (Google Earth).
- **Advanced Controls**: Integrated Radius Slider, Refraction (K-Factor), and Clutter Height adjustments directly into the map interface.

### Changed

- **Terminology Overhaul**: Renamed "Elevation Scan" to "**Coverage Analysis**" across the entire application to better reflect its function.
- **Metric Update**: Changed "Best Signals" to "**Best Links**" in results to emphasize connectivity.
- **Visual Feedback**: Added a dashed circle overlay during radius adjustment for precise area selection.

### Fixed

- **Map Scroll Propagation**: Resolved an issue where scrolling inside the Results Panel or Profile Modal would zoom the map.
- **Popup Clarity**: Standardized popup text to use the new terminology.

## [1.12.1] - 2026-02-09

### Added

- **Dynamic Progress Sliders**: All range inputs now feature a high-visibility neon fill that tracks with the thumb.
- **Synchronized Tool Colors**: Site selection weights are now color-coded to match their corresponding analysis tools for better visual intuition:
  - **Elevation & Antenna Height**: Purple (#a855f7) - Matches Viewshed.
  - **Prominence**: Orange (#ff6b00) - Matches RF Simulator.
  - **Fresnel**: Neon Green (#00ff41).

### Changed

- **Refined Slider Glow**: Tuned down the box-shadow intensity on range sliders for a cleaner, more professional "Cyberpunk" aesthetic.
- **Theme Compliance**: Updated secondary color to Neon Green to maintain adherence to the project's color standards.

### Fixed

- **Slider Key Mapping**: Resolved a case-sensitivity bug that prevented specialized colors from applying to some optimization sliders.
- **CSS Style Conflicts**: Removed redundant inline slider styles across multiple components to rely on unified global styling.

## [1.12.0] - 2026-02-08

### Added

- **Unified WASM Link Analysis**: Point-to-point link analysis now defaults to the high-precision **Longley-Rice ITM engine** via WebAssembly, ensuring perfect parity with coverage map results.
- **Full Environmental Physics**: Both coverage maps and link analyses are now fully ground-aware.
  - Added support for **Sea Water, Fresh Water, City/Industrial, Farmland**, and various soil types.
  - Integrated **Climate Zone** selection into the sidebar for global simulation accuracy.
- **ITM Model Unification**: Set `itm_wasm` as the standard default propagation model across the entire toolset.

### Changed

- **Propagation Model Guide**: Updated descriptions to clearly distinguish between **Statistical (Hata)**, **Terrain-Aware (Bullington)**, and **Physical (ITM)** models.
- **Engine Aliasing**: Updated the Python backend to support `itm_wasm` aliases, providing high-fidelity terrain fallback when server-side processing is requested.
- **Ground Type Expansion**: `RFContext` now exports a comprehensive set of dielectric constant and conductivity value pairs for all supported ground types.

### Fixed

- **WASM Parameter Sync**: Resolved a bug where Link Analysis would use hardcoded "Average Ground" values even when specialized ground types were selected in the sidebar.
- **Model Default Inconsistency**: Ensured all tools (Site Finder, Multi-Site, Coverage) default to the ITM (WASM) engine for a "Physics First" user experience.

## [1.11.0] - 2026-02-08

### Added

- **Asymmetric Hardware Config**: You can now configure independent antennas, heights, and power settings for **Node A** and **Node B**. Global mode remains available for simultaneous updates.
- **Cable Loss Integration**: Added a dynamic cable loss calculator to the sidebar.
  - Supports presets for **LMR-400, RG-58, LMR-240, and RG-174**.
  - Calculates loss per meter/foot for accurate Estimated ERP.
- **ITM Environment Controls**: Exposed advanced physics parameters for terrain analysis:
  - **Ground Type**: Average, Poor, Good, Fresh Water, Sea Water (Dielectric & Conductivity).
  - **Climate Zones**: Equatorial, Continental, Desert, Maritime, etc.
  - Full integration with the WASM propagation engine.

### Changed

- **Sidebar Architecture Overhaul**:
  - **Hardware Config**: Renamed and reorganized for better parameter flow (Antenna -> Cable -> Power -> ERP).
  - **LoRa Band**: Renamed from "Radio Config" and set to **minimized by default** with the Radio Preset always visible in the header.
  - **Environment Section**: Moved Environment (ITM) controls to the main sidebar level for easier access.
  - **Physics Naming**: Renamed the legacy Python terrain model to **"Bullington (Diffraction)"** to differentiate it from high-fidelity ITM models.
- **UI Spacing & Ergonomics**:
  - Eliminated "dead space" between all sidebar sections.
  - Fine-tuned padding for collapsible sections (`4px` when closed) for a tighter layout.
  - Added visual "breathing room" to the Estimated ERP display.
- **Model Information**:
  - Updated tooltips in Link Analysis to accurately describe ITM vs Hata capabilities.

### Fixed

- **Sidebar Scroll Reset**: Fixed a critical bug where selecting a Radio Preset would scroll the sidebar to the top.
- **Hata Warning Layout**: Fixed overlap issues when warnings appear in the Link Analysis panel.

## [1.10.0] - 2026-02-07

### Added

- **CSV Bulk Import**: Added ability to import lists of sites via CSV templates in the Multi-Site tool (`NodeManager`).
- **Global Custom Scrollbar**: Unified the application with a 4px neon-cyan cyberpunk scrollbar consistent across all panels.
- **Propagation Model Guide**: Added an interactive, scrollable guide in the Link Analysis tool with detailed descriptions of FSPL, Hata, and ITM models, including a summarized "Analysis Note" for quick reference.
- **Default Analysis Model**: Set **ITM (Longley-Rice)** as the default propagation model for higher accuracy terrain analysis by default.

### Changed

- **Link Analysis UI/UX Overhaul**:
  - Implemented full **Glassmorphism** (`rgba(10, 10, 15, 0.98)` with `16px` blur) and standardized neon borders (`1px solid #00f2ff33`).
  - Redesigned the **Terrain & Path Profile** chart with improved landscape resolution and a 700px default panel height.
  - Optimized stats grid with high-resolution indicators, uppercase labels, and neon highlights.
- **UI Ergonomics**:
  - Added specialized padding to sidebar and node lists for improved scrollbar visibility and "breathing room".
  - Symmetric horizontal padding (24px) applied to panels to eliminate content clipping.

### Fixed

- **Label Clipping**: Fixed issues where **RX Node Elevation** and **Legend** labels were cut off in the Link Profile chart.
- **Text Spacing**: Resolved "squished" text issues in the model selection row by optimizing flex-basis and text-overflow.
- **Layout Efficiency**: Recalibrated offsets to eliminate "dead space" below charts, restoring vertical balance to the analysis suite.

## [1.9.1] - 2026-02-06

### Added

- **Unit Conversion**: `SiteAnalysisResultsPanel` and Map Popups now support **Metric (m/km²)** and **Imperial (ft/mi²)** switching based on user settings.
- **Themed UI**:
  - **Neumorphic/Dark Popups**: Leaflet popups now match the application's "Deep Space Dark" theme (`#0a0a0f`) with neon cyan borders.
  - **Cyan Markers**: Optimization "ghost nodes" and "Ideal Spots" are now Solid Neon Cyan (`#00f2ff`) for better visibility against dark maps.

### Changed

- **Code Cleanup**: Removed legacy `ViewshedLayer.js` and unused backend imports (`scipy` filters, `greedy_max_coverage`).
- **Site Analysis Tool**: Significant refactor of the **Site Finder Panel** (formerly `SiteSelectionSettings`):
  - **Grid Layout**: Optimized slider controls for mobile touch targets.
  - **Responsive Width**: Panel now expands to 380px for better readability.
  - **Architecture**: Decoupled state management from map events to prevent ghost clicks.
  - **Multi-Site Manager**: Added dedicated "Multi-Site" tab for managing candidate node lists manualy.
- **Developer Experience**:
  - Updated `GEMINI.md` with strict **Docker-First** execution rules and a new **UI Style Guide**.
  - Silenced excessive console logging in `Worker.ts` and `MapContainer.jsx`.

## [1.9.0] - 2026-02-06

### Added

- **Full PWA Native Experience**:
  - Implemented `OfflineIndicator` to notify users when network connectivity is lost.
  - Added `UpdatePrompt` for intelligent, user-controlled application updates.
  - New high-resolution `apple-touch-icon.png` for iOS Home Screen parity.
- **iOS "Pro Max" Optimizations**:
  - Full support for **safe-area-insets** (notch/pill aware) across all overlays and toolbars.
  - Adopted `100dvh` (Dynamic Viewport Height) to prevent layout shifts on mobile Safari.
  - Native gesture support: `touch-action: manipulation` for zero-latency taps and overscroll prevention.
- **Responsive Site Finder**: Clean, grid-based redesign of the Site Selection Weights panel for mobile touch targets.
- **UI Architecture Isolation**: Decoupled interactive panels (`SiteAnalysisPanel`, `LinkAnalysisPanel`) from the `MapContainer` event loop to eliminate click-through bubbling.

### Fixed

- **Map Click-through Bug**: Resolved issue where clicking UI controls (e.g., Greedy Optimization checkbox) would trigger map interactions (ghost node placement).
- **State Cleanup Logic**: Enhanced `resetToolState` to properly flush Site Analysis and Optimization store states when switching between tools.
- **Physics Engine Handshake**: Resolved `SyntaxError` caused by legacy frontend path loss imports in `LinkLayer.jsx`. Integrated backend `calculateLink` for all statistical models.
- **PWA Lifecycle Crash**: Fixed a critical destructuring error in the `useRegisterSW` hook within `UpdatePrompt`.

## [1.8.0] - 2026-02-05

### Added

- **ITM (Longley-Rice) Propagation Model**: Added the "Physics Purist" Tier-2 propagation modeling capability. Currently implemented via high-fidelity Bullington Diffraction (Knife-Edge) in the Python backend.
- **Model Selector UI**: Added a dropdown in the Link Analysis Panel to switch between "Free Space", "Okumura-Hata", and "Longley-Rice".
- **Backend Dispatcher**: `rf_physics.py` now includes a generic `calculate_path_loss` dispatcher supporting multiple models.
- **Python-Base Hata**: Ported the empirical Okumura-Hata model from client-side JS to server-side Python for consistency.
- **Improved Chart Visualization**: Link Profile Chart now visualizes backend-derived Fresnel zones and Earth Bulge geometry.

### Changed

- **Default Model**: The simulator now defaults to "Longley-Rice (Terrain)" for maximum accuracy out of the box.
- **Link Analysis Panel Layout**:
  - Increased default width (380px) and height (620px).
  - Refactored controls into a clean 2-row layout.
  - Improved responsive resizing behavior.
- **Physics Architecture**: Shifted the "Source of Truth" for RF math from the Frontend (JS/Wasm) to the Backend (Python/NumPy). The frontend is now a dumb display terminal for physics calculated on the server.
- **Performance**: Link calculations are now asynchronous, preventing UI freezes during complex terrain analysis.

### Removed

- **Client-Side RF Math**: Removed legacy `calculateOkumuraHata` and `calculateBullingtonDiffraction` (logic logic only) from `rfMath.js`. Visual obstacle loss calculation remains for tooltip usage.
- **Wasm Dependence**: Reduced strict dependency on Wasm modules for basic link analysis (Wasm still used for large-scale coverage maps).

## [1.7.6] - 2026-02-04

### Fixed

- Fixed UI bugs in map controls.
- Improved Docker container stability.
