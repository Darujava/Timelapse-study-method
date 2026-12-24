// アンコール・ワット：環濠と回廊に囲まれた、5つの塔の石造寺院（正面は +z）
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { grass, roundOutline } from './nature.js';
import { box, scatter, sugarPalms, trees, water } from './monument-kit.js';
import { getWorld } from './worlds.js';

const stone = () => mat('#95846a', { surface: 'stone' });
const pale = () => mat('#b09d7e', { surface: 'stone' });
const dark = () => mat('#736450', { surface: 'stone' });
const lamp = new THREE.MeshStandardMaterial({ color: '#2f2a24', roughness: 1 }); // 入口や窓の奥
const Z = -1.35; // 本殿のまんなか
const unit = new THREE.BoxGeometry(1, 1, 1);

const place = (part, x, y, z, turn = 0) => {
  part.position.set(x, y, z);
  part.rotation.y = turn;
  return part;
};

// 四角の輪（堀・基壇・回廊）
const frame = (w, d, thick, h, material, y = 0) => group(0, y, 0, box(w, h, thick, material, 0, 0, (d - thick) / 2), box(w, h, thick, material, 0, 0, -(d - thick) / 2), box(thick, h, d - thick * 2, material, (w - thick) / 2, 0, 0), box(thick, h, d - thick * 2, material, -(w - thick) / 2, 0, 0));

// 段々に積んだ基壇：下と上に張り出しのある石積み
function platform(w, d, h, steps = 4) {
  const g = group();
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const out = 0.16 * (1 - t) + (i % 2 ? 0 : 0.05);
    g.add(box(w + out * 2, h / steps + 0.002, d + out * 2, i % 2 ? dark() : stone(), 0, h * t, 0));
  }
  g.add(box(w + 0.09, 0.035, d + 0.09, pale(), 0, h - 0.03, 0));
  return g;
}

// 急な石段（+z を向く）
function stairs(w, h, run) {
  const g = group();
  const n = Math.max(4, Math.round(h / 0.055));
  for (let i = 0; i < n; i++) g.add(box(w, h * (1 - i / n), run / n + 0.005, i % 2 ? stone() : pale(), 0, 0, (i + 0.5) * (run / n)));
  for (const s of [-1, 1]) g.add(box(0.07, h * 0.75, run * 0.62, stone(), s * (w / 2 + 0.035), 0, run * 0.31), box(0.09, h * 0.4, run * 0.95, stone(), s * (w / 2 + 0.035), 0, run * 0.48));
  return g;
}

// 蓮のつぼみの形の塔：段を重ね、角ごとに小さな飾りを立てる
function lotusTower(r, h) {
  const g = group();
  const TIERS = 9;
  const slabs = [];
  const buds = [];
  const lintels = [];
  const profile = (t) => (0.99 + 0.16 * Math.sin(t * Math.PI * 0.75)) * (1 - t ** 2.3) + 0.09;
  for (let i = 0; i < TIERS; i++) {
    const t = i / TIERS;
    const y = h * (1 - (1 - t) ** 1.12);
    const next = h * (1 - (1 - (i + 1) / TIERS) ** 1.12);
    const s = r * profile(t);
    const tall = next - y;
    // 四角を3つ重ねて、角がひだになった形にする
    for (const [a, b] of [[1, 0.62], [0.62, 1], [0.84, 0.84]]) {
      slabs.push({ position: [0, y + tall / 2, 0], scale: [s * 2 * a, tall + 0.004, s * 2 * b] });
      slabs.push({ position: [0, y + tall * 0.12, 0], scale: [s * 2 * a + 0.05, tall * 0.22, s * 2 * b + 0.05] });
    }
    const n = i < 6 ? 16 : 8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const c = Math.cos(a);
      const q = Math.sin(a);
      const e = s / Math.max(Math.abs(c), Math.abs(q), (Math.abs(c) + Math.abs(q)) / 1.62);
      buds.push({ position: [c * e, y + tall * 0.55, q * e], rotation: [0, -a, 0], scale: [r * 0.1, tall * 0.95, r * 0.13] });
    }
    for (let k = 0; k < 4 && i < 6; k++) {
      const a = (k * Math.PI) / 2;
      lintels.push({ position: [Math.sin(a) * (s + 0.01), y + tall * 0.55, Math.cos(a) * (s + 0.01)], rotation: [0, a, 0], scale: [s * 0.5, tall * 0.9, 0.05] });
    }
  }
  g.add(instanced(unit, stone(), slabs), instanced(new THREE.ConeGeometry(1, 1, 5), pale(), buds), instanced(unit, dark(), lintels));
  // 頂の蓮
  for (const [y, s] of [[0, 0.2], [0.05, 0.15], [0.09, 0.1]]) g.add(mesh(new THREE.CylinderGeometry(r * s, r * s * 1.4, h * 0.045, 12), pale(), 0, h * (0.99 + y), 0));
  g.add(mesh(new THREE.ConeGeometry(r * 0.09, h * 0.1, 8), pale(), 0, h * 1.14, 0));
  return g;
}

