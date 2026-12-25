// バオバブの並木道：赤土の道の両側に、とっくりのような太い幹がそびえる
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, lattice, leafMat, noise3, paint, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, flock, lake, painted, people, place, terrain, unit } from './scenery-kit.js';
import { campfire, zebu } from './savanna-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#a9663f', '#7f7a3c'];
const flame = new THREE.MeshStandardMaterial({ color: '#d9843a', roughness: 0.8 });
const lamp = new THREE.MeshStandardMaterial({ color: '#3a2a20', roughness: 1 }); // 家の戸口
const firefly = new THREE.MeshStandardMaterial({ color: '#a8a26a', emissive: '#e8ff8a', emissiveIntensity: 0 });

// n：道にそって手前へ、p：右へ
const at = (n, p) => [(n + p) / Math.SQRT2, (n - p) / Math.SQRT2];
const from = (x, z) => [(x + z) / Math.SQRT2, (x - z) / Math.SQRT2];
const bend = (n) => Math.sin(n * 0.42 + 0.4) * 0.22;
const WATER = 0.13;
const PONDS = [[1.9, 3.35, 0.95, 1.25], [-0.9, -3.75, 1.0, 0.85]]; // [n, p, 半径 n, 半径 p]
const pond = (x, z) => {
  const [n, p] = from(x, z);
  return PONDS.reduce((k, [a, b, ra, rb]) => Math.max(k, 1 - Math.hypot((n - a) / ra, (p - b) / rb) + fbm3(n, 3, p, 2) * 0.25), -9);
};
const road = (x, z) => {
  const [n, p] = from(x, z);
  return Math.abs(p - bend(n));
};
const land = (x, z) => 0.18 + Math.max(0, fbm3(x * 0.5, 4, z * 0.5, 4) + 0.05) * 0.45 * smooth(0.9, 2.2, road(x, z)) * smooth(-0.1, -0.7, pond(x, z)) * smooth(5.9, 4.8, Math.hypot(x, z)) - smooth(-0.1, 0.22, pond(x, z)) * 0.3 - smooth(0.4, 0.2, road(x, z)) * 0.025;
function ground() {
  const [red, green, dust, mud, rut] = [...SOIL, '#c4835a', '#6b4a30', '#91532f'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    const [n, p] = from(x, z);
    const d = road(x, z);
    c.copy(red).lerp(green, smooth(0.45, 1.2, d + fbm3(x * 1.6, 2, z * 1.6, 3) * 0.7) * 0.9);
    c.lerp(dust, smooth(0.5, 0.3, d) * 0.85).lerp(rut, smooth(0.05, 0.0, Math.abs(d - 0.16)) * 0.55 * smooth(-0.4, 0.2, noise3(n * 3, 1, p)));
    c.lerp(mud, smooth(-0.22, 0.0, pond(x, z)));
  }, { seed: 101, base: ['#8f7040', '#74703a'], surface: 'soil', seg: 220, rings: 90 });
}

