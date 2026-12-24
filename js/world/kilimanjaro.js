// キリマンジャロ：雪をいただくアフリカの最高峰と、ふもとのサバンナ
import { THREE, StagedWorld, ambience, group, growth, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { fbm3, grass, lattice, noise3, paint, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, drift, flock, lake, mist, painted, people, place, terrain, unit } from './scenery-kit.js';
import { acacias, campfire, elephant, giraffe, hut, merge, zebra } from './savanna-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#a8904a', '#8a8040'];
const lamp = new THREE.MeshStandardMaterial({ color: '#33251b', roughness: 1 }); // 家の戸口
const flame = new THREE.MeshStandardMaterial({ color: '#d9843a', roughness: 0.8 });
const canvas = new THREE.MeshStandardMaterial({ color: '#cdbb91', roughness: 0.9 }); // テント

// ---- 地形 ----
const PEAK = [-1.75, -1.75];
const REACH = 4.0;
const HOLE = [1.35, 2.35]; // 水飲み場
const VILLAGE = [-2.75, 2.75];
const CAMP = [3.35, -1.35];
const WATER = 0.13;
// 山のすそから頂までの高さ（すその外は 0）
const rise = (x, z) => {
  const [dx, dz] = [x - PEAK[0], z - PEAK[1]];
  const a = Math.atan2(dz, dx);
  const d = Math.hypot(dx, dz) / (REACH * (1 + fbm3(Math.cos(a) * 1.2, 3, Math.sin(a) * 1.2, 2) * 0.12));
  if (d >= 1) return 0;
  // なだらかなすそ野と、頂の平らなドーム
  const cone = Math.max(0, 1 - d) ** 1.4 * 2.95;
  const flat = 2.12 + (cone - 2.12) * 0.18;
  let y = cone > 2.12 ? flat : cone;
  // ひとつ横にならぶ、とがった岩峰（マウェンジ）
  const m = Math.hypot(x - 0.15, z + 2.85);
  y += Math.max(0, 1 - m / 0.95) ** 1.5 * (0.8 + Math.max(0, fbm3(x * 4, 2, z * 4, 3)) * 1.3);
  const steep = smooth(1, 0.75, d) * smooth(0.1, 0.24, d);
  const ridge = 1 - Math.abs(fbm3(Math.cos(a) * 3.2, d * 1.4, Math.sin(a) * 3.2, 4)) * 2.4;
  y += (ridge - 0.45) * 0.24 * steep * Math.min(1, y) + fbm3(x * 2.4, 1, z * 2.4, 4) * 0.2 * smooth(0, 0.8, y);
  // 頂の火口
  y -= smooth(0.055, 0.02, d) * 0.16;
  return Math.max(0, y) * smooth(6.0, 5.2, Math.hypot(x, z));
};
const plain = (x, z) => {
  const near = Math.min(Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) - 0.9, Math.hypot(x - CAMP[0], z - CAMP[1]) - 0.8, Math.hypot((x - HOLE[0]) * 0.8, z - HOLE[1]) - 0.75);
  return 0.18 + Math.max(0, fbm3(x * 0.45, 7, z * 0.45, 4) + 0.06) * 0.5 * smooth(0, 0.8, near) * smooth(5.9, 4.8, Math.hypot(x, z)) - smooth(0.78, 0.5, Math.hypot((x - HOLE[0]) * 0.8, z - HOLE[1])) * 0.3;
};
const land = (x, z) => plain(x, z) + rise(x, z);
const toHole = (x, z) => Math.hypot((x - HOLE[0]) * 0.8, z - HOLE[1]);
const PATH = new THREE.CatmullRomCurve3([[-2.3, 2.5], [-1.0, 3.3], [0.6, 3.75], [2.6, 3.2], [3.6, 1.6], [3.4, -0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(60);
const toPath = (x, z) => PATH.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 99);
function savanna() {
  const [a, b, dust, mud, green] = [...SOIL, '#c09a64', '#7a6040', '#6f7c3a'].map((c) => new THREE.Color(c));
  return terrain(plain, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.3, fbm3(x * 0.7, 2, z * 0.7, 4))).lerp(green, smooth(3.9, 2.9, Math.hypot(x - PEAK[0], z - PEAK[1])) * 0.8);
    const bare = Math.min(toPath(x, z) * 4.2, Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) / 0.85, Math.hypot(x - CAMP[0], z - CAMP[1]) / 0.7);
    c.lerp(dust, smooth(1.1, 0.6, bare + fbm3(x * 3, 1, z * 3, 2) * 0.4) * 0.85);
    c.lerp(mud, smooth(1.05, 0.75, toHole(x, z) + fbm3(x * 2, 3, z * 2, 2) * 0.2));
  }, { seed: 111, base: SOIL, surface: 'soil' });
}
// 山の面。colorAt で塗る。lift：面を持ち上げる高さ（氷河用）
function slope(colorAt, { lift = () => 0, reach = REACH * 1.13, rings = 96 } = {}) {
  const rows = [];
  for (let j = 0; j <= rings; j++) rows.push(Array.from({ length: 200 }, (_, i) => {
    const a = (i / 200) * Math.PI * 2;
    const d = Math.max(0.004, (j / rings) * reach);
    const [x, z] = [PEAK[0] + Math.cos(a) * d, PEAK[1] + Math.sin(a) * d];
    const out = smooth(5.75, 5.95, Math.hypot(x, z));
    const y = rise(x, z);
    return [x, (y > 0.004 ? plain(x, z) + y : plain(x, z) - 0.09) - 0.02 + lift(x, y, z) - out * 0.4, z];
  }));
  return painted(paint(lattice(rows, null), colorAt), 'rock');
}
function mountain() {
  const [grassy, forest, moor, desert, rock, ash] = ['#7f8240', '#3f5a2c', '#7a7348', '#8a7661', '#5d534c', '#a08f7d'].map((c) => new THREE.Color(c));
  return slope((c, x, y, z, ny) => {
    const h = y - 0.2 + fbm3(x * 1.4, 5, z * 1.4, 4) * 0.42;
    c.copy(grassy).lerp(forest, smooth(0.12, 0.35, h)).lerp(moor, smooth(0.85, 1.15, h)).lerp(desert, smooth(1.3, 1.7, h));
    c.lerp(rock, smooth(0.86, 0.66, ny) * smooth(0.9, 1.4, h) * 0.85).lerp(ash, smooth(0.05, 0.35, noise3(x * 5, y * 2, z * 5)) * smooth(1.5, 1.9, h) * 0.5);
  });
}
// 頂の雪と氷河：沢にそって、指のように下へのびる
const ice = (x, y, z) => {
  const [dx, dz] = [x - PEAK[0], z - PEAK[1]];
  const a = Math.atan2(dz, dx);
  const tongue = fbm3(Math.cos(a) * 3.4, 8, Math.sin(a) * 3.4, 4) * 1.5;
  const spare = Math.hypot(dx, dz) < 1.85 ? 1 : 0;
  return smooth(-0.05, 0.07, (y - 1.92 + tongue * 0.5 + fbm3(x * 5, y * 3, z * 5, 3) * 0.16) * spare - (1 - spare));
};
function glacier() {
  const [snow, blue, dirty] = ['#f7f9fb', '#c3d8e6', '#d9d6cf'].map((c) => new THREE.Color(c));
  const m = slope((c, x, y, z, ny) => {
    c.copy(snow).lerp(blue, smooth(0.9, 0.6, ny) * 0.75).lerp(dirty, smooth(0.1, 0.4, noise3(x * 6, y * 3, z * 6)) * 0.35);
  }, { lift: (x, y, z) => (ice(x, y, z) > 0 ? ice(x, y, z) * 0.075 - 0.02 : -0.06), reach: 2.0, rings: 84 });
  return m;
}

