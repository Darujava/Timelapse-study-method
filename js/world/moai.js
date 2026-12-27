// イースター島：海を背に立ちならぶ、15体のモアイ
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, lattice, leafMat, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, datePalms, scatter, trees, water } from './monument-kit.js';
import { birds, flock, hull, painted, people, place, unit } from './scenery-kit.js';
import { glow, light, openWater, oval, slab } from './europe-kit.js';
import { campfire } from './savanna-kit.js';
import { horse, relief } from './america-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#8f9550', '#74803f'];
const SEED = 181;
const SEA = 0.13;
const flame = glow('#e08a3c');
const starlight = new THREE.MeshBasicMaterial({ color: '#f3f0ff', transparent: true, opacity: 0, depthWrite: false });

// ---- 島の形 ----（u：手前へ、v：右へ。モアイは手前を向き、海は背中側）
const K = Math.SQRT1_2;
const at = (u, v) => [(u + v) * K, (u - v) * K];
const toUV = (x, z) => [(x + z) * K, (x - z) * K];
const TURN = Math.PI / 4;
const AHU = { u: -1.35, v0: -3.75, v1: 1.75 };
const VOLCANO = [0.2, 3.55]; // ラノ・ララク
const RIM = 0.86; // 火口のふちの半径
const shore = (x, z) => {
  const [u, v] = toUV(x, z);
  return u + 2.35 + fbm3(x * 0.7, 2, z * 0.7, 4) * 1.1 + 0.05 * v + smooth(1.6, 3.2, v) * 1.1;
};
const cone = (x, z) => {
  const [u, v] = toUV(x, z);
  const [du, dv] = [u - VOLCANO[0], v - VOLCANO[1]];
  const a = Math.atan2(dv, du);
  const d = Math.hypot(du, dv) * (1 + fbm3(Math.cos(a) * 1.4, 7, Math.sin(a) * 1.4, 3) * 0.3);
  // 石切り場の側は、切り立った崖
  const steep = smooth(-0.1, 0.9, Math.cos(a + 0.55));
  const high = 1.25 + steep * 0.42 + fbm3(Math.cos(a) * 1.5, 3, Math.sin(a) * 1.5, 2) * 0.32;
  const out = Math.max(0, 1 - Math.max(0, d - RIM) / (1.55 - steep * 0.15)) ** (1.35 + steep * 0.65);
  return d < RIM ? 0.62 + (high - 0.62) * smooth(RIM * 0.55, RIM, d) : high * out;
};
const land = (x, z) => {
  const s = shore(x, z);
  const [u, v] = toUV(x, z);
  const calm = smooth(0.35, 0.9, Math.abs(u - AHU.u - 0.2)) + smooth(-0.1, 0.4, v - AHU.v1) + smooth(0.1, -0.4, v - AHU.v0);
  let y = 0.42 + Math.max(0, fbm3(x * 0.55, 4, z * 0.55, 3)) * 0.45 * Math.min(1, calm);
  y = 0.02 + (y - 0.02) * smooth(-0.05, 0.4, s) - smooth(0.05, -0.5, s) * 0.3;
  return Math.max(y, cone(x, z) + 0.12);
};
const ground = () => {
  const [a, b, dry, tuff, stain, black, bed, red] = [...SOIL, '#b3a462', '#9a8c72', '#6b6153', '#45403c', '#3f6c74', '#95644a'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8).lerp(dry, smooth(-0.1, 0.3, fbm3(x * 0.9, 6, z * 0.9, 3)) * 0.65);
    c.lerp(red, smooth(0.2, 0.42, fbm3(x * 1.3, 11, z * 1.3, 3)) * 0.55);
    const cliff = smooth(0.74, 0.5, ny + fbm3(x * 2, y, z * 2, 3) * 0.25) * smooth(0.55, 0.8, y);
    c.lerp(tuff, cliff).lerp(stain, cliff * smooth(0, 0.35, noise3(x * 5, y * 0.8, z * 5)) * 0.8);
    const s = shore(x, z);
    c.lerp(black, smooth(0.34, 0.12, s) * smooth(0.6, 0.35, y) * 0.9).lerp(bed, smooth(-0.05, -0.3, s) * smooth(0.12, 0.04, y));
  }, { seed: SEED, n: 175, surface: 'soil', base: SOIL });
};
// 溶岩の磯
function lava() {
  const r = rng(9);
  const list = [];
  for (let i = 0; i < 9000 && list.length < 230; i++) {
    const [x, z] = [(r() - 0.5) * 11.6, (r() - 0.5) * 11.6];
    const s = shore(x, z);
    if (Math.hypot(x, z) > 5.65 || s < -0.12 || s > 0.24 || cone(x, z) > 0.4) continue;
    const k = 0.05 + r() ** 2 * 0.13;
    list.push({ position: [x, SEA + s * 0.5, z], rotation: [r() * 6, r() * 6, 0], scale: [k * 1.2, k * 0.8, k], color: ['#5b544e', '#46413d', '#736a60'][i % 3] });
  }
  return instanced(rockGeometry(52, 1), rockMat(), list);
}
// 磯にくだける白い波
const foam = mat('#f4f8f7', { transparent: true, opacity: 0.55, depthWrite: false });
function surf() {
  const r = rng(13);
  const list = [];
  for (let i = 0; i < 12000 && list.length < 260; i++) {
    const [x, z] = [(r() - 0.5) * 11.6, (r() - 0.5) * 11.6];
    const s = shore(x, z);
    if (Math.hypot(x, z) > 5.7 || s < -0.26 || s > -0.05) continue;
    list.push({ position: [x, SEA + 0.008, z], rotation: [0, r() * 6, 0], scale: [0.06 + r() * 0.08, 0.008, 0.03 + r() * 0.03] });
  }
  const im = instanced(new THREE.SphereGeometry(1, 8, 5), foam, list);
  im.castShadow = false;
  return im;
}

