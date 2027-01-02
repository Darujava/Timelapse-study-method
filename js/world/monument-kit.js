// 世界の名所の建物に共通の部品：先のとがったアーチ、玉ねぎ形の屋根、胸壁、段々の基壇、木
import { THREE, mat, mesh, group, instanced, rng } from './kit.js';
import { clumpGeometry, leafMat } from './nature.js';

export const box = (w, h, d, material, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y + h / 2, z);
export const v2 = (x, y) => new THREE.Vector2(x, y);

// 先のとがったアーチの輪郭（下のまんなかが原点。round：先を丸くする）
export function archPoints(w, h, round = false) {
  const spring = h - w * (round ? 0.5 : 0.62); // 曲がり始める高さ
  const points = [v2(-w / 2, 0)];
  const STEPS = 9;
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS) * (Math.PI / 2);
    points.push(round ? v2((-w / 2) * Math.cos(a), spring + (h - spring) * Math.sin(a)) : v2((-w / 2) * Math.cos(a) ** 0.8, spring + (h - spring) * Math.sin(a) ** 1.15));
  }
  for (let i = points.length - 2; i >= 0; i--) points.push(v2(-points[i].x, points[i].y));
  return points;
}

// アーチの穴があいた壁。正面は +z、奥行き d。中に暗い（または光る）板を置く
export function archWall({ w, h, d = 0.2, archW, archH, sill = 0, material, inner, round = false }) {
  const shape = new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(w / 2, h), v2(-w / 2, h)]);
  shape.holes.push(new THREE.Shape(archPoints(archW, archH, round).map((p) => v2(p.x, p.y + sill + 0.001))));
  const g = group();
  g.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }), material, 0, 0, -d));
  if (inner) g.add(box(archW * 1.04, archH * 1.02, 0.02, inner, 0, sill, -d * 0.92));
  return g;
}

// 輪郭 [半径, 高さ] を回して作る形
export const lathe = (points, material, segments = 28) => mesh(new THREE.LatheGeometry(points.map(([r, y]) => v2(r, y)), segments), material);

// 玉ねぎ形の屋根。r：付け根の筒の半径、h：先までの高さ
export function onionDome(r, h, material, tip) {
  const g = group();
  const profile = [[1, 0], [1.1, 0.08], [1.17, 0.18], [1.18, 0.28], [1.12, 0.4], [1.0, 0.51], [0.82, 0.62], [0.6, 0.72], [0.38, 0.81], [0.2, 0.89], [0.08, 0.95], [0.0, 1]];
  const smoothed = new THREE.CatmullRomCurve3(profile.map(([x, y]) => new THREE.Vector3(x * r, y * h, 0))).getPoints(30).map((p) => [Math.max(0, p.x), p.y]);
  g.add(lathe(smoothed, material, 36));
  if (tip) {
    // ふもとの蓮の花びらと、先の飾り
    g.add(lathe([[r * 0.34, h * 0.83], [r * 0.3, h * 0.88], [r * 0.12, h * 0.93], [0, h * 0.94]], material, 16));
    g.add(mesh(new THREE.CylinderGeometry(r * 0.02, r * 0.035, h * 0.3, 6), tip, 0, h * 1.08, 0));
    for (const [y, s] of [[1.03, 0.085], [1.11, 0.06], [1.18, 0.04]]) g.add(mesh(new THREE.SphereGeometry(r * s, 8, 6), tip, 0, h * y, 0));
  }
  return g;
}

// 胸壁（でこぼこ）の凸の並び。path：[[x, y, z], …] に沿って step ごとに置く
export function merlons(paths, { w = 0.1, h = 0.12, d = 0.05, step = 0.17, material }) {
  const spots = [];
  for (const path of paths) {
    let carry = step / 2;
    for (let i = 0; i < path.length - 1; i++) {
      const a = new THREE.Vector3(...path[i]);
      const b = new THREE.Vector3(...path[i + 1]);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const turn = -Math.atan2(b.z - a.z, b.x - a.x);
      while (carry < len) {
        const p = a.clone().lerp(b, carry / len);
        spots.push({ position: [p.x, p.y + h / 2, p.z], rotation: [0, turn, 0], scale: [w, h, d] });
        carry += step;
      }
      carry -= len;
    }
  }
  return instanced(new THREE.BoxGeometry(1, 1, 1), material, spots);
}

