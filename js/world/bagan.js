// バガン：赤い大地に、煉瓦の仏塔が点々と立つ平原
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, sugarPalms, trees, v2 } from './monument-kit.js';
import { balloons, birds, drift, float, flock, mist, people, place, terrain, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#a07a50', '#8b7a46'];
const brick = () => mat('#a55f42', { surface: 'stone' });
const brickPale = () => mat('#ba7a58', { surface: 'stone' });
const brickDark = () => mat('#7f4733', { surface: 'stone' });
const white = () => mat('#ece4d4', { surface: 'stone' });
const cream = () => mat('#d3c6ae', { surface: 'stone' });
const gold = () => mat('#d3a038', { metalness: 0.65, roughness: 0.36 });
const lamp = new THREE.MeshStandardMaterial({ color: '#33231b', roughness: 1 }); // 入口と窓の奥

const ANANDA = [-0.5, -1.5];
const BRICK = [3.0, -1.9];
const GOLD = [-3.55, 0.9];
const PYRAMID = [2.75, 2.2];
const VILLAGE = [-1.2, 4.35];
const BIG = [[...ANANDA, 2.15], [...BRICK, 1.45], [...GOLD, 1.35], [...PYRAMID, 1.5], [...VILLAGE, 1.05]];

// 土の道：寺から寺へ
const ROADS = [[[0.1, 5.8], [0.3, 3.6], [-0.4, 1.9], [-0.5, 0.6]], [[-0.4, 1.9], [-1.7, 1.5], [-2.4, 1.1]], [[0.3, 3.6], [1.3, 2.7]], [[-0.4, 1.9], [1.3, 0.9], [2.6, 0.2], [3.0, -0.5]]];
const ROAD = ROADS.flatMap((r) => new THREE.CatmullRomCurve3(r.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(24));
const toRoad = (x, z) => ROAD.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const land = (x, z) => {
  const flat = BIG.reduce((k, [bx, bz, r]) => Math.min(k, smooth(r * 0.95, r * 1.5, Math.hypot(bx - x, bz - z))), 1);
  return 0.1 + Math.max(0, fbm3(x * 0.5, 6, z * 0.5, 4) + 0.05) * 0.6 * flat * smooth(0.1, 0.7, toRoad(x, z)) * smooth(5.95, 4.9, Math.hypot(x, z));
};
function plain() {
  const [a, b, road, dry] = [...SOIL, '#c29a6c', '#9c8f52'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.15, 0.2, fbm3(x * 0.8, 2, z * 0.8, 4))).lerp(dry, smooth(0.05, 0.35, fbm3(x * 0.5, 8, z * 0.5, 3)) * 0.7);
    c.lerp(road, smooth(0.34, 0.16, toRoad(x, z) + fbm3(x * 3, 1, z * 3, 2) * 0.12) * 0.9);
  }, { seed: 41, base: SOIL });
}

// 傘形の飾りのついた、釣鐘形の仏塔。r：鐘の半径
function bell(r, material, tip = gold()) {
  const rings = [];
  for (let i = 0; i < 6; i++) rings.push([r * (0.36 - i * 0.045), r * (1.62 + i * 0.13)], [r * (0.3 - i * 0.045), r * (1.7 + i * 0.13)]);
  const g = group(0, 0, 0, lathe([[r * 1.12, 0], [r * 1.12, r * 0.12], [r, r * 0.18], [r * 0.93, r * 0.5], [r * 0.82, r * 0.62], [r * 0.84, r * 0.68], [r * 0.7, r * 1.05], [r * 0.5, r * 1.4], [r * 0.38, r * 1.6], ...rings, [r * 0.1, r * 2.5], [r * 0.12, r * 2.6], [r * 0.03, r * 3.0], [0, r * 3.05]], material, 24));
  g.add(lathe([[r * 0.14, r * 2.72], [r * 0.03, r * 2.95], [0, r * 3.2]], tip, 10));
  return g;
}