const clearOf = (x, z, gap = 0) => toHole(x, z) > 0.95 + gap && toPath(x, z) > 0.22 + gap && Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) > 0.95 + gap && Math.hypot(x - CAMP[0], z - CAMP[1]) > 0.75 + gap;
// すそ野の森
function forest() {
  const spots = scatter(135, { seed: 113, radius: 5.6, size: [0.14, 0.27], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => {
    const h = rise(x, z) + fbm3(x * 1.4, 5, z * 1.4, 4) * 0.3;
    return h > 0.1 && h < 0.75 && rise(x, z) > 0.05 && x + z > -4.6;
  } });
  return trees(spots, { seed: 114, colors: ['#3f5f2c', '#355226', '#4c6d34', '#466431'] });
}

// マサイの村（ボマ）：とげのある枝の囲いの中に、丸い家が並ぶ
function village() {
  const g = place(group(), VILLAGE[0], land(...VILLAGE) - 0.02, VILLAGE[1]);
  const r = rng(6);
  for (const [a, d, s] of [[0.3, 0.5, 1], [1.7, 0.52, 0.9], [3.0, 0.5, 1], [4.3, 0.5, 0.95]]) {
    const h = place(hut(0.17, 0.17, lamp), Math.cos(a) * d, 0, Math.sin(a) * d, -a - Math.PI / 2);
    h.scale.setScalar(s);
    g.add(h);
  }
  const twigs = [];
  for (let i = 0; i < 260; i++) {
    const a = (i / 260) * Math.PI * 2;
    if (Math.abs(a - 5.5) < 0.17) continue;
    const d = 0.86 + (r() - 0.5) * 0.06;
    twigs.push({ position: [Math.cos(a) * d, 0.045 + r() * 0.03, Math.sin(a) * d], rotation: [(r() - 0.5) * 1.6, r() * 3, (r() - 0.5) * 1.6], scale: [0.009, 0.15 + r() * 0.05, 0.009] });
  }
  g.add(instanced(unit, mat('#7b6448', { surface: 'bark' }), twigs));
  return g;
}
// 赤い布をまとったマサイの人。やりを持つ
function maasai() {
  const [x, z] = VILLAGE;
  const spots = [[0.75, -0.72], [0.95, -0.55], [1.15, -0.65], [0.6, -0.98], [-0.05, 0.1], [1.5, 0.35]].map(([a, b]) => [x + a, land(x + a, z + b), z + b]);
  const spears = spots.slice(0, 4).map(([a, y, b]) => ({ position: [a + 0.045, y + 0.13, b], rotation: [0, 0, 0.06], scale: [0.006, 0.27, 0.006] }));
  return group(0, 0, 0, people(spots.map((p, i) => [...p, ['#c8302a', '#b3263a', '#d9452f', '#c8302a', '#a8322a', '#d9452f'][i]]), { s: 1.12 }), instanced(unit, mat('#5b4330'), spears));
}
// サファリのテントと、屋根を開けた車
function camp() {
  const g = place(group(), CAMP[0], land(...CAMP), CAMP[1], 0.5);
  const wood = mat('#6b4d36', { surface: 'wood' });
  for (const [x, z, turn] of [[-0.3, -0.25, 0.1], [0.32, -0.3, -0.15]]) {
    const t = place(group(), x, 0, z, turn);
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.2, 0], [0.2, 0], [0.17, 0.16], [0, 0.28], [-0.17, 0.16]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.42, bevelEnabled: false });
    t.add(mesh(roof, canvas, 0, 0.035, -0.21), box(0.46, 0.035, 0.6, wood, 0, 0, 0.06), box(0.11, 0.18, 0.01, lamp, 0, 0.037, 0.216));
    for (const s of [-1, 1]) {
      const fly = box(0.27, 0.012, 0.56, mat('#a8996e'), 0, 0, 0);
      const wing = group(s * 0.112, 0.268, 0.05, fly);
      wing.rotation.z = -s * 0.6;
      t.add(wing, box(0.012, 0.24, 0.012, wood, s * 0.2, 0.03, 0.3));
    }
    g.add(t);
  }
  g.add(campfire(0.0, 0, 0.3, flame, 1.1));
  for (const [x, z, turn] of [[-0.22, 0.32, 1.3], [0.2, 0.36, -1.1]]) g.add(place(group(0, 0, 0, box(0.07, 0.012, 0.07, canvas, 0, 0.05, 0), box(0.012, 0.09, 0.07, canvas, -0.035, 0.05, 0), box(0.012, 0.05, 0.06, wood, -0.025, 0, 0), box(0.012, 0.05, 0.06, wood, 0.025, 0, 0)), x, 0, z, turn));
  return g;
}
function jeep() {
  const g = group();
  const [tan, black, chrome] = [mat('#8f8a5c', { roughness: 0.6 }), mat('#262523'), mat('#4a4f4c')];
  g.add(box(0.4, 0.07, 0.17, tan, 0, 0.05, 0), box(0.13, 0.03, 0.16, tan, 0.13, 0.12, 0), box(0.25, 0.012, 0.17, tan, -0.07, 0.255, 0), box(0.012, 0.07, 0.15, mat('#9fb4ba', { roughness: 0.2 }), 0.055, 0.12, 0), box(0.02, 0.04, 0.14, chrome, 0.205, 0.06, 0));
  for (const x of [-0.185, 0.045]) for (const z of [-0.076, 0.076]) g.add(box(0.01, 0.14, 0.01, tan, x, 0.118, z));
  for (const x of [-0.12, -0.03]) g.add(box(0.045, 0.045, 0.13, mat('#6a4c33'), x, 0.12, 0));
  for (const x of [-0.125, 0.13]) for (const z of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.032, 16).rotateX(Math.PI / 2), black, x, 0.043, z * 0.078));
  g.add(people([[-0.03, 0.115, 0.03, '#e0cfa0'], [-0.12, 0.115, -0.03, '#4f7a8f']], { s: 0.72 }));
  return g;
}

