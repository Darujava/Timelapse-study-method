// グランドキャニオン：コロラド川が、何億年もの地層を刻んだ大きな谷
import { THREE, StagedWorld, ambience, beam, clamp01, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, water } from './monument-kit.js';
import { birds, flock, people, place, rise, smoke, unit } from './scenery-kit.js';
import { firs, glow, lampposts, light, prism, ribbon, wallRow, windows } from './europe-kit.js';
import { campfire } from './savanna-kit.js';
import { carriage, course, flag, follow, horse, locomotive, railway, relief, stars, wave } from './america-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#a88d62', '#8a7650'];
const RIM = 2.2; // 台地の高さ
const STREAM = 0.17; // 川の水面
const lamp = glow('#e2d3b4');
const pane = glow('#3d4348', 0.35);
const flame = glow('#e08a3c');

// ---- 谷の形 ----
const { path: RIVER, away: toRiver } = course([[-6.2, -4.6], [-4.4, -3.6], [-2.6, -2.9], [-1.5, -1.1], [0.3, -0.5], [1.0, 1.3], [2.6, 2.3], [3.9, 3.6], [5.0, 5.6]], 110);
// 谷に取り残された岩の峰：[x, z, 大きさ]
const TEMPLES = [[-0.9, 0.95, 1.72], [1.75, -0.55, 1.62], [-3.1, -1.15, 1.6], [2.4, 0.85, 1.32], [-0.35, 2.35, 1.42], [-1.7, -3.7, 1.45], [0.3, -2.3, 1.5]];
// 川からの離れ方を、谷の奥から縁までの 0〜2 の目盛りにする
const inward = (x, z) => {
  const d = toRiver(x, z);
  // 支流が、縁を手のひらのように切りこむ
  const side = Math.abs(fbm3(x * 0.62 + 3, 5, z * 0.62, 3));
  let w = d * 0.78 + (fbm3(x * 1.5, 2, z * 1.5, 3) * 0.55 - smooth(0.16, 0, side) * 0.85) * smooth(0.25, 0.9, d) * smooth(3.7, 2.4, d);
  for (const [tx, tz, r] of TEMPLES) {
    const a = Math.atan2(z - tz, x - tx);
    const spread = 1 + fbm3(Math.cos(a) * 1.6 + tx, 3, Math.sin(a) * 1.6, 3) * 0.95;
    w = Math.max(w, Math.min(r, (r - Math.hypot(x - tx, z - tz) / spread) * 1.0));
  }
  return w;
};
// 崖と斜面がかわるがわる現れる、地層の階段：[目盛り, 高さ]
// 斜面はゆるく、崖は切り立つ
const STEPS = [[0, 0.02], [0.13, 0.05], [0.2, 0.2], [0.34, 0.5], [0.42, 0.56], [0.76, 0.66], [0.79, 1.02], [0.98, 1.08], [1.0, 1.25], [1.12, 1.29], [1.14, 1.42], [1.26, 1.46], [1.28, 1.58], [1.45, 1.65], [1.48, 1.93], [1.6, 1.98], [1.62, 2.15], [1.76, RIM], [9, RIM]];
const profile = (w) => {
  for (let i = 1; i < STEPS.length; i++) if (w < STEPS[i][0]) {
    const [[a, y], [b, h]] = [STEPS[i - 1], STEPS[i]];
    return y + (h - y) * clamp01((w - a) / (b - a));
  }
  return RIM;
};
// 谷へ下りる道。まわりを削って、なだらかに下るようにする
const TRAIL = [[3.35, -0.45], [2.85, -0.2], [2.75, 0.25], [3.15, 0.55], [3.1, 1.0], [2.65, 1.15], [2.45, 1.55], [2.75, 1.95], [2.55, 2.05]];
const trailCurve = new THREE.CatmullRomCurve3(TRAIL.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(120);
const trailAt = (x, z) => {
  let [best, at] = [99, 0];
  trailCurve.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) [best, at] = [d, i];
  });
  return [best, RIM - (RIM - 0.62) * smooth(0.04, 0.96, at / 120)];
};
const land = (x, z) => {
  const y = rough(x, z);
  if (Math.hypot(x - 2.9, z - 0.8) > 2) return y;
  const [d, h] = trailAt(x, z);
  return y + (h - y) * smooth(0.26, 0.07, d);
};
const rough = (x, z) => {
  const w = inward(x, z);
  const top = smooth(1.76, 2.3, w);
  return profile(w + noise3(x * 5, 3, z * 5) * 0.02) + top * fbm3(x * 0.8, 4, z * 0.8, 3) * 0.12 * smooth(0.3, 0.7, toRail(x, z)) + fbm3(x * 3, 7, z * 3, 2) * 0.025 * (1 - top) * smooth(0.15, 0.3, w);
};
// ---- 台地の鉄道 ----
const TRACK = [[1.55, -5.55], [2.0, -4.3], [2.9, -3.3], [4.1, -2.65], [5.5, -2.3]];
const { away: toRail } = course(TRACK, 40);

