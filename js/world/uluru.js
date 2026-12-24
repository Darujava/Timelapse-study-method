// ウルル：赤い大地に横たわる、大きな一枚岩
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, lattice, leafMat, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, flock, lake, painted, people, place, terrain, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#ab5b3a', '#91472e'];
const glass = new THREE.MeshStandardMaterial({ color: '#2f3a42', roughness: 0.3 }); // バスの窓
const DUST = ['#ff8a4a', '#f2e6ff', '#8fb4ff', '#ffd27a', '#c58aff']; // 光の野の色
const bulbs = DUST.map((color) => new THREE.MeshStandardMaterial({ color: '#8d8078', emissive: color, emissiveIntensity: 0, roughness: 0.5 }));

// ---- 岩の形 ----
const ROCK = { x: -0.75, z: -0.85, a: 3.75, b: 1.85, turn: 0.72, h: 1.95 };
const [CS, SN] = [Math.cos(ROCK.turn), Math.sin(ROCK.turn)];
// 岩の向きに合わせた座標（u：長いほう、v：短いほう。手前が +v）
const toRock = (x, z) => [(x - ROCK.x) * CS - (z - ROCK.z) * SN, (x - ROCK.x) * SN + (z - ROCK.z) * CS];
const fromRock = (u, v) => [ROCK.x + u * CS + v * SN, ROCK.z - u * SN + v * CS];
// 方向 a での、ふもとの輪郭までの距離
const rockEdge = (a) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const r = 1 / ((Math.abs(c) / ROCK.a) ** 2.3 + (Math.abs(s) / ROCK.b) ** 2.3) ** (1 / 2.3);
  // 谷と尾根が、ふもとの線をでこぼこにする
  return r * (1 + fbm3(c * 2.2, 5, s * 2.2, 3) * 0.24 - 0.09 * smooth(0.18, 0, Math.abs(Math.sin(a * 1.0 - 1.9))));
};
const rockGap = (x, z) => {
  const [u, v] = toRock(x, z);
  return Math.hypot(u, v) - rockEdge(Math.atan2(v, u));
};
function rock() {
  const SEG = 220;
  const ROWS = 60;
  const rows = [];
  for (let j = 0; j <= ROWS; j++) {
    const s = Math.max(0.002, (j / ROWS) ** 0.72);
    rows.push(Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * Math.PI * 2;
      const d = rockEdge(a);
      let [u, v] = [Math.cos(a) * d * s, Math.sin(a) * d * s];
      const steep = smooth(0.62, 0.86, s) * smooth(1.0, 0.95, s);
      // 平らな頂と、急に落ちる側面
      let y = ROCK.h * (1 - s ** 7) ** 0.62 * (1 - 0.2 * smooth(0.2, 1, u / ROCK.a) - 0.12 * smooth(0.3, 1, -u / ROCK.a));
      // 立った地層：頂を斜めに走る、たくさんの細い溝
      const layer = v * 0.42 + u * 1.0;
      const bed = Math.sin(layer * 9 + fbm3(u, 2, v, 3) * 5) * 0.5 + noise3(layer * 3.2, 4, v * 0.3);
      y += bed * 0.055 * smooth(1.0, 0.8, s) + fbm3(u * 0.8, 6, v * 0.8, 4) * 0.34 * smooth(1, 0.7, s);
      // 側面を縦に削る、雨の流れた跡
      const gully = Math.abs(fbm3(Math.cos(a) * 7, 3, Math.sin(a) * 7, 3));
      const cut = (0.12 - Math.min(0.12, gully)) * 2.1 * steep;
      const pit = Math.max(0, noise3(u * 3.4, y * 3.2, v * 3.4) - 0.28) * 0.35 * steep;
      const pull = 1 - (cut + pit) * 0.45;
      [u, v] = [u * pull, v * pull];
      y -= cut * 0.35;
      const [x, z] = fromRock(u, v);
      return [x, Math.max(0, y) - (j === ROWS ? 0.12 : 0), z];
    }));
  }
  const [red, light, deep, stain] = ['#a85a3c', '#c47a50', '#7f4230', '#48302a'].map((c) => new THREE.Color(c));
  return painted(paint(lattice(rows, null), (c, x, y, z, ny) => {
    const [u, v] = toRock(x, z);
    const layer = v * 0.42 + u;
    c.copy(red).lerp(light, smooth(-0.1, 0.4, noise3(layer * 3, y * 0.5, v * 0.4) + fbm3(x, y, z, 3) * 0.5) * 0.75);
    c.lerp(deep, smooth(0.05, 0.4, noise3(layer * 7, y * 0.4, v * 0.5)) * 0.6);
    // 水の流れた黒い筋
    const a = Math.atan2(v, u);
    const run = smooth(0.24, 0.42, noise3(Math.cos(a) * 14, y * 0.25, Math.sin(a) * 14)) * smooth(0.75, 0.45, ny);
    c.lerp(stain, run * 0.62).lerp(light, smooth(0.35, 0.05, y) * 0.35);
  }), 'rock');
}