// ---- バオバブ ----
// h：幹の高さ、r：幹の太さ。枝はてっぺんだけに広がる
function baobab(h, r, seed) {
  const rand = rng(seed * 31);
  const g = group();
  const SEG = 40;
  const ROWS = 34;
  const lean = [(rand() - 0.5) * 0.1, (rand() - 0.5) * 0.1];
  const belly = 0.3 + rand() * 0.25;
  const rows = [];
  for (let j = 0; j <= ROWS; j++) {
    const t = 1 - j / ROWS;
    const body = 0.66 + 0.34 * Math.exp(-(((t - belly) / 0.36) ** 2)) + 0.5 * Math.exp(-t * 24) - 0.3 * smooth(0.9, 1, t);
    rows.push(Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const fold = fbm3(c * 1.8 + seed, t * 1.3, s * 1.8, 3) * 0.24 + noise3(c * 5 + seed, t * 1.2, s * 5) * 0.05 * (1 + 2 * Math.exp(-t * 10));
      const ringed = noise3(seed, t * 17, a * 0.4) * 0.014;
      const d = r * body * (1 + fold + ringed);
      return [lean[0] * t * h * 0.5 + c * d, t * h - (j === ROWS ? 0.08 : 0), lean[1] * t * h * 0.5 + s * d];
    }));
  }
  const top = [lean[0] * h * 0.5, h, lean[1] * h * 0.5];
  const [bark, warm, grey] = ['#9b7a66', '#b98b6c', '#77655c'].map((c) => new THREE.Color(c));
  const trunk = painted(paint(lattice(rows, null), (c, x, y, z) => {
    c.copy(bark).lerp(warm, smooth(-0.1, 0.4, fbm3(x * 5 + seed, y * 1.4, z * 5, 3))).lerp(grey, smooth(0.05, 0.4, noise3(x * 9, y * 0.9 + seed, z * 9)) * 0.7);
    c.lerp(warm, smooth(0.35, 0.05, y) * 0.4);
  }), 'bark');
  g.add(trunk);
  // 枝：根のように、ねじれながら横へ広がる
  const wood = mat('#8d7162', { surface: 'bark' });
  const leaves = [];
  const limb = (p, dir, len, thick, depth) => {
    let a = p;
    let d = dir.clone();
    const STEPS = 3;
    for (let i = 0; i < STEPS; i++) {
      d.add(new THREE.Vector3((rand() - 0.5) * 0.7, (rand() - 0.42) * 0.5, (rand() - 0.5) * 0.7)).normalize();
      const b = a.clone().addScaledVector(d, len / STEPS);
      const [t0, t1] = [thick * (1 - (i / STEPS) * 0.5), thick * (1 - ((i + 1) / STEPS) * 0.5)];
      g.add(beam(a.toArray(), b.toArray(), t0, wood, t1, 6));
      a = b;
    }
    if (depth) for (let k = 0; k < 3; k++) limb(a, d.clone().add(new THREE.Vector3((rand() - 0.5) * 1.8, rand() * 0.6, (rand() - 0.5) * 1.8)).normalize(), len * 0.55, thick * 0.45, depth - 1);
    else leaves.push(a);
  };
  const count = 6 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.6;
    const start = new THREE.Vector3(top[0] + Math.cos(a) * r * 0.36, h - r * (0.1 + rand() * 0.3), top[2] + Math.sin(a) * r * 0.36);
    limb(start, new THREE.Vector3(Math.cos(a), 0.35 + rand() * 0.7, Math.sin(a)).normalize(), h * (0.15 + rand() * 0.07), r * 0.24, 1);
  }
  mergeStatic(g);
  g.add(instanced(clumpGeometry('leaf', 40), leafMat('leaf'), leaves.map((p, i) => ({ position: [p.x, p.y + 0.02, p.z], rotation: [0, i, 0], scale: [0.15, 0.075, 0.15], color: ['#6f8a42', '#5d7838', '#82994e'][i % 3] }))));
  return g;
}
// 並木：[n, 道のどちら側か, 道からの距離, 高さ, 太さ]
const AVENUE = [
  [[-1.6, -1, 0.85, 2.55, 0.27], [-1.15, 1, 0.9, 2.7, 0.28]],
  [[0.35, -1, 0.95, 2.45, 0.26], [0.75, 1, 0.98, 2.35, 0.25], [-3.1, 1, 0.8, 2.6, 0.25]],
  [[-3.4, -1, 0.85, 2.75, 0.27], [2.15, -1, 1.15, 2.1, 0.23], [-2.3, 1, 1.35, 2.2, 0.22], [-4.6, 1, 0.75, 2.4, 0.22], [2.75, 1, 1.25, 1.95, 0.21]],
];
let seed = 0;
const row = (list) => group(0, 0, 0, ...list.map(([n, side, gap, h, r]) => {
  const [x, z] = at(n, bend(n) + side * gap);
  return place(baobab(h, r, ++seed), x, land(x, z) - 0.02, z);
}));
const FAR = [[-2.9, -2.9, 1.75, 0.19], [-3.3, 2.75, 1.85, 0.2], [0.1, 4.6, 1.5, 0.17], [-4.4, -2.1, 1.7, 0.18]];
const farTrees = () => group(0, 0, 0, ...FAR.map(([n, p, h, r]) => {
  const [x, z] = at(n, p);
  return place(baobab(h, r, ++seed), x, land(x, z) - 0.02, z);
}));
const LONE = [...AVENUE.flat().map(([n, side, gap]) => at(n, bend(n) + side * gap)), ...FAR.map(([n, p]) => at(n, p))];

