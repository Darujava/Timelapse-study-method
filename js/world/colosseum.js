// コロッセオ：半ばくずれた円形闘技場と、凱旋門、聖なる道の遺跡
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, noise3, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, cypresses, scatter, trees, v2 } from './monument-kit.js';
import { birds, flock, people, place, terrain, unit } from './scenery-kit.js';
import { flutedGeometry, glow, lampposts, light, oval, pack, raw, ribbon, slab, windows } from './europe-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#7d8a4a', '#5f7039'];
const travertine = () => mat('#c2a477', { surface: 'stone' });
const pale = () => mat('#d3bc92', { surface: 'stone' });
const brick = () => mat('#a9744f', { surface: 'stone' });
const shade = () => mat('#a58a63', { surface: 'stone' });
const lamp = glow('#e8dfc8', 0.6);
const inside = glow('#4c3a2a', 0.9); // アーチの奥
const G = 0.22;
const C = [-0.55, -0.7]; // 闘技場のまんなか
const [A, B] = [2.75, 2.3]; // 外側の楕円
const BAYS = 64;
const TIER = [0.62, 0.6, 0.6, 0.58]; // 各階の高さ
const floorOf = (k) => TIER.slice(0, k).reduce((a, b) => a + b, 0.05);
// 高い外壁が残るのは、奥から右の手前まで。手前の左側はくずれて、内側の壁が見える
const TALL = [34, 73];

const land = (x, z) => G + Math.max(0, fbm3(x * 0.5, 4, z * 0.5, 3)) * 0.35 * smooth(3.4, 5, Math.hypot(x - C[0], z - C[1]));
function ground() {
  const [a, b, dust] = [...SOIL, '#c2a878'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8);
    const d = Math.hypot((x - C[0]) / A, (z - C[1]) / B);
    c.lerp(dust, smooth(1.42, 1.18, d + fbm3(x, 2, z, 3) * 0.2) * 0.9);
  }, { seed: 81, base: SOIL });
}

// 楕円の上の点と、外向きの角度。grow：外へ広げる長さ
function on(i, grow = 0, bays = BAYS) {
  const t = (i / bays) * Math.PI * 2;
  const [a, b] = [A + grow, B + grow];
  const [x, z] = [Math.cos(t) * a, Math.sin(t) * b];
  return { x, z, turn: Math.atan2(Math.cos(t) * b, Math.sin(t) * a) };
}
// 1階ぶんの、アーチの並ぶ壁
const bayWidth = (i, grow) => {
  const [p, q] = [on(i, grow), on(i + 1, grow)];
  return Math.hypot(p.x - q.x, p.z - q.z);
};
const bayShape = (() => {
  // 幅1、高さ1の壁にアーチの穴
  const shape = new THREE.Shape([v2(-0.5, 0), v2(0.5, 0), v2(0.5, 1), v2(-0.5, 1)]);
  const hole = [v2(-0.3, 0.1), v2(-0.3, 0.52)];
  for (let i = 1; i <= 8; i++) hole.push(v2(-0.3 * Math.cos((i / 8) * Math.PI), 0.52 + 0.24 * Math.sin((i / 8) * Math.PI)));
  hole.push(v2(0.3, 0.1));
  shape.holes.push(new THREE.Shape(hole));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.translate(0, 0, -1);
  return geo;
})();
const drum = new THREE.CylinderGeometry(1, 1, 1, 10);

