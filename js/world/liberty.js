// ニューヨーク：港の小島に立ち、たいまつをかかげる自由の女神
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, noise3, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, trees } from './monument-kit.js';
import { birds, burst, fireworks, flock, hull, lake, people, place, terrain, unit, windowWall } from './scenery-kit.js';
import { glow, lampposts, light, oval, prism, ribbon, sailboat, slab, wallRow, windows } from './europe-kit.js';
import { drape, face, flag, skin, sleeve, stars, wave } from './america-kit.js';
import { surfaceMaterial } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#64833c', '#4b6a30'];
const SEA = 0.13;
const TURN = Math.PI / 4; // 像の向き
const ISLE = [0.55, 0.55];
const LAWN = 0.27;
const lit = { value: 0 };
const lamp = glow('#e6dfcd');
const flame = glow('#e0a93c', 0.3);
const pane = glow('#3d4850', 0.3);
const COPPER = ['#9fcdb8', '#5d9684'];
// 像の銅。夜は下から照らされて、うっすら光る
const bronzes = new Map();
function patina(color) {
  if (!bronzes.has(color)) bronzes.set(color, surfaceMaterial('plain', color ? { color } : { color: '#ffffff', vertexColors: true }));
  return bronzes.get(color);
}
const cast = (m) => {
  m.material = patina('');
  return m;
};
const granite = () => mat('#cdbd9f', { surface: 'stone' });
const granite2 = () => mat('#b3a184', { surface: 'stone' });
const rough = () => mat('#a8967a', { surface: 'rock' });

// ---- 港 ----
const capsule = (x, z, ax, az, bx, bz, r) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return r - Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
};
const isle = (x, z) => {
  // 像の向き（v）に少し長い小島
  const [u, v] = [((x - ISLE[0]) - (z - ISLE[1])) * Math.SQRT1_2, ((x - ISLE[0]) + (z - ISLE[1])) * Math.SQRT1_2];
  return 2.5 - Math.hypot(u, v * 0.92);
};
const shore = (x, z) => Math.max(Math.hypot(x, z) - 5.25 + fbm3(x * 0.6, 4, z * 0.6, 3) * 0.6, isle(x, z), capsule(x, z, -4.9, -1.6, -1.6, -4.9, 1.05));
const land = (x, z) => LAWN - smooth(0.06, -0.12, shore(x, z)) * 0.62;
const ground = () => {
  const [a, b, bed, sand] = [...SOIL, '#4a7478', '#a3957a'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z) => {
    const s = shore(x, z);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8).lerp(sand, smooth(0.16, 0.04, s)).lerp(bed, smooth(-0.05, -0.2, s));
  }, { seed: 121, base: SOIL });
};
const onIsle = (a, r) => [ISLE[0] + Math.cos(a) * r, ISLE[1] + Math.sin(a) * r];
const isleEdge = (a) => {
  // 小島のふちまでの距離
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return 2.5 / Math.hypot((c - s) * Math.SQRT1_2, (c + s) * Math.SQRT1_2 * 0.92);
};
function seawall() {
  const stones = [];
  for (let i = 0; i < 150; i++) {
    const a = (i / 150) * Math.PI * 2;
    const [x, z] = onIsle(a, isleEdge(a) + 0.03);
    for (const k of [0, 1]) stones.push({ position: [x, 0.105 + k * 0.1, z], rotation: [0, -a + noise3(i, k, 0) * 0.08, 0], scale: [0.11, 0.095, 0.108], color: ['#ffffff', '#e9dfd0', '#d5c8b4'][(i + k * 2) % 3] });
  }
  return instanced(unit, mat('#ab9d86', { surface: 'stone' }), stones);
}
function promenade() {
  const g = group();
  const loop = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return onIsle(a, isleEdge(a) - 0.24);
  });
  const paving = mat('#b9a893', { surface: 'stone' });
  g.add(ribbon(loop, 0.26, paving, LAWN + 0.022, { steps: 140 }));
  // 正面の広場へまっすぐのびる道
  const [d, e] = [Math.SQRT1_2, Math.SQRT1_2];
  g.add(ribbon([[ISLE[0] + d * 1.2, ISLE[1] + e * 1.2], [ISLE[0] + d * 2.5, ISLE[1] + e * 2.5]], 0.5, mat('#c4b49d', { surface: 'stone' }), LAWN + 0.034, { curve: false }));
  const rail = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const [x, z] = onIsle(a, isleEdge(a) - 0.06);
    rail.push({ position: [x, LAWN + 0.05, z], scale: [0.01, 0.1, 0.01] }, { position: [x, LAWN + 0.098, z], rotation: [0, -a, 0], scale: [0.01, 0.01, 0.175] });
  }
  g.add(instanced(unit, mat('#4c5552'), rail));
  return g;
}
const lamps = () => lampposts(Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + 0.55;
  const [x, z] = onIsle(a, isleEdge(a) - 0.42);
  return [x, LAWN, z, 0.32];
}), lamp);

