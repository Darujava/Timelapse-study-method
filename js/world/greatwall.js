// 万里の長城：山の尾根をうねる城壁と、のろし台
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mesh } from './kit.js';
import { fbm3, grass, groundMat, lattice, paint, roundOutline, smooth } from './nature.js';
import { archPoints, box, merlons, ring, scatter, trees, v2 } from './monument-kit.js';
import { getWorld } from './worlds.js';

const brick = () => mat('#a39580', { surface: 'stone' });
const pale = () => mat('#b9ab93', { surface: 'stone' });
const base = () => mat('#857a69', { surface: 'stone' });
const lamp = new THREE.MeshStandardMaterial({ color: '#2c2722', roughness: 1 }); // 窓の奥
const RIM = 5.75;

// 尾根の道すじ：島を横切って、大きくうねる
const curve = new THREE.CatmullRomCurve3([[-5.35, 0, 1.9], [-4.1, 0, 2.55], [-2.7, 0, 1.5], [-1.9, 0, -0.35], [-0.5, 0, -1.15], [0.85, 0, -0.2], [1.75, 0, 1.0], [3.05, 0, 0.85], [3.75, 0, -0.6], [3.35, 0, -2.2], [4.35, 0, -3.35]].map((p) => new THREE.Vector3(...p)));
const N = 260;
// 尾根の高さ（道すじの割合ごと）
const RIDGE = [[0, 0.45], [0.12, 1.15], [0.24, 1.6], [0.4, 2.8], [0.5, 3.1], [0.62, 1.95], [0.7, 1.55], [0.8, 2.2], [0.9, 3.3], [1, 1.6]];
const ridgeAt = (t) => {
  const i = Math.max(1, RIDGE.findIndex(([k]) => k >= t));
  const [a, ha] = RIDGE[i - 1];
  const [b, hb] = RIDGE[i];
  return ha + (hb - ha) * smooth(a, b, t);
};
const WAY = Array.from({ length: N + 1 }, (_, i) => {
  const p = curve.getPointAt(i / N);
  return { x: p.x, z: p.z, y: ridgeAt(i / N) };
});

// 山の高さ：尾根に近いほど高い
function land(x, z) {
  let best = 99;
  let top = 0;
  let sum = 0;
  let weight = 0;
  for (let i = 0; i <= N; i += 4) {
    const w = WAY[i];
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < best) best = d;
    const k = 1 / (d * d + 0.05) ** 2;
    sum += w.y * k;
    weight += k;
  }
  top = sum / weight;
  const spur = fbm3(x * 0.75 + 3, 4, z * 0.75, 4);
  const fall = Math.exp(-(((Math.max(0, best - 0.32)) / (1.0 + spur * 1.0)) ** 1.35));
  const rough = fbm3(x * 1.5, 7, z * 1.5, 4) * 0.55 * smooth(0.35, 1.2, best);
  const edge = smooth(RIM + 0.1, RIM - 1.5, Math.hypot(x, z));
  return 0.1 + Math.max(0, top * fall + rough * (0.4 + fall) + 0.12 * smooth(0.4, 1.5, best)) * (0.12 + edge * 0.88) * smooth(RIM + 0.15, RIM - 0.35, Math.hypot(x, z));
}

function mountains() {
  const SEG = 150;
  const rows = [];
  for (let j = 1; j <= 64; j++) {
    const d = (j / 64) * (RIM + 0.15);
    rows.push(Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      return [x, land(x, z) - (j === 64 ? 0.12 : 0), z];
    }));
  }
  rows.unshift(rows[0].map(() => [0, land(0, 0), 0]));
  const geo = lattice(rows, null);
  const [green, deep, rock, dry] = ['#667a3b', '#46602f', '#8b7f6d', '#93884f'].map((c) => new THREE.Color(c));
  paint(geo, (c, x, y, z, ny) => {
    const n = fbm3(x * 1.1, y, z * 1.1, 4);
    c.copy(green).lerp(deep, smooth(-0.2, 0.25, n)).lerp(dry, smooth(0.1, 0.4, fbm3(x * 0.5, 2, z * 0.5, 3)) * 0.7);
    c.lerp(rock, smooth(0.74, 0.5, ny + n * 0.3));
  });
  const m = new THREE.Mesh(geo, groundMat('soil'));
  m.castShadow = m.receiveShadow = true;
  m.userData.noMerge = true;
  return m;
}