// ---- モアイ ----
// 高さ 1、正面は +z。kind で、顔の長さや体の太さを少しずつ変える
const WIDE = [[0, 0.185], [0.12, 0.18], [0.35, 0.172], [0.5, 0.188], [0.56, 0.17], [0.6, 0.125], [0.64, 0.137], [0.72, 0.134], [0.82, 0.126], [0.885, 0.138], [0.93, 0.128], [0.975, 0.112], [1, 0.07]];
const DEEP = [[0, 0.135], [0.15, 0.158], [0.3, 0.155], [0.5, 0.125], [0.58, 0.1], [0.64, 0.118], [0.8, 0.112], [0.9, 0.122], [0.97, 0.1], [1, 0.06]];
const along = (list, y) => {
  for (let i = 1; i < list.length; i++) if (y <= list[i][0]) return list[i - 1][1] + (list[i][1] - list[i - 1][1]) * smooth(0, 1, (y - list[i - 1][0]) / (list[i][0] - list[i - 1][0]));
  return list.at(-1)[1];
};
const shapes = new Map();
function moaiGeometry(id) {
  if (shapes.has(id)) return shapes.get(id);
  const kind = parseInt(id, 10);
  const [SEG, ROWS] = [44, 54];
  const bump = (v, m, w) => Math.exp(-(((v - m) / w) ** 2));
  const shade = [];
  const rows = Array.from({ length: ROWS + 1 }, (_, j) => {
    const y = 1 - j / ROWS;
    const wide = along(WIDE, y) * (1 + [0, 0.07, -0.05][kind] * (y < 0.58 ? 1 : 0.5));
    const deep = along(DEEP, y);
    const lean = 0.03 * smooth(0.55, 0.7, y) - 0.02 * smooth(0.88, 1, y);
    return Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const q = 3.2 - 1.1 * smooth(0.9, 0.98, y);
      const box4 = (Math.abs(c) ** q + Math.abs(s) ** q) ** (-1 / q); // 角ばった断面
      let [x, z] = [c * box4 * wide, s * box4 * deep];
      const p = x / wide;
      let dark = 0;
      if (s > 0) {
        const f = smooth(0, 0.35, s);
        // 顔：張り出した眉、長い鼻、くぼんだ目、結んだ唇、角ばったあご
        const nose = bump(p, 0, 0.2) * smooth(0.695, 0.715, y) * smooth(0.9, 0.86, y);
        z += f * (nose * (0.02 + 0.034 * smooth(0.88, 0.72, y)) + bump(y, 0.885, 0.018) * 0.03 * smooth(1, 0.8, Math.abs(p)));
        z += f * (bump(p, 0.24, 0.09) + bump(p, -0.24, 0.09)) * bump(y, 0.718, 0.014) * 0.02;
        const eye = (bump(p, 0.48, 0.24) + bump(p, -0.48, 0.24)) * bump(y, 0.845, 0.024);
        z -= f * eye * 0.04;
        z += f * bump(p, 0, 0.45) * (bump(y, 0.683, 0.009) * 0.02 + bump(y, 0.659, 0.009) * 0.019) + f * bump(p, 0, 0.6) * bump(y, 0.63, 0.014) * 0.018;
        dark += eye * 0.75 + bump(p, 0, 0.5) * bump(y, 0.671, 0.006) * 0.7 + bump(y, 0.6, 0.022) * 0.5;
        // 腹の前で指先をそろえる、細長い手
        const hand = bump(y, 0.1 + 0.02 * Math.abs(p), 0.022) * smooth(0.95, 0.75, Math.abs(p)) * smooth(0.06, 0.14, Math.abs(p));
        z += f * (hand * 0.018 + bump(p, 0, 0.07) * bump(y, 0.17, 0.014) * 0.014);
        dark += (bump(y, 0.137, 0.01) + bump(y, 0.066, 0.01)) * smooth(0.9, 0.7, Math.abs(p)) * 0.4;
      }
      // 体のわきに沿う腕と、長くたれた耳
      const arm = smooth(0.7, 0.95, Math.abs(p)) * bump(z / deep, 0.1, 0.42) * smooth(0.08, 0.13, y) * smooth(0.55, 0.48, y);
      const ear = smooth(0.8, 0.98, Math.abs(p)) * bump(z / deep, -0.05, 0.3) * smooth(0.675, 0.7, y) * smooth(0.905, 0.88, y);
      x += Math.sign(x) * (arm * 0.02 + ear * (0.017 + 0.01 * bump(y, 0.71, 0.025)));
      dark += (smooth(0.62, 0.7, Math.abs(p)) * smooth(0.8, 0.72, Math.abs(p)) * smooth(0.12, 0.18, y) * smooth(0.52, 0.46, y)) * (s > 0 ? 0.45 : 0.2);
      const worn = fbm3(x * 7 + kind * 3, y * 6, z * 7, 3) * 0.02;
      shade.push(dark);
      return [x * (1 + worn), y + fbm3(x * 9, kind, z * 9, 2) * 0.01, z * (1 + worn) + lean];
    });
  });
  // 頭のてっぺんをふさぐ
  const top = rows[0];
  const [mx, my, mz] = [0, 1, 2].map((k) => top.reduce((t, p) => t + p[k], 0) / SEG);
  const caps = [0, 0.55].map((k) => top.map((p) => [mx + (p[0] - mx) * k, my + 0.008 * (1 - k), mz + (p[2] - mz) * k]));
  rows.unshift(...caps);
  shade.unshift(...new Array(SEG * 2).fill(0));
  const geo = lattice(rows, null);
  const [stone, light2, stain, moss] = ['#94897a', '#b3a893', '#544d44', '#a7a17c'].map((c) => new THREE.Color(c));
  let k = 0;
  paint(geo, (c, x, y, z, ny) => {
    c.copy(stone).lerp(light2, smooth(-0.05, 0.3, fbm3(x * 6 + kind, y * 5, z * 6, 3)) * 0.8);
    c.lerp(stain, smooth(0.02, 0.32, fbm3(x * 9, y * 1.6 + kind, z * 9, 3)) * 0.6).lerp(moss, smooth(0.3, 0.8, ny) * 0.5);
    c.lerp(stain, Math.min(0.85, shade[k++] ?? 0));
  });
  geo.userData.shared = true;
  shapes.set(kind, geo);
  // 埋もれたモアイは、見える上半分だけ
  const half = geo.clone();
  half.setIndex(Array.from(geo.index.array).slice(0, SEG * 6 * Math.round(ROWS * 0.62)));
  half.userData.shared = true;
  shapes.set(`${kind}h`, half);
  return shapes.get(id);
}
const moai = (kind, x, y, z, s, turn = 0, tilt = 0) => {
  const m = painted(moaiGeometry(kind), 'stone');
  m.position.set(x, y, z);
  m.scale.set(s, s, s);
  m.rotation.set(tilt, turn, 0, 'YXZ');
  return m;
};
const scoria = () => mat('#8f4a36', { surface: 'rock' });
// 赤い石の髷（プカオ）
const pukao = (s) => group(0, 0, 0, mesh(new THREE.CylinderGeometry(0.15 * s, 0.158 * s, 0.13 * s, 20), scoria(), 0, 0.065 * s, 0), mesh(new THREE.CylinderGeometry(0.07 * s, 0.09 * s, 0.05 * s, 14), scoria(), 0, 0.152 * s, 0));