// 地層の色：[高さ, 色]
const STRATA = [[0, '#4b423e'], [0.3, '#5e4c44'], [0.52, '#7d5f4a'], [0.6, '#93885f'], [0.7, '#a5815c'], [0.78, '#a4674a'], [0.98, '#9a573f'], [1.06, '#c08e68'], [1.13, '#b47553'], [1.26, '#8d4b38'], [1.31, '#c79a72'], [1.43, '#99553e'], [1.48, '#bf8762'], [1.58, '#a35c43'], [1.68, '#94503b'], [1.75, '#dccba6'], [1.94, '#dcc497'], [2.0, '#c39a6c'], [2.12, '#d9c7a0'], [2.4, '#cbb68c']].map(([y, c]) => [y, new THREE.Color(c)]);
function ground() {
  const [forest, dry, talus, sand] = ['#77804a', '#b39a68', '#b98a63', '#b39a74'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    const h = y + fbm3(x * 0.7, 2, z * 0.7, 3) * 0.1 + noise3(x * 4, y * 4, z * 4) * 0.02;
    let i = 1;
    while (i < STRATA.length - 1 && STRATA[i][0] < h) i++;
    const [[a, p], [b, q]] = [STRATA[i - 1], STRATA[i]];
    c.copy(p).lerp(q, clamp01((h - a) / (b - a)));
    // 細い縞と、斜面にたまった砂れき
    c.multiplyScalar(1 + noise3(4, h * 24, 1) * 0.42 * smooth(0.95, 0.6, ny) + noise3(x * 6, h * 2, z * 6) * 0.08);
    if (y < 2.05) c.lerp(talus, smooth(0.62, 0.9, ny) * 0.4);
    if (y < 0.72 && y > 0.5) c.lerp(forest, smooth(0.75, 0.95, ny) * 0.22);
    if (y > 2.02) c.lerp(dry, smooth(0.7, 0.95, ny)).lerp(forest, smooth(0.75, 0.98, ny) * smooth(-0.22, 0.2, fbm3(x * 0.9, 1, z * 0.9, 3)) * 0.8);
    c.lerp(sand, smooth(0.24, 0.17, y) * smooth(0.7, 0.95, ny) * 0.7);
  }, { seed: 131, n: 210, surface: 'rock', edge: 'cut' });
}
// 2つ先まで平らな、台地の上の場所か
const level = (x, z, gap = 0.1) => Math.abs(land(x, z) - RIM) < 0.09 && inward(x, z) > 1.8 + gap;

