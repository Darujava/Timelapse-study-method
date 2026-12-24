// パルテノン神殿：アクロポリスの丘と、ふもとの劇場、アテネの街
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, polygonOutline, roundOutline, smooth } from './nature.js';
import { box, cypresses, scatter, trees, v2 } from './monument-kit.js';
import { birds, crag, flock, people, place, terrain, unit } from './scenery-kit.js';
import { cottages, flutedGeometry, glow, lampposts, light, pack, raw, ribbon } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#9a8f58', '#77793f'];
const stone = () => mat('#cdb68c', { surface: 'stone' });
const pale = () => mat('#dcc9a2', { surface: 'stone' });
const rubble = () => mat('#b39a72', { surface: 'stone' });
const marble = glow('#e8d5ad', 0.75); // 夜に下から照らされる大理石
const lamp = glow('#e8dfc8', 0.6);
const pane = glow('#4a5055', 0.4);

// ---- 丘 ----
const HILL = [[-4.5, -1.2], [-4.35, 0.9], [-3.0, 1.75], [-0.6, 1.95], [2.2, 2.0], [3.7, 1.2], [3.95, -1.2], [2.8, -3.2], [0.2, -3.95], [-2.8, -3.35]];
const TOP = 1.3;
const rim = polygonOutline(HILL);
const inHill = (x, z) => {
  let inside = false;
  for (let i = 0, j = HILL.length - 1; i < HILL.length; j = i++) {
    const [[a, b], [c, d]] = [HILL[i], HILL[j]];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
};
const toRim = (x, z) => rim.reduce((d, [a, b]) => Math.min(d, Math.hypot(a - x, b - z)), 99) * (inHill(x, z) ? -1 : 1); // 丘の外が正
const land = (x, z) => 0.16 + Math.max(0, fbm3(x * 0.5, 7, z * 0.5, 3)) * 0.35 + smooth(1.1, 0.0, toRim(x, z)) * 0.3;
function ground() {
  const [a, b, dust] = [...SOIL, '#c2a675'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.85);
    c.lerp(dust, smooth(0.1, 0.35, fbm3(x * 0.9, 9, z * 0.9, 3)) * 0.7);
  }, { seed: 101, base: SOIL });
}
const hill = () => crag(HILL, TOP, { seed: 5, rough: 0.34, colors: ['#a8987c', '#c3b190', '#857860', '#b4a07c'] });

// 丘のふちを囲む城壁
function walls() {
  const g = group();
  const [blocks, caps] = [[], []];
  const n = rim.length;
  const [cx, cz] = [-0.2, -0.8];
  for (let i = 0; i < n; i++) {
    const [[ax, az], [bx, bz]] = [rim[i], rim[(i + 1) % n]].map(([x, z]) => [cx + (x - cx) * 0.985, cz + (z - cz) * 0.985]);
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    if (x < -3.9 && z > -0.55 && z < 1.05) continue; // 門の前はあける
    const h = 0.62 + noise3(i * 0.13, 1, 4) * 0.07;
    const r = [0, -Math.atan2(bz - az, bx - ax), 0];
    const w = Math.hypot(bx - ax, bz - az) * 1.15;
    blocks.push({ position: [x, TOP - 0.33 + h / 2, z], rotation: r, scale: [w, h, 0.13], color: i % 5 ? '#c0a87e' : '#ab946c' });
    caps.push({ position: [x, TOP - 0.33 + h, z], rotation: r, scale: [w, 0.03, 0.16] });
  }
  g.add(instanced(unit, mat('#fefefe', { surface: 'stone' }), blocks), instanced(unit, stone(), caps));
  return g;
}