// ---- アフ・トンガリキ：15体の並ぶ台座 ----
const DECK = 0.74;
const HEIGHTS = [1.0, 1.16, 1.08, 1.3, 1.2, 1.1, 1.42, 1.26, 1.18, 1.52, 1.24, 1.34, 1.12, 1.28, 1.04];
const SPOT = (i) => AHU.v0 + 0.2 + (i / 14) * (AHU.v1 - AHU.v0 - 0.4);
function ahu() {
  const [x, z] = at(AHU.u, (AHU.v0 + AHU.v1) / 2);
  const g = place(group(), x, 0, z, TURN);
  const L = AHU.v1 - AHU.v0;
  const stone = mat('#8b8274', { surface: 'stone' });
  // +z が手前。うしろは切り石の壁、手前は丸石の坂
  g.add(box(L, DECK - 0.3, 0.6, stone, 0, 0.3, 0));
  const r = rng(4);
  const blocks = [];
  for (let j = 0; j < 4; j++) {
    let u = -L / 2;
    while (u < L / 2 - 0.02) {
      const w = Math.min(L / 2 - u, 0.12 + r() * 0.16);
      for (const s of [-1, 1]) blocks.push({ position: [u + w / 2, 0.36 + j * 0.105, s * 0.3], scale: [w - 0.008, 0.098, 0.05 + r() * 0.02], color: ['#ffffff', '#e4dccd', '#cdc3b2', '#b8ad9b'][Math.floor(r() * 4)] });
      u += w;
    }
  }
  g.add(instanced(unit, stone, blocks));
  const cobbles = [];
  for (let i = 0; i < 520; i++) {
    const t = r();
    const s = 0.035 + r() * 0.045;
    cobbles.push({ position: [(r() - 0.5) * (L + 0.1), 0.42 + (1 - t) * 0.26, 0.34 + t * 0.62], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.2, s * 0.7, s], color: ['#a59a8a', '#8d8375', '#766c60', '#b8ad9b'][i % 4] });
  }
  const ramp = mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-L / 2, 0.7, 0.3, -L / 2, 0.38, 1.0, L / 2, 0.38, 1.0, -L / 2, 0.7, 0.3, L / 2, 0.38, 1.0, L / 2, 0.7, 0.3]), 3)), mat('#7f7667', { surface: 'soil' }));
  ramp.geometry.computeVertexNormals();
  ramp.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
  g.add(ramp, instanced(rockGeometry(53, 1), rockMat(), cobbles));
  return g;
}
function row() {
  const g = group();
  HEIGHTS.forEach((h, i) => {
    const [x, z] = at(AHU.u, SPOT(i));
    const one = group(x, DECK - 0.02, z);
    one.add(moai(i % 3, 0, 0, 0, h * 0.84, TURN + (((i * 7) % 5) - 2) * 0.02));
    g.add(one);
  });
  return g;
}
function topknots() {
  // 右から2番目だけが、赤い髷をのせている
  const [x, z] = at(AHU.u, SPOT(13));
  const s = HEIGHTS[13] * 0.84;
  const g = group(0, 0, 0, place(pukao(s), x + 0.012, DECK + s * 0.965, z + 0.012, TURN));
  // 地面に転がったままの髷
  for (const [u, v, a] of [[0.35, -2.6, 0.3], [0.55, -2.2, 1.2], [0.25, 1.35, 2.0]]) {
    const [px, pz] = at(u, v);
    const p = place(pukao(1.05), px, land(px, pz) + 0.02, pz, a);
    if (a > 1) { p.rotation.z = Math.PI / 2; p.position.y += 0.1; }
    g.add(p);
  }
  return g;
}

