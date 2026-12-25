// モン・サン＝ミシェル：潮が満ち引きする干潟に浮かぶ、岩山の修道院
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, lattice, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, merlons, scatter, trees } from './monument-kit.js';
import { birds, flock, lake, painted, people, place, terrain, unit } from './scenery-kit.js';
import { cone, cottages, gable, glow, hip, lampposts, light, pack, prism, ribbon, sailboat, sheep, wallRow, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#7d8c4c', '#5f7439'];
const lamp = glow('#e8dfc8', 0.6);
const pane = glow('#4b4a48', 0.45);
const flood = glow('#c9b48e', 0.8); // 夜に照らされる修道院の石
const stone = () => mat('#b9a37e', { surface: 'stone' });
const pale = () => mat('#cdb994', { surface: 'stone' });
const shade = () => mat('#94815f', { surface: 'stone' });
const slate = () => mat('#59626b', { surface: 'stone' });
const gold = () => mat('#d6a93f', { metalness: 0.7, roughness: 0.3 });

// ---- 干潟と牧草地 ----
const M = { x: -0.75, z: -0.75, r: 2.45, h: 1.95 };
const meadow = (x, z) => smooth(4.75, 5.25, Math.hypot(x, z) + fbm3(x * 0.7, 3, z * 0.7, 3) * 0.7 + smooth(1.6, 0, Math.hypot(x - 4.1, z - 3.0)) * 1.2);
const flats = (x, z) => 0.185 + fbm3(x * 0.55 + 4, 2, z * 0.55, 4) * 0.13 - Math.max(0, 0.1 - Math.abs(fbm3(x * 0.4, 11, z * 0.4, 3))) * 0.5;
const land = (x, z) => Math.max(0.125, flats(x, z)) * (1 - meadow(x, z)) + meadow(x, z) * (0.37 + fbm3(x * 0.8, 5, z * 0.8, 3) * 0.08);
function ground() {
  const [a, b, sand, wet, mud] = [...SOIL, '#c2b08c', '#978a70', '#a59a72'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    const m = meadow(x, z);
    c.copy(sand).lerp(wet, smooth(0.2, 0.14, y));
    // 潮が引いたあとの、さざ波の跡
    c.multiplyScalar(0.96 + Math.sin(x * 26 + fbm3(x * 1.4, 1, z * 1.4, 3) * 16 + z * 9) * 0.035);
    c.lerp(mud, smooth(0.05, 0.3, m)).lerp(a, smooth(0.3, 0.7, m)).lerp(b, smooth(0.5, 1, m) * smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8);
  }, { seed: 111, base: SOIL, surface: 'sand' });
}
const LOW = 0.115;
const HIGH = 0.29;

// ---- 岩山 ----
const reach = (a) => M.r * (1 + fbm3(Math.cos(a) * 1.3, 4, Math.sin(a) * 1.3, 3) * 0.14);
const slope = (t) => (t < 0.3 ? 1 : Math.max(0, 1 - ((t - 0.3) / 0.7)) ** 1.12);
function rise(x, z) {
  const [dx, dz] = [x - M.x, z - M.z];
  const d = Math.hypot(dx, dz);
  const t = d / reach(Math.atan2(dz, dx));
  return 0.16 + slope(t) * M.h + fbm3(x * 1.5, 6, z * 1.5, 4) * 0.32 * smooth(1, 0.75, t) * smooth(0.25, 0.5, t);
}
function mount() {
  const rows = [];
  for (let j = 0; j <= 46; j++) rows.push(Array.from({ length: 120 }, (_, i) => {
    const a = (i / 120) * Math.PI * 2;
    const d = Math.max(0.002, (j / 46) * 1.04) * reach(a);
    const [x, z] = [M.x + Math.cos(a) * d, M.z + Math.sin(a) * d];
    return [x, j > 44 ? 0.06 : rise(x, z), z];
  }));
  const [rock, dark, green, deep] = ['#9c9079', '#6f6656', '#6f8242', '#4d6434'].map((c) => new THREE.Color(c));
  return painted(paint(lattice(rows, null), (c, x, y, z, ny) => {
    const n = fbm3(x * 1.8, y * 1.8, z * 1.8, 4);
    c.copy(rock).lerp(dark, smooth(-0.1, 0.35, n) * 0.8);
    c.lerp(green, smooth(0.5, 0.78, ny + n * 0.7) * smooth(0.25, 0.5, y));
    c.lerp(deep, smooth(0.0, 0.3, n) * smooth(0.5, 0.78, ny + n * 0.7) * 0.7);
  }), 'rock');
}

