# meshRF v2.0.0

An RF propagation, terrain analysis, and mesh planning workbench for LoRa networks (**MeshCore**, **Meshtastic**, and **Reticulum**). Built with **React 19**, **MapLibre GL JS (3D Terrain)**, **Tailwind CSS v4**, a **Python FastAPI RF Engine** with native **NTIA ITM**, and **WebAssembly** modules.

meshRF is designed for **mission-critical availability**. It operates with **zero external API dependencies** for elevation data, reading your self-hosted GeoTIFFs directly at full native resolution (e.g. 10 m NED) — missing elevation returns an explicit error instead of silently assuming sea level.

<<<<<<< HEAD
![meshRF 2.0 — 3D Link Analysis over Mount Hood](./public/meshrf-preview-2.0.png)
=======
![Link Analysis Demo](./public/meshrf-preview-1.7.3.png)

## ✨ Core Pillars

### 1. 📡 High-Fidelity RF Analysis

- **Physics Authority**: All calculations use a dedicated Python backend or local WASM modules for maximum accuracy.
- **Advanced Models**:
  - **ITM (Longley-Rice)**: High-precision WASM physical modeling.
  - **Bullington**: Terrain-aware diffraction (Backend).
  - **Okumura-Hata / COST 231**: Empirical model for urban zones, covering 150-2000 MHz.
  - **Free Space**: Baseline physics comparison.
- **Model Selector**: Comparison tool to instantly switch between models for A/B testing.
- **Asymmetric Links**: Configure unique hardware (power, gain, height) for **Node A** and **Node B** independently.
- **Cable Loss Calculator**: Built-in engine to calculate real-world losses based on cable type and length.
- **Dynamic Fresnel visualization**: Real-time 2D profiles showing LOS and Fresnel zone clearance using backend-generated geometry.

### 2. 📍 Advanced Site Surveying

- **Multi-Site Management**: Dedicated manager for maintaining and comparing lists of candidate sites.
  - **Inter-Node Link Matrix**: Automatically analyse pairwise RF link quality (path loss, Fresnel clearance, Viable/Degraded/Blocked) between every selected site after a scan.
  - **Marginal Coverage**: Per-site unique coverage percentage highlights redundant placements before deployment.
  - **Mesh Topology**: BFS-based connectivity score, multi-hop relay detection, and all-pairs path table — see if your proposed network forms a true connected mesh.
  - **Link Visualisation**: Coloured polylines drawn on the map between every site pair (cyan = viable, gold = degraded, red = blocked).
- **Coverage Analysis**: Scan a radial area around your transmitter to identify optimal reception points based on LOS, Fresnel clearance, and signal strength.
- **RF Coverage Simulator**: NTIA ITM coverage maps computed by the RF engine over the full-resolution 10 m terrain, out to 100 km.
- **Viewshed Analysis**: Desktop-grade viewshed calculations with "Shadow Mode" visualization.
- **Environment Tuning**: Fine-tune simulations with **Ground Type** ($\epsilon$, $\sigma$) and **Climate Zone** parameters for regional accuracy. Supports Sea Water, City/Industrial, Farmland, and more.
- **Reliability Modes**: Select the ITM statistical confidence level — Best Case (10%), Typical (50%, default) or Reliable (90%) — to plan against median or worst-case conditions instead of a single fixed forecast.

### 3. ⚡ Batch Operations & reporting

- **Bulk Link Matrix**: Import CSVs (`Name, Lat, Lon`) to instantly compute link budgets for entire networks.
- **Per-Node Hardware**: Optional CSV columns (antenna height, gain, TX power, device, antenna) let individual sites override the global config for realistic mixed-device meshes.
- **Selectable Batch Model**: Run mesh reports with fast Bullington diffraction or full WASM ITM for terrain-accurate results that match Link Analysis.
- **Automated Reporting**: Export detailed CSV reports containing RSSI, Signal Margin, Clearance, path loss, and the per-node parameters used.
- **Context-Aware Guidance**: Every tool features built-in, interactive help banners that update based on your current mode, guiding you through workflows step-by-step.

### 4. 📚 Documentation

Detailed guides for specific tools:

