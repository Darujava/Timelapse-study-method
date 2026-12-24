// エベレスト：馬のひづめの形に並ぶ高峰と、氷河、ベースキャンプ
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, v2 } from './monument-kit.js';
import { drift, mist, people, place, terrain, tiledRoof, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#847a5c', '#6c6650'];
const lamp = new THREE.MeshStandardMaterial({ color: '#4a3b2e', roughness: 1 }); // 窓
const tentGlow = [];

// 尾根：[始まり, 終わり]（x, z, 高さ）。group ごとに段階で現れる
const RIDGES = {
  nuptse: [[[2.9, 0.6, 1.5], [2.35, -0.7, 3.3]], [[2.35, -0.7, 3.3], [2.75, -1.7, 3.35]]],
  lhotse: [[[2.75, -1.7, 3.35], [2.0, -2.75, 4.3]], [[2.0, -2.75, 4.3], [1.15, -2.85, 3.55]], [[2.0, -2.75, 4.3], [3.7, -3.3, 2.2]]],
  everest: [[[1.15, -2.85, 3.55], [-0.15, -3.0, 5.6]], [[-0.15, -3.0, 5.6], [-1.55, -2.5, 3.9]], [[-1.55, -2.5, 3.9], [-2.5, -1.5, 3.1]], [[-2.5, -1.5, 3.1], [-3.0, -0.1, 1.6]], [[-0.15, -3.0, 5.6], [-0.3, -4.5, 2.6]]],
};
// 氷河：カールから手前へ流れ出す
const ICE = new THREE.CatmullRomCurve3([[1.35, 0, -1.9], [0.45, 0, -1.6], [-0.4, 0, -0.75], [-0.75, 0, 0.3], [-0.35, 0, 1.4], [0.3, 0, 2.4]].map((p) => new THREE.Vector3(...p))).getPoints(40);
const toIce = (x, z) => ICE.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const RIVER = new THREE.CatmullRomCurve3([[0.3, 0, 2.4], [0.9, 0, 3.2], [0.55, 0, 4.2], [1.2, 0, 5.0], [1.35, 0, 6.2]].map((p) => new THREE.Vector3(...p))).getPoints(30);
const toRiver = (x, z) => RIVER.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);

function mountain(x, z, names) {
  const wx = x + fbm3(x * 0.8, 1, z * 0.8, 3) * 0.55;
  const wz = z + fbm3(x * 0.8, 8, z * 0.8, 3) * 0.55;
  let best = 0;
  for (const name of names) for (const [[ax, az, ah], [bx, bz, bh]] of RIDGES[name]) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(wx - ax - dx * t, wz - az - dz * t);
    const top = ah + (bh - ah) * t;
    // 頂の近くは急で、裾はなだらか
    best = Math.max(best, top * Math.max(0, 1 - (d / (0.75 + top * 0.44)) ** 0.78));
  }
  if (!best) return 0;
  // 尾根から落ちる、するどい支尾根
  const ribs = 1 - Math.abs(fbm3(x * 1.3 + 4, best * 0.12, z * 1.3, 4)) * 2.6;
  return Math.max(0, best + (ribs - 0.55) * 0.55 * smooth(0, 1.4, best) + fbm3(x * 3.5, 5, z * 3.5, 3) * 0.2 * smooth(0, 1, best));
}
const ALL = ['nuptse', 'lhotse', 'everest'];
const land = (x, z, names = ALL) => {
  const edge = smooth(5.95, 4.7, Math.hypot(x, z));
  const hills = 0.12 + Math.max(0, fbm3(x * 0.55, 3, z * 0.55, 4) + 0.12) * 1.1;
  const cut = smooth(0.12, 0.6, toRiver(x, z));
  const base = 0.1 + hills * edge * (0.12 + 0.88 * cut);
  return Math.max(base, base * 0.6 + mountain(x, z, names) * edge);
};