// 三角の破風のある入口（+z を向く）
function porch(w, h, depth) {
  const g = group();
  for (const [k, s] of [[0, 1], [1, 0.76]]) {
    const z = k * depth * 0.5;
    g.add(box(w * s, h * 0.62 * s, depth * 0.62, stone(), 0, 0, z));
    const flame = new THREE.Shape([[-0.6, 0], [0.6, 0], [0.62, 0.12], [0.42, 0.3], [0.3, 0.52], [0.12, 0.7], [0, 0.92], [-0.12, 0.7], [-0.3, 0.52], [-0.42, 0.3], [-0.62, 0.12]].map(([x, y]) => new THREE.Vector2(x * w * s, y * h * 0.52 * s)));
    g.add(mesh(new THREE.ExtrudeGeometry(flame, { depth: depth * 0.6, bevelEnabled: false }), k ? pale() : dark(), 0, h * 0.62 * s, z - depth * 0.3));
    for (const x of [-0.4, 0.4]) g.add(box(0.05, h * 0.6 * s, 0.05, pale(), x * w * s, 0, z + depth * 0.33));
  }
  g.add(box(w * 0.32, h * 0.38, 0.02, lamp, 0, 0, depth * 0.815));
  return g;
}

// 回廊：柱の並ぶ外側、丸い石の屋根、角の塔
function gallery(w, d, h, { towers = 0, porchW = 0.5 } = {}) {
  const g = group();
  const T = 0.34;
  g.add(frame(w - 0.2, d - 0.2, T - 0.14, h * 0.66, dark()), frame(w, d, T, 0.05, pale()), frame(w, d, T, 0.05, pale(), h * 0.6));
  const pillars = [];
  const ribs = [];
  const windows = [];
  for (const [len, off, turn] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]]) {
    const n = Math.round(len / 0.15);
    const spin = (x, z) => [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)];
    for (let i = 0; i <= n; i++) {
      const [x, z] = spin(-len / 2 + (i / n) * len, off - 0.03);
      pillars.push({ position: [x, h * 0.32, z], scale: [0.045, h * 0.6, 0.045] });
      if (i < n && i % 2) {
        const [wx, wz] = spin(-len / 2 + ((i + 0.5) / n) * len, off - 0.095);
        windows.push({ position: [wx, h * 0.33, wz], rotation: [0, turn, 0], scale: [0.09, h * 0.34, 0.02] });
      }
    }
    // かまぼこ形の屋根と、棟の飾り
    const roof = new THREE.CylinderGeometry(T * 0.56, T * 0.56, len, 14, 1, false, 0, Math.PI);
    roof.rotateZ(Math.PI / 2);
    const [rx, rz] = spin(0, off - T / 2);
    const m = mesh(roof, stone(), rx, h * 0.64, rz);
    m.rotation.y = turn;
    g.add(m);
    for (let i = 0; i <= len / 0.11; i++) {
      const [x, z] = spin(-len / 2 + i * 0.11, off - T / 2);
      ribs.push({ position: [x, h * 0.64 + T * 0.6, z], scale: [0.035, 0.08, 0.035] });
    }
    if (porchW) g.add(place(porch(porchW, h * 1.5, 0.3), ...(([x, z]) => [x, 0, z])(spin(0, off - 0.04)), turn));
  }
  g.add(instanced(unit, pale(), pillars), instanced(new THREE.ConeGeometry(1, 1, 5), pale(), ribs), instanced(unit, lamp, windows));
  if (towers) for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(place(box(T * 1.35, h * 0.95, T * 1.35, stone()), x * (w / 2 - T / 2), h * 0.47, z * (d / 2 - T / 2)), place(lotusTower(T * 0.66, towers), x * (w / 2 - T / 2), h * 0.93, z * (d / 2 - T / 2)));
  return g;
}

const OUT = { w: 6.3, d: 4.7, y: 0.36 };
const MID = { w: 4.0, d: 3.1, y: 0.82 };
const TOP = { w: 2.2, d: 2.2, y: 1.7 };
const lift = (y, ...parts) => group(0, y, Z, ...parts);

