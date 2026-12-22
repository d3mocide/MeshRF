#!/usr/bin/env bash
# Release gate: run the PRODUCTION images together and check they work.
#
# Unit tests and `npm run build` never run nginx or the built bundle, and
# v2.0.0 shipped with every basemap tile failing (nginx `set` after
# `rewrite ... break`) and MapLibre's .mjs worker refused by the browser
# (wrong MIME type). Both are visible within seconds of loading the real
# image; this script does that loading.
#
# Usage:
#   scripts/smoke-prod.sh                 # build both images from this checkout, then test
#   scripts/smoke-prod.sh --no-build      # test APP_IMAGE / ENGINE_IMAGE as they are
#   APP_IMAGE=ghcr.io/d3mocide/meshrf:latest \
#   ENGINE_IMAGE=ghcr.io/d3mocide/meshrf-rf-engine:latest scripts/smoke-prod.sh --no-build
#
# Needs docker, curl and python3. Also runs a headless browser check if
# Chrome/Chromium is found (CHROME=/path/to/chrome to choose one;
# SMOKE_BROWSER=0 to skip). SMOKE_OFFLINE=1 skips the CARTO tile check,
# which needs internet. Exits non-zero on any failure.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
APP_IMAGE="${APP_IMAGE:-meshrf:smoke}"
ENGINE_IMAGE="${ENGINE_IMAGE:-meshrf-rf-engine:smoke}"
build=1
[ "${1:-}" = "--no-build" ] && build=0

id="smoke-$$"
net="$id-net"
work="$(mktemp -d)"
failures=0

cleanup() {
  docker rm -f "$id-app" "$id-engine" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

pass() { printf '  \033[32mok\033[0m   %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; failures=$((failures + 1)); }
check() { if eval "$2"; then pass "$1"; else fail "$1"; fi; }

if [ "$build" = 1 ]; then
  echo "== Building production images"
  docker build -q -t "$APP_IMAGE" "$root" >/dev/null
  docker build -q -t "$ENGINE_IMAGE" -f "$root/rf-engine/Dockerfile" "$root" >/dev/null
fi

echo "== Synthetic elevation data (a hill near 45.25N, 122.25W)"
mkdir -p "$work/data/smoke"
# Written by the engine image's own rasterio, so no binary fixture is needed.
docker run --rm --user "$(id -u):$(id -g)" -v "$work/data/smoke:/out" --entrypoint python "$ENGINE_IMAGE" -c '
import numpy as np, rasterio
from rasterio.transform import from_origin
n = 500                                   # 0.5 deg at 0.001 deg (~100 m) per pixel
y, x = np.mgrid[0:n, 0:n]
z = (100 + 400 * np.exp(-((x - 250) ** 2 + (y - 250) ** 2) / 8000.0)).astype("float32")
with rasterio.open("/out/smoke.tif", "w", driver="GTiff", width=n, height=n, count=1, dtype="float32",
                   crs="EPSG:4326", transform=from_origin(-122.5, 45.5, 0.001, 0.001), nodata=-9999) as f:
    f.write(z, 1)
'
chmod -R a+rX "$work/data"   # the engine runs as an unprivileged user

echo "== Starting containers"
docker network create "$net" >/dev/null
docker run -d --name "$id-engine" --network "$net" --network-alias rf-engine \
  -e ELEVATION_DATASET=smoke -v "$work/data:/data:ro" "$ENGINE_IMAGE" >/dev/null
docker run -d --name "$id-app" --network "$net" -p 127.0.0.1::80 "$APP_IMAGE" >/dev/null
port="$(docker port "$id-app" 80/tcp | head -1 | sed 's/.*://')"
base="http://127.0.0.1:$port"

for _ in $(seq 60); do
  curl -sf "$base/api/health" >/dev/null 2>&1 && break
  sleep 1
done

echo "== App ($APP_IMAGE)"
check "index.html is served" '[ "$(curl -s -o /dev/null -w "%{http_code}" "$base/")" = 200 ] && curl -s "$base/" | grep -q "id=\"root\""'
check "env-config.js is generated" 'curl -s "$base/env-config.js" | grep -q "window._env_"'
check "unknown routes fall back to the app" 'curl -s "$base/some/client/route" | grep -q "id=\"root\""'
check "a missing /assets/ file is a 404, not the app shell" '[ "$(curl -s -o /dev/null -w "%{http_code}" "$base/assets/missing-0000.js")" = 404 ]'
check "sw.js and index.html are revalidated (Cache-Control: no-cache)" 'curl -sI "$base/sw.js" | grep -qi "^cache-control: no-cache" && curl -sI "$base/" | grep -qi "^cache-control: no-cache"'
check "env-config.js is never cached (no-store)" 'curl -sI "$base/env-config.js" | grep -qi "^cache-control: no-store"'
check "service worker precaches the .mjs worker but not env-config.js" 'sw=$(curl -s "$base/sw.js"); echo "$sw" | grep -q "maplibre-gl-worker-[^\"]*\.mjs" && ! echo "$sw" | grep -q "env-config.js\",revision"'

# Every built asset must come back 200 with the type browsers require:
# module scripts are refused unless served as JavaScript, WASM streaming
# needs application/wasm.
assets="$(docker run --rm --entrypoint sh "$APP_IMAGE" -c 'cd /usr/share/nginx/html && find . -type f | sed "s|^\./||"')"
bad=""
for f in $assets; do
  case "$f" in
    *.mjs|*.js) want='javascript' ;;
    *.css) want='text/css' ;;
    *.wasm) want='application/wasm' ;;
    *) continue ;;
  esac
  got="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$base/$f")"
  case "$got" in
    "200 "*"$want"*) ;;
    *) bad="$bad\n      $f -> $got (want $want)" ;;
  esac