function arcade(from, to, k, grow, material, { thick = 0.16, columns = true } = {}) {
  const g = group(C[0], G, C[1]);
  const [walls, posts, caps, ledges, steps, dark] = [[], [], [], [], [], []];
  const [y, h] = [floorOf(k), TIER[k]];
  for (let i = from; i < to; i++) {
    const mid = on(i + 0.5, grow);
    const w = bayWidth(i, grow) * 1.02;
    const r = [0, mid.turn, 0];
    walls.push({ position: [mid.x, y, mid.z], rotation: r, scale: [w, h, thick] });
    ledges.push({ position: [mid.x, y + h - 0.035, mid.z], rotation: r, scale: [w * 1.03, 0.055, 0.12] });
    steps.push({ position: [mid.x, y + 0.03, mid.z], rotation: r, scale: [w * 1.03, 0.05, 0.075] });
    dark.push({ position: [mid.x - Math.sin(mid.turn) * (thick + 0.16), y + h * 0.45, mid.z - Math.cos(mid.turn) * (thick + 0.16)], rotation: r, scale: [w * 1.05, h * 0.9, 0.02] });
  }
  for (let i = from; i <= to; i++) {
    const p = on(i, grow + 0.012);
    posts.push({ position: [p.x, y + h * 0.48, p.z], scale: [0.032, h * 0.84, 0.032] });
    caps.push({ position: [p.x, y + h * 0.885, p.z], rotation: [0, p.turn, 0], scale: [0.09, 0.035, 0.09] });
  }
  g.add(instanced(bayShape, material, walls), instanced(unit, pale(), ledges), instanced(unit, pale(), steps), instanced(unit, inside, dark));
  if (columns) g.add(instanced(drum, pale(), posts), instanced(unit, pale(), caps));
  return g;
}
// いちばん上の、小さな四角い窓のある壁
function attic(from, to) {
  const g = group(C[0], G, C[1]);
  const [walls, pilasters, ledges, brackets] = [[], [], [], []];
  const holes = [];
  const [y, h] = [floorOf(3), TIER[3]];
  for (let i = from; i < to; i++) {
    const p = on(i + 0.5, 0);
    const w = bayWidth(i, 0) * 1.02;
    const r = [0, p.turn, 0];
    const back = (d) => [p.x - Math.sin(p.turn) * d, p.z - Math.cos(p.turn) * d];
    const [bx, bz] = back(0.08);
    walls.push({ position: [bx, y + h / 2, bz], rotation: r, scale: [w, h, 0.16] });
    ledges.push({ position: [p.x, y + h + 0.01, p.z], rotation: r, scale: [w * 1.03, 0.06, 0.13] });
    if (i % 2) holes.push([p.x, y + h * 0.3, p.z, p.turn, 0.075, 0.09]);
    for (const u of [-0.3, 0, 0.3]) {
      const [cx, cz] = [Math.cos(p.turn) * u * w, -Math.sin(p.turn) * u * w];
      brackets.push({ position: [p.x + cx, y + h * 0.72, p.z + cz], rotation: r, scale: [0.028, 0.04, 0.08] });
    }
  }
  for (let i = from; i <= to; i++) {
    const p = on(i, 0.008);
    pilasters.push({ position: [p.x, y + h * 0.48, p.z], rotation: [0, p.turn, 0], scale: [0.055, h * 0.94, 0.035] });
  }
  g.add(instanced(unit, travertine(), walls), instanced(unit, pale(), [...pilasters, ...ledges, ...brackets]), windows(holes, { pane: inside, kind: 'square' }));
  return g;
}
// 外壁の切れ目を支える、斜めの補強壁（19世紀の修復）
function buttress(i, dir) {
  const p = on(i, 0);
  const g = place(group(), C[0] + p.x, G, C[1] + p.z, p.turn);
  const top = floorOf(3) + TIER[3];
  const wide = 0.95;
  const shape = new THREE.Shape([v2(0, 0), v2(wide * dir, 0), v2(wide * dir * 0.82, floorOf(1)), v2(wide * dir * 0.52, floorOf(2)), v2(wide * dir * 0.24, floorOf(3)), v2(0, top)]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
  geo.translate(0, 0, -0.22);
  g.add(mesh(geo, brick()));
  return g;
}

// ---- 客席と闘技場 ----
// すり鉢の客席。段ごとに、くずれた所は低くなる
function cavea() {
  const g = group(C[0], G, C[1]);
  const pos = [];
  const N = 150;
  const RINGS = 20;
  const at = (i, j, riser) => {
    const t = (i / N) * Math.PI * 2;
    const k = j / RINGS;
    const s = 0.52 + k * 0.33;
    const bay = (i / N) * BAYS + (i / N < 0.35 ? BAYS : 0);
    const tall = smooth(TALL[0] - 4, TALL[0] + 3, bay) * smooth(TALL[1] + 1, TALL[1] - 5, bay);
    const ruin = noise3(Math.cos(t) * 3.2, k * 2.4, Math.sin(t) * 3.2 + 3) * 0.16 + noise3(Math.cos(t) * 9, k * 7, Math.sin(t) * 9) * 0.07;
    const high = 0.36 + (k - (riser ? 1 / RINGS : 0)) * (1.05 + tall * 0.55) + Math.min(0, ruin) * smooth(0.12, 0.4, k) * 1.5;
    return [Math.cos(t) * A * s, Math.max(0.3, high), Math.sin(t) * B * s];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < RINGS; j++) {
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1, true), at(i, j + 1, true)];
    const [e, f] = [at(i + 1, j + 1), at(i, j + 1)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...d, ...c, ...e, ...d, ...e, ...f);
  }
  g.add(raw(pos, mat('#bd9b70', { surface: 'stone' })));
  // 客席の下から上がる通路の壁
  const ribs = [];
  for (let i = 0; i < BAYS; i += 2) {
    const p = on(i, -0.72);
    ribs.push({ position: [p.x, 0.62, p.z], rotation: [0, p.turn, 0], scale: [0.05, 1.15 + noise3(i * 0.7, 1, 2) * 0.35, 0.5] });
  }
  g.add(instanced(unit, brick(), ribs));
  // 闘技場を囲む壁
  const wall = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const [x, z] = [Math.cos(t) * A * 0.515, Math.sin(t) * B * 0.515];
    wall.push({ position: [x, 0.2, z], rotation: [0, Math.atan2(Math.cos(t) * B, Math.sin(t) * A), 0], scale: [0.128, 0.42, 0.04] });
  }
  g.add(instanced(unit, pale(), wall));
  return g;
}
// 床の下の迷路（ヒポゲウム）と、半分だけ戻した床
function arena() {
  const g = group(C[0], G, C[1]);
  g.add(slab(oval(A * 0.51, B * 0.51, 60), 0.05, mat('#8d6f4c', { surface: 'soil' }), -0.02));
  const walls = [];
  const inOval = (x, z, k) => (x / (A * k)) ** 2 + (z / (B * k)) ** 2 < 1;
  for (let r = -4; r <= 4; r++) {
    const z = r * 0.235;
    for (let x = -1.35; x < 0.45; x += 0.11) if (inOval(x, z, 0.47) && noise3(x * 5, r, 4) > -0.55) walls.push({ position: [x, 0.13 + noise3(x * 3, r * 2, 1) * 0.04, z], scale: [0.112, 0.24, 0.045] });
  }
  for (let x = -1.2; x < 0.45; x += 0.3) for (let r = -4; r < 4; r++) if ((Math.round(x * 10) + r) % 3 && inOval(x, r * 0.235 + 0.12, 0.44)) walls.push({ position: [x, 0.11, r * 0.235 + 0.118], scale: [0.04, 0.18, 0.2] });
  g.add(instanced(unit, brick(), walls));
  // 砂をまいた床
  const floor = oval(A * 0.5, B * 0.5, 72).filter(([x]) => x > 0.42);
  floor.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
  const edge = Math.sqrt(1 - (0.42 / (A * 0.5)) ** 2) * B * 0.5;
  g.add(slab([[0.42, -edge], ...floor, [0.42, edge]], 0.05, mat('#d9bd8b', { surface: 'sand' }), 0.24));
  return g;
}
function gladiators() {
  const g = group();
  const [x, z] = [C[0] + 0.85, C[1]];
  const y = G + 0.29;
  g.add(people([[x - 0.1, y, z + 0.1, '#a83a2e'], [x + 0.12, y, z - 0.08, '#3f5f8a'], [x + 0.2, y, z + 0.5, '#d8c8a8']], { s: 0.95 }));
  const gear = [];
  for (const [px, pz, s] of [[x - 0.1, z + 0.1, 1], [x + 0.12, z - 0.08, -1]]) gear.push({ position: [px + s * 0.045, y + 0.085, pz - s * 0.03], rotation: [0, s * 0.8, 0], scale: [0.012, 0.075, 0.06] }, { position: [px + s * 0.02, y + 0.13, pz + 0.045], rotation: [0.5, 0, s * 0.8], scale: [0.007, 0.13, 0.007] });
  g.add(instanced(unit, mat('#c79a3f', { metalness: 0.6, roughness: 0.4 }), gear));
  return g;
}

