// リオデジャネイロ：コルコバードの岩山に立ち、街と海へ両手を広げるキリスト像
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, noise3, rockGeometry, smooth } from './nature.js';
import { box, datePalms, scatter } from './monument-kit.js';
import { birds, burst, drift, fireworks, flock, hull, mist, people, place, unit, windowWall } from './scenery-kit.js';
import { glow, lampposts, light, openWater, oval, pack, prism, ribbon, sailboat, slab } from './europe-kit.js';
import { canopy, carriage, course, drape, face, follow, railway, relief, skin, sleeve } from './america-kit.js';
import { surfaceMaterial } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#5f7f3b', '#46632d'];
const SEED = 171;
const SEA = 0.13;
const lit = { value: 0 };
const lamp = glow('#e8dcc0');
const pane = glow('#3f4a52', 0.3);
// 像の石：小さな石片をはった、うすい緑がかった灰色。夜は下から照らされる
const soap = surfaceMaterial('plain', { color: '#ffffff', vertexColors: true });
const soapPlain = surfaceMaterial('stone', { color: '#d9d8cc' });
const TONES = ['#e2e1d6', '#9b9c90'];

// ---- 山と湾の座標 ----（u：手前へ、v：右へ。像は手前の海を向く）
const K = Math.SQRT1_2;
const at = (u, v) => [(u + v) * K, (u - v) * K];
const toUV = (x, z) => [(x + z) * K, (x - z) * K];
const TURN = Math.PI / 4;
const PEAK = { u: -1.15, v: -0.35, h: 3.05 };
const SUGAR = [1.95, 3.35, 1.72, 0.74]; // ポン・ヂ・アスーカル [u, v, 高さ, 半径]
const URCA = [1.35, 2.2, 0.82, 0.62]; // 手前の低い岩山
const shore = (x, z) => {
  const [u, v] = toUV(x, z);
  const n = fbm3(x * 0.7, 3, z * 0.7, 3) * 0.6;
  // 三日月形の浜。右の岬が海へのびる
  const beach = 2.35 - u - 0.1 * (v + 0.6) ** 2 + n * 0.5;
  const cape = 0.95 - Math.hypot((u - 1.75) * 0.8, v - 3.0) + n;
  const bay = 0.95 - Math.hypot(u - 0.75, (v - 3.4) * 0.9);
  return Math.max(Math.min(beach, -bay + 0.1), cape);
};
const hump = (d, sharp) => (1 - d ** sharp) ** 0.62;
const land = (x, z) => {
  const [u, v] = toUV(x, z);
  const s = shore(x, z);
  let y = 0.3 + Math.max(0, fbm3(x * 0.6, 5, z * 0.6, 3)) * 0.35 * smooth(0.5, 1.3, s);
  y = 0.02 + (y - 0.02) * smooth(-0.12, 0.42, s) - smooth(0, -0.5, s) * 0.25;
  // コルコバード：手前が切り立ち、うしろへ尾根がのびる
  const [du, dv] = [u - PEAK.u, v - PEAK.v];
  const a = Math.atan2(dv, du);
  const reach = 2.25 + 0.55 * smooth(0.2, -1, Math.cos(a)) + fbm3(Math.cos(a) * 1.8, 8, Math.sin(a) * 1.8, 3) * 1.1;
  const d = Math.hypot(du, dv) / reach;
  if (d < 1) {
    const cone = (1 - d) ** (1.25 - 0.45 * smooth(0.0, 0.9, Math.cos(a)) * smooth(0.6, 0.1, d));
    const spur = (0.35 - Math.abs(fbm3(Math.cos(a) * 2.2, d * 1.5, Math.sin(a) * 2.2, 3))) * 1.1 * smooth(0.08, 0.35, d) * smooth(1, 0.6, d);
    y = Math.max(y, 0.3 + (PEAK.h - 0.3) * cone + spur);
  }
  // 頂は像の立つ広場にする
  const top = Math.hypot(du, dv);
  y += (PEAK.h - 0.12 - y) * smooth(0.52, 0.34, top);
  for (const [pu, pv, h, r] of [SUGAR, URCA]) {
    const b = Math.atan2(v - pv, u - pu);
    const e = Math.hypot(u - pu, v - pv) / (r * (1 + fbm3(Math.cos(b) * 1.5 + pu, 2, Math.sin(b) * 1.5, 2) * 0.4));
    if (e < 1) y = Math.max(y, h * hump(e, 2.6) + 0.05);
  }
  return y;
};
const ISLETS = [at(4.45, -2.0), at(4.45, 1.75)];
// 山をのぼる線路と、海ぞいの道
const CLIMB = [[1.2, -2.95], [0.45, -2.45], [-0.25, -2.35], [-0.95, -2.0], [-1.6, -1.7], [-2.05, -1.15], [-1.95, -0.6], [-1.68, -0.42]];
const ground = () => {
  const [lush, deep, rock, stain, sand, bed, dry] = ['#54793a', '#39592b', '#8b8378', '#55504a', '#ecd9ae', '#4c8c88', '#7f9150'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    const [u, v] = toUV(x, z);
    const patch = fbm3(x * 1.7, y, z * 1.7, 3);
    c.copy(lush).lerp(deep, smooth(-0.2, 0.25, patch)).lerp(dry, smooth(0.5, 0.3, y) * 0.4);
    const bald = Math.min(...[SUGAR, URCA].map(([pu, pv, , r]) => Math.hypot(u - pu, v - pv) / r));
    const cliff = smooth(0.62, 0.42, ny + patch * 0.4 - smooth(1.2, 0.8, bald) * 0.22);
    c.lerp(rock, cliff).lerp(stain, cliff * smooth(0.02, 0.35, noise3(x * 5.5, y * 0.7, z * 5.5)) * 0.75);
    const s = shore(x, z);
    c.lerp(sand, smooth(0.42, 0.3, s) * smooth(0.5, 0.75, ny) * smooth(0.46, 0.36, y)).lerp(bed, smooth(-0.05, -0.3, s) * smooth(0.12, 0.05, y));
  }, { seed: SEED, n: 185, surface: 'soil', base: SOIL });
};
function islets() {
  const g = group();
  ISLETS.forEach(([x, z], i) => {
    const rock = mesh(rockGeometry(48 + i, 3), mat('#857c70', { surface: 'rock' }), x, SEA, z);
    rock.scale.set(0.36 - i * 0.1, 0.2 - i * 0.05, 0.27 - i * 0.07);
    g.add(rock);
  });
  g.add(canopy([[...ISLETS[0], 0.17], [ISLETS[0][0] + 0.12, ISLETS[0][1] - 0.06, 0.12], [ISLETS[0][0] - 0.12, ISLETS[0][1] + 0.05, 0.13], [...ISLETS[1], 0.1]].map(([x, z, s], i) => [x, SEA + (i === 3 ? 0.1 : 0.14), z, s]), { seed: 4 }));
  return g;
}

