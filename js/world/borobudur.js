// ボロブドゥール：方形の壇と円い壇を重ねた、石の仏教遺跡
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, sugarPalms, trees, v2 } from './monument-kit.js';
import { birds, drift, flock, mist, people, place, rise, smoke, terrain, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#667f38', '#4a642e'];
const stone = () => mat('#746d62', { surface: 'stone' });
const pale = () => mat('#938a7a', { surface: 'stone' });
const dark = () => mat('#565047', { surface: 'stone' });
const lamp = new THREE.MeshStandardMaterial({ color: '#2c2926', roughness: 1 }); // 仏龕の奥
const glow = new THREE.MeshStandardMaterial({ color: '#e9d6a8', roughness: 1 }); // 灯籠
const C = 0.35; // 遺跡のまんなか（z）

// ムラピ山：左奥の火山
const PEAK = [-2.6, -4.0];
const land = (x, z) => {
  const d = Math.hypot((x - PEAK[0]) * 0.8, z - PEAK[1]);
  const cone = 2.95 * Math.max(0, 1 - d / 3.0) ** 1.75 - 0.5 * Math.max(0, 1 - d / 0.28);
  const gully = fbm3(Math.atan2(z - PEAK[1], x - PEAK[0]) * 2.6, d * 0.5, 3, 4) * 0.42 * smooth(0.2, 0.8, d) * smooth(2.6, 1.2, d);
  const near = smooth(3.9, 4.8, Math.max(Math.abs(x), Math.abs(z - C)) + Math.min(Math.abs(x), Math.abs(z - C)) * 0.25);
  return 0.1 + (Math.max(0, cone + gully * cone * 0.5) + Math.max(0, fbm3(x * 0.6, 3, z * 0.6, 3)) * 0.4 * near) * smooth(6.0, 5.1, Math.hypot(x, z));
};
function ground() {
  const [a, b, ash, rock] = [...SOIL, '#7f7468', '#5f5952'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z) => {
    const n = fbm3(x * 0.9, y, z * 0.9, 4);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, n));
    c.lerp(b, smooth(0.5, 1.2, y) * 0.8).lerp(ash, smooth(1.35, 2.0, y + n * 0.7)).lerp(rock, smooth(1.9, 2.4, y + n * 0.5));
  }, { seed: 35, base: SOIL });
}

// 角が2段に折れた、方形の壇の輪郭（s：いちばん外の幅の半分）
const SHAPE = [[0.46, 1], [0.46, 0.955], [0.72, 0.955], [0.72, 0.9], [0.9, 0.9], [0.9, 0.72], [0.955, 0.72], [0.955, 0.46], [1, 0.46]];
const plan = (s) => [0, 1, 2, 3].flatMap((k) => {
  const [c, q] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
  return [...SHAPE].reverse().map(([x, y]) => [(x * c - y * q) * s, (x * q + y * c) * s]);
});
const slab = (s, h, material, y) => {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(plan(s).map(([x, z]) => v2(x, z))), { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return mesh(geo, material, 0, y, 0);
};
// 輪郭にそって、同じ間隔で置く場所。[x, z, 外向きの角度]
function around(s, step) {
  const pts = plan(s);
  const out = [];
  pts.forEach(([x, z], i) => {
    const [nx, nz] = pts[(i + 1) % pts.length];
    const len = Math.hypot(nx - x, nz - z);
    const n = Math.round(len / step);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      out.push([x + (nx - x) * t, z + (nz - z) * t, Math.atan2(nz - z, -(nx - x))]);
    }
  });
  return out;
}

const bellGeo = new THREE.LatheGeometry([[1.12, 0], [1.12, 0.14], [1.0, 0.2], [1.02, 0.45], [0.95, 0.8], [0.72, 1.12], [0.42, 1.3], [0.36, 1.34], [0.36, 1.48], [0.16, 1.52], [0.1, 2.0], [0, 2.06]].map(([a, b]) => v2(a, b)), 16);

const LEVELS = [[3.55, 0.1, 0.3], [3.12, 0.4, 0.36], [2.72, 0.76, 0.36], [2.32, 1.12, 0.36], [1.94, 1.48, 0.34]]; // [幅の半分, 下の高さ, 段の高さ]