// ---- 城壁と村 ----
const FRONT = [-0.95, 2.75]; // 城壁と家のある向き（角度）
const around = (a, t) => [M.x + Math.cos(a) * reach(a) * t, M.z + Math.sin(a) * reach(a) * t];
const GATE = 1.28;
function ramparts() {
  const g = group();
  const path = [];
  const N = 84;
  const blocks = [];
  const caps = [];
  const topOf = (a) => 0.72 + Math.sin(a * 3) * 0.05;
  for (let i = 0; i <= N; i++) {
    const a = FRONT[0] + ((FRONT[1] - FRONT[0]) * i) / N;
    const [x, z] = around(a, 1.02);
    path.push([x, topOf(a), z]);
    if (!i) continue;
    const p = path[i - 1];
    const w = Math.hypot(x - p[0], z - p[2]) * 1.08;
    const r = [0, -Math.atan2(z - p[2], x - p[0]), 0];
    const y = (p[1] + topOf(a)) / 2;
    blocks.push({ position: [(x + p[0]) / 2, y / 2, (z + p[2]) / 2], rotation: r, scale: [w, y, 0.13] });
    caps.push({ position: [(x + p[0]) / 2, y - 0.075, (z + p[2]) / 2], rotation: r, scale: [w, 0.028, 0.17] });
  }
  g.add(instanced(unit, stone(), blocks), instanced(unit, shade(), caps), merlons([path], { w: 0.055, h: 0.06, d: 0.13, step: 0.1, material: pale() }));
  // 見張りの塔
  const slits = [];
  for (const [a, r, h, roof] of [[-0.95, 0.24, 1.0, 1], [-0.35, 0.21, 0.88, 0], [0.3, 0.25, 0.92, 0], [0.88, 0.2, 0.95, 1], [1.95, 0.24, 0.9, 0], [2.72, 0.22, 1.05, 1]]) {
    const [x, z] = around(a, 1.05);
    g.add(mesh(new THREE.CylinderGeometry(r, r * 1.12, h, 24), stone(), x, h / 2, z), mesh(new THREE.CylinderGeometry(r * 1.13, r * 1.02, 0.07, 24), pale(), x, h, z));
    if (roof) g.add(place(cone(r * 1.18, 0.4, slate(), 0), x, h + 0.235, z));
    else g.add(merlons([Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * Math.PI * 2) * r * 1.05, h + 0.03, z + Math.sin((i / 12) * Math.PI * 2) * r * 1.05])], { w: 0.055, h: 0.06, d: 0.05, step: 0.1, material: pale() }));
    for (const u of [-0.7, 0, 0.7]) slits.push([x + Math.cos(a + u) * r * 1.03, h * 0.6, z + Math.sin(a + u) * r * 1.03, Math.PI / 2 - a - u, 0.03, 0.09]);
  }
  // 王の門
  const [gx, gz] = around(GATE, 1.03);
  const gate = place(group(), gx, 0, gz, Math.PI / 2 - GATE);
  gate.add(box(0.5, 1.0, 0.34, stone()), box(0.56, 0.04, 0.4, shade(), 0, 0.98, 0), place(hip(0.5, 0.34, 0.24, slate(), 0.14), 0, 1.02, 0), windows([[0, 0.42, 0.172, 0, 0.2, 0.34], [-0.15, 0.84, 0.172, 0, 0.05, 0.08], [0.15, 0.84, 0.172, 0, 0.05, 0.08]], { pane, frame: pale(), kind: 'round', deep: 0.03 }));
  for (const s of [-1, 1]) gate.add(place(prism(0.12, 0.135, 1.08, 12, stone()), s * 0.29, 0, 0.12), place(cone(0.155, 0.28, slate(), 0, 16), s * 0.29, 1.22, 0.12));
  g.add(gate, windows(slits, { pane, kind: 'square' }));
  return pack(g);
}
const WALLS = ['#cdbb9c', '#bfa988', '#d9cbb0', '#b7a07c', '#d6c3a0'];
function village(rows, seed) {
  const r = rng(seed);
  const list = [];
  for (const [t, from, to, n] of rows) for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + 0.5)) / n;
    const [x, z] = around(a, t);
    const [w, d, h] = [0.27 + r() * 0.09, 0.25 + r() * 0.05, 0.3 + r() * 0.14];
    list.push([x, z, w, d, h, Math.PI / 2 - a + (r() < 0.45 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.2, WALLS[Math.floor(r() * 5)], ['#565e66', '#666a6b', '#7a5a48'][Math.floor(r() * 2.4)], rise(x, z) + 0.02]);
  }
  return pack(cottages(list, { pane, trim: '#e4d8c0', pitch: 0.85, floors: 0.19, deep: 0.45 }));
}
// 曲がりながら登る石の道（グランド・リュ）
function street() {
  const points = [];
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    const a = GATE - k * 2.0 + Math.max(0, k - 0.72) * 3.6;
    points.push(around(a, 0.95 - k * 0.52));
  }
  return group(0, 0, 0, ribbon(points, 0.13, mat('#b0a48e', { surface: 'stone' }), (x, z) => rise(x, z) + 0.045, { steps: 110, thick: 0.09 }));
}

