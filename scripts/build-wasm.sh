#!/usr/bin/env bash
# Rebuild the WASM propagation engine from libmeshrf/ and install it.
#
# Run after any change under libmeshrf/src, libmeshrf/include or
# libmeshrf/vendor, then run `npm test`: wasmGolden.test.js fails if the
# physics output changed. The Emscripten image is pinned so rebuilding
# unchanged source reproduces the committed binary.
set -euo pipefail
EMSDK_IMAGE="emscripten/emsdk:7.0.5@sha256:b65cf3fb6a6737d45401458342164e1e5a1f20b5917bc4dc6c445bae6a0f10c1"
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/libmeshrf"

docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app "$EMSDK_IMAGE" bash -c \
  "rm -rf build_wasm && mkdir build_wasm && cd build_wasm && emcmake cmake .. -DEMSCRIPTEN=1 && emmake make"

cp build_wasm/meshrf.js   js/meshrf.js
cp build_wasm/meshrf.wasm js/meshrf.wasm
cp build_wasm/meshrf.wasm "$root/public/meshrf.wasm"
echo "Installed. Now run: npm test"