// ---- 星形の要塞と台座 ----
const FORT = 0.42;
const starPoints = (out, inner) => Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 + Math.PI / 4 + Math.PI / 11 * 0;
  const r = i % 2 ? inner : out;
  return [ISLE[0] + Math.cos(a) * r, ISLE[1] + Math.sin(a) * r];
});
function fort() {
  const g = group();
  g.add(slab(starPoints(1.52, 1.12), FORT, rough(), LAWN - 0.05), slab(starPoints(1.56, 1.15), 0.045, granite(), LAWN + FORT - 0.05), slab(starPoints(1.44, 1.06), 0.02, mat('#6d8a45', { surface: 'grass' }), LAWN + FORT - 0.017));
  // 砲門
  const holes = [];
  const pts = starPoints(1.52, 1.12);
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const turn = Math.atan2(q[0] - p[0], q[1] - p[1]) - Math.PI / 2;
    for (const t of [0.35, 0.65]) holes.push([p[0] + (q[0] - p[0]) * t, LAWN + 0.13, p[1] + (q[1] - p[1]) * t, turn, 0.055, 0.12]);
  });
  g.add(windows(holes, { pane: mat('#3a352e'), frame: granite2(), kind: 'round', deep: 0.03 }));
  // 正面の入口と階段
  const steps = Array.from({ length: 9 }, (_, i) => ({ position: [0, LAWN + ((i + 1) * 0.041) / 2, 1.62 - i * 0.045], scale: [0.62, (i + 1) * 0.041, 0.047] }));
  g.add(place(group(0, 0, 0, instanced(unit, granite(), steps), box(0.09, 0.42, 0.46, granite2(), -0.36, LAWN, 1.42), box(0.09, 0.42, 0.46, granite2(), 0.36, LAWN, 1.42)), ISLE[0], 0, ISLE[1], TURN));
  return g;
}
const BASE = LAWN + FORT; // 台座の下
const TOP = 1.42; // 台座の高さ
const onStatue = (y, ...children) => place(group(0, 0, 0, ...children), ISLE[0], y, ISLE[1], TURN);
const four = (r1, r2, h, material, y) => prism(r1 * Math.SQRT2, r2 * Math.SQRT2, h, 4, material, y);
function pedestalLow() {
  const g = onStatue(BASE);
  g.add(four(0.76, 0.86, 0.12, granite2(), 0), four(0.66, 0.74, 0.16, granite(), 0.12));
  for (let k = 0; k < 2; k++) g.add(four(0.6 - k * 0.03, 0.62 - k * 0.03, 0.09, k ? granite() : granite2(), 0.28 + k * 0.09));
  // 四方の扉と、州の紋章の盾
  const shields = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < 9; i++) {
    const a = (s * Math.PI) / 2;
    const u = (i - 4) * 0.125;
    shields.push({ position: [u * Math.cos(a) + 0.605 * Math.sin(a), 0.33, -u * Math.sin(a) + 0.605 * Math.cos(a)], rotation: [Math.PI / 2, 0, -a], scale: [0.036, 0.02, 0.036] });
  }
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 14), granite2(), shields.map((s) => ({ ...s, rotation: [Math.PI / 2, 0, 0], scale: [0.036, 0.036, 0.036] }))));
  g.add(windows(wallRow({ y: 0.02, w: 1.6, d: 1.6 }, { step: 1, width: 0.16, height: 0.24, out: -0.06, margin: 0.1 }).filter((_, i) => i % 1 === 0).slice(0, 4), { pane: mat('#4a4033'), frame: granite(), kind: 'square', deep: 0.1 }));
  return g;
}
function pedestalHigh() {
  const g = onStatue(BASE + 0.46);
  const h = TOP - 0.46;
  g.add(four(0.44, 0.54, h * 0.82, granite(), 0));
  // 角の荒い積み石
  const blocks = [];
  for (let k = 0; k < 9; k++) for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const y = 0.04 + k * 0.083;
    const r = 0.54 - (y / (h * 0.82)) * 0.1;
    blocks.push({ position: [x * (r - 0.045), y, z * (r - 0.045)], scale: [0.115, 0.066, 0.115], color: k % 2 ? '#ffffff' : '#e6dccb' });
  }
  g.add(instanced(unit, granite2(), blocks));
  // 柱の並ぶバルコニー
  for (let s = 0; s < 4; s++) {
    const side = place(group(), 0, 0, 0, (s * Math.PI) / 2);
    side.add(box(0.62, 0.34, 0.02, mat('#6f6350'), 0, 0.33, 0.478));
    for (let i = 0; i < 4; i++) side.add(box(0.052, 0.34, 0.06, granite(), -0.24 + i * 0.16, 0.33, 0.495));
    side.add(box(0.7, 0.05, 0.1, granite2(), 0, 0.285, 0.5), box(0.7, 0.055, 0.09, granite(), 0, 0.665, 0.485));
    for (let i = 0; i < 3; i++) side.add(box(0.062, 0.1, 0.02, pane, -0.16 + i * 0.16, 0.12, 0.532));
    g.add(side);
  }
  const y = h * 0.82;
  g.add(four(0.5, 0.45, 0.055, granite2(), y), four(0.55, 0.52, 0.035, granite(), y + 0.055), four(0.42, 0.42, h * 0.18 - 0.09, granite(), y + 0.09), four(0.44, 0.44, 0.03, granite2(), h - 0.012));
  const rail = [];
  for (let s = 0; s < 4; s++) for (let i = -8; i <= 8; i++) {
    const a = (s * Math.PI) / 2;
    const u = i * 0.063;
    rail.push({ position: [u * Math.cos(a) + 0.53 * Math.sin(a), y + 0.12, -u * Math.sin(a) + 0.53 * Math.cos(a)], scale: [0.016, 0.07, 0.016] });
  }
  g.add(instanced(unit, granite2(), rail));
  for (let s = 0; s < 4; s++) g.add(place(group(0, 0, 0, box(1.08, 0.018, 0.03, granite(), 0, y + 0.152, 0.53)), 0, 0, 0, (s * Math.PI) / 2));
  return g;
}

