// サントリーニ島：カルデラの崖に白い家と青い屋根が重なる、エーゲ海の島
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, cypresses, lathe, scatter, trees } from './monument-kit.js';
import { birds, flock, hull, painted, people, place, terrain, unit } from './scenery-kit.js';
import { cone, glow, lattice3, light, openWater, pack, prism, ribbon, sailboat, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#a5905f', '#857346'];
const white = glow('#f6f3ea', 0.85); // 夜、灯りに染まる漆喰の壁
const pane = glow('#3f5f78', 0.35);
const lamp = glow('#f3e6c8', 0.6);
const pool = glow('#4fb6cf', 0.08);
const blue = () => mat('#2a66b0', { roughness: 0.45 });
const door = () => mat('#2f6fae', { roughness: 0.6 });
const floorTone = () => mat('#e4ddcd', { surface: 'plain' });
const SEA = 0.2;

// ---- 島の形 ----
// u：海（手前）へ向かう向き、v：崖に沿う向き
const axis = (x, z) => [(x + z) * Math.SQRT1_2, (z - x) * Math.SQRT1_2];
const spot = (u, v) => [(u - v) * Math.SQRT1_2, (u + v) * Math.SQRT1_2];
const rim = (v) => 0.35 + 0.15 * v * v + Math.sin(v * 1.9 + 0.6) * 0.2; // 崖の下の波打ち際
const lean = (v) => 0.3 * v + Math.cos(v * 1.9 + 0.6) * 0.38;
const inland = (x, z) => {
  const [u, v] = axis(x, z);
  return (rim(v) - u) / Math.hypot(1, lean(v)) + fbm3(x * 1.5, 2, z * 1.5, 3) * 0.12;
};
const TOP = 2.0;
// 波打ち際からの距離ごとの高さ：船着き場 → 崖 → 家の並ぶ斜面 → 尾根 → 裏のなだらかな畑
const PROFILE = [[-1.6, -0.5], [-0.5, -0.12], [0, 0.17], [0.12, 0.27], [0.34, 0.29], [0.5, 0.78], [0.66, 1.08], [2.1, 1.94], [2.45, TOP], [2.9, 1.9], [4.4, 0.75], [5.6, 0.3], [7, 0.2]];
function profile(d) {
  if (d <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) if (d < PROFILE[i][0]) {
    const [[a, p], [b, q]] = [PROFILE[i - 1], PROFILE[i]];
    return p + ((q - p) * (d - a)) / (b - a);
  }
  return 0.2;
}
const ISLET = { x: 3.35, z: 2.2, r: 0.85 };
function land(x, z) {
  const d = inland(x, z);
  const ends = smooth(5.75, 4.6, Math.hypot(x, z));
  let h = profile(d);
  if (h > 0.2) h = 0.2 + (h - 0.2) * (0.25 + 0.75 * ends) + fbm3(x * 1.3, 5, z * 1.3, 4) * 0.22 * smooth(0.2, 0.5, h) * smooth(2.2, 3.2, d);
  // 湾のまん中の火山島
  const k = Math.hypot(x - ISLET.x, z - ISLET.z) / (ISLET.r * (1 + fbm3(x * 1.4, 9, z * 1.4, 3) * 0.6));
  const cone1 = 0.52 * Math.max(0, 1 - k) ** 0.8 - 0.2 * smooth(0.3, 0.05, k) + (fbm3(x * 4, 3, z * 4, 3) * 0.16) * smooth(1.1, 0.7, k);
  return Math.max(h, k < 1.25 ? 0.16 + cone1 - smooth(1, 1.25, k) * 0.6 : -9);
}
const [ASH, RED, BLACK, CREAM, BROWN, LAVA] = ['#b8a88a', '#9c5a40', '#4c443f', '#d3c4a4', '#7d6350', '#3d3936'].map((c) => new THREE.Color(c));
function ground() {
  const [soil, dry, green] = [...SOIL, '#8c8b4c'].map((c) => new THREE.Color(c));
  // 崖の部分は、地層の面（cliffs）より少し奥へ引っこめる
  const behind = (x, z) => land(x, z) - 0.22 * smooth(0.26, 0.42, inland(x, z)) * smooth(0.8, 0.66, inland(x, z)) * smooth(4.15, 3.8, Math.abs(axis(x, z)[1]));
  return terrain(behind, (c, x, y, z, ny) => {
    const n = fbm3(x * 1.6, y * 1.6, z * 1.6, 4);
    c.copy(soil).lerp(dry, smooth(-0.2, 0.25, n) * 0.7).lerp(green, smooth(0.0, 0.3, fbm3(x * 1.1, 14, z * 1.1, 3)) * 0.7);
    c.lerp(BROWN, smooth(0.8, 0.6, ny) * 0.8);
    if (Math.hypot(x - ISLET.x, z - ISLET.z) < 1.35) c.copy(LAVA).lerp(RED, smooth(0.05, 0.35, n) * 0.6);
    c.lerp(BLACK, smooth(0.3, 0.2, y) * 0.45);
  }, { seed: 141, base: SOIL, surface: 'soil' });
}
// 崖の表面：火山灰と溶岩の地層が横じまになる
function cliffs() {
  const [ROWS, COLS] = [22, 260];
  const [pos, uv, index] = [[], [], []];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
    const v = -4.15 + (i / COLS) * 8.3;
    const t = j / ROWS;
    const [x, z] = slopeAt(v, 0.24 + t * 0.52);
    const [ex, ez] = slopeAt(v, 0.22 + t * 0.52 + noise3(v * 3.2, t * 1.4, 7) * 0.05 + noise3(v * 9, t * 3, 2) * 0.025);
    const fade = smooth(0, 0.12, t) * smooth(1, 0.86, t) * smooth(4.15, 3.7, Math.abs(v));
    pos.push(x + (ex - x) * fade, land(x, z) - 0.06 + fade * 0.075, z + (ez - z) * fade);
    uv.push(i / 20, t * 2);
    if (i < COLS && j < ROWS) {
      const p = j * (COLS + 1) + i;
      index.push(p, p + COLS + 1, p + 1, p + 1, p + COLS + 1, p + COLS + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return painted(paint(geo, (c, x, y, z) => {
    const band = y * 7.5 + fbm3(x * 0.8, 1, z * 0.8, 3) * 1.6;
    const k = Math.floor(band);
    const layers = [ASH, RED, BLACK, CREAM, BROWN, RED];
    c.copy(layers[((k % 6) + 6) % 6]).lerp(layers[(((k + 1) % 6) + 6) % 6], smooth(0.7, 1, band - k));
    c.lerp(BROWN, 0.3 + fbm3(x * 1.2, y, z * 1.2, 3) * 0.5).multiplyScalar(0.95 + noise3(x * 7, y * 12, z * 7) * 0.2);
  }), 'rock');
}
// ---- 白い家 ----
// 斜面の点：v に沿って、d だけ登った所。家は海を向く
const slopeAt = (v, d) => {
  const [x, z] = spot(rim(v) - d * Math.hypot(1, lean(v)), v);
  return [x, z, Math.PI / 4 + Math.atan(lean(v))];
};
const VILLAGE = [-3.3, 3.3];
function house({ v, d, w, deep, h, roof, seed }) {
  const [x, z, turn] = slopeAt(v, d);
  const r = rng(seed * 13 + 5);
  const y = land(x, z);
  const front = land(x + Math.sin(turn) * (deep / 2 + 0.12), z + Math.cos(turn) * (deep / 2 + 0.12));
  const foot = Math.min(y, front) - (d < 1 ? 0.42 : 0.12);
  const base = Math.max(y - 0.04, front + 0.02);
  const g = place(group(), x, 0, z, turn);
  g.add(box(w, base + h - foot, deep, white, 0, foot, 0));
  // 手前のテラスと低い塀
  const t = 0.17;
  g.add(box(w * 1.04, base - foot, t, white, 0, foot, deep / 2 + t / 2 - 0.01), box(w * 1.0, 0.012, t - 0.03, floorTone(), 0, base, deep / 2 + t / 2 - 0.015), box(w * 1.04, 0.06, 0.018, white, 0, base, deep / 2 + t - 0.02));
  const list = [];
  const n = w > 0.42 ? 3 : 2;
  const at = Math.floor(r() * n);
  for (let i = 0; i < n; i++) {
    const px = ((i + 0.5) / n - 0.5) * w * 0.86;
    if (i === at) g.add(box(0.07, 0.15, 0.014, door(), px, base + 0.012, deep / 2 + 0.002));
    else list.push([px, base + 0.09, deep / 2 + 0.002, 0, 0.055, 0.075]);
  }
  for (const s of [-1, 1]) if (r() < 0.6) list.push([s * (w / 2 + 0.002), base + 0.09, (r() - 0.5) * deep * 0.4, (s * Math.PI) / 2, 0.05, 0.07]);
  const top = base + h;
  if (roof === 'vault') {
    // かまぼこ形の屋根
    const vault = new THREE.CylinderGeometry(w / 2, w / 2, deep, 22, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.62, 1);
    g.add(mesh(vault, white, 0, top - 0.004, 0));
    list.push([0, top + w * 0.08, deep / 2 + 0.002, 0, 0.055, 0.06]);
  } else {
    // 平らな屋根のふち
    for (const s of [-1, 1]) g.add(box(0.022, 0.035, deep, white, s * (w / 2 - 0.011), top, 0), box(w - 0.044, 0.035, 0.022, white, 0, top, s * (deep / 2 - 0.011)));
    g.add(box(w - 0.044, 0.008, deep - 0.044, floorTone(), 0, top, 0));
    if (r() < 0.45) g.add(box(0.05, 0.09, 0.05, white, (r() - 0.5) * w * 0.6, top, -deep * 0.25), box(0.065, 0.014, 0.065, white, 0, top + 0.09, -deep * 0.25));
  }
  g.add(windows(list, { pane, frame: door(), deep: 0.012 }));
  return g;
}
const CHURCHES = [[-1.35, 1.5, 0.3], [0.15, 1.05, 0.23], [1.75, 1.75, 0.27]];
const MILLS = [[-3.0, 2.3], [2.85, 2.35]];
const PLOTS = [];
{
  const r = rng(143);
  [0.88, 1.17, 1.47, 1.77, 2.09].forEach((d, row) => {
    let v = VILLAGE[0] + r() * 0.3 + (row === 0 ? 0.5 : 0);
    while (v < VILLAGE[1]) {
      const w = 0.32 + r() * 0.2;
      const span = w / Math.hypot(1, lean(v));
      const free = CHURCHES.every(([a, b, s]) => Math.abs(v + span / 2 - a) > s + 0.3 || Math.abs(d - b) > 0.42) && (d < 1.9 || MILLS.every(([a]) => Math.abs(v - a) > 0.45));
      if (free && r() < 0.9) PLOTS.push({ v: v + span / 2, d: d + (r() - 0.5) * 0.05, w, deep: 0.26 + r() * 0.06, h: 0.2 + r() * 0.1, roof: r() < 0.36 ? 'vault' : 'flat', seed: PLOTS.length + 1, row });
      v += span + 0.03 + r() * 0.07;
    }
  });
}
const homes = (rows) => pack(group(0, 0, 0, ...PLOTS.filter((p) => rows.includes(p.row)).map(house)));

// 青いドームの教会
function church([v, d, r], k) {
  const [x, z, turn] = slopeAt(v, d);
  const y = land(x, z) + 0.05;
  const g = place(group(), x, 0, z, turn);
  const w = r * 2.1;
  g.add(box(w, 0.42 + y, w * 0.95, white, 0, 0, 0), box(w + 0.03, 0.022, w * 0.95 + 0.03, white, 0, y + 0.4, 0));
  g.add(place(prism(r * 0.93, r * 0.93, 0.16, 28, white), 0, y + 0.5, 0), mesh(new THREE.TorusGeometry(r * 0.94, 0.014, 8, 32).rotateX(Math.PI / 2), white, 0, y + 0.58, 0));
  g.add(mesh(new THREE.SphereGeometry(r * 0.92, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), blue(), 0, y + 0.58, 0));
  const ty = y + 0.58 + r * 0.92;
  g.add(place(prism(0.03, 0.035, 0.06, 10, white), 0, ty + 0.02, 0), box(0.012, 0.13, 0.012, white, 0, ty + 0.04, 0), box(0.07, 0.012, 0.012, white, 0, ty + 0.115, 0));
  const ringed = Array.from({ length: 8 }, (_, i) => [Math.sin((i / 8) * Math.PI * 2) * r * 0.935, y + 0.455, Math.cos((i / 8) * Math.PI * 2) * r * 0.935, (i / 8) * Math.PI * 2, 0.045, 0.09]);
  g.add(windows([...ringed, [-w * 0.3, y + 0.14, w * 0.475, 0, 0.06, 0.12], [w * 0.3, y + 0.14, w * 0.475, 0, 0.06, 0.12]], { pane, frame: door(), deep: 0.012 }), box(0.1, 0.2, 0.014, door(), 0, y, w * 0.476));
  // 鐘をつるす壁
  const s = k % 2 ? 1 : -1;
  const bell = group(s * (w / 2 + 0.13), y - 0.1, w * 0.3);
  bell.add(box(0.25, 0.42, 0.075, white));
  const shape = new THREE.Shape([[-0.13, 0], [0.13, 0], [0.13, 0.2], [0.075, 0.2], [0.065, 0.36], [0, 0.42], [-0.065, 0.36], [-0.075, 0.2], [-0.13, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (const [hx, hy] of [[-0.065, 0.05], [0.065, 0.05], [0, 0.21]]) shape.holes.push(new THREE.Shape(Array.from({ length: 12 }, (_, i) => new THREE.Vector2(hx + Math.cos((-i / 12) * Math.PI * 2) * 0.034, hy + 0.045 + Math.sin((-i / 12) * Math.PI * 2) * 0.048))));
  bell.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }), white, 0, 0.42, -0.03));
  for (const [hx, hy] of [[-0.065, 0.05], [0.065, 0.05], [0, 0.21]]) bell.add(mesh(new THREE.ConeGeometry(0.02, 0.035, 10), mat('#b08a3e', { metalness: 0.6, roughness: 0.4 }), hx, 0.42 + hy + 0.05, 0));
  bell.add(box(0.012, 0.09, 0.012, white, 0, 0.84, 0), box(0.05, 0.012, 0.012, white, 0, 0.89, 0));
  g.add(bell);
  return g;
}
const churches = (list) => pack(group(0, 0, 0, ...list.map((k) => church(CHURCHES[k], k))));

// 風車：白い塔と、三角の帆を張った羽根
function mill([v, d]) {
  const [x, z, turn] = slopeAt(v, d);
  const y = land(x, z) - 0.05;
  const g = place(group(), x, y, z, turn);
  g.add(lathe([[0.24, 0], [0.215, 0.35], [0.2, 0.6], [0.215, 0.61], [0.215, 0.635], [0.19, 0.64]], white, 28), place(cone(0.25, 0.26, mat('#8b7350', { surface: 'thatch' }), 0, 24), 0, 0.76, 0), box(0.1, 0.2, 0.02, door(), 0, 0, 0.225), windows([[-0.07, 0.4, 0.2, -0.3, 0.05, 0.07]], { pane, frame: door() }));
  const blades = group(0, 0.6, 0.3);
  const rods = [];
  const cloth = [];
  const L = 0.4;
  const B = 10;
  for (let i = 0; i < B; i++) {
    const a = (i / B) * Math.PI * 2;
    const b = a + 0.34;
    rods.push([[0, 0, 0], [Math.cos(a) * L, Math.sin(a) * L, 0], 0.007], [[Math.cos(a) * L, Math.sin(a) * L, 0], [Math.cos(a + (Math.PI * 2) / B) * L, Math.sin(a + (Math.PI * 2) / B) * L, 0], 0.003]);
    if (i % 2 === 0) cloth.push(Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.004, Math.cos(a) * L * 0.96, Math.sin(a) * L * 0.96, 0.004, Math.cos(b) * L * 0.72, Math.sin(b) * L * 0.72, 0.035);
  }
  rods.push([[0, 0, -0.16], [0, 0, 0.1], 0.013]);
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cloth), 3));
  sail.computeVertexNormals();
  blades.add(lattice3(rods, mat('#7a5c3e', { surface: 'wood' })), mesh(sail, mat('#f3ecdc', { side: THREE.DoubleSide })));
  g.add(blades);
  g.userData.blades = blades;
  return g;
}