// ---- 水辺 ----
function water() {
  return group(0, 0, 0, ...PONDS.map(([n, p, rn, rp]) => {
    const [x, z] = at(n, p);
    const m = lake((u, v) => land(...at(n + u * rn * 1.2, p - v * rp * 1.2)), WATER, { radius: 1, deep: '#3b5e5c', shallow: '#8d8a5e', depth: 0.16 });
    m.scale.set(rn * 1.2, 1, rp * 1.2);
    return place(m, x, 0, z, -Math.PI / 4);
  }));
}
function lilies() {
  const r = rng(4);
  const pads = [];
  const petals = [];
  for (let i = 0; i < 900 && pads.length < 130; i++) {
    const [n, p, rn, rp] = PONDS[i % 2];
    const [x, z] = at(n + (r() * 2 - 1) * rn, p + (r() * 2 - 1) * rp);
    if (pond(x, z) < 0.2 || fbm3(x * 1.4, 1, z * 1.4, 2) < -0.08) continue;
    const s = 0.035 + r() * 0.035;
    pads.push({ position: [x, WATER + 0.008 + r() * 0.004, z], rotation: [0, r() * 6, 0], scale: [s, 0.004, s], color: ['#5f8a45', '#4f7a3c', '#7a9a50'][i % 3] });
    if (r() < 0.24) for (let k = 0; k < 7; k++) petals.push({ position: [x, WATER + 0.028, z], rotation: [0, k * 0.9, 0.65], scale: [0.03, 0.006, 0.012], color: ['#f3d9e6', '#e6a9c8', '#f7f2ee'][i % 3] });
  }
  const pad = new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, 0.25, Math.PI * 2 - 0.5);
  return group(0, 0, 0, instanced(pad, mat('#fdfdfd'), pads), instanced(new THREE.SphereGeometry(1, 8, 5), mat('#fefefe'), petals));
}
// 緑の水田
function paddies() {
  const g = group();
  const plants = [];
  const r = rng(8);
  for (const [n, p, w, d] of [[-0.5, 2.75, 0.95, 0.75], [-1.5, 2.8, 0.85, 0.75], [-0.75, 3.62, 0.9, 0.75], [-1.7, 3.65, 0.8, 0.75]]) {
    const [x, z] = at(n, p);
    const y = Math.max(land(x, z), 0.2);
    g.add(place(group(0, 0, 0, box(w, 0.12, d, mat('#7d6238', { surface: 'soil' }), 0, -0.06, 0), box(w - 0.09, 0.015, d - 0.09, mat('#7f9c84', { roughness: 0.12, metalness: 0.2 }), 0, 0.058, 0)), x, y, z, -Math.PI / 4));
    for (let i = 0; i < 10; i++) for (let k = 0; k < 8; k++) {
      const [px, pz] = at(n + (i / 9 - 0.5) * (w - 0.17), p + (k / 7 - 0.5) * (d - 0.17));
      plants.push({ position: [px, y + 0.12, pz], rotation: [0, r() * 3, 0], scale: [0.02, 0.11 + r() * 0.04, 0.02], color: ['#8fb24a', '#7a9f3f', '#a4bd5a'][Math.floor(r() * 3)] });
    }
  }
  mergeStatic(g);
  g.add(instanced(new THREE.ConeGeometry(1, 1, 4), mat('#fdfdfd'), plants));
  return g;
}

// 高床の草ぶきの家
function village() {
  const [x, z] = at(-0.35, -2.35);
  const g = place(group(), x, land(x, z), z, -0.35);
  const [reed, thatch, wood] = [mat('#a98a58', { surface: 'thatch' }), mat('#8f7848', { surface: 'thatch' }), mat('#6b4d36', { surface: 'wood' })];
  for (const [hx, hz, turn, s] of [[0, 0, 0.2, 1], [0.75, 0.1, -0.5, 0.85], [0.25, -0.95, -0.2, 0.85]]) {
    const h = place(group(), hx, 0, hz, turn);
    h.scale.setScalar(s);
    h.add(box(0.5, 0.27, 0.36, reed, 0, 0.09, 0), box(0.58, 0.025, 0.5, wood, 0, 0.066, 0.03), box(0.1, 0.19, 0.012, lamp, 0.08, 0.092, 0.181), box(0.07, 0.07, 0.012, lamp, -0.13, 0.18, 0.181));
    for (const a of [-0.25, 0.25]) for (const b of [-0.15, 0.24]) h.add(box(0.025, 0.1, 0.025, wood, a, -0.03, b));
    for (const sgn of [-1, 1]) {
      const slope = box(0.64, 0.03, 0.34, thatch, 0, 0, 0);
      const wing = group(0, 0.42, sgn * 0.128, slope);
      wing.rotation.x = sgn * 0.72;
      h.add(wing);
    }
    h.add(box(0.65, 0.03, 0.05, thatch, 0, 0.525, 0));
    for (const e of [-0.249, 0.249]) {
      const tri = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.18, 0], [0.18, 0], [0, 0.17]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.012, bevelEnabled: false });
      h.add(place(mesh(tri, reed), e, 0.355, 0, Math.PI / 2));
    }
    g.add(h);
  }
  // 柵と、つみ上げたまき
  for (let i = 0; i < 8; i++) g.add(box(0.014, 0.12 + (i % 3) * 0.015, 0.014, wood, -0.3 + i * 0.09, 0, 0.42));
  g.add(box(0.66, 0.012, 0.012, wood, 0.015, 0.07, 0.42));
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 7).rotateX(Math.PI / 2), wood, 0.42 + (i % 3) * 0.037 + (i > 2 ? 0.018 : 0), 0.018 + Math.floor(i / 3) * 0.032, 0.12));
  return g;
}

