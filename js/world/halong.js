// ハロン湾：エメラルド色の入り江に、石灰岩の島々が立つ
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, sugarPalms, trees } from './monument-kit.js';
import { birds, drift, flock, hull, karsts, lake, mist, people, place, terrain, tiledRoof, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#66793c', '#4d6032'];
const lamp = new THREE.MeshStandardMaterial({ color: '#4b3b2d', roughness: 1 }); // 船室の窓とランタン
const SEA = 0.16;

// 岸：西側に砂浜の広がる、入り江を囲む低い陸
const coast = (x, z) => {
  const a = Math.atan2(z, x);
  const west = smooth(0.9, 0.2, Math.abs(((a - 2.55 + Math.PI * 3) % (Math.PI * 2)) - Math.PI));
  return 5.05 - west * 1.5 + fbm3(x * 0.7, 4, z * 0.7, 3) * 0.7 - Math.hypot(x, z); // 正：海、負：陸
};
const land = (x, z) => 0.14 - smooth(-0.1, 1.5, coast(x, z)) * 0.65 + smooth(0, -0.8, coast(x, z)) * 0.32;

const NORTH = [[-1.4, -3.3, 0.85, 3.2, 31], [0.35, -4.0, 0.7, 2.5, 32], [1.95, -3.0, 0.9, 3.6, 33]];
const EAST = [[3.55, -1.9, 0.65, 2.3, 34], [4.35, -0.1, 0.55, 1.9, 35], [3.1, 0.2, 0.42, 1.35, 36], [-3.2, -2.3, 0.6, 1.9, 37]];
const SOUTH = [[2.95, 3.0, 0.62, 2.0, 38], [0.4, 4.15, 0.4, 1.05, 39], [1.95, 4.05, 0.32, 0.85, 40]];
const islets = (list) => list.map(([x, z, r, h, seed]) => [x, z, r, h, seed, -0.1]);

function shore() {
  const [green, deep, sand, bed] = [...SOIL, '#dcc99c', '#6f9184'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(green).lerp(deep, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)));
    const d = coast(x, z);
    c.lerp(sand, smooth(-0.75, -0.55, d + fbm3(x * 2, 2, z * 2, 2) * 0.2)).lerp(bed, smooth(0.1, 0.7, d));
  }, { seed: 23, base: SOIL });
}

// 岸辺に散らばる岩
function rocks() {
  const r = rng(8);
  const spots = [];
  for (let i = 0; i < 400 && spots.length < 60; i++) {
    const a = r() * 6.3;
    const d = 3.4 + r() * 2.1;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (Math.abs(coast(x, z)) > 0.22 || (x < -1.8 && z > 0.4)) continue;
    const s = 0.08 + r() ** 2 * 0.2;
    spots.push({ position: [x, 0.13, z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s, s], color: ['#8d887c', '#a09a8a', '#78746a'][i % 3] });
  }
  return instanced(rockGeometry(41, 3), rockMat(), spots);
}

// 海からそびえるアーチ岩
function arch() {
  const [cx, cz] = [-0.75, 1.85];
  const legs = karsts([[cx - 0.62, cz, 0.34, 1.05, 51, -0.1], [cx + 0.62, cz + 0.1, 0.3, 0.95, 52, -0.1]], { waterline: true, steep: 6 });
  const span = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[cx - 0.66, 0.6, cz], [cx - 0.4, 1.0, cz + 0.02], [cx, 1.17, cz + 0.05], [cx + 0.42, 0.95, cz + 0.08], [cx + 0.64, 0.55, cz + 0.1]].map((p) => new THREE.Vector3(...p))), 30, 0.26, 14);
  const pos = span.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    pos.setXYZ(i, x + fbm3(x * 4, y * 4, z * 4, 3) * 0.14, y + fbm3(x * 3, y * 3 + 5, z * 3, 3) * 0.2, z + fbm3(x * 4 + 9, y * 4, z * 4, 3) * 0.14);
  }
  span.computeVertexNormals();
  const scrub = trees([[cx - 0.55, 0.98, cz, 0.13], [cx + 0.05, 1.28, cz + 0.05, 0.12], [cx + 0.5, 0.95, cz + 0.1, 0.11], [cx - 0.25, 1.2, cz, 0.1]], { seed: 4 });
  return group(0, 0, 0, legs, mesh(span, mat('#8d887c', { surface: 'rock' })), scrub);
}

