// 桂林：漓江と、切り立った岩山の連なり
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees, water } from './monument-kit.js';
import { drift, hull, karsts, mist, people, place, terrain, tiledRoof, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#6a7f3c', '#4a6430'];
const lamp = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 1 }); // 窓とちょうちん
const WATER = 0.17;

// 漓江：島をS字に横切る
const river = new THREE.CatmullRomCurve3([[-6.4, 0, -1.6], [-4.2, 0, -1.2], [-2.2, 0, 0.7], [0, 0, 1.6], [2.0, 0, 0.5], [3.1, 0, -1.4], [4.3, 0, -2.6], [6.4, 0, -2.9]].map((p) => new THREE.Vector3(...p)));
const FLOW = river.getPoints(90);
const toRiver = (x, z) => FLOW.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
const bank = (x, z) => toRiver(x, z) + fbm3(x * 0.9, 3, z * 0.9, 3) * 0.3;
const land = (x, z) => {
  const d = bank(x, z);
  return -0.12 + smooth(0.5, 1.05, d) * 0.42 + Math.max(0, fbm3(x * 0.5, 6, z * 0.5, 3)) * 0.5 * smooth(1.1, 2.4, d);
};

const PEAKS = [[-4.0, -3.5, 0.82, 2.9, 1], [-2.7, -4.35, 0.7, 2.2, 2], [-1.6, -2.7, 0.95, 3.9, 3], [-0.2, -4.5, 0.8, 3.0, 4], [0.75, -2.55, 0.78, 3.1, 5], [2.0, -4.35, 0.85, 3.7, 6], [-3.0, -2.55, 0.6, 1.9, 7], [3.35, -4.35, 0.55, 2.0, 8]];
const SOUTH = [[-4.75, 1.85, 0.72, 2.6, 9], [4.75, 0.75, 0.75, 2.9, 10], [-3.7, 3.4, 0.55, 1.6, 11], [4.35, 2.55, 0.5, 1.5, 12]];
const nearPeak = (x, z, gap = 0.2) => [...PEAKS, ...SOUTH].some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r * 1.25 + gap);
const rise = (list) => list.map(([x, z, r, h, seed]) => [x, z, r, h, seed, land(x, z) - 0.05]);

function ground() {
  const [green, deep, sand, mud] = [...SOIL, '#b9a67c', '#6b6a4a'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(green).lerp(deep, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)));
    const d = bank(x, z);
    c.lerp(sand, smooth(1.0, 0.82, d) * 0.85).lerp(mud, smooth(0.72, 0.6, d));
  }, { seed: 21, base: SOIL });
}

// 川面：島の縁の内側だけに張る
function flow() {
  const pos = [];
  const uv = [];
  const WIDE = 1.05;
  const at = (i, s) => {
    const p = FLOW[i];
    const q = FLOW[Math.min(FLOW.length - 1, i + 1)];
    const o = FLOW[Math.max(0, i - 1)];
    const len = Math.hypot(q.x - o.x, q.z - o.z);
    return [p.x - ((q.z - o.z) / len) * s * WIDE, WATER, p.z + ((q.x - o.x) / len) * s * WIDE];
  };
  for (let i = 0; i < FLOW.length - 1; i++) {
    if (Math.hypot(FLOW[i].x, FLOW[i].z) > 5.75 || Math.hypot(FLOW[i + 1].x, FLOW[i + 1].z) > 5.75) continue;
    for (const p of [at(i, -1), at(i, 1), at(i + 1, 1), at(i, -1), at(i + 1, 1), at(i + 1, -1)]) {
      pos.push(...p);
      uv.push(0, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.computeVertexNormals();
  const m = mesh(geo, water('#4a7d6c'));
  m.castShadow = false;
  return m;
}

// 象鼻山：鼻を水に垂らした象のような、穴のあいた岩
function elephant() {
  const g = karsts([[-1.75, 2.45, 0.78, 1.35, 14, land(-1.75, 2.45)], [-1.2, 0.98, 0.2, 0.95, 15, -0.08]], { steep: 5 });
  const arch = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.62, 0.95, 2.35], [-1.45, 1.17, 1.85], [-1.28, 1.05, 1.3], [-1.2, 0.5, 1.0]].map((p) => new THREE.Vector3(...p))), 24, 0.22, 12);
  const pos = arch.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    pos.setXYZ(i, x + fbm3(x * 4, y * 4, z * 4, 3) * 0.14, y + fbm3(x * 3, y * 3 + 5, z * 3, 3) * 0.16, z + fbm3(x * 4 + 9, y * 4, z * 4, 3) * 0.14);
  }
  arch.computeVertexNormals();
  const pagoda = group(-1.85, land(-1.75, 2.45) + 1.36, 2.45);
  const brick = mat('#9c7a5e', { surface: 'stone' });
  for (let i = 0; i < 4; i++) pagoda.add(mesh(new THREE.CylinderGeometry(0.1 - i * 0.017, 0.11 - i * 0.017, 0.12, 8), brick, 0, 0.05 + i * 0.13, 0), mesh(new THREE.ConeGeometry(0.16 - i * 0.022, 0.05, 8), mat('#4f5252'), 0, 0.135 + i * 0.13, 0));
  pagoda.add(mesh(new THREE.ConeGeometry(0.03, 0.18, 6), brick, 0, 0.6, 0));
  return group(0, 0, 0, g, mesh(arch, mat('#8d887c', { surface: 'rock' })), pagoda);
}