const riverMat = water('#5f8072');
function river() {
  const m = ribbon(RIVER, 0.4, riverMat, STREAM, { curve: false, thick: 0.02 });
  const pos = m.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = Math.min(1, 5.86 / Math.hypot(pos.getX(i), pos.getZ(i)));
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
  }
  m.castShadow = false;
  return m;
}
const foam = mat('#f4f6f2', { transparent: true, opacity: 0.6, depthWrite: false });
function rapids() {
  const r = rng(8);
  const spots = [];
  for (const at of [24, 45, 66, 88]) for (let i = 0; i < 26; i++) {
    const [x, z] = RIVER[at + Math.floor(r() * 5)];
    spots.push({ position: [x + (r() - 0.5) * 0.24, STREAM + 0.006, z + (r() - 0.5) * 0.24], rotation: [0, r() * 6, 0], scale: [0.03 + r() * 0.04, 0.006, 0.012 + r() * 0.012] });
  }
  const white = instanced(new THREE.SphereGeometry(1, 8, 5), foam, spots);
  white.castShadow = false;
  const rocks = Array.from({ length: 60 }, () => {
    const [x, z] = RIVER[8 + Math.floor(r() * 95)];
    const a = r() * 6.3;
    const s = 0.03 + r() * 0.05;
    return { position: [x + Math.cos(a) * 0.2, STREAM, z + Math.sin(a) * 0.2], rotation: [r() * 6, r() * 6, 0], scale: s, color: ['#8d6a55', '#6f5a50', '#a88468'][Math.floor(r() * 3)] };
  }).filter(({ position: [x, , z] }) => Math.hypot(x, z) < 5.6);
  return group(0, 0, 0, white, instanced(rockGeometry(44, 2), rockMat(), rocks));
}

// ---- 草木 ----
const bushes = (count, seed, ok, colors, size) => {
  const r = rng(seed);
  return instanced(clumpGeometry('leaf', 40), leafMat('leaf'), scatter(count, { seed, radius: 5.75, size, y: (x, z) => land(x, z) + 0.01, ok }).map(([x, y, z, s]) => ({ position: [x, y + s * 0.35, z], scale: [s, s * 0.7, s], rotation: [0, r() * 6, 0], color: colors[Math.floor(r() * colors.length)] })));
};