// 赤い帆のジャンク船。帆は竹の骨で張った、扇のような形
function junk(x, z, turn, s, sail = '#b5532f') {
  const g = place(group(), x, SEA - 0.05 * s, z, turn);
  g.scale.setScalar(s);
  const wood = mat('#6b4229', { surface: 'wood' });
  const light = mat('#9a6a42', { surface: 'wood' });
  g.add(hull(1.7, 0.5, 0.26, wood), box(0.82, 0.17, 0.34, light, -0.2, 0.2, 0), box(0.7, 0.08, 0.35, lamp, -0.2, 0.25, 0), box(0.92, 0.025, 0.42, wood, -0.2, 0.37, 0), box(0.42, 0.13, 0.28, light, -0.36, 0.39, 0), box(0.34, 0.06, 0.29, lamp, -0.36, 0.425, 0), box(0.5, 0.025, 0.36, mat('#8f3b2a'), -0.36, 0.52, 0));
  for (const [mx, h, w] of [[0.38, 1.35, 0.62], [-0.02, 1.6, 0.74], [-0.62, 1.05, 0.42]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.012, 0.02, h, 7), wood, mx, h / 2 + 0.15, 0));
    const ribs = 6;
    const base = 0.62;
    const tall = h - base + 0.1;
    // 帆の輪郭：後ろが弧をえがく
    const edge = (t) => w * (0.62 + 0.38 * Math.sin(t * Math.PI * 0.72 + 0.35)) * (1 - 0.42 * t * t);
    const outline = [];
    for (let i = 0; i <= ribs * 3; i++) outline.push([-edge(i / (ribs * 3)), (i / (ribs * 3)) * tall + (i % 3 ? 0 : 0.0) - 0.1 * (1 - i / (ribs * 3))]);
    const shape = new THREE.Shape([[0.13, 0], [0.13, tall * 0.86], ...outline.reverse()].map(([a, b]) => new THREE.Vector2(a, b)));
    const cloth = place(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }), mat(sail)), mx, base, 0.02, 0.22);
    g.add(cloth);
    for (let i = 0; i <= ribs; i++) {
      const t = i / ribs;
      const rib = box(edge(t) + 0.13, 0.013, 0.02, light, (0.13 - edge(t)) / 2, t * tall * 0.93, 0.004);
      cloth.add(rib);
    }
  }
  return g;
}

// 海に浮かぶ漁村：いかだの上の、色とりどりの小さな家
function floatingVillage() {
  const g = place(group(), -1.6, SEA, -0.75, 0.25);
  const deck = mat('#8a6f4e', { surface: 'wood' });
  const drums = [];
  const list = [[-0.75, -0.1, '#5f93a8', '#9a4a35'], [0, 0.12, '#d9b25e', '#5b6d73'], [0.78, -0.05, '#7fa27a', '#a5583c'], [0.4, 0.95, '#c98a78', '#5b6d73'], [-0.45, 0.95, '#e4ddca', '#3f6a75']];
  for (const [x, z, wall, roof] of list) {
    g.add(box(0.66, 0.035, 0.62, deck, x, 0.04, z), box(0.4, 0.23, 0.32, mat(wall), x, 0.07, z - 0.06), box(0.09, 0.16, 0.012, mat('#4b3b2d'), x - 0.08, 0.07, z + 0.104), box(0.1, 0.08, 0.012, lamp, x + 0.09, 0.15, z + 0.104));
    const top = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.24, 0], [0, 0.12], [0.24, 0], [0.24, 0.02], [0, 0.145], [-0.24, 0.02]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.5, bevelEnabled: false });
    top.translate(0, 0, -0.25);
    top.rotateY(Math.PI / 2);
    g.add(mesh(top, mat(roof), x, 0.3, z - 0.06));
    for (const a of [-0.24, 0, 0.24]) for (const b of [-0.24, 0.24]) drums.push({ position: [x + a, 0.01, z + b], rotation: [0, 0, Math.PI / 2], scale: [0.05, 0.14, 0.05] });
  }
  // 生けすの枠
  for (const [x, z] of [[1.35, 0.75], [1.35, 1.2], [1.8, 0.75], [1.8, 1.2]]) for (const [w, d, a, b] of [[0.45, 0.04, 0, 0.22], [0.45, 0.04, 0, -0.22], [0.04, 0.45, 0.22, 0], [0.04, 0.45, -0.22, 0]]) g.add(box(w, 0.03, d, deck, x + a, 0.03, z + b));
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 10), mat('#2f6b9a'), drums), people([[0.15, 0.06, 0.36, '#a84a3a'], [-0.6, 0.06, 0.2, '#3f6a75'], [1.35, 0.05, 0.98, '#7a6a3a']], { hats: true }));
  return g;
}