// とうもろこし形にふくらむ塔（シカラ）
function sikhara(w, h, material, rib) {
  const g = group();
  const STEPS = 11;
  for (let i = 0; i < STEPS; i++) {
    const t = i / STEPS;
    const s = w * (1 - t ** 2.1 * 0.72);
    g.add(box(s, h / STEPS + 0.002, s, material, 0, t * h, 0), box(s * 1.04, h / STEPS * 0.28, s * 1.04, rib, 0, t * h, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      g.add(place(box(s * 0.42, (h / STEPS) * 0.98, s * 0.1, rib), Math.sin(a) * s * 0.5, t * h, Math.cos(a) * s * 0.5, a));
    }
  }
  return g;
}

// 炎の形の破風のある入口（+z を向く）
function porch(w, h, material, trim) {
  const g = group();
  const wall = new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(w / 2, h * 0.7), v2(-w / 2, h * 0.7)]);
  wall.holes.push(new THREE.Shape([[-0.2, 0.001], [-0.2, 0.36], [-0.12, 0.48], [0, 0.55], [0.12, 0.48], [0.2, 0.36], [0.2, 0.001]].map(([x, y]) => v2(x * w, y * h))));
  g.add(mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.08, bevelEnabled: false }), material), box(w * 0.44, h * 0.56, 0.015, lamp, 0, 0, 0.012), box(w * 1.08, h * 0.05, 0.12, trim, 0, h * 0.68, 0.04));
  const flame = new THREE.Shape([[-0.55, 0], [0.55, 0], [0.5, 0.1], [0.36, 0.13], [0.3, 0.25], [0.17, 0.28], [0.1, 0.42], [0, 0.6], [-0.1, 0.42], [-0.17, 0.28], [-0.3, 0.25], [-0.36, 0.13], [-0.5, 0.1]].map(([x, y]) => v2(x * w, y * h)));
  g.add(mesh(new THREE.ExtrudeGeometry(flame, { depth: 0.05, bevelEnabled: false }), trim, 0, h * 0.72, 0.03));
  return g;
}

// 寺院：本体、四方の入口、段々の屋根、角の小さな塔
function temple({ w, h, wall, trim, terraces = 3, porches = 4, deep = 0.4 }) {
  const g = group();
  g.add(box(w * 1.12, 0.08, w * 1.12, trim), box(w, h, w, wall, 0, 0.06, 0), box(w * 1.05, 0.05, w * 1.05, trim, 0, h * 0.94, 0), box(w * 1.03, 0.04, w * 1.03, trim, 0, 0.14, 0));
  const holes = [];
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    const wing = porches === 4 || q === 0 ? deep : deep * 0.35;
    g.add(place(box(w * 0.46, h * 0.86, wing, wall), ox * (w + wing) * 0.5, 0.06, oz * (w + wing) * 0.5, a), place(porch(w * 0.4, h * 0.95, wall, trim), ox * (w / 2 + wing), 0.06, oz * (w / 2 + wing), a));
    // 切妻の屋根
    const roof = mesh(new THREE.ExtrudeGeometry(new THREE.Shape([v2(-w * 0.25, 0), v2(w * 0.25, 0), v2(0, h * 0.3)]), { depth: wing + 0.06, bevelEnabled: false }), trim);
    g.add(place(roof, ox * w * 0.47, 0.06 + h * 0.86, oz * w * 0.47, a));
    for (const s of [-0.38, 0.38]) holes.push([ox * (w / 2 + 0.006) + oz * s * w, oz * (w / 2 + 0.006) - ox * s * w, a]);
  }
  for (const [x, z, a] of holes) g.add(place(box(w * 0.1, h * 0.36, 0.015, lamp), x, h * 0.32, z, a), place(box(w * 0.15, h * 0.045, 0.04, trim), x, h * 0.7, z, a));
  let y = 0.06 + h;
  let s = w * 0.9;
  for (let i = 0; i < terraces; i++) {
    g.add(box(s, 0.13, s, wall, 0, y, 0), box(s * 1.05, 0.035, s * 1.05, trim, 0, y + 0.11, 0));
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(place(bell(w * 0.045, trim), a * s * 0.46, y + 0.14, b * s * 0.46));
    y += 0.14;
    s *= 0.8;
  }
  return { g, y, s };
}

// アーナンダ寺院：白い壁と、金の塔
const ananda = temple({ w: 1.65, h: 0.78, wall: white(), trim: cream(), terraces: 4, deep: 0.62 });
const crown = () => group(ANANDA[0], 0.1 + ananda.y, ANANDA[1], sikhara(0.62, 1.0, gold(), mat('#b98526', { metalness: 0.6, roughness: 0.4 })), place(bell(0.19, gold()), 0, 0.99, 0));