function moat() {
  const g = group(0, 0, Z + 0.25);
  g.add(place(frame(9.0, 7.0, 0.72, 0.03, water('#4b6b62')), 0, 0.08, 0), frame(9.16, 7.16, 0.09, 0.1, pale(), 0.05), frame(7.56, 5.56, 0.09, 0.1, pale(), 0.05));
  return g;
}

// 蓮の葉と花
function lotus() {
  const r = rng(31);
  const pads = [];
  const flowers = [];
  for (let i = 0; i < 150; i++) {
    const x = (r() - 0.5) * 8.6;
    const front = r() < 0.7;
    const z = Z + 0.25 + (front ? 3.14 : -3.14) + (r() - 0.5) * 0.5;
    if (front && Math.abs(x) < 0.55) continue;
    pads.push({ position: [x, 0.122 + r() * 0.006, z], rotation: [0, r() * 6, 0], scale: 0.05 + r() * 0.05, color: ['#5d8a4a', '#6f9a52', '#4c7a44'][i % 3] });
    if (r() < 0.3) flowers.push({ position: [x + 0.05, 0.17, z], scale: [0.035, 0.05, 0.035], color: ['#e79ab4', '#f3d3dd', '#d9688f'][i % 3] });
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(1, 0.9, 0.08, 9), mat('#ffffff'), pads), instanced(new THREE.SphereGeometry(1, 7, 5), mat('#fffffe'), flowers));
}

// 参道と、ナーガ（蛇神）の欄干
function causeway() {
  const g = group();
  const from = Z + OUT.d / 2 + 0.5;
  const to = 5.45;
  const len = to - from;
  const mid = (from + to) / 2;
  g.add(box(0.86, 0.17, len, stone(), 0, 0.04, mid), box(0.72, 0.03, len, pale(), 0, 0.2, mid));
  const slabs = [];
  for (let i = 0; i < len / 0.2; i++) slabs.push({ position: [0, 0.231, from + i * 0.2], scale: [0.7, 0.004, 0.012] });
  const posts = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < len / 0.24; i++) posts.push({ position: [s * 0.39, 0.26, from + 0.1 + i * 0.24], scale: [0.045, 0.1, 0.045] });
    const rail = new THREE.CylinderGeometry(0.03, 0.03, len, 8);
    rail.rotateX(Math.PI / 2);
    g.add(mesh(rail, pale(), s * 0.39, 0.33, mid));
    // 7つの頭が扇のように開く
    for (let k = -3; k <= 3; k++) {
      const head = mesh(new THREE.ConeGeometry(0.035, 0.24 - Math.abs(k) * 0.025, 6), pale(), s * 0.39 + k * 0.032, 0.42 - Math.abs(k) * 0.015, to + 0.02);
      head.rotation.z = -k * 0.2;
      g.add(head);
    }
  }
  g.add(instanced(unit, dark(), slabs), instanced(unit, stone(), posts), place(stairs(0.6, 0.16, 0.24), 0, 0.03, to));
  return g;
}

function library(x) {
  const g = group(x, 0.08, 3.05);
  g.add(platform(0.95, 0.62, 0.16, 3), box(0.72, 0.28, 0.36, stone(), 0, 0.16, 0));
  const roof = new THREE.CylinderGeometry(0.2, 0.2, 0.8, 12, 1, false, 0, Math.PI);
  roof.rotateZ(Math.PI / 2);
  g.add(mesh(roof, stone(), 0, 0.43, 0), place(porch(0.26, 0.44, 0.16), 0, 0.16, 0.2), place(porch(0.26, 0.44, 0.16), 0, 0.16, -0.2, Math.PI));
  return g;
}

function basePlatforms(size, y0, steps, stairW, sides) {
  const g = lift(y0, platform(size.w, size.d, size.y - y0, steps));
  const run = (size.y - y0) * 0.62 + 0.12;
  for (const [off, turn] of sides) g.add(place(stairs(stairW, size.y - y0, run), Math.sin(turn) * off, 0, Math.cos(turn) * off, turn));
  return g;
}