// ---- ラノ・ララク ----
const QUARRY = [];
{
  const r = rng(23);
  for (let i = 0; i < 4000 && QUARRY.length < 17; i++) {
    const [u, v] = [VOLCANO[0] + 0.35 + r() * 1.9, VOLCANO[1] - 1.75 + r() * 2.2];
    const [x, z] = at(u, v);
    const y = land(x, z);
    const [fx, fz] = at(u + 0.16, v);
    if (y < 0.56 || y > 1.3 || y - land(fx, fz) > 0.17 || Math.hypot(u - VOLCANO[0], v - VOLCANO[1]) < RIM + 0.12 || Math.hypot(x, z) > 5.2 || QUARRY.some((q) => Math.hypot(q[0] - x, q[2] - z) < 0.34)) continue;
    QUARRY.push([x, y, z, 0.62 + r() * 0.42, TURN + (r() - 0.5) * 1.1, (r() - 0.35) * 0.34, i % 3]);
  }
}
const buried = () => group(0, 0, 0, ...QUARRY.map(([x, y, z, s, turn, tilt, kind]) => moai(`${kind}h`, x, y - s * 0.56, z, s, turn, tilt)));
function lake() {
  const [x, z] = at(...VOLCANO);
  const m = slab(oval(0.74, 0.74, 48, x, z), 0.02, water('#3d7280'), 0.79);
  m.castShadow = false;
  const r = rng(31);
  const reeds = [];
  for (let i = 0; i < 420; i++) {
    const a = r() * 6.283;
    const d = 0.36 + r() * 0.24;
    if (fbm3(Math.cos(a) * 1.5, 3, Math.sin(a) * 1.5, 2) < -0.1) continue;
    reeds.push({ position: [x + Math.cos(a) * d, 0.85, z + Math.sin(a) * d], rotation: [(r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3], scale: [0.006, 0.09 + r() * 0.06, 0.006], color: ['#8fa04c', '#6f8a3c', '#b0a55a'][i % 3] });
  }
  return group(0, 0, 0, m, instanced(unit, mat('#ffffff'), reeds));
}
// 岩から切り出しかけの、あおむけの大きなモアイ
function unfinished() {
  const [u, v] = [VOLCANO[0] + 1.32, VOLCANO[1] + 0.25];
  const [[x, z], [x1, z1], [x2, z2]] = [at(u, v), at(u + 0.3, v), at(u - 0.3, v)];
  const slope = Math.atan2(land(x2, z2) - land(x1, z1), 0.6);
  return group(0, 0, 0, moai(1, x1, land(x1, z1) - 0.03, z1, 0.95, TURN, slope - Math.PI / 2));
}

// ---- 目のあるモアイ ----
const LONE = [2.35, -2.35];
function lone() {
  const [x, z] = at(...LONE);
  const y = land(x, z);
  const s = 1.25;
  const g = place(group(), x, y, z, TURN + 0.35);
  g.add(box(0.9, 0.16, 0.62, mat('#8b8274', { surface: 'stone' }), 0, -0.04, 0), moai(2, 0, 0.11, 0, s), place(pukao(s), 0, 0.11 + s * 0.965, 0.012));
  // 白いサンゴの目
  for (const e of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(1, 14, 10), mat('#f4efe2'), e * 0.066, 0.11 + s * 0.846, 0.142);
    eye.scale.set(0.034, 0.018, 0.016);
    const pupil = mesh(new THREE.SphereGeometry(1, 10, 8), mat('#3a2a24'), e * 0.066, 0.11 + s * 0.849, 0.156);
    pupil.scale.set(0.012, 0.012, 0.006);
    g.add(eye, pupil);
  }
  const r = rng(7);
  g.add(instanced(rockGeometry(53, 1), rockMat(), Array.from({ length: 70 }, () => {
    const a = r() * 6.283;
    const k = 0.03 + r() * 0.05;
    return { position: [Math.cos(a) * (0.46 + r() * 0.12), 0.02 + r() * 0.05, Math.sin(a) * (0.33 + r() * 0.12)], rotation: [r() * 6, r() * 6, 0], scale: k, color: ['#a59a8a', '#8d8375', '#766c60'][Math.floor(r() * 3)] };
  })));
  return g;
}