// ---- コンスタンティヌスの凱旋門 ----
function triumphal() {
  const g = place(group(), 1.7, G, 3.82, 0.54);
  const [w, h, d] = [1.7, 1.02, 0.62];
  const shape = new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(w / 2, h), v2(-w / 2, h)]);
  const arch = (x, aw, ah) => {
    const pts = [v2(x - aw / 2, 0.001), v2(x - aw / 2, ah - aw / 2)];
    for (let i = 1; i <= 12; i++) pts.push(v2(x - (aw / 2) * Math.cos((i / 12) * Math.PI), ah - aw / 2 + (aw / 2) * Math.sin((i / 12) * Math.PI)));
    pts.push(v2(x + aw / 2, 0.001));
    return new THREE.Shape(pts);
  };
  shape.holes.push(arch(0, 0.44, 0.8), arch(-0.56, 0.24, 0.52), arch(0.56, 0.24, 0.52));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  g.add(mesh(geo, pale()), box(w + 0.12, 0.06, d + 0.16, pale(), 0, h, 0), box(w, 0.36, d - 0.04, pale(), 0, h + 0.06, 0), box(w + 0.09, 0.05, d + 0.08, travertine(), 0, h + 0.41, 0));
  for (const s of [-1, 1]) {
    g.add(box(0.62, 0.24, 0.02, mat('#b9a27a', { surface: 'stone' }), 0, h + 0.12, s * (d / 2 - 0.015)));
    for (const x of [-0.78, -0.36, 0.36, 0.78]) {
      g.add(box(0.13, 0.18, 0.14, pale(), x, 0, s * (d / 2 + 0.06)), mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.72, 14), mat('#c99a5c', { surface: 'stone' }), x, 0.54, s * (d / 2 + 0.07)), box(0.11, 0.07, 0.11, pale(), x, 0.9, s * (d / 2 + 0.07)), box(0.13, 0.08, 0.13, pale(), x, h, s * (d / 2 + 0.09)));
      g.add(mesh(new THREE.CapsuleGeometry(0.036, 0.13, 4, 10), travertine(), x, h + 0.22, s * (d / 2 + 0.04)), mesh(new THREE.SphereGeometry(0.03, 10, 8), travertine(), x, h + 0.36, s * (d / 2 + 0.04)));
    }
    for (const x of [-0.56, 0.56]) for (const u of [-0.09, 0.09]) g.add(place(mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 24).rotateX(Math.PI / 2), travertine()), x + u, 0.72, s * (d / 2 + 0.006)));
  }
  return g;
}