// ---- 大地 ----
const POOL = fromRock(0.55, 2.42); // 岩かげの水場
const TRACK = [[5.4, 1.9], [4.2, 2.6], [2.6, 2.95], [1.0, 3.9], [-0.8, 4.9], [-1.7, 5.4]];
const ROAD = new THREE.CatmullRomCurve3(TRACK.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(60);
const toRoad = (x, z) => ROAD.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const WATER = 0.13;
const land = (x, z) => {
  const pool = Math.hypot((x - POOL[0]) * 0.8, z - POOL[1]);
  const dune = Math.max(0, fbm3(x * 0.42, 9, z * 0.42, 4) + 0.08) * 0.6;
  const calm = smooth(0.1, 0.8, rockGap(x, z)) * smooth(0.2, 0.7, toRoad(x, z)) * smooth(0.5, 1.1, pool) * smooth(5.9, 4.9, Math.hypot(x, z));
  return 0.17 + dune * calm - smooth(0.42, 0.18, pool) * 0.2;
};
function ground() {
  const [a, b, pale, green, road] = [...SOIL, '#c47d54', '#857643', '#c98a62'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.15, 0.3, fbm3(x * 0.7, 2, z * 0.7, 4))).lerp(pale, smooth(0.25, 0.5, y) * 0.8);
    c.lerp(green, smooth(0.7, 0.1, rockGap(x, z) + fbm3(x * 2, 1, z * 2, 2) * 0.5) * 0.45);
    c.lerp(road, smooth(0.2, 0.12, toRoad(x, z)) * 0.9);
  }, { seed: 91, base: SOIL, surface: 'sand' });
}
const open = (x, z, gap = 0.2) => rockGap(x, z) > gap && toRoad(x, z) > 0.26 && Math.hypot(x - POOL[0], z - POOL[1]) > 0.55 && !(x > 2.9 && z < -2.4);

