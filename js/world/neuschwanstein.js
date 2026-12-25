// ノイシュヴァンシュタイン城：アルプスのふもとの岩山に立つ白い城
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh } from './kit.js';
import { clumpGeometry, fbm3, grass, lattice, leafMat, noise3, paint, roundOutline, smooth } from './nature.js';
import { box, merlons, ring, scatter, trees, v2 } from './monument-kit.js';
import { birds, drift, flock, lake, mist, painted, people, place, terrain, unit } from './scenery-kit.js';
import { cone, cottages, firs, gable, glow, hip, lampposts, lattice3, light, pack, prism, ribbon, sailboat, wallRow, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6f9040', '#537534'];
const wall = glow('#ece4d2', 0.75); // 夜に照らされる白い石灰岩
const lamp = glow('#e8dfc8', 0.6);
const pane = glow('#454a52', 0.4);
const cream = () => mat('#dccfb4', { surface: 'stone' });
const base = () => mat('#c5b89e', { surface: 'stone' });
const slate = () => mat('#55677a', { roughness: 0.6 });
const red = () => mat('#a8583f', { surface: 'stone' });
const gold = () => mat('#d0a040', { metalness: 0.65, roughness: 0.35 });

// ---- 山と湖 ----
const PEAKS = [[-3.5, -2.9, 2.0, 3.3, 1], [-1.9, -4.35, 1.6, 2.5, 2], [-4.7, -1.7, 1.5, 1.9, 3], [0.3, -4.9, 1.2, 1.5, 4]];
const LAKE = { x: 0.75, z: 3.5, a: 2.05, b: 1.1 };
const toLake = (x, z) => Math.hypot((x - LAKE.x) / LAKE.a, (z - LAKE.z) / LAKE.b) - 1 + fbm3(x * 0.7, 4, z * 0.7, 3) * 0.22;
const STREAM = [[-3.72, -0.35], [-3.6, 0.3], [-3.15, 1.2], [-2.2, 2.2], [-0.9, 3.05]];
const brook = new THREE.CatmullRomCurve3(STREAM.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(50);
const toBrook = (x, z) => brook.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const LEVEL = 0.155;
function land(x, z) {
  let h = 0;
  for (const [px, pz, r, high, seed] of PEAKS) {
    const [dx, dz] = [x - px, z - pz];
    const d = Math.hypot(dx, dz) / r;
    if (d > 1.25) continue;
    const a = Math.atan2(dz, dx);
    const spur = 1 - Math.abs(fbm3(Math.cos(a) * 1.7 + seed * 3, Math.sin(a) * 1.7, d, 3)) * 2.2;
    h = Math.max(h, high * Math.max(0, 1 - d * (1.02 - (spur - 0.5) * 0.35)) ** 1.15);
  }
  h += fbm3(x * 1.6, 7, z * 1.6, 5) * 0.55 * smooth(0.1, 1.0, h);
  h *= smooth(5.85, 4.7, Math.hypot(x, z));
  const field = 0.25 + Math.max(0, fbm3(x * 0.5, 8, z * 0.5, 3)) * 0.4 * smooth(0.1, 0.6, toLake(x, z));
  return (field + Math.max(0, h)) * smooth(-0.03, 0.16, toLake(x, z)) - 0.1 * smooth(0.16, 0.0, toLake(x, z)) - smooth(0.17, 0.05, toBrook(x, z)) * 0.13 * smooth(0.6, 0.3, h);
}
function ground() {
  const [a, b, rock, dark, snow, sand] = [...SOIL, '#8d8a82', '#615f5a', '#f2f5f8', '#b8ab8a'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z, ny) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8);
    c.lerp(sand, smooth(0.14, 0.04, Math.min(toLake(x, z), toBrook(x, z) - 0.05)) * 0.8);
    const n = fbm3(x * 1.8, y * 1.8, z * 1.8, 4);
    c.lerp(rock, smooth(0.8, 1.35, y + n * 0.9)).lerp(dark, smooth(0.0, 0.3, n) * smooth(0.9, 1.4, y) * 0.7);
    c.lerp(snow, smooth(1.55, 2.1, y + n * 1.1 + (ny - 0.6) * 0.9));
  }, { seed: 121, base: SOIL, surface: 'soil' });
}