// ---- パルテノン神殿 ----
const T = { x: 0.95, z: -0.55, w: 3.9, d: 1.95, y: TOP + 0.04 };
const COL = 0.95; // 柱の高さ
const FLOOR = 0.2;
const flute = flutedGeometry(16, 0.78);
const temple = (...parts) => group(T.x, T.y, T.z, ...parts);
function stylobate() {
  const g = temple();
  g.add(box(T.w + 0.5, 0.3, T.d + 0.5, rubble(), 0, -0.24, 0));
  for (let i = 0; i < 3; i++) g.add(box(T.w + 0.36 - i * 0.12, 0.068, T.d + 0.36 - i * 0.12, i === 1 ? stone() : pale(), 0, i * 0.066, 0));
  const joints = [];
  for (let i = -12; i <= 12; i++) joints.push({ position: [i * 0.16, FLOOR + 0.002, 0], scale: [0.006, 0.004, T.d + 0.1] });
  for (let i = -6; i <= 6; i++) joints.push({ position: [0, FLOOR + 0.002, i * 0.16], scale: [T.w + 0.1, 0.004, 0.006] });
  g.add(instanced(unit, mat('#a48e68'), joints));
  return g;
}
// 柱の位置：正面8本、側面17本。残っている高さ（1 で完全）
const SPOTS = [];
for (let i = 0; i < 17; i++) for (const s of [-1, 1]) {
  // 奥（北）のまんなかは、柱が低くくずれている
  const lost = s < 0 && i > 5 && i < 11 ? [0.55, 0.3, 0.72, 0.42, 0.6][i - 6] : 1;
  SPOTS.push([(i / 16 - 0.5) * (T.w - 0.16), s * (T.d / 2 - 0.08), lost, i < 9 ? 'west' : 'east']);
}
for (let i = 1; i < 7; i++) for (const s of [-1, 1]) SPOTS.push([s * (T.w / 2 - 0.08), (i / 7 - 0.5) * (T.d - 0.16), 1, s < 0 ? 'west' : 'east']);
for (let i = 1; i < 6; i++) for (const s of [-1, 1]) SPOTS.push([s * (T.w / 2 - 0.42), (i / 6 - 0.5) * (T.d - 0.5), s < 0 || i === 1 || i === 5 ? 1 : 0.5, s < 0 ? 'west' : 'east']);
function colonnade(side) {
  const list = SPOTS.filter((p) => p[3] === side);
  const shafts = list.map(([x, z, k]) => ({ position: [x, FLOOR, z], scale: [0.078, COL * 0.93 * k, 0.078] }));
  const whole = list.filter((p) => p[2] === 1);
  return temple(
    instanced(flute, marble, shafts),
    instanced(new THREE.CylinderGeometry(0.105, 0.064, 0.045, 18), marble, whole.map(([x, z]) => ({ position: [x, FLOOR + COL * 0.945, z] }))),
    instanced(unit, marble, whole.map(([x, z]) => ({ position: [x, FLOOR + COL * 0.98, z], scale: [0.205, 0.036, 0.205] }))),
  );
}
// 梁と小壁：柱の残る所だけにのる
function entablature() {
  const g = temple();
  const y = FLOOR + COL;
  const beams = [];
  const thin = [];
  const glyphs = [];
  const run = (x0, x1, z0, z1, upper = true) => {
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
    const size = (h, t, grow = 0) => (alongX ? [len + grow, h, t] : [t, h, len + grow]);
    beams.push({ position: [cx, y + 0.05, cz], scale: size(0.1, 0.17) });
    thin.push({ position: [cx, y + 0.109, cz], scale: size(0.02, 0.19) });
    if (!upper) return;
    beams.push({ position: [cx, y + 0.17, cz], scale: size(0.11, 0.16) });
    thin.push({ position: [cx, y + 0.236, cz], scale: size(0.035, 0.25, 0.04) });
    const n = Math.round(len / 0.12);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const u of [-0.018, 0, 0.018]) {
      const at = ((i + 0.5) / n - 0.5) * len + u;
      glyphs.push({ position: alongX ? [cx + at, y + 0.169, cz + s * 0.084] : [cx + s * 0.084, y + 0.169, cz + at], scale: alongX ? [0.011, 0.088, 0.016] : [0.016, 0.088, 0.011] });
    }
  };
  const [a, b] = [T.w / 2 - 0.08, T.d / 2 - 0.08];
  run(-a - 0.08, a + 0.08, b, b); // 南（手前）
  run(-a - 0.08, -0.62, -b, -b);
  run(0.75, a + 0.08, -b, -b);
  for (const s of [-1, 1]) run(s * a, s * a, -b + 0.085, b - 0.085);
  run(-T.w / 2 + 0.42, -T.w / 2 + 0.42, -0.6, 0.6, false);
  g.add(instanced(unit, marble, beams), instanced(unit, pale(), thin), instanced(unit, pale(), glyphs));
  return g;
}
// 三角の破風。まんなかがくずれて、両わきと彫像が残る
function pediments() {
  const g = temple();
  const y = FLOOR + COL + 0.254;
  const W = T.d + 0.08;
  const H = 0.4;
  for (const s of [-1, 1]) {
    const shape = s > 0
      ? [[-W / 2, 0], [W / 2, 0], [W * 0.24, H * 0.52], [W * 0.2, H * 0.38], [W * 0.1, H * 0.42], [0.02, H * 0.2], [-W * 0.1, H * 0.34], [-W * 0.19, H * 0.62]]
      : [[-W / 2, 0], [W / 2, 0], [W * 0.05, H * 0.9], [-0.04, H * 0.78], [-W * 0.14, H * 0.72]];
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(shape.map(([x, py]) => v2(x, py))), { depth: 0.1, bevelEnabled: false });
    geo.translate(0, 0, -0.05);
    g.add(place(mesh(geo, marble), s * (T.w / 2 - 0.09), y, 0, Math.PI / 2));
    // 斜めの縁石
    for (const q of [-1, 1]) {
      const part = s > 0 ? 0.46 : 0.82;
      const len = Math.hypot(W / 2, H) * part;
      const slope = Math.atan2(H, W / 2);
      const edge = box(0.2, 0.035, len, pale());
      edge.position.set(s * (T.w / 2 - 0.09), y + (Math.sin(slope) * len) / 2 + 0.012, q * (W / 2 - (Math.cos(slope) * len) / 2));
      edge.rotation.x = q * slope;
      g.add(edge);
    }
    // 残る彫像
    for (const u of [-0.62, -0.5, 0.52, 0.66]) {
      const body = mesh(new THREE.CapsuleGeometry(0.032, 0.1, 4, 8), pale(), s * (T.w / 2 + 0.0), y + 0.05, u);
      body.rotation.x = u > 0 ? 0.9 : -0.9;
      g.add(body, mesh(new THREE.SphereGeometry(0.026, 8, 6), pale(), s * (T.w / 2), y + 0.11, u - Math.sign(u) * 0.045));
    }
  }
  return g;
}
// 神殿の中の壁
function cella() {
  const g = temple();
  const r = rng(12);
  const blocks = [];
  const wall = (x0, z0, x1, z1, top) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.17);
    for (let j = 0; j < 9; j++) for (let i = 0; i < n; i++) {
      const t = (i + 0.5 + (j % 2) * 0.25) / n;
      if (t > 1 || (j + 1) / 9 > top(t) + (r() - 0.5) * 0.12) continue;
      blocks.push({ position: [x0 + (x1 - x0) * t, FLOOR + 0.05 + j * 0.1, z0 + (z1 - z0) * t], rotation: [0, -Math.atan2(z1 - z0, x1 - x0), 0], scale: [(len / n) * 0.985, 0.097, 0.085], color: ['#d6c196', '#e0cfa8', '#c9b286'][Math.floor(r() * 3)] });
    }
  };
  wall(-1.35, 0.56, 1.35, 0.56, (t) => 1.0 - Math.sin(t * Math.PI) * 0.62);
  wall(-1.35, -0.56, 1.35, -0.56, (t) => 0.75 - Math.sin(t * Math.PI) * 0.45);
  wall(-1.35, -0.56, -1.35, 0.56, (t) => (Math.abs(t - 0.5) < 0.17 ? 0 : 1.05));
  wall(0.72, -0.56, 0.72, 0.56, (t) => (Math.abs(t - 0.5) < 0.2 ? 0 : 0.35));
  g.add(instanced(unit, mat('#fefefe', { surface: 'stone' }), blocks));
  return g;
}