// ---- 修道院 ----
const A = { x: M.x, y: 1.95, z: M.z };
const abbeyAt = (...parts) => group(A.x, A.y, A.z, ...parts);
// 控え壁の並ぶ石の棟
function hallOf({ x, z, w, d, y0, h, roof, step = 0.2, rows = [], turn = 0 }) {
  const g = place(group(), x, y0, z, turn);
  g.add(box(w, h, d, flood), box(w + 0.05, 0.035, d + 0.05, pale(), 0, h - 0.02, 0));
  if (roof) g.add(place(gable(w, d, roof, slate(), 0.03), 0, h, 0));
  const ribs = [];
  const n = Math.max(2, Math.round(w / step));
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) ribs.push({ position: [(i / n - 0.5) * (w - 0.05), h * 0.46, s * (d / 2 + 0.03)], scale: [0.05, h * 0.92, 0.08] });
  const m = Math.max(1, Math.round(d / step));
  for (let i = 0; i <= m; i++) for (const s of [-1, 1]) ribs.push({ position: [s * (w / 2 + 0.03), h * 0.46, (i / m - 0.5) * (d - 0.05)], scale: [0.08, h * 0.92, 0.05] });
  g.add(instanced(unit, stone(), ribs));
  const list = rows.flatMap(([y, ww, hh]) => wallRow({ x: 0, y, z: 0, w, d }, { step, width: ww, height: hh, margin: 0.025 }));
  if (list.length) g.add(windows(list, { pane, frame: pale(), deep: 0.02 }));
  return g;
}
const lower = () => pack(abbeyAt(
  hallOf({ x: 0.02, z: 0.05, w: 2.3, d: 1.35, y0: -0.85, h: 1.0, rows: [[0.5, 0.06, 0.16]] }),
  hallOf({ x: -0.85, z: 0.35, w: 0.75, d: 0.95, y0: -0.8, h: 1.2, roof: 0.3, rows: [[0.45, 0.06, 0.14], [0.8, 0.06, 0.18]] }),
  hallOf({ x: 0.95, z: 0.42, w: 0.62, d: 0.72, y0: -0.95, h: 1.3, roof: 0.28, rows: [[0.6, 0.06, 0.14], [0.92, 0.06, 0.18]] }),
));
// ラ・メルヴェイユ（北側の、3階建ての驚異の棟）と回廊
function merveille() {
  const g = abbeyAt(hallOf({ x: 0.42, z: -0.72, w: 1.05, d: 0.55, y0: -1.0, h: 1.62, roof: 0.34, step: 0.175, rows: [[0.45, 0.06, 0.2], [0.85, 0.065, 0.22], [1.22, 0.05, 0.28]] }), hallOf({ x: -0.55, z: -0.68, w: 0.82, d: 0.62, y0: -1.0, h: 1.22, step: 0.165, rows: [[0.42, 0.06, 0.2], [0.8, 0.065, 0.24]] }));
  // 屋上の回廊の庭
  const yard = group(-0.55, 0.22, -0.68);
  yard.add(box(0.46, 0.02, 0.3, mat('#6f9148', { surface: 'grass' }), 0, 0.005, 0));
  const posts = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * 4;
    const s = Math.floor(t);
    const u = (t - s - 0.5) * 2;
    posts.push({ position: [[u * 0.25, 0.075, 0.17], [0.25, 0.075, -u * 0.17], [-u * 0.25, 0.075, -0.17], [-0.25, 0.075, u * 0.17]][s], scale: [0.012, 0.13, 0.012] });
  }
  yard.add(instanced(unit, pale(), posts));
  for (const s of [-1, 1]) yard.add(box(0.8, 0.03, 0.14, slate(), 0, 0.14, s * 0.235), box(0.14, 0.03, 0.34, slate(), s * 0.325, 0.14, 0));
  g.add(yard);
  return pack(g);
}
// 教会：身廊、翼廊、飛び梁のある内陣
function church() {
  const g = abbeyAt();
  const y = 0.13;
  g.add(hallOf({ x: -0.55, z: 0, w: 1.0, d: 0.62, y0: y, h: 0.28, rows: [[0.07, 0.07, 0.15]] }), hallOf({ x: -0.55, z: 0, w: 1.0, d: 0.36, y0: y, h: 0.62, roof: 0.26, rows: [[0.36, 0.065, 0.18]] }));
  g.add(hallOf({ x: 0.12, z: 0, w: 0.4, d: 1.0, y0: y, h: 0.6, step: 0.2, rows: [[0.2, 0.08, 0.28]] }), place(gable(1.0, 0.4, 0.26, slate(), 0.02), 0.12, y + 0.6, 0, Math.PI / 2));
  g.add(hallOf({ x: 0.62, z: 0, w: 0.62, d: 0.4, y0: y, h: 0.72, roof: 0.28, step: 0.155, rows: [[0.36, 0.07, 0.3]] }), hallOf({ x: 0.62, z: 0, w: 0.7, d: 0.72, y0: y, h: 0.3, step: 0.155, rows: [[0.08, 0.07, 0.16]] }));
  // 丸い内陣と小尖塔、飛び梁
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.72, 12), flood, 0.93, y + 0.36, 0), mesh(new THREE.ConeGeometry(0.22, 0.28, 12), slate(), 0.93, y + 0.86, 0), mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 14), flood, 0.93, y + 0.15, 0));
  const spots = [];
  for (let i = -3; i <= 3; i++) spots.push([0.93 + Math.cos(i * 0.42) * 0.4, Math.sin(i * 0.42) * 0.4, -i * 0.42]);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) spots.push([0.35 + i * 0.16, s * 0.4, (-s * Math.PI) / 2]);
  for (const [x, z, a] of spots) {
    const f = place(group(), x, y, z, a);
    const arm = box(0.24, 0.026, 0.026, pale());
    arm.position.set(-0.1, 0.5, 0);
    arm.rotation.z = -0.62;
    f.add(box(0.055, 0.46, 0.045, stone()), place(cone(0.034, 0.19, pale(), 0, 4), 0, 0.555, 0), arm);
    g.add(f);
  }
  // 西の正面
  g.add(box(0.06, 0.68, 0.66, pale(), -1.07, y, 0), place(gable(0.06, 0.66, 0.24, pale(), 0), -1.07, y + 0.68, 0), windows([[-1.102, y + 0.02, 0, -Math.PI / 2, 0.13, 0.28], [-1.102, y + 0.4, 0, -Math.PI / 2, 0.12, 0.24]], { pane, frame: stone(), kind: 'round', deep: 0.025 }));
  return pack(g);
}
const CREST = 0.13 + 0.6;
function bell() {
  const g = abbeyAt();
  const at = group(0.12, CREST, 0);
  at.add(box(0.44, 0.62, 0.44, flood), box(0.5, 0.035, 0.5, pale(), 0, 0.27, 0), box(0.5, 0.04, 0.5, pale(), 0, 0.6, 0));
  at.add(windows([...wallRow({ x: 0, y: 0.33, z: 0, w: 0.44, d: 0.44 }, { step: 0.12, width: 0.07, height: 0.22, margin: 0.03 }), ...wallRow({ x: 0, y: 0.06, z: 0, w: 0.44, d: 0.44 }, { step: 0.15, width: 0.08, height: 0.17, margin: 0.03 })], { pane, frame: pale(), deep: 0.02 }));
  g.add(at);
  return pack(g);
}
function spire() {
  const g = abbeyAt();
  const at = group(0.12, CREST + 0.63, 0);
  at.add(prism(0.17, 0.31, 0.16, 4, slate()), prism(0.008, 0.155, 1.08, 8, slate(), 0.14));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at.add(place(cone(0.04, 0.3, pale(), 0, 4), sx * 0.2, 0.16, sz * 0.2));
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    at.add(place(box(0.08, 0.13, 0.08, pale()), Math.sin(a) * 0.18, 0.04, Math.cos(a) * 0.18, a), place(cone(0.06, 0.16, slate(), 0, 4), Math.sin(a) * 0.18, 0.25, Math.cos(a) * 0.18));
  }
  // 金色の大天使ミカエル
  const angel = group(0, 1.2, 0);
  const ball = (sx, sy, sz, x, y, z, turn = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 10, 8), gold(), x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = turn;
    angel.add(m);
  };
  ball(0.022, 0.05, 0.02, 0, 0.06, 0);
  ball(0.015, 0.017, 0.015, 0, 0.125, 0);
  ball(0.012, 0.07, 0.022, -0.035, 0.11, -0.012, 0.5);
  ball(0.012, 0.07, 0.022, 0.035, 0.11, -0.012, -0.5);
  angel.add(place(box(0.006, 0.09, 0.006, gold()), 0.03, 0.13, 0.012), mesh(new THREE.SphereGeometry(0.02, 8, 6), gold()));
  at.add(angel);
  g.add(at);
  return pack(g);
}

