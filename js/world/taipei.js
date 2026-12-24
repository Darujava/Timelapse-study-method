// 台北101：竹の節のように重なる超高層ビルと、信義の街、象山
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, roundOutline, smooth } from './nature.js';
import { box, scatter, sugarPalms, trees } from './monument-kit.js';
import { burst, drift, fireworks, mist, people, place, terrain, tiledRoof, unit, windowWall } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#647d3b', '#4c662f'];
const lit = { value: 0 }; // 夜の窓の明るさ
const neon = new THREE.MeshStandardMaterial({ color: '#c8452e', roughness: 0.7 }); // 提灯と屋台の明かり
const lamp = new THREE.MeshStandardMaterial({ color: '#e8e2d0', roughness: 0.6 }); // 街灯・尖塔
const T = [-0.55, -0.75]; // 台北101 の位置
const HILL = [2.9, -3.7];

const land = (x, z) => {
  const [dx, dz] = [(x - HILL[0]) * 0.72 + (z - HILL[1]) * 0.25, z - HILL[1]];
  const d = Math.hypot(dx, dz);
  const hill = 2.15 * Math.max(0, 1 - d / 2.35) ** 1.1;
  return 0.1 + Math.max(0, hill + fbm3(x * 1.1, 4, z * 1.1, 4) * 0.6 * smooth(0, 0.8, hill)) * smooth(6, 5.3, Math.hypot(x, z));
};
function ground() {
  const [a, b, rock] = [...SOIL, '#8d8475'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z, ny) => {
    const n = fbm3(x * 1.2, y, z * 1.2, 4);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, n) * 0.9).lerp(rock, smooth(0.62, 0.45, ny + n * 0.3));
  }, { seed: 49, base: SOIL });
}

// ---- 街区 ----
const ROADS = { x: [-2.35, 1.25], z: [1.15, -2.75] }; // 南北の道と、東西の道
const WIDE = 0.56;
const onRoad = (x, z, gap = 0) => ROADS.x.some((r) => Math.abs(x - r) < WIDE / 2 + gap) || ROADS.z.some((r) => Math.abs(z - r) < WIDE / 2 + gap);
const reach = (v) => Math.sqrt(5.62 ** 2 - v * v);
function streets() {
  const g = group();
  const asphalt = mat('#4b4d50', { surface: 'sand' });
  const walk = mat('#a8a49b', { surface: 'stone' });
  const marks = [];
  const line = (len, at, along) => {
    const [w, d] = along ? [WIDE, len] : [len, WIDE];
    const [x, z] = along ? [at, 0] : [0, at];
    g.add(box(w + (along ? 0.24 : 0), 0.05, d + (along ? 0 : 0.24), walk, x, 0.075, z), box(w, 0.03, d, asphalt, x, along ? 0.102 : 0.1, z));
    for (let k = -len / 2 + 0.15; k < len / 2; k += 0.26) {
      const other = along ? ROADS.z : ROADS.x;
      if (other.some((o) => Math.abs(o - k) < WIDE / 2 + 0.16)) continue;
      marks.push({ position: along ? [at, 0.134, k] : [k, 0.132, at], scale: along ? [0.014, 0.003, 0.13] : [0.13, 0.003, 0.014] });
    }
  };
  for (const x of ROADS.x) line(reach(Math.abs(x) + 0.4) * 2, x, true);
  // 山にかかる北の道は、西側だけ
  line(reach(ROADS.z[0] + 0.4) * 2, ROADS.z[0], false);
  g.add(box(4.9, 0.05, WIDE + 0.24, walk, -1.6, 0.075, ROADS.z[1]), box(4.9, 0.03, WIDE, asphalt, -1.6, 0.1, ROADS.z[1]));
  // 横断歩道
  for (const x of ROADS.x) for (const z of ROADS.z) for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) {
    marks.push({ position: [x + i * 0.072, 0.135, z + s * (WIDE / 2 + 0.08)], scale: [0.034, 0.003, 0.11] });
    marks.push({ position: [x + s * (WIDE / 2 + 0.08), 0.135, z + i * 0.072], scale: [0.11, 0.003, 0.034] });
  }
  g.add(instanced(unit, mat('#e8e6df'), marks));
  return g;
}
// 101 の足もとの広場
function plaza() {
  const g = group();
  const r = rng(4);
  const slabs = [];
  for (let i = 0; i < 14; i++) for (let k = 0; k < 14; k++) slabs.push({ position: [-0.55 + (i - 6.5) * 0.21, 0.13, -0.8 + (k - 6.5) * 0.225], scale: [0.204, 0.02, 0.219], color: ['#ffffff', '#ece8df', '#dfd9ce'][Math.floor(r() * 3)] });
  g.add(box(2.95, 0.06, 3.2, mat('#8f8a80', { surface: 'stone' }), -0.55, 0.07, -0.8), instanced(unit, mat('#bcb5a8', { surface: 'stone' }), slabs));
  return g;
}