function brickTemple() {
  const t = temple({ w: 1.3, h: 0.62, wall: brick(), trim: brickPale(), terraces: 2, porches: 1, deep: 0.38 });
  const up = temple({ w: 0.82, h: 0.46, wall: brick(), trim: brickPale(), terraces: 2, porches: 1, deep: 0.16 });
  up.g.position.y = t.y - 0.05;
  const top = t.y - 0.05 + up.y;
  t.g.add(up.g, place(sikhara(0.4, 0.68, brick(), brickPale()), 0, top, 0), place(bell(0.125, brickPale()), 0, top + 0.67, 0));
  return place(t.g, BRICK[0], 0.08, BRICK[1], 0.12);
}

// 黄金の仏塔：段々の基壇と、大きな釣鐘
function golden() {
  const g = group(GOLD[0], 0.08, GOLD[1]);
  g.add(box(2.1, 0.07, 2.1, cream()));
  [[1.62, 0.17], [1.32, 0.17], [1.04, 0.17]].forEach(([w, h], i) => {
    const y = 0.07 + i * 0.17;
    g.add(box(w, h, w, gold(), 0, y, 0), box(w + 0.06, 0.035, w + 0.06, mat('#b98526', { metalness: 0.6, roughness: 0.4 }), 0, y + h - 0.047, 0)); // 縁は床より少し低く（同じ高さだと、ちらつく）
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(place(bell(0.055, gold()), a * w * 0.46, y + h, b * w * 0.46));
    for (let q = 0; q < 4; q++) g.add(place(box(0.24, h, 0.1, cream()), Math.sin((q * Math.PI) / 2) * (w / 2 + 0.04), y, Math.cos((q * Math.PI) / 2) * (w / 2 + 0.04), (q * Math.PI) / 2));
  });
  g.add(mesh(new THREE.CylinderGeometry(0.48, 0.53, 0.14, 8), gold(), 0, 0.65, 0), place(bell(0.42, gold()), 0, 0.72, 0));
  // 四隅の獅子
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(box(0.12, 0.13, 0.12, white(), a * 0.97, 0.07, b * 0.97), mesh(new THREE.SphereGeometry(0.06, 10, 8), white(), a * 0.97, 0.25, b * 0.97));
  return g;
}

// ダマヤンジー：段々に積んだ、煉瓦のピラミッド
function pyramid() {
  const t = temple({ w: 1.42, h: 0.55, wall: brick(), trim: brickDark(), terraces: 0, deep: 0.3 });
  for (let i = 0; i < 6; i++) {
    const s = 1.3 - i * 0.19;
    t.g.add(box(s, 0.14, s, brick(), 0, t.y + i * 0.135, 0), box(s + 0.045, 0.03, s + 0.045, brickPale(), 0, t.y + i * 0.135 + 0.098, 0));
    if (i < 5) for (const a of [-1, 1]) for (const b of [-1, 1]) t.g.add(place(bell(0.04, brickPale()), a * s * 0.46, t.y + (i + 1) * 0.135, b * s * 0.46));
  }
  t.g.add(box(0.26, 0.1, 0.26, brickDark(), 0, t.y + 0.81, 0));
  return place(t.g, PYRAMID[0], 0.08, PYRAMID[1], -0.1);
}