// ---- 村のくらし ----
// 舟をふせた形の、草ぶきの家
function houses() {
  const g = group();
  for (const [u, v, turn, s] of [[1.35, -3.65, 0.2, 1], [2.0, -3.95, 0.55, 0.85], [3.35, 1.55, -0.5, 1], [3.75, 0.85, -0.2, 0.85]]) {
    const [x, z] = at(u, v);
    const h = place(group(), x, land(x, z) - 0.02, z, TURN + turn);
    const roof = mesh(new THREE.SphereGeometry(1, 30, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#a3905c', { surface: 'thatch' }));
    roof.scale.set(0.5 * s, 0.2 * s, 0.17 * s);
    h.add(roof, box(0.09 * s, 0.075 * s, 0.05 * s, mat('#3a3128'), 0, 0, 0.15 * s), slab(oval(0.56 * s, 0.23 * s, 40), 0.035, mat('#8b8274', { surface: 'stone' }), 0));
    for (let i = -4; i <= 4; i++) h.add(beam([i * 0.1 * s, 0.03, -0.17 * s * Math.sqrt(1 - (i / 5.2) ** 2)], [i * 0.1 * s, 0.03, 0.17 * s * Math.sqrt(1 - (i / 5.2) ** 2)], 0.006, mat('#6f5a3c'), 0.006, 4));
    g.add(h);
  }
  return g;
}
// 鳥人の彫られた岩
function petroglyphs() {
  const g = group();
  const [line] = [mat('#d9d0bd')];
  for (const [u, v, s, turn] of [[1.75, 1.35, 1, 0.3], [2.35, 1.95, 0.75, -0.4], [1.15, 2.0, 0.7, 1.1]]) {
    const [x, z] = at(u, v);
    const p = place(group(), x, land(x, z) + 0.02, z, TURN + turn);
    const rock = mesh(rockGeometry(54, 3), mat('#6f665b', { surface: 'rock' }), 0, 0, 0);
    rock.scale.set(0.36 * s, 0.1 * s, 0.27 * s);
    p.add(rock);
    // うずくまる鳥人と、卵
    const draw = (points, r = 0.009) => p.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([a, b]) => new THREE.Vector3(a * s, 0.107 * s - (a * a * 0.32 + b * b * 0.55) * s, b * s))), 24, r * s, 5), line));
    draw([[-0.13, 0.1], [-0.15, 0.0], [-0.07, -0.07], [0.02, -0.04], [0.04, 0.04], [-0.03, 0.11], [-0.12, 0.11]]);
    draw([[0.02, -0.04], [0.06, -0.11], [0.13, -0.1], [0.2, -0.05], [0.17, -0.02]]);
    draw([[0.04, 0.03], [0.12, 0.05], [0.15, 0.0]]);
    const egg = mesh(new THREE.TorusGeometry(0.026 * s, 0.008 * s, 5, 16).rotateX(Math.PI / 2), line, 0.18 * s, 0.089 * s, 0.03 * s);
    p.add(egg);
    g.add(p);
  }
  return g;
}
// 張り出しのある、アシと木の舟
function canoe() {
  const g = group();
  const [wood, sail] = [mat('#7d5a3a', { surface: 'wood' }), mat('#d9c08c', { side: THREE.DoubleSide, surface: 'thatch' })];
  g.add(hull(0.72, 0.12, 0.08, wood), beam([-0.2, 0.05, 0.2], [0.22, 0.05, 0.2], 0.016, wood, 0.012, 7), beam([-0.12, 0.09, 0], [-0.12, 0.055, 0.2], 0.007, wood), beam([0.12, 0.09, 0], [0.12, 0.055, 0.2], 0.007, wood), beam([0.06, 0.05, 0], [0.06, 0.52, 0], 0.009, wood, 0.006));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.06, 0.1, 0, -0.08, 0.58, 0.02, 0.16, 0.56, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  geo.computeVertexNormals();
  g.add(mesh(geo, sail), people([[-0.16, 0.06, 0, '#a3553c'], [0.2, 0.06, 0, '#c9a25a']], { s: 0.8 }));
  return g;
}
const FIRE = [2.75, -0.35];
function gathering() {
  const [x, z] = at(...FIRE);
  const y = land(x, z);
  const g = group(0, 0, 0, campfire(x, y + 0.005, z, flame, 1.7));
  // たき火をかこむ踊り手：羽のかんむりと草の腰みの
  const list = [];
  const [skirts, feathers] = [[], []];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const [px, pz] = [x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5];
    const h = land(px, pz);
    list.push([px, h, pz, '#9a6242']);
    skirts.push({ position: [px, h + 0.05, pz], scale: [0.045, 0.065, 0.045], color: i % 2 ? '#d9c68c' : '#c9ad6a' });
    for (const o of [-0.012, 0, 0.012]) feathers.push({ position: [px + o, h + 0.2, pz], rotation: [0, 0, -o * 22], scale: [0.007, 0.05, 0.004], color: ['#f4efe2', '#c8443a', '#f4efe2'][i % 3] });
  }
  g.add(people(list), instanced(new THREE.ConeGeometry(1, 1, 10), mat('#ffffff', { surface: 'thatch' }), skirts), instanced(unit, mat('#ffffff'), feathers));
  return g;
}
const TORCHES = [[-0.15, -3.5], [-0.15, -2.2], [-0.15, -0.9], [-0.15, 0.4], [-0.15, 1.6], [2.0, -1.75], [2.75, -2.75], [1.9, 0.35], [3.35, 0.2]];
function torches() {
  const g = group();
  for (const [u, v] of TORCHES) {
    const [x, z] = at(u, v);
    const y = land(x, z);
    g.add(beam([x, y - 0.02, z], [x, y + 0.3, z], 0.012, mat('#5f4632', { surface: 'wood' }), 0.015, 6), mesh(new THREE.CylinderGeometry(0.034, 0.018, 0.045, 8), mat('#41342a'), x, y + 0.315, z), mesh(new THREE.ConeGeometry(0.024, 0.085, 7), flame, x, y + 0.37, z));
  }
  return g;
}
// 夜空いっぱいの星（天の川は、ならんだモアイの上をななめに流れる）
function sky() {
  const r = rng(88);
  const list = [];
  for (let i = 0; i < 520; i++) {
    const band = i % 5 < 3;
    const t = r() * 2 - 1;
    const [u, v, y] = band ? [-3.4 + (r() - 0.5) * 0.9, t * 5.4, 4.1 + t * 1.5 + (r() + r() + r() - 1.5) * 0.75] : [-4.2 + r() * 3.4, t * 5.4, 2.9 + r() * 3.2];
    const [x, z] = at(u, v);
    list.push({ position: [x, y, z], scale: 0.006 + r() ** 5 * 0.018 });
  }
  const im = instanced(new THREE.IcosahedronGeometry(1, 0), starlight, list);
  im.castShadow = im.receiveShadow = false;
  return im;
}