// 角が段になった四角の輪郭で、下から上へ幅の変わる柱
const PLAN = [[1, 0.62], [0.86, 0.62], [0.86, 0.86], [0.62, 0.86], [0.62, 1]];
const RIM = [0, 1, 2, 3].flatMap((q) => {
  const [c, s] = [Math.cos((q * Math.PI) / 2), Math.sin((q * Math.PI) / 2)];
  return PLAN.map(([x, y]) => [x * c - y * s, x * s + y * c]);
});
function frustum(w0, w1, h, material, y = 0) {
  const pos = [];
  const n = RIM.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [RIM[i], RIM[(i + 1) % n]];
    const p = (v, w, up) => [(v[0] * w) / 2, up, (v[1] * w) / 2];
    pos.push(...p(a, w0, 0), ...p(b, w1, h), ...p(b, w0, 0), ...p(a, w0, 0), ...p(a, w1, h), ...p(b, w1, h));
    pos.push(0, h, 0, ...p(b, w1, h), ...p(a, w1, h), 0, 0, 0, ...p(a, w0, 0), ...p(b, w0, 0));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals();
  return mesh(geo, material, 0, y, 0);
}

const glass = () => windowWall('#7fa79c', { glass: '#3f716c', bay: 0.07, floor: 0.058, frame: 0.1, lit });
const rib = () => mat('#a9c4b8', { roughness: 0.45 });
const steel = () => mat('#c9cfcc', { metalness: 0.6, roughness: 0.35 });
const BASE = 0.14;
const FOOT = 1.35; // 足もとの角すい台の高さ
const NODE = 0.415; // 1つの節の高さ

