// 国立競技場の部品：楕円のうつわ（客席・軒・屋根）と、陸上トラック
// 寸法は実物のメートルで書き、at() などで島の大きさに直す（長さ約350m、幅約260m、高さ約47m、トラック9レーン）
import { THREE, group, instanced, mat, mesh, rng } from './kit.js';
import { box, v2 } from './monument-kit.js';
import { people, place, unit } from './scenery-kit.js';
import { glow, lattice3, pack, raw } from './europe-kit.js';

export const G = 0.17; // 地面の高さ
const U = 0.0262; // 1m の長さ
const V = 0.0285; // 1m の高さ（少しだけ高く見せる）
export const m3 = (x, y, z) => [x * U, G + y * V, z * U];

export const pane = glow('#51483f', 0.35); // 外まわりの奥。夜は中の明かりがもれる
export const hall = glow('#5d564c', 0.8); // 客席の裏の通路
export const spot = glow('#f2f3ee', 0.4); // 屋根の先の照明
export const turf = [mat('#56733f'), mat('#66854b')];
const white = () => mat('#e4e2dc');
const steel = () => mat('#c9c7c1', { roughness: 0.55 });
const cedar = () => mat('#b3936f', { surface: 'wood' });
const concrete = () => mat('#a9a7a1', { side: THREE.DoubleSide });

