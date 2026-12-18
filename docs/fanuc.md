# FANUC LR Mate 200iD

VAMP exposes this six-axis arm as `vamp.lrmate200id` in Python,
`vamp::robots::LRMate200iD` in C++, and `lrmate200id_wasm` in WebAssembly.
Configurations are `joint_1` through `joint_6` in radians. The end-effector
frame is ROS-Industrial's `tool0`. Distances are in metres.

The STL meshes and Xacro-derived model come from the ROS-Industrial FANUC
repository at revision [d8f42bd7](https://github.com/ros-industrial/fanuc/tree/d8f42bd73584b255df87098395512538882caea1/fanuc_lrmate200id_support).
Their BSD 3-Clause license is in [resources/lrmate200id/LICENSE](../resources/lrmate200id/LICENSE)
and ships with the web demo.

## Native Python smoke test

Run this from the repository root in an environment that meets the main VAMP
build requirements. The commands below target Ubuntu/WSL on x86-64 with AVX2.

```sh
python3 -m venv venv
. venv/bin/activate
pip install .
python scripts/fanuc_smoke.py
```

The smoke scene rotates between two poses on opposite sides of a sphere. It
checks both endpoints, verifies that the sphere blocks direct joint-space
motion, and checks each edge of the RRT-Connect solution. It also checks
`tool0` at the zero pose.

## Browser demo

Install and activate [Emscripten 4.0.23](https://emscripten.org/docs/getting_started/downloads.html),
then run these commands from the repository root. Node.js and npm are required
for the web portion.

```sh
emcmake cmake -B build-wasm -DCMAKE_BUILD_TYPE=Release \
  -DVAMP_BUILD_WASM=ON -DVAMP_BUILD_PYTHON_BINDINGS=OFF \
  -DVAMP_WASM_ROBOT_MODULES=lrmate200id -DVAMP_WASM_ROBOT_STRUCTS=LRMate200iD
cmake --build build-wasm --target lrmate200id_wasm -j 2

cd web
npm ci
node stage-wasm.mjs
npm run dev
```

Open the loopback URL printed by Vite in a browser with WebGL 2 and
WebAssembly SIMD. **Plan path** calls VAMP RRT-Connect in WASM. **Play** and the
slider move the visible robot along the returned joint path. **Show collision
spheres** displays the sphere positions returned by the WASM forward kinematics.
Toggle **Include obstacle** to compare the same start and goal in a clear scene.
The animation is a joint-space preview with a fixed playback duration.

Shortcut scripts (no absolute paths; run from any directory):

- `scripts/fanuc/build-wasm.sh` configures and builds `lrmate200id_wasm` with an
  activated Emscripten SDK and stages it into `web/public/wasm/`.
- `scripts/fanuc/build-native-smoke.sh` builds the native Python binding in
  `build/native` and runs `scripts/fanuc_smoke.py` (set `PYTHON` to choose the
  interpreter).
- `npm run test:browser -- <url>` inside `web/` runs a headless Chrome smoke test
  (Playwright) against a running `npm run preview` or `npm run dev` server. Set
  `CHROME_PATH` to use a specific Chrome or Chromium binary.

The `FANUC WASM demo to GitHub Pages` workflow
(`.github/workflows/fanuc-pages.yml`) builds the WASM module from the checked-in
header with Emscripten 4.0.23 and publishes `web/dist/` to GitHub Pages on every
push to `fanuc-lrmate200id`. The demo uses relative asset paths, so the same
build works locally and under the Pages sub-path.

For static hosting, run `npm run build` inside `web/` after staging WASM.
Serve the resulting `web/dist/` directory over HTTP(S) with the WASM MIME type
`application/wasm`. The stage script also accepts a custom build output
directory as its argument.

## Regenerate the collision model and header

The model and generated header are checked in. Rebuilding the planners or demo
only requires the normal VAMP and web toolchains. To regenerate the model,
install Python Xacro and build [Foam](https://github.com/CoMMALab/foam/tree/116928f71aaa7c40356d79c84d3c9ff1f4497d90)
and [Cricket](https://github.com/CoMMALab/cricket/tree/3d68f8371a001bac3b6567ec3df08beecceb19a7) following their toolchain
instructions. Cricket's JIT can be disabled with `-DCRICKET_BUILD_JIT=OFF`
when building `fkcc_gen`.

From the repository root, set `FANUC_SRC`, `FOAM_SRC`, and `CRICKET_SRC` to
absolute checkout paths, and `FKCC_GEN` to the absolute path of the built
Cricket executable. Then run:

```sh
python resources/lrmate200id/expand.py "$FANUC_SRC"
(
  cd resources/lrmate200id
  PYTHONPATH="$FOAM_SRC" python "$FOAM_SRC/scripts/generate_sphere_urdf.py" \
    lrmate200id.urdf --output=lrmate200id_spherized.urdf \
    --database=/tmp/lrmate200id-spheres.json --branch=14 \
    --volume_heuristic_ratio=100 --threads=2
)
python resources/lrmate200id/generate_header.py "$CRICKET_SRC" "$FKCC_GEN"
clang-format --sort-includes=false -i src/impl/vamp/robots/lrmate200id.hh
```

The 98-sphere model has 14 spheres per collision link, including the base.
The SRDF excludes adjacent-link self-collisions and leaves all other pairs
enabled. VAMP checks motion using the Cricket kernel with resolution 32.
The model uses the independent joint limits in ROS-Industrial's URDF.
Controller-specific coupled limits, mesh-exact collision and time
parameterization are outside this model.

## Trademarks

FANUC and LR Mate are trademarks of FANUC Corporation; this fork is an
independent educational project not affiliated with or endorsed by FANUC or the
Kavraki Lab.