// 足もと：すぼまる角すい台と、円い古銭の飾り
function foot() {
  const g = group(T[0], BASE, T[1]);
  g.add(frustum(1.22, 0.9, FOOT, glass()), frustum(1.26, 1.22, 0.14, rib()), frustum(0.95, 0.99, 0.06, rib(), FOOT - 0.03));
  for (let q = 0; q < 4; q++) {
    const face = group();
    face.rotation.y = (q * Math.PI) / 2;
    const coin = group(0, FOOT - 0.16, 0.475, mesh(new THREE.TorusGeometry(0.115, 0.02, 8, 30), steel()), mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 24).rotateX(Math.PI / 2), rib()), box(0.06, 0.06, 0.03, mat('#5b6d68'), 0, -0.03, 0));
    face.add(coin);
    for (const x of [-0.34, 0.34]) {
      const fin = box(0.03, FOOT, 0.03, rib(), x, 0, 0.53);
      fin.rotation.x = -0.118;
      face.add(fin);
    }
    face.add(box(0.44, 0.16, 0.14, mat('#8fa39c'), 0, 0, 0.63), box(0.38, 0.1, 0.012, mat('#3a5552', { roughness: 0.25 }), 0, 0.02, 0.705));
    g.add(face);
  }
  return g;
}
// 節：上へ開く8階ぶんのかたまり。from〜to 番目
function nodes(from, to) {
  const g = group(T[0], BASE + FOOT, T[1]);
  for (let i = from; i < to; i++) {
    const y = i * NODE;
    g.add(frustum(0.79, 0.95, NODE - 0.045, glass(), y), frustum(1.0, 1.0, 0.03, rib(), y + NODE - 0.055), frustum(0.82, 0.82, 0.05, rib(), y - 0.025));
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2;
      const face = group(0, y, 0);
      face.rotation.y = a;
      // 如意の飾り
      face.add(mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 18, Math.PI * 1.3).rotateZ(-0.47), steel(), 0, NODE - 0.09, 0.485), box(0.05, 0.05, 0.02, steel(), 0, NODE - 0.07, 0.48));
      for (const x of [-0.25, -0.125, 0.125, 0.25]) {
        const fin = box(0.013, NODE - 0.05, 0.014, rib(), x, 0, 0.4);
        fin.rotation.x = 0.2;
        face.add(fin);
      }
      g.add(face);
    }
  }
  return g;
}
const CROWN = BASE + FOOT + NODE * 8;
function crown() {
  const g = group(T[0], CROWN, T[1]);
  g.add(frustum(0.7, 0.64, 0.12, rib()), frustum(0.55, 0.5, 0.24, glass(), 0.12), frustum(0.56, 0.56, 0.03, rib(), 0.36), frustum(0.38, 0.32, 0.2, glass(), 0.39), frustum(0.37, 0.37, 0.025, rib(), 0.59), frustum(0.22, 0.16, 0.18, rib(), 0.61));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.3, 14), lamp, 0, 0.94, 0), mesh(new THREE.CylinderGeometry(0.026, 0.045, 0.34, 12), steel(), 0, 1.25, 0), mesh(new THREE.CylinderGeometry(0.006, 0.02, 0.3, 8), steel(), 0, 1.56, 0));
  for (const y of [1.08, 1.24, 1.4]) g.add(mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.015, 14), steel(), 0, y, 0));
  return g;
}
// となりのショッピングモール
function mall() {
  const g = group(0.42, BASE, -0.9);
  g.add(box(0.72, 0.62, 2.2, windowWall('#b9b2a4', { glass: '#5d7f80', bay: 0.16, floor: 0.2, frame: 0.18, lit })), box(0.78, 0.05, 2.26, mat('#d8d2c5'), 0, 0.62, 0), box(0.3, 0.14, 1.7, mat('#7fa79c', { roughness: 0.25 }), 0, 0.66, 0));
  for (let i = 0; i < 9; i++) g.add(box(0.32, 0.15, 0.02, mat('#d8d2c5'), 0, 0.665, -0.8 + i * 0.2));
  g.add(box(0.02, 0.28, 0.7, neon, 0.365, 0.2, 0.55), box(0.015, 0.2, 0.5, mat('#2f6f9a'), 0.37, 0.24, -0.5));
  return g;
}