// ---- 城の岩山 ----
const K = { x: 0.35, z: -0.55, a: 2.95, b: 1.85, h: 1.45 };
function near(x, z) {
  const [dx, dz] = [(x - K.x) / K.a, (z - K.z) / K.b];
  const a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / (1 + fbm3(Math.cos(a) * 1.4, 9, Math.sin(a) * 1.4, 3) * 0.16);
}
const drop = (t) => (t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32) ** 0.85);
const cliff = (x, z) => {
  const t = near(x, z);
  return 0.18 + drop(t) * K.h + fbm3(x * 1.7, 5, z * 1.7, 4) * 0.42 * smooth(0.66, 0.78, t) * smooth(1.0, 0.86, t);
};
const high = (x, z) => Math.max(land(x, z), near(x, z) < 1 ? cliff(x, z) : 0);
function hill() {
  const rows = [];
  for (let j = 0; j <= 46; j++) rows.push(Array.from({ length: 130 }, (_, i) => {
    const a = (i / 130) * Math.PI * 2;
    const d = Math.max(0.002, (j / 46) * 1.05) * (1 + fbm3(Math.cos(a) * 1.4, 9, Math.sin(a) * 1.4, 3) * 0.16);
    const [x, z] = [K.x + Math.cos(a) * d * K.a, K.z + Math.sin(a) * d * K.b];
    return [x, j > 44 ? 0.05 : cliff(x, z), z];
  }));
  const [rock, dark, green, deep] = ['#a29c8d', '#6d695f', '#66823a', '#48632e'].map((c) => new THREE.Color(c));
  return painted(paint(lattice(rows, null), (c, x, y, z, ny) => {
    const n = fbm3(x * 1.8, y * 1.8, z * 1.8, 4);
    c.copy(rock).lerp(dark, smooth(-0.1, 0.3, fbm3(x * 3, y * 0.9, z * 3, 3)) * 0.8);
    c.lerp(green, smooth(0.5, 0.78, ny + n * 0.8)).lerp(deep, smooth(0, 0.3, n) * smooth(0.5, 0.78, ny + n * 0.8) * 0.8);
  }), 'rock');
}
// 岩山をつづら折りに登る道
const ROAD = [[4.35, 3.0], [3.75, 1.75], [2.75, 1.45], [1.6, 1.35], [0.75, 1.0], [1.35, 0.55], [2.3, 0.6], [2.75, 0.0], [2.35, -0.55]];
const track = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z)));
const roadY = (x, z) => (Math.max(high(x, z), high(x + 0.09, z), high(x - 0.09, z), high(x, z + 0.09), high(x, z - 0.09)) + high(x, z)) / 2 + 0.05;
const way = track.getPoints(70);
const toRoad = (x, z) => way.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const roads = () => ribbon(ROAD, 0.2, mat('#b9a684', { surface: 'sand' }), roadY, { steps: 130, thick: 0.22 });