// ---- 女神 ----（かかとから頭まで 1 の大きさで作り、SIZE 倍する。正面は +z）
const SIZE = 2.3;
const inStatue = (...children) => {
  const g = onStatue(BASE + TOP + 0.012, ...children);
  g.scale.setScalar(SIZE);
  return g;
};
function robe() {
  // 下は縦に落ちる深いひだ、上は左肩から右腰へ斜めに流れるひだ
  const lower = drape(
    [[0, 0.158, 0.142, 0, 0.0], [0.06, 0.152, 0.136], [0.2, 0.143, 0.127, 0.002, 0.004], [0.36, 0.14, 0.12, 0.004, 0.004], [0.5, 0.133, 0.11, 0.004, 0.0], [0.6, 0.124, 0.096, 0, 0.0], [0.7, 0.127, 0.092, 0, -0.002], [0.77, 0.118, 0.078, 0, -0.004], [0.815, 0.082, 0.056, 0, -0.004], [0.845, 0.038, 0.038, 0, 0]],
    COPPER,
    {
      seg: 200,
      rows: 96,
      deep: (t) => 0.07 * smooth(1, 0.88, t) * (1 - 0.25 * smooth(0.35, 0.6, t)),
      fold: (a, t) => {
        const front = Math.sin(a);
        const skirt = Math.sin(a * 15 + noise3(Math.cos(a) * 3, t * 2.5, front * 3) * 3.4) * 0.8 + noise3(Math.cos(a) * 9, t * 3, front * 9) * 0.5;
        const along = t * 0.845 * 0.86 + Math.cos(a) * 0.066 * (front > -0.2 ? 1 : -1);
        const sweep = Math.sin(along * 92 + noise3(Math.cos(a) * 1.6, t * 4, front * 1.6) * 2.2) * 0.62 + noise3(Math.cos(a) * 3, t * 9, front * 3) * 0.45;
        const mix = smooth(0.3, 0.44, t + Math.cos(a) * 0.09);
        return Math.max(-1, Math.min(1, skirt * (1 - mix) + sweep * mix));
      },
    },
  );
  // 前に落ちる外衣のふち
  const hem = [];
  for (let j = 0; j <= 12; j++) hem.push(Array.from({ length: 90 }, (_, i) => {
    const a = (i / 90) * Math.PI * 2;
    const y = 0.4 - Math.cos(a) * 0.1 + Math.sin(a * 9) * 0.008 - (j / 12) * 0.05;
    const f = Math.sin(a * 17 + 1.4) * 0.6;
    const k = 1.05 + 0.03 * Math.sin((j / 12) * Math.PI) + f * 0.03;
    return [0.003 + Math.cos(a) * 0.139 * k, y, Math.sin(a) * 0.118 * k, 0.55 + f * 0.45 - (j > 10 ? 0.3 : 0)];
  }));
  const feet = [-0.05, 0.065].map((x, i) => {
    const m = mesh(new THREE.SphereGeometry(1, 14, 10), patina('#6fa794'), x, 0.012, i ? 0.142 : 0.118);
    m.scale.set(0.024, 0.017, 0.045);
    return m;
  });
  return inStatue(box(0.31, 0.02, 0.3, patina('#6fa794'), 0, -0.012, 0), cast(lower), cast(skin(hem, COPPER)), ...feet);
}
function tabletArm() {
  const g = inStatue();
  g.add(cast(sleeve([[0.088, 0.765, 0, 0.052, 1.1], [0.142, 0.705, 0.012, 0.055, 1.1], [0.16, 0.62, 0.03, 0.05, 1.1], [0.158, 0.572, 0.065, 0.036]], COPPER, { deep: 0.12, folds: 4, seed: 2 })));
  g.add(cast(sleeve([[0.16, 0.585, 0.045, 0.03], [0.158, 0.572, 0.095, 0.023], [0.147, 0.572, 0.135, 0.019], [0.13, 0.576, 0.155, 0.02, 0.6]], COPPER, { deep: 0.0, rows: 16 })));
  // 独立の日が刻まれた銘板
  const slate = place(group(), 0.165, 0.665, 0.115, 0.42);
  slate.rotation.x = -0.2;
  slate.add(box(0.125, 0.205, 0.028, patina('#8dc0ac'), 0, -0.1, 0), box(0.103, 0.183, 0.006, patina('#76ab98'), 0, -0.089, 0.015));
  for (let i = 0; i < 3; i++) slate.add(box([0.06, 0.03, 0.07][i], 0.011, 0.004, patina('#4d8374'), 0, 0.03 - i * 0.035, 0.0195));
  g.add(slate);
  for (let i = 0; i < 4; i++) g.add(beam([0.105 + i * 0.013, 0.565, 0.15], [0.112 + i * 0.013, 0.6, 0.158], 0.006, patina('#86bba7'), 0.005, 6));
  return g;
}
function head() {
  const g = inStatue();
  g.add(cast(sleeve([[0, 0.8, -0.004, 0.044], [0, 0.835, 0, 0.034], [0, 0.875, 0.004, 0.035]], COPPER, { deep: 0.0, rows: 12 })));
  const f = place(cast(face(0.074, COPPER, { hair: 0.2 })), 0, 0.918, 0.008);
  g.add(f);
  // 後ろで結った髪
  const bun = mesh(new THREE.SphereGeometry(1, 16, 12), patina('#7db39f'), 0, 0.918, -0.062);
  bun.scale.set(0.034, 0.036, 0.034);
  g.add(bun);
  return g;
}
function crown() {
  const g = inStatue();
  const copper = patina('#93c5b0');
  const c = place(group(), 0, 0.957, 0.006);
  c.rotation.x = -0.14;
  c.add(lathe([[0.062, -0.012], [0.068, -0.012], [0.073, 0.02], [0.07, 0.024], [0.063, 0.02]], copper, 40));
  // 窓の並びと、7本の光
  const holes = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14 - 0.5) * 2.5;
    return { position: [Math.sin(a) * 0.0705, 0.003, Math.cos(a) * 0.0705], rotation: [0, a, 0], scale: [0.0085, 0.013, 0.004] };
  });
  c.add(instanced(unit, pane, holes));
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.75;
    const [x, y] = [Math.sin(a), Math.cos(a)];
    const ray = mesh(new THREE.ConeGeometry(0.0095, 0.125, 4), copper, x * 0.127, 0.022 + y * 0.075 + 0.012, 0.01 + y * 0.052);
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y * 0.82, y * 0.57).normalize());
    c.add(ray);
  }
  g.add(c);
  return g;
}
const HAND = [-0.165, 1.118, 0.03];
function torchArm() {
  const g = inStatue();
  g.add(cast(sleeve([[-0.078, 0.765, 0, 0.055, 1.1], [-0.118, 0.815, 0.002, 0.052, 1.1], [-0.142, 0.875, 0.008, 0.043], [-0.148, 0.905, 0.012, 0.034]], COPPER, { deep: 0.12, folds: 3, seed: 5 })));
  g.add(cast(sleeve([[-0.143, 0.885, 0.01, 0.028], [-0.155, 0.96, 0.018, 0.026], [-0.163, 1.05, 0.026, 0.021], [-0.165, 1.09, 0.029, 0.017], [-0.165, 1.112, 0.03, 0.021], [-0.165, 1.135, 0.031, 0.017]], COPPER, { deep: 0.0, rows: 22 })));
  for (let i = 0; i < 4; i++) g.add(beam([HAND[0] - 0.02, HAND[1] - 0.012 + i * 0.011, HAND[2] + 0.004], [HAND[0] + 0.012, HAND[1] - 0.012 + i * 0.011, HAND[2] + 0.022], 0.0062, patina('#86bba7'), 0.0055, 6));
  return g;
}
function torch() {
  const g = inStatue();
  const copper = patina('#7fb5a1');
  const t = place(group(), HAND[0], HAND[1], HAND[2]);
  t.add(lathe([[0.004, -0.075], [0.009, -0.07], [0.011, 0.03], [0.018, 0.05], [0.028, 0.062], [0.043, 0.068], [0.045, 0.076], [0.0, 0.076]], copper, 24));
  const rail = Array.from({ length: 18 }, (_, i) => ({ position: [Math.cos(i * 0.349) * 0.042, 0.086, Math.sin(i * 0.349) * 0.042], scale: [0.003, 0.02, 0.003] }));
  t.add(instanced(unit, copper, rail), mesh(new THREE.TorusGeometry(0.042, 0.0025, 5, 28).rotateX(Math.PI / 2), copper, 0, 0.097, 0), lathe([[0.02, 0.076], [0.024, 0.09], [0.027, 0.1]], copper, 18));
  // 金色の炎
  const rows = Array.from({ length: 17 }, (_, j) => {
    const v = 1 - j / 16;
    return Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2;
      const r = 0.031 * Math.sin(Math.min(1, (1 - v) * 1.25 + 0.03) * Math.PI * 0.62) * (1 + Math.sin(a * 5 + v * 7) * 0.13);
      return [Math.cos(a) * r + Math.sin(v * 5) * 0.004 * v, 0.095 + v * 0.085, Math.sin(a) * r, 1];
    });
  });
  const fire = skin(rows, ['#ffffff', '#ffffff']);
  fire.material = flame;
  t.add(fire);
  g.add(t);
  return g;
}