export const ring = (w, d, y, x = 0, z = 0) => [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, y, z - d / 2]];

// 丸い葉の木をまとめて植える。spots：[x, y, z, 大きさ]
export function trees(spots, { colors = ['#5c7a38', '#4d6b30', '#6d8640', '#476434'], seed = 3, trunk = '#6b4a36', light = false } = {}) {
  const r = rng(seed);
  const trunks = [];
  const crowns = [];
  const tops = [];
  for (const [x, y, z, s] of spots) {
    const color = colors[Math.floor(r() * colors.length)];
    trunks.push({ position: [x, y + s * 0.55, z], scale: [s, s * 1.4, s] });
    // 森のように数が多いときは、かたまりを2つに減らし、影は大きい方だけが落とす
    if (light) {
      crowns.push({ position: [x, y + s * 1.45, z], scale: [s * 1.05, s * 0.95, s * 1.05], rotation: [0, r() * 6, 0], color });
      tops.push({ position: [x + (r() - 0.5) * s * 0.9, y + s * 1.95, z + (r() - 0.5) * s * 0.9], scale: s * 0.7, rotation: [r(), r() * 6, 0], color });
      continue;
    }
    crowns.push({ position: [x, y + s * 1.55, z], scale: [s * 0.95, s, s * 0.95], rotation: [0, r() * 6, 0], color });
    crowns.push({ position: [x + (r() - 0.5) * s, y + s * 1.25, z + (r() - 0.5) * s], scale: s * 0.7, rotation: [r(), r() * 6, 0], color });
    crowns.push({ position: [x + (r() - 0.5) * s * 0.9, y + s * 2.05, z + (r() - 0.5) * s * 0.9], scale: s * 0.6, rotation: [r(), r() * 6, 0], color });
  }
  const stems = instanced(new THREE.CylinderGeometry(0.07, 0.11, 1, 6), mat(trunk), trunks);
  if (!light) return group(0, 0, 0, stems, instanced(clumpGeometry('tree', 60), leafMat('tree'), crowns));
  const upper = instanced(clumpGeometry('tree', 24), leafMat('tree'), tops);
  for (const im of [stems, upper]) im.castShadow = false;
  return group(0, 0, 0, stems, instanced(clumpGeometry('tree', 40), leafMat('tree'), crowns), upper);
}

// 細長い糸杉
export function cypresses(spots, { color = ['#33502c', '#3c5a32'], seed = 5 } = {}) {
  const r = rng(seed);
  const crowns = spots.flatMap(([x, y, z, s]) => [0, 1, 2, 3, 4].map((i) => ({ position: [x, y + s * (0.32 + i * 0.32), z], scale: [s * [0.23, 0.26, 0.24, 0.18, 0.1][i], s * 0.4, s * [0.23, 0.26, 0.24, 0.18, 0.1][i]], rotation: [0, r() * 6, 0], color: color[Math.floor(r() * color.length)] })));
  return instanced(clumpGeometry('tree', 60), leafMat('tree'), crowns);
}