// ---- 縁の建物 ----
const nearRim = (x, z) => [x, land(x, z), z];
// デザート・ビュー：石を積んだ丸い見張り塔
const TOWER = [2.55, -2.3];
function watchtower() {
  const g = group(...nearRim(...TOWER));
  const r = rng(14);
  const stones = [];
  const H = 1.02;
  for (let j = 0; j < 26; j++) {
    const y = (j + 0.5) * (H / 26);
    const rad = 0.205 - 0.055 * (y / H);
    const n = Math.round((rad * 6.28) / 0.062);
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * Math.PI * 2;
      stones.push({ position: [Math.cos(a) * rad, y, Math.sin(a) * rad], rotation: [0, -a, 0], scale: [0.05 + r() * 0.014, H / 26 - 0.003, 0.06], color: ['#ffffff', '#e4d3bd', '#cdb498', '#f3e2cc'][Math.floor(r() * 4)] });
    }
  }
  g.add(instanced(unit, mat('#b08d6c', { surface: 'stone' }), stones), mesh(new THREE.CylinderGeometry(0.14, 0.19, H, 20), mat('#6f5a48'), 0, H / 2, 0), mesh(new THREE.CylinderGeometry(0.175, 0.17, 0.05, 24), mat('#a1805f', { surface: 'stone' }), 0, H + 0.02, 0), mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 24), mat('#7c6653'), 0, H + 0.05, 0));
  const holes = [];
  for (let i = 0; i < 9; i++) holes.push([Math.cos(i * 0.7) * 0.178, 0.86, Math.sin(i * 0.7) * 0.178, Math.PI / 2 - i * 0.7, 0.045, 0.07]);
  for (const [a, y] of [[0.4, 0.3], [1.3, 0.48], [2.4, 0.62], [0.9, 0.66], [5.6, 0.5]]) holes.push([Math.cos(a) * (0.226 - y * 0.052), y, Math.sin(a) * (0.226 - y * 0.052), Math.PI / 2 - a, 0.028, 0.055]);
  g.add(windows(holes, { pane, frame: mat('#7d6551'), kind: 'square', deep: 0.02 }));
  // ふもとの丸い部屋
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 22), mat('#a98764', { surface: 'stone' }), 0.2, 0.12, -0.2), mesh(new THREE.CylinderGeometry(0.215, 0.21, 0.025, 22), mat('#7c6653'), 0.2, 0.25, -0.2));
  return g;
}
// 丸太と石のロッジ
const LODGE = [3.95, -1.2];
function lodge() {
  const g = place(group(), LODGE[0], RIM - 0.03, LODGE[1], 0.35);
  const [log, stone, roof] = [mat('#5f3f2a', { surface: 'wood' }), mat('#9c8a72', { surface: 'stone' }), mat('#4a5348', { surface: 'thatch' })];
  const wing = (w, d, h, x, z, turn = 0) => {
    const p = place(group(), x, 0, z, turn);
    p.add(box(w + 0.03, 0.1, d + 0.03, stone), box(w, h, d, log, 0, 0.09, 0));
    for (let k = 0; k < Math.floor(h / 0.045); k++) for (const s of [-1, 1]) p.add(beam([-w / 2 - 0.02, 0.115 + k * 0.045, (s * d) / 2], [w / 2 + 0.02, 0.115 + k * 0.045, (s * d) / 2], 0.019, log, 0.019, 6));
    p.add(place(prism(0.001, (d / 2 + 0.07) * Math.SQRT2, d * 0.42, 4, roof), 0, h + 0.09, 0));
    p.children.at(-1).scale.x = (w + 0.14) / (d + 0.14);
    p.add(windows(wallRow({ y: 0.17, w, d }, { step: 0.13, width: 0.055, height: 0.075, out: 0.015 }), { pane, frame: mat('#d9c9a4'), kind: 'square', deep: 0.014 }));
    g.add(p);
  };
  wing(0.8, 0.34, 0.24, 0, 0);
  wing(0.36, 0.4, 0.34, 0, 0.02);
  wing(0.3, 0.5, 0.22, -0.42, 0.08);
  g.add(box(0.09, 0.62, 0.08, stone, 0.3, 0, -0.06));
  return g;
}
// 谷の上に突き出した、ガラスの橋
const WALK = (() => {
  // 台地の上から谷へ向かって歩き、縁に着いた所
  const [dx, dz] = [0.86, -0.51];
  let [x, z] = [-3.2, 3.9];
  while (inward(x, z) > 1.72 && x < 2) [x, z] = [x + dx * 0.02, z + dz * 0.02];
  return { x: x + dx * 0.3, z: z + dz * 0.3, turn: Math.atan2(-dz, dx) };
})();
function skywalk() {
  const g = place(group(), WALK.x, RIM + 0.02, WALK.z, WALK.turn);
  const steel = mat('#8c9498', { metalness: 0.5, roughness: 0.4 });
  const clear = mat('#a9d3dc', { transparent: true, opacity: 0.45, roughness: 0.08 });
  const horseshoe = (r, y) => Array.from({ length: 41 }, (_, i) => {
    const s = i / 40;
    if (s < 0.25) return new THREE.Vector3(-0.5 + s * 4 * 0.75, y, -r);
    if (s > 0.75) return new THREE.Vector3(0.25 - (s - 0.75) * 4 * 0.75, y, r);
    const a = -Math.PI / 2 + ((s - 0.25) / 0.5) * Math.PI;
    return new THREE.Vector3(0.25 + Math.cos(a) * r, y, Math.sin(a) * r);
  });
  for (const r of [0.3, 0.46]) {
    const path = horseshoe(r, 0);
    for (let i = 0; i < 40; i++) g.add(beam(path[i].toArray(), path[i + 1].toArray(), 0.02, steel, 0.02, 4));
    const wall = [];
    for (let i = 0; i < 40; i++) {
      const [a, b] = [path[i], path[i + 1]];
      wall.push({ position: [(a.x + b.x) / 2, 0.075, (a.z + b.z) / 2], rotation: [0, -Math.atan2(b.z - a.z, b.x - a.x), 0], scale: [a.distanceTo(b) * 1.03, 0.11, 0.006] });
    }
    const panel = instanced(unit, clear, wall);
    panel.castShadow = false;
    g.add(panel);
  }
  const [inner, outer] = [horseshoe(0.3, 0), horseshoe(0.46, 0)];
  const floor = [];
  for (let i = 0; i < 40; i++) {
    const [a, b, c, d] = [inner[i], outer[i], outer[i + 1], inner[i + 1]];
    floor.push(...a, ...c, ...b, ...a, ...d, ...c);
    if (i % 4 === 0) g.add(beam(a.toArray(), b.toArray(), 0.007, steel, 0.007, 4));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(floor), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((floor.length / 3) * 2), 2));
  geo.computeVertexNormals();
  const glassFloor = mesh(geo, mat('#bfe0e4', { transparent: true, opacity: 0.55, roughness: 0.08, side: THREE.DoubleSide }), 0, 0.022, 0);
  glassFloor.castShadow = false;
  g.add(glassFloor, box(0.42, 0.2, 1.1, mat('#b59a78', { surface: 'stone' }), -0.72, -0.05, 0), box(0.48, 0.025, 1.18, mat('#8f7a60'), -0.72, 0.15, 0));
  for (let i = 0; i < 5; i++) g.add(box(0.006, 0.08, 0.1, pane, -0.509, 0.04, -0.4 + i * 0.2));
  return g;
}