// 街のビル。[x, z, 幅, 奥行き, 高さ, 種類]
const WEST = [[-3.2, -1.85, 0.85, 0.75, 1.5, 0], [-3.25, -0.75, 0.8, 0.85, 2.1, 1], [-3.2, 0.35, 0.85, 0.7, 1.15, 2], [-4.2, -0.35, 0.62, 0.9, 0.95, 3], [-4.2, -1.55, 0.66, 0.9, 1.25, 2], [-3.35, 2.05, 0.8, 0.8, 1.35, 1], [-4.35, 1.95, 0.6, 0.75, 0.8, 3]];
const SOUTH = [[-1.55, 2.0, 0.62, 0.7, 0.85, 3], [-0.55, 1.95, 0.75, 0.62, 1.45, 0], [2.1, -0.65, 0.75, 0.9, 1.75, 0], [2.05, 0.4, 0.72, 0.6, 1.05, 2], [3.15, 0.25, 0.75, 0.75, 1.4, 1], [2.05, 2.05, 0.8, 0.72, 1.3, 2], [3.3, 1.95, 0.72, 0.7, 0.85, 3], [4.25, 0.25, 0.68, 0.7, 0.95, 2], [3.15, -0.85, 0.7, 0.75, 1.05, 3], [4.25, -0.8, 0.66, 0.66, 0.7, 3], [-1.6, -3.65, 0.75, 0.7, 1.2, 1], [-3.0, -3.65, 0.7, 0.6, 0.9, 3], [0.15, -3.6, 0.7, 0.65, 0.9, 2]];
const LOOKS = [['#aeb8b8', '#56737c', 0.09, 0.1, 0.1], ['#c9bfae', '#4f646c', 0.13, 0.12, 0.22], ['#b98f78', '#56646a', 0.14, 0.13, 0.25], ['#bdb8a8', '#5d6a6a', 0.15, 0.15, 0.26]];
function buildings(list) {
  const g = group();
  const r = rng(list.length * 5);
  for (const [x, z, w, d, h, k] of list) {
    const [wall, pane, bay, floor, frame] = LOOKS[k];
    const b = group(x, land(x, z) - 0.02, z);
    b.add(box(w + 0.18, 0.05, d + 0.18, mat('#a8a49b', { surface: 'stone' })), box(w, h, d, windowWall(wall, { glass: pane, bay, floor, frame, lit }), 0, 0.04, 0), box(w + 0.03, 0.05, d + 0.03, mat('#a39d90'), 0, h + 0.03, 0));
    if (k === 0) b.add(box(w * 0.7, 0.28, d * 0.7, windowWall(wall, { glass: pane, bay, floor, frame, lit }), 0, h + 0.07, 0), box(w * 0.74, 0.03, d * 0.74, mat('#a39d90'), 0, h + 0.35, 0));
    else {
      // 屋上の水タンクと、トタンの小屋
      const tank = mat('#c3cbcc', { metalness: 0.7, roughness: 0.3 });
      for (let i = 0; i < 2 + (k === 3 ? 1 : 0); i++) b.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 12), tank, -w * 0.3 + i * 0.15, h + 0.16, -d * 0.25), mesh(new THREE.SphereGeometry(0.055, 12, 6), tank, -w * 0.3 + i * 0.15, h + 0.22, -d * 0.25));
      b.add(box(w * 0.36, 0.14, d * 0.36, mat(['#7a9a86', '#a5583c', '#6f8794'][Math.floor(r() * 3)]), w * 0.2, h + 0.07, d * 0.15));
    }
    if (k > 1) {
      // 1階の店と、色とりどりの縦の看板
      for (let i = 0; i < 4; i++) b.add(box(0.03, 0.26 + r() * 0.2, 0.09, mat(['#c8452e', '#e0b04a', '#2f7f6a', '#3f6f9a', '#e8e2d2'][Math.floor(r() * 5)]), (i < 2 ? -1 : 1) * (w / 2 + 0.02), 0.32 + r() * 0.25, (i % 2 ? -1 : 1) * d * 0.28));
      b.add(box(w + 0.1, 0.02, d + 0.1, mat('#8f6a4c'), 0, 0.22, 0));
      for (let f = 1; f < h / 0.3; f++) for (const s of [-1, 1]) b.add(box(w * 0.24, 0.05, 0.05, mat('#d4cdbd'), s * w * 0.22, f * 0.3 + 0.05, d / 2 + 0.02));
    }
    g.add(b);
  }
  return g;
}