// ゼブ牛の引く荷車
function cart() {
  const g = group();
  const wood = mat('#80603f', { surface: 'wood' });
  g.add(place(zebu('#a57f5c'), 0.3, 0, 0.075), place(zebu('#cbb79c'), 0.3, 0, -0.075));
  g.add(box(0.36, 0.022, 0.22, wood, -0.2, 0.13, 0), box(0.44, 0.016, 0.018, wood, 0.16, 0.15, 0), box(0.02, 0.022, 0.24, wood, 0.37, 0.225, 0));
  for (const s of [-1, 1]) {
    g.add(box(0.36, 0.05, 0.012, wood, -0.2, 0.152, s * 0.105), mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 22), wood, -0.2, 0.115, s * 0.135));
    for (let i = 0; i < 5; i++) {
      const spoke = group(-0.2, 0.115, s * 0.135, box(0.2, 0.01, 0.01, wood, 0, -0.005, 0));
      spoke.rotation.z = (i * Math.PI) / 5;
      g.add(spoke);
    }
  }
  g.add(mesh(new THREE.SphereGeometry(0.1, 12, 8), mat('#b9a25a', { surface: 'thatch' }), -0.26, 0.19, 0), people([[-0.07, 0.15, 0, '#c9584a']], { hats: true, s: 0.9 }));
  return g;
}
// ワオキツネザル
function lemur(x, z, turn, s = 1) {
  const g = place(group(), x, land(x, z), z, turn);
  const [grey, white, black] = [mat('#97908a', { surface: 'thatch' }), mat('#ece8e0'), mat('#2b2725')];
  const part = (material, px, py, pz, sx, sy, sz, tilt = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 10, 8), material, px, py, pz);
    m.scale.set(sx, sy, sz);
    m.rotation.z = tilt;
    g.add(m);
  };
  part(grey, 0, 0.055, 0, 0.034, 0.045, 0.03, -0.3);
  part(white, 0.018, 0.055, 0, 0.022, 0.034, 0.022, -0.3);
  part(white, 0.026, 0.112, 0, 0.022, 0.021, 0.021);
  part(grey, 0.017, 0.121, 0, 0.022, 0.018, 0.022);
  part(black, 0.047, 0.106, 0, 0.011, 0.007, 0.008);
  for (const k of [-1, 1]) {
    part(black, 0.041, 0.117, k * 0.0095, 0.006, 0.007, 0.006);
    part(white, 0.015, 0.138, k * 0.016, 0.006, 0.011, 0.006);
    part(grey, 0.025, 0.018, k * 0.022, 0.026, 0.012, 0.01);
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    part(i % 2 ? black : white, -0.035 - Math.sin(t * 2.4) * 0.05, 0.02 + t * 0.17, 0, 0.0115, 0.0105, 0.0115);
  }
  g.scale.setScalar(s * 1.15);
  return g;
}

const open = (x, z, gap = 0) => road(x, z) > 0.5 + gap && pond(x, z) < -0.12 && !LONE.some(([a, b]) => Math.hypot(a - x, b - z) < 0.34 + gap) && !(() => {
  const [n, p] = from(x, z);
  return (n > -2.25 && n < 0.15 && p > 2.2 && p < 4.1) || (Math.hypot(n + 0.45, p + 2.4) < 1.35);
})();