// ---- 島の建物と桟橋 ----
const PIER = 2.15; // 桟橋の向き（小島のまんなかから）
function pier() {
  const g = place(group(), ...[onIsle(PIER, isleEdge(PIER) + 0.42)].map(([x, z]) => [x, 0, z])[0], -PIER);
  const wood = mat('#8f7a62', { surface: 'wood' });
  g.add(box(1.05, 0.035, 0.26, wood, 0, 0.225, 0));
  const piles = [];
  for (let i = 0; i < 7; i++) for (const z of [-0.11, 0.11]) piles.push({ position: [-0.45 + i * 0.15, 0.12, z], scale: [0.026, 0.3, 0.026] });
  g.add(instanced(unit, mat('#5f5244', { surface: 'wood' }), piles));
  g.add(box(0.42, 0.13, 0.17, mat('#dcd6c6'), -0.12, 0.26, 0), place(prism(0.03, 0.2, 0.07, 4, mat('#5d8a78'), 0), -0.12, 0.39, 0));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.add(box(0.055, 0.06, 0.006, pane, -0.27 + i * 0.1, 0.3, s * 0.086));
  return g;
}
function museum() {
  // うしろの小さな建物：れんがの案内所
  const g = place(group(), ...[onIsle(3.93, 1.93)].map(([x, z]) => [x, LAWN, z])[0], TURN);
  g.add(box(0.7, 0.2, 0.34, mat('#a5694f', { surface: 'stone' }), 0, 0, 0), box(0.76, 0.03, 0.4, mat('#d9d1c0'), 0, 0.2, 0), box(0.66, 0.045, 0.3, mat('#5c7d45', { surface: 'grass' }), 0, 0.23, 0));
  g.add(windows(wallRow({ y: 0.06, w: 0.7, d: 0.34 }, { step: 0.1, width: 0.055, height: 0.09 }), { pane, frame: mat('#e2dac9'), kind: 'square', deep: 0.014 }));
  return g;
}
// ---- 摩天楼 ----
const TOWERS = [
  [-4.55, -1.75, 0.42, 1.5, '#a99b87'], [-4.05, -2.05, 0.36, 2.0, '#8fa3ad'], [-4.75, -2.35, 0.4, 1.25, '#b8a48e'], [-3.75, -2.45, 0.42, 1.55, '#7f93a0'], [-4.1, -2.95, 0.4, 2.35, '#c3b6a0'],
  [-2.75, -3.05, 0.4, 0, '#8fb0c0'], [-3.6, -3.6, 0.44, 1.75, '#94806c'], [-2.65, -3.55, 0.36, 1.75, '#b5b8b5'], [-3.0, -4.15, 0.42, 1.35, '#a5836c'], [-2.2, -4.0, 0.4, 1.35, '#6f8796'], [-2.45, -4.55, 0.4, 1.95, '#cfc6b4'], [-1.8, -4.6, 0.36, 1.05, '#a89a8c'],
];
function skyline() {
  const g = group();
  TOWERS.forEach(([x, z, w, h, color], i) => {
    const wall = windowWall(color, { glass: i % 2 ? '#4d6473' : '#4a5b66', bay: 0.055, floor: 0.065, frame: i % 3 ? 0.2 : 0.12, lit });
    const t = place(group(), x, LAWN - 0.03, z, TURN + (i % 3) * 0.02);
    t.scale.setScalar(0.8);
    if (!h) {
      // 角を落としながら細くなる、ガラスの塔
      const tower = new THREE.CylinderGeometry(0.2, 0.3, 2.55, 8).toNonIndexed();
      tower.rotateY(Math.PI / 8);
      tower.computeVertexNormals();
      t.add(mesh(tower, windowWall(color, { glass: '#5f8aa0', bay: 0.06, floor: 0.05, frame: 0.07, lit }), 0, 1.275, 0), mesh(new THREE.CylinderGeometry(0.004, 0.014, 0.55, 6), mat('#c9ced0'), 0, 2.82, 0), box(0.24, 0.02, 0.24, mat('#9aa4a8'), 0, 2.55, 0));
    } else if (i % 3 === 1) {
      // 段々に細くなる、昔ながらの摩天楼
      t.add(box(w * 1.1, h * 0.45, w, wall), box(w * 0.82, h * 0.35, w * 0.76, wall, 0, h * 0.45, 0), box(w * 0.55, h * 0.2, w * 0.5, wall, 0, h * 0.8, 0), prism(0.004, w * 0.32, 0.26, 4, mat('#7d9a8f'), h), mesh(new THREE.CylinderGeometry(0.004, 0.009, 0.3, 5), mat('#a9adb0'), 0, h + 0.36, 0));
      for (const [s, y] of [[1.12, 0.45], [0.84, 0.8]]) t.add(box(w * s, 0.02, w * s * 0.92, mat('#8c8272'), 0, h * y - 0.008, 0));
    } else {
      t.add(box(w, h, w * 0.85, wall), box(w * 1.03, 0.03, w * 0.88, mat('#8a8d8c'), 0, h - 0.012, 0), box(w * 0.4, 0.09, w * 0.35, mat('#7a7d7c'), 0, h + 0.018, 0));
      // 屋上の水の塔
      if (i % 2 === 0) t.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10), mat('#7b5a40', { surface: 'wood' }), w * 0.3, h + 0.09, w * 0.24), mesh(new THREE.ConeGeometry(0.04, 0.03, 10), mat('#5d4634'), w * 0.3, h + 0.14, w * 0.24));
    }
    g.add(t);
  });
  return g;
}