// ---- 谷へ下りる道 ----
function trail() {
  const m = ribbon(trailCurve.map((p) => [p.x, p.z]), 0.1, mat('#d9b98c', { surface: 'sand' }), (x, z) => land(x, z) + 0.026, { curve: false, thick: 0.07 });
  return m;
}
const trailLine = new THREE.CatmullRomCurve3(trailCurve.filter((_, i) => i % 3 === 0).map((p) => new THREE.Vector3(p.x, land(p.x, p.z) + 0.03, p.z)));

// 川をわたる吊り橋
const SPAN = 71;
function bridge() {
  const [x, z] = RIVER[SPAN];
  const [bx, bz] = RIVER[SPAN + 1];
  const g = place(group(), x, STREAM + 0.2, z, -Math.atan2(bz - z, bx - x) + Math.PI / 2);
  const steel = mat('#6d6a64', { metalness: 0.4, roughness: 0.5 });
  const L = 0.46;
  g.add(box(L * 2, 0.012, 0.1, mat('#8f7452', { surface: 'wood' }), 0, 0, 0));
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) g.add(box(0.022, 0.3, 0.022, steel, e * L, -0.08, s * 0.055));
    for (let i = 0; i < 14; i++) {
      const at = (k) => { const u = (k / 14) * 2 - 1; return [u * L, 0.05 + 0.17 * u * u, s * 0.055]; };
      g.add(beam(at(i), at(i + 1), 0.005, steel, 0.005, 4), beam(at(i), [at(i)[0], 0, s * 0.055], 0.0025, steel, 0.0025, 3));
    }
  }
  return g;
}
// 谷底の宿：木かげの小屋とたき火
const CAMP = [1.55, 1.95];
function ranch() {
  const g = group();
  const list = [[1.72, 2.12, 0.5], [1.42, 2.28, -0.3], [1.3, 1.95, 1.1]];
  for (const [x, z, turn] of list) {
    const y = land(x, z);
    const hut = place(group(), x, y - 0.02, z, turn);
    hut.add(box(0.2, 0.1, 0.13, mat('#8d6a4c', { surface: 'stone' })), place(prism(0.001, 0.125, 0.07, 4, mat('#5d6b4c')), 0, 0.1, 0), box(0.035, 0.065, 0.004, pane, 0, 0.01, 0.067));
    hut.children[1].scale.x = 1.45;
    g.add(hut);
  }
  g.add(campfire(CAMP[0], land(...CAMP) + 0.005, CAMP[1], flame, 1));
  return g;
}