export default class BaobabAvenue extends StagedWorld {
  static staticParts = ['island', 'village'];
  constructor(scene) {
    const r = rng(102);
    const [fx, fz] = at(0.55, -1.85);
    super(scene, getWorld('baobab').stages, {
      island: islandBase({ seed: 101, top: '#8f7040', top2: '#74703a', surface: 'soil', rock: '#8f6a52', soil: '#8f4f30', moss: '#75743c' }),
      road: ground(),
      meadow: grass(roundOutline(101), { seed: 101, count: 2600, height: 0.12, colors: ['#8a8c46', '#74803c', '#a39a52', '#667634'], heightAt: land, avoid: (x, z) => !open(x, z) }),
      first: row(AVENUE[0]),
      pond: water(),
      second: row(AVENUE[1]),
      bush: trees(scatter(46, { seed: 103, radius: 5.6, size: [0.13, 0.26], y: (x, z) => land(x, z) - 0.03, ok: (x, z) => open(x, z, 0.35) }), { seed: 104, colors: ['#6f8240', '#5d7236', '#7f8e4a'] }),
      third: row(AVENUE[2]),
      paddies: paddies(),
      village: village(),
      far: farTrees(),
      lilies: lilies(),
      cart: group(0, 0, 0, cart()),
      lemurs: group(0, 0, 0, ...[[1.5, 0.55, 0.4], [1.75, 0.72, 2.0], [1.62, 0.95, -0.9], [3.1, -0.7, 0.8], [3.3, -0.85, 2.6]].map(([n, p, turn], i) => lemur(...at(n, p + bend(n)), turn, i % 2 ? 0.85 : 1))),
      villagers: people([[...at(-0.6, 0.16)], [...at(-0.85, -0.05)], [...at(-2.4, 0.1)], [...at(2.9, 0.2)], [...at(0.75, -1.7)], [...at(0.4, -1.65)], [...at(-0.95, 3.2)]].map(([x, z], i) => [x, land(x, z), z, ['#d9703a', '#4a6f8f', '#c23b45', '#e0b04a', '#7a4f8f', '#3f7a5a', '#ece4d3'][i]]), { s: 1.05 }),
      birds: birds(9, [0, 3.7, 0], { color: '#f4efe8' }),
      complete: group(0, 0, 0, campfire(fx, land(fx, fz), fz, flame, 1.2), instanced(new THREE.SphereGeometry(1, 6, 5), firefly, scatter(110, { seed: 105, radius: 5.2, size: [0.05, 0.06], y: land, ok: (x, z) => pond(x, z) > -0.6 && road(x, z) > 0.5 }).map(([x, y, z]) => ({ position: [x, Math.max(y, WATER) + 0.08 + r() * 0.35, z], scale: 0.0125 })))),
    });
    for (const m of [...this.parts.cart.children, ...this.parts.lemurs.children]) mergeStatic(m);
  }

  tick(minutes, time) {
    // 木は、若木から何十時間もかけて太く高くなる
    for (const [key, until] of [['first', 330], ['second', 430], ['third', 520], ['far', 590]]) {
      const from0 = this.unlockedAt(key);
      const t = growth(minutes, from0, Math.min(until, 595));
      this.parts[key].children.forEach((tree, i) => {
        const k = Math.min(1, 0.32 + 0.68 * Math.min(1, t * (1.12 - (i % 3) * 0.06)));
        tree.scale.set(k ** 1.25, k, k ** 1.25);
      });
    }
    const night = minutes >= 600 && ambience.night;
    lamp.emissive.set(night ? '#e08a3a' : '#000000');
    flame.emissive.set(night ? '#ff9a3a' : '#5a2408');
    flame.emissiveIntensity = 1.2 + Math.sin(time * 9) * 0.25;
    const bugs = this.parts.complete.children[1];
    bugs.visible = night;
    firefly.emissiveIntensity = 0.9 + Math.sin(time * 1.6) * 0.6;
    const n = Math.sin(time * 0.055) * 3.6;
    const [x, z] = at(n, bend(n));
    const c = this.parts.cart.children[0];
    c.position.set(x, land(x, z), z);
    const slope = 0.42 * Math.cos(n * 0.42 + 0.4) * 0.22;
    c.rotation.y = Math.PI / -4 + Math.atan(slope) + (Math.cos(time * 0.055) > 0 ? 0 : Math.PI);
    flock(this.parts.birds, time);
  }
}