// ---- 城 ----
const Y = 0.18 + K.h; // 城の地面
const castle = (...parts) => group(K.x, Y, K.z, ...parts);
// 丸い塔。gallery：張り出した見張り台、roof：とんがり屋根の高さ
function turret(x, y, z, r, h, roof, { gallery = true, rows = 4, body = wall } = {}) {
  const g = group(x, y, z);
  g.add(mesh(new THREE.CylinderGeometry(r, r * 1.03, h, 24), body, 0, h / 2, 0));
  const top = gallery ? r * 1.28 : r * 1.06;
  const list = [];
  for (let k = 0; k < rows; k++) for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + k * 0.7 + 0.5;
    const t = (k + 0.4) / rows;
    list.push([Math.sin(a) * r * 1.0, t * h, Math.cos(a) * r * 1.0, a, r * 0.26, Math.min(0.12, r * 0.6)]);
  }
  if (gallery) {
    const n = 14;
    g.add(mesh(new THREE.CylinderGeometry(top, r * 1.02, 0.09, 24), cream(), 0, h - 0.13, 0), mesh(new THREE.CylinderGeometry(top, top, 0.1, 24), body, 0, h - 0.035, 0), mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.17, 20), body, 0, h + 0.095, 0));
    const teeth = Array.from({ length: n }, (_, i) => ({ position: [Math.cos((i / n) * Math.PI * 2) * top * 0.95, h + 0.04, Math.sin((i / n) * Math.PI * 2) * top * 0.95], rotation: [0, (-i / n) * Math.PI * 2, 0], scale: [0.03, 0.05, (top * Math.PI) / n] }));
    g.add(instanced(unit, cream(), teeth));
    for (let i = 0; i < 6; i++) list.push([Math.sin((i / 6) * Math.PI * 2) * r * 0.96, h + 0.045, Math.cos((i / 6) * Math.PI * 2) * r * 0.96, (i / 6) * Math.PI * 2, r * 0.3, 0.1]);
  }
  const foot = gallery ? h + 0.18 : h;
  g.add(mesh(new THREE.CylinderGeometry(r * 1.13, r * 1.13, 0.022, 24), cream(), 0, foot, 0), place(cone(r * 1.17, roof, slate(), 0, 28), 0, foot + roof / 2 + 0.01, 0), mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.16, 6), gold(), 0, foot + roof + 0.07, 0), mesh(new THREE.SphereGeometry(0.014, 8, 6), gold(), 0, foot + roof + 0.03, 0));
  g.add(windows(list, { pane, frame: cream(), kind: 'round', deep: 0.014 }));
  return g;
}
// 窓の並ぶ白い棟
function wing({ x, z, w, d, h, roof, rows, step = 0.16, turn = 0, y = 0, stepped = false, kind = 'round', body = wall, deep = 0.35 }) {
  const g = place(group(), x, y, z, turn);
  g.add(box(w, h + deep, d, body, 0, -deep, 0), box(w + 0.05, 0.035, d + 0.05, cream(), 0, h - 0.02, 0), box(w + 0.06, 0.12, d + 0.06, base(), 0, -deep + 0.26, 0));
  for (let k = 1; k < rows; k++) g.add(box(w + 0.022, 0.016, d + 0.022, cream(), 0, (h * k) / rows - 0.008, 0));
  if (roof) {
    g.add(place(gable(w, d, roof, slate(), 0.03), 0, h + 0.012, 0));
    if (stepped) {
      // 階段の形の破風
      for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3.5;
        g.add(box(0.06, 0.06 + roof * (1 - Math.abs(u)) * 1.02, d / 7 + 0.004, cream(), s * (w / 2 + 0.005), h, (u * d) / 2));
      }
    }
  }
  const list = [];
  for (let k = 0; k < rows; k++) list.push(...wallRow({ x: 0, y: (h * (k + 0.22)) / rows, z: 0, w, d }, { step, width: step * 0.36, height: (h / rows) * 0.56, margin: 0.05 }));
  g.add(windows(list, { pane, frame: cream(), kind, deep: 0.014 }));
  return g;
}
const GATE = 1.55;
function gatehouse() {
  const g = castle();
  g.add(wing({ x: GATE, z: 0, w: 0.42, d: 0.82, h: 0.62, roof: 0.26, rows: 2, body: red(), stepped: false }));
  for (const s of [-1, 1]) {
    g.add(turret(GATE + 0.16, -0.35, s * 0.43, 0.12, 1.12, 0.26, { body: red(), rows: 3 }));
    // 階段の形の破風
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3.5;
      g.add(box(0.05, 0.05 + 0.3 * (1 - Math.abs(u)), 0.82 / 7 + 0.003, mat('#dcc48e', { surface: 'stone' }), GATE + s * 0.21, 0.62, u * 0.41));
    }
  }
  g.add(box(0.06, 0.66, 0.34, mat('#dcc48e', { surface: 'stone' }), GATE + 0.2, -0.02, 0), windows([[GATE + 0.232, 0.0, 0, Math.PI / 2, 0.19, 0.34], [GATE + 0.232, 0.44, 0, Math.PI / 2, 0.09, 0.14]], { pane, frame: cream(), kind: 'round', deep: 0.03 }));
  // 前庭を囲む壁
  for (const s of [-1, 1]) g.add(box(0.95, 0.72, 0.09, wall, 0.88, -0.4, s * 0.52));
  g.add(merlons([[[0.42, 0.32, 0.52], [1.34, 0.32, 0.52]], [[0.42, 0.32, -0.52], [1.34, 0.32, -0.52]]], { w: 0.05, h: 0.05, d: 0.09, step: 0.095, material: cream() }), box(2.9, 0.4, 1.0, base(), 0.1, -0.38, 0), box(1.05, 0.03, 0.96, mat('#cbbfa4', { surface: 'stone' }), 0.9, 0.012, 0));
  return pack(g);
}
const knights = () => pack(castle(wing({ x: 0.55, z: -0.42, w: 0.95, d: 0.36, h: 0.78, roof: 0.24, rows: 3, step: 0.13 }), wing({ x: 0.33, z: 0.44, w: 0.7, d: 0.4, h: 0.86, roof: 0.27, rows: 3, step: 0.15, stepped: true }), turret(0.72, -0.35, 0.6, 0.095, 1.15, 0.3, { gallery: false, rows: 4 })));
function squareTower() {
  const g = castle();
  const [x, z] = [1.02, -0.4];
  g.add(box(0.36, 1.95, 0.36, wall, x, -0.4, z));
  for (const y of [0.55, 0.95, 1.32]) g.add(box(0.385, 0.02, 0.385, cream(), x, y, z));
  g.add(prism(0.34, 0.255, 0.11, 4, cream(), 1.44).translateX(x).translateZ(z), box(0.48, 0.11, 0.48, wall, x, 1.55, z), merlons([ring(0.46, 0.46, 1.66, x, z)], { w: 0.055, h: 0.055, d: 0.035, step: 0.095, material: cream() }));
  g.add(turret(x, 1.5, z, 0.125, 0.45, 0.42, { gallery: false, rows: 2 }), windows([0.62, 1.02, 1.36].flatMap((y) => wallRow({ x, y, z, w: 0.36, d: 0.36 }, { step: 0.15, width: 0.05, height: y > 1.3 ? 0.09 : 0.18, margin: 0.03 })), { pane, frame: cream(), kind: 'round', deep: 0.014 }));
  return pack(g);
}
// 本館（パラス）：5階建ての大きな棟
const P = { x: -0.72, w: 1.45, d: 0.78, h: 1.5 };
function palas() {
  const g = castle(wing({ x: P.x, z: 0, w: P.w, d: P.d, h: P.h, roof: 0.62, rows: 5, step: 0.145 }));
  for (const s of [-1, 1]) {
    // 破風：窓と、金の飾り
    const x = P.x + s * (P.w / 2 + 0.032);
    const tri = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-P.d / 2, 0), v2(P.d / 2, 0), v2(0, 0.6)]), { depth: 0.045, bevelEnabled: false });
    g.add(place(mesh(tri, wall), P.x + s * (P.w / 2) - (s < 0 ? 0 : 0.01), P.h, 0, (s * Math.PI) / 2));
    g.add(windows([[x + s * 0.016, P.h + 0.06, -0.11, (s * Math.PI) / 2, 0.06, 0.15], [x + s * 0.016, P.h + 0.06, 0, (s * Math.PI) / 2, 0.07, 0.2], [x + s * 0.016, P.h + 0.06, 0.11, (s * Math.PI) / 2, 0.06, 0.15]], { pane, frame: cream(), kind: 'round', deep: 0.014 }));
    g.add(mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 8), gold(), x - s * 0.02, P.h + 0.7, 0));
  }
  // 西の2階建てのバルコニー
  const bx = P.x - P.w / 2 - 0.1;
  for (const y of [0.62, 0.92]) {
    g.add(box(0.22, 0.03, 0.46, cream(), bx, y, 0));
    g.add(instanced(unit, cream(), Array.from({ length: 6 }, (_, i) => ({ position: [bx - 0.09, y + 0.15, (i / 5 - 0.5) * 0.42], scale: [0.02, 0.27, 0.02] }))));
  }
  g.add(place(hip(0.22, 0.46, 0.13, slate(), 0.11), bx, 1.22, 0), box(0.2, 0.62, 0.42, base(), bx, 0, 0));
  // 屋根窓
  for (const s of [-1, 1]) for (const u of [-0.42, -0.14, 0.14, 0.42]) {
    const dormer = place(group(), P.x + u, P.h + 0.13, s * 0.29, s > 0 ? 0 : Math.PI);
    dormer.add(box(0.09, 0.11, 0.14, wall, 0, 0, -0.03), place(gable(0.15, 0.1, 0.08, slate(), 0.01), 0, 0.11, -0.03, Math.PI / 2), windows([[0, 0.02, 0.04, 0, 0.045, 0.075]], { pane, kind: 'round' }));
    g.add(dormer);
  }
  return pack(g);
}
// 本館の角の塔と、いちばん高い北の塔
const corners = () => pack(castle(turret(P.x - P.w / 2, -0.35, 0.4, 0.105, 2.1, 0.4, { rows: 6 }), turret(P.x - P.w / 2, -0.35, -0.4, 0.105, 2.1, 0.4, { rows: 6 }), turret(P.x + P.w / 2, 0, 0.42, 0.12, 1.95, 0.46, { rows: 6 })));
const northTower = () => pack(castle(turret(-0.12, -0.35, -0.5, 0.185, 3.05, 0.78, { rows: 9 }), turret(-0.12 + 0.2, 1.55, -0.5 + 0.06, 0.06, 0.75, 0.24, { gallery: false, rows: 2 })));