// ---- 船着き場と石段 ----
const QUAY = [-0.95, 1.3];
const quayAt = (v, d) => slopeAt(v, d);
function port() {
  const g = group();
  const stone = mat('#b7a88c', { surface: 'stone' });
  const line = Array.from({ length: 9 }, (_, i) => quayAt(QUAY[0] + ((QUAY[1] - QUAY[0]) * i) / 8, 0.12).slice(0, 2));
  g.add(ribbon(line, 0.44, stone, () => 0.3, { steps: 40, thick: 0.3 }));
  // 桟橋
  const [px, pz, turn] = quayAt(0.25, -0.35);
  g.add(place(box(0.2, 0.28, 0.75, stone), px, 0, pz, turn));
  const tones = ['#e9b98a', '#f1ead8', '#d98a6a', '#f0d9a0', '#e8e2d2'];
  [-0.8, -0.45, -0.1, 0.62, 0.98].forEach((v, i) => {
    const [x, z, t] = quayAt(v, 0.32);
    const b = place(group(), x, 0.28, z, t);
    b.add(box(0.27, 0.27, 0.2, mat(tones[i], { surface: 'plain' })), box(0.29, 0.015, 0.22, mat('#f1ead8'), 0, 0.27, 0), windows([[-0.07, 0.15, 0.102, 0, 0.045, 0.065], [0.07, 0.15, 0.102, 0, 0.045, 0.065]], { pane, frame: door() }), box(0.06, 0.12, 0.012, door(), 0, 0, 0.102));
    g.add(b);
  });
  for (const v of [-0.62, 0.8]) {
    const [x, z] = quayAt(v, 0.08);
    g.add(place(cone(0.1, 0.05, mat('#f1ead8'), 0, 10), x, 0.5, z), mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 5), mat('#7a5c3e'), x, 0.4, z));
  }
  return pack(g);
}
// つづら折りの石段
const STEPS = [[0.42, 0.36], [-0.35, 0.5], [0.5, 0.64], [-0.5, 0.8], [0.62, 0.96], [0.68, 1.28], [0.58, 1.6], [0.7, 1.92], [0.55, 2.3]];
const path = new THREE.CatmullRomCurve3(STEPS.map(([v, d]) => { const [x, z] = slopeAt(v, d); return new THREE.Vector3(x, 0, z); }), false, 'catmullrom', 0.35);
const pathY = (x, z) => Math.max(land(x, z), land(x + 0.06, z + 0.06) * 0.5 + land(x - 0.06, z - 0.06) * 0.5) + 0.035;
function stairs() {
  const g = group();
  const count = 170;
  const list = [];
  const walls = [];
  for (let i = 0; i < count; i++) {
    const [p, t] = [path.getPointAt(i / (count - 1)), path.getTangentAt(i / (count - 1))];
    const turn = Math.atan2(t.x, t.z);
    const y = pathY(p.x, p.z);
    list.push({ position: [p.x, y - 0.06, p.z], rotation: [0, turn, 0], scale: [0.15, 0.12, 0.052] });
    const out = [Math.cos(turn) * 0.085, -Math.sin(turn) * 0.085];
    const s = out[0] + out[1] > 0 ? 1 : -1;
    walls.push({ position: [p.x + out[0] * s, y - 0.04, p.z + out[1] * s], rotation: [0, turn, 0], scale: [0.022, 0.18, 0.054] });
  }
  g.add(instanced(unit, mat('#cfc3aa', { surface: 'stone' }), list), instanced(unit, white, walls));
  return g;
}
// 石段を登るロバ
function donkey() {
  const g = group();
  const ball = new THREE.SphereGeometry(1, 9, 7);
  const [fur, dark] = [mat('#83705c'), mat('#4b3f35')];
  g.add(instanced(ball, fur, [{ position: [0, 0.085, 0], scale: [0.026, 0.028, 0.055] }, { position: [0, 0.12, 0.055], rotation: [0.7, 0, 0], scale: [0.013, 0.032, 0.017] }, { position: [0, 0.14, 0.078], rotation: [0.5, 0, 0], scale: [0.013, 0.013, 0.026] }, { position: [0.011, 0.166, 0.062], scale: [0.005, 0.019, 0.006] }, { position: [-0.011, 0.166, 0.062], scale: [0.005, 0.019, 0.006] }]));
  g.add(instanced(unit, dark, [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ position: [a * 0.014, 0.035, b * 0.036], scale: [0.009, 0.07, 0.01] }))), box(0.062, 0.014, 0.05, mat('#b8402f'), 0, 0.107, -0.005));
  return g;
}

