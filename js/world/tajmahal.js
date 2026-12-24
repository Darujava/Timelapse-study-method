// タージ・マハル：四分庭園と、白い大理石の廟
import { THREE, StagedWorld, group, instanced, islandBase, mat, mesh, ambience } from './kit.js';
import { clumpGeometry, grass, leafMat, roundOutline } from './nature.js';
import { archWall, box, cypresses, lathe, merlons, onionDome, ring, trees, v2, water } from './monument-kit.js';
import { getWorld } from './worlds.js';

const marble = () => mat('#efe9dd', { roughness: 0.5 });
const cream = () => mat('#dfd5c3', { roughness: 0.6 });
const red = () => mat('#a4553d', { surface: 'stone' });
const gold = () => mat('#c79a3f', { metalness: 0.7, roughness: 0.35 });
const shade = () => mat('#8f8676');
const niche = new THREE.MeshStandardMaterial({ color: '#8f8676', roughness: 0.9 }); // アーチの奥
const PLINTH = { z: -2.35, half: 2.05, h: 0.42 };
const TOP = 0.32 + PLINTH.h;

const at = (part, x, y, z, turn = 0) => {
  part.position.set(x, y, z);
  part.rotation.y = turn;
  return part;
};

// 角を落とした四角（八角形）の柱
function octagon(half, cut, h, material) {
  const p = [[half, half - cut], [half - cut, half], [-half + cut, half], [-half, half - cut], [-half, -half + cut], [-half + cut, -half], [half - cut, -half], [half, -half + cut]];
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, y]) => v2(x, y))), { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return mesh(geo, material);
}

// 小さな東屋（チャトリ）
function chhatri(r, h, material = marble()) {
  const g = group();
  g.add(mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.2, h * 0.08, 8), material, 0, h * 0.04, 0));
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    g.add(mesh(new THREE.CylinderGeometry(r * 0.09, r * 0.1, h * 0.42, 6), material, Math.cos(a) * r * 0.9, h * 0.29, Math.sin(a) * r * 0.9));
  }
  g.add(mesh(new THREE.CylinderGeometry(r * 1.3, r * 1.08, h * 0.07, 16), material, 0, h * 0.53, 0));
  g.add(at(onionDome(r * 0.92, h * 0.5, marble(), gold()), 0, h * 0.56, 0));
  return g;
}

function gardenPaths() {
  const g = group();
  const path = mat('#b98a6a', { surface: 'stone' });
  const edge = mat('#d9ccb8');
  for (const x of [-0.72, 0.72]) g.add(box(0.34, 0.05, 5.9, path, x, 0.07, 2.35));
  for (const z of [1.05, 1.95]) g.add(box(9.6, 0.05, 0.3, path, 0, 0.068, z));
  for (const x of [-3.4, 3.4]) g.add(box(0.26, 0.05, 4.4, path, x, 0.066, 1.9));
  for (const x of [-0.52, 0.52, -0.92, 0.92]) g.add(box(0.035, 0.07, 5.9, edge, x, 0.07, 2.35));
  return g;
}

function pool() {
  const g = group();
  const rim = marble();
  g.add(box(0.72, 0.05, 5.5, water('#4f8790'), 0, 0.07, 2.45));
  for (const x of [-0.4, 0.4]) g.add(box(0.09, 0.12, 5.6, rim, x, 0.06, 2.45));
  for (const z of [-0.32, 5.22]) g.add(box(0.89, 0.12, 0.09, rim, 0, 0.06, z));
  // まんなかの高い池
  g.add(box(1.5, 0.2, 1.5, rim, 0, 0.06, 1.5), box(1.24, 0.03, 1.24, water('#4f8790'), 0, 0.245, 1.5));
  const spray = [];
  for (let i = 0; i < 9; i++) if (Math.abs(i * 0.56 + 0.1 - 1.5) > 0.8) spray.push({ position: [0, 0.2, 0.1 + i * 0.56], scale: [0.02, 0.16, 0.02] });
  g.add(instanced(new THREE.ConeGeometry(1, 1, 6), mat('#e8f4f6', { roughness: 0.2, transparent: true, opacity: 0.7 }), spray));
  return g;
}

