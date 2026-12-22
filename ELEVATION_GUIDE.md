# Elevation Data for meshRF

meshRF computes terrain profiles, coverage and viewsheds from elevation files
you supply. The RF Engine reads them directly, at their native resolution,
so the quality of the data is the quality of the answers. Nothing is fetched
from the internet.

## 1. Where the files go

```text
meshrf/
└── data/
    └── ned10m/                # = ELEVATION_DATASET
        ├── USGS_13_n46w123.tif
        ├── USGS_13_n46w122.tif
        └── ...
```

The compose files mount `./data` read-only into the RF Engine at `/data`,
and it reads `/data/<ELEVATION_DATASET>/` (default `ned10m`).

**Upgrading from 1.x:** files in the old location,
`data/opentopodata/<dataset>/`, are still found, so there is nothing to
move. The engine logs a note suggesting the new location. To switch, move
the folder (`mv data/opentopodata/ned10m data/ned10m`) and restart. If both
exist, `data/<dataset>/` wins.
Subfolders are fine; any mix of `.tif`, `.tiff`, `.hgt` and `.vrt` is read.

## 2. Getting data

- **NED 1/3 arc-second (~10 m), US only (recommended):**
  [USGS National Map Downloader](https://apps.nationalmap.gov/downloader/),
  product "Elevation Products (3DEP)" → "1/3 arc-second DEM". Each file
  covers 1°×1°.
- **SRTM 1 arc-second (~30 m), near-global:**
  [OpenTopography](https://opentopography.org/) or
  [USGS EarthExplorer](https://earthexplorer.usgs.gov/). Put them in
  `data/srtm30m/` and set `ELEVATION_DATASET=srtm30m`.

For whole regions, the [meshRF Datasets Tool](https://github.com/d3mocide/meshRF-datasets-tool)
batch-downloads from USGS.

Files can be in any coordinate system as long as they carry one (GeoTIFF
and HGT do). Overlapping tiles, as USGS ships them, are handled.

## 3. Configuration

In `.env` (see `.env.example`):

```sh
ELEVATION_DATASET=ned10m   # folder name under data/
# DEM_DIR=/data/ned10m     # optional: full path inside the container
```

Restart the engine after adding files (it indexes them at start-up):

```bash
docker compose restart rf-engine
```

## 4. Check it

```bash
docker compose logs rf-engine | grep DEM
# DEM: 88 files from '/data/ned10m', covering lat 41.00..50.00, lon -125.00..-115.00.

curl -s http://localhost/api/health
# {"status":"ok","elevation":{"dir":"/data/ned10m","files":88}}
```

`"status": "degraded"` with `"files": 0` means the engine found no files:
check the folder name against `ELEVATION_DATASET`.

## What happens outside your data

Points outside the files you supplied, or in voids inside them, have no
elevation. The engine answers with an error (HTTP 422, `elevation_unavailable`)
naming the point, rather than assuming sea level. NED stores open water as
0 m, so lakes and the ocean inside a tile are real data, not gaps.