const HORSES = [[0.75, -1.35, 0.6, true, '#7a4f34'], [1.05, -0.95, 2.9, false, '#5a3c2a'], [0.95, -1.75, -0.8, true, '#a87a50'], [1.6, 0.45, 1.8, false, '#8a5c3c'], [1.95, -0.65, -2.3, true, '#4a3426'], [3.6, -1.5, 0.3, true, '#9a6e48']];

export default class EasterIsland extends StagedWorld {
  static staticParts = ['island', 'ahu', 'topknots', 'unfinished', 'lone', 'houses', 'petroglyphs', 'torches'];
  constructor(scene) {
    const near = (u, v, [a, b], d) => Math.hypot(u - a, v - b) < d;
    const open = (x, z) => {
      const [u, v] = toUV(x, z);
      if (shore(x, z) < 0.4 || Math.hypot(x, z) > 5.7) return false;
      if (u > AHU.u - 0.45 && u < AHU.u + 1.1 && v > AHU.v0 - 0.15 && v < AHU.v1 + 0.15) return false;
      return !near(u, v, LONE, 0.62) && !near(u, v, FIRE, 0.62) && !near(u, v, VOLCANO, 0.9);
    };
    const hut = (u, v) => [[1.35, -3.65], [2.0, -3.95], [3.35, 1.55], [3.75, 0.85]].some((p) => near(u, v, p, 0.62));
    const grove = (x, z) => { const [u, v] = toUV(x, z); return open(x, z) && !hut(u, v) && ((v < -3.0 && u > 0.2) || (u > 3.6 && v > 1.9) || (u > 4.0 && v < -1.9)); };
    super(scene, getWorld('moai').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#5f574f', soil: '#7d4a36', moss: '#7d7a48' }),
      ground: ground(),
      water: openWater(land, SEA, { seed: SEED, deep: '#175a86', shallow: '#4fa6b4', depth: 0.34, only: (x, z) => shore(x, z) < 0.22 }),
      lava: lava(),
      grass: grass(roundOutline(SEED), { seed: SEED, count: 1700, height: 0.085, colors: ['#b3a75e', '#9a9a50', '#8f9650', '#c4b56e'], heightAt: (x, z) => land(x, z) - 0.01, avoid: (x, z) => !open(x, z) || hut(...toUV(x, z)) || cone(x, z) > 0.95 }),
      ahu: ahu(),
      row: row(),
      lake: lake(),
      buried: buried(),
      surf: surf(),
      topknots: topknots(),
      unfinished: unfinished(),
      palms: datePalms(scatter(24, { seed: 183, radius: 5.4, size: [0.3, 0.42], y: (x, z) => land(x, z) - 0.02, ok: grove }), { seed: 8, colors: ['#6f8f42', '#5f8038', '#83a050'] }),
      lone: lone(),
      houses: houses(),
      petroglyphs: petroglyphs(),
      bushes: group(0, 0, 0, trees(scatter(13, { seed: 184, radius: 5.4, size: [0.22, 0.34], y: (x, z) => land(x, z) - 0.02, ok: grove }), { seed: 185, colors: ['#6f8544', '#5d763a', '#7f9450'] }), instanced(clumpGeometry('leaf', 40), leafMat('leaf'), scatter(60, { seed: 186, radius: 5.5, size: [0.06, 0.13], y: (x, z) => land(x, z) + 0.03, ok: (x, z) => open(x, z) && !hut(...toUV(x, z)) }).map(([x, y, z, s], i) => ({ position: [x, y, z], rotation: [0, i, 0], scale: [s, s * 0.75, s], color: ['#7f9450', '#96a25a', '#6d8542'][i % 3] })))),
      horses: group(0, 0, 0, ...HORSES.map(([u, v, turn, low, color]) => { const [x, z] = at(u, v); return place(horse(0.95, color, { low }), x, land(x, z), z, turn); })),
      canoe: group(0, 0, 0, canoe(), canoe()),
      seabirds: birds(8, [-1.4, 3.1, -1.4], { color: '#3a3633', size: 0.95 }),
      gathering: gathering(),
      visitors: people([[0.15, -0.3], [0.2, -0.05], [0.1, 0.85], [0.3, -1.9], [1.85, -1.95], [1.7, 1.75], [1.95, 1.6], [0.25, 0.7]].map(([u, v], i) => { const [x, z] = at(u, v); return [x, land(x, z), z, ['#c9584a', '#3f6a8a', '#d9a441', '#ece4d3', '#4f7a5a'][i % 5]]; })),
      torches: torches(),
      complete: sky(),
    });
    for (const m of [...this.parts.horses.children, ...this.parts.canoe.children]) mergeStatic(m);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    light(flame, true, '#ff7a1e', night ? 1.8 + Math.sin(time * 9) * 0.3 : 0.5);
    this.parts.complete.visible = night;
    starlight.opacity = night ? 0.85 + Math.sin(time * 1.3) * 0.12 : 0;
    // 石像は、左から1体ずつ立ち上がる
    this.parts.row.children.forEach((m, i) => {
      const t = growth(minutes, 75 + i * 17, 88 + i * 17);
      m.visible = t > 0;
      m.scale.setScalar(Math.max(0.01, t));
    });
    this.parts.canoe.children.forEach((b, i) => {
      const a = time * (0.06 - i * 0.015) + i * 2.7;
      const f = (k) => at(-4.0 + Math.sin(k) * 0.38, -1.6 + i * 1.9 + Math.cos(k) * (1.4 - i * 0.6));
      const [[x, z], [nx, nz]] = [f(a), f(a + 0.02)];
      b.position.set(x, SEA - 0.025 + Math.sin(time * 1.3 + i) * 0.01, z);
      b.rotation.set(Math.sin(time * 0.9 + i) * 0.04, Math.atan2(-(nz - z), nx - x), Math.sin(time * 1.1 + i) * 0.04);
    });
    foam.opacity = 0.45 + Math.sin(time * 0.9) * 0.14;
    flock(this.parts.seabirds, time * 0.8);
  }
}