// ---- キリスト像 ----（足もとから頭まで 1 の大きさ。正面は +z）
const SIZE = 1.62;
const GROUND = PEAK.h - 0.12;
const PLINTH = 0.42;
const [CX, CZ] = at(PEAK.u, PEAK.v);
const onPeak = (y, ...children) => place(group(0, 0, 0, ...children), CX, y, CZ, TURN);
const statue = (...children) => {
  const g = onPeak(GROUND + PLINTH - 0.01, ...children);
  g.scale.setScalar(SIZE);
  return g;
};
const carve = (m) => {
  m.material = soap;
  return m;
};
function plaza() {
  const stone = mat('#b5aca0', { surface: 'stone' });
  const g = onPeak(GROUND, slab(oval(0.44, 0.44, 48), 0.07, stone, -0.04), slab(oval(0.46, 0.46, 48), 0.022, mat('#cfc7ba', { surface: 'stone' }), 0.022));
  // 前へのびる見晴らし台
  g.add(box(0.36, 0.07, 0.34, stone, 0, -0.04, 0.5), box(0.38, 0.022, 0.36, mat('#cfc7ba', { surface: 'stone' }), 0, 0.012, 0.5), box(0.3, 0.55, 0.26, mat('#978e82', { surface: 'rock' }), 0, -0.58, 0.44));
  const rail = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (Math.abs(Math.sin(a) - 1) < 0.1) continue;
    rail.push({ position: [Math.cos(a) * 0.44, 0.07, Math.sin(a) * 0.44], scale: [0.01, 0.07, 0.01] }, { position: [Math.cos(a) * 0.44, 0.107, Math.sin(a) * 0.44], rotation: [0, -a, 0], scale: [0.012, 0.01, 0.066] });
  }
  for (const [x, z, w, d] of [[-0.18, 0.51, 0.012, 0.32], [0.18, 0.51, 0.012, 0.32], [0, 0.67, 0.36, 0.012]]) rail.push({ position: [x, 0.105, z], scale: [w, 0.01, d] });
  for (let i = 0; i < 7; i++) rail.push({ position: [-0.18 + i * 0.06, 0.066, 0.67], scale: [0.01, 0.075, 0.01] }, { position: [i % 2 ? 0.18 : -0.18, 0.066, 0.38 + Math.floor(i / 2) * 0.09], scale: [0.01, 0.075, 0.01] });
  g.add(instanced(unit, mat('#e4ddd0'), rail));
  return g;
}
function plinth() {
  const g = onPeak(GROUND);
  const black = mat('#5b564f', { surface: 'stone' });
  g.add(prism(0.235, 0.255, 0.07, 8, mat('#8f887d', { surface: 'stone' }), 0.03), prism(0.165, 0.195, PLINTH - 0.14, 8, black, 0.1), prism(0.2, 0.18, 0.045, 8, mat('#8f887d', { surface: 'stone' }), PLINTH - 0.045));
  g.add(box(0.07, 0.15, 0.03, mat('#3a3631'), 0, 0.1, 0.178), box(0.1, 0.02, 0.04, mat('#8f887d', { surface: 'stone' }), 0, 0.25, 0.176));
  return g;
}
function body() {
  const robe = drape(
    [[0, 0.108, 0.092, 0, 0], [0.05, 0.106, 0.09], [0.2, 0.1, 0.083, 0, 0.002], [0.38, 0.098, 0.079, 0, 0.004], [0.54, 0.1, 0.076, 0, 0.002], [0.66, 0.11, 0.073, 0, 0], [0.74, 0.115, 0.066, 0, -0.002], [0.79, 0.092, 0.053, 0, -0.002], [0.825, 0.045, 0.036, 0, 0]],
    TONES,
    {
      seg: 170,
      rows: 86,
      deep: (t) => 0.1 * smooth(1, 0.84, t),
      fold: (a, t) => {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const skirt = Math.sin(a * 11 + noise3(c * 2.4, t * 1.6, s * 2.4) * 2.6) * 0.75 + noise3(c * 7, t * 2, s * 7) * 0.5;
        // 上半身は、肩から垂れるなだらかなひだ
        const mantle = Math.sin(a * 7 + 0.6 + noise3(c * 2, t * 3, s * 2) * 2) * 0.55 + noise3(c * 4, t * 6, s * 4) * 0.4;
        const k = smooth(0.5, 0.7, t);
        return Math.max(-1, Math.min(1, skirt * (1 - k) + mantle * k));
      },
    },
  );
  // 腰から垂れる布
  const drop = sleeve([[0.07, 0.5, 0.062, 0.02, 0.6], [0.076, 0.4, 0.068, 0.022, 0.6], [0.074, 0.28, 0.074, 0.02, 0.6], [0.07, 0.17, 0.078, 0.012, 0.6]], TONES, { deep: 0.14, folds: 4, along: true, rows: 26, seed: 6 });
  const g = statue(carve(robe), carve(drop));
  for (const x of [-0.035, 0.04]) {
    const foot = mesh(new THREE.SphereGeometry(1, 14, 10), soapPlain, x, 0.008, 0.085);
    foot.scale.set(0.018, 0.012, 0.034);
    g.add(foot);
  }
  return g;
}
// 水平にのばした両腕：広がる袖と手
function arms() {
  const g = statue();
  for (const s of [-1, 1]) {
    // 袖：下へたれる布を、翼のような形にする
    const rows = [];
    const ROWS = 34;
    for (let j = 0; j <= ROWS; j++) {
      const t = j / ROWS;
      const x = 0.055 + t * 0.262;
      const top = 0.775 - 0.012 * t;
      const drop = 0.068 + 0.05 * Math.sin(t * Math.PI * 0.62) + 0.018 * t;
      rows.push(Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2 * (s > 0 ? 1 : -1);
        const [c, n] = [Math.cos(a), Math.sin(a)];
        const f = Math.sin(t * 24 + n * 2.2 + (c > 0 ? 0 : 1.2)) * 0.5 + noise3(t * 6, n * 2, c * 2 + s) * 0.6;
        const low = smooth(0.2, -1, n);
        return [s * (x + low * f * 0.006), top - drop / 2 + (drop / 2) * n, c * (0.043 - low * 0.016) * (1 + f * 0.13 * low), 0.62 + f * 0.36 * (0.4 + low * 0.6)];
      }));
    }
    g.add(carve(skin(rows, TONES, { cap: true })));
    const flesh = (path, options) => g.add(carve(sleeve(path.map(([x, y, z, ...r]) => [s * x, y, z, ...r]), TONES, { deep: 0, rows: 14, seg: 18, ...options })));
    flesh([[0.3, 0.748, 0, 0.022], [0.35, 0.749, 0, 0.018], [0.385, 0.75, 0.001, 0.0145]]);
    flesh([[0.38, 0.75, 0.001, 0.0145, 1], [0.405, 0.75, 0.003, 0.021, 0.45], [0.43, 0.749, 0.005, 0.021, 0.4], [0.445, 0.748, 0.006, 0.015, 0.4]]);
    for (let i = 0; i < 4; i++) flesh([[0.436, 0.734 + i * 0.0095, 0.005, 0.0055], [0.462, 0.733 + i * 0.0105, 0.009, 0.0048], [0.482 - Math.abs(i - 1.6) * 0.004, 0.732 + i * 0.011, 0.014, 0.0034]], { rows: 8, seg: 8 });
    flesh([[0.4, 0.765, 0.006, 0.006], [0.418, 0.779, 0.012, 0.0055], [0.43, 0.786, 0.017, 0.004]], { rows: 8, seg: 8 });
  }
  return g;
}
function head() {
  const g = statue(carve(sleeve([[0, 0.79, 0, 0.036], [0, 0.825, 0.003, 0.028], [0, 0.86, 0.008, 0.029]], TONES, { deep: 0, rows: 10 })));
  const f = place(carve(face(0.068, TONES, { beard: 0.17, hair: 0.2 })), 0, 0.908, 0.012);
  f.rotation.x = 0.16; // 街を見おろす
  g.add(f);
  // 肩まで流れる髪
  for (const s of [-1, 1]) g.add(carve(sleeve([[s * 0.04, 0.925, -0.006, 0.02], [s * 0.049, 0.88, -0.006, 0.021], [s * 0.05, 0.838, -0.004, 0.018], [s * 0.056, 0.805, 0.004, 0.009]], TONES, { deep: 0.16, folds: 4, along: true, rows: 20, seg: 24, seed: 4 + s })));
  const back = mesh(new THREE.SphereGeometry(1, 18, 14), soapPlain, 0, 0.88, -0.022);
  back.scale.set(0.05, 0.07, 0.036);
  g.add(back);
  return g;
}
// 広場へのぼる石段
function steps() {
  const list = [];
  for (let i = 0; i < 26; i++) {
    const [x, z] = at(PEAK.u - 0.42 - i * 0.026, PEAK.v - 0.06 - i * 0.012);
    list.push({ position: [x, GROUND + 0.02 - i * 0.021, z], rotation: [0, TURN, 0], scale: [0.2, 0.09, 0.034], color: i % 2 ? '#ffffff' : '#ddd5c8' });
  }
  return instanced(unit, mat('#bdb4a6', { surface: 'stone' }), list);
}