// 街路樹と公園
const PARK = [0.35, 3.45];
function park() {
  const spots = [];
  for (const x of ROADS.x) for (const s of [-1, 1]) for (let z = -2.2; z < 4.6; z += 0.52) if (Math.abs(z - ROADS.z[0]) > 0.52 && Math.hypot(x, z) < 5.2) spots.push([x + s * 0.4, 0.1, z, 0.17]);
  spots.push(...scatter(22, { seed: 81, radius: 1.5, size: [0.2, 0.32], y: () => 0.1, ok: (x, z) => Math.hypot(x, z) > 0.75 }).map(([x, y, z, s]) => [x * 1.2 + PARK[0], y, z * 0.75 + PARK[1], s]).filter(([x, , z]) => Math.hypot(x, z) < 5.4 && !onRoad(x, z, 0.12)));
  // 街はずれの木立
  spots.push(...scatter(46, { seed: 85, radius: 5.6, size: [0.16, 0.3], y: () => 0.1, ok: (x, z) => land(x, z) < 0.2 && Math.hypot(x, z) > 4.2 && !onRoad(x, z, 0.2) && !(x > 1.9 && x < 4.8 && Math.abs(z - 3.05) < 0.65) && ![...WEST, ...SOUTH].some(([bx, bz, w]) => Math.hypot(bx - x, bz - z) < w * 0.75) }));
  const g = group(0, 0, 0, trees(spots.filter(([x, , z]) => Math.abs(x - SHRINE[0]) > 0.85 || Math.abs(z - SHRINE[1]) > 0.8), { seed: 82, colors: ['#54783a', '#46682f', '#66883f'] }));
  // 噴水のある池
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.07, 36), mat('#a8a49b', { surface: 'stone' }), PARK[0], 0.13, PARK[1]), mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.02, 36), mat('#4b7f86', { roughness: 0.08, metalness: 0.25 }), PARK[0], 0.165, PARK[1]));
  g.add(instanced(new THREE.ConeGeometry(1, 1, 6), mat('#e8f4f6', { roughness: 0.2, transparent: true, opacity: 0.7 }), Array.from({ length: 9 }, (_, i) => ({ position: [PARK[0] + Math.cos(i * 0.785) * (i ? 0.26 : 0), 0.26 + (i ? 0 : 0.08), PARK[1] + Math.sin(i * 0.785) * (i ? 0.26 : 0)], scale: [0.02, i ? 0.18 : 0.36, 0.02] }))));
  return g;
}

// 廟：反った朱色の屋根と、竜の飾り
const SHRINE = [-1.15, 3.25];
function shrine() {
  const g = place(group(), SHRINE[0], 0.1, SHRINE[1], 0);
  const stone = mat('#b5ab98', { surface: 'stone' });
  const red = mat('#a8372a');
  const orange = mat('#c96a34', { surface: 'stone' });
  const trim = mat('#3f8a78');
  g.add(box(1.25, 0.08, 1.05, stone));
  const hall = (z, w, d, h, roof) => {
    g.add(box(w - 0.12, h, d - 0.16, mat('#c9a07a'), 0, 0.08, z - 0.03), box(0.17, h * 0.72, 0.02, mat('#5a2a20'), 0, 0.08, z + d / 2 - 0.1));
    for (const x of [-0.5, -0.2, 0.2, 0.5]) g.add(mesh(new THREE.CylinderGeometry(0.024, 0.026, h, 10), red, x * w, 0.08 + h / 2, z + d / 2 - 0.02));
    g.add(place(tiledRoof(w + 0.24, d + 0.26, roof, orange, { ridge: 0.78, lift: 0.17, trim }), 0, 0.07 + h, z));
    // 棟の上の竜
    for (const s of [-1, 1]) {
      const dragon = new THREE.CatmullRomCurve3([[0.12, 0, 0], [0.22, 0.07, 0], [0.32, 0.02, 0], [0.42, 0.11, 0], [0.4, 0.17, 0]].map(([x, y, q]) => new THREE.Vector3(x * s, y, q)));
      g.add(mesh(new THREE.TubeGeometry(dragon, 18, 0.018, 6), mat('#3f9a6a'), 0, 0.1 + h + roof, z));
    }
    g.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), mat('#e2b03c'), 0, 0.13 + h + roof, z));
  };
  hall(-0.22, 1.05, 0.48, 0.38, 0.26);
  hall(0.3, 0.95, 0.32, 0.28, 0.2);
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.09, 12), mat('#8f6a2f', { metalness: 0.5, roughness: 0.4 }), 0, 0.13, 0.52));
  for (const x of [-0.36, -0.18, 0.18, 0.36]) g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), neon, x, 0.32, 0.5));
  return g;
}