const WIDE = 0.27; // 城壁の幅の半分（上）
const HIGH = 0.5;
const sideOf = (i) => {
  const a = WAY[Math.max(0, i - 2)];
  const b = WAY[Math.min(N, i + 2)];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return [-(b.z - a.z) / len, (b.x - a.x) / len];
};
const deck = (i) => WAY[i].y + HIGH;

// 道すじの from〜to に、断面を押し出した城壁を作る
function strip(from, to, section, material) {
  const pos = [];
  const uv = [];
  const quad = (a, b, c, d) => {
    for (const p of [a, b, c, a, c, d]) {
      pos.push(...p);
      uv.push(0, 0);
    }
  };
  const at = (i, [out, up]) => {
    const [nx, nz] = sideOf(i);
    return [WAY[i].x + nx * out, deck(i) + up, WAY[i].z + nz * out];
  };
  for (let i = from; i < to; i++) for (let k = 0; k < section.length - 1; k++) quad(at(i, section[k]), at(i + 1, section[k]), at(i + 1, section[k + 1]), at(i, section[k + 1]));
  // 切り口
  for (const [i, flip] of [[from, false], [to, true]]) {
    const s = section.map((p) => at(i, p));
    for (let k = 1; k < s.length - 1; k++) for (const p of flip ? [s[0], s[k + 1], s[k]] : [s[0], s[k], s[k + 1]]) {
      pos.push(...p);
      uv.push(0, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.computeVertexNormals();
  return mesh(geo, material);
}

const unit = new THREE.BoxGeometry(1, 1, 1);
// 城壁の1区間：石の土台、煉瓦の壁、石段の通路、目地
function wall(from, to) {
  const g = group();
  const foot = WIDE + 0.09;
  g.add(strip(from, to, [[foot + 0.02, -HIGH - 0.75], [foot, -HIGH + 0.12], [-foot, -HIGH + 0.12], [-foot - 0.02, -HIGH - 0.75]], base()));
  g.add(strip(from, to, [[foot - 0.02, -HIGH + 0.1], [WIDE, 0], [-WIDE, 0], [-foot + 0.02, -HIGH + 0.1]], brick()));
  const lines = [];
  const steps = [];
  for (let i = from; i < to; i++) {
    const [nx, nz] = sideOf(i);
    const a = WAY[i];
    const b = WAY[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const turn = -Math.atan2(b.z - a.z, b.x - a.x);
    const tilt = Math.atan2(b.y - a.y, len);
    // 壁の目地（横の筋）
    for (const [up, out] of [[-0.09, 0.012], [-0.18, 0.024], [-0.27, 0.037], [-0.355, 0.05]]) for (const s of [-1, 1]) lines.push({ position: [(a.x + b.x) / 2 + nx * s * (WIDE + out), (deck(i) + deck(i + 1)) / 2 + up, (a.z + b.z) / 2 + nz * s * (WIDE + out)], rotation: [0, turn, tilt], scale: [len * 1.06, 0.012, 0.012] });
    // 急な所は石段
    steps.push({ position: [(a.x + b.x) / 2, Math.max(deck(i), deck(i + 1)) - 0.035, (a.z + b.z) / 2], rotation: [0, turn, 0], scale: [len * 1.05, 0.08, WIDE * 2 - 0.05], color: i % 2 ? '#ffffff' : '#e3dccf' });
  }
  g.add(instanced(unit, mat('#74695a'), lines), instanced(unit, pale(), steps));
  return g;
}

// 通路の両わきの胸壁
function battlements() {
  const g = group();
  const side = (s) => WAY.map((w, i) => {
    const [nx, nz] = sideOf(i);
    return [w.x + nx * s * (WIDE - 0.02), deck(i) + 0.1, w.z + nz * s * (WIDE - 0.02)];
  });
  for (const s of [-1, 1]) {
    const o = s * (WIDE - 0.02);
    g.add(strip(0, N, [[o + 0.028, -0.02], [o + 0.028, 0.115], [o - 0.028, 0.115], [o - 0.028, -0.02]], brick()));
  }
  g.add(merlons([side(1), side(-1)], { w: 0.085, h: 0.12, d: 0.056, step: 0.145, material: brick() }));
  return g;
}

// 敵楼：アーチの窓が並ぶ見張りの塔
function tower(t, { size = 0.86, h = 0.86, hut = true } = {}) {
  const i = Math.round(t * N);
  const [nx, nz] = sideOf(i);
  const y = WAY[i].y;
  const g = group(WAY[i].x, y, WAY[i].z);
  g.rotation.y = -Math.atan2(nz, nx) + Math.PI / 2;
  g.add(box(size + 0.1, 1.15, size + 0.1, base(), 0, -0.8, 0));
  const top = 0.35 + h;
  g.add(box(size, h, size, brick(), 0, 0.35, 0), box(size + 0.07, 0.045, size + 0.07, pale(), 0, 0.42, 0), box(size + 0.09, 0.05, size + 0.09, pale(), 0, top - 0.02, 0));
  // 窓と入口
  const hole = (w, tall) => new THREE.ExtrudeGeometry(new THREE.Shape(archPoints(w, tall, true).map((p) => v2(p.x, p.y))), { depth: 0.012, bevelEnabled: false });
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const face = group();
    face.rotation.y = a;
    for (const x of [-0.27, 0, 0.27]) {
      const door = s % 2 === 1 && x === 0;
      face.add(mesh(hole(door ? 0.21 : 0.16, door ? 0.34 : 0.25), pale(), x * size * 1.12, door ? 0.48 : 0.72, size / 2), mesh(hole(door ? 0.15 : 0.11, door ? 0.3 : 0.21), lamp, x * size * 1.12, door ? 0.48 : 0.735, size / 2 + 0.006));
    }
    g.add(face);
  }
  const lines = [];
  for (let k = 1; k < h / 0.09; k++) lines.push({ position: [0, 0.42 + k * 0.09, 0], scale: [size + 0.008, 0.01, size + 0.008] });
  g.add(instanced(unit, mat('#8a7d6a'), lines));
  const edge = size + 0.02;
  g.add(merlons([ring(edge, edge, top + 0.1)], { w: 0.1, h: 0.13, d: 0.06, step: 0.165, material: brick() }));
  for (const [w, d, x, z] of [[edge, 0.06, 0, edge / 2], [edge, 0.06, 0, -edge / 2], [0.06, edge, edge / 2, 0], [0.06, edge, -edge / 2, 0]]) g.add(box(w, 0.1, d, brick(), x, top, z));
  if (hut) {
    // 屋上の見張り小屋：灰色の瓦屋根
    g.add(box(0.42, 0.26, 0.34, mat('#a4553d'), 0, top, 0));
    const tile = mat('#565a5c', { surface: 'stone' });
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.27, 0], [-0.13, 0.07], [0, 0.2], [0.13, 0.07], [0.27, 0]].map(([p, q]) => v2(p, q))), { depth: 0.56, bevelEnabled: false });
    roof.translate(0, 0, -0.28);
    roof.rotateY(Math.PI / 2);
    g.add(mesh(roof, tile, 0, top + 0.25, 0), box(0.58, 0.035, 0.04, tile, 0, top + 0.44, 0));
    for (const x of [-0.12, 0.12]) g.add(box(0.08, 0.13, 0.35, lamp, x, top + 0.06, 0));
  }
  return g;
}