// ---- 前門（プロピュライア）とアテナ・ニケ神殿 ----
const slim = flutedGeometry(12, 0.84);
function columns(list, h, r) {
  return group(0, 0, 0, instanced(slim, pale(), list.map(([x, y, z, k = 1]) => ({ position: [x, y, z], scale: [r, h * k, r] }))), instanced(unit, pale(), list.filter((p) => (p[3] ?? 1) === 1).map(([x, y, z]) => ({ position: [x, y + h, z], scale: [r * 2.7, r * 0.7, r * 2.7] }))));
}
function propylaia() {
  const g = group(-3.35, TOP + 0.04, 0.2);
  g.add(box(1.25, 0.26, 1.75, rubble(), 0, -0.18, 0), box(1.15, 0.05, 1.6, stone(), 0, 0.08, 0));
  const y = 0.13;
  const h = 0.72;
  g.add(columns([-0.62, -0.38, -0.15, 0.15, 0.38, 0.62].flatMap((z) => [[-0.48, y, z], [0.46, y, z, Math.abs(z) > 0.3 ? 1 : 0.6]]), h, 0.052));
  g.add(box(0.13, 0.13, 1.45, stone(), -0.48, y + h + 0.018, 0), box(0.18, 0.03, 1.52, pale(), -0.48, y + h + 0.148, 0));
  for (const s of [-1, 1]) g.add(box(0.13, 0.12, 0.42, stone(), 0.46, y + h + 0.018, s * 0.52));
  // 5つの扉がある壁
  for (const [z, w] of [[-0.7, 0.12], [-0.42, 0.1], [-0.2, 0.1], [0.2, 0.1], [0.42, 0.1], [0.7, 0.12]]) g.add(box(0.08, 0.78, w, stone(), 0.05, y, z));
  g.add(box(0.1, 0.1, 1.5, stone(), 0.05, y + 0.77, 0));
  // 北の棟
  g.add(box(0.8, 0.7, 0.55, stone(), -0.35, -0.02, -1.15), box(0.88, 0.06, 0.63, pale(), -0.35, 0.68, -1.15));
  // 丘を登る石段
  for (let i = 0; i < 13; i++) g.add(box(0.15, 0.5, 1.15 + i * 0.03, i % 2 ? stone() : pale(), -0.73 - i * 0.095, -0.44 - i * 0.082, 0.05));
  // アテナ・ニケの小さな神殿
  const nike = group(0.1, 0.02, 1.02);
  nike.add(box(0.7, 0.3, 0.52, rubble(), 0, -0.2, 0), box(0.62, 0.05, 0.44, pale(), 0, 0.1, 0), box(0.3, 0.42, 0.3, stone(), 0, 0.15, 0));
  nike.add(columns([-0.16, -0.055, 0.055, 0.16].flatMap((z) => [[-0.26, 0.15, z], [0.26, 0.15, z]]), 0.4, 0.024), box(0.6, 0.09, 0.4, pale(), 0, 0.565, 0), box(0.65, 0.025, 0.45, stone(), 0, 0.655, 0));
  g.add(nike);
  return pack(g);
}

