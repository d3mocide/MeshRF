#!/usr/bin/env bash
# Build NTIA ITM (libmeshrf/vendor/itm) as a shared library for rf-engine.
# Same ITM sources as the WASM engine, so server and browser run identical
# ITM, plus rf-engine/native/itm_ray.cpp (batch helper for coverage).
#
#   scripts/build-itm-native.sh [output path]   (default: rf-engine/native/libitm.so)
#
# Used by rf-engine/Dockerfile, CI and local dev. Needs g++ (C++17).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/rf-engine/native/libitm.so}"
mkdir -p "$(dirname "$out")"
"${CXX:-g++}" -std=c++17 -O2 -fPIC -shared \
  -I "$root/libmeshrf/vendor/itm/include" \
  "$root"/libmeshrf/vendor/itm/src/*.cpp \
  "$root"/rf-engine/native/itm_ray.cpp \
  -o "$out"
echo "Built $out"