// ヤシ（オウギヤシ）：細い幹の上に、丸く広がる葉
export function sugarPalms(spots, { seed = 9 } = {}) {
  const r = rng(seed);
  const trunks = [];
  const leaves = [];
  for (const [x, y, z, s] of spots) {
    const h = s * 2.4;
    trunks.push({ position: [x, y + h / 2, z], scale: [s, h, s] });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.39996 + r();
      const up = (i / 16) * 1.9 - 0.75;
      leaves.push({ position: [x + Math.cos(a) * 0.34 * s * Math.cos(up), y + h + 0.34 * s * Math.sin(up), z + Math.sin(a) * 0.34 * s * Math.cos(up)], rotation: [0, -a, up], scale: s * 0.42, color: ['#5f7d38', '#54702f', '#728a45'][i % 3] });
    }
  }
  // 扇形の葉：ひだのある半円
  const pos = [];
  const nor = [];
  const col = [];
  const FAN = 14;
  for (let i = 0; i < FAN; i++) {
    const at = (k, d) => {
      const a = -1.9 + (k / FAN) * 3.8;
      return [Math.cos(a) * d, k % 2 ? 0.05 : -0.05, Math.sin(a) * d];
    };
    const mid = i + 0.5;
    for (const [p, s] of [[[0, 0, 0], 0.6], [at(i, 0.62), 0.85], [at(mid, 1), 1.1], [[0, 0, 0], 0.6], [at(mid, 1), 1.1], [at(i + 1, 0.62), 0.85]]) {
      pos.push(...p);
      nor.push(p[0] * 0.4, 0.9, p[2] * 0.4);
      col.push(s, s, s);
    }
  }
  const leaf = new THREE.BufferGeometry();
  for (const [name, data] of [['position', pos], ['normal', nor], ['color', col]]) leaf.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), 3));
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.05, 0.075, 1, 8), mat('#6f6152', { surface: 'bark' }), trunks), instanced(leaf, leafMat('leaf'), leaves));
}

// ナツメヤシ：羽のような葉が、噴水のように広がる
let frond = null;
function frondGeometry() {
  if (frond) return frond;
  const pos = [];
  const col = [];
  const N = 15;
  const spine = (t) => [t * 0.92, 0.42 * t - 0.82 * t * t, 0];
  for (let i = 0; i < N; i++) {
    const [a, b] = [spine(i / N), spine((i + 1) / N)];
    const long = 0.25 * Math.sin(((i + 1.6) / (N + 1.6)) * Math.PI) ** 0.6;
    for (const s of [-1, 1]) {
      const tip = [b[0] + 0.1, b[1] - long * 0.42, s * long];
      pos.push(...(s > 0 ? [a, tip, b] : [a, b, tip]).flat());
      const k = 0.75 + (i / N) * 0.35;
      col.push(k, k, k, k * 1.15, k * 1.15, k * 1.15, k, k, k);
    }
  }
  frond = new THREE.BufferGeometry();
  frond.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  frond.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.map((_, i) => [0.25, 0.95, 0][i % 3])), 3));
  frond.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  frond.userData.shared = true;
  return frond;
}
export function datePalms(spots, { seed = 4, colors = ['#66803c', '#587034', '#768c48'] } = {}) {
  const r = rng(seed);
  const trunks = [];
  const leaves = [];
  for (const [x, y, z, s] of spots) {
    const h = s * (1.9 + r() * 0.9);
    trunks.push({ position: [x, y + h / 2, z], scale: [s, h, s] });
    for (let i = 0; i < 20; i++) {
      const up = 0.95 - (i / 20) * 1.5;
      leaves.push({ position: [x, y + h, z], rotation: [0, i * 2.39996 + r() * 0.4, up], scale: s * (0.8 + r() * 0.25), color: colors[i % colors.length] });
    }
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.045, 0.065, 1, 8), mat('#7a6248', { surface: 'bark' }), trunks), instanced(frondGeometry(), leafMat('leaf'), leaves));
}

// 種から、条件に合う場所を集める
export function scatter(count, { seed = 1, radius = 5.6, size = [0.3, 0.5], y = () => 0.08, ok = () => true }) {
  const r = rng(seed);
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * radius;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const s = size[0] + r() * (size[1] - size[0]);
    if (!ok(x, z) || out.some((p) => Math.hypot(p[0] - x, p[2] - z) < (p[3] + s) * 0.55)) continue;
    out.push([x, y(x, z), z, s]);
  }
  return out;
}

// 水面：空を映す、つやのある面
export const water = (color = '#3d6f78') => mat(color, { roughness: 0.08, metalness: 0.25 });