// ふもとの岩と洞くつ
function boulders() {
  const r = rng(3);
  const rocks = [];
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2;
    const d = rockEdge(a) * (0.99 + r() * 0.07);
    const [x, z] = fromRock(Math.cos(a) * d, Math.sin(a) * d);
    const s = 0.04 + r() ** 3 * 0.2;
    rocks.push({ position: [x, land(x, z) + s * 0.25, z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s, s * 1.1], color: ['#b86440', '#a45232', '#cc7d52'][i % 3] });
  }
  return instanced(rockGeometry(43, 3), rockMat(), rocks);
}
// 雨のあとだけ現れる滝
const falling = mat('#f2f6f8', { transparent: true, opacity: 0.5, roughness: 0.25 });
function waterfalls(body) {
  // 岩の面にそって、上から下へ水の筋を置く
  const g = group();
  const ray = new THREE.Raycaster();
  body.updateMatrixWorld(true);
  for (const [u, wide] of [[0.66, 0.02], [0.58, 0.012], [0.3, 0.014], [-1.1, 0.018], [-1.02, 0.01], [1.75, 0.016], [-2.05, 0.012]]) {
    const path = [];
    for (let k = 0; k <= 22; k++) {
      const y = 1.72 - (k / 22) * 1.6;
      const [fx, fz] = fromRock(u + Math.sin(k * 0.6) * 0.02, 4);
      ray.set(new THREE.Vector3(fx, y, fz), new THREE.Vector3(-SN, 0, -CS));
      const hit = ray.intersectObject(body)[0];
      if (hit) path.push(hit.point.clone().add(new THREE.Vector3(SN * 0.018, 0, CS * 0.018)));
    }
    if (path.length < 6) continue;
    const pos = [];
    for (let k = 0; k < path.length - 1; k++) {
      const [a, b] = [path[k], path[k + 1]];
      const [wa, wb] = [wide * (0.6 + (k / 22) * 0.8), wide * (0.6 + ((k + 1) / 22) * 0.8)];
      const q = (p, s) => [p.x + CS * s, p.y, p.z - SN * s];
      pos.push(...q(a, -wa), ...q(b, -wb), ...q(b, wb), ...q(a, -wa), ...q(b, wb), ...q(a, wa));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.computeVertexNormals();
    const m = mesh(geo, falling);
    m.castShadow = false;
    g.add(m);
  }
  return g;
}

// 遠くの丸い岩山（カタ・ジュタ）
function domes() {
  const list = [[3.72, -3.0, 0.46, 1.0], [4.5, -2.55, 0.36, 0.7], [3.05, -3.75, 0.4, 0.72], [4.2, -3.5, 0.3, 0.55], [4.98, -1.95, 0.24, 0.4], [2.35, -4.4, 0.27, 0.42], [3.55, -4.1, 0.24, 0.42]];
  const [a, b, c2] = ['#b3603c', '#c97a50', '#7d3f2b'].map((c) => new THREE.Color(c));
  const geos = list.map(([x, z, r, h], k) => {
    const rows = [];
    for (let j = 0; j <= 22; j++) {
      const t = Math.max(0.01, j / 22);
      rows.push(Array.from({ length: 48 }, (_, i) => {
        const g = (i / 48) * Math.PI * 2;
        const d = r * Math.sin((t * Math.PI) / 2) ** 0.75 * (1 + fbm3(Math.cos(g) * 1.6 + k * 3, t * 2, Math.sin(g) * 1.6, 3) * 0.22);
        return [x + Math.cos(g) * d, 0.12 + h * Math.cos((t * Math.PI) / 2) ** 0.8 + noise3(k, t * 14, Math.cos(g)) * 0.012, z + Math.sin(g) * d];
      }));
    }
    return paint(lattice(rows, null), (c, px, py, pz, ny) => c.copy(a).lerp(b, smooth(0, 0.4, noise3(2, py * 9, k)) * 0.7).lerp(c2, smooth(0.15, 0.4, noise3(px * 5, py * 0.6, pz * 5)) * smooth(0.8, 0.4, ny) * 0.7));
  });
  return painted(THREE.mergeGeometries(geos, false), 'rock');
}

// スピニフェックス：丸くふくらむ、とがった草のかたまり
function spinifex() {
  const r = rng(8);
  const tufts = scatter(230, { seed: 92, radius: 5.65, size: [0.07, 0.15], y: land, ok: (x, z) => open(x, z, 0.12) });
  return instanced(clumpGeometry('needle', 90), leafMat('needle'), tufts.map(([x, y, z, s]) => ({ position: [x, y + s * 0.42, z], rotation: [0, r() * 6, 0], scale: [s * 1.15, s * 0.8, s * 1.15], color: ['#b3a65a', '#99954f', '#c4b36c', '#848a48'][Math.floor(r() * 4)] })));
}
// デザートオーク：細く立つ、しだれた葉の木
function oaks() {
  const r = rng(12);
  const trunks = [];
  const leaves = [];
  const spots = scatter(20, { seed: 93, radius: 5.3, size: [0.36, 0.56], y: land, ok: (x, z) => open(x, z, 0.5) && (x + z < 1.2 || Math.abs(x - z) > 4.6) });
  for (const [x, y, z, s] of spots) {
    trunks.push({ position: [x, y + s * 0.85, z], scale: [s, s * 1.7, s] });
    for (let i = 0; i < 7; i++) leaves.push({ position: [x + (r() - 0.5) * s * 0.55, y + s * (0.95 + i * 0.17), z + (r() - 0.5) * s * 0.55], scale: [s * (0.42 - i * 0.03), s * 0.4, s * (0.42 - i * 0.03)], rotation: [0, r() * 6, 0], color: ['#6d7550', '#5c6745', '#7c835c'][i % 3] });
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.035, 0.065, 1, 7), mat('#4d3a30', { surface: 'bark' }), trunks), instanced(clumpGeometry('needle', 90), leafMat('needle'), leaves));
}
function flowers() {
  const r = rng(15);
  return instanced(clumpGeometry('blossom', 24), leafMat('blossom'), scatter(120, { seed: 94, radius: 5.5, size: [0.04, 0.075], y: land, ok: (x, z) => open(x, z, 0.15) && fbm3(x * 0.7, 3, z * 0.7, 2) > 0 }).map(([x, y, z, s]) => ({ position: [x, y + s * 0.6, z], rotation: [r(), r() * 6, 0], scale: s, color: ['#f2d24a', '#f4efe6', '#c986c9', '#e8a13c'][Math.floor(r() * 4)] })));
}
const waterhole = () => {
  const [x, z] = POOL;
  const pool = lake((px, pz) => land(px, pz), WATER, { radius: 0.5, x, z, deep: '#3b5a4c', shallow: '#8a7a55', depth: 0.1 });
  const r = rng(5);
  const stones = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const s = 0.035 + r() * 0.05;
    return { position: [x + (Math.cos(a) * 0.47) / 0.86, WATER + 0.01, z + Math.sin(a) * 0.43], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s * 0.8, s], color: ['#b86440', '#a45232', '#cc7d52'][i % 3] };
  });
  const gums = [[-0.62, 0.3, 0.34], [-0.75, -0.1, 0.27], [0.72, 0.28, 0.3], [0.8, -0.12, 0.36]].map(([a, b, s]) => [x + a, land(x + a, z + b), z + b, s]).filter(([a, , b]) => rockGap(a, b) > 0.05);
  return group(0, 0, 0, pool, instanced(rockGeometry(43, 3), rockMat(), stones), trees(gums, { seed: 4, trunk: '#d8cdbd', colors: ['#7c8f58', '#6b8049', '#8a9a66'] }), grass(roundOutline(91), { seed: 95, count: 260, height: 0.12, colors: ['#7d9048', '#93a056'], heightAt: land, avoid: (px, pz) => Math.abs(Math.hypot((px - x) * 0.86, pz - z) - 0.58) > 0.12 || rockGap(px, pz) < 0.02 }));
};