// ---- うつわの形 ----
// k=0 はグラウンドのふち、k=1 は外側の軒の先。角の丸い楕円を、内から外へなめらかに広げる
const round = (a, b, n, t) => [Math.sign(Math.cos(t)) * a * Math.abs(Math.cos(t)) ** (2 / n), Math.sign(Math.sin(t)) * b * Math.abs(Math.sin(t)) ** (2 / n)];
function bowl(t, k) {
  const [[a, b], [c, d]] = [round(100, 57, 2.8, t), round(175, 130, 2.3, t)];
  return [a + (c - a) * k, b + (d - b) * k];
}
// 外まわりを等しい間隔で分ける角度。s は 0〜1
const TURN = (() => {
  const N = 2880;
  const len = [0];
  let p = bowl(0, 1);
  for (let i = 1; i <= N; i++) {
    const q = bowl((i / N) * Math.PI * 2, 1);
    len.push(len[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
    p = q;
  }
  const out = [];
  for (let j = 0, i = 0; j <= N; j++) {
    const want = (j / N) * len[N];
    while (i < N - 1 && len[i + 1] < want) i++;
    out.push(((i + (want - len[i]) / (len[i + 1] - len[i] || 1)) / N) * Math.PI * 2);
  }
  return (s) => out[Math.round((((s % 1) + 1) % 1) * N)];
})();
export const spotAt = (s, k) => bowl(TURN(s), k);
export const at = (s, k, y) => {
  const [x, z] = spotAt(s, k);
  return m3(x, y, z);
};
// 外を向く角度（+z が外）
export const facing = (s, k = 1) => {
  const [[a, b], [c, d]] = [spotAt(s - 0.002, k), spotAt(s + 0.002, k)];
  return Math.atan2(d - b, -(c - a));
};
const around = (k) => {
  let sum = 0;
  for (let i = 0; i < 180; i++) {
    const [[a, b], [c, d]] = [spotAt(i / 180, k), spotAt((i + 1) / 180, k)];
    sum += Math.hypot(c - a, d - b);
  }
  return sum;
};
// 断面 [[k, y], …] を、ぐるりと1周させた面
export function sweep(profile, material, n = 216) {
  const pos = [];
  const ring = profile.map(([k, y]) => Array.from({ length: n + 1 }, (_, i) => at(i / n, k, y)));
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [ring[j][i], ring[j][i + 1], ring[j + 1][i + 1], ring[j + 1][i]];
    pos.push(...a, ...d, ...c, ...a, ...c, ...b);
  }
  return raw(pos, material);
}

// ---- 陸上トラック ----
const STRAIGHT = 42.195; // 直線の半分
const LANE = 1.22;
const INNER = 36.5;
// トラックの形の上の点。r：曲がりの半径、d：進んだ道のり（反時計回り）
export function lap(r, d) {
  const [line, bend] = [STRAIGHT * 2, Math.PI * r];
  const p = ((d % (2 * (line + bend))) + 2 * (line + bend)) % (2 * (line + bend));
  if (p < line) return [-STRAIGHT + p, r, Math.PI / 2];
  if (p < line + bend) { const a = (p - line) / r; return [STRAIGHT + Math.sin(a) * r, Math.cos(a) * r, Math.PI / 2 + a]; }
  if (p < line * 2 + bend) return [STRAIGHT - (p - line - bend), -r, -Math.PI / 2];
  const a = (p - line * 2 - bend) / r;
  return [-STRAIGHT - Math.sin(a) * r, -Math.cos(a) * r, -Math.PI / 2 + a];
}
export const laneRadius = (i) => INNER + LANE * (i + 0.5);
export const lapLength = (r) => 2 * (STRAIGHT * 2 + Math.PI * r);
function loop(r0, r1, y, material, n = 240) {
  const pos = [];
  const p = (r, i) => {
    const [x, z] = lap(r, (i / n) * lapLength(r));
    return m3(x, y, z);
  };
  for (let i = 0; i < n; i++) pos.push(...p(r1, i), ...p(r1, i + 1), ...p(r0, i + 1), ...p(r1, i), ...p(r0, i + 1), ...p(r0, i));
  return raw(pos, material);
}
// 地面に置く、うすい板。[x, z, 長さ, 幅, 向き]
const flat = (list, y, material, high = 0.25) => instanced(unit, material, list.map(([x, z, w, d, turn = 0]) => ({ position: m3(x, y, z), rotation: [0, turn, 0], scale: [w * U, high * V, d * U] })));

export function track() {
  const g = group();
  // 競技場の床：トラックの外まで赤い
  const floor = [];
  const n = 120;
  for (let i = 0; i < n; i++) floor.push(...m3(0, 0.5, 0), ...at((i + 1) / n, 0.01, 0.5), ...at(i / n, 0.01, 0.5));
  g.add(raw(floor, mat('#8c3d2d', { side: THREE.DoubleSide })), loop(INNER, INNER + LANE * 9, 0.9, mat('#b34a33')));
  return g;
}
export function pitch() {
  const strips = [[], []];
  const w = 105 / 14;
  for (let i = 0; i < 14; i++) strips[i % 2].push([-52.5 + w * (i + 0.5), 0, w, 68]);
  return group(0, 0, 0, ...strips.map((list, i) => flat(list, 1.0, turf[i], 0.7)));
}
export function lines() {
  const g = group();
  const paint = mat('#f6f3ea');
  for (let i = 0; i <= 9; i++) g.add(loop(INNER + LANE * i - 0.13, INNER + LANE * i + 0.13, 1.3, paint));
  const mid = INNER + LANE * 4.5;
  // 100m のスタートへのびる直線
  g.add(flat(Array.from({ length: 10 }, (_, i) => [-STRAIGHT - 9, INNER + LANE * i, 18, 0.26]), 1.2, paint, 0.1));
  const marks = [[STRAIGHT, mid, 0.4, LANE * 9], [STRAIGHT - 100, mid, 0.4, LANE * 9]];
  // 階段状にずれる 200m・400m のスタート位置
  for (let i = 0; i < 9; i++) for (const half of [0, 1]) {
    const r = laneRadius(i);
    const [x, z, turn] = lap(r, STRAIGHT * 2 + (half ? lapLength(INNER + 0.3) / 2 : 0) + (lapLength(r) - lapLength(laneRadius(0))) * (half ? 0.5 : 1));
    marks.push([x, z, LANE, 0.35, turn]);
  }
  g.add(flat(marks, 1.35, paint, 0.1));
  // 投てきの扇形と、砲丸投げの円
  const fan = [-0.3, 0.3].map((a) => [-47 + Math.cos(a) * 33, Math.sin(a) * 33, 66, 0.3, -a]);
  g.add(flat(fan, 1.48, paint, 0.1));
  return g;
}

// ---- 客席 ----
// 各層：[内側の k, 外側の k, 手前の高さ, 奥の高さ, 段の数]
const TIERS = [[0, 0.36, 2.2, 10.5, 15], [0.35, 0.58, 14, 22.5, 10], [0.56, 0.89, 26, 39, 13]];
const SCREEN = 19; // 大型画面の前は、いすを置かない
const rowsOf = ([k0, k1, y0, y1, n]) => Array.from({ length: n }, (_, j) => [k0 + ((j + 0.62) / n) * (k1 - k0), y0 + ((y1 - y0) * j) / (n - 1), (k1 - k0) / n]);
export function tier(i) {
  const g = group();
  const [k0, k1, y0, y1, n] = TIERS[i];
  const steps = [];
  for (let j = 0; j < n; j++) {
    const y = y0 + ((y1 - y0) * j) / (n - 1);
    steps.push([k0 + (j / n) * (k1 - k0), y], [k0 + ((j + 1) / n) * (k1 - k0), y]);
  }
  g.add(sweep(steps, concrete()));
  // 手すりの壁と、層の厚み
  const low = i ? y0 - 2.6 : 0;
  g.add(sweep([[k0 + 0.006, low], [k0 - 0.004, low], [k0 - 0.004, y0 + 1.2], [k0 + 0.006, y0 + 1.2], [k0 + 0.006, y0]], mat(i ? '#ebe9e3' : '#d8d5cc', { side: THREE.DoubleSide })));
  if (i) g.add(sweep([[k0, y0 - 2.6], [k0 + 0.12, y0 - 1.4]], concrete()));
  // 通路の階段と、出入り口
  const doors = [];
  const stairs = [];
  for (let a = 0; a < 36; a++) {
    for (const [k, y, dk] of rowsOf(TIERS[i])) stairs.push({ position: at(a / 36, k - dk * 0.1, y + 0.25), rotation: [0, facing(a / 36, k), 0], scale: [1.3 * U, 0.5 * V, dk * 34 * U] });
    if (i === 2 && a % 2 === 0) doors.push({ position: at((a + 0.5) / 36, 0.7, 31.4), rotation: [0, facing((a + 0.5) / 36, 0.7), 0], scale: [3.4 * U, 3 * V, 3 * U] });
  }
  g.add(instanced(unit, mat('#c9c6be'), stairs));
  if (doors.length) g.add(instanced(unit, hall, doors));
  if (i < 2) g.add(sweep([[k1 + 0.03, y1 - 0.5], [k1 + 0.03, TIERS[i + 1][2] - 1]], hall));
  return g;
}
// いすの並ぶ場所を順に呼ぶ。gap：いすの間隔（m）
function eachSeat(gap, visit) {
  TIERS.forEach((t, i) => rowsOf(t).forEach(([k, y], j) => {
    const n = Math.floor(around(k) / gap);
    const width = (36 * 1.6) / around(k);
    for (let a = 0; a < n; a++) {
      const s = a / n;
      const f = (s * 36) % 1;
      if (Math.min(f, 1 - f) < width * 0.62) continue;
      const [x, z] = spotAt(s, k);
      if (i === 2 && ((k > 0.62 && Math.abs(z) < SCREEN) || (Math.abs(k - 0.7) < 0.035 && Math.abs(f - 0.5) < width * 1.6 && Math.floor(s * 36) % 2 === 0))) continue;
      visit(s, k, y, (i + j / t[4]) / 3, x, z);
    }
  }));
}
// 木もれ日のように、5色のいすがまざる。下は土や木の濃い色、上へいくほど白が増える
export function seats() {
  const r = rng(47);
  const colors = ['#f1efe6', '#a9b765', '#8f9290', '#3f5a3c', '#5b4334'];
  const geo = new THREE.BufferGeometry();
  const [w, d, h] = [0.56, 0.5, 0.95];
  const quad = (a, b, c, e) => [...a, ...b, ...c, ...a, ...c, ...e];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    ...quad([-w, 0.45, -d], [-w, 0.45, d * 0.7], [w, 0.45, d * 0.7], [w, 0.45, -d]),
    ...quad([-w, 0.45, d * 0.6], [-w, h + 0.35, d], [w, h + 0.35, d], [w, 0.45, d * 0.6]),
  ].map((v, i) => v * (i % 3 === 1 ? V : U))), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(24), 2));
  geo.computeVertexNormals();
  const list = [];
  eachSeat(1.55, (s, k, y, high) => {
    const pick = r();
    const pale = 0.1 + high * 0.55;
    const color = pick < pale ? colors[0] : colors[1 + Math.floor(((pick - pale) / (1 - pale)) * 4)];
    list.push({ position: at(s, k, y), rotation: [0, facing(s, k), 0], color });
  });
  const im = instanced(geo, mat('#fffffe', { side: THREE.DoubleSide }), list);
  im.castShadow = false;
  return im;
}
// 観客：いすに座る小さな人
export function audience() {
  const r = rng(12);
  const wear = ['#d8463a', '#f3f1ea', '#2f5f9e', '#e6b93f', '#3d4148', '#7fae6a', '#c97aa0', '#f3f1ea'];
  const skin = ['#d9ab86', '#c4946f', '#8a5c3e'];
  const [bodies, heads] = [[], []];
  eachSeat(1.55, (s, k, y) => {
    if (r() > 0.11) return;
    const rotation = [0, facing(s, k), 0];
    bodies.push({ position: at(s, k, y + 1.1), rotation, color: wear[Math.floor(r() * 8)] });
    heads.push({ position: at(s, k, y + 2.05), rotation, color: skin[Math.floor(r() * 3)] });
  });
  const parts = [instanced(new THREE.CylinderGeometry(0.3 * U, 0.42 * U, 1.3 * V, 6, 1, true), mat('#fffffd'), bodies), instanced(new THREE.SphereGeometry(0.32 * U, 5, 3), mat('#fffffc'), heads)];
  for (const im of parts) im.castShadow = false;
  return group(0, 0, 0, ...parts);
}