// ---- 動くもの ----
function raft() {
  const g = group();
  const [tube, frame] = [mat('#d9822f'), mat('#4a5f7a')];
  for (const s of [-1, 1]) {
    const m = mesh(new THREE.CapsuleGeometry(0.022, 0.2, 5, 12).rotateZ(Math.PI / 2), tube, 0, 0.02, s * 0.05);
    g.add(m, mesh(new THREE.SphereGeometry(0.022, 10, 8), tube, 0.125, 0.034, s * 0.035));
  }
  g.add(box(0.19, 0.012, 0.09, frame, 0, 0.022, 0), people([[0.06, 0.02, 0.02, '#c9463c'], [0.05, 0.02, -0.025, '#e8c23c'], [-0.05, 0.02, 0.0, '#3f8a5a']], { s: 0.62 }));
  for (const s of [-1, 1]) g.add(beam([0, 0.05, s * 0.05], [-0.03, 0.01, s * 0.17], 0.004, mat('#d9c39a'), 0.004, 4));
  return g;
}
const RAILS = railway(TRACK.map(([x, z]) => [x, RIM + 0.012, z]).map(([x, y, z]) => {
  const k = Math.min(1, 5.72 / Math.hypot(x, z));
  return [x * k, y, z * k];
}));
const riverLine = new THREE.CatmullRomCurve3(RIVER.filter(([x, z], i) => i % 4 === 0 && Math.hypot(x, z) < 5.5).map(([x, z]) => new THREE.Vector3(x, STREAM - 0.008, z)));