// ---- 生きもの ----
function kangaroo(joey = false) {
  const g = group();
  const [fur, belly] = [mat('#a8623e', { surface: 'thatch' }), mat('#d8b795')];
  const part = (material, x, y, z, sx, sy, sz, turn = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 12, 9), material, x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = turn;
    g.add(m);
  };
  part(fur, -0.01, 0.15, 0, 0.055, 0.085, 0.05, -0.35);
  part(fur, 0.035, 0.225, 0, 0.034, 0.055, 0.034, -0.4);
  part(belly, 0.018, 0.155, 0, 0.044, 0.07, 0.038, -0.35);
  part(fur, 0.07, 0.292, 0, 0.036, 0.022, 0.02, -0.25);
  for (const s of [-1, 1]) {
    part(fur, 0.05, 0.328, s * 0.014, 0.009, 0.026, 0.007, 0.15);
    part(fur, 0.0, 0.085, s * 0.04, 0.045, 0.055, 0.022, 0.3);
    g.add(beam([0.02, 0.06, s * 0.042], [-0.035, 0.02, s * 0.042], 0.011, fur), beam([-0.04, 0.012, s * 0.042], [0.065, 0.01, s * 0.042], 0.0095, fur), beam([0.055, 0.215, s * 0.03], [0.09, 0.165, s * 0.026], 0.0075, fur));
  }
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.04, 0.1, 0], [-0.1, 0.05, 0], [-0.17, 0.02, 0], [-0.25, 0.022, 0]].map((p) => new THREE.Vector3(...p))), 12, 0.014, 7), fur));
  if (joey) part(fur, 0.075, 0.17, 0, 0.016, 0.016, 0.014);
  return g;
}
const ROOS = [[2.1, 1.7, 0.5, 1], [2.45, 1.45, 2.2, 0.8], [3.2, 1.15, -0.4, 0.95], [-2.2, 3.6, 0.9, 1], [-2.55, 3.35, -0.8, 0.75]];