function range(names) {
  const [soil, moor, rock, dark, band, snow, blue] = ['#85795b', '#6f7043', '#77706a', '#4b4745', '#a08c6c', '#eef3f8', '#a9c4d6'].map((c) => new THREE.Color(c));
  return terrain((x, z) => land(x, z, names), (c, x, y, z, ny) => {
    const n = fbm3(x * 1.4, y * 1.4, z * 1.4, 4);
    c.copy(soil).lerp(moor, smooth(-0.1, 0.25, fbm3(x * 0.7, 4, z * 0.7, 4)));
    const strata = fbm3(x * 0.4, y * 3.2 + x * 0.5, z * 0.4, 3);
    const high = smooth(0.75, 1.4, y + n * 0.5);
    c.lerp(rock, high).lerp(dark, high * smooth(-0.1, 0.22, strata) * 0.85);
    c.lerp(band, smooth(4.55, 4.7, y + n * 0.2) * smooth(5.0, 4.85, y + n * 0.2) * 0.8); // 頂の近くの黄色い地層
    c.lerp(snow, smooth(0.0, 0.2, (y - 1.9) * 0.16 + n * 0.55 + (ny - 0.5) * 0.85) * smooth(1.25, 1.9, y + n * 0.35));
    c.lerp(blue, smooth(0.35, 0.05, ny) * smooth(2.4, 3.4, y) * 0.18);
    if (toRiver(x, z) < 0.3) c.lerp(dark, 0.4);
  }, { seed: 27, base: SOIL, surface: 'rock', seg: 200, rings: 84 });
}

// 氷河と、割れた氷の塔が並ぶアイスフォール
function glacier() {
  const g = group();
  const rows = [];
  for (let i = 0; i < ICE.length; i++) {
    const p = ICE[i];
    const q = ICE[Math.min(ICE.length - 1, i + 1)];
    const o = ICE[Math.max(0, i - 1)];
    const len = Math.hypot(q.x - o.x, q.z - o.z);
    const [nx, nz] = [-(q.z - o.z) / len, (q.x - o.x) / len];
    const t = i / (ICE.length - 1);
    const wide = 0.5 + Math.sin(t * 2.6 + 0.4) * 0.2;
    rows.push(Array.from({ length: 15 }, (_, k) => {
      const s = (k / 14) * 2 - 1;
      const [x, z] = [p.x + nx * s * wide, p.z + nz * s * wide];
      return [x, land(x, z) + 0.14 * (1 - s * s) - 0.03 + fbm3(x * 5, 2, z * 5, 3) * 0.07, z];
    }));
  }
  const pos = [];
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 14; k++) for (const p of [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]]) pos.push(...p);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  g.add(mesh(geo, mat('#dbe7ee', { surface: 'snow', side: THREE.DoubleSide })));
  const r = rng(12);
  const blocks = [];
  for (let i = 0; i < 210; i++) {
    const t = i < 150 ? 0.3 + r() * 0.38 : r();
    const p = ICE[Math.floor(t * (ICE.length - 1))];
    const [x, z] = [p.x + (r() - 0.5) * 0.85, p.z + (r() - 0.5) * 0.85];
    const s = i < 150 ? 0.05 + r() * 0.09 : 0.03 + r() * 0.05;
    blocks.push({ position: [x, land(x, z) + 0.08, z], rotation: [(r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5], scale: [s, s * (1.1 + r()), s * 0.8], color: ['#e9f2f7', '#bfd9e6', '#a3c7da', '#dbe9f0'][i % 4] });
  }
  g.add(instanced(unit, mat('#fffeff', { roughness: 0.35 }), blocks));
  return g;
}