// ---- 橋と牧場 ----
const [GX, GZ] = around(GATE, 1.12);
const CAUSEWAY = [[GX, GZ], [0.35, 2.9], [1.1, 4.0], [1.75, 5.35]];
const DECK = 0.44;
const road = new THREE.CatmullRomCurve3(CAUSEWAY.map(([x, z]) => new THREE.Vector3(x, DECK, z)));
function causeway() {
  const g = group();
  g.add(ribbon(CAUSEWAY, 0.36, mat('#8d8a84', { surface: 'stone' }), DECK, { thick: 0.045 }), ribbon(CAUSEWAY, 0.12, mat('#b39a78', { surface: 'wood' }), DECK + 0.012, { thick: 0.01 }));
  const legs = [];
  const rail = [];
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const [p, d] = [road.getPoint(t), road.getTangent(t)];
    for (const s of [-1, 1]) {
      const [x, z] = [p.x - d.z * s * 0.175, p.z + d.x * s * 0.175];
      rail.push({ position: [x, DECK + 0.045, z], scale: [0.008, 0.09, 0.008] });
      if (i % 3 === 1) legs.push({ position: [p.x - d.z * s * 0.12, DECK / 2, p.z + d.x * s * 0.12], scale: [0.02, DECK - 0.05, 0.02] });
    }
  }
  g.add(instanced(unit, mat('#5d5a54'), [...legs, ...rail]));
  for (const s of [-1, 1]) g.add(ribbon(Array.from({ length: 24 }, (_, i) => { const [p, d] = [road.getPoint(i / 23), road.getTangent(i / 23)]; return [p.x - d.z * s * 0.175, p.z + d.x * s * 0.175]; }), 0.016, mat('#8a6a48'), DECK + 0.095, { thick: 0.012 }));
  return g;
}
function farm() {
  const spots = [[4.6, 2.35, 0.4, 0.3, 0.28, 0.5], [4.15, 3.15, 0.46, 0.32, 0.28, -0.6], [3.35, 4.2, 0.4, 0.3, 0.26, 0.2]];
  const flock_ = scatter(17, { seed: 118, radius: 5.5, size: [0.16, 0.2], y: (x, z) => land(x, z), ok: (x, z) => meadow(x, z) > 0.9 && x + z > 2 && Math.hypot(x - 1.75, z - 5.2) > 0.5 && spots.every(([a, b]) => Math.hypot(a - x, b - z) > 0.4) });
  return group(0, 0, 0, pack(cottages(spots.map(([x, z, w, d, h, t], i) => [x, z, w, d, h, t, ['#d9cbb0', '#cdbb9c', '#e0d4bc'][i], '#8a7350', land(x, z)]), { pane, pitch: 0.8 })), sheep(flock_.map(([x, y, z], i) => [x, y, z, i * 2.1]), { s: 0.95, black: true }));
}
// 門へ通うバス
function shuttle() {
  const b = group();
  b.add(box(0.14, 0.14, 0.38, mat('#b08a5c'), 0, 0.03, 0), box(0.144, 0.065, 0.34, mat('#33404a', { roughness: 0.2 }), 0, 0.085, 0), box(0.12, 0.065, 0.386, mat('#33404a', { roughness: 0.2 }), 0, 0.085, 0), box(0.1, 0.012, 0.388, lamp, 0, 0.05, 0));
  for (const x of [-0.06, 0.06]) for (const z of [-0.12, 0.12]) b.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 12).rotateZ(Math.PI / 2), mat('#22211f'), x, 0.03, z));
  mergeStatic(b);
  return b;
}
function boats() {
  const g = group();
  for (const [x, z, turn, s, color, sail] of [[2.6, -1.9, 0.6, 1.0, '#8f3b2a', '#c9724a'], [3.5, -0.4, 2.2, 0.85, '#2f4a6a', '#f4efe2'], [-2.2, 2.75, -0.5, 0.95, '#f1eee6', '#e9d9b0'], [3.0, 1.2, 1.2, 0.7, '#3f6f5a', '#f4efe2']]) {
    const b = place(sailboat(s, color, sail), x, land(x, z), z, turn);
    b.userData = { bed: land(x, z), phase: x * 2 };
    mergeStatic(b);
    g.add(b);
  }
  return g;
}