// 小さな塔：3つの形を作って、まとめて並べる
const KINDS = [
  () => group(0, 0, 0, box(0.52, 0.09, 0.52, brickDark()), box(0.42, 0.09, 0.42, brick(), 0, 0.09, 0), box(0.33, 0.09, 0.33, brick(), 0, 0.18, 0), place(bell(0.145, brickPale()), 0, 0.27, 0)),
  () => {
    const t = temple({ w: 0.46, h: 0.32, wall: brick(), trim: brickPale(), terraces: 1, porches: 1, deep: 0.16 });
    t.g.add(place(sikhara(0.24, 0.34, brick(), brickPale()), 0, t.y, 0), place(bell(0.07, brickPale()), 0, t.y + 0.33, 0));
    return t.g;
  },
  () => group(0, 0, 0, box(0.44, 0.1, 0.44, cream()), mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.1, 8), white(), 0, 0.15, 0), place(bell(0.16, white()), 0, 0.2, 0)),
];
function pagodas(spots, kinds) {
  const g = group();
  kinds.forEach((k, n) => {
    const model = KINDS[k]();
    mergeStatic(model);
    const mine = spots.filter((_, i) => i % kinds.length === n).map(([x, y, z, s]) => ({ position: [x, y - 0.03, z], rotation: [0, fbm3(x, 0, z, 1) * 0.6, 0], scale: s }));
    for (const part of model.children) g.add(instanced(part.geometry, part.material, mine));
  });
  return g;
}
const clear = (x, z, gap = 0) => BIG.every(([bx, bz, r]) => Math.hypot(bx - x, bz - z) > r + gap) && toRoad(x, z) > 0.36 + gap;
const SMALL = scatter(34, { seed: 61, radius: 5.35, size: [0.85, 1.35], y: land, ok: (x, z) => clear(x, z, 0.12) });
const beside = (x, z, gap) => clear(x, z, gap) && !SMALL.some(([px, , pz, s]) => Math.hypot(px - x, pz - z) < s * 0.36);

// 竹の家の村と、牛車
function village() {
  const g = group(VILLAGE[0], 0.08, VILLAGE[1]);
  const thatch = mat('#a88c58', { surface: 'thatch' });
  const wood = mat('#6b4a32', { surface: 'wood' });
  for (const [x, z, turn] of [[-0.45, 0.05, 0.4], [0.3, -0.25, -0.2], [0.05, 0.55, 0.1]]) {
    const h = place(group(), x, 0, z, turn);
    h.add(box(0.46, 0.24, 0.34, mat('#c0a26a', { surface: 'thatch' }), 0, 0.12, 0), box(0.09, 0.15, 0.012, lamp, 0, 0.14, 0.172), box(0.52, 0.025, 0.46, wood, 0, 0.1, 0.03));
    for (const a of [-0.22, 0.22]) for (const b of [-0.15, 0.22]) h.add(box(0.025, 0.12, 0.025, wood, a, 0, b));
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.29, 0], [0, 0.22], [0.29, 0], [0.29, 0.03], [0, 0.26], [-0.29, 0.03]].map(([a, b]) => v2(a, b))), { depth: 0.6, bevelEnabled: false });
    roof.translate(0, 0, -0.3);
    roof.rotateY(Math.PI / 2);
    h.add(mesh(roof, thatch, 0, 0.33, 0));
    g.add(h);
  }
  return g;
}
function cart() {
  const g = group();
  const wood = mat('#7a5534', { surface: 'wood' });
  g.add(box(0.36, 0.02, 0.2, wood, -0.12, 0.13, 0), box(0.34, 0.05, 0.012, wood, -0.12, 0.15, 0.1), box(0.34, 0.05, 0.012, wood, -0.12, 0.15, -0.1), box(0.4, 0.015, 0.015, wood, 0.2, 0.14, 0), box(0.02, 0.02, 0.24, wood, 0.32, 0.17, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), wood, -0.14, 0.11, s * 0.125));
    for (let i = 0; i < 4; i++) {
      const spoke = box(0.19, 0.01, 0.01, wood, 0, -0.005, 0);
      g.add(group(-0.14, 0.11, s * 0.125, spoke));
      spoke.rotation.z = (i * Math.PI) / 4;
    }
    // 白い牛
    const hide = mat('#e8dfcf');
    const body = mesh(new THREE.SphereGeometry(0.065, 12, 9), hide, 0.34, 0.13, s * 0.075);
    body.scale.set(1.6, 0.95, 0.75);
    const head = mesh(new THREE.SphereGeometry(0.032, 10, 8), hide, 0.46, 0.16, s * 0.075);
    head.scale.set(1.3, 0.9, 0.8);
    g.add(body, head, mesh(new THREE.SphereGeometry(0.028, 8, 6), hide, 0.39, 0.19, s * 0.075));
    for (const a of [0.27, 0.41]) for (const b of [-0.025, 0.025]) g.add(box(0.016, 0.09, 0.016, hide, a, 0, s * 0.075 + b));
  }
  g.add(people([[0.0, 0.14, 0, '#a84a3a']], { hats: true, s: 0.9 }), mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#b9a05a', { surface: 'thatch' }), -0.17, 0.18, 0));
  return g;
}