const away = (x, z) => WAY.reduce((d, w) => Math.min(d, Math.hypot(w.x - x, w.z - z)), 99);
const autumn = ['#a8693a', '#b58f45', '#8f4a35', '#7c8240', '#5d7236', '#b07a3e'];

// 麓の窯：城壁の煉瓦を焼く
function kiln() {
  const [x, z] = [0.75, 3.55];
  const g = group(x, land(x, z) - 0.02, z);
  g.rotation.y = 0.35;
  const clay = mat('#9a6a48', { surface: 'soil' });
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.42, 16), clay, 0, 0.2, 0), mesh(new THREE.CylinderGeometry(0.1, 0.28, 0.18, 14), clay, 0, 0.5, 0), mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 10), base(), 0, 0.65, 0));
  g.add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape(archPoints(0.2, 0.24, true)), { depth: 0.05, bevelEnabled: false }), lamp, 0, 0.02, 0.37));
  const bricks = [];
  for (const [px, pz, n] of [[0.75, 0.15, 5], [0.72, -0.35, 4], [-0.7, 0.3, 3]]) for (let j = 0; j < n; j++) for (let i = 0; i < 12; i++) bricks.push({ position: [px + ((i % 4) - 1.5) * 0.085, 0.03 + j * 0.045, pz + (Math.floor(i / 4) - 1) * 0.055], scale: [0.078, 0.04, 0.048], color: ['#ffffff', '#ddd2c2', '#efe6d8'][(i + j) % 3] });
  g.add(instanced(unit, brick(), bricks));
  return g;
}