// 方形の壇：浮き彫りの壁と、仏像の座る龕、小さな塔が並ぶ欄楯
function level(k) {
  const [s, y, h] = LEVELS[k];
  const g = group(0, 0, C);
  g.add(slab(s + 0.07, 0.07, pale(), y), slab(s, h, stone(), y), slab(s + 0.05, 0.05, pale(), y + h - 0.062)); // 縁石は床より少し低く（同じ高さだと、ちらつく）
  const reliefs = [];
  const carved = [];
  const r = rng(k + 3);
  for (const [x, z, a] of around(s + 0.006, 0.16)) {
    if (Math.min(Math.abs(x), Math.abs(z)) < 0.3) continue;
    reliefs.push({ position: [x, y + h * 0.48, z], rotation: [0, a, 0], scale: [0.13, h * 0.46, 0.014] });
    // 浮き彫りの人や木
    for (let i = 0; i < 3; i++) carved.push({ position: [x + Math.cos(a) * (i - 1) * 0.036, y + h * (0.4 + r() * 0.06), z - Math.sin(a) * (i - 1) * 0.036], rotation: [0, a, 0], scale: [0.02, h * (0.2 + r() * 0.12), 0.034] });
  }
  g.add(instanced(unit, dark(), reliefs), instanced(unit, pale(), carved));
  if (k === 0) return g;
  // 欄楯と龕
  const niches = [];
  const holes = [];
  const buddhas = [];
  const heads = [];
  const crowns = [];
  const rail = [];
  const inset = s - 0.07;
  for (const [x, z, a] of around(inset, 0.115)) if (Math.min(Math.abs(x), Math.abs(z)) > 0.26) rail.push({ position: [x, y + h + 0.07, z], rotation: [0, a, 0], scale: [0.12, 0.14, 0.07] });
  for (const [x, z, a] of around(inset, 0.36)) {
    if (Math.min(Math.abs(x), Math.abs(z)) < 0.34) continue;
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    niches.push({ position: [x, y + h + 0.15, z], rotation: [0, a, 0], scale: [0.2, 0.3, 0.13] });
    holes.push({ position: [x + ox * 0.062, y + h + 0.15, z + oz * 0.062], rotation: [0, a, 0], scale: [0.11, 0.18, 0.012] });
    buddhas.push({ position: [x + ox * 0.07, y + h + 0.1, z + oz * 0.07], rotation: [0, a, 0], scale: [0.045, 0.045, 0.02] });
    heads.push({ position: [x + ox * 0.072, y + h + 0.175, z + oz * 0.072], scale: 0.02 });
    crowns.push({ position: [x, y + h + 0.29, z], scale: 0.062 });
  }
  g.add(instanced(unit, stone(), rail), instanced(unit, stone(), niches), instanced(unit, lamp, holes), instanced(new THREE.SphereGeometry(1, 8, 6), pale(), [...buddhas, ...heads]), instanced(bellGeo, pale(), crowns));
  return g;
}

// 四方の石段と、鬼面のアーチ門
function stairs() {
  const g = group(0, 0, C);
  const steps = [];
  const sides = [];
  const end = LEVELS.at(-1)[1] + LEVELS.at(-1)[2];
  const from = 3.9;
  const to = 1.72;
  const N = 34;
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    for (let i = 0; i < N; i++) {
      const t = i / N;
      const d = from + (to - from) * t;
      const y = 0.1 + (end - 0.1) * ((i + 1) / N);
      steps.push({ position: [ox * d, y - 0.13, oz * d], rotation: [0, a, 0], scale: [0.34, 0.26, (from - to) / N + 0.02], color: i % 2 ? '#ffffff' : '#ddd8d0' });
      for (const s of [-1, 1]) sides.push({ position: [ox * d + oz * s * 0.21, y - 0.08, oz * d - ox * s * 0.21], rotation: [0, a, 0], scale: [0.09, 0.32, (from - to) / N + 0.02] });
    }
    for (const [d, y] of [[3.02, 0.92], [2.22, 1.66]]) {
      const gate = place(group(), ox * d, y - 0.05, oz * d, a);
      const arch = new THREE.Shape([[-0.3, 0], [-0.3, 0.5], [-0.24, 0.62], [-0.12, 0.72], [0, 0.86], [0.12, 0.72], [0.24, 0.62], [0.3, 0.5], [0.3, 0]].map(([x, h]) => v2(x, h)));
      arch.holes.push(new THREE.Shape([[-0.14, 0.001], [-0.14, 0.36], [-0.07, 0.46], [0.07, 0.46], [0.14, 0.36], [0.14, 0.001]].map(([x, h]) => v2(x, h))));
      gate.add(mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.16, bevelEnabled: false }), stone(), 0, 0, -0.08), box(0.13, 0.12, 0.05, pale(), 0, 0.5, 0.09), mesh(new THREE.SphereGeometry(0.02, 8, 6), dark(), -0.03, 0.57, 0.12), mesh(new THREE.SphereGeometry(0.02, 8, 6), dark(), 0.03, 0.57, 0.12));
      g.add(gate);
    }
    for (const s of [-1, 1]) {
      // 石の獅子
      const lion = place(group(), ox * 4.02 + oz * s * 0.3, 0.1, oz * 4.02 - ox * s * 0.3, a);
      lion.add(box(0.15, 0.09, 0.18, stone()), box(0.09, 0.15, 0.12, pale(), 0, 0.09, 0), mesh(new THREE.SphereGeometry(0.06, 10, 8), pale(), 0, 0.28, 0.04));
      g.add(lion);
    }
  }
  g.add(instanced(unit, stone(), steps), instanced(unit, dark(), sides));
  return g;
}