function stream() {
  const pos = [];
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [p, q] = [RIVER[i], RIVER[i + 1]];
    if (Math.hypot(q.x, q.z) > 5.85) break;
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const [nx, nz] = [(-(q.z - p.z) / len) * 0.17, ((q.x - p.x) / len) * 0.17];
    const y = (o) => land(o.x, o.z) + 0.075;
    for (const [o, s] of [[p, -1], [p, 1], [q, 1], [p, -1], [q, 1], [q, -1]]) pos.push(o.x + nx * s, y(o), o.z + nz * s);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  const m = mesh(geo, mat('#7fb0b8', { roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide }));
  m.castShadow = false;
  const r = rng(3);
  const stones = Array.from({ length: 70 }, () => {
    const p = RIVER[Math.floor(r() * (RIVER.length - 6))];
    const [x, z] = [p.x + (r() < 0.5 ? -1 : 1) * (0.17 + r() * 0.16), p.z + (r() - 0.5) * 0.2];
    const s = 0.03 + r() * 0.06;
    return { position: [x, land(x, z), z], rotation: [r() * 6, r() * 6, 0], scale: s, color: ['#8b857d', '#a39c92', '#6d6862'][Math.floor(r() * 3)] };
  });
  return group(0, 0, 0, m, instanced(rockGeometry(40, 3), rockMat(), stones));
}

// 祈りの旗（タルチョ）：2点の間に張った綱に、5色の小さな旗
const LUNGTA = ['#2f6fae', '#f1efe8', '#c23b32', '#3f8a4f', '#e2b83c'];
function prayerFlags(lines) {
  const cloth = [];
  const ropes = [];
  for (const [a, b, sag = 0.18] of lines) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.round(len / 0.085);
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
    const turn = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at((i + 0.5) / n);
      cloth.push({ position: [x, y - 0.035, z], rotation: [((i * 7) % 5) * 0.12 - 0.24, turn, 0], scale: [0.068, 0.062, 1], color: LUNGTA[i % 5] });
      const [p, q] = [at(i / n), at((i + 1) / n)];
      ropes.push(beam(p, q, 0.003, mat('#e8e2d2'), 0.003, 4));
    }
  }
  return group(0, 0, 0, instanced(new THREE.PlaneGeometry(1, 1), mat('#fffdfd', { side: THREE.DoubleSide }), cloth), ...ropes);
}

// 仏塔（チョルテン）：四方を見つめる目
function stupa(x, z, s) {
  const g = place(group(), x, land(x, z) - 0.04, z, 0.6);
  g.scale.setScalar(s);
  const white = mat('#efebe0');
  const gold = mat('#d1a13a', { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 3; i++) g.add(box(1.2 - i * 0.24, 0.12, 1.2 - i * 0.24, white, 0, i * 0.12, 0));
  const dome = new THREE.LatheGeometry([[0.4, 0], [0.43, 0.08], [0.4, 0.24], [0.28, 0.38], [0, 0.43]].map(([a, b]) => v2(a, b)), 28);
  g.add(mesh(dome, white, 0, 0.36, 0), box(0.25, 0.2, 0.25, gold, 0, 0.76, 0));
  const eye = mat('#23303c');
  for (let i = 0; i < 4; i++) {
    const face = group();
    face.rotation.y = (i * Math.PI) / 2;
    for (const e of [-1, 1]) face.add(box(0.07, 0.022, 0.006, white, e * 0.055, 0.87, 0.127), box(0.028, 0.022, 0.008, eye, e * 0.055, 0.87, 0.129), box(0.08, 0.008, 0.008, mat('#a23a2e'), e * 0.055, 0.905, 0.128));
    face.add(box(0.014, 0.05, 0.008, mat('#a23a2e'), 0, 0.8, 0.128));
    g.add(face);
  }
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.CylinderGeometry(0.1 - i * 0.009, 0.11 - i * 0.009, 0.034, 16), gold, 0, 0.98 + i * 0.038, 0));
  g.add(mesh(new THREE.ConeGeometry(0.06, 0.14, 10), gold, 0, 1.4, 0));
  return g;
}
const STUPA = [-2.75, 2.35];