done
check "every .js/.mjs/.css/.wasm asset has the right MIME type" '[ -z "$bad" ] || { printf "$bad\n"; false; }'

if [ "${SMOKE_OFFLINE:-0}" != 1 ]; then
  tile="$(curl -s -o "$work/tile.png" -w '%{http_code} %{content_type}' "$base/basemaps/dark_all/10/163/366.png")"
  check "basemap tile proxy returns a PNG (got: $tile)" '[ "$tile" = "200 image/png" ] && head -c 8 "$work/tile.png" | grep -q PNG'
fi
check "client ?key= is not forwarded (no 5xx)" '[ "$(curl -s -o /dev/null -w "%{http_code}" "$base/basemaps/dark_all/10/163/366.png?key=x")" -lt 500 ]'

echo "== Engine through the app's /api proxy ($ENGINE_IMAGE)"
health="$(curl -s "$base/api/health")"
check "health is ok with 1 elevation file (got: $health)" 'echo "$health" | grep -q "\"status\":\"ok\"" && echo "$health" | grep -q "\"files\":1"'
check "elevation at the hilltop is ~500 m" '
  curl -s -X POST "$base/api/elevation-batch" -H "content-type: application/json" \
    -d "{\"locations\":\"45.25,-122.25\"}" | python3 -c "import sys,json; e=json.load(sys.stdin)[\"results\"][0][\"elevation\"]; sys.exit(0 if 490 < e < 510 else 1)"'
check "elevation outside the data is refused (422), not 0 m" '
  [ "$(curl -s -o /dev/null -w "%{http_code}" -X POST "$base/api/elevation-batch" -H "content-type: application/json" -d "{\"locations\":\"40.0,-100.0\"}")" = 422 ]'
check "ITM link over the hill" '
  curl -s -X POST "$base/api/calculate-link" -H "content-type: application/json" \
    -d "{\"tx_lat\":45.25,\"tx_lon\":-122.40,\"rx_lat\":45.25,\"rx_lon\":-122.10,\"frequency_mhz\":915,\"tx_height\":10,\"rx_height\":2,\"model\":\"itm\"}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); l=d[\"path_loss_db\"]; sys.exit(0 if 100 < l < 250 else 1)"'
check "RF coverage grid (2 km)" '
  curl -s -X POST "$base/api/coverage" -H "content-type: application/json" \
    -d "{\"lat\":45.25,\"lon\":-122.25,\"tx_height_m\":10,\"frequency_mhz\":915,\"tx_power_dbm\":22,\"radius_m\":2000}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d[\"model\"]==\"itm\" and d[\"stats\"][\"cells\"]>0 else 1)"'

# Headless browser: load the app for real and fail on console errors
# (module scripts refused, workers failing, uncaught exceptions).
chrome="${CHROME:-$(command -v google-chrome || command -v google-chrome-stable || command -v chromium || command -v chromium-browser || true)}"
if [ "${SMOKE_BROWSER:-1}" = 1 ] && [ -n "$chrome" ]; then
  echo "== Browser ($chrome)"
  timeout 90 "$chrome" --headless=new --no-sandbox --disable-gpu --use-angle=swiftshader --enable-unsafe-swiftshader \
    --user-data-dir="$work/chrome" --enable-logging=stderr --v=0 --virtual-time-budget=15000 \
    --dump-dom "$base/" >"$work/dom.html" 2>"$work/chrome.log" || true
  # Console lines worth failing on. Benign ones: SwiftShader's GL performance
  # notes, and the analytics beacon a CDN may inject.
  grep 'CONSOLE' "$work/chrome.log" \
    | grep -Ei 'error|failed|uncaught|refused|cannot|undefined is not' \
    | grep -v 'GL Driver Message' | grep -v 'cloudflareinsights' >"$work/console-errors.txt" || true
  check "app renders in a real browser" 'grep -q "id=\"root\"" "$work/dom.html" && [ "$(wc -c <"$work/dom.html")" -gt 2000 ]'
  check "no console errors on load" '[ ! -s "$work/console-errors.txt" ] || { sed "s/^.*CONSOLE[^\"]*/      /" "$work/console-errors.txt" | cut -c1-240; false; }'
else
  echo "== Browser check skipped (no Chrome/Chromium found, or SMOKE_BROWSER=0)"
fi

echo "== Container logs"
app_log="$(docker logs "$id-app" 2>&1)"
check "nginx: no config warnings (uninitialized variables, invalid URLs, emerg)" \
  '! echo "$app_log" | grep -Ei "uninitialized|invalid URL|\[emerg\]|\[alert\]|\[crit\]"'
check "engine: no tracebacks" '! docker logs "$id-engine" 2>&1 | grep -q "Traceback"'

echo
if [ "$failures" -gt 0 ]; then
  echo "SMOKE TEST FAILED: $failures check(s). Do not release these images."
  echo "--- app log (tail)"; echo "$app_log" | tail -20
  echo "--- engine log (tail)"; docker logs "$id-engine" 2>&1 | tail -20
  exit 1
fi
echo "Smoke test passed."