// 棚田：水を張った田が、段々に重なる
const FIELD = { x: 2.55, z: 3.7 };
const inField = (x, z) => Math.hypot((x - FIELD.x) / 1.75, (z - FIELD.z) / 1.45) < 1;
function paddies() {
  const g = group(FIELD.x, land(FIELD.x, FIELD.z), FIELD.z);
  const r = rng(6);
  const plants = [];
  const shapeOf = (s, k) => new THREE.Shape(Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const d = s * 0.9 * (1 + fbm3(Math.cos(a) * 1.3 + k * 0.25, Math.sin(a) * 1.3, 2, 2) * 0.55);
    return new THREE.Vector2(Math.cos(a) * d * 1.62, Math.sin(a) * d * 1.3);
  }));
  for (let k = 0; k < 6; k++) {
    const s = 1 - k * 0.155;
    const y = k * 0.1;
    const bankGeo = new THREE.ExtrudeGeometry(shapeOf(s, k), { depth: 0.3, bevelEnabled: false });
    const pool = new THREE.ShapeGeometry(shapeOf(s - 0.025, k));
    for (const geo of [bankGeo, pool]) geo.rotateX(-Math.PI / 2);
    g.add(mesh(bankGeo, mat('#6f7a3f', { surface: 'soil' }), 0, y - 0.24, 0), mesh(pool, k % 3 === 1 ? mat('#8aa04a', { surface: 'grass' }) : water('#6f8f80'), 0, y + 0.064, 0));
    for (let i = 0; i < 130 * s; i++) {
      const a = r() * Math.PI * 2;
      const d = (k === 5 ? Math.sqrt(r()) * 0.9 : 0.86 + r() * 0.09) * s;
      plants.push({ position: [Math.cos(a) * d * 1.44, y + 0.09, Math.sin(a) * d * 1.15], rotation: [0, a, 0], scale: [0.012, 0.08, 0.03], color: ['#8fae4c', '#79983f', '#a3b65a'][i % 3] });
    }
  }
  g.add(instanced(new THREE.ConeGeometry(1, 1, 4), mat('#fdfdfd'), plants));
  return g;
}

// 白壁と灰色の瓦の村
const HOUSES = [[0.15, 3.05, 0.2, 1], [0.95, 2.55, -0.25, 0.85], [-0.35, 3.85, 0.1, 0.9], [0.65, 3.75, -0.1, 1.05], [-0.5, 4.75, 0.3, 0.85], [0.6, 4.75, -0.2, 0.95]];
function village() {
  const g = group();
  const wall = mat('#e4dfd2');
  const tile = mat('#54585a', { surface: 'stone' });
  for (const [x, z, turn, s] of HOUSES) {
    const h = place(group(), x, land(x, z) - 0.03, z, turn);
    h.add(box(0.62 * s, 0.4 * s, 0.4 * s, wall), box(0.66 * s, 0.06, 0.44 * s, mat('#7a7468', { surface: 'stone' })));
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.3, 0], [0, 0.17], [0.3, 0], [0.3, 0.025], [0, 0.2], [-0.3, 0.025]].map(([a, b]) => new THREE.Vector2(a * s, b * s))), { depth: 0.6 * s, bevelEnabled: false });
    roof.translate(0, 0, -0.3 * s);
    roof.rotateY(Math.PI / 2);
    h.add(mesh(roof, tile, 0, 0.4 * s, 0));
    // 馬の頭の形をした、段々の妻壁
    for (const e of [-1, 1]) for (const [d, t] of [[0.46, 0.44], [0.3, 0.54], [0.14, 0.64]]) h.add(box(0.035, t * s, d * s, wall, e * 0.31 * s, 0, 0), box(0.06, 0.025, (d + 0.05) * s, tile, e * 0.31 * s, t * s, 0));
    h.add(box(0.12 * s, 0.22 * s, 0.01, mat('#5a3d2a'), 0, 0.02, 0.2 * s));
    for (const e of [-0.19, 0.19]) h.add(box(0.11 * s, 0.1 * s, 0.012, lamp, e * s, 0.2 * s, 0.2 * s));
    g.add(h);
  }
  return g;
}