function hedges() {
  const rows = [];
  for (let i = 0; i < 12; i++) {
    const z = -0.05 + i * 0.44;
    if (Math.abs(z - 1.5) < 0.62) continue;
    for (const x of [-1.12, 1.12]) if (Math.hypot(x, z) < 5.5) rows.push([x, 0.08, z, 0.46]);
  }
  const g = group(0, 0, 0, cypresses(rows));
  const bed = [];
  for (const sx of [-1, 1]) for (const [x, z] of [[2.15, 0.35], [2.15, 2.85], [2.15, 3.9]]) for (let i = 0; i < 28; i++) bed.push({ position: [sx * x + ((i % 7) - 3) * 0.19, 0.12, z + (Math.floor(i / 7) - 1.5) * 0.17], scale: 0.075, rotation: [i, i * 2, 0], color: ['#d8587a', '#f0c84e', '#f4efe6', '#c23b45'][(i * 7 + Math.round(z * 3)) % 4] });
  g.add(instanced(clumpGeometry('blossom', 30), leafMat('blossom'), bed));
  return g;
}

function terrace() {
  const g = group();
  g.add(box(10, 0.26, 4.5, red(), 0, 0.06, PLINTH.z));
  g.add(box(10.1, 0.05, 4.6, mat('#c98b70', { surface: 'stone' }), 0, 0.3, PLINTH.z));
  for (let i = 0; i < 4; i++) g.add(box(1.4, 0.075, 0.1, red(), 0, 0.06 + i * 0.07, 0.24 - i * 0.09));
  // 敷石の目地
  const lines = [];
  for (let i = -16; i <= 16; i++) lines.push({ position: [i * 0.3, 0.352, PLINTH.z], scale: [0.012, 0.004, 4.5] });
  for (let i = -7; i <= 7; i++) lines.push({ position: [0, 0.352, PLINTH.z + i * 0.3], scale: [10, 0.004, 0.012] });
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), mat('#e4cdb9'), lines));
  return g;
}

function plinth() {
  const g = group(0, 0.32, PLINTH.z);
  const { half, h } = PLINTH;
  g.add(box(half * 2, h, half * 2, marble()), box(half * 2 + 0.08, 0.05, half * 2 + 0.08, cream(), 0, h - 0.062, 0), box(half * 2 + 0.08, 0.05, half * 2 + 0.08, cream()));
  // 壁に並ぶ浅いアーチ
  const panels = [];
  for (let i = -9; i <= 9; i++) for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const [x, z] = [i * 0.205, half + 0.004];
    panels.push({ position: [x * Math.cos(a) + z * Math.sin(a), h * 0.46, -x * Math.sin(a) + z * Math.cos(a)], rotation: [0, a, 0], scale: [0.13, h * 0.58, 0.01] });
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), shade(), panels));
  g.add(merlons([ring(half * 2, half * 2, h)], { w: 0.05, h: 0.05, d: 0.03, step: 0.085, material: marble() }));
  return g;
}