// ---- 登山電車 ----
const climbPath = new THREE.CatmullRomCurve3(CLIMB.map(([u, v]) => { const [x, z] = at(u, v); return new THREE.Vector3(x, 0, z); })).getSpacedPoints(40);
const RAILS = (() => {
  // なめらかな坂にならす
  let ys = climbPath.map((p) => land(p.x, p.z));
  for (let k = 0; k < 12; k++) ys = ys.map((y, i) => (i === 0 || i === ys.length - 1 ? y : (ys[i - 1] + y * 2 + ys[i + 1]) / 4));
  ys = ys.map((y, i) => Math.max(y, land(climbPath[i].x, climbPath[i].z)) + 0.05);
  return railway(climbPath.map((p, i) => [p.x, ys[i], p.z]), { gauge: 0.085 });
})();
function trestle() {
  const g = group(0, 0, 0, RAILS.track);
  const legs = [];
  for (const p of RAILS.curve.getSpacedPoints(64)) {
    const y = land(p.x, p.z);
    if (p.y - y > 0.03) legs.push({ position: [p.x, (p.y + y) / 2 - 0.05, p.z], scale: [0.09, p.y - y + 0.08, 0.05] });
  }
  if (legs.length) g.add(instanced(unit, mat('#8c8478', { surface: 'stone' }), legs));
  return g;
}