// 夜市：しま模様の屋根の屋台
function market() {
  const g = group();
  const colors = ['#c8452e', '#e0b04a', '#2f7f6a', '#3f6f9a'];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const [x, z] = [2.35 + i * 0.4, 3.05 + s * 0.24];
    if (Math.hypot(x, z) > 5.3) continue;
    const stall = place(group(), x, 0.1, z, s > 0 ? Math.PI : 0);
    stall.add(box(0.3, 0.13, 0.14, mat('#8a6a4a', { surface: 'wood' })), box(0.26, 0.035, 0.1, mat(colors[(i + 1) % 4]), 0, 0.13, 0), box(0.28, 0.015, 0.02, neon, 0, 0.265, 0.09));
    for (const a of [-0.14, 0.14]) stall.add(box(0.01, 0.3, 0.01, mat('#d8d2c5'), a, 0, -0.07), box(0.01, 0.28, 0.01, mat('#d8d2c5'), a, 0, 0.08));
    for (let k = 0; k < 6; k++) {
      const strip = box(0.054, 0.012, 0.26, mat(k % 2 ? '#f0ebdd' : colors[i % 4]), -0.135 + k * 0.054, 0.295, 0.02);
      strip.rotation.x = 0.14;
      stall.add(strip);
    }
    g.add(stall);
  }
  const r = rng(9);
  g.add(people(Array.from({ length: 13 }, (_, i) => [2.3 + r() * 1.9, 0.1, 3.05 + (r() - 0.5) * 0.18, ['#3f6f9a', '#c8452e', '#e8e2d2', '#5a5f66', '#e0b04a'][i % 5]])));
  return g;
}

// 象山の登山道と、六巨石の展望台
function trail() {
  const path = new THREE.CatmullRomCurve3([[1.75, 0, -1.75], [2.35, 0, -2.0], [2.2, 0, -2.6], [2.85, 0, -2.75], [2.75, 0, -3.35], [3.0, 0, -3.6]].map((p) => new THREE.Vector3(...p)));
  const steps = [];
  for (let i = 0; i <= 80; i++) {
    const p = path.getPointAt(i / 80);
    const q = path.getPointAt(Math.min(1, i / 80 + 0.012));
    steps.push({ position: [p.x, land(p.x, p.z) + 0.015, p.z], rotation: [0, -Math.atan2(q.z - p.z, q.x - p.x), 0], scale: [0.055, 0.05, 0.17] });
  }
  const top = land(2.95, -3.55);
  const deck = group(2.95, top - 0.02, -3.5, box(0.7, 0.05, 0.5, mat('#9a7a54', { surface: 'wood' })));
  for (let i = 0; i <= 6; i++) deck.add(box(0.015, 0.14, 0.015, mat('#7a5c3c'), -0.34 + i * 0.113, 0.05, 0.24));
  deck.add(box(0.7, 0.015, 0.02, mat('#7a5c3c'), 0, 0.18, 0.24), people([[-0.15, 0.05, 0.12, '#c8452e'], [0.02, 0.05, 0.1, '#3f6f9a'], [0.2, 0.05, 0.14, '#e0b04a']]));
  return group(0, 0, 0, instanced(unit, mat('#b0a898', { surface: 'stone' }), steps), deck);
}

// 車とスクーター。道にそって走る
const LANES = [
  { along: 'z', at: ROADS.x[0], from: -4.6, to: 4.6 },
  { along: 'x', at: ROADS.z[0], from: -4.9, to: 4.9 },
  { along: 'z', at: ROADS.x[1], from: -1.4, to: 4.9 },
];
function traffic() {
  const g = group();
  const colors = ['#e2b03c', '#e2b03c', '#d8d6d0', '#a8372a', '#3a4a5a'];
  for (let i = 0; i < 13; i++) {
    const car = group();
    if (i % 4 === 3) {
      // 青と白の路線バス
      car.add(box(0.42, 0.13, 0.13, mat('#e8e6df'), 0, 0.025, 0), box(0.424, 0.05, 0.134, mat('#2f6f9a'), 0, 0.03, 0), box(0.4, 0.04, 0.137, mat('#2f3d46', { roughness: 0.25 }), 0, 0.095, 0));
    } else {
      const paint = mat(colors[i % 5], { roughness: 0.35 });
      car.add(box(0.21, 0.045, 0.095, paint, 0, 0.022, 0), box(0.115, 0.04, 0.085, mat('#2f3d46', { roughness: 0.25 }), -0.01, 0.065, 0), box(0.09, 0.006, 0.08, paint, -0.01, 0.104, 0));
    }
    for (const x of [-0.065, 0.065]) car.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10).rotateX(Math.PI / 2), mat('#26282a'), x, 0.02, 0));
    car.add(box(0.004, 0.014, 0.07, lamp, i % 4 === 3 ? 0.213 : 0.107, 0.04, 0));
    car.userData = { lane: LANES[i % 3], side: i % 2 ? 1 : -1, offset: (i * 0.381) % 1 };
    mergeStatic(car);
    g.add(car);
  }
  return g;
}