const POOLS = PLOTS.filter((p) => p.row > 0 && p.roof === 'flat' && p.w > 0.4).filter((_, i) => i % 3 === 0).slice(0, 7);
function terraces() {
  const g = group();
  for (const p of POOLS) {
    const [x, z, turn] = slopeAt(p.v, p.d);
    const y = Math.max(land(x, z) - 0.04, land(x + Math.sin(turn) * (p.deep / 2 + 0.12), z + Math.cos(turn) * (p.deep / 2 + 0.12)) + 0.02) + p.h;
    const s = place(group(), x, y, z, turn);
    s.add(box(p.w * 0.6, 0.02, p.deep * 0.5, pool, -p.w * 0.1, 0.008, 0.02), box(0.05, 0.022, 0.1, mat('#f4f1e8'), p.w * 0.32, 0.01, 0.02));
    g.add(s);
  }
  // 日よけの傘
  const r = rng(147);
  for (const p of PLOTS.filter((_, i) => i % 6 === 2)) {
    const [x, z, turn] = slopeAt(p.v, p.d);
    const front = land(x + Math.sin(turn) * (p.deep / 2 + 0.12), z + Math.cos(turn) * (p.deep / 2 + 0.12));
    const y = Math.max(land(x, z) - 0.04, front + 0.02);
    const [px, pz] = [x + Math.sin(turn) * (p.deep / 2 + 0.08) + Math.cos(turn) * p.w * 0.3, z + Math.cos(turn) * (p.deep / 2 + 0.08) - Math.sin(turn) * p.w * 0.3];
    g.add(place(cone(0.075, 0.035, mat(r() < 0.5 ? '#f7f3e6' : '#e9c46a'), 0, 8), px, y + 0.185, pz), mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 5), mat('#8a6a48'), px, y + 0.09, pz));
  }
  return pack(g);
}
function flowers() {
  const r = rng(149);
  const list = [];
  for (const p of PLOTS.filter((_, i) => i % 3 === 1)) {
    const [x, z, turn] = slopeAt(p.v, p.d);
    const y = Math.max(land(x, z) - 0.04, land(x + Math.sin(turn) * (p.deep / 2 + 0.12), z + Math.cos(turn) * (p.deep / 2 + 0.12)) + 0.02);
    const side = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [side * (p.w / 2 - 0.02 + r() * 0.03), p.deep / 2 + 0.02 - k * 0.03];
      list.push({ position: [x + Math.cos(turn) * a + Math.sin(turn) * b, y + 0.05 + k * 0.05, z - Math.sin(turn) * a + Math.cos(turn) * b], scale: 0.055 + r() * 0.025, rotation: [r() * 6, r() * 6, 0], color: ['#d6327e', '#e0559a', '#c22a6c'][k % 3] });
    }
  }
  return instanced(clumpGeometry('blossom', 40), leafMat('blossom'), list);
}