const DECK = 1.82;
const RINGS = [[1.4, 24, 0], [1.03, 18, 0.13], [0.68, 12, 0.26]]; // [半径, 塔の数, 高さ]
const disc = (r, h, y) => group(0, 0, 0, mesh(new THREE.CylinderGeometry(r, r + 0.03, h, 72), stone(), 0, y + h / 2, 0), mesh(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.03, 72), pale(), 0, y + h - 0.003, 0));
const circles = () => group(0, DECK, C, ...RINGS.map(([r, , y]) => disc(r + 0.17, 0.13, y)));

// 透かしの入った釣鐘形の塔。中に仏像が座る
function bells(k) {
  const [r, n, y] = RINGS[k];
  const at = Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const g = group(0, DECK + y + 0.13, C);
  g.add(instanced(bellGeo, pale(), at.map(([x, z]) => ({ position: [x, 0, z], scale: 0.125 }))));
  const holes = [];
  for (const [x, z] of at) for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) {
    const a = ((i + (j % 2) * 0.5) / 12) * Math.PI * 2;
    const d = [0.127, 0.127, 0.122, 0.109][j];
    holes.push({ position: [x + Math.cos(a) * d, 0.036 + j * 0.026, z + Math.sin(a) * d], rotation: [0, -a, Math.PI / 4], scale: [0.012, 0.013, 0.013] });
  }
  g.add(instanced(unit, lamp, holes));
  return g;
}
function mainStupa() {
  const g = group(0, DECK + 0.39, C);
  g.add(lathe([[0.5, 0], [0.5, 0.06], [0.45, 0.08], [0.45, 0.14], [0.48, 0.16], [0.42, 0.2], [0.44, 0.34], [0.42, 0.52], [0.33, 0.7], [0.2, 0.8], [0.13, 0.82], [0, 0.82]], pale(), 40), box(0.2, 0.13, 0.2, stone(), 0, 0.81, 0), lathe([[0.1, 0.94], [0.085, 1.0], [0.055, 1.36], [0, 1.4]], pale(), 8));
  for (const y of [0.24, 0.6]) g.add(mesh(new THREE.TorusGeometry(y < 0.3 ? 0.435 : 0.4, 0.012, 6, 40).rotateX(Math.PI / 2), stone(), 0, y, 0));
  return g;
}

// 参道の石畳と石灯籠
function approach() {
  const g = group();
  const r = rng(2);
  const slabs = [];
  for (let i = 0; i < 9; i++) for (let k = -2; k <= 2; k++) slabs.push({ position: [k * 0.17, 0.12, 4.45 + i * 0.14], rotation: [0, 0, 0], scale: [0.16, 0.04, 0.13], color: r() > 0.5 ? '#ffffff' : '#ddd6ca' });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const x = s * (0.65 + i * 0.0);
    const z = 4.5 + i * 0.3;
    if (z > 5.45) continue;
    g.add(box(0.1, 0.06, 0.1, stone(), x, 0.08, z), box(0.05, 0.14, 0.05, pale(), x, 0.14, z), box(0.085, 0.075, 0.085, glow, x, 0.28, z), mesh(new THREE.ConeGeometry(0.09, 0.07, 4).rotateY(Math.PI / 4), stone(), x, 0.39, z));
  }
  g.add(instanced(unit, pale(), slabs));
  return g;
}