// 山を登る小道
function trail() {
  const path = new THREE.CatmullRomCurve3([[1.5, 0, 5.2], [1.75, 0, 4.2], [0.4, 0, 2.9], [-0.35, 0, 2.0], [0.35, 0, 1.2], [-0.1, 0, 0.3], [0.35, 0, -0.35]].map((p) => new THREE.Vector3(...p)));
  const stones = [];
  for (let i = 0; i <= 90; i++) {
    const p = path.getPointAt(i / 90);
    const q = path.getPointAt(Math.min(1, i / 90 + 0.01));
    stones.push({ position: [p.x, land(p.x, p.z) + 0.02, p.z], rotation: [0, -Math.atan2(q.z - p.z, q.x - p.x), 0], scale: [0.075, 0.05, 0.24 + (i % 3) * 0.03], color: ['#ffffff', '#d8d0c2', '#ece5d9'][i % 3] });
  }
  return instanced(unit, pale(), stones);
}

const TOWERS = [0.1, 0.27, 0.47, 0.68, 0.89];
const deckOf = (t) => {
  const i = Math.round(t * N);
  return [WAY[i].x, WAY[i].y, WAY[i].z];
};

// のろし：塔の屋上のかまどから、煙が上がる
function beacons() {
  const g = group();
  const smoke = [];
  for (const t of [TOWERS[0], TOWERS[4]]) {
    const [x, y, z] = deckOf(t);
    const top = y + 0.35 + 0.86;
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 12), base(), x, top + 0.13, z), mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12), mat('#ff9a3d', { emissive: '#e8631a', emissiveIntensity: 1.4 }), x, top + 0.26, z));
    for (let i = 0; i < 14; i++) {
      const puff = mesh(new THREE.SphereGeometry(1, 10, 8), mat('#e9e6e0', { transparent: true, opacity: 0.17, depthWrite: false }), x, top, z);
      puff.castShadow = false;
      puff.userData = { x, z, y: top + 0.25, phase: i / 14 };
      smoke.push(puff);
      g.add(puff);
    }
  }
  g.userData = { smoke };
  return g;
}

// 胸壁に並ぶ旗
function flags() {
  const g = group();
  const poles = [];
  const cloths = [];
  const cloth = new THREE.PlaneGeometry(0.26, 0.17, 6, 1);
  cloth.translate(0.13, 0, 0);
  for (let i = 8; i < N; i += 13) {
    if (TOWERS.some((t) => Math.abs(t * N - i) < 9)) continue;
    const [nx, nz] = sideOf(i);
    const [x, z] = [WAY[i].x + nx * (WIDE - 0.02), WAY[i].z + nz * (WIDE - 0.02)];
    poles.push({ position: [x, deck(i) + 0.38, z], scale: [0.012, 0.6, 0.012] });
    const c = mesh(cloth, mat(cloths.length % 2 ? '#d9a63a' : '#b5312a', { side: THREE.DoubleSide }), x, deck(i) + 0.58, z);
    c.userData.phase = i * 0.4;
    cloths.push(c);
    g.add(c);
  }
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 6), mat('#5d4330'), poles));
  g.userData = { cloths };
  return g;
}