export default class Taipei extends StagedWorld {
  static staticParts = ['island', 'streets', 'plaza', 'foot', 'west', 'mall', 'south', 'shrine', 'market', 'crown', 'trail', 'lowerNodes', 'middleNodes', 'upperNodes'];
  constructor(scene) {
    const city = (x, z) => (x > -4.8 && x < 3.8 && z > -4.1 && z < 2.55 || x > 3.6 && x < 4.75 && z > -1.3 && z < 0.75) && land(x, z) < 0.3;
    const green = (x, z) => !city(x, z) && !onRoad(x, z, 0.14) && Math.hypot((x - PARK[0]) / 1.3, z - PARK[1]) > 0.55 && Math.hypot(x - SHRINE[0], z - SHRINE[1]) > 0.8 && !(x > 2 && x < 4.6 && Math.abs(z - 3.05) < 0.55);
    super(scene, getWorld('taipei').stages, {
      island: islandBase({ seed: 49, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#87807a' }),
      hill: ground(),
      grass: grass(roundOutline(49), { seed: 49, count: 2300, height: 0.1, heightAt: land, avoid: (x, z) => !green(x, z) }),
      forest: trees(scatter(82, { seed: 83, radius: 5.65, size: [0.16, 0.33], y: (x, z) => land(x, z) - 0.05, ok: (x, z) => land(x, z) > 0.35 && Math.hypot(x - 2.95, z + 3.35) > 0.5 && !(x < 2.6 && z > -2.2 && x > 1.4) }), { colors: ['#4a7034', '#3c602c', '#5a8040', '#698a45'], seed: 84 }),
      streets: streets(),
      plaza: plaza(),
      west: buildings(WEST),
      foot: foot(),
      park: park(),
      lowerNodes: nodes(0, 3),
      shrine: shrine(),
      south: buildings(SOUTH),
      middleNodes: nodes(3, 6),
      mall: mall(),
      market: market(),
      upperNodes: nodes(6, 8),
      traffic: traffic(),
      crown: crown(),
      trail: trail(),
      complete: group(0, 0, 0, fireworks([[T[0] - 1.5, 5.0, T[1] + 0.3, '#ffcf6a'], [T[0] + 1.5, 4.3, T[1] + 0.2, '#ff7a6a'], [T[0], 6.1, T[1], '#9fe0ff'], [T[0] - 1.2, 3.3, T[1] + 0.9, '#b8ffb0'], [T[0] + 1.3, 5.8, T[1] - 0.4, '#f0a8ff']]), mist([[-0.9, 4.0, -0.9, 0.95], [3.0, 2.1, -3.6, 0.8]], { opacity: 0.06 }), sugarPalms([[-1.95, 0.1, -0.1, 0.34], [-1.95, 0.1, -1.4, 0.34]])),
    });
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    neon.emissive.set(night ? '#ff5a2a' : '#000000');
    lamp.emissive.set(night ? '#ffe2a8' : '#000000');
    for (const car of this.parts.traffic.children) {
      const { lane, side, offset } = car.userData;
      const t = (time * 0.035 + offset) % 1;
      const k = lane.from + (lane.to - lane.from) * (side > 0 ? t : 1 - t);
      if (lane.along === 'z') car.position.set(lane.at - side * 0.13, 0.133, k);
      else car.position.set(k, 0.133, lane.at + side * 0.13);
      car.rotation.y = lane.along === 'z' ? -side * (Math.PI / 2) : side > 0 ? 0 : Math.PI;
      car.scale.setScalar(smooth(0, 0.03, t) * smooth(1, 0.97, t) || 0.001);
    }
    const [show, clouds] = this.parts.complete.children;
    burst(show, time, night);
    drift(clouds, time);
  }
}