// 川べりの、反った屋根のあずまや
function pavilion() {
  const [x, z] = [2.2, 1.95];
  const g = place(group(), x, land(x, z), z, 0.4);
  g.add(box(0.8, 0.1, 0.8, mat('#9b958a', { surface: 'stone' })));
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.52, 10), mat('#9a3b2c'), a * 0.27, 0.36, b * 0.27));
  g.add(box(0.62, 0.05, 0.62, mat('#7d3426'), 0, 0.58, 0), place(tiledRoof(0.95, 0.95, 0.4, mat('#4d5557', { surface: 'stone' }), { ridge: 0.06, lift: 0.17 }), 0, 0.62, 0));
  return g;
}

// 川岸の竹：弓なりに垂れる
function bamboo() {
  const r = rng(17);
  const poles = [];
  const leaves = [];
  const spots = [];
  for (let i = 4; i < FLOW.length - 4; i += 1) for (const s of [-1, 1]) if (r() < 0.27) spots.push([FLOW[i].x + (r() - 0.5) * 0.2, FLOW[i].z + s * (1.12 + r() * 0.25)]);
  for (const [x, z] of spots) {
    if (Math.hypot(x, z) > 5.5 || toRiver(x, z) < 0.88 || nearPeak(x, z, -0.1) || inField(x, z) || HOUSES.some((h) => Math.hypot(h[0] - x, h[1] - z) < 0.55) || Math.hypot(x - 2.2, z - 1.95) < 0.7 || Math.hypot(x + 1.2, z - 2.2) < 1.1) continue;
    const y = land(x, z);
    for (let k = 0; k < 7; k++) {
      const a = r() * Math.PI * 2;
      const h = 0.75 + r() * 0.5;
      const lean = 0.12 + r() * 0.2;
      poles.push({ position: [x + Math.cos(a) * lean * 0.35, y + h * 0.42, z + Math.sin(a) * lean * 0.35], rotation: [Math.sin(a) * lean, 0, -Math.cos(a) * lean], scale: [0.012, h * 0.9, 0.012] });
      for (let j = 0; j < 3; j++) leaves.push({ position: [x + Math.cos(a) * lean * (0.7 + j * 0.45), y + h * (0.6 + j * 0.17), z + Math.sin(a) * lean * (0.7 + j * 0.45)], rotation: [r(), a, 0.3], scale: [0.2 - j * 0.035, 0.15, 0.2 - j * 0.035], color: ['#7d9a45', '#6b8a3b', '#91a854'][(k + j) % 3] });
    }
  }
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(1, 1, 1, 6), mat('#8a9a4e'), poles), instanced(clumpGeometry('leaf', 40), leafMat('leaf'), leaves));
}