export default class Bagan extends StagedWorld {
  static staticParts = ['island', 'ananda', 'crown', 'golden', 'brickTemple', 'pyramid', 'village', 'monks'];
  constructor(scene) {
    super(scene, getWorld('bagan').stages, {
      island: islandBase({ seed: 41, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8a6a55', soil: '#8a5538', moss: '#857a48' }),
      plain: plain(),
      scrub: grass(roundOutline(41), { seed: 41, count: 2300, height: 0.11, colors: ['#8f8c4a', '#7c8240', '#a89a58', '#6f7a3c'], heightAt: land, avoid: (x, z) => !beside(x, z, -0.05) }),
      firstPagodas: pagodas(SMALL.slice(0, 11), [0, 2]),
      acacia: trees(scatter(44, { seed: 63, radius: 5.6, size: [0.17, 0.34], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => beside(x, z, 0.02) }), { colors: ['#66793a', '#586c33', '#788346', '#6f7a3c'], seed: 64 }),
      ananda: place(ananda.g, ANANDA[0], 0.08, ANANDA[1]),
      morePagodas: pagodas(SMALL.slice(11, 23), [1, 0, 2]),
      golden: golden(),
      palms: sugarPalms([[-2.2, land(-2.2, 3.4), 3.4, 0.6], [-2.45, land(-2.45, 4.1), 4.1, 0.52], [0.85, land(0.85, 4.9), 4.9, 0.6], [4.75, land(4.75, 0.6), 0.6, 0.6], [4.95, land(4.95, 1.1), 1.1, 0.5], [-3.2, land(-3.2, -2.7), -2.7, 0.62], [1.3, land(1.3, -4.6), -4.6, 0.6], [-4.9, land(-4.9, 2.2), 2.2, 0.55]]),
      brickTemple: brickTemple(),
      pyramid: pyramid(),
      crown: crown(),
      lastPagodas: pagodas(SMALL.slice(23), [0, 1]),
      village: village(),
      cart: group(0, 0, 0, cart()),
      monks: people(Array.from({ length: 7 }, (_, i) => [-0.45 + i * 0.02, land(-0.45, 1.6 - i * 0.16), 1.55 - i * 0.16, '#a8402c'])),
      mist: group(0, 0, 0, mist([[-2.5, 0.6, -3.2, 1.2], [1.6, 0.55, 0.3, 1.1], [4.1, 0.6, -3.0, 0.9], [-4.4, 0.55, -1.0, 0.9]], { color: '#f6e6d2', opacity: 0.055 }), birds(7, [0.5, 4.6, -0.5])),
      complete: balloons([[-3.4, 4.3, 1.9, 0.5, '#b83f33', '#c9503d'], [-1.7, 5.4, -3.0, 0.4, '#d9a441', '#e8c069'], [1.2, 4.6, 2.3, 0.46, '#b83f33', '#d9a441'], [3.9, 4.4, 0.4, 0.4, '#c9503d', '#f0e2c6'], [4.2, 5.6, -2.9, 0.34, '#b83f33', '#c9503d'], [-4.4, 5.5, -1.4, 0.34, '#d9a441', '#f0e2c6']]),
    });
    mergeStatic(this.parts.cart.children[0]);
    for (const b of this.parts.complete.children) mergeStatic(b);
  }

  tick(minutes, time) {
    lamp.emissive.set(minutes >= 600 && ambience.night ? '#f0a04a' : '#000000');
    // 牛車は、道をゆっくり行き来する
    const t = 0.5 + Math.sin(time * 0.07) * 0.42;
    const i = Math.floor(t * 23);
    const [p, q] = [ROAD[i], ROAD[i + 1]];
    const k = t * 23 - i;
    const back = Math.cos(time * 0.07) < 0;
    const cart = this.parts.cart.children[0];
    cart.position.set(p.x + (q.x - p.x) * k + 0.1, land(p.x + 0.1, p.z), p.z + (q.z - p.z) * k);
    cart.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x) + (back ? Math.PI : 0);
    const [fog, flying] = this.parts.mist.children;
    drift(fog, time);
    flock(flying, time);
    float(this.parts.complete, time);
  }
}