// 谷をただよう朝霧
function mist() {
  const g = group();
  const m = mat('#f4f3ee', { transparent: true, opacity: 0.075, depthWrite: false });
  [[-3.6, 1.0, -1.9, 1.35], [-0.6, 0.85, 1.7, 1.1], [2.0, 0.9, -2.3, 1.2], [3.9, 0.8, 2.6, 0.95], [-3.2, 0.7, -3.6, 1.0]].forEach(([x, y, z, s], i) => {
    const cloud = group(x, y, z);
    for (let k = 0; k < 10; k++) {
      const puff = mesh(new THREE.SphereGeometry(1, 12, 8), m, (k - 4.5) * s * 0.22, Math.sin(k * 2.1 + i) * 0.07, Math.cos(k * 1.7 + i) * s * 0.22);
      puff.scale.set(s * 0.5, s * 0.13, s * 0.4);
      puff.castShadow = puff.receiveShadow = false;
      cloud.add(puff);
    }
    cloud.userData = { x, phase: i * 1.3 };
    g.add(cloud);
  });
  return g;
}

export default class GreatWall extends StagedWorld {
  static staticParts = ['island', 'kiln', 'wallWest', 'towerWest', 'wallMiddle', 'towerMiddle', 'wallEast', 'towerEast', 'battlements'];
  constructor(scene) {
    const outline = roundOutline(11);
    const cut = [Math.round(N * 0.27), Math.round(N * 0.68)];
    super(scene, getWorld('greatwall').stages, {
      island: islandBase({ seed: 11, top: '#667a3b', top2: '#46602f', surface: 'soil', rock: '#8a7d6b' }),
      mountains: mountains(),
      grass: grass(outline, { seed: 11, count: 3400, height: 0.11, heightAt: land, avoid: (x, z) => Math.hypot(x, z) > RIM || away(x, z) < 0.42 }),
      pines: trees(scatter(46, { seed: 41, radius: 5.4, size: [0.2, 0.36], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => away(x, z) > 0.62 && Math.hypot(x - 0.75, z - 3.55) > 1.1 }), { seed: 42 }),
      trail: trail(),
      kiln: kiln(),
      wallMiddle: wall(cut[0], cut[1]),
      towerMiddle: tower(TOWERS[2], { size: 0.96, h: 0.94 }),
      wallWest: wall(0, cut[0]),
      towerWest: group(0, 0, 0, tower(TOWERS[0], { hut: false }), tower(TOWERS[1])),
      wallEast: wall(cut[1], N),
      towerEast: group(0, 0, 0, tower(TOWERS[3]), tower(TOWERS[4], { hut: false })),
      battlements: battlements(),
      autumn: trees(scatter(64, { seed: 45, radius: 5.45, size: [0.18, 0.34], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => away(x, z) > 0.58 && Math.hypot(x - 0.75, z - 3.55) > 1.05 }), { colors: autumn, seed: 46 }),
      flags: flags(),
      beacon: beacons(),
      complete: mist(),
    });
  }

  tick(minutes, time) {
    lamp.emissive.set(minutes >= 600 && ambience.night ? '#e8953a' : '#000000');
    for (const cloth of this.parts.flags.userData.cloths) cloth.rotation.y = -0.5 + Math.sin(time * 2.4 + cloth.userData.phase) * 0.28;
    for (const puff of this.parts.beacon.userData.smoke) {
      const { x, y, z, phase } = puff.userData;
      const t = (time * 0.09 + phase) % 1;
      puff.position.set(x + t * t * 0.7 + Math.sin(t * 9 + phase * 6) * 0.05, y + t * 1.9, z - t * t * 0.3);
      puff.scale.setScalar(0.08 + t * 0.26);
    }
    for (const cloud of this.parts.complete.children) cloud.position.x = cloud.userData.x + Math.sin(time * 0.12 + cloud.userData.phase) * 0.35;
  }
}