// 砂浜：パラソルと、桟橋、海の家
const HUT = [-4.35, 2.35];
function beach() {
  const g = group();
  const r = rng(5);
  for (const [x, z, color] of [[-3.35, 1.55, '#c8553d'], [-3.6, 2.35, '#e0b04a'], [-3.2, 2.95, '#3f7f8f'], [-3.95, 1.2, '#e8e2d2'], [-2.75, 3.45, '#c8553d']]) {
    const y = land(x, z);
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), mat('#e8e2d2'), x, y + 0.2, z), mesh(new THREE.ConeGeometry(0.24, 0.1, 12), mat(color), x, y + 0.42, z));
    for (const s of [-1, 1]) {
      const bed = box(0.09, 0.02, 0.26, mat('#e8e2d2'), x + s * 0.12, y + 0.05, z + 0.05);
      bed.rotation.y = r() * 0.3;
      g.add(bed);
    }
  }
  const [hx, hz] = HUT;
  g.add(place(box(0.8, 0.36, 0.55, mat('#b98a5a', { surface: 'wood' })), hx, land(hx, hz) + 0.18, hz, 0.9), place(tiledRoof(1.15, 0.9, 0.34, mat('#a88c58', { surface: 'thatch' }), { ridge: 0.45, lift: 0.02 }), hx, land(hx, hz) + 0.36, hz, 0.9));
  const wood = mat('#8a6f4e', { surface: 'wood' });
  const planks = Array.from({ length: 22 }, (_, i) => ({ position: [-3.05 + i * 0.075, 0.3, 0.98 - i * 0.02], rotation: [0, 0.26, 0], scale: [0.068, 0.02, 0.32] }));
  g.add(instanced(unit, wood, planks));
  for (let i = 0; i < 5; i++) for (const s of [-0.13, 0.13]) g.add(beam([-2.95 + i * 0.36, -0.3, 0.97 - i * 0.1 + s], [-2.95 + i * 0.36, 0.34, 0.97 - i * 0.1 + s], 0.018, wood));
  g.add(people([[-3.1, land(-3.1, 2.2), 2.2, '#c8553d'], [-3.0, land(-3.0, 2.35), 2.35, '#3f7f8f'], [-3.5, land(-3.5, 1.9), 1.9, '#e0b04a']]));
  return g;
}

function kayaks() {
  const g = group();
  for (const [x, z, turn, color] of [[-0.95, 2.6, 0.5, '#d9662f'], [-0.35, 3.0, 0.8, '#e0b43a'], [-0.6, 1.75, 1.4, '#3f8f8a']]) {
    const k = place(group(), x, SEA - 0.015, z, turn);
    k.add(hull(0.5, 0.11, 0.06, mat(color)), people([[-0.06, 0.0, 0, '#c94a3a'], [0.09, 0.0, 0, '#e4ddca']], { s: 0.8 }));
    const oar = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.34, 5), mat('#3a3a3a'), 0, 0.09, 0);
    oar.rotation.x = 1.25;
    k.add(oar);
    g.add(k);
  }
  return g;
}

export default class HaLong extends StagedWorld {
  static staticParts = ['island', 'beach', 'village'];
  constructor(scene) {
    const dry = (x, z) => coast(x, z) < -0.62 && Math.hypot(x - HUT[0], z - HUT[1]) > 0.75;
    super(scene, getWorld('halong').stages, {
      island: islandBase({ seed: 23, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8d887c' }),
      shore: group(0, 0, 0, shore(), rocks()),
      water: lake(land, SEA, { radius: 5.6 }),
      green: group(0, 0, 0, grass(roundOutline(23), { seed: 23, count: 2200, height: 0.1, heightAt: land, avoid: (x, z) => !dry(x, z) }), trees(scatter(34, { seed: 25, radius: 5.65, size: [0.16, 0.3], y: (x, z) => land(x, z) - 0.03, ok: dry }), { colors: ['#4f7336', '#3f622c', '#648040'], seed: 26 })),
      north: karsts(islets(NORTH), { waterline: true, lush: 0.14 }),
      junk: group(0, 0, 0, junk(0.75, 0.55, 0.55, 0.92)),
      east: karsts(islets(EAST), { waterline: true, lush: 0.14 }),
      beach: beach(),
      village: floatingVillage(),
      arch: arch(),
      palms: sugarPalms([[-4.5, land(-4.5, 1.6), 1.6, 0.42], [-4.05, land(-4.05, 3.05), 3.05, 0.46], [-3.45, land(-3.45, 3.75), 3.75, 0.4], [-4.75, land(-4.75, 0.6), 0.6, 0.44]]),
      south: karsts(islets(SOUTH), { waterline: true, lush: 0.14 }),
      fleet: group(0, 0, 0, junk(2.35, 1.55, -0.45, 0.62, '#c98a3c'), junk(-0.1, -1.95, 0.2, 0.55, '#a8472e')),
      kayaks: kayaks(),
      gulls: birds(9, [0.6, 3.4, 0.2]),
      complete: mist([[-1.0, 0.75, -2.5, 1.2], [1.7, 0.95, -2.2, 1.2], [3.6, 0.65, -0.9, 0.95], [2.4, 0.6, 2.5, 0.85]], { opacity: 0.055 }),
    });
    for (const key of ['junk', 'fleet', 'kayaks']) for (const boat of this.parts[key].children) {
      mergeStatic(boat);
      boat.userData.y = boat.position.y;
    }
  }

  tick(minutes, time) {
    lamp.emissive.set(minutes >= 600 && ambience.night ? '#f0a24a' : '#000000');
    for (const key of ['junk', 'fleet', 'kayaks']) this.parts[key].children.forEach((boat, i) => {
      boat.position.y = boat.userData.y + Math.sin(time * 1.0 + i * 2.1) * 0.014;
      boat.rotation.z = Math.sin(time * 0.8 + i * 1.7) * 0.022;
    });
    flock(this.parts.gulls, time);
    drift(this.parts.complete, time);
  }
}