// 竹のいかだと鵜飼いの漁師
function raft(x, z, turn, light) {
  const g = place(group(), x, WATER + 0.02, z, turn);
  const cane = mat('#b59a58', { surface: 'wood' });
  for (let i = -3; i <= 3; i++) {
    const c = new THREE.CylinderGeometry(0.02, 0.02, 0.95, 7);
    c.rotateZ(Math.PI / 2);
    g.add(mesh(c, cane, 0, 0.01, i * 0.041));
    const tip = mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.16, 7), cane, 0.53, 0.045, i * 0.041);
    tip.rotation.z = -Math.PI / 2 + 0.5;
    g.add(tip);
  }
  g.add(people([[-0.1, 0.03, 0, '#3f5166']], { s: 1.35, hats: true }));
  const pole = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.8, 5), cane, -0.02, 0.24, 0.09);
  pole.rotation.x = 0.4;
  g.add(pole);
  const bird = mat('#23262a');
  for (const [bx, bz] of [[0.25, 0.06], [-0.35, -0.05]]) {
    g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), bird, bx, 0.07, bz), mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.06, 6), bird, bx + 0.015, 0.11, bz), mesh(new THREE.ConeGeometry(0.008, 0.035, 5), mat('#c79a3f'), bx + 0.03, 0.135, bz));
  }
  if (light) g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), cane, 0.38, 0.17, 0), mesh(new THREE.SphereGeometry(0.035, 10, 8), lamp, 0.38, 0.3, 0));
  return g;
}
function cruise() {
  const g = place(group(), 3.0, WATER - 0.05, -1.15, -1.0);
  g.add(hull(1.15, 0.34, 0.17, mat('#ddd8cc')), box(0.72, 0.13, 0.25, mat('#e9e4d8'), -0.04, 0.15, 0), box(0.6, 0.075, 0.262, lamp, -0.04, 0.18, 0), box(0.82, 0.02, 0.31, mat('#9a3b2c'), -0.04, 0.28, 0), box(0.4, 0.02, 0.28, mat('#ddd8cc'), -0.1, 0.4, 0));
  for (const x of [-0.27, 0.07]) for (const z of [-0.12, 0.12]) g.add(box(0.012, 0.11, 0.012, mat('#ddd8cc'), x, 0.29, z));
  return g;
}

export default class Guilin extends StagedWorld {
  static staticParts = ['island', 'river', 'elephant', 'paddies', 'village', 'pavilion', 'boats'];
  constructor(scene) {
    const open = (x, z) => bank(x, z) > 1.12 && !nearPeak(x, z) && !inField(x, z) && Math.hypot(x + 1.75, z - 2.45) > 0.95;
    const clear = (x, z) => open(x, z) && !HOUSES.some((h) => Math.hypot(h[0] - x, h[1] - z) < 0.6) && Math.hypot(x - 2.2, z - 1.95) > 0.75;
    super(scene, getWorld('guilin').stages, {
      island: islandBase({ seed: 21, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8a8478' }),
      valley: ground(),
      river: group(0, 0, 0, flow()),
      grass: grass(roundOutline(21), { seed: 21, count: 2800, height: 0.12, heightAt: land, avoid: (x, z) => !clear(x, z) }),
      peaks: karsts(rise(PEAKS.slice(0, 3)), { lush: 0.2 }),
      peaksEast: karsts(rise(PEAKS.slice(3)), { lush: 0.2 }),
      bamboo: bamboo(),
      paddies: paddies(),
      village: village(),
      elephant: elephant(),
      rafts: group(0, 0, 0, raft(-0.5, 1.35, 0.35, true), raft(1.35, 1.0, 0.7, false)),
      peaksSouth: karsts(rise(SOUTH), { lush: 0.2 }),
      woods: trees(scatter(52, { seed: 23, radius: 5.5, size: [0.16, 0.3], y: (x, z) => land(x, z) - 0.03, ok: clear }), { colors: ['#58773a', '#47662f', '#6c8843'], seed: 24 }),
      pavilion: pavilion(),
      boats: group(0, 0, 0, cruise()),
      complete: mist([[-3.4, 1.15, -2.9, 1.25], [-0.6, 0.95, -3.3, 1.3], [1.4, 1.5, -3.4, 1.1], [-3.9, 0.8, 0.6, 1.0], [3.7, 0.85, -0.9, 1.0]], { opacity: 0.06 }),
    });
    for (const r of this.parts.rafts.children) mergeStatic(r);
  }

  tick(minutes, time) {
    lamp.emissive.set(minutes >= 600 && ambience.night ? '#f0a24a' : '#000000');
    this.parts.rafts.children.forEach((r, i) => {
      r.position.y = WATER + 0.02 + Math.sin(time * 1.1 + i * 2) * 0.008;
      r.rotation.z = Math.sin(time * 0.9 + i) * 0.015;
    });
    drift(this.parts.complete, time);
  }
}