// ---- エレクテイオン：少女の像が屋根をささえる ----
function erechtheion() {
  const g = group(-1.6, TOP + 0.04, -2.1);
  g.add(box(1.75, 0.3, 1.0, rubble(), 0, -0.22, 0), box(1.62, 0.06, 0.9, pale(), 0, 0.08, 0));
  g.add(box(1.15, 0.72, 0.07, stone(), -0.1, 0.14, 0.32), box(1.15, 0.62, 0.07, stone(), -0.1, 0.14, -0.32), box(0.07, 0.74, 0.64, stone(), -0.66, 0.14, 0), box(1.3, 0.09, 0.09, pale(), -0.05, 0.86, 0.32), box(0.1, 0.09, 0.74, pale(), 0.7, 0.88, 0));
  g.add(columns([-0.32, -0.19, -0.065, 0.065, 0.19, 0.32].map((z) => [0.7, 0.14, z]), 0.72, 0.03));
  // 少女の像のテラス
  const porch = group(-0.36, 0.1, 0.62);
  porch.add(box(0.66, 0.24, 0.46, stone()), box(0.7, 0.03, 0.5, pale(), 0, 0.23, 0), box(0.7, 0.07, 0.5, pale(), 0, 0.665, 0), box(0.75, 0.03, 0.55, stone(), 0, 0.73, 0));
  const [robe, chest, head, crown] = [[], [], [], []];
  for (const [x, z] of [[-0.27, 0.18], [-0.09, 0.18], [0.09, 0.18], [0.27, 0.18], [-0.27, -0.02], [0.27, -0.02]]) {
    robe.push({ position: [x, 0.265, z], scale: [0.04, 0.22, 0.036] });
    chest.push({ position: [x, 0.51, z], scale: [0.038, 0.06, 0.03] });
    head.push({ position: [x, 0.59, z], scale: [0.024, 0.03, 0.026] });
    crown.push({ position: [x, 0.64, z], scale: [0.075, 0.045, 0.07] });
  }
  porch.add(instanced(slim, marble, robe), instanced(new THREE.SphereGeometry(1, 10, 8), marble, [...chest, ...head]), instanced(unit, pale(), crown));
  g.add(porch);
  return pack(g);
}
// アテナのオリーブの木と、散らばる石材
function relics() {
  const r = rng(77);
  const drums = [];
  const blocks = [];
  for (let i = 0; i < 130 && blocks.length + drums.length < 62; i++) {
    const [x, z] = [-3 + r() * 6.6, -3.4 + r() * 5.1];
    if (toRim(x, z) > -0.35 || (Math.abs(x - T.x) < T.w / 2 + 0.35 && Math.abs(z - T.z) < T.d / 2 + 0.35) || (Math.abs(x + 1.6) < 1.05 && z < -1.05 && z > -2.8) || (x < -2.4 && z > -1.3)) continue;
    if (i % 3 === 0) drums.push({ position: [x, TOP + 0.06, z], rotation: [r() < 0.5 ? Math.PI / 2 : 0, 0, r() * 3], scale: [0.075, 0.1, 0.075] });
    else blocks.push({ position: [x, TOP + 0.05, z], rotation: [r() * 0.2, r() * 6, r() * 0.2], scale: [0.08 + r() * 0.12, 0.07, 0.07 + r() * 0.05] });
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(1, 1, 1, 16), pale(), drums), instanced(unit, stone(), blocks), trees([[-2.65, TOP, -1.75, 0.3]], { seed: 2, colors: ['#8a9868', '#7a8a5a'] }));
}