// ---- 街 ----
const { path: AVENUE, away: toAvenue } = course([[1.35, -3.9], [1.72, -2.9], [1.86, -1.9], [1.88, -0.9], [1.8, 0.1], [1.55, 0.95], [1.05, 1.5]].map(([u, v]) => at(u, v)), 70);
const avenue = () => {
  const high = (x, z) => land(x, z) + 0.03;
  const g = group(0, 0, 0, ribbon(AVENUE, 0.2, mat('#5f6163'), high, { curve: false }));
  // 波もようの遊歩道
  const [white, black] = [mat('#ebe6da'), mat('#3a3a3a')];
  const side = AVENUE.map(([x, z], i) => {
    const [a, b] = [AVENUE[Math.max(0, i - 1)], AVENUE[Math.min(AVENUE.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const [u0] = toUV(x, z);
    const [u1] = toUV(x + n[0] * 0.1, z + n[1] * 0.1);
    const k = u1 > u0 ? 1 : -1;
    return [x + n[0] * 0.155 * k, z + n[1] * 0.155 * k, n[0] * k, n[1] * k];
  });
  g.add(ribbon(side.map(([x, z]) => [x, z]), 0.1, white, high, { curve: false }));
  for (const o of [-0.022, 0.022]) g.add(ribbon(side.map(([x, z, nx, nz], i) => [x + nx * (o + Math.sin(i * 1.25) * 0.013), z + nz * (o + Math.sin(i * 1.25) * 0.013)]), 0.017, black, (x, z) => high(x, z) + 0.012, { curve: false, thick: 0.01 }));
  return g;
};
const BLOCKS = scatter(74, { seed: 173, radius: 5.4, size: [0.27, 0.36], ok: (x, z) => {
  const [u, v] = toUV(x, z);
  const y = land(x, z);
  return shore(x, z) > 0.62 && y < 0.72 && u > 0.1 && v < 1.75 && v > -4.2 && toAvenue(x, z) > 0.27 && Math.hypot(x, z) < 5.3;
} });
function city() {
  const g = group();
  const r = rng(8);
  const colors = ['#ece6da', '#ddd3c2', '#e9dcc6', '#cfd3d2', '#e6d0b8', '#f1ede4'];
  const tops = [];
  BLOCKS.forEach(([x, , z, s], i) => {
    const [u] = toUV(x, z);
    const y = land(x, z) - 0.1;
    const h = 0.32 + r() * 0.4 + (u > 1.1 ? 0.12 : 0);
    const w = s * 0.72;
    const wall = windowWall(colors[i % 6], { glass: i % 2 ? '#5f7480' : '#4f6470', bay: 0.05, floor: 0.055, frame: 0.2, lit });
    g.add(place(group(0, 0, 0, box(w, h, w * 0.7, wall)), x, y, z, TURN + (i % 5) * 0.05 - 0.1));
    tops.push({ position: [x, y + h + 0.012, z], rotation: [0, TURN + (i % 5) * 0.05 - 0.1, 0], scale: [w * 1.03, 0.024, w * 0.73] }, { position: [x, y + h + 0.045, z], rotation: [0, TURN, 0], scale: [w * 0.3, 0.05, w * 0.3] });
  });
  g.add(instanced(unit, mat('#b9b2a6'), tops));
  return g;
}
// 斜面にかさなる、色とりどりの家
function hillside() {
  const r = rng(26);
  const [walls, roofs, doors] = [[], [], []];
  const colors = ['#d98a5a', '#e3b75a', '#6fa3ae', '#c9675a', '#9cb574', '#e8d3b8', '#b98fae', '#5f8fb5'];
  for (let i = 0; i < 4000 && walls.length < 105; i++) {
    const [u, v] = [-0.6 + r() * 1.5, 0.75 + r() * 1.25];
    const [x, z] = at(u, v);
    const y = land(x, z);
    if (y < 0.4 || y > 1.45 || walls.some((w) => Math.hypot(w.position[0] - x, w.position[2] - z) < 0.115)) continue;
    const s = 0.1 + r() * 0.035;
    const h = 0.1 + r() * 0.07;
    const turn = TURN + (r() - 0.5) * 0.4;
    walls.push({ position: [x, y + h / 2 - 0.05, z], rotation: [0, turn, 0], scale: [s, h + 0.1, s * 0.9], color: colors[Math.floor(r() * 8)] });
    roofs.push({ position: [x, y + h + 0.007, z], rotation: [0, turn, 0], scale: [s * 1.1, 0.014, s], color: ['#b5603f', '#9aa0a0', '#c47a55'][Math.floor(r() * 3)] });
    for (const q of [-0.24, 0.24]) doors.push({ position: [x + Math.cos(turn) * q * s + Math.sin(turn) * s * 0.455, y + h * 0.55, z - Math.sin(turn) * q * s + Math.cos(turn) * s * 0.455], rotation: [0, turn, 0], scale: [0.02, 0.032, 0.004] });
  }
  return group(0, 0, 0, instanced(unit, mat('#ffffff'), walls), instanced(unit, mat('#fffffe'), roofs), instanced(unit, pane, doors));
}
// サッカーの大きな競技場
const STADIUM = at(0.15, -3.75);
function stadium() {
  const g = place(group(), STADIUM[0], land(...STADIUM) - 0.03, STADIUM[1], TURN);
  const bowl = new THREE.LatheGeometry([[0.3, 0.02], [0.5, 0.2], [0.56, 0.2], [0.56, 0.0]].map(([r, y]) => new THREE.Vector2(r, y)), 56);
  const seats = mesh(bowl, mat('#d7d2c6', { side: THREE.DoubleSide }));
  const roof = mesh(new THREE.RingGeometry(0.36, 0.63, 56).rotateX(-Math.PI / 2), mat('#f1eee6', { side: THREE.DoubleSide }), 0, 0.27, 0);
  const inner = mesh(new THREE.LatheGeometry([[0.31, 0.035], [0.48, 0.19]].map(([r, y]) => new THREE.Vector2(r, y)), 56), mat('#4f87a8', { side: THREE.DoubleSide }), 0, 0.012, 0);
  const all = group(0, 0, 0, seats, roof, inner);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    all.add(beam([Math.cos(a) * 0.565, 0, Math.sin(a) * 0.565], [Math.cos(a) * 0.62, 0.27, Math.sin(a) * 0.62], 0.012, mat('#c2bcae'), 0.009, 5));
  }
  all.scale.set(1, 1, 0.82);
  g.add(all, box(0.42, 0.012, 0.27, mat('#5f9a45', { surface: 'grass' }), 0, 0.025, 0));
  const white = mat('#f3f1ea');
  for (const [w, d, x, z] of [[0.38, 0.006, 0, 0.115], [0.38, 0.006, 0, -0.115], [0.006, 0.236, 0.19, 0], [0.006, 0.236, -0.19, 0], [0.006, 0.236, 0, 0]]) g.add(box(w, 0.004, d, white, x, 0.037, z));
  g.add(mesh(new THREE.TorusGeometry(0.036, 0.003, 4, 24).rotateX(Math.PI / 2), white, 0, 0.039, 0));
  return g;
}
// 浜のパラソルと、ビーチバレーのコート
function beach() {
  const g = group();
  const r = rng(41);
  const colors = ['#d9483b', '#f0c13c', '#3f8fb5', '#f4f1ea', '#4fa56a', '#e07fa0'];
  const [tops, poles, towels] = [[], [], []];
  for (let i = 0; i < 6000 && tops.length < 46; i++) {
    const [x, z] = [(r() - 0.5) * 11, (r() - 0.5) * 11];
    const [u, v] = toUV(x, z);
    const s = shore(x, z);
    if (s < 0.1 || s > 0.33 || u < 1 || v > 1.4 || Math.hypot(x, z) > 5.3 || tops.some((t) => Math.hypot(t.position[0] - x, t.position[2] - z) < 0.17)) continue;
    const y = land(x, z);
    tops.push({ position: [x, y + 0.115, z], rotation: [0.12, r() * 6, 0], scale: [0.062, 0.03, 0.062], color: colors[i % 6] });
    poles.push({ position: [x, y + 0.05, z], scale: [0.005, 0.12, 0.005] });
    towels.push({ position: [x + 0.07, y + 0.012, z + 0.02], rotation: [0, r() * 6, 0], scale: [0.035, 0.008, 0.075], color: colors[(i * 5 + 2) % 6] });
  }
  g.add(instanced(new THREE.ConeGeometry(1, 1, 10), mat('#ffffff'), tops), instanced(unit, mat('#eae4d6'), poles), instanced(unit, mat('#fffffe'), towels));
  return g;
}
function palms() {
  const spots = [];
  AVENUE.forEach(([x, z], i) => {
    if (i % 4 !== 2 || Math.hypot(x, z) > 5.3) return;
    const [u, v] = toUV(x, z);
    const [px, pz] = at(u + 0.27, v);
    spots.push([px, land(px, pz) - 0.02, pz, 0.2 + (i % 3) * 0.02]);
  });
  return datePalms(spots, { seed: 6, colors: ['#5f8a3c', '#527a34', '#6f9a48'] });
}
const lamps = () => lampposts(AVENUE.filter((_, i) => i % 6 === 0).map(([x, z]) => {
  const [u, v] = toUV(x, z);
  const [px, pz] = at(u - 0.14, v);
  return [px, land(px, pz), pz, 0.2];
}), lamp, { size: 0.8 });

// ---- ロープウェイ ----
const top = ([u, v, h]) => { const [x, z] = at(u, v); return new THREE.Vector3(x, h + 0.12, z); };
const CABLE = [(() => { const [x, z] = at(0.75, 1.75); return new THREE.Vector3(x, land(x, z) + 0.12, z); })(), top(URCA), top(SUGAR)];
const cablePoint = (k, t) => CABLE[k].clone().lerp(CABLE[k + 1], t).add(new THREE.Vector3(0, -0.16 * Math.sin(t * Math.PI), 0));
function ropeway() {
  const g = group();
  const wire = mat('#3c3f42');
  for (const k of [0, 1]) for (const o of [-0.03, 0.03]) {
    const pts = Array.from({ length: 17 }, (_, i) => cablePoint(k, i / 16).add(new THREE.Vector3(o, 0, o)));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0045, 4), wire));
  }
  for (const p of CABLE) g.add(place(group(0, 0, 0, box(0.22, 0.1, 0.17, mat('#e6e0d2'), 0, -0.14, 0), box(0.26, 0.02, 0.21, mat('#8f4a38'), 0, -0.04, 0), box(0.05, 0.05, 0.12, mat('#7a7d7c'), 0, -0.02, 0), box(0.16, 0.04, 0.004, pane, 0, -0.11, 0.087)), p.x, p.y, p.z, TURN));
  return g;
}
function cabin() {
  const g = group();
  const m = mesh(new THREE.CapsuleGeometry(0.036, 0.055, 6, 14).rotateZ(Math.PI / 2), mat('#c9403a'), 0, -0.095, 0);
  g.add(m, box(0.085, 0.026, 0.074, pane, 0, -0.1, 0), box(0.008, 0.07, 0.008, mat('#3c3f42'), 0, -0.065, 0), box(0.05, 0.012, 0.03, mat('#3c3f42'), 0, -0.006, 0));
  return g;
}
// 空をすべるハンググライダー
function glider(color) {
  const g = group();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.13, 0.03, 0, -0.1, 0, 0.27, -0.06, 0.035, 0, 0.13, 0.03, 0, -0.06, 0.035, 0, -0.1, 0, -0.27]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
  geo.computeVertexNormals();
  g.add(mesh(geo, mat(color, { side: THREE.DoubleSide })), beam([-0.07, -0.05, 0], [0.05, -0.045, 0], 0.012, mat('#33383c'), 0.012, 6), beam([0, -0.045, 0], [0.01, 0.028, 0], 0.003, mat('#33383c'), 0.003, 4));
  return g;
}
const BOATS = [[...at(3.7, -1.5), 1.1, 0.7, 0.06, 0], [...at(3.5, 0.9), 0.5, 0.4, -0.07, 2], [...at(0.85, 3.45), 0.36, 0.34, 0.09, 4], [...at(4.0, -0.4), 1.5, 0.45, 0.05, 3]];