// 動物たち：[x, z, 向き, 大きさ]
const ELEPHANTS = [[0.35, 2.15, 0.15, 1.35], [0.15, 2.75, -0.35, 1.15], [0.62, 2.12, 0.0, 0.62], [-0.55, 1.95, 0.1, 1.25], [2.35, 2.75, 2.75, 1.2]];
const GIRAFFES = [[2.9, 0.35, 2.4, 1.35], [3.3, 0.75, 2.8, 1.15], [2.35, 0.7, 1.9, 0.9]];
const ZEBRAS = [[2.75, 4.0, 0.3, 1.1], [3.2, 3.75, 0.6, 1.05], [3.65, 3.4, 0.4, 1.1], [3.15, 4.25, 0.2, 1], [3.75, 3.85, 0.7, 1.05], [4.1, 3.2, 0.5, 1.1], [3.45, 4.05, 0.4, 0.72]];
const herd = (list, make) => group(0, 0, 0, ...list.map(([x, z, turn, s], i) => place(make(s, i), x, land(x, z), z, turn)));

const waterhole = () => {
  const r = rng(5);
  const stones = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2 + r() * 0.2;
    const [x, z] = [HOLE[0] + (Math.cos(a) * 0.86) / 0.8, HOLE[1] + Math.sin(a) * 0.86];
    const s = 0.03 + r() * 0.05;
    return { position: [x, land(x, z) + 0.01, z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.3, s * 0.8, s], color: ['#a08a6c', '#8a7560', '#b59d7c'][i % 3] };
  });
  return group(0, 0, 0, lake(plain, WATER, { radius: 0.92, x: HOLE[0], z: HOLE[1], deep: '#4a6a62', shallow: '#a08a62', depth: 0.2 }), instanced(rockGeometry(43, 3), rockMat(), stones), grass(roundOutline(111), { seed: 118, count: 420, height: 0.16, colors: ['#75883f', '#889648'], heightAt: land, avoid: (x, z) => Math.abs(toHole(x, z) - 0.82) > 0.1 || x < 1.2 }));
};