// ---- ふもとの劇場 ----
// 半円のすり鉢の客席（+z へ開く）
function seats(x, z, r0, r1, rows, rise, turn = 0) {
  const g = place(group(), x, 0.2, z, turn);
  const pos = [];
  const N = 44;
  const at = (i, j, up) => {
    const a = Math.PI + (i / N) * Math.PI;
    const r = r0 + ((r1 - r0) * j) / rows;
    return [Math.cos(a) * r, 0.03 + up * rise, Math.sin(a) * r];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [at(i, j, j), at(i + 1, j, j), at(i + 1, j, j + 1), at(i, j, j + 1)];
    const [e, f] = [at(i + 1, j + 1, j + 1), at(i, j + 1, j + 1)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...d, ...c, ...e, ...d, ...e, ...f);
  }
  // 外側と端の壁
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i, rows, rows), at(i + 1, rows, rows)];
    pos.push(...a, ...b, b[0], -0.15, b[2], ...a, b[0], -0.15, b[2], a[0], -0.15, a[2]);
  }
  for (let j = 0; j < rows; j++) for (const i of [0, N]) {
    const [a, b] = [at(i, j, j + 1), at(i, j + 1, j + 1)];
    const quad = [[a[0], -0.15, 0], a, b, [b[0], -0.15, 0]];
    const order = i ? [0, 1, 2, 0, 2, 3] : [0, 1, 2, 0, 2, 3];
    pos.push(...order.flatMap((k) => quad[k]));
  }
  g.add(raw(pos, mat('#d6c6a4', { surface: 'stone', side: THREE.DoubleSide })), mesh(new THREE.CylinderGeometry(r0, r0, 0.03, 40), mat('#e2d6ba'), 0, 0.03, 0));
  // 客席を分ける階段
  for (let k = 1; k < 6; k++) for (let j = 0; j < rows; j++) {
    const a = Math.PI + (k / 6) * Math.PI;
    const r = r0 + ((r1 - r0) * (j + 0.35)) / rows;
    g.add(place(box((r1 - r0) / rows, rise * 0.55, 0.05, rubble()), Math.cos(a) * r, 0.03 + j * rise, Math.sin(a) * r, -a));
  }
  return g;
}
function odeon() {
  const g = seats(-1.75, 3.55, 0.36, 1.12, 11, 0.062, 0.1);
  // アーチの窓が並ぶ、背の高い舞台の壁
  const [w, h] = [2.35, 0.95];
  const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.72], [w * 0.36, h], [w * 0.16, h * 0.86], [-w * 0.1, h * 0.98], [-w * 0.3, h * 0.8], [-w / 2, h * 0.9]].map(([x, y]) => v2(x, y)));
  const hole = (x, y, a, b) => shape.holes.push(new THREE.Shape([v2(x - a / 2, y), v2(x - a / 2, y + b - a / 2), ...Array.from({ length: 7 }, (_, i) => v2(x - (a / 2) * Math.cos(((i + 1) / 8) * Math.PI), y + b - a / 2 + (a / 2) * Math.sin(((i + 1) / 8) * Math.PI))), v2(x + a / 2, y + b - a / 2), v2(x + a / 2, y)]));
  for (let i = -4; i <= 4; i++) {
    hole(i * 0.245, 0.02, i % 2 ? 0.11 : 0.15, i % 2 ? 0.24 : 0.32);
    hole(i * 0.245, 0.43, 0.13, 0.25);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.13, bevelEnabled: false });
  g.add(mesh(geo, mat('#bf9f70', { surface: 'stone' }), 0, 0, 0.42), box(1.5, 0.08, 0.3, pale(), 0, 0, 0.2), box(w, 0.03, 0.17, stone(), 0, 0.385, 0.4));
  return g;
}
const dionysus = () => seats(1.85, 3.5, 0.32, 0.98, 9, 0.058, -0.18);