// 水田と、高床の家
function fields() {
  const g = group();
  const r = rng(8);
  const plants = [];
  const wet = mat('#7c9a86', { roughness: 0.12, metalness: 0.2 });
  for (const [x, z, w, d, turn] of [[4.75, 1.2, 0.8, 0.62, 0.1], [4.85, 0.45, 0.75, 0.6, 0.1], [4.8, -0.35, 0.8, 0.66, 0.05], [4.55, -1.15, 0.8, 0.62, -0.05]]) {
    const f = place(group(), x, 0.1, z, turn);
    f.add(box(w, 0.08, d, mat('#6f7a3f', { surface: 'soil' }), 0, -0.01, 0), box(w - 0.08, 0.02, d - 0.08, wet, 0, 0.065, 0));
    g.add(f);
    for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) plants.push({ position: [x + (i / 7 - 0.5) * (w - 0.16), 0.22, z + (k / 5 - 0.5) * (d - 0.16)], scale: [0.018, 0.11 + r() * 0.04, 0.018], color: ['#9ab64f', '#84a243', '#aebd5f'][Math.floor(r() * 3)] });
  }
  g.add(instanced(new THREE.ConeGeometry(1, 1, 4), mat('#fdfdfd'), plants), people([[4.65, 0.16, 0.85, '#a84a3a'], [4.95, 0.16, -0.1, '#3f6a75']], { hats: true, s: 0.9 }));
  return g;
}

export default class Borobudur extends StagedWorld {
  static staticParts = ['island', 'base', 'second', 'third', 'fourth', 'fifth', 'circles', 'bellsOuter', 'bellsInner', 'mainStupa', 'stairs', 'approach', 'fields'];
  constructor(scene) {
    const away = (x, z) => {
      const [a, b] = [Math.abs(x), Math.abs(z - C)];
      return Math.max(a, b) + Math.min(a, b) * 0.25;
    };
    const open = (x, z) => away(x, z) > 4.05 && !(Math.abs(x) < 0.85 && z > 3.8) && !(x > 4.1 && z > -1.7 && z < 1.8);
    super(scene, getWorld('borobudur').stages, {
      island: islandBase({ seed: 35, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#77706a' }),
      ground: ground(),
      grass: grass(roundOutline(35), { seed: 35, count: 2400, height: 0.11, heightAt: land, avoid: (x, z) => !open(x, z) || land(x, z) > 1.7 }),
      base: level(0),
      second: level(1),
      palms: sugarPalms([[-1.5, land(-1.5, 5.1), 5.1, 0.62], [1.6, land(1.6, 5.15), 5.15, 0.68], [2.25, land(2.25, 4.85), 4.85, 0.55], [-2.3, land(-2.3, 4.85), 4.85, 0.6], [-5.0, land(-5.0, 1.7), 1.7, 0.62], [4.4, land(4.4, 2.5), 2.5, 0.6], [-5.2, land(-5.2, 0.7), 0.7, 0.55]]),
      third: level(2),
      fourth: level(3),
      stairs: stairs(),
      fifth: level(4),
      jungle: trees(scatter(62, { seed: 36, radius: 5.65, size: [0.24, 0.46], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => open(x, z) && away(x, z) > 4.3 && land(x, z) < 1.3 }), { colors: ['#4d7433', '#3c612b', '#5f8440', '#335526'], seed: 37 }),
      circles: circles(),
      bellsOuter: bells(0),
      bellsInner: group(0, 0, 0, bells(1), bells(2)),
      mainStupa: mainStupa(),
      fields: fields(),
      approach: group(0, 0, 0, approach(), people([[0.1, 0.14, 4.9, '#d98a2b'], [-0.12, 0.14, 5.05, '#d98a2b'], [0.15, 0.14, 5.2, '#d98a2b'], [0.45, 0.14, 4.6, '#3f6a8a']])),
      complete: group(0, 0, 0, smoke([[PEAK[0], land(...PEAK) - 0.05, PEAK[1]]], { size: 1.1 }), mist([[-3.9, 0.75, -2.4, 1.0], [3.4, 0.7, -3.4, 1.1], [-4.2, 0.55, 2.7, 0.9]], { opacity: 0.06 }), birds(7, [0.4, 4.3, 0.3])),
    });
  }

  tick(minutes, time) {
    const lit = minutes >= 600 && ambience.night;
    lamp.emissive.set(lit ? '#d9822e' : '#000000');
    glow.emissive.set(lit ? '#ffb65a' : '#000000');
    const [plume, clouds, flying] = this.parts.complete.children;
    rise(plume, time);
    drift(clouds, time);
    flock(flying, time);
  }
}