- [📖 link-analyzer.md](./Documentation/link-analyzer.md) - Point-to-point link budgets & Fresnel zones.
- [📖 site-analyzer.md](./Documentation/site-analyzer.md) - **Site Finder** & **Multi-Site** tools.
- [📖 viewshed.md](./Documentation/viewshed.md) - Optical LOS analysis.
- [📖 rf-simulator.md](./Documentation/rf-simulator.md) - Coverage heatmap simulation.
- [📖 interactions.md](./Documentation/interactions.md) - Tool workflows and "Locate Me".
- [📖 batch-processing.md](./Documentation/batch-processing.md) - Bulk link analysis.
- [📖 hardware-settings.md](./Documentation/hardware-settings.md) - Node configuration.
- [📖 pwa-guide.md](./Documentation/pwa-guide.md) - Install on Desktop & Mobile.

### 5. 📱 Progressive Web App (PWA)

meshRF is fully installable on **Desktop (Chrome/Edge)** and **Mobile (iOS/Android)**.

- **Offline Shell**: Loads instantly even without a network connection.
- **Native Experience**: Runs in a standalone window without browser chrome.
- **Dark Mode**: Optimized startup with no white flashes.
>>>>>>> origin/main

---

## Mode Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>RF Coverage Simulator (Server ITM)</strong><br />
      Full-resolution 10 m terrain ITM coverage heatmap (2–100 km radius) draped on 3D terrain with live cursor RSSI, Margin, and SNR telemetry.<br /><br />
      <img src="./Documentation/assets/rf-simulator.png" alt="RF Coverage Simulator heatmap with live hover telemetry" />
    </td>
    <td width="50%" valign="top">
      <strong>Viewshed Analysis (Optical LOS)</strong><br />
      Fast radial terrain line-of-sight analysis up to 100 km with Visible Area / LOS % stats and optional shadow tinting.<br /><br />
      <img src="./Documentation/assets/viewshed.png" alt="Viewshed optical line-of-sight overlay" />
    </td>
  </tr>
</table>

---

## What's New in 2.0

- **Cartographic Studio UI (`GIS Dark` & `GIS Light`)**: Floating detached island panels, restrained UI chrome so RF overlays own the color budget, responsive collapsible mobile bottom sheets, and keyboard shortcuts (`1–4` to switch tools).
- **MapLibre GL JS + 3D Terrain**: One-click **3D** mode with on-screen tilt/rotate camera controls, toggleable DEM relief hillshade, and an airborne **3D Link Beam** with vertical clearance curtain and suspended 1st Fresnel lower arc.
- **Basemap Variety**: Proxied CARTO (`CARTO Dark`, `Dark Relief`, `CARTO Voyager`), key-free OpenFreeMap vector styles (`Vector Topo (3D)`, `Vector Light`), and Esri (`Esri Topo`, `Esri Topo Dark`, `Satellite`).
- **31 LoRa Hardware Presets & 21 Radio Presets**: Grouped presets across Heltec, RAKwireless, Seeed Studio, LilyGO, high-power base stations, and community builds — plus **MeshCore**, **Meshtastic (US 915 & EU 868)**, and **Reticulum (RNode)** modem profiles with automatic TX power clamping.
- **Two-Container Stack & Native Full-Resolution Physics**: Runs with just `app` + `rf-engine` (OpenTopoData, Redis, and Celery removed). Server-side native NTIA ITM coverage over 10 m terrain up to 100 km, radial-sweep Multi-Site viewshed (~25x faster), and smooth GPU-draped RGBA overlays.

---

## Core Capabilities

### 1. Point-to-Point Link Analysis

- **Propagation Models**: Switch between **ITM (Longley-Rice)**, **Bullington** diffraction, **Okumura-Hata / COST 231** (150–2000 MHz with validity warnings), and **Free Space (FSPL)** with side-by-side comparison.
- **Asymmetric Hardware**: Configure **Global**, **Node A (TX)**, and **Node B (RX)** independently (board preset, antenna gain, height AGL, feedline loss, TX power) with live ERP readout.
- **Interactive Terrain Profile**: Hover or scrub across the 2D elevation / 1st Fresnel chart to inspect distance, elevation, and clearance at any point along the path, synced to a live marker on the map.
- **3D Airborne Beam**: In 3D mode, visualizes the true elevation-referenced radio beam, red obstruction zones, and 1st Fresnel clearance right over the mountains.

### 2. RF Coverage Simulator & Viewshed