// 石積みの家と僧院
const HOUSES = [[-4.0, 1.7, 0.5, 1], [-3.75, 2.7, 0.2, 0.9], [-2.9, 3.5, -0.2, 1], [-4.35, 2.45, 0.5, 0.85], [-1.85, 3.9, -0.3, 0.9]];
function village() {
  const g = group();
  const stone = mat('#b3aa9b', { surface: 'stone' });
  for (const [i, [x, z, turn, s]] of HOUSES.entries()) {
    const h = place(group(), x, land(x, z) - 0.05, z, turn);
    h.add(box(0.72 * s, 0.4 * s, 0.42 * s, stone));
    const top = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.28, 0], [0, 0.14], [0.28, 0], [0.28, 0.022], [0, 0.165], [-0.28, 0.022]].map(([a, b]) => v2(a * s, b * s))), { depth: 0.8 * s, bevelEnabled: false });
    top.translate(0, 0, -0.4 * s);
    top.rotateY(Math.PI / 2);
    h.add(mesh(top, mat(['#3f7a58', '#3d6f94', '#9a4438'][i % 3]), 0, 0.4 * s, 0));
    for (const wx of [-0.22, 0.02, 0.24]) h.add(box(0.12 * s, 0.13 * s, 0.012, mat('#2f6b86'), wx * s, 0.17 * s, 0.21 * s), box(0.08 * s, 0.09 * s, 0.016, lamp, wx * s, 0.19 * s, 0.212 * s));
    g.add(h);
  }
  // 段々畑の石垣
  for (let i = 0; i < 3; i++) for (let k = 0; k < 12; k++) {
    const a = 2.35 + k * 0.045;
    const d = 4.75 + i * 0.27;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (d < 5.4) g.add(place(box(0.24, 0.1, 0.07, stone), x, land(x, z), z, -a + Math.PI / 2));
  }
  return g;
}

// 黄色いテントの並ぶベースキャンプ
function camp() {
  const g = group();
  const r = rng(9);
  const spots = [[0.95, 1.55], [1.3, 1.25], [1.35, 1.75], [1.75, 1.5], [1.65, 2.05], [1.05, 2.0], [2.1, 1.85], [2.05, 1.2]];
  const domeGeo = new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  spots.forEach(([x, z], i) => {
    const m = mat(['#e0a52e', '#e0a52e', '#d9662f', '#e0a52e'][i % 4], { roughness: 0.71 });
    if (!tentGlow.includes(m)) tentGlow.push(m);
    const tent = place(mesh(domeGeo, m), x, land(x, z) - 0.02, z, r() * 6);
    tent.scale.set(1.25, 0.95, 1);
    g.add(tent, place(box(0.012, 0.13, 0.1, mat('#6b4a1f')), x + Math.cos(tent.rotation.y) * 0.175, land(x, z), z - Math.sin(tent.rotation.y) * 0.175, tent.rotation.y));
  });
  const [mx, mz] = [1.5, 2.55];
  const mess = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.2, 0], [-0.2, 0.16], [0, 0.27], [0.2, 0.16], [0.2, 0]].map(([a, b]) => v2(a, b))), { depth: 0.6, bevelEnabled: false });
  g.add(place(mesh(mess, mat('#3f7a9a')), mx, land(mx, mz) - 0.02, mz, 0.9));
  g.add(people([[1.2, land(1.2, 1.5), 1.5, '#c23b32'], [1.55, land(1.55, 1.75), 1.75, '#2f6fae'], [1.85, land(1.85, 1.75), 1.75, '#e2b83c'], [1.4, land(1.4, 2.35), 2.35, '#c23b32']]));
  const [px, pz] = [1.55, 1.6];
  const top = land(px, pz) + 0.62;
  g.add(mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.65, 6), mat('#6b4a36'), px, top - 0.3, pz));
  g.add(prayerFlags([[[px, top, pz], [0.65, land(0.65, 1.3) + 0.05, 1.3], 0.06], [[px, top, pz], [2.4, land(2.4, 1.3) + 0.05, 1.3], 0.06], [[px, top, pz], [1.3, land(1.3, 2.6) + 0.05, 2.6], 0.06]]));
  return g;
}