export default class Corcovado extends StagedWorld {
  static staticParts = ['island', 'plaza', 'plinth', 'body', 'arms', 'head', 'city', 'stadium', 'ropeway'];
  constructor(scene) {
    const railAt = RAILS.curve.getSpacedPoints(70);
    const wild = (x, z) => {
      const [u, v] = toUV(x, z);
      const y = land(x, z);
      if (y < 0.24 || Math.hypot(x, z) > 5.6 || shore(x, z) < 0.5) return false;
      if (Math.hypot(u - PEAK.u, v - PEAK.v) < 0.62 || toAvenue(x, z) < 0.28 || Math.hypot(x - STADIUM[0], z - STADIUM[1]) < 0.75) return false;
      if (railAt.some((p) => Math.hypot(p.x - x, p.z - z) < 0.17)) return false;
      if (BLOCKS.some(([a, , b]) => Math.hypot(a - x, b - z) < 0.24)) return false;
      if (u > -0.65 && u < 0.95 && v > 0.7 && v < 2.05 && y < 1.5) return false;
      const steep = Math.hypot(land(x + 0.08, z) - land(x - 0.08, z), land(x, z + 0.08) - land(x, z - 0.08)) / 0.16;
      return steep < 2.0;
    };
    const cars = [0, 1].map(() => carriage('#b8322c', pane, { len: 0.36, roof: '#ece6d8', stripe: '#f1ead8', h: 0.13 }));
    super(scene, getWorld('corcovado').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#837a6e' }),
      ground: ground(),
      water: openWater(land, SEA, { seed: SEED, deep: '#1c6078', shallow: '#66b3a8', depth: 0.3, only: (x, z) => shore(x, z) < 0.2 }),
      forest: canopy([...scatter(620, { seed: 174, radius: 5.65, size: [0.2, 0.42], y: (x, z) => land(x, z) - 0.03, ok: wild }), ...scatter(26, { seed: 175, radius: 5.4, size: [0.07, 0.13], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => { const [u, v] = toUV(x, z); return [SUGAR, URCA].some(([pu, pv, h, r]) => Math.hypot(u - pu, v - pv) < r * 0.62 && land(x, z) < h - 0.02); } })], { seed: 176, leaves: 54, colors: ['#3f6a2c', '#4d7a33', '#355c28', '#5b8839', '#2f5226', '#6b8f3e'] }),
      islets: islets(),
      plaza: plaza(),
      plinth: plinth(),
      body: body(),
      arms: arms(),
      head: head(),
      railway: trestle(),
      steps: steps(),
      train: group(0, 0, 0, ...cars),
      avenue: avenue(),
      city: city(),
      palms: palms(),
      hillside: hillside(),
      beach: beach(),
      ropeway: ropeway(),
      cabins: group(0, 0, 0, cabin(), cabin()),
      stadium: stadium(),
      boats: group(0, 0, 0, sailboat(0.95, '#f4f1ea'), sailboat(0.8, '#3f6a8a'), sailboat(0.6, '#c4472f'), (() => {
        const g = group();
        g.add(hull(0.72, 0.19, 0.09, mat('#f1eee6')), box(0.4, 0.06, 0.13, mat('#e9e3d5'), -0.03, 0.07, 0), box(0.42, 0.012, 0.15, mat('#3f7fa8'), -0.03, 0.13, 0), box(0.36, 0.028, 0.133, pane, -0.03, 0.088, 0));
        return g;
      })()),
      lamps: lamps(),
      gliders: group(0, 0, 0, glider('#f0c13c'), glider('#d9483b')),
      birds: birds(7, [0.8, 2.9, 1.8], { size: 0.9 }),
      visitors: people([...[[0.3, -0.16], [0.34, 0.1], [0.55, -0.08], [0.6, 0.06], [0.28, 0.27], [-0.05, 0.36], [0.1, -0.35], [0.45, 0.0]].map(([du, dv], i) => { const [x, z] = at(PEAK.u + du, PEAK.v + dv); return [x, GROUND + 0.04, z, ['#c9584a', '#3f6a8a', '#d9a441', '#ece4d3', '#4f7a5a'][i % 5]]; }), ...[[1.98, -1.4], [2.03, -0.5], [1.95, 0.3], [1.93, -2.3], [2.25, -1.0]].map(([u, v], i) => { const [x, z] = at(u, v); return [x, land(x, z) + 0.03, z, ['#d9483b', '#f0c13c', '#3f8fb5', '#e07fa0', '#ece4d3'][i]]; })], { s: 0.62 }),
      clouds: mist([[...at(-2.4, 0.6), 2.35, 0.9], [...at(-1.6, -1.6), 2.2, 0.9], [...at(-0.2, -0.9), 1.9, 0.75], [...at(-0.5, 0.7), 2.15, 0.7], [...at(2.0, 3.3), 1.25, 0.75]].map(([x, z, y, s]) => [x, y, z, s]), { opacity: 0.05 }),
      complete: fireworks([[...at(3.0, -2.2), 3.7, '#ffcf6a'], [...at(2.2, 1.6), 4.6, '#7fe08a'], [...at(1.6, 3.0), 3.9, '#9fe0ff'], [...at(0.6, -3.3), 4.3, '#ffe04a'], [...at(0.4, -1.9), 5.2, '#ff8ab0']].map(([x, z, y, c]) => [x, y, z, c])),
    });
    for (const m of [...cars, ...this.parts.cabins.children, ...this.parts.boats.children, ...this.parts.gliders.children]) mergeStatic(m);
    pack(this.parts.plaza);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    light(lamp, night, '#ffd98a', 1.5);
    light(pane, night, '#ffbf6a', 1);
    light(soap, night, '#c9c6ae', 0.95);
    light(soapPlain, night, '#c9c6ae', 0.95);
    // 岩山がせり上がり、像の衣が足もとから立ち上がる
    this.parts.ground.scale.y = 0.12 + 0.88 * growth(minutes, 5, 140);
    this.parts.body.scale.set(SIZE, SIZE * (0.1 + 0.9 * growth(minutes, 215, 300)), SIZE);
    const go = 0.5 - 0.5 * Math.cos(time * 0.06 + 2.0);
    const L = RAILS.curve.getLength();
    this.parts.train.children.forEach((car, i) => {
      follow(car, RAILS.curve, 0.12 + go * 0.84 - (i * 0.385) / L);
      car.position.y += 0.024;
    });
    this.parts.cabins.children.forEach((c, i) => {
      const t = 0.5 - 0.5 * Math.cos(time * 0.11 + i * 2.4 + 1);
      c.position.copy(cablePoint(i, 0.06 + t * 0.88)).add(new THREE.Vector3(i ? 0.03 : -0.03, 0, i ? 0.03 : -0.03));
      const [a, b] = [CABLE[i], CABLE[i + 1]];
      c.rotation.set(Math.sin(time * 0.9 + i) * 0.05, Math.atan2(-(b.z - a.z), b.x - a.x), 0);
    });
    this.parts.boats.children.forEach((b, i) => {
      const [bx, bz, rx, rz, speed, phase] = BOATS[i];
      const a = time * speed + phase;
      b.position.set(bx + Math.cos(a) * rx, SEA - 0.03 + Math.sin(time * 1.1 + i) * 0.006, bz + Math.sin(a) * rz);
      b.rotation.set(0.04, Math.atan2(-Math.cos(a) * rz * Math.sign(speed), -Math.sin(a) * rx * Math.sign(speed)), 0);
    });
    this.parts.gliders.children.forEach((g, i) => {
      const a = time * (0.13 - i * 0.03) + i * 2.6;
      const [x, z] = at(1.3 + Math.cos(a) * (1.9 + i * 0.5), -0.6 + Math.sin(a) * (2.0 + i * 0.4));
      const [nx, nz] = at(1.3 + Math.cos(a + 0.02) * (1.9 + i * 0.5), -0.6 + Math.sin(a + 0.02) * (2.0 + i * 0.4));
      g.position.set(x, 2.3 + i * 0.5 + Math.sin(time * 0.4 + i) * 0.16, z);
      g.rotation.set(-0.22, Math.atan2(-(nz - z), nx - x), 0);
    });
    flock(this.parts.birds, time);
    drift(this.parts.clouds, time);
    burst(this.parts.complete, time, night);
  }
}
