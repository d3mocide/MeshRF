# meshRF on Unraid

meshRF runs as two containers:

| Container | Template | What it does |
| --- | --- | --- |
| `meshrf-rf-engine` | [`meshrf-rf-engine.xml`](./meshrf-rf-engine.xml) | Propagation models, coverage, scans. Reads the elevation files. |
| `meshrf` | [`meshrf.xml`](./meshrf.xml) | The web app (nginx). Forwards `/api/` to the engine. |

The app finds the engine by container name. That only works on a custom
Docker network (Unraid's default `bridge` network has no name lookup between
containers), so the templates use a network called `meshrf`.

## 1. Create the Docker network (once)

1. **Settings → Docker**, switch to **Advanced View**, stop Docker, set
   **Preserve user defined networks** to **Yes**, and start Docker again.
   Without this, Unraid deletes the network on the next reboot and the
   containers will not start.
2. In the Unraid terminal:

   ```sh
   docker network create meshrf
   ```

## 2. Add the elevation data

The engine computes everything from elevation files (GeoTIFF or HGT), so
nothing works until they are in place. Put each dataset in its own subfolder:

```
/mnt/user/appdata/meshrf/elevation/
└── ned10m/          # or srtm30m, ...
    ├── USGS_13_n46w123.tif
    └── ...
```

Where to get the files and which dataset to choose: see
[ELEVATION_GUIDE.md](../ELEVATION_GUIDE.md). NED 10 m for the US is about
17 GB. Any share works; set the template's **Elevation Data** path to the
folder *above* the dataset folder.

The engine runs as an unprivileged user (UID 10001) and only reads the files,
so they must be readable by everyone. Unraid's default share permissions
allow that. If you copied the files with restrictive permissions, run
**Tools → New Permissions** on the share, or
`chmod -R a+rX /mnt/user/appdata/meshrf/elevation`.

## 3. Install the templates

Until meshRF is listed in Community Applications, add the templates by hand
from the Unraid terminal:

```sh
cd /boot/config/plugins/dockerMan/templates-user
wget -O my-meshrf-rf-engine.xml https://raw.githubusercontent.com/d3mocide/MeshRF/main/unraid/meshrf-rf-engine.xml
wget -O my-meshrf.xml           https://raw.githubusercontent.com/d3mocide/MeshRF/main/unraid/meshrf.xml
```

Then **Docker → Add Container**, pick the template from the **Template**
list, check the settings, and **Apply**. Install **meshrf-rf-engine first**,
then **meshrf**. Leave the container names as they are: the app's
**RF Engine URL** (`http://meshrf-rf-engine:5001`) refers to the engine's
name.

## 4. Check it works

- Open `http://YOUR-SERVER:8080/`. The app loads even while the engine is
  still starting.
- Open `http://YOUR-SERVER:8080/api/health`. This goes through the app to the
  engine:
  - `"status": "ok"` with a file count: everything is connected.
  - `"status": "degraded"`: the engine is running but found no elevation
    files. Check the **Elevation Data** path and **Elevation Dataset** name;
    the engine log names the folders it looked in.
  - `502 Bad Gateway`: the app cannot reach the engine. Check that both
    containers are on the `meshrf` network and that the engine is named
    `meshrf-rf-engine`, or that **RF Engine URL** matches its name.

## Without a custom network

If you prefer the default `bridge` network, put both containers on it, set
the engine's **API Port** (advanced view) to e.g. `5001`, and set the app's
**RF Engine URL** to `http://YOUR-SERVER-IP:5001`. This exposes the engine
API to your LAN, which the custom network avoids.

## Updating

Both images are published together with each release, so update both
containers together (**Docker → Check for Updates**). They share the
`latest` tag.