// 谷にかかる吊り橋
function bridge() {
  const g = group();
  const [a, b] = [[-0.45, 0.62, 3.55], [1.75, 0.62, 3.85]];
  const wood = mat('#8a6a48', { surface: 'wood' });
  const planks = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = 0.62 - Math.sin(t * Math.PI) * 0.12;
    const [x, z] = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
    planks.push({ position: [x, y, z], rotation: [0, -0.135, 0], scale: [0.045, 0.012, 0.17] });
  }
  g.add(instanced(unit, wood, planks));
  const stone = mat('#9a9184', { surface: 'stone' });
  for (const [x, , z] of [a, b]) g.add(place(box(0.3, 0.75, 0.42, stone), x, -0.02, z, -0.135));
  for (const s of [-0.1, 0.1]) {
    const rope = (up) => new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(a[0] + (b[0] - a[0]) * (i / 8), 0.62 + up - Math.sin((i / 8) * Math.PI) * 0.12, a[2] + (b[2] - a[2]) * (i / 8) + s)));
    g.add(mesh(new THREE.TubeGeometry(rope(0.17), 20, 0.006, 5), mat('#5d564c')), mesh(new THREE.TubeGeometry(rope(0), 20, 0.008, 5), mat('#5d564c')));
  }
  g.add(prayerFlags([[[a[0], 0.98, a[2] + 0.1], [b[0], 0.98, b[2] + 0.1], 0.16], [[a[0], 0.98, a[2] - 0.1], [b[0], 0.98, b[2] - 0.1], 0.16]]));
  for (const [x, , z] of [a, b]) for (const s of [-0.1, 0.1]) g.add(box(0.03, 0.4, 0.03, wood, x, 0.6, z + s));
  return g;
}

// 荷を運ぶヤク
function yaks() {
  const g = group();
  const hair = mat('#3a2f29', { surface: 'thatch' });
  for (const [x, z, turn, load] of [[-1.0, 2.75, 0.5, '#c23b32'], [-1.45, 2.95, 0.4, '#2f6fae'], [-0.55, 2.95, 0.7, '#e2b83c'], [-3.3, 1.35, 1.8, null]]) {
    const y = place(group(), x, land(x, z), z, turn);
    const body = mesh(new THREE.SphereGeometry(0.1, 12, 9), hair, 0, 0.13, 0);
    body.scale.set(1.5, 0.95, 0.85);
    const head = mesh(new THREE.SphereGeometry(0.05, 10, 8), hair, 0.18, 0.12, 0);
    head.scale.set(1.25, 1, 0.85);
    y.add(body, head, box(0.2, 0.09, 0.13, hair, 0, 0.03, 0));
    for (const a of [-0.08, 0.08]) for (const b of [-0.04, 0.04]) y.add(box(0.026, 0.08, 0.026, hair, a, 0, b));
    for (const s of [-1, 1]) {
      y.add(beam([0.18, 0.16, s * 0.035], [0.2, 0.23, s * 0.075], 0.008, mat('#d8cfbb'), 0.003, 5));
      if (load) y.add(box(0.13, 0.1, 0.055, mat(load), 0, 0.13, s * 0.1));
    }
    g.add(y);
  }
  g.add(people([[-0.2, land(-0.2, 3.1), 3.1, '#7d3b32'], [-1.9, land(-1.9, 3.05), 3.05, '#4a5a7a']]));
  return g;
}