function sanctuary() {
  const g = lift(TOP.y, box(0.86, 0.66, 0.86, stone()), box(0.96, 0.05, 0.96, pale(), 0, 0.62, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.add(place(porch(0.42, 0.78, 0.36), Math.sin(a) * 0.46, 0, Math.cos(a) * 0.46, a), place(box(0.24, 0.36, 0.6, stone()), Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72, a));
  }
  g.add(place(lotusTower(0.44, 1.62), 0, 0.66, 0));
  return g;
}

// 頂の回廊と、四隅の塔
const cornerTowers = () => lift(TOP.y, ...[-1, 1].flatMap((x) => [-1, 1].map((z) => group(x * 0.92, 0, z * 0.92, box(0.52, 0.56, 0.52, stone()), box(0.6, 0.05, 0.6, pale(), 0, 0.52, 0), place(lotusTower(0.285, 1.0), 0, 0.56, 0)))));

const inMoat = (x, z) => Math.abs(x) < 4.75 && Math.abs(z - Z - 0.25) < 3.75;
const onPath = (x, z) => Math.abs(x) < 0.7 && z > 0;

// 熱気球：遺跡の上をゆっくりただよう
function balloons() {
  const g = group();
  for (const [x, y, z, s, a, b] of [[-3.6, 4.4, 1.2, 0.5, '#c8553d', '#f0d9a8'], [3.9, 3.9, -2.4, 0.4, '#e0a63f', '#f6ead0']]) {
    const balloon = group(x, y, z);
    for (let i = 0; i < 12; i++) {
      const gore = new THREE.LatheGeometry([[0.12, -1.15], [0.45, -0.75], [0.82, -0.3], [1, 0.2], [0.86, 0.66], [0.5, 0.94], [0, 1.02]].map(([r, h]) => new THREE.Vector2(r * s, h * s)), 3, (i / 12) * Math.PI * 2, Math.PI / 6);
      balloon.add(mesh(gore, mat(i % 2 ? a : b, { side: THREE.DoubleSide }), 0, 0, 0));
    }
    balloon.add(box(0.2 * s, 0.17 * s, 0.2 * s, mat('#7a5534'), 0, -1.6 * s, 0));
    for (const p of [-1, 1]) for (const q of [-1, 1]) balloon.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36 * s), mat('#4a3b2c'), p * 0.09 * s, -1.28 * s, q * 0.09 * s));
    balloon.userData = { y, phase: x };
    g.add(balloon);
  }
  return g;
}

export default class Angkor extends StagedWorld {
  static staticParts = ['island', 'moat', 'causeway', 'terrace', 'gallery', 'libraries', 'second', 'innerGallery', 'pyramid', 'corners', 'sanctuary'];
  constructor(scene) {
    const front = [OUT.d / 2 + 0.12, 0];
    const four = (s) => [[s.d / 2 + 0.1, 0], [s.d / 2 + 0.1, Math.PI], [s.w / 2 + 0.1, Math.PI / 2], [s.w / 2 + 0.1, -Math.PI / 2]];
    super(scene, getWorld('angkor').stages, {
      island: islandBase({ seed: 8, top: '#7d7a45', top2: '#5f6d36', rock: '#8a7560' }),
      jungle: group(0, 0, 0, grass(roundOutline(8), { seed: 8, avoid: (x, z) => inMoat(x, z) || onPath(x, z) })),
      moat: moat(),
      causeway: causeway(),
      terrace: basePlatforms(OUT, 0.08, 3, 0.7, [front]),
      gallery: lift(OUT.y, gallery(OUT.w, OUT.d, 0.46, { porchW: 0.52 })),
      palms: sugarPalms([[-3.1, 0.08, 3.5, 0.72], [-3.5, 0.08, 3.9, 0.6], [2.95, 0.08, 3.75, 0.78], [3.5, 0.08, 3.4, 0.6], [1.75, 0.08, 4.75, 0.66], [-1.6, 0.08, 4.85, 0.74], [-5.15, 0.08, 1.4, 0.68], [5.2, 0.08, 0.9, 0.7]]),
      libraries: group(0, 0, 0, library(-1.75), library(1.75)),
      second: basePlatforms(MID, OUT.y, 4, 0.5, four(MID)),
      innerGallery: lift(MID.y, gallery(MID.w, MID.d, 0.42, { towers: 0.5, porchW: 0.42 })),
      pyramid: basePlatforms(TOP, MID.y, 7, 0.34, four(TOP)),
      corners: cornerTowers(),
      sanctuary: sanctuary(),
      forest: trees(scatter(44, { seed: 21, radius: 5.75, size: [0.36, 0.62], ok: (x, z) => !inMoat(x, z) && !(z > 2.3 && Math.abs(x) < 3.9) && Math.hypot(x, z) > 4.4 }), { colors: ['#4d6f33', '#3f602c', '#5c7d38', '#345427'], seed: 22 }),
      lotus: lotus(),
      complete: balloons(),
    });
  }

  tick(minutes, time) {
    // 完成すると、夜は入口と窓に明かりがともる
    lamp.emissive.set(minutes >= 600 && ambience.night ? '#e89a3c' : '#000000');
    for (const b of this.parts.complete.children) {
      b.position.y = b.userData.y + Math.sin(time * 0.35 + b.userData.phase) * 0.22;
      b.rotation.y = time * 0.05;
    }
  }
}