export default class Kilimanjaro extends StagedWorld {
  static staticParts = ['island', 'village', 'camp'];
  constructor(scene) {
    const r = rng(112);
    const wide = (x, z) => rise(x, z) < 0.02 && clearOf(x, z, 0.12) && ![...ELEPHANTS, ...GIRAFFES, ...ZEBRAS].some(([a, b]) => Math.hypot(a - x, b - z) < 0.5);
    super(scene, getWorld('kilimanjaro').stages, {
      island: islandBase({ seed: 111, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#86705a', soil: '#7f5a38', moss: '#7f7a40' }),
      savanna: savanna(),
      mountain: mountain(),
      meadow: grass(roundOutline(111), { seed: 111, count: 2700, height: 0.13, colors: ['#b59f55', '#a08f48', '#c4b06a', '#8f8a44'], heightAt: plain, avoid: (x, z) => rise(x, z) > 0.12 || !clearOf(x, z, -0.05) }),
      stones: instanced(rockGeometry(43, 3), rockMat(), scatter(46, { seed: 115, radius: 5.6, size: [0.04, 0.14], ok: (x, z) => clearOf(x, z) && rise(x, z) < 0.05 }).map(([x, , z, s]) => ({ position: [x, land(x, z), z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.2, s * 0.8, s], color: ['#8f7a64', '#a18b70', '#7a6858'][Math.floor(r() * 3)] }))),
      forest: forest(),
      acacias: acacias(scatter(15, { seed: 116, radius: 5.2, size: [0.55, 0.85], y: plain, ok: (x, z) => wide(x, z) && (Math.abs(x - z) > 2.9 || x + z < 1.4) && !(x < -0.3 && z > 3) && !(x > 3 && z > -1.2) })),
      glacier: glacier(),
      waterhole: waterhole(),
      zebras: herd(ZEBRAS, (s, i) => zebra(s, i % 2 === 1)),
      elephants: herd(ELEPHANTS, (s) => elephant(s, s > 1)),
      village: village(),
      giraffes: herd(GIRAFFES, (s) => giraffe(s)),
      maasai: maasai(),
      camp: camp(),
      jeep: group(0, 0, 0, jeep()),
      clouds: mist([[-0.45, 1.35, -0.3, 1.0], [-2.7, 1.3, -0.3, 1.1], [0.6, 1.25, -1.5, 0.95], [-3.6, 1.35, -1.7, 0.9], [-1.4, 1.1, 0.5, 0.8]], { color: '#fbfaf6', opacity: 0.1 }),
      birds: birds(9, [1.0, 2.9, 2.0], { color: '#4a423a' }),
      complete: group(0, 0, 0, campfire(VILLAGE[0], land(...VILLAGE) - 0.01, VILLAGE[1] + 0.05, flame, 1.5)),
    });
    for (const key of ['zebras', 'elephants', 'giraffes', 'jeep']) merge(this.parts[key].children);
  }

  tick(minutes, time) {
    // 山は、野の向こうにゆっくりそびえていく。氷河と森も一緒に持ち上がる
    const up = 0.14 + 0.86 * growth(minutes, this.unlockedAt('mountain'), this.unlockedAt('forest'));
    this.parts.mountain.scale.y = up;
    const night = minutes >= 600 && ambience.night;
    lamp.emissive.set(night ? '#e08a3a' : '#000000');
    canvas.emissive.set(night ? '#8a5a20' : '#000000');
    flame.emissive.set(night ? '#ff9a3a' : '#5a2408');
    flame.emissiveIntensity = 1.2 + Math.sin(time * 9) * 0.25;
    // ゾウは耳と体をゆったり揺らし、シマウマの群れは少しずつ歩く
    this.parts.elephants.children.forEach((e, i) => {
      const [x, z, turn] = ELEPHANTS[i];
      const step = Math.sin(time * 0.1 + i * 1.4) * 0.1;
      const [px, pz] = [x + Math.cos(turn) * step, z - Math.sin(turn) * step];
      e.position.set(px, land(px, pz), pz);
      e.rotation.z = Math.sin(time * 0.8 + i) * 0.012;
    });
    this.parts.zebras.children.forEach((e, i) => {
      const [x, z, turn] = ZEBRAS[i];
      const step = Math.sin(time * 0.08 + i * 0.25) * 0.28;
      const [px, pz] = [x + Math.cos(turn) * step, z - Math.sin(turn) * step];
      e.position.set(px, land(px, pz), pz);
    });
    this.parts.giraffes.children.forEach((e, i) => (e.rotation.z = Math.sin(time * 0.45 + i * 2) * 0.03));
    const t = (0.5 + Math.sin(time * 0.05) * 0.42) * 59;
    const i = Math.floor(t);
    const [p, q] = [PATH[i], PATH[i + 1]];
    const car = this.parts.jeep.children[0];
    const [x, z] = [p.x + (q.x - p.x) * (t - i), p.z + (q.z - p.z) * (t - i)];
    car.position.set(x, land(x, z), z);
    car.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x) + (Math.cos(time * 0.05) > 0 ? 0 : Math.PI);
    drift(this.parts.clouds, time);
    flock(this.parts.birds, time);
  }
}
