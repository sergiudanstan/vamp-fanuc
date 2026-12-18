import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import urdf from '../../resources/lrmate200id/lrmate200id.urdf?raw';
import license from '../../resources/lrmate200id/LICENSE?url&no-inline';
import './style.css';

const meshUrls = import.meta.glob('../../resources/lrmate200id/meshes/visual/*.stl', {
  eager: true, query: '?url', import: 'default',
});
document.querySelector('aside a').href = license;
const ui = Object.fromEntries(
  ['viewport', 'plan', 'play', 'reset', 'progress', 'status', 'showSpheres', 'showObstacle']
    .map(id => [id, document.getElementById(id)]),
);

const start = [-0.85, 0, 0, 0, 0, 0];
const goal = [0.85, 0, 0, 0, 0, 0];
const obstacle = { center: [0.39, 0, 0.695], radius: 0.085 };
let waypoints = [];
let animationStart = null;
let pose = start;
let wasm, env;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x17221e);
const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 20);
camera.up.set(0, 0, 1);
camera.position.set(-0.45, -2.0, 1.2);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
ui.viewport.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.13, 0, 0.4);
controls.enableDamping = true;
controls.update();

new ResizeObserver(() => {
  const { clientWidth: width, clientHeight: height } = ui.viewport;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}).observe(ui.viewport);

scene.add(new THREE.HemisphereLight(0xfff3df, 0x61786c, 2.2));
const light = new THREE.DirectionalLight(0xffffff, 3);
light.position.set(1, -2, 3);
scene.add(light);
const grid = new THREE.GridHelper(3, 30, 0x597c6a, 0x30453a);
grid.rotation.x = Math.PI / 2;
grid.position.z = -0.002;
scene.add(grid);

const sphereGeometry = new THREE.SphereGeometry(1, 24, 16);
const obstacleMesh = new THREE.Mesh(sphereGeometry, new THREE.MeshStandardMaterial({ color: 0xef694c }));
obstacleMesh.position.set(...obstacle.center);
obstacleMesh.scale.setScalar(obstacle.radius);
scene.add(obstacleMesh);

const overlays = new THREE.Group();
const overlayGeometry = new THREE.SphereGeometry(1, 10, 6);
const overlayMaterial = new THREE.MeshBasicMaterial({
  color: 0x77eee7, wireframe: true, transparent: true, opacity: 0.24, depthWrite: false,
});
overlays.visible = false;
scene.add(overlays);

const xml = new DOMParser().parseFromString(urdf, 'application/xml');
const linkNodes = new Map();
const loader = new STLLoader();
const numbers = value => value.trim().split(/\s+/).map(Number);
function applyOrigin(object, element) {
  const origin = element.querySelector('origin');
  if (origin?.hasAttribute('xyz')) object.position.set(...numbers(origin.getAttribute('xyz')));
  if (origin?.hasAttribute('rpy')) object.rotation.set(...numbers(origin.getAttribute('rpy')), 'ZYX');
}
const meshLoads = Array.from(xml.querySelectorAll('robot > link'), async link => {
  const group = new THREE.Group();
  linkNodes.set(link.getAttribute('name'), group);
  const visual = link.querySelector('visual');
  if (!visual) return;
  const filename = visual.querySelector('mesh').getAttribute('filename');
  const [r, g, b] = numbers(visual.querySelector('color').getAttribute('rgba'));
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace), roughness: 0.47,
  });
  const mesh = new THREE.Mesh(await loader.loadAsync(meshUrls['../../resources/lrmate200id/' + filename]), material);
  applyOrigin(mesh, visual);
  group.add(mesh);
});
const joints = new Map();
for (const joint of xml.querySelectorAll('robot > joint')) {
  const origin = new THREE.Group();
  const pivot = new THREE.Group();
  applyOrigin(origin, joint);
  linkNodes.get(joint.querySelector('parent').getAttribute('link')).add(origin);
  origin.add(pivot);
  pivot.add(linkNodes.get(joint.querySelector('child').getAttribute('link')));
  const axis = joint.querySelector('axis');
  if (axis) joints.set(joint.getAttribute('name'), { pivot, axis: new THREE.Vector3(...numbers(axis.getAttribute('xyz'))) });
}
scene.add(linkNodes.get('base_link'));

function takeVector(vector) {
  try {
    return Array.from({ length: vector.size() }, (_, i) => vector.get(i));
  } finally {
    vector.delete();
  }
}

function withConfig(values, action) {
  const vector = new wasm.VectorFloat();
  try {
    for (const value of values) vector.push_back(value);
    return action(vector);
  } finally {
    vector.delete();
  }
}

let jointOrder = Array.from(joints.values());
function setPose(values) {
  pose = values;
  jointOrder.forEach(({ pivot, axis }, index) => pivot.quaternion.setFromAxisAngle(axis, values[index]));
  if (!overlays.visible || !wasm) return;
  const fk = withConfig(values, q => wasm.forward_kinematics(q));
  try {
    const [x, y, z, radii] = ['x', 'y', 'z', 'r'].map(key => takeVector(fk[key]));
    overlays.children.forEach((sphere, i) => {
      sphere.position.set(x[i], y[i], z[i]);
      sphere.scale.setScalar(radii[i]);
    });
  } finally {
    fk.delete();
  }
}