// ---- 船 ----
function ferry() {
  const g = group();
  const [white, deck] = [mat('#f1eee6'), mat('#2f5c86')];
  g.add(hull(1.0, 0.27, 0.12, deck), box(0.76, 0.075, 0.21, white, -0.02, 0.09, 0), box(0.8, 0.014, 0.24, mat('#d8d3c6'), -0.02, 0.164, 0), box(0.62, 0.07, 0.18, white, -0.02, 0.178, 0), box(0.66, 0.012, 0.21, mat('#d8d3c6'), -0.02, 0.248, 0), box(0.11, 0.06, 0.13, white, 0.22, 0.26, 0), mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.12, 12), mat('#c8443a'), -0.15, 0.31, 0));
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) g.add(box(0.036, 0.03, 0.006, pane, -0.35 + i * 0.06, 0.112, s * 0.106), ...(i > 0 && i < 10 ? [box(0.036, 0.028, 0.006, pane, -0.34 + i * 0.06, 0.2, s * 0.091)] : []));
  g.add(box(0.006, 0.026, 0.1, pane, 0.276, 0.278, 0));
  return g;
}
const FERRIES = [[0.55, 0.55, 3.5, 3.5, 0.045, 0.6], [0.55, 0.55, 3.35, 3.35, 0.045, 3.6]];
const YACHTS = [[3.6, -2.1, 0.5, 0.8, 0.07, 0], [-2.1, 3.5, 0.8, 0.5, 0.06, 2]];
function helicopter() {
  const g = group();
  const body = mesh(new THREE.SphereGeometry(1, 14, 10), mat('#c8443a'), 0, 0, 0);
  body.scale.set(0.1, 0.055, 0.052);
  const still = group(0, 0, 0, body, beam([-0.07, 0.015, 0], [-0.24, 0.03, 0], 0.018, mat('#c8443a'), 0.007, 8), box(0.012, 0.07, 0.006, mat('#ece9e2'), -0.24, 0.01, 0), box(0.012, 0.035, 0.012, mat('#4a4f52'), 0, 0.05, 0), box(0.045, 0.04, 0.09, mat('#2f3a42'), 0.055, -0.008, 0));
  for (const z of [-0.045, 0.045]) still.add(beam([-0.07, -0.075, z], [0.08, -0.075, z], 0.005, mat('#4a4f52'), 0.005, 5));
  mergeStatic(still);
  g.add(still, box(0.42, 0.004, 0.016, mat('#4a4f52'), 0, 0.085, 0));
  return g;
}

