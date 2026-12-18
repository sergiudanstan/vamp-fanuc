#!/usr/bin/env bash
# Build the FANUC LR Mate 200iD WebAssembly module and stage it for the web demo.
# Requires an activated Emscripten SDK (emcc/emcmake on PATH). Run from anywhere.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo"
emcmake cmake -B build-wasm -DCMAKE_BUILD_TYPE=Release -DVAMP_BUILD_WASM=ON \
  -DVAMP_BUILD_PYTHON_BINDINGS=OFF \
  -DVAMP_WASM_ROBOT_MODULES=lrmate200id -DVAMP_WASM_ROBOT_STRUCTS=LRMate200iD
cmake --build build-wasm --target lrmate200id_wasm -j "${JOBS:-2}"
ls -l build-wasm/wasm/lrmate200id_wasm.js build-wasm/wasm/lrmate200id_wasm.wasm
(cd web && node stage-wasm.mjs ../build-wasm/wasm)