function stop() {
  animationStart = null;
  ui.play.textContent = 'Play';
}
function seek(fraction) {
  const index = fraction * (waypoints.length - 1);
  const lower = Math.floor(index);
  const a = waypoints[lower], b = waypoints[Math.min(lower + 1, waypoints.length - 1)];
  setPose(a.map((value, i) => THREE.MathUtils.lerp(value, b[i], index - lower)));
  ui.progress.value = String(Math.round(fraction * 1000));
}
function resetPath() {
  stop();
  waypoints = [];
  ui.play.disabled = true;
  ui.progress.disabled = true;
  ui.progress.value = '0';
  setPose(start);
}

ui.showSpheres.addEventListener('change', () => {
  overlays.visible = ui.showSpheres.checked;
  setPose(pose);
});
ui.showObstacle.addEventListener('change', () => {
  obstacleMesh.visible = ui.showObstacle.checked;
  env?.clear();
  if (obstacleMesh.visible) env?.add_sphere(...obstacle.center, obstacle.radius);
  if (wasm) {
    resetPath();
    ui.status.textContent = 'Scene updated. Ready to plan.';
  }
});
ui.reset.addEventListener('click', () => {
  stop();
  if (waypoints.length) seek(0);
  else setPose(start);
});
ui.progress.addEventListener('input', () => {
  stop();
  seek(Number(ui.progress.value) / 1000);
});
ui.play.addEventListener('click', () => {
  if (animationStart !== null) {
    stop();
    return;
  }
  const fraction = ui.progress.value === '1000' ? 0 : Number(ui.progress.value) / 1000;
  animationStart = performance.now() - fraction * 4200;
  ui.play.textContent = 'Pause';
});

ui.plan.addEventListener('click', () => {
  resetPath();
  const settings = new wasm.RRTCSettings();
  const rng = new wasm.RNG();
  settings.range = 0.55;
  settings.max_iterations = 5000;
  settings.max_samples = 10000;
  try {
    withConfig(start, from => withConfig(goal, to => {
      if (!wasm.validate(from, env) || !wasm.validate(to, env)) {
        ui.status.textContent = 'Start or goal is in collision.';
        return;
      }
      const direct = wasm.validate_motion(from, to, env);
      const result = wasm.plan_rrtc(from, to, env, settings, rng);
      try {
        if (!result.solved) {
          ui.status.textContent = 'No path found within the planning budget.';
          return;
        }
        const path = result.path;
        try {
          const count = path.size();
          for (let i = 1; i < count; i++) {
            const a = path.get_waypoint(i - 1), b = path.get_waypoint(i);
            try {
              if (!wasm.validate_motion(a, b, env)) throw new Error('A planned segment failed validation.');
            } finally {
              a.delete();
              b.delete();
            }
          }
          path.interpolate_to_n_states(Math.max(241, count));
          waypoints = Array.from({ length: path.size() }, (_, i) => takeVector(path.get_waypoint(i)));
          ui.status.textContent = `${count} waypoints · ${(result.nanoseconds / 1e6).toFixed(2)} ms · ${direct ? 'direct motion clear' : 'direct motion blocked'}`;
          ui.play.disabled = false;
          ui.progress.disabled = false;
        } finally {
          path.delete();
        }
      } finally {
        result.delete();
      }
    }));
  } catch (error) {
    resetPath();
    ui.status.textContent = String(error);
  } finally {
    rng.delete();
    settings.delete();
  }
});

renderer.setAnimationLoop(time => {
  if (animationStart !== null) {
    const fraction = THREE.MathUtils.clamp((time - animationStart) / 4200, 0, 1);
    seek(fraction);
    if (fraction === 1) stop();
  }
  controls.update();
  renderer.render(scene, camera);
});

async function initialize() {
  try {
    const moduleUrl = new URL(import.meta.env.BASE_URL + 'wasm/lrmate200id_wasm.js', document.baseURI);
    const [{ default: createPlanner }] = await Promise.all([
      import(/* @vite-ignore */ moduleUrl.href),
      Promise.all(meshLoads),
    ]);
    wasm = await createPlanner({ locateFile: filename => new URL(filename, moduleUrl).href });
    env = new wasm.Environment();
    if (obstacleMesh.visible) env.add_sphere(...obstacle.center, obstacle.radius);
    jointOrder = takeVector(wasm.get_joint_names()).map(name => joints.get(name));
    for (let i = 0; i < wasm.get_num_spheres(); i++) {
      overlays.add(new THREE.Mesh(overlayGeometry, overlayMaterial));
    }
    setPose(start);
    ui.plan.disabled = false;
    ui.reset.disabled = false;
    ui.status.textContent = `Ready · ${wasm.get_num_spheres()} collision spheres`;
  } catch (error) {
    ui.status.textContent = `Could not load the robot or planner. ${error.message}`;
    console.error(error);
  }
}

initialize();