// 尾根の道と、裏の斜面のぶどう畑
const ridge = () => ribbon(Array.from({ length: 11 }, (_, i) => slopeAt(-3.6 + i * 0.72, 2.42).slice(0, 2)), 0.2, mat('#d5c8a8', { surface: 'stone' }), (x, z) => land(x, z) + 0.03, { steps: 80, thick: 0.12 });
const VINES = [[-2.6, 3.5, 0.95], [-0.3, 3.75, 1.0], [2.1, 3.55, 0.9]];
function vineyards() {
  const spots = [];
  for (const [v0, d0, half] of VINES) for (let i = -4; i <= 4; i++) for (let j = -7; j <= 7; j++) {
    const [x, z] = slopeAt(v0 + (j / 7) * half, d0 + i * 0.13);
    if (Math.hypot(x, z) < 5.4) spots.push({ position: [x, land(x, z) + 0.025, z], scale: [0.055, 0.05, 0.055], rotation: [0, i + j, 0], color: ['#5f7a34', '#6f8a3e', '#557030'][(i + j + 20) % 3] });
  }
  const g = group(0, 0, 0, instanced(clumpGeometry('tree', 26), leafMat('tree'), spots));
  // 石垣
  for (const [v0, d0, half] of VINES) for (const s of [-0.62, 0.62]) g.add(ribbon(Array.from({ length: 6 }, (_, i) => slopeAt(v0 + (i / 5 - 0.5) * 2.1 * half, d0 + s).slice(0, 2)), 0.05, mat('#8f7f68', { surface: 'rock' }), (x, z) => land(x, z) + 0.05, { steps: 20, thick: 0.12 }));
  return pack(g);
}
const FARMS = [[-1.45, 3.65], [0.95, 3.75], [-3.4, 3.2]];
function farms() {
  const g = group();
  FARMS.forEach(([v, d], i) => {
    const [x, z, turn] = slopeAt(v, d);
    const y = land(x, z);
    const b = place(group(), x, y, z, turn + Math.PI);
    b.add(box(0.36, 0.5, 0.28, white, 0, -0.26, 0), mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 0.6, 1), i ? white : blue(), 0, 0.236, 0), windows([[-0.1, 0.08, 0.142, 0, 0.05, 0.08], [0.1, 0.08, 0.142, 0, 0.05, 0.08]], { pane, frame: door() }), box(0.07, 0.14, 0.012, door(), 0, 0, 0.142));
    g.add(b);
  });
  return pack(g);
}
// 溶岩の島の岩と、小さな船着き場
function islet() {
  const r = rng(151);
  const rocks = Array.from({ length: 26 }, () => {
    const a = r() * Math.PI * 2;
    const d = ISLET.r * (0.35 + r() * 0.75);
    const [x, z] = [ISLET.x + Math.cos(a) * d, ISLET.z + Math.sin(a) * d];
    return { position: [x, Math.max(SEA - 0.02, land(x, z)), z], scale: 0.05 + r() * 0.09, rotation: [r() * 6, r() * 6, 0], color: ['#38332f', '#4a423c', '#5c4438'][Math.floor(r() * 3)] };
  });
  return group(0, 0, 0, instanced(rockGeometry(4, 2), rockMat(), rocks));
}
// 崖の下の岩
function shore() {
  const r = rng(153);
  const list = [];
  for (let i = 0; i < 80; i++) {
    const v = -4 + r() * 8;
    if (v > QUAY[0] - 0.15 && v < QUAY[1] + 0.15) continue;
    const [x, z] = slopeAt(v, (r() - 0.35) * 0.22);
    if (Math.hypot(x, z) < 5.4) list.push({ position: [x, SEA - 0.01 + r() * 0.04, z], scale: [0.06 + r() * 0.13, 0.05 + r() * 0.1, 0.06 + r() * 0.1], rotation: [r(), r() * 6, r()], color: ['#6d5a4c', '#8a6350', '#4d443e', '#a08c70'][Math.floor(r() * 4)] });
  }
  return instanced(rockGeometry(3, 3), rockMat(), list);
}
function ferry() {
  const g = group();
  g.add(hull(1.0, 0.27, 0.15, mat('#f4f3ee')), box(0.62, 0.075, 0.2, white, -0.04, 0.14, 0), box(0.5, 0.06, 0.17, white, -0.07, 0.215, 0), box(0.3, 0.05, 0.14, white, -0.02, 0.275, 0), box(0.09, 0.09, 0.07, mat('#2a66b0'), -0.16, 0.32, 0), box(0.62, 0.012, 0.202, mat('#2a66b0'), -0.04, 0.135, 0));
  g.add(windows([0.165, 0.235].flatMap((y, k) => [-1, 1].flatMap((s) => Array.from({ length: 9 - k * 2 }, (_, i) => [(i - (8 - k * 2) / 2) * 0.06 - 0.05, y, s * (k ? 0.086 : 0.101), s > 0 ? 0 : Math.PI, 0.035, 0.03]))), { pane, kind: 'square', deep: 0.006 }));
  return pack(g);
}