// ---- 外まわり ----
const RIBS = 108; // 屋根をささえる骨組みの数
export function frame() {
  const rods = [];
  for (let i = 0; i < RIBS; i++) {
    const s = i / RIBS;
    rods.push([at(s, 0.965, 0), at(s, 0.965, 43), 0.95 * U]);
    if (i % 2) rods.push([at(s, 0.965, 27), at(s, 0.9, 38), 0.5 * U]);
  }
  const g = group(0, 0, 0, lattice3(rods, steel()));
  g.add(sweep([[0.925, 0], [0.925, 38.5]], pane));
  // 窓の桟
  const bars = [];
  for (let i = 0; i < RIBS * 2; i++) bars.push([at(i / RIBS / 2, 0.93, 0), at(i / RIBS / 2, 0.93, 38), 0.22 * U]);
  g.add(lattice3(bars, white()));
  for (const y of [4.6, 14, 22, 30]) g.add(sweep([[0.928, y], [0.936, y], [0.936, y + 0.5], [0.928, y + 0.5]], white()));
  return g;
}
export const EAVES = [10, 18, 26];
// 軒：うすい板の下に、杉の細い板が縦に並ぶ
export function eave(y, { from = 0.925, to = 1.035, thick = 0.35, count = 432, deep = 2.6 } = {}) {
  const g = group();
  const [a, b] = [spotAt(0.125, from), spotAt(0.125, to)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.94;
  g.add(sweep([[from, y], [to, y], [to + 0.003, y + thick], [from, y + thick + 0.2]], mat('#b3a68f', { side: THREE.DoubleSide })));
  const fins = [];
  for (let i = 0; i < count; i++) {
    const s = i / count;
    fins.push({ position: at(s, (from + to) / 2, y - deep / 2 - 0.05), rotation: [0, facing(s), 0], scale: [0.62 * U, deep * V, long * U], color: ['#fff4e4', '#f2dfc6', '#ffffff', '#e8d2b4'][(i * 7) % 4] });
  }
  g.add(instanced(unit, cedar(), fins));
  return g;
}
// 「空の杜」：いちばん上の、街を見わたす散歩道
export function skyWalk() {
  const g = group(0, 0, 0, sweep([[0.9, 33.6], [1.02, 33.6], [1.02, 34.3], [0.9, 34.3]], mat('#cbbfa9', { side: THREE.DoubleSide })));
  const rail = [];
  for (let i = 0; i < 216; i++) rail.push([at(i / 216, 1.015, 34.3), at(i / 216, 1.015, 35.6), 0.12 * U], [at(i / 216, 1.015, 35.6), at((i + 1) / 216, 1.015, 35.6), 0.16 * U]);
  g.add(lattice3(rail, steel()));
  return g;
}

// ---- 屋根 ----
const top = (k) => 43.2 + 4.6 * Math.sin(Math.min(1, Math.max(0, (1.05 - k) / 0.62)) * (Math.PI / 2)) - (k < 0.43 ? (0.43 - k) * 3 : 0);
const deep = (k) => 1.5 + 4 * Math.sin(Math.max(0, Math.min(1, (k - 0.2) / 0.76)) * Math.PI) ** 0.8;
const HOLE = 0.2;
const GLASS = 0.36;
const KS = [0.2, 0.28, 0.36, 0.45, 0.54, 0.63, 0.72, 0.81, 0.9, 0.965];
// 木と鉄のトラス：下とななめは木（カラマツと杉）、上は鉄
export function trusses() {
  const [wood, larch, iron] = [[], [], []];
  for (let i = 0; i < RIBS; i++) {
    const s = i / RIBS;
    const [up, down] = [KS.map((k) => at(s, k, top(k) - 0.5)), KS.map((k) => at(s, k, top(k) - 0.5 - deep(k)))];
    for (let j = 0; j < KS.length - 1; j++) {
      iron.push([up[j], up[j + 1], 0.5 * U]);
      larch.push([down[j], down[j + 1], 0.75 * U]);
      wood.push(j % 2 ? [up[j], down[j + 1], 0.5 * U] : [down[j], up[j + 1], 0.5 * U]);
    }
    const e = (i + 1) / RIBS;
    for (const k of [0.2, 0.36, 0.54, 0.72, 0.9]) {
      iron.push([at(s, k, top(k) - 0.5), at(e, k, top(k) - 0.5), 0.4 * U]);
      if (k > 0.2) larch.push([at(s, k, top(k) - 0.5 - deep(k)), at(e, k, top(k) - 0.5 - deep(k)), 0.35 * U]);
    }
  }
  return group(0, 0, 0, lattice3(iron, white()), lattice3(wood, cedar()), lattice3(larch, mat('#a9774a', { surface: 'wood' })));
}
export function roof() {
  const g = group();
  const steps = Array.from({ length: 12 }, (_, i) => GLASS + ((1.05 - GLASS) * i) / 11);
  g.add(sweep(steps.map((k) => [k, top(k)]), mat('#d5d7d5', { side: THREE.DoubleSide, roughness: 0.5 })));
  g.add(sweep([[1.05, top(1.05)], [1.056, top(1.05) - 0.2], [1.056, 42], [1.04, 42]], white()));
  // 芝に光を通す、内側のガラス
  const glass = sweep([[HOLE, top(HOLE)], [0.28, top(0.28)], [GLASS, top(GLASS)]], mat('#a9c4cf', { transparent: true, opacity: 0.42, roughness: 0.12, side: THREE.DoubleSide }));
  glass.castShadow = false;
  g.add(glass, sweep([[HOLE, top(HOLE) + 0.3], [HOLE - 0.006, top(HOLE) + 0.3], [HOLE - 0.006, top(HOLE) - 1.6], [HOLE, top(HOLE) - 1.6]], white()));
  // 屋根の板のつぎ目
  const seams = [];
  for (let i = 0; i < RIBS * 2; i++) {
    const s = i / RIBS / 2;
    const ks = i % 2 ? [0.36, 0.6, 0.82, 1.05] : [0.2, 0.36, 0.6, 0.82, 1.05];
    for (let j = 0; j < ks.length - 1; j++) seams.push([at(s, ks[j], top(ks[j]) + 0.12), at(s, ks[j + 1], top(ks[j + 1]) + 0.12), 0.34 * U]);
  }
  g.add(lattice3(seams, mat('#b9bcba')));
  return g;
}
export function floodlights() {
  const list = [];
  for (let i = 0; i < RIBS; i++) list.push({ position: at((i + 0.5) / RIBS, 0.225, top(0.225) - 2.4), rotation: [0, facing((i + 0.5) / RIBS, 0.225), 0], scale: [3.2 * U, 0.5 * V, 1.1 * U] });
  return instanced(unit, spot, list);
}

// ---- 大型画面 ----
let board = null;
function boardMaterial() {
  if (board) return board;
  const [W, H] = [512, 144];
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  c.fillStyle = '#0c1830';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#b34a33';
  c.fillRect(0, 0, W, 34);
  c.fillStyle = '#ffffff';
  c.font = '700 24px sans-serif';
  c.fillText('100m  FINAL', 14, 26);
  c.font = '600 16px sans-serif';
  for (let i = 0; i < 9; i++) {
    const [x, y] = [14 + Math.floor(i / 3) * 112, 62 + (i % 3) * 31];
    c.fillStyle = '#ffd35a';
    c.fillText(String(i + 1), x, y);
    c.fillStyle = '#8fb6e8';
    c.fillRect(x + 20, y - 12, 74, 12);
  }
  c.fillStyle = '#ffffff';
  c.font = '700 44px sans-serif';
  c.fillText('00.00', 368, 104);
  const pixels = c.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) data.set(pixels.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  const map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  board = new THREE.MeshBasicMaterial({ map });
  return board;
}
export function screens() {
  const g = group();
  for (const s of [-1, 1]) {
    const [x, y, z] = m3(s * 147, 32.2, 0);
    const one = place(group(), x, y, z, -s * Math.PI / 2);
    one.add(box(35 * U, 10 * V, 2 * U, mat('#24282c')));
    const face = mesh(new THREE.PlaneGeometry(33.4 * U, 8.8 * V), boardMaterial(), 0, 5 * V, 1.5 * U);
    face.castShadow = false;
    face.userData.noMerge = true;
    one.add(face);
    for (const u of [-15, 15]) one.add(box(1 * U, 6 * V, 1 * U, steel(), u * U, -6 * V, 0));
    g.add(one);
  }
  return g;
}

// ---- 跳躍と投てき ----
export function events() {
  const g = group();
  const paint = mat('#f6f3ea');
  const sand = mat('#dcc594', { surface: 'sand' });
  const pad = mat('#2f62a8');
  // 走り幅跳び・三段跳び：直線の外の助走路と砂場
  for (const z of [-51.2, -54]) g.add(flat([[-8, z, 46, 1.4]], 0.95, mat('#c25a40'), 0.3), flat([[20, z, 9, 2.7]], 1.0, sand, 0.4), flat([[13, z, 0.4, 1.4]], 1.15, paint, 0.2));
  const put = (x, y, z, w, h, d, material, turn = 0) => g.add(place(box(w * U, h * V, d * U, material), ...m3(x, 0, z), turn).translateY((y + h / 2) * V));
  const rod = (list, material = paint) => g.add(lattice3(list.map(([a, b, r]) => [m3(...a), m3(...b), r * U]), material));
  // 走り高跳びと棒高跳び：半円の中
  put(66, 0.8, 9, 4.5, 1.3, 8, pad);
  rod([[[63, 0.8, 4.6], [63, 4.6, 4.6], 0.25], [[63, 0.8, 13.4], [63, 4.6, 13.4], 0.25], [[63, 3.4, 4.6], [63, 3.4, 13.4], 0.16]]);
  put(64, 0.8, -15, 7, 1.5, 7, pad);
  rod([[[60, 0.8, -19], [60, 8.6, -19], 0.28], [[60, 0.8, -11], [60, 8.6, -11], 0.28], [[60, 7.4, -19], [60, 7.4, -11], 0.16]]);
  // ハンマー投げ・円盤投げの囲い
  const net = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.32 + (i / 8) * 1.36);
    const p = [-60 + Math.cos(a) * 5, Math.sin(a) * 5];
    net.push([[p[0], 0.8, p[1]], [p[0], 9, p[1]], 0.28]);
    if (i < 8) {
      const b = Math.PI * (0.32 + ((i + 1) / 8) * 1.36);
      const q = [-60 + Math.cos(b) * 5, Math.sin(b) * 5];
      for (const y of [2.6, 4.7, 6.8, 9]) net.push([[p[0], y, p[1]], [q[0], y, q[1]], 0.12]);
    }
  }
  rod(net, mat('#3f7a52'));
  g.add(mesh(new THREE.CylinderGeometry(1.4 * U, 1.4 * U, 0.4 * V, 24), mat('#cfccc4'), ...m3(-60, 0.95, 0)));
  // 障害物競走の水ごう
  g.add(flat([[-62, 21, 4.4, 4.4, 0.7]], 0.95, mat('#3f86a6', { roughness: 0.15 }), 0.3));
  put(-59.6, 0.8, 19.2, 0.6, 1.2, 4.4, paint, 0.7);
  // 100m のスタート台と、ゴールの門
  for (let i = 0; i < 9; i++) put(STRAIGHT - 101.2, 1.2, laneRadius(i), 0.9, 0.4, 0.5, mat('#e2b63c'));
  rod([[[STRAIGHT, 0.8, 35.4], [STRAIGHT, 5.6, 35.4], 0.35], [[STRAIGHT, 0.8, 48.6], [STRAIGHT, 5.6, 48.6], 0.35], [[STRAIGHT, 5.6, 35.4], [STRAIGHT, 5.6, 48.6], 0.7]], pad);
  // 表彰台
  for (const [x, h] of [[-3, 1.2], [0, 1.9], [3, 0.8]]) put(x, 0.8, 53, 2.9, h, 2.4, paint);
  g.add(people([[...m3(63.4, 1, 0)], [...m3(57, 1, 9)], [...m3(-56, 1, 1)], [...m3(24, 1, -51)], [...m3(-20, 1.1, -51)], [...m3(46, 1, 51)], [...m3(-62, 1.1, 51)], [...m3(0, 2.8, 53)], [...m3(-3, 2.1, 53)], [...m3(3, 1.7, 53)]].map((p, i) => [...p, ['#d8463a', '#2f5f9e', '#e6b93f', '#f3f1ea'][i % 4]]), { s: 0.36 }));
  return pack(g);
}