// 頂をめざす登山隊。氷河から稜線へ、綱でつながって登る
function climbers() {
  const path = new THREE.CatmullRomCurve3([[-0.6, 0, -0.1], [-0.2, 0, -1.0], [0.5, 0, -1.65], [0.95, 0, -2.3], [0.62, 0, -2.75], [-0.05, 0, -2.95]].map((p) => new THREE.Vector3(...p)));
  const at = (t) => {
    const p = path.getPointAt(t);
    return [p.x, land(p.x, p.z) + 0.09, p.z];
  };
  const team = [0.06, 0.1, 0.14, 0.36, 0.4, 0.44, 0.48, 0.78, 0.83, 0.88].map((t, i) => [...at(t), ['#c23b32', '#e2b83c', '#2f6fae'][i % 3]]);
  const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(...at(i / 59)))), 160, 0.007, 4);
  return group(0, 0, 0, people(team), mesh(rope, mat('#d9662f')));
}

function helicopter() {
  const g = group(3.0, 3.6, 2.2);
  const red = mat('#c23b32', { roughness: 0.4 });
  const body = mesh(new THREE.SphereGeometry(0.15, 16, 12), red);
  body.scale.set(1.5, 0.95, 0.9);
  const glass = mesh(new THREE.SphereGeometry(0.12, 14, 10), mat('#2f4656', { roughness: 0.15 }), 0.12, 0.02, 0);
  g.add(body, glass, beam([-0.15, 0.04, 0], [-0.6, 0.09, 0], 0.045, red, 0.018, 10), box(0.08, 0.16, 0.015, red, -0.6, 0.07, 0), box(0.02, 0.1, 0.02, mat('#3a3a3a'), 0, 0.12, 0));
  for (const s of [-0.1, 0.1]) g.add(beam([-0.18, -0.2, s], [0.2, -0.2, s], 0.01, mat('#3a3a3a')), beam([-0.08, -0.2, s], [-0.05, -0.08, s * 0.7], 0.008, mat('#3a3a3a')), beam([0.1, -0.2, s], [0.07, -0.08, s * 0.7], 0.008, mat('#3a3a3a')));
  const rotor = group(0, 0.23, 0, box(1.05, 0.008, 0.035, mat('#2b2b2b')), box(0.035, 0.008, 1.05, mat('#2b2b2b')));
  g.add(rotor);
  g.userData = { rotor };
  return g;
}

// 頂から風下へのびる雪煙
function plume() {
  const g = group();
  const m = mat('#f7fafc', { transparent: true, opacity: 0.1, depthWrite: false });
  const [x, z] = [-0.15, -3.0];
  const puffs = Array.from({ length: 26 }, (_, i) => {
    const t = i / 26;
    return { position: [x + 0.1 + t * 2.3, 5.35 + t * 0.35 + Math.sin(i * 2.3) * 0.07, z - t * 0.35 + Math.cos(i * 1.9) * 0.08], scale: [0.16 + t * 0.34, 0.06 + t * 0.13, 0.1 + t * 0.2] };
  });
  const cloud = group(0, 0, 0, instanced(new THREE.SphereGeometry(1, 10, 8), m, puffs));
  cloud.children[0].castShadow = cloud.children[0].receiveShadow = false;
  cloud.userData = { x: 0, phase: 0 };
  const belt = mist([[-2.9, 1.9, 0.3, 1.0], [3.2, 2.0, 0.2, 1.0], [0.6, 2.2, -1.0, 0.8]], { color: '#f7fafc', opacity: 0.07 });
  g.add(cloud, ...belt.children.slice());
  // 頂の旗
  const y = land(x, z);
  g.add(Object.assign(group(0, 0, 0, prayerFlags([[[x, y + 0.42, z], [x + 0.45, land(x + 0.45, z) + 0.05, z], 0.04], [[x, y + 0.42, z], [x - 0.4, land(x - 0.4, z + 0.15) + 0.05, z + 0.15], 0.04]]), mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 5), mat('#5d4330'), x, y + 0.2, z)), { userData: { x: 0, still: true } }));
  return g;
}