const HALF = 1.12;
const WALL = 1.18;
function mausoleum() {
  const g = group(0, TOP, PLINTH.z);
  g.add(octagon(HALF, 0.36, WALL, marble()), at(octagon(HALF + 0.03, 0.36, 0.05, cream()), 0, WALL - 0.03, 0), octagon(HALF + 0.03, 0.36, 0.07, cream()));
  for (let s = 0; s < 4; s++) {
    const side = group();
    side.rotation.y = (s * Math.PI) / 2;
    // 正面の大きなアーチと、両わきの2段のアーチ
    const front = archWall({ w: 0.86, h: 1.42, d: 0.16, archW: 0.56, archH: 1.08, sill: 0.03, material: marble(), inner: niche });
    front.position.z = HALF + 0.17;
    side.add(front);
    side.add(at(archWall({ w: 0.36, h: 0.6, d: 0.02, archW: 0.2, archH: 0.46, material: cream(), inner: mat('#4a443c') }), 0, 0.05, HALF + 0.055));
    // 額ぶちの文字の帯
    for (const x of [-0.355, 0.355]) side.add(box(0.045, 1.22, 0.012, shade(), x, 0.06, HALF + 0.172));
    side.add(box(0.75, 0.045, 0.012, shade(), 0, 1.24, HALF + 0.172), box(0.92, 0.05, 0.32, cream(), 0, 1.4, HALF));
    for (const x of [-0.46, 0.46]) side.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.62, 8), marble(), x, 0.81, HALF + 0.16), at(onionDome(0.035, 0.12, marble(), gold()), x, 1.62, HALF + 0.16));
    for (const x of [-0.61, 0.61]) for (const y of [0.09, 0.62]) side.add(at(archWall({ w: 0.27, h: 0.48, d: 0.05, archW: 0.18, archH: 0.38, sill: 0.02, material: marble(), inner: niche }), x, y, HALF + 0.05));
    // 角の面のアーチ
    const corner = group();
    corner.rotation.y = Math.PI / 4;
    const far = (HALF * 2 - 0.36) / Math.SQRT2;
    for (const y of [0.09, 0.62]) corner.add(at(archWall({ w: 0.42, h: 0.48, d: 0.06, archW: 0.26, archH: 0.4, sill: 0.02, material: marble(), inner: niche }), 0, y, far + 0.055));
    side.add(corner);
    g.add(side);
  }
  g.add(merlons([ring(HALF * 2 - 0.1, HALF * 2 - 0.1, WALL + 0.02)], { w: 0.05, h: 0.06, d: 0.03, step: 0.09, material: marble() }));
  return g;
}

function dome() {
  const g = group(0, TOP + WALL, PLINTH.z);
  g.add(lathe([[0.66, 0], [0.66, 0.08], [0.62, 0.1], [0.62, 0.42], [0.67, 0.45], [0.67, 0.5], [0.6, 0.52]], marble(), 40));
  g.add(lathe([[0.632, 0.32], [0.632, 0.38]], shade(), 40));
  g.add(at(onionDome(0.61, 1.3, marble(), gold()), 0, 0.5, 0));
  return g;
}

function chhatris() {
  const g = group(0, TOP + WALL, PLINTH.z);
  for (const x of [-0.74, 0.74]) for (const z of [-0.74, 0.74]) g.add(at(chhatri(0.24, 0.92), x, 0, z));
  return g;
}

function minaret(x, z) {
  const g = group(x, TOP, PLINTH.z + z);
  const band = [[0.17, 0], [0.17, 0.12], [0.145, 0.14]];
  g.add(lathe([...band, [0.13, 0.86], [0.18, 0.89], [0.18, 0.93], [0.128, 0.94], [0.116, 1.62], [0.165, 1.65], [0.165, 1.69], [0.112, 1.7], [0.102, 2.32], [0.155, 2.35], [0.155, 2.4], [0, 2.4]], marble(), 20));
  for (const y of [0.5, 1.28, 2.0]) g.add(mesh(new THREE.CylinderGeometry(0.128 - y * 0.008, 0.13 - y * 0.008, 0.02, 20), shade(), 0, y, 0));
  g.add(at(chhatri(0.11, 0.42), 0, 2.4, 0));
  return g;
}
const minarets = (pairs) => group(0, 0, 0, ...pairs.map(([x, z]) => minaret(x * 1.82, z * 1.82)));

