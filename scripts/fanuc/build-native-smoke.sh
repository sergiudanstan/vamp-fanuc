#!/usr/bin/env bash
# Build the native FANUC Python binding and run scripts/fanuc_smoke.py against it.
# Requires a configured native build in build/native (see docs/fanuc.md) and a
# Python with numpy. Override the interpreter with PYTHON=/path/to/python.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo"
cmake --build build/native --target _core_ext vamp_lrmate200id_stub -j "${JOBS:-2}"
stage=build/native/smoke
mkdir -p "$stage/vamp/_core"
cp src/vamp/*.py "$stage/vamp/"
cp src/vamp/_core/__init__.py build/native/_core_ext*.so "$stage/vamp/_core/"
PYTHONPATH="$repo/$stage${PYTHONPATH:+:$PYTHONPATH}" "${PYTHON:-python3}" scripts/fanuc_smoke.py