// ---- 聖なる道と神殿の跡 ----
const ROAD = [[2.35, 4.95], [1.75, 3.9], [1.05, 2.75], [-0.7, 2.55], [-1.9, 3.3], [-2.5, 4.75]];
function road() {
  const g = group();
  g.add(ribbon(ROAD, 0.62, mat('#a79a84', { surface: 'stone' }), (x, z) => land(x, z) + 0.03));
  // 黒い玄武岩の敷石
  const line = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const r = rng(5);
  const stones = [];
  for (let i = 0; i < 64; i++) {
    const p = line.getPoint((i + 0.5) / 64);
    const d = line.getTangent((i + 0.5) / 64);
    for (let k = -2; k <= 2; k++) {
      const u = k * 0.115 + (r() - 0.5) * 0.03;
      const [x, z] = [p.x - d.z * u, p.z + d.x * u];
      stones.push({ position: [x, land(x, z) + 0.032, z], rotation: [0, Math.atan2(d.x, d.z) + (r() - 0.5) * 0.4, 0], scale: [0.092 + r() * 0.02, 0.016, 0.1 + r() * 0.03], color: ['#6f6a62', '#857d72', '#79736a'][k + 2 > 2 ? 1 : Math.floor(r() * 3)] });
    }
  }
  g.add(instanced(unit, mat('#fefefe', { surface: 'stone' }), stones));
  return g;
}
const flute = flutedGeometry(12, 0.86);
function ruins() {
  const g = group();
  // 基壇の上に残る柱と、梁の一部
  const base = place(group(), -3.35, land(-3.35, 2.75) - 0.02, 2.75, 0.32);
  base.add(box(1.7, 0.16, 0.95, travertine()), box(1.56, 0.08, 0.82, pale(), 0, 0.16, 0));
  const columns = [];
  const caps = [];
  const heights = [1.05, 1.05, 1.05, 0.5, 0.22, 1.05, 0.35, 0.7];
  [[-0.66, 0.32], [-0.27, 0.32], [0.12, 0.32], [0.5, 0.32], [0.66, 0], [-0.66, -0.3], [-0.1, -0.3], [0.5, -0.3]].forEach(([x, z], i) => {
    const h = heights[i];
    columns.push({ position: [x, 0.24, z], scale: [0.058, h, 0.058] });
    caps.push({ position: [x, 0.255, z], scale: [0.16, 0.04, 0.16] });
    if (h > 1) caps.push({ position: [x, 0.24 + h, z], scale: [0.15, 0.09, 0.15] });
  });
  base.add(instanced(flute, pale(), columns), instanced(unit, pale(), caps), box(0.98, 0.12, 0.15, pale(), -0.27, 1.335, 0.32), box(1.02, 0.045, 0.19, travertine(), -0.27, 1.455, 0.32));
  g.add(base);
  // 散らばる石材
  const r = rng(31);
  const blocks = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2;
    const d = 1.06 + r() * 0.3;
    const near = i < 22;
    const [x, z] = near ? [C[0] + Math.cos(a) * A * d, C[1] + Math.sin(a) * B * d] : [-3.4 + (r() - 0.5) * 2.4, 2.8 + (r() - 0.5) * 1.8];
    if (!near && Math.abs(x + 3.35) < 0.95 && Math.abs(z - 2.75) < 0.65) continue;
    if (Math.hypot(x, z) > 5.4) continue;
    const s = 0.05 + r() * 0.08;
    blocks.push({ position: [x, land(x, z) + s * 0.35, z], rotation: [r() * 0.3, r() * 6, r() * 0.3], scale: [s * 1.6, s, s] });
  }
  g.add(instanced(unit, travertine(), blocks));
  return g;
}
// 傘のように開いたローマの松
function pines(spots) {
  const r = rng(17);
  const trunks = [];
  const crowns = [];
  for (const [x, y, z, s] of spots) {
    trunks.push({ position: [x, y + s * 1.2, z], scale: [s * 0.62, s * 2.5, s * 0.62] });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996;
      const d = i ? s * (0.45 + 0.4 * ((i * 0.37) % 1)) : 0;
      crowns.push({ position: [x + Math.cos(a) * d, y + s * (2.62 - (d / s) * 0.2), z + Math.sin(a) * d], rotation: [0, r() * 6, 0], scale: [s * 0.62, s * 0.36, s * 0.62], color: ['#4c6a34', '#3f5c2d', '#587a3c'][i % 3] });
    }
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.07, 0.12, 1, 7), mat('#7a543c', { surface: 'bark' }), trunks), instanced(clumpGeometry('tree', 60), leafMat('tree'), crowns));
}