// ---- 街とオリーブ ----
const HOUSES = [[4.25, 2.05, 0.6, 0.46, 0.42, 0.5], [3.55, 2.85, 0.55, 0.44, 0.46, 0.2], [4.25, 2.95, 0.5, 0.42, 0.38, 0.9], [3.1, 3.75, 0.56, 0.44, 0.42, -0.2], [3.75, 3.65, 0.46, 0.42, 0.36, 0.4], [4.85, 1.15, 0.5, 0.42, 0.4, 1.2], [4.95, 2.1, 0.44, 0.4, 0.34, 0.8], [2.9, 4.45, 0.46, 0.4, 0.34, 0.1], [4.9, 0.25, 0.46, 0.42, 0.38, 1.5]];
const plaka = () => cottages(HOUSES.map(([x, z, w, d, h, turn], i) => [x, z, w, d, h, turn, ['#efe7d8', '#e8cfa6', '#f0d9b8', '#e9e2d6', '#e3b98e'][i % 5], ['#b5603c', '#a8573a'][i % 2], land(x, z) - 0.03]), { pane, trim: '#6f93a0', pitch: 0.42, chimney: false });

export default class Parthenon extends StagedWorld {
  static staticParts = ['island', 'walls', 'stylobate', 'west', 'east', 'cella', 'entablature', 'pediments', 'propylaia', 'erechtheion', 'odeon', 'dionysus', 'plaka'];
  constructor(scene) {
    const path = [[-5.0, 0.9], [-4.6, 2.2], [-3.4, 3.1], [-2.9, 4.6]];
    const way = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(30);
    const free = (x, z, gap = 0) => toRim(x, z) > 0.28 + gap && Math.hypot(x + 1.75, z - 3.45) > 1.35 + gap && Math.hypot(x - 1.85, z - 3.4) > 1.1 + gap && !HOUSES.some(([a, b]) => Math.hypot(a - x, b - z) < 0.42 + gap) && way.every((p) => Math.hypot(p.x - x, p.z - z) > 0.2 + gap) && !(x < -4.1 && Math.abs(z - 0.25) < 0.8);
    const top = (x, z) => [x, TOP - 0.02, z];
    super(scene, getWorld('parthenon').stages, {
      island: islandBase({ seed: 101, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#a29478' }),
      ground: ground(),
      hill: hill(),
      scrub: group(0, 0, 0, grass(roundOutline(101), { seed: 101, count: 1700, height: 0.08, heightAt: land, colors: ['#a39a58', '#8f8c4a', '#b3a564', '#7c8242'], avoid: (x, z) => !free(x, z) }), ribbon(path, 0.3, mat('#cdb48a', { surface: 'sand' }), (x, z) => land(x, z) + 0.03)),
      stylobate: stylobate(),
      olives: trees(scatter(46, { seed: 102, radius: 5.5, size: [0.2, 0.32], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => free(x, z, 0.12) }), { seed: 103, colors: ['#8a9868', '#76865a', '#99a578', '#6f7f50'] }),
      walls: walls(),
      west: colonnade('west'),
      dionysus: dionysus(),
      east: colonnade('east'),
      cella: cella(),
      plaka: plaka(),
      propylaia: propylaia(),
      entablature: entablature(),
      odeon: odeon(),
      erechtheion: erechtheion(),
      cypresses: cypresses(scatter(20, { seed: 105, radius: 5.4, size: [0.4, 0.58], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => free(x, z, 0.14) })),
      relics: relics(),
      pediments: pediments(),
      visitors: group(0, 0, 0, people([...[[-2.1, 0.4], [-1.8, 0.6], [-1.5, 0.35], [-0.6, 1.25], [0.6, 1.15], [1.9, 1.2], [3.3, 0.2], [3.35, -0.1], [-2.3, -0.7]].map(([x, z]) => top(x, z)), [-1.8, 0.27, 3.75], [1.9, 0.27, 3.6], [3.75, 0.25, 2.35]].map(([x, y, z], i) => [x, y + 0.05, z, ['#c8452e', '#3f6f9a', '#e0b04a', '#e8e2d2', '#7d4a7a', '#4f7a4a'][i % 6]]), { s: 0.85 }), flag()),
      lamps: lampposts([[-4.45, 2.0], [-3.65, 2.75], [-3.0, 3.75], [3.0, 3.1], [4.55, 2.5], [3.75, 3.25]].map(([x, z]) => [x, land(x, z), z, 0.32]), lamp),
      complete: group(0, 0, 0, birds(9, [0.6, 3.9, -0.4]), flowers(free)),
    });
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    light(pane, lit);
    light(marble, night, '#e8963c', 0.5);
    this.parts.visitors.children[1].children[1].rotation.y = -0.4 + Math.sin(time * 1.8) * 0.18;
    flock(this.parts.complete.children[0], time);
  }
}

// 丘の東の端の旗
function flag() {
  const cloth = group(0, 0.92, 0);
  for (let i = 0; i < 9; i++) cloth.add(box(0.4, 0.029, 0.008, mat(i % 2 ? '#f4f1ea' : '#2a5fa8'), 0.21, -i * 0.029, 0));
  cloth.add(box(0.145, 0.145, 0.014, mat('#2a5fa8'), 0.083, -0.116, 0), box(0.145, 0.029, 0.02, mat('#f4f1ea'), 0.083, -0.058, 0), box(0.029, 0.145, 0.022, mat('#f4f1ea'), 0.083, -0.116, 0));
  return group(3.35, TOP, -1.55, mesh(new THREE.CylinderGeometry(0.01, 0.014, 1.0, 8), mat('#e8e4d8'), 0, 0.5, 0), cloth);
}
function flowers(free) {
  const list = scatter(90, { seed: 107, radius: 5.5, size: [0.05, 0.08], y: (x, z) => land(x, z) + 0.05, ok: (x, z) => free(x, z, -0.1) });
  return instanced(clumpGeometry('blossom', 30), leafMat('blossom'), list.map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, 0], color: ['#d8432e', '#f0c84e', '#e8d8f0', '#c96a9a'][i % 4] })));
}