// ---- 人の道具 ----
function track() {
  const g = group();
  const posts = [];
  for (let i = 3; i < ROAD.length - 3; i += 4) for (const s of [-1, 1]) {
    const [p, q] = [ROAD[i], ROAD[i + 1]];
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    const [x, z] = [p.x + (-(q.z - p.z) / d) * s * 0.2, p.z + ((q.x - p.x) / d) * s * 0.2];
    posts.push({ position: [x, land(x, z) + 0.04, z], scale: [0.016, 0.09, 0.016] });
  }
  g.add(instanced(unit, mat('#6f543c', { surface: 'wood' }), posts));
  return g;
}
function lookout() {
  const g = place(group(), 3.35, land(3.35, 3.35) - 0.02, 3.35, Math.PI / 4);
  const wood = mat('#9a7650', { surface: 'wood' });
  const planks = [];
  for (let i = 0; i < 12; i++) planks.push({ position: [-0.44 + i * 0.08, 0.16, 0], scale: [0.074, 0.025, 0.6] });
  g.add(instanced(unit, wood, planks), box(0.94, 0.03, 0.04, wood, 0, 0.115, 0.2), box(0.94, 0.03, 0.04, wood, 0, 0.115, -0.2));
  for (const x of [-0.42, 0, 0.42]) for (const z of [-0.26, 0.26]) g.add(box(0.03, 0.17, 0.03, wood, x, -0.02, z));
  for (const x of [-0.45, -0.15, 0.15, 0.45]) g.add(box(0.018, 0.14, 0.018, wood, x, 0.17, -0.29));
  g.add(box(0.94, 0.016, 0.022, wood, 0, 0.305, -0.29));
  // 日よけの屋根
  const roof = box(1.06, 0.025, 0.72, mat('#8f4a30'), 0, 0.62, 0);
  roof.rotation.x = 0.1;
  g.add(roof);
  for (const x of [-0.45, 0.45]) for (const z of [-0.27, 0.27]) g.add(box(0.022, 0.46, 0.022, mat('#6d6a66'), x, 0.17, z));
  return g;
}
function coach() {
  const g = group();
  const [white, red] = [mat('#f0ece2', { roughness: 0.5 }), mat('#b5482c', { roughness: 0.5 })];
  g.add(box(0.5, 0.15, 0.17, white, 0, 0.045, 0), box(0.502, 0.035, 0.172, red, 0, 0.062, 0), box(0.44, 0.02, 0.13, white, 0, 0.195, 0), box(0.012, 0.075, 0.15, glass, 0.248, 0.108, 0));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(box(0.062, 0.05, 0.008, glass, -0.19 + i * 0.075, 0.122, s * 0.084));
  for (const x of [-0.15, 0.16]) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14).rotateX(Math.PI / 2), mat('#2b2a29'), x, 0.036, s * 0.078));
  return g;
}