export default class Colosseum extends StagedWorld {
  static staticParts = ['island', 'road', 'arena', 'cavea', 'arch', 'ruins', 'attic', 'innerTier1', 'innerTier2', 'tier1', 'tier2', 'tier3'];
  constructor(scene) {
    const roadLine = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(40);
    const free = (x, z, gap = 0) => Math.hypot((x - C[0]) / (A + 0.42 + gap), (z - C[1]) / (B + 0.42 + gap)) > 1 && roadLine.every((p) => Math.hypot(p.x - x, p.z - z) > 0.42 + gap) && Math.hypot(x - 1.7, z - 3.82) > 1.0 + gap && !(Math.abs(x + 3.35) < 1.0 + gap && Math.abs(z - 2.75) < 0.75 + gap);
    const [t0, t1] = TALL;
    super(scene, getWorld('colosseum').stages, {
      island: islandBase({ seed: 81, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#9a8a70' }),
      ground: ground(),
      lawn: grass(roundOutline(81), { seed: 81, count: 1900, height: 0.085, heightAt: land, colors: ['#8f9650', '#7c8a42', '#a39a58', '#66803a'], avoid: (x, z) => !free(x, z) }),
      road: road(),
      arena: pack(arena()),
      innerTier1: arcade(0, BAYS, 0, -0.42, brick(), { columns: false }),
      pines: pines([[4.35, land(4.35, -1.9), -1.9, 0.46], [4.05, land(4.05, -3.1), -3.1, 0.5], [-4.65, land(-4.65, 1.3), 1.3, 0.46], [3.0, land(3, -4.2), -4.2, 0.44], [3.5, land(3.5, 3.1), 3.1, 0.42], [-0.7, land(-0.7, 4.6), 4.6, 0.42], [4.85, land(4.85, -0.85), -0.85, 0.38], [-4.9, land(-4.9, -1.4), -1.4, 0.44]]),
      cavea: pack(cavea()),
      innerTier2: arcade(0, BAYS, 1, -0.42, brick(), { columns: false }),
      tier1: arcade(t0, t1, 0, 0, travertine()),
      ruins: pack(ruins()),
      tier2: arcade(t0, t1, 1, 0, travertine()),
      arch: triumphal(),
      tier3: arcade(t0, t1, 2, 0, travertine()),
      cypresses: cypresses(scatter(26, { seed: 84, radius: 5.4, size: [0.42, 0.62], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => free(x, z, 0.15) })),
      attic: pack(group(0, 0, 0, attic(t0, t1), buttress(t0, 1), buttress(t1, -1))),
      gladiators: gladiators(),
      flowers: group(0, 0, 0, trees(scatter(12, { seed: 87, radius: 5.3, size: [0.2, 0.3], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => free(x, z, 0.1) }), { seed: 6, colors: ['#8d9a6a', '#7d8c5c', '#99a676'] }), instanced(clumpGeometry('blossom', 30), leafMat('blossom'), scatter(70, { seed: 88, radius: 5.4, size: [0.05, 0.08], y: (x, z) => land(x, z) + 0.05, ok: (x, z) => free(x, z, 0) }).map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, 0], color: ['#d8432e', '#e25a3a', '#c93a2c', '#f2e6d0'][i % 4] })))),
      visitors: people([[1.5, land(1.5, 3.3) + 0.04, 3.3, '#c8452e'], [1.35, land(1.35, 3.2) + 0.04, 3.2, '#3f6f9a'], [0.6, land(0.6, 2.65) + 0.04, 2.65, '#e0b04a'], [-0.2, land(-0.2, 2.55) + 0.04, 2.55, '#e8e2d2'], [-0.35, land(-0.35, 2.62) + 0.04, 2.62, '#7d4a7a'], [-1.5, land(-1.5, 3.0) + 0.04, 3.0, '#4f7a4a'], [-2.1, land(-2.1, 3.7) + 0.04, 3.7, '#c8452e'], [2.0, land(2.0, 4.35) + 0.04, 4.35, '#3f6f9a'], [2.75, land(2.75, 1.6) + 0.04, 1.6, '#e0b04a'], [2.6, land(2.6, 1.9) + 0.04, 1.9, '#e8e2d2'], [-2.6, land(-2.6, 1.7) + 0.04, 1.7, '#7d4a7a'], [0.7, land(0.7, 2.1) + 0.04, 2.1, '#4f7a4a'], [3.1, land(3.1, 0.6) + 0.04, 0.6, '#c8452e']], { s: 0.85 }),
      lamps: lampposts([[2.45, 4.3], [0.95, 3.15], [0.2, 2.2], [-1.0, 3.1], [-2.55, 3.9]].map(([x, z]) => [x, land(x, z), z, 0.36]).concat([4, 24, 30, 60].map((i) => { const p = on(i, 0.35); return [C[0] + p.x, G, C[1] + p.z, 0.36]; })), lamp),
      complete: group(0, 0, 0, birds(10, [C[0], 3.6, C[1]], { color: '#5a534a' }), rocks()),
    });
  }

  tick(minutes, time) {
    const lit = ambience.night && minutes >= this.unlockedAt('lamps');
    light(lamp, lit, '#ffdf9f', 1);
    // 完成すると、夜はアーチの奥が金色に光る
    light(inside, minutes >= 600 && ambience.night, '#ff9b3a', 1.15);
    flock(this.parts.complete.children[0], time);
  }
}

function rocks() {
  return instanced(rockGeometry(42, 3), rockMat(), scatter(14, { seed: 89, radius: 5.5, size: [0.06, 0.14], y: (x, z) => land(x, z), ok: (x, z) => Math.hypot((x - C[0]) / 3.4, (z - C[1]) / 3) > 1 }).map(([x, y, z, s], i) => ({ position: [x, y, z], scale: s, rotation: [i, i * 2, i * 3], color: '#b09a78' })));
}