export default class StatueOfLiberty extends StagedWorld {
  static staticParts = ['island', 'promenade', 'fort', 'pedestalLow', 'pedestalHigh', 'robe', 'tabletArm', 'head', 'crown', 'torchArm', 'torch', 'pier', 'museum', 'skyline'];
  constructor(scene) {
    const green = (x, z) => {
      const d = Math.hypot(x - ISLE[0], z - ISLE[1]);
      const front = ((x - ISLE[0]) + (z - ISLE[1])) * Math.SQRT1_2;
      const side = Math.abs((x - ISLE[0]) - (z - ISLE[1])) * Math.SQRT1_2;
      if (isle(x, z) > 0) return isle(x, z) > 0.46 && d > 1.62 && !(front > 0 && side < 0.75) && !(front < -1.6 && side < 0.55);
      return shore(x, z) > 0.2 && !TOWERS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.45);
    };
    const pole = onStatue(LAWN, mesh(new THREE.CylinderGeometry(0.008, 0.014, 1.15, 8), mat('#e2ded2'), 0, 0.575, 0), mesh(new THREE.SphereGeometry(0.02, 8, 6), mat('#d9a441'), 0, 1.16, 0));
    const banner = flag(0.46, 0.26, stars);
    banner.position.set(0.012, 1.0, 0);
    pole.add(banner);
    const [fx, fz] = [ISLE[0] + 2.02 * Math.SQRT1_2 + 0.5, ISLE[1] + 2.02 * Math.SQRT1_2 - 0.5];
    pole.position.set(fx, LAWN, fz);
    super(scene, getWorld('liberty').stages, {
      island: islandBase({ seed: 121, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#857c70' }),
      ground: ground(),
      water: lake(land, SEA, { radius: 5.6, deep: '#1f5468', shallow: '#4f8f92', depth: 0.42 }),
      seawall: seawall(),
      lawn: grass(roundOutline(121), { seed: 121, count: 1700, height: 0.08, heightAt: land, avoid: (x, z) => !(shore(x, z) > 0.12 && (isle(x, z) < 0 || (isle(x, z) > 0.42 && Math.hypot(x - ISLE[0], z - ISLE[1]) > 1.55))) }),
      fort: fort(),
      pedestalLow: pedestalLow(),
      pedestalHigh: pedestalHigh(),
      robe: robe(),
      tabletArm: tabletArm(),
      head: head(),
      crown: crown(),
      torchArm: torchArm(),
      torch: torch(),
      trees: trees(scatter(58, { seed: 122, radius: 5.65, size: [0.2, 0.34], y: () => LAWN - 0.02, ok: green }), { seed: 123, colors: ['#4f7a36', '#3f652d', '#61883f', '#587a3a'] }),
      promenade: group(0, 0, 0, promenade(), lamps()),
      pier: pier(),
      skyline: skyline(),
      museum: museum(),
      ferries: group(0, 0, 0, ferry(), ferry()),
      flag: pole,
      yachts: group(0, 0, 0, sailboat(1, '#f4f1ea'), sailboat(0.9, '#c8443a')),
      gulls: birds(9, [1.2, 3.3, 1.2]),
      helicopter: helicopter(),
      visitors: people([[2.35, 2.2], [2.15, 2.4], [1.95, 2.05], [2.6, 1.55], [1.4, 2.65], [2.5, 2.45], [2.75, 1.0], [0.9, 2.8], [2.05, 1.75], [2.7, -0.2], [-0.6, 2.5]].map(([x, z], i) => [x, LAWN + 0.03, z, ['#c9584a', '#3f6a8a', '#d9a441', '#ece4d3', '#4f7a5a'][i % 5]])),
      complete: fireworks([[-2.0, 4.6, 0.6, '#ffcf6a'], [0.6, 4.9, -2.0, '#ff7a6a'], [-1.8, 5.4, -1.8, '#9fe0ff'], [2.4, 4.4, -1.6, '#f0a8ff'], [-1.4, 4.2, 2.6, '#ffffff']]),
    });
    for (const b of [...this.parts.ferries.children, ...this.parts.yachts.children]) mergeStatic(b);
    this.banner = banner;
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    light(lamp, night, '#ffe2a8');
    light(pane, night, '#ffcf80', 0.9);
    for (const m of bronzes.values()) light(m, night, '#5d9c86', 0.75);
    light(flame, night, '#ffb02e', 1.6);
    // 像は、布が下から巻き上がるように立ち上がる
    this.parts.robe.scale.set(SIZE, SIZE * (0.12 + 0.88 * growth(minutes, 175, 285)), SIZE);
    const sail = (b, i, [x, z, rx, rz, speed, phase]) => {
      const a = time * speed + phase;
      b.position.set(x + Math.cos(a) * rx, SEA - 0.03 + Math.sin(time * 1.1 + i) * 0.006, z + Math.sin(a) * rz);
      b.rotation.y = Math.atan2(-Math.cos(a) * rz, -Math.sin(a) * rx);
    };
    this.parts.ferries.children.forEach((b, i) => sail(b, i, FERRIES[i]));
    this.parts.yachts.children.forEach((b, i) => sail(b, i + 2, YACHTS[i]));
    wave(this.banner, time);
    flock(this.parts.gulls, time);
    const h = this.parts.helicopter;
    const a = time * 0.16 + 2;
    h.position.set(0.55 + Math.cos(a) * 3.1, 3.7 + Math.sin(time * 0.5) * 0.15, 0.55 + Math.sin(a) * 3.1);
    h.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    h.children[1].rotation.y = time * 22;
    burst(this.parts.complete, time, night);
  }
}