export default class MontSaintMichel extends StagedWorld {
  static staticParts = ['island', 'causeway', 'ramparts', 'street', 'villageLow', 'villageHigh', 'lower', 'merveille', 'church', 'bell', 'spire'];
  constructor(scene) {
    const way = road.getPoints(40);
    const onRock = (x, z, gap = 0) => {
      const a = Math.atan2(z - M.z, x - M.x);
      const t = Math.hypot(x - M.x, z - M.z) / reach(a);
      return t > 0.52 && t < 0.97 && !(a > FRONT[0] - 0.05 - gap && a < FRONT[1] + gap);
    };
    const woods = scatter(64, { seed: 113, radius: 4.2, size: [0.17, 0.28], y: (x, z) => rise(x, z) - 0.04, ok: (x, z) => onRock(x, z) });
    // 前の斜面の、家のあいだの庭木
    const gardens = scatter(26, { seed: 114, radius: 3.4, size: [0.1, 0.16], y: (x, z) => rise(x, z) - 0.03, ok: (x, z) => { const a = Math.atan2(z - M.z, x - M.x); const t = Math.hypot(x - M.x, z - M.z) / reach(a); return a > FRONT[0] && a < FRONT[1] && t > 0.44 && t < 0.62; } });
    super(scene, getWorld('montsaintmichel').stages, {
      island: islandBase({ seed: 111, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8d8474' }),
      ground: ground(),
      mount: mount(),
      grass: grass(roundOutline(111), { seed: 111, count: 2300, height: 0.08, heightAt: land, colors: ['#8b9a52', '#7a8c46', '#a3a860', '#6b813c'], avoid: (x, z) => meadow(x, z) < 0.6 || Math.hypot(x - 1.7, z - 5.2) < 0.3 }),
      water: lake((x, z) => (land(x, z) - 0.12) * 0.5, HIGH, { radius: 5.25, deep: '#4a7f86', shallow: '#8fb3a6', depth: 0.3 }),
      lower: lower(),
      woods: trees([...woods, ...gardens], { seed: 115, colors: ['#5f7d3c', '#4e6c32', '#718c48'] }),
      street: street(),
      villageLow: village([[0.88, -0.85, 1.12, 13], [0.88, 1.42, 2.65, 8]], 6),
      church: church(),
      ramparts: ramparts(),
      villageHigh: village([[0.72, -0.8, 1.55, 12], [0.72, 1.6, 2.6, 5], [0.57, -0.5, 1.1, 6]], 9),
      merveille: merveille(),
      causeway: causeway(),
      bell: bell(),
      farm: farm(),
      boats: boats(),
      shuttle: shuttle(),
      visitors: group(
        0, 0, 0,
        people([0.12, 0.3, 0.34, 0.62, 0.8].map((t, i) => { const p = road.getPoint(t); return [p.x + 0.1, DECK, p.z, ['#e0b04a', '#c8452e', '#3f5f8a', '#e8e2d2', '#7d4a7a'][i]]; }), { s: 0.85 }),
        people(scatter(9, { seed: 120, radius: 4.4, size: [0.1, 0.2], y: land, ok: (x, z) => land(x, z) > 0.215 && meadow(x, z) < 0.1 && Math.hypot(x - M.x, z - M.z) > M.r * 1.3 }).map(([x, y, z], i) => [x, y, z, ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2', '#7d4a7a', '#4f7a4a'][i % 6]]), { s: 0.85 }),
      ),
      spire: spire(),
      lamps: lampposts([...[0.1, 0.35, 0.6, 0.85].map((t) => { const [p, d] = [road.getPoint(t), road.getTangent(t)]; return [p.x - d.z * 0.2, DECK - 0.03, p.z + d.x * 0.2, 0.3]; }), ...[-0.5, 0.1, 0.7, 1.7, 2.3].map((a) => { const [x, z] = around(a, 0.95); return [x, rise(x, z), z, 0.3]; })], lamp),
      complete: group(0, 0, 0, birds(12, [M.x, 4.4, M.z]), instanced(rockGeometry(43, 3), rockMat(), scatter(22, { seed: 119, radius: 4.8, size: [0.05, 0.15], y: land, ok: (x, z) => { const t = Math.hypot(x - M.x, z - M.z) / M.r; return t > 1.12 && t < 1.7 && way.every((p) => Math.hypot(p.x - x, p.z - z) > 0.3); } }).map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, i * 3], color: '#8f8572' })))),
    });
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    light(pane, lit);
    light(flood, night, '#e8963c', 0.5);
    // 潮の満ち引き（2分ほどで、引いてまた満ちる）
    const tide = 0.5 + 0.5 * Math.cos(time * 0.055 + 1.75);
    const level = LOW + (HIGH - LOW) * smooth(0, 1, tide);
    this.parts.water.position.y = level - HIGH;
    for (const b of this.parts.boats.children) {
      const { bed, phase } = b.userData;
      const afloat = smooth(0, 0.06, level - bed);
      b.position.y = Math.max(bed, level - 0.025) + Math.sin(time * 1.3 + phase) * 0.006 * afloat;
      b.rotation.z = (1 - afloat) * 0.16 + Math.sin(time * 0.9 + phase) * 0.03 * afloat;
    }
    // 干潟を歩く人は、潮が引いているあいだだけ現れる
    this.parts.visitors.children[1].visible = level < 0.19;
    const { shuttle: bus, complete } = this.parts;
    const k = (1 - Math.cos(time * 0.16)) / 2;
    const [p, d] = [road.getPoint(0.06 + k * 0.86), road.getTangent(0.06 + k * 0.86)];
    bus.position.set(p.x, DECK + 0.014, p.z);
    bus.rotation.y = Math.atan2(d.x, d.z);
    flock(complete.children[0], time);
  }
}