export default class Everest extends StagedWorld {
  static staticParts = ['island', 'village', 'stupa', 'camp', 'bridge', 'yaks', 'climbers'];
  constructor(scene) {
    const low = (x, z) => land(x, z) < 1.0 && mountain(x, z, ALL) < 0.35 && toIce(x, z) > 0.85 && toRiver(x, z) > 0.35;
    const free = (x, z) => low(x, z) && !HOUSES.some((h) => Math.hypot(h[0] - x, h[1] - z) < 0.65) && Math.hypot(x - STUPA[0], z - STUPA[1]) > 0.75 && Math.hypot(x - 1.55, z - 1.8) > 1.1 && Math.hypot(x + 1.1, z - 2.95) > 0.8;
    const r = rng(40);
    super(scene, getWorld('everest').stages, {
      island: islandBase({ seed: 27, top: SOIL[0], top2: SOIL[1], surface: 'rock', rock: '#7d766f', moss: '#77724e' }),
      valley: range([]),
      stream: stream(),
      moor: group(0, 0, 0, grass(roundOutline(27), { seed: 27, count: 2300, height: 0.08, colors: ['#8c8a4c', '#7a7d42', '#a3965a', '#6d7540'], heightAt: (x, z) => land(x, z), avoid: (x, z) => !free(x, z) }), instanced(rockGeometry(42, 3), rockMat(), scatter(60, { seed: 44, radius: 5.6, size: [0.05, 0.17], ok: free }).map(([x, , z, s]) => ({ position: [x, land(x, z), z], rotation: [r() * 6, r() * 6, 0], scale: s, color: ['#8b857d', '#77706a', '#9b948a'][Math.floor(r() * 3)] })))),
      nuptse: range(['nuptse']),
      lhotse: range(['nuptse', 'lhotse']),
      everest: range(ALL),
      glacier: glacier(),
      village: village(),
      stupa: group(0, 0, 0, stupa(...STUPA, 0.78), prayerFlags([[[STUPA[0], land(...STUPA) + 1.02, STUPA[1]], [-3.55, land(-3.55, 1.95) + 0.1, 1.95], 0.05], [[STUPA[0], land(...STUPA) + 1.02, STUPA[1]], [-1.95, land(-1.95, 2.0) + 0.1, 2.0], 0.05], [[STUPA[0], land(...STUPA) + 1.02, STUPA[1]], [-2.3, land(-2.3, 3.1) + 0.1, 3.1], 0.05]])),
      bridge: bridge(),
      yaks: yaks(),
      camp: camp(),
      climbers: climbers(),
      helicopter: helicopter(),
      complete: plume(),
    });
    mergeStatic(this.parts.helicopter, [this.parts.helicopter.userData.rotor]);
    mergeStatic(this.parts.helicopter.userData.rotor);
    mergeStatic(this.parts.complete.children.at(-1));
  }

  tick(minutes, time) {
    // 高峰は、次の姿が出そろったら前の姿と入れかわる
    const order = ['valley', 'nuptse', 'lhotse', 'everest'];
    order.forEach((key, i) => {
      const next = this.slots[order[i + 1]];
      if (next?.visible && next.scale.x === 1) this.slots[key].visible = false;
    });
    const lit = minutes >= 600 && ambience.night;
    lamp.emissive.set(lit ? '#f0a24a' : '#000000');
    for (const m of tentGlow) {
      m.emissive.set(lit ? '#e88a2a' : '#000000');
      m.emissiveIntensity = 0.7;
    }
    const heli = this.parts.helicopter;
    const a = time * 0.16;
    heli.position.set(3.0 - Math.sin(a) * 0.9, 3.5 + Math.sin(time * 0.5) * 0.12, 2.2 + Math.cos(a) * 0.6);
    heli.rotation.y = Math.PI * 0.75 + a;
    heli.userData.rotor.rotation.y = time * 22;
    drift({ children: this.parts.complete.children.filter((c) => !c.userData.still) }, time);
  }
}
