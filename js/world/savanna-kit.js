// アフリカの景色に共通の部品：ゾウ・キリン・シマウマなどの動物、アカシア、茅ぶきの家、たき火
import { THREE, beam, group, instanced, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, leafMat } from './nature.js';
import { box, v2 } from './monument-kit.js';
import { place, unit } from './scenery-kit.js';

// 動物の体の模様を、形の位置から描く材質
const hides = new Map();
function hide(name, color, code) {
  if (hides.has(name)) return hides.get(name);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHide = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHide;
vec3 cellAt(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${code}`);
  };
  m.customProgramCacheKey = () => `hide-${name}`;
  hides.set(name, m);
  return m;
}
// 遠くでは模様を均して、ちらつかないようにする
const giraffeHide = () => hide('giraffe', '#e3c694', `
vec3 q = vHide * 30.0;
vec3 base = floor(q);
float d1 = 9.0, d2 = 9.0;
for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
  vec3 o = vec3(float(i), float(j), float(k));
  float d = length(base + o + cellAt(base + o) * 0.8 - q);
  if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
}
float soft = clamp(length(fwidth(q)) * 0.7, 0.02, 1.0);
float spot = mix(smoothstep(0.1, 0.1 + soft, d2 - d1), 0.72, smoothstep(0.5, 1.0, soft));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.16, 0.06), spot * smoothstep(0.05, 0.16, vHide.y));`);
const zebraHide = () => hide('zebra', '#f1ece2', `
float legs = smoothstep(0.12, 0.09, vHide.y);
float w = mix(vHide.x * 210.0 + sin(vHide.y * 34.0) * 1.3 + vHide.y * 60.0, vHide.y * 330.0, legs);
float soft = clamp(fwidth(w), 0.05, 6.0);
float band = mix(smoothstep(-soft * 0.5, soft * 0.5, sin(w)), 0.5, smoothstep(1.2, 3.0, soft));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), band);`);

const ball = new THREE.SphereGeometry(1, 14, 10);
function sculptor(g) {
  return {
    part(material, x, y, z, sx, sy, sz, turn = 0) {
      const m = mesh(ball, material, x, y, z);
      m.scale.set(sx, sy, sz);
      m.rotation.z = turn;
      g.add(m);
      return m;
    },
    tube(material, points, r, segments = 14) {
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, 8), material));
    },
    leg(material, x, z, top, r, r2, bend = 0) {
      g.add(beam([x, top, z], [x + bend, top * 0.48, z], r, material, r2 * 1.15, 9), beam([x + bend, top * 0.5, z], [x + bend * 0.4, 0, z], r2, material, r2 * 0.95, 9));
    },
  };
}
// ---- 動物（+x を向く） ----
export function elephant(s = 1, tusks = true) {
  const g = group();
  const { part, tube, leg } = sculptor(g);
  const [skin, inner, ivory] = [mat('#847a70', { surface: 'thatch' }), mat('#6f655d'), mat('#efe6d0', { roughness: 0.5 })];
  part(skin, -0.02, 0.29, 0, 0.185, 0.135, 0.115);
  part(skin, -0.13, 0.28, 0, 0.09, 0.115, 0.1);
  part(skin, 0.1, 0.3, 0, 0.1, 0.12, 0.1);
  part(skin, 0.22, 0.355, 0, 0.08, 0.088, 0.066, 0.3);
  tube(skin, [[0.27, 0.35, 0], [0.31, 0.27, 0], [0.32, 0.17, 0], [0.315, 0.08, 0], [0.34, 0.035, 0]], 0.024);
  tube(skin, [[0.26, 0.36, 0], [0.305, 0.29, 0], [0.315, 0.21, 0]], 0.034, 8);
  for (const z of [-1, 1]) {
    const ear = part(z > 0 ? skin : skin, 0.155, 0.335, z * 0.092, 0.075, 0.098, 0.012, -0.15);
    ear.rotation.y = z * 0.55;
    part(inner, 0.262, 0.365, z * 0.052, 0.007, 0.007, 0.007);
    if (tusks) tube(ivory, [[0.27, 0.3, z * 0.035], [0.32, 0.255, z * 0.045], [0.37, 0.265, z * 0.045]], 0.0085, 8);
    leg(skin, 0.105, z * 0.062, 0.25, 0.046, 0.036);
    leg(skin, -0.13, z * 0.062, 0.25, 0.05, 0.036, -0.008);
  }
  tube(inner, [[-0.2, 0.33, 0], [-0.225, 0.26, 0], [-0.22, 0.17, 0]], 0.006, 6);
  g.scale.setScalar(s);
  return g;
}
export function giraffe(s = 1) {
  const g = group();
  const { part, tube, leg } = sculptor(g);
  const [coat, dark] = [giraffeHide(), mat('#4a2f1e')];
  part(coat, 0, 0.36, 0, 0.115, 0.068, 0.055, 0.22);
  part(coat, 0.07, 0.39, 0, 0.06, 0.068, 0.046);
  for (const [r, a, b] of [[0.036, 0, 0.5], [0.028, 0.35, 0.8], [0.022, 0.65, 1]]) {
    const at = (t) => [0.085 + t * 0.12, 0.4 + t * 0.32, 0];
    g.add(beam(at(a), at(b), r * 1.15, coat, r * 0.95, 10));
  }
  part(coat, 0.232, 0.735, 0, 0.042, 0.021, 0.02, -0.35);
  part(dark, 0.268, 0.72, 0, 0.012, 0.012, 0.013);
  for (const z of [-1, 1]) {
    g.add(beam([0.205, 0.75, z * 0.009], [0.2, 0.785, z * 0.012], 0.0045, dark));
    part(coat, 0.2, 0.745, z * 0.026, 0.008, 0.006, 0.016);
    leg(coat, 0.075, z * 0.028, 0.36, 0.021, 0.011);
    leg(coat, -0.08, z * 0.028, 0.33, 0.024, 0.011, -0.012);
  }
  tube(dark, [[-0.11, 0.36, 0], [-0.135, 0.28, 0], [-0.13, 0.2, 0]], 0.005, 6);
  g.scale.setScalar(s);
  return g;
}
export function zebra(s = 1, grazing = false) {
  const g = group();
  const { part, tube, leg } = sculptor(g);
  const [coat, dark] = [zebraHide(), mat('#2b2622')];
  part(coat, 0, 0.17, 0, 0.1, 0.052, 0.042);
  part(coat, -0.06, 0.175, 0, 0.05, 0.052, 0.042);
  const [nx, ny] = grazing ? [0.165, 0.09] : [0.14, 0.26];
  g.add(beam([0.07, 0.18, 0], [nx, ny, 0], 0.036, coat, 0.022, 10));
  part(coat, nx + 0.028, ny - (grazing ? 0.025 : 0.004), 0, 0.04, 0.018, 0.017, grazing ? -0.8 : -0.45);
  part(dark, nx + (grazing ? 0.052 : 0.06), ny - (grazing ? 0.052 : 0.02), 0, 0.012, 0.012, 0.013);
  for (const z of [-1, 1]) {
    part(coat, nx + 0.002, ny + 0.024, z * 0.012, 0.005, 0.014, 0.005);
    leg(coat, 0.065, z * 0.022, 0.15, 0.017, 0.009);
    leg(coat, -0.075, z * 0.022, 0.15, 0.02, 0.009, -0.008);
  }
  tube(dark, [[-0.1, 0.18, 0], [-0.12, 0.13, 0], [-0.115, 0.07, 0]], 0.005, 6);
  g.scale.setScalar(s);
  return g;
}
// 角の長い、こぶのある牛（ゼブ）
export function zebu(color = '#b08a66') {
  const g = group();
  const { part, tube, leg } = sculptor(g);
  const [coat, horn] = [mat(color), mat('#e2d8c2')];
  part(coat, 0, 0.155, 0, 0.115, 0.058, 0.05);
  part(coat, 0.06, 0.215, 0, 0.032, 0.03, 0.022);
  part(coat, 0.115, 0.17, 0, 0.045, 0.038, 0.03, 0.3);
  part(coat, 0.165, 0.18, 0, 0.038, 0.021, 0.02, -0.5);
  for (const z of [-1, 1]) {
    tube(horn, [[0.155, 0.2, z * 0.014], [0.15, 0.225, z * 0.045], [0.155, 0.275, z * 0.05]], 0.0055, 8);
    leg(coat, 0.075, z * 0.028, 0.13, 0.017, 0.011);
    leg(coat, -0.08, z * 0.028, 0.13, 0.02, 0.011);
  }
  tube(coat, [[-0.112, 0.17, 0], [-0.128, 0.11, 0], [-0.125, 0.05, 0]], 0.0055, 6);
  return g;
}
export function merge(list) {
  for (const animal of list) mergeStatic(animal);
}

// ---- 草木と家 ----
// 平たい笠のような形のアカシア。spots：[x, y, z, 大きさ]
export function acacias(spots, { seed = 6, colors = ['#66793a', '#586c33', '#748543'] } = {}) {
  const r = rng(seed);
  const wood = [];
  const crowns = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const stick = (a, b, thick) => {
    const d = b.clone().sub(a);
    dummy.quaternion.setFromUnitVectors(up, d.clone().normalize());
    wood.push({ position: a.clone().add(b).multiplyScalar(0.5).toArray(), rotation: [dummy.rotation.x, dummy.rotation.y, dummy.rotation.z], scale: [thick, d.length(), thick] });
  };
  for (const [x, y, z, s] of spots) {
    const root = new THREE.Vector3(x, y - 0.03, z);
    const fork = new THREE.Vector3(x + (r() - 0.5) * 0.2 * s, y + s * 0.72, z + (r() - 0.5) * 0.2 * s);
    stick(root, fork, s);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r();
      const d = s * (0.42 + r() * 0.3);
      const tip = new THREE.Vector3(fork.x + Math.cos(a) * d, y + s * (1.22 + r() * 0.12), fork.z + Math.sin(a) * d);
      stick(fork, tip, s * 0.5);
      crowns.push({ position: [tip.x, tip.y + s * 0.05, tip.z], rotation: [0, r() * 6, 0], scale: [s * 0.46, s * 0.17, s * 0.46], color: colors[i % colors.length] });
    }
    crowns.push({ position: [fork.x, y + s * 1.4, fork.z], rotation: [0, r() * 6, 0], scale: [s * 0.62, s * 0.18, s * 0.62], color: colors[0] });
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.035, 0.055, 1, 7), mat('#6a5240', { surface: 'bark' }), wood), instanced(clumpGeometry('tree', 60), leafMat('tree'), crowns));
}
// 茅ぶき屋根の丸い家
export function hut(r, h, door, wall = '#a8744c') {
  const g = group();
  g.add(mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 20), mat(wall, { surface: 'soil' }), 0, h / 2, 0));
  g.add(mesh(new THREE.LatheGeometry([[r * 1.35, h * 0.86], [r * 1.36, h * 0.93], [r * 0.95, h * 1.28], [r * 0.45, h * 1.72], [r * 0.07, h * 2.05], [0, h * 2.07]].map(([a, b]) => v2(a, b)), 22), mat('#a98e58', { surface: 'thatch' })));
  g.add(box(r * 0.5, h * 0.66, r * 0.12, door, 0, 0, r * 0.98));
  return g;
}
// たき火。flame：夜に光る材質
export function campfire(x, y, z, flame, s = 1) {
  const g = group(x, y, z);
  const stones = Array.from({ length: 8 }, (_, i) => ({ position: [Math.cos(i * 0.785) * 0.075 * s, 0.012 * s, Math.sin(i * 0.785) * 0.075 * s], rotation: [i, i * 2, 0], scale: 0.03 * s }));
  g.add(instanced(unit, mat('#8a8078', { surface: 'stone' }), stones));
  for (let i = 0; i < 4; i++) g.add(place(beam([-0.055 * s, 0.01, 0], [0.03 * s, 0.045 * s, 0], 0.008 * s, mat('#4d3626')), 0, 0, 0, i * 1.57));
  g.add(mesh(new THREE.ConeGeometry(0.028 * s, 0.1 * s, 7), flame, 0, 0.055 * s, 0));
  return g;
}