// ---- 滝とマリエン橋 ----
const FALL = [[-4.14, 1.1, -1.04], [-3.98, 1.03, -0.8], [-3.82, 0.66, -0.56], [-3.74, 0.17, -0.38]];
function gorge() {
  // 滝の落ちる岩
  const rows = [];
  for (let j = 0; j <= 20; j++) rows.push(Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const t = Math.max(0.01, j / 20);
    const n = 1 + fbm3(Math.cos(a) * 1.8, 3, Math.sin(a) * 1.8, 3) * 0.5;
    const [x, z] = [-4.2 + Math.cos(a) * 0.68 * t * n, -1.1 + Math.sin(a) * 0.68 * t * n];
    return [x, 0.08 + 1.12 * (1 - t ** 4) + fbm3(x * 3, 2, z * 3, 3) * 0.2 * (1 - t), z];
  }));
  const [rock, moss] = ['#8a857a', '#5b7836'].map((c) => new THREE.Color(c));
  return painted(paint(lattice(rows, null), (c, x, y, z, ny) => c.copy(rock).lerp(moss, smooth(0.5, 0.8, ny + noise3(x * 4, y * 4, z * 4) * 0.4))), 'rock');
}
function waterfall() {
  const g = group();
  const foam = mat('#f3f8fa', { transparent: true, opacity: 0.6, depthWrite: false });
  const count = 90;
  const spray = instanced(new THREE.SphereGeometry(1, 7, 5), foam, Array.from({ length: count }, () => ({})));
  spray.castShadow = false;
  spray.frustumCulled = false;
  g.add(spray);
  const flow = ribbon(STREAM, 0.21, mat('#5b98a0', { roughness: 0.08, metalness: 0.2 }), LEVEL + 0.012, { steps: 60, thick: 0.02 });
  flow.castShadow = false;
  g.add(flow);
  g.userData = { spray, line: new THREE.CatmullRomCurve3(FALL.map((p) => new THREE.Vector3(...p))), count };
  return g;
}
const drop3 = new THREE.Object3D();
function pour({ spray, line, count }, time) {
  for (let i = 0; i < count; i++) {
    const splash = i % 6 === 0;
    const t = (((i * 0.618) % 1) + time * 0.45) % 1;
    const p = line.getPoint(splash ? 1 : t ** 1.25);
    const side = ((i * 0.377) % 1) - 0.5;
    if (splash) drop3.position.set(p.x + side * 0.4, p.y + Math.sin(t * Math.PI) * 0.12, p.z + (((i * 0.71) % 1) - 0.4) * 0.3);
    else drop3.position.set(p.x + side * 0.17, p.y + 0.03, p.z + side * 0.05);
    drop3.scale.set(0.034, splash ? 0.034 : 0.085, 0.034);
    drop3.updateMatrix();
    spray.setMatrixAt(i, drop3.matrix);
  }
  spray.instanceMatrix.needsUpdate = true;
}
function marienbridge() {
  const [a, b] = [new THREE.Vector3(-4.5, 1.3, 0.35), new THREE.Vector3(-2.95, 1.3, -1.2)];
  const steel = mat('#6b7276', { metalness: 0.4, roughness: 0.5 });
  const at = (t, y, s) => {
    const p = a.clone().lerp(b, t);
    const d = b.clone().sub(a).normalize();
    return [p.x - d.z * s, p.y + y, p.z + d.x * s];
  };
  const rods = [];
  const N = 12;
  for (let i = 0; i < N; i++) for (const s of [-0.07, 0.07]) {
    const [t, u] = [i / N, (i + 1) / N];
    const under = (v) => -0.06 - 0.26 * (2 * v - 1) ** 2;
    rods.push([at(t, 0, s), at(u, 0, s), 0.014], [at(t, under(t), s), at(u, under(u), s), 0.014], [at(t, 0, s), at(t, under(t), s), 0.008], [at(t, under(t), s), at(u, 0, s), 0.008], [at(t, 0.09, s), at(u, 0.09, s), 0.008], [at(t, 0, s), at(t, 0.09, s), 0.006]);
  }
  const len = a.distanceTo(b);
  const turn = -Math.atan2(b.z - a.z, b.x - a.x);
  const mid = a.clone().lerp(b, 0.5);
  const g = group(0, 0, 0, lattice3(rods, steel), place(box(len + 0.2, 0.016, 0.15, mat('#8f6d4c', { surface: 'wood' })), mid.x, 1.3, mid.z, turn));
  // 橋の両はしをささえる岩
  for (const [p, s] of [[a, -1], [b, 1]]) g.add(place(prism(0.17, 0.42, 1.28, 9, mat('#8f8a7e', { surface: 'rock' })), p.x + s * 0.06, 0.64, p.z - s * 0.06));
  g.add(people([0.25, 0.4, 0.55, 0.7].map((t, i) => [...at(t, 0.016, 0.02), ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2'][i]]), { s: 0.7 }));
  return g;
}

// ---- 湖畔の黄色い城と村 ----
function hohenschwangau() {
  const [x, z] = [4.35, 0.55];
  const g = place(group(), x, land(x, z), z, -0.25);
  const yellow = mat('#dcae5a', { surface: 'stone' });
  const pale = mat('#ecd090');
  g.add(prism(0.62, 0.85, 0.3, 14, mat('#7a9350', { surface: 'grass' }), -0.06));
  const c = group(0, 0.24, 0);
  c.add(box(0.72, 0.62, 0.52, yellow), box(0.76, 0.03, 0.56, pale, 0, 0.6, 0), merlons([ring(0.72, 0.52, 0.63)], { w: 0.045, h: 0.05, d: 0.035, step: 0.08, material: pale }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.add(place(prism(0.11, 0.11, 0.84, 8, yellow), sx * 0.36, 0.42, sz * 0.26), place(prism(0.13, 0.13, 0.05, 8, pale), sx * 0.36, 0.845, sz * 0.26), merlons([Array.from({ length: 9 }, (_, i) => [sx * 0.36 + Math.cos((i / 8) * Math.PI * 2) * 0.11, 0.87, sz * 0.26 + Math.sin((i / 8) * Math.PI * 2) * 0.11])], { w: 0.035, h: 0.04, d: 0.03, step: 0.075, material: pale }));
  c.add(windows([0.1, 0.33].flatMap((y) => wallRow({ x: 0, y, z: 0, w: 0.72, d: 0.52 }, { step: 0.12, width: 0.045, height: 0.12, margin: 0.12 })), { pane, frame: pale, deep: 0.012 }));
  g.add(c);
  return pack(g);
}
const HOUSES = [[3.35, 2.95, 0.44, 0.38, 0.3, 0.4], [4.75, 2.1, 0.46, 0.4, 0.3, -0.5], [3.9, 3.65, 0.42, 0.36, 0.28, 1.0], [4.75, 1.45, 0.36, 0.32, 0.26, 0.2]];
const village = () => pack(cottages(HOUSES.map(([x, z, w, d, h, t], i) => [x, z, w, d, h, t, ['#f0e8d8', '#e8d9b8', '#f0e8d8', '#e3cfa8'][i], '#8a5a40', land(x, z) - 0.02]), { pane, trim: '#8a6a4a', pitch: 0.5, floors: 0.16 }));

// 2頭立ての馬車（+z が前）
function carriage() {
  const g = group();
  const [brown, dark] = [mat('#7a4a2e'), mat('#3f2c20')];
  const ball = new THREE.SphereGeometry(1, 9, 7);
  const horse = [];
  const legs = [];
  for (const x of [-0.035, 0.035]) {
    horse.push({ position: [x, 0.1, 0.17], scale: [0.024, 0.03, 0.06] }, { position: [x, 0.145, 0.235], rotation: [0.8, 0, 0], scale: [0.013, 0.04, 0.02] }, { position: [x, 0.165, 0.262], rotation: [0.5, 0, 0], scale: [0.012, 0.013, 0.028] });
    for (const z of [0.13, 0.21]) legs.push({ position: [x, 0.04, z], scale: [0.026, 0.08, 0.01] });
  }
  g.add(instanced(ball, brown, horse), instanced(unit, dark, legs), box(0.12, 0.06, 0.19, mat('#8f2f2a'), 0, 0.06, -0.04), box(0.13, 0.012, 0.2, mat('#2f2a26'), 0, 0.175, -0.04), box(0.01, 0.01, 0.2, dark, 0, 0.075, 0.12));
  for (const x of [-0.055, 0.055]) {
    for (const z of [-0.12, 0.04]) g.add(box(0.006, 0.07, 0.006, dark, x, 0.11, z));
    for (const z of [-0.1, 0.03]) g.add(mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.01, 14).rotateZ(Math.PI / 2), dark, x * 1.2, 0.036, z));
  }
  g.add(people([[0.025, 0.08, -0.04, '#3f5f8a'], [-0.025, 0.08, -0.06, '#e8e2d2']], { s: 0.55 }));
  return g;
}

export default class Neuschwanstein extends StagedWorld {
  static staticParts = ['island', 'road', 'gatehouse', 'knights', 'squareTower', 'palas', 'corners', 'northTower', 'hohenschwangau', 'village', 'bridge'];
  constructor(scene) {
    const inCastle = (x, z) => x > K.x - 1.85 && x < K.x + 2.0 && Math.abs(z - K.z) < 0.72;
    const free = (x, z, gap = 0) => toLake(x, z) > 0.16 + gap * 0.5 && toBrook(x, z) > 0.2 + gap && toRoad(x, z) > 0.17 + gap && !HOUSES.some(([a, b]) => Math.hypot(a - x, b - z) < 0.36 + gap) && Math.hypot(x - 4.35, z - 0.55) > 0.72 + gap && !inCastle(x, z) && Math.hypot(x + 4.0, z + 0.8) > 0.85 && Math.hypot(x + 4.5, z - 0.35) > 0.4 && Math.hypot(x + 2.95, z + 1.2) > 0.4 && !(Math.abs(x - z + 3.3) < 0.95 && x + z > -5 && x + z < -2.6);
    const woods = scatter(250, { seed: 123, radius: 5.45, size: [0.34, 0.62], y: (x, z) => high(x, z) - 0.03, ok: (x, z) => {
      const y = high(x, z);
      return free(x, z, 0.03) && y < 1.75 && (near(x, z) < 1.12 || land(x, z) > 0.42 || (x < -1.0 && z < 2.6) || (z < -1.8 && x < 3.4));
    } });
    const half = woods.length >> 1;
    const autumn = scatter(44, { seed: 125, radius: 5.4, size: [0.18, 0.28], y: (x, z) => high(x, z) - 0.03, ok: (x, z) => free(x, z, 0.08) && high(x, z) < 1.0 && woods.every((p) => Math.hypot(p[0] - x, p[2] - z) > 0.22) });
    super(scene, getWorld('neuschwanstein').stages, {
      island: islandBase({ seed: 121, top: SOIL[0], top2: SOIL[1], rock: '#8b877e' }),
      ground: ground(),
      grass: grass(roundOutline(121), { seed: 121, count: 2000, height: 0.085, heightAt: land, avoid: (x, z) => !free(x, z) || land(x, z) > 0.7 || near(x, z) < 1 }),
      lake: lake(land, LEVEL, { x: LAKE.x, z: LAKE.z, radius: 2.3, deep: '#1f5f6c', shallow: '#6fb0a8', depth: 0.22 }),
      hill: hill(),
      firs: firs(woods.slice(0, half)),
      road: roads(),
      gatehouse: gatehouse(),
      waterfall: group(0, 0, 0, gorge(), waterfall()),
      hohenschwangau: hohenschwangau(),
      palas: palas(),
      forest: firs(woods.slice(half), { seed: 8 }),
      knights: knights(),
      bridge: pack(marienbridge()),
      squareTower: squareTower(),
      village: village(),
      autumn: trees(autumn, { seed: 126, colors: ['#c98a2e', '#b8622a', '#d6a83a', '#8f8a34', '#a84a2a'] }),
      corners: corners(),
      carriage: carriage(),
      boats: group(0, 0, 0, sailboat(0.7, '#f1eee6'), sailboat(0.6, '#8f3b2a', '#f4efe2')),
      northTower: northTower(),
      lamps: lampposts([[4.15, 2.2], [3.3, 1.95], [2.2, 1.72], [1.1, 1.38], [1.75, 0.32], [2.98, 0.3], [2.65, -0.78]].map(([x, z]) => [x, high(x, z) - 0.02, z, 0.27]), lamp),
      complete: group(0, 0, 0, birds(9, [K.x, 4.6, K.z]), mist([[-1.6, 1.35, 0.6, 1.2], [1.6, 1.05, 0.9, 1.0], [-3.4, 1.9, -1.4, 1.1]], { opacity: 0.055 }), flowers(free)),
    });
    this.parts.boats.children.forEach((b) => mergeStatic(b));
    mergeStatic(this.parts.carriage);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    light(pane, lit);
    light(wall, night, '#e0a860', 0.42);
    pour(this.parts.waterfall.children[1].userData, time);
    // 馬車は、村と城の門を行き来する
    const k = (time * 0.02) % 2;
    const [t, dir] = k < 1 ? [0.04 + k * 0.92, 1] : [0.96 - (k - 1) * 0.92, -1];
    const [p, d] = [track.getPointAt(t), track.getTangentAt(t).multiplyScalar(dir)];
    const { carriage: cart } = this.parts;
    cart.position.set(p.x, roadY(p.x, p.z), p.z);
    cart.rotation.order = 'YXZ';
    cart.rotation.y = Math.atan2(d.x, d.z);
    cart.rotation.x = -Math.atan((roadY(p.x + d.x * 0.15, p.z + d.z * 0.15) - roadY(p.x - d.x * 0.15, p.z - d.z * 0.15)) / 0.3);
    this.parts.boats.children.forEach((b, i) => {
      const a = time * 0.05 * (i ? -1 : 1) + i * 2.4 + 1;
      b.position.set(LAKE.x + Math.cos(a) * 1.25, LEVEL - 0.02 + Math.sin(time * 1.2 + i) * 0.004, LAKE.z + 0.1 + Math.sin(a) * 0.38);
      b.rotation.y = -Math.atan2(Math.cos(a) * 0.38, -Math.sin(a) * 1.25) + (i ? Math.PI : 0);
    });
    const [flying, fog] = this.parts.complete.children;
    flock(flying, time);
    drift(fog, time);
  }
}

function flowers(free) {
  const list = scatter(110, { seed: 127, radius: 5.5, size: [0.045, 0.075], y: (x, z) => land(x, z) + 0.05, ok: (x, z) => free(x, z) && land(x, z) < 0.55 && near(x, z) > 1.02 });
  return instanced(clumpGeometry('blossom', 30), leafMat('blossom'), list.map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, 0], color: ['#f4f0e4', '#f0c84e', '#8f7ad0', '#e07a9a'][i % 4] })));
}