// 光の野：夜の大地に、無数の小さな明かりがともる
function lights() {
  const g = group();
  const spots = scatter(520, { seed: 96, radius: 5.5, size: [0.06, 0.08], y: land, ok: (x, z) => open(x, z, 0.35) && x + z > 0.5 });
  g.add(instanced(unit, mat('#7d6a5c'), spots.map(([x, y, z]) => ({ position: [x, y + 0.055, z], scale: [0.005, 0.11, 0.005] }))));
  bulbs.forEach((m, k) => g.add(instanced(new THREE.SphereGeometry(1, 6, 5), m, spots.filter((_, i) => i % bulbs.length === k).map(([x, y, z]) => ({ position: [x, y + 0.118, z], scale: 0.014 })))));
  return g;
}

export default class Uluru extends StagedWorld {
  static staticParts = ['island', 'waterfalls', 'track', 'lookout'];
  constructor(scene) {
    const body = rock();
    super(scene, getWorld('uluru').stages, {
      island: islandBase({ seed: 91, top: SOIL[0], top2: SOIL[1], surface: 'sand', rock: '#9c5a3e', soil: '#8f4426', moss: '#a5603c' }),
      ground: ground(),
      rock: body,
      spinifex: spinifex(),
      boulders: boulders(),
      oaks: oaks(),
      waterhole: waterhole(),
      domes: domes(),
      flowers: flowers(),
      waterfalls: waterfalls(body),
      kangaroos: group(0, 0, 0, ...ROOS.map(([x, z, turn, s], i) => {
        const k = place(kangaroo(i === 0), x, land(x, z), z, turn);
        k.scale.setScalar(s);
        return k;
      })),
      track: track(),
      lookout: lookout(),
      birds: birds(9, [0.8, 2.9, 0.8], { color: '#f3dfe0' }),
      coach: group(0, 0, 0, coach()),
      visitors: people([[3.15, 0.33, 3.4, '#3f6a8a'], [3.4, 0.33, 3.15, '#e0b04a'], [3.35, 0.33, 3.45, '#ece4d3'], [2.0, land(2.0, 2.85), 2.85, '#4f7a5a'], [1.75, land(1.75, 3.0), 3.0, '#c9584a']]),
      complete: lights(),
    });
    for (const k of [...this.parts.kangaroos.children, ...this.parts.coach.children]) mergeStatic(k);
  }

  tick(minutes, time) {
    // 岩は、大地からゆっくりせり上がる
    const up = growth(minutes, this.unlockedAt('rock'), this.unlockedAt('boulders'));
    this.parts.rock.scale.y = 0.12 + 0.88 * up;
    const night = minutes >= 600 && ambience.night;
    bulbs.forEach((m, i) => (m.emissiveIntensity = night ? 0.95 + Math.sin(time * 0.7 + i * 1.3) * 0.45 : 0));
    glass.emissive.set(night ? '#d9a860' : '#000000');
    falling.opacity = 0.5 + Math.sin(time * 3) * 0.06;
    this.parts.kangaroos.children.forEach((k, i) => {
      const [x, z, turn] = ROOS[i];
      if (i % 2) {
        // 立ち止まって、ときどき身を起こす
        k.rotation.z = Math.max(0, Math.sin(time * 0.5 + i)) * 0.12;
        return;
      }
      // はねながら、小さな輪を回る
      const a = time * 0.28 + i * 2 + turn;
      const [px, pz] = [x + Math.cos(a) * 0.32, z + Math.sin(a) * 0.32];
      k.position.set(px, land(px, pz) + Math.abs(Math.sin(time * 3.4 + i)) * 0.075, pz);
      k.rotation.set(0, -a - Math.PI / 2, Math.cos(time * 6.8 + i * 2) * 0.08);
    });
    const t = 0.5 + Math.sin(time * 0.06) * 0.42;
    const at = t * 59;
    const i = Math.floor(at);
    const [p, q] = [ROAD[i], ROAD[i + 1]];
    const bus = this.parts.coach.children[0];
    const [x, z] = [p.x + (q.x - p.x) * (at - i), p.z + (q.z - p.z) * (at - i)];
    bus.position.set(x, land(x, z), z);
    bus.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x) + (Math.cos(time * 0.06) > 0 ? 0 : Math.PI);
    flock(this.parts.birds, time);
  }
}