// 赤い砂岩のモスクと、向かい合う集会所
function sideHall(side) {
  const g = group(side * 3.98, 0.35, PLINTH.z);
  g.rotation.y = (-side * Math.PI) / 2;
  g.add(box(2.5, 0.78, 1.0, red()), box(2.56, 0.05, 1.06, marble(), 0, 0.78, 0));
  const inner = mat('#5b3126');
  g.add(at(archWall({ w: 0.74, h: 1.02, d: 0.16, archW: 0.46, archH: 0.76, sill: 0.02, material: red(), inner }), 0, 0, 0.6), box(0.78, 0.04, 0.2, marble(), 0, 1.02, 0.52));
  for (const x of [-0.78, 0.78]) {
    g.add(at(archWall({ w: 0.62, h: 0.7, d: 0.06, archW: 0.36, archH: 0.54, sill: 0.02, material: red(), inner }), x, 0, 0.55));
    g.add(at(onionDome(0.24, 0.5, marble(), gold()), x, 0.86, 0));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 24), marble(), 0, 0.88, 0), at(onionDome(0.32, 0.66, marble(), gold()), 0, 0.93, 0));
  for (const x of [-1.25, 1.25]) for (const z of [-0.5, 0.5]) g.add(mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.95, 8), red(), x, 0.47, z), at(chhatri(0.09, 0.32, red()), x, 0.95, z));
  return g;
}

function park() {
  const spots = [];
  for (const s of [-1, 1]) for (const [x, z, k] of [[4.1, 0.75, 0.42], [4.55, 1.5, 0.36], [4.1, 2.6, 0.44], [2.9, 4.5, 0.4], [3.9, 3.4, 0.38], [1.75, 5.15, 0.36], [5.1, 0.6, 0.34], [4.9, 2.4, 0.34]]) spots.push([s * x, 0.08, z, k]);
  return trees(spots, { seed: 12 });
}

// 白い鳥の群れと、夜の明かり
function birds() {
  const g = group();
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.05, 0.17, 0.03, 0, 0, 0, 0.05]), 3));
  wing.computeVertexNormals();
  const white = mat('#f7f5f0', { side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const bird = group();
    const wings = [1, -1].map((s) => {
      const w = new THREE.Mesh(wing, white);
      w.scale.x = s;
      bird.add(w);
      return w;
    });
    bird.userData = { wings, radius: 1.9 + (i % 4) * 0.35, phase: i * 0.34, high: 3.6 + (i % 3) * 0.3 };
    g.add(bird);
  }
  return g;
}

export default class TajMahal extends StagedWorld {
  static staticParts = ['island', 'paths', 'terrace', 'pool', 'plinth', 'mausoleum', 'dome', 'chhatris', 'minarets', 'minaretsBack', 'mosque', 'jawab', 'garden', 'park'];
  constructor(scene) {
    const lawn = grass(roundOutline(6), { seed: 6, height: 0.1, avoid: (x, z) => z < 0.3 || Math.abs(x) < 1 || Math.abs(z - 1.05) < 0.2 || Math.abs(z - 1.95) < 0.2 });
    super(scene, getWorld('tajmahal').stages, {
      island: islandBase({ seed: 6, top: '#6f8040', top2: '#5a6c34' }),
      lawn: group(0, 0, 0, lawn),
      paths: gardenPaths(),
      terrace: terrace(),
      plinth: plinth(),
      pool: pool(),
      mausoleum: mausoleum(),
      garden: hedges(),
      minarets: minarets([[-1, 1], [1, 1]]),
      dome: dome(),
      minaretsBack: minarets([[-1, -1], [1, -1]]),
      chhatris: chhatris(),
      mosque: sideHall(-1),
      jawab: sideHall(1),
      park: park(),
      complete: birds(),
    });
  }

  tick(minutes, time) {
    // 完成すると、夜はアーチの奥に明かりがともる
    niche.emissive.set(minutes >= 600 && ambience.night ? '#e8a550' : '#000000');
    for (const bird of this.parts.complete.children) {
      const { wings, radius, phase, high } = bird.userData;
      const a = time * 0.32 + phase;
      bird.position.set(Math.cos(a) * radius, high + Math.sin(a * 2) * 0.12, PLINTH.z + Math.sin(a) * radius);
      bird.rotation.y = -a;
      const flap = Math.sin(time * 7 + phase * 5) * 0.5 + 0.15;
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    }
  }
}