const LAMPS = [...Array.from({ length: 13 }, (_, i) => { const p = path.getPointAt((i + 0.5) / 13); return [p.x + 0.07, p.z + 0.07]; }), ...Array.from({ length: 12 }, (_, i) => slopeAt(-3.4 + i * 0.6, 2.3).slice(0, 2)), ...[-0.85, -0.3, 0.5, 1.15].map((v) => quayAt(v, 0.02).slice(0, 2))];
function lamps() {
  const at = LAMPS.map(([x, z]) => [x, Math.max(0.29, land(x, z)), z]);
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 6), mat('#3b3a38'), at.map(([x, y, z]) => ({ position: [x, y + 0.08, z] }))), instanced(new THREE.SphereGeometry(0.02, 10, 8), lamp, at.map(([x, y, z]) => ({ position: [x, y + 0.17, z] }))));
}

export default class Santorini extends StagedWorld {
  static staticParts = ['island', 'port', 'homesLow', 'homesMid', 'homesHigh', 'church', 'churches', 'ridge', 'terraces', 'farms'];
  constructor(scene) {
    const back = (x, z) => {
      const [, v] = axis(x, z);
      const d = inland(x, z);
      return d > 2.75 && !VINES.some(([v0, d0, half]) => Math.abs(v - v0) < half + 0.15 && Math.abs(d - d0) < 0.75) && !FARMS.some(([a, b]) => { const [fx, fz] = slopeAt(a, b); return Math.hypot(fx - x, fz - z) < 0.42; });
    };
    const olive = scatter(40, { seed: 145, radius: 5.4, size: [0.15, 0.23], y: (x, z) => land(x, z) - 0.02, ok: back });
    const tall = scatter(12, { seed: 146, radius: 5.2, size: [0.28, 0.42], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => back(x, z) && olive.every((p) => Math.hypot(p[0] - x, p[2] - z) > 0.3) });
    const crowd = Array.from({ length: 15 }, (_, i) => {
      const [x, z] = i < 8 ? slopeAt(-3.3 + i * 0.93, 2.42) : quayAt(-0.75 + (i - 8) * 0.3, 0.12);
      return [x, i < 8 ? land(x, z) + 0.03 : 0.3, z, ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2', '#7d4a7a', '#4f7a4a', '#d98a3a'][i % 7]];
    });
    super(scene, getWorld('santorini').stages, {
      island: islandBase({ seed: 141, top: SOIL[0], top2: SOIL[1], rock: '#7a6a5c' }),
      ground: group(0, 0, 0, ground(), cliffs()),
      sea: openWater(land, SEA, { seed: 141, deep: '#0f4f8c', shallow: '#4fb4c4', depth: 0.42 }),
      shore: shore(),
      grass: grass(roundOutline(141), { seed: 141, count: 1300, height: 0.07, colors: ['#a59a58', '#8c8b4c', '#b5a568', '#77803f'], heightAt: land, avoid: (x, z) => !back(x, z) }),
      port: port(),
      stairs: stairs(),
      homesLow: homes([0, 1]),
      vineyards: vineyards(),
      church: churches([1]),
      homesMid: homes([2]),
      islet: islet(),
      ridge: ridge(),
      homesHigh: homes([3, 4]),
      olives: group(0, 0, 0, trees(olive, { seed: 145, colors: ['#7f8c5a', '#8e9a68', '#6f7d4c'] }), cypresses(tall)),
      churches: churches([0, 2]),
      farms: farms(),
      mills: group(0, 0, 0, ...MILLS.map(mill)),
      boats: group(0, 0, 0, sailboat(0.95), sailboat(0.8, '#2a66b0'), sailboat(0.7, '#c8452e')),
      donkeys: group(0, 0, 0, donkey(), donkey(), donkey()),
      terraces: terraces(),
      flowers: flowers(),
      ferry: ferry(),
      people: people(crowd, { s: 0.8 }),
      lamps: lamps(),
      complete: group(0, 0, 0, birds(12, [0.8, 3.1, 0.8])),
    });
    this.parts.boats.children.forEach((b) => mergeStatic(b));
    this.parts.mills.children.forEach((m) => mergeStatic(m, [m.userData.blades]));
  }

  tick(minutes, time) {
    const night = ambience.night;
    const lit = night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffd48a', 1.4);
    light(pane, lit, '#ffa63e', 1.3);
    light(pool, lit, '#2f9fc0', 0.8);
    light(white, lit, '#cf8a42', 0.42);
    this.parts.mills.children.forEach((m, i) => { m.userData.blades.rotation.z = time * 0.55 + i; });
    this.parts.donkeys.children.forEach((d, i) => {
      const k = (time * 0.016 + i * 0.09) % 2;
      const [t, dir] = k < 1 ? [k, 1] : [2 - k, -1];
      const [p, q] = [path.getPointAt(t), path.getTangentAt(t).multiplyScalar(dir)];
      d.position.set(p.x, pathY(p.x, p.z) + Math.abs(Math.sin(time * 6 + i)) * 0.004, p.z);
      d.rotation.y = Math.atan2(q.x, q.z);
    });
    const { boats, ferry: ship, complete } = this.parts;
    boats.children.forEach((b, i) => {
      const a = time * (0.05 - i * 0.008) + i * 2.2 + 0.6;
      const [u, v] = [2.95 + i * 0.45 + Math.cos(a) * 0.35, Math.sin(a) + 1.15 + i * 0.65];
      const [x, z] = spot(u, v);
      b.position.set(x, SEA - 0.02 + Math.sin(time * 1.3 + i * 2) * 0.006, z);
      const [dx, dz] = spot(-Math.sin(a) * 0.35, Math.cos(a));
      b.rotation.y = Math.atan2(-dz, dx);
      b.rotation.x = Math.sin(time * 1.1 + i) * 0.04;
    });
    const [fx, fz] = spot(1.75, 0.75);
    ship.position.set(fx, SEA - 0.03 + Math.sin(time * 0.8) * 0.004, fz);
    ship.rotation.y = -Math.PI * 0.75 + 0.1;
    flock(complete.children[0], time);
  }
}