- **RF Coverage (`RF Sim`)**: Wide-area server-side ITM propagation heatmaps over full-resolution DEMs with adjustable Max Radius (`2–100 km`), Receiver Height (`1–30 m`), Overlay Opacity, grid cell-size readout, calibrated Link Margin legend (`−8` to `+20 dB`), and live hover telemetry (`RSSI`, `Margin`, `SNR`).
- **Viewshed**: Radial optical line-of-sight analysis up to `100 km` with Visible Area (`mi²` / `km²`), LOS Coverage `%`, and optional obstructed-shadow tinting.
- **Environment & Reliability Tuning**: Configure **Ground Type** ($\epsilon$, $\sigma$), **Climate Zone**, atmospheric refractivity ($k$-factor), clutter height, and ITM statistical reliability (**Best Case 10%**, **Typical 50%**, **Reliable 90%**).

### 3. Site Analysis & Batch Mesh Planning

- **Coverage Scan (Site Finder)**: Radial scan around a site using customizable elevation, prominence, and Fresnel weights, rendered as a continuous scalar-field heatmap with ranked top candidates and CSV/KML export.
- **Multi-Site Analysis**: Drop or import candidate nodes to evaluate combined unique coverage, redundancy percentages, pairwise inter-node RF links (`Viable` / `Degraded` / `Blocked`), and BFS mesh topology / multi-hop relay paths.
- **Batch CSV Processing**: Import CSV site lists (`Name, Lat, Lon` plus optional per-node height, gain, power, device, and antenna overrides) and export full pairwise link-budget matrices.

### 4. Progressive Web App (PWA) & Offline Capabilities

Installable on Desktop (Chrome/Edge) and Mobile (iOS/Android) with dark splash screens, offline coordinate jump (`lat, lon`), and client-side FSPL / Hata calculations even when offline.

---

## Propagation Models

| Model | Best For | Where It Runs | Characteristics |
| :--- | :--- | :--- | :--- |
| **Free Space (FSPL)** | Ideal LOS baseline | Browser | Pure line-of-sight physics (`32.45 + 20 log10(d_km) + 20 log10(f_MHz)`). Works offline. |
| **Okumura-Hata / COST 231** | Flat urban / suburban | Browser | Empirical clutter model (150–2000 MHz, 1–20 km). Warns outside validity bounds. Works offline. |
| **Bullington** | Rapid terrain diffraction | RF Engine (Python) | Fast equivalent knife-edge diffraction over full-resolution 10 m DEM profiles. |
| **ITM (Longley-Rice)** | Irregular terrain / hilltop | RF Engine (native C++) & WASM | **Gold standard** NTIA model accounting for irregular terrain, diffraction, troposcatter, ground constants, climate, and statistical variability. |

> [!TIP]
> Use **ITM (Longley-Rice)** for hilltop and long-range mesh planning. It models irregular terrain, diffraction, ground permittivity/conductivity, climate, and reliability percentiles. Use **Bullington** for fast terrain-aware estimates.

---

## Getting Started

### Running with Docker (Recommended)

1. **Clone and Configure**:

   ```bash
   git clone https://github.com/d3mocide/MeshRF.git
   cd MeshRF
   cp .env.example .env
   ```

2. **Add Elevation Data**:
   Put your elevation files (GeoTIFF / HGT) in `./data/<dataset>/` (for example `./data/ned10m/`). Upgrading from 1.x? `./data/opentopodata/<dataset>/` still works. The RF Engine reads them directly at full native resolution (10 m for NED).
   See **[ELEVATION_GUIDE.md](./ELEVATION_GUIDE.md)** for where to download them.

3. **Start the Stack**:

   ```bash
   docker compose up -d
   ```

   **For Developers (Hot Reload):**

   ```bash
   docker compose -f docker-compose.dev.yml up -d --build
   ```

4. **Open the App**:
   - **Frontend**: `http://localhost` (prod) or `http://localhost:3100` (dev)
   - **RF Engine API Docs**: `http://localhost:5001/docs`

### Configuration (`.env`)