export default class GrandCanyon extends StagedWorld {
  static staticParts = ['island', 'watchtower', 'lodge', 'skywalk', 'bridge', 'ranch'];
  constructor(scene) {
    const free = (x, z) => toRail(x, z) > 0.22 && Math.hypot(x - TOWER[0] - 0.1, z - TOWER[1] + 0.1) > 0.5 && Math.hypot(x - LODGE[0], z - LODGE[1]) > 0.75 && Math.hypot(x - WALK.x + 0.6, z - WALK.z - 0.36) > 0.95 && Math.hypot(x, z) < 5.7;
    const forest = (x, z) => free(x, z) && level(x, z, 0.12) && fbm3(x * 0.6, 12, z * 0.6, 3) > -0.14;
    const pines = scatter(190, { seed: 132, radius: 5.7, size: [0.3, 0.52], y: (x, z) => land(x, z) - 0.02, ok: forest });
    const [px, pz] = [3.35, -0.75];
    const pole = group(px, land(px, pz), pz, mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.62, 7), mat('#e2ded2'), 0, 0.31, 0));
    const banner = flag(0.24, 0.135, stars);
    banner.position.set(0.006, 0.54, 0);
    pole.add(banner);
    const cars = [locomotive('#2c3f4a'), carriage('#2f5d57', pane, { roof: '#c9c2b0', stripe: '#d9b04a' }), carriage('#7c3a2f', pane, { roof: '#c9c2b0', stripe: '#d9b04a' })];
    super(scene, getWorld('grandcanyon').stages, {
      island: islandBase({ seed: 131, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8a6a56', soil: '#a0603f', moss: '#8d7a4c' }),
      ground: ground(),
      river: river(),
      rapids: rapids(),
      sage: group(0, 0, 0, bushes(260, 133, (x, z) => { const y = land(x, z); return free(x, z) && ((y > 0.54 && y < 0.7) || level(x, z)); }, ['#8f9a72', '#7f8c5c', '#a3a57c'], [0.05, 0.12])),
      willows: bushes(70, 134, (x, z) => { const d = toRiver(x, z); return d > 0.2 && d < 0.34 && Math.hypot(x, z) < 5.4; }, ['#6f8f3f', '#82a04a', '#5d7f38'], [0.07, 0.13]),
      meadow: grass(roundOutline(131), { seed: 135, count: 1300, height: 0.07, colors: ['#b8a565', '#a39455', '#8f8d50', '#c7b579'], heightAt: (x, z) => land(x, z) - 0.01, avoid: (x, z) => !(free(x, z) && level(x, z, 0.02)) }),
      pines: firs(pines, { seed: 136, colors: ['#46603a', '#3c5534', '#557042', '#5f7748'] }),
      trail: trail(),
      watchtower: watchtower(),
      bridge: bridge(),
      ranch: ranch(),
      railway: RAILS.track,
      lodge: lodge(),
      train: group(0, 0, 0, ...cars, smoke([[0, 0, 0]], { size: 0.32, count: 10, opacity: 0.24 })),
      mules: group(0, 0, 0, ...['#6b4a34', '#8a6a4e', '#54402f', '#7b5b41'].map((c, i) => group(0, 0, 0, horse(0.5, c, { load: ['#b9473a', '#d9a441', '#3f6a8a', '#e6dcc4'][i] }), ...(i < 3 ? [people([[0, 0.115, 0, ['#c9584a', '#e8dfc8', '#4f7a5a'][i]]], { s: 0.62, hats: true })] : [])))),
      rafts: group(0, 0, 0, raft(), raft(), raft()),
      skywalk: skywalk(),
      flag: pole,
      condors: birds(5, [0.2, 2.9, 0.4], { color: '#2a2522', size: 0.95 }),
      visitors: people([[3.0, -0.95, '#c9584a'], [2.75, -1.25, '#3f6a8a'], [3.15, -1.1, '#d9a441'], [2.2, -2.45, '#ece4d3'], [2.3, -2.1, '#4f7a5a'], [WALK.x - 1.2, WALK.z + 0.3, '#c9584a'], [WALK.x - 1.25, WALK.z + 0.1, '#d9a441']].map(([x, z, c]) => [x, land(x, z), z, c])),
      complete: lampposts([[3.0, -1.35], [3.3, -0.3], [2.1, -2.75], [4.55, -0.6], [3.35, -1.75], [WALK.x - 1.1, WALK.z - 0.2], [WALK.x - 0.6, WALK.z + 1.15]].map(([x, z]) => [x, land(x, z) - 0.01, z, 0.26]), lamp, { color: '#4d3c2c' }),
    });
    for (const m of [...cars, ...this.parts.rafts.children]) mergeStatic(m);
    for (const m of this.parts.mules.children) mergeStatic(m.children[0]);
    this.banner = banner;
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    light(lamp, night, '#ffd48a', 1.3);
    light(pane, night, '#ffb45c', 1);
    flame.emissive.set('#ff7a1e');
    flame.emissiveIntensity = night ? 1.8 + Math.sin(time * 9) * 0.3 : 0.5;
    // 大地が少しずつ持ち上がり、川に刻まれて谷が深くなる
    const up = 0.13 + 0.87 * growth(minutes, 5, 300);
    this.parts.ground.scale.y = up;
    this.parts.ground.position.y = 0.05 * (1 - up);
    // 汽車は台地を行ったり来たりする
    const { train } = this.parts;
    const L = RAILS.curve.getLength();
    const t = 0.2 + 0.8 * ((time * 0.018 + 0.42) % 1);
    [0, 0.68, 1.18].forEach((back, i) => {
      const u = t - back / L;
      train.children[i].visible = u > 0.01 && t < 0.965;
      follow(train.children[i], RAILS.curve, u);
      train.children[i].position.y += 0.026;
    });
    const steam = train.children[3];
    steam.position.copy(train.children[0].position).add(new THREE.Vector3(0, 0.24, 0));
    steam.visible = train.children[0].visible;
    rise(steam, time * 3);
    this.parts.mules.children.forEach((m, i) => {
      const go = (time * 0.012 + 0.35 - i * 0.055 + 1) % 1;
      follow(m, trailLine, go);
    });
    this.parts.rafts.children.forEach((b, i) => {
      const go = (time * 0.016 + 0.35 + i * 0.21) % 1;
      follow(b, riverLine, go);
      b.position.y += Math.sin(time * 2.2 + i * 2) * 0.008;
      b.rotation.z += Math.sin(time * 1.9 + i) * 0.05;
      b.scale.setScalar(smooth(0, 0.04, go) * smooth(1, 0.96, go) + 0.001);
    });
    wave(this.banner, time);
    flock(this.parts.condors, time * 0.55);
  }
}