| Variable | Description | Default |
| :--- | :--- | :--- |
| `CARTO_API_KEY` | CARTO basemap API key (applied server-side only; never exposed to the browser) | _(unset)_ |
| `MAP_LAT` | Initial map center latitude | `45.5152` |
| `MAP_LNG` | Initial map center longitude | `-122.6784` |
| `MAP_ZOOM` | Initial zoom level (`0–20`) | `13` |
| `DEFAULT_MAP_STYLE` | Initial basemap (`dark`, `dark_green`, `vector_liberty`, `vector_positron`, `light`, `topo`, `topo_dark`, `satellite`) | `dark_green` |
| `DEFAULT_UNITS` | Measurement system (`imperial` or `metric`) | `imperial` |
| `ELEVATION_DATASET` | Dataset folder under `./data/` read by the RF Engine | `ned10m` |
| `DEM_DIR` | Override the directory the RF Engine reads elevation files from | `/data/<ELEVATION_DATASET>` |
| `JOB_WORKERS` | Process-pool workers for Multi-Site scans (about one per spare CPU core) | `2` |
| `RF_ENGINE_URL` | Internal URL for Nginx to reach the RF Engine | `http://rf-engine:5001` |
| `ALLOWED_HOSTS` | Dev server only: hostnames Vite accepts, or `true` for any host | _(unset)_ |

> [!NOTE]
> Frontend runtime settings are written into `env-config.js` at container startup — changing them only requires `docker compose up -d` (no image rebuild). Never prefix secrets like `CARTO_API_KEY` with `VITE_`.

### Basemap API Key (CARTO — Optional)

CARTO requires a free API key for its raster basemaps (`dark`, `dark_green`, `light`) to avoid tile watermarks:

1. Request a free key at **[carto.com/basemaps/apikey](https://carto.com/basemaps/apikey/)** (5M tile requests/month free tier).
2. Set `CARTO_API_KEY=your_key_here` in `.env` and run `docker compose up -d`.

The key stays strictly server-side: browsers request same-origin `/basemaps/...` paths and Nginx (or Vite in dev) appends the key and caches tiles locally for 30 days.

> [!TIP]
> Prefer zero API keys? `vector_liberty`, `vector_positron` (OpenFreeMap), and `topo`, `topo_dark`, `satellite` (Esri) all work out of the box with no key — e.g. `DEFAULT_MAP_STYLE=topo_dark` or `DEFAULT_MAP_STYLE=vector_liberty`.

---

## Documentation

- [Link Analyzer](./Documentation/link-analyzer.md) — Point-to-point link budgets, Fresnel zones, and terrain profiles
- [Site Analyzer](./Documentation/site-analyzer.md) — Coverage Scan (Site Finder) & Multi-Site topology analysis
- [RF Simulator](./Documentation/rf-simulator.md) — Wide-area ITM coverage heatmaps
- [Viewshed](./Documentation/viewshed.md) — Optical line-of-sight analysis
- [Batch Processing](./Documentation/batch-processing.md) — Bulk CSV link matrices
- [Hardware Settings](./Documentation/hardware-settings.md) — Device, antenna, feedline, and radio presets
- [Interactions](./Documentation/interactions.md) — Map navigation, 3D controls, search, and shortcuts
- [Elevation Guide](./ELEVATION_GUIDE.md) — Downloading and installing local DEM GeoTIFFs
- [PWA Guide](./Documentation/pwa-guide.md) — Installing on Desktop & Mobile

---

## Architecture

Two containers: `app` (Nginx + UI) and `rf-engine`. The app container starts and serves the UI even when the engine is not up yet; API calls return 502 until it is.

- **Frontend (`src/`)**: React 19, MapLibre GL JS (WebGL 2D/3D terrain + custom 3D link beam), Tailwind CSS v4, Vite 8, Vitest.
- **WASM Engine (`libmeshrf/`)**: C++17 NTIA ITM reference implementation and radial viewshed compiled with pinned Emscripten (`public/meshrf.wasm`), used in the browser for Link Analysis ITM, batch reports, and Viewshed, guarded by golden-value regression tests.
- **RF Engine (`rf-engine/`)**: Python 3.13 + FastAPI + native NTIA ITM C++ extension providing backend propagation models (NTIA ITM, Bullington), server-side RF coverage maps (`POST /coverage`), and Multi-Site scans in a `spawn` process pool (`JOB_WORKERS`). Reads local GeoTIFF DEMs directly at native resolution with bilinear interpolation and returns explicit HTTP 422 errors when elevation data is unavailable.

---

## License

MIT License. Free to use and modify.

## Disclaimer

This tool is a simulation. Real-world RF propagation is affected by vegetation, buildings, local interference, and weather not fully modeled here. Always verify critical links with field testing.

**AI Disclosure**: Segments of this codebase were developed with the assistance of AI coding agents. All physics models are checked against reference values and automated regression tests, and users should exercise standard due diligence when deploying in critical environments.
