// シドニー：貝がらを重ねたようなオペラハウスと、港にかかるハーバーブリッジ
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, paint, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, trees, v2 } from './monument-kit.js';
import { birds, burst, fireworks, flock, hull, lake, painted, people, place, terrain, unit, windowWall } from './scenery-kit.js';
import { surfaceMaterial } from './surface.js';
import { getWorld } from './worlds.js';

const SOIL = ['#5f7d3a', '#48672f'];
const SEA = 0.13;
const lit = { value: 0 }; // 夜の窓の明るさ
const lamp = new THREE.MeshStandardMaterial({ color: '#ddd8c8', roughness: 0.6 }); // 街灯と橋の明かり
const glass = new THREE.MeshStandardMaterial({ color: '#4a3b30', roughness: 0.18, metalness: 0.35 }); // 貝がらの口のガラス
const tile = surfaceMaterial('plain', { color: '#ffffff', vertexColors: true, roughness: 0.32 });
const granite = () => mat('#b08f7c', { surface: 'stone' });
const graniteDark = () => mat('#95776a', { surface: 'stone' });
const steel = () => mat('#6d7780', { roughness: 0.6 });

// ---- 港と岬 ----
const POINT = { x: 0.75, z: 1.25 }; // オペラハウスのまんなか（舞台の先は +x）
const capsule = (x, z, ax, az, bx, bz, r) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return r - Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
};
// 岸までの距離（正：陸、負：海）
const shore = (x, z) => {
  const rim = Math.hypot(x, z) - 5.15 + fbm3(x * 0.6, 4, z * 0.6, 3) * 0.7;
  return Math.max(rim, capsule(x, z, -4.6, 2.9, -1.4, 1.35, 1.25), capsule(x, z, -1.2, POINT.z, 2.15, POINT.z, 1.58), capsule(x, z, -5.2, -0.2, -4.4, 1.6, 0.85), capsule(x, z, 0.2, -5.4, 1.4, -5.0, 0.8));
};
const land = (x, z) => 0.24 - smooth(0.1, -0.12, shore(x, z)) * 0.6 + Math.max(0, fbm3(x * 0.7, 5, z * 0.7, 3)) * 0.4 * smooth(0.25, 0.9, shore(x, z)) * smooth(-1.6, -2.6, x) * smooth(5.8, 5.0, Math.hypot(x, z));
function ground() {
  const [a, b, bed, rock] = [...SOIL, '#4f7f80', '#a08a6c'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z) => {
    const s = shore(x, z);
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8).lerp(rock, smooth(0.2, 0.05, s)).lerp(bed, smooth(-0.05, -0.2, s));
  }, { seed: 81, base: SOIL });
}
// 岸をかこむ石積み
function seawall() {
  const stones = [];
  const r = rng(6);
  for (let i = 0; i < 9000 && stones.length < 420; i++) {
    const [x, z] = [(r() - 0.5) * 11, (r() - 0.5) * 11];
    if (Math.abs(shore(x, z) - 0.02) > 0.05 || Math.hypot(x, z) > 5.6) continue;
    const s = 0.05 + r() * 0.07;
    stones.push({ position: [x, SEA + 0.02 + r() * 0.03, z], rotation: [r() * 0.6, r() * 3, r() * 0.6], scale: [s * 1.5, s, s * 1.2], color: ['#ffffff', '#e8dccb', '#cdbfae'][i % 3] });
  }
  return instanced(unit, mat('#a8957c', { surface: 'stone' }), stones);
}

// ---- 基壇 ----
const DECK = 0.52;
const footprint = (out) => {
  const [l, w] = [2.35 + out, 1.32 + out];
  return [[-l, -w], [l * 0.62, -w], [l * 0.93, -w * 0.62], [l, 0], [l * 0.93, w * 0.62], [l * 0.62, w], [-l, w]].map(([x, y]) => v2(x, y));
};
const deckSlab = (out, h, material, y) => {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(footprint(out)), { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return mesh(geo, material, POINT.x, y, POINT.z);
};
function podium() {
  const g = group(0, 0, 0, deckSlab(0.2, 0.42, graniteDark(), -0.15), deckSlab(0, DECK - 0.1, granite(), 0.1), deckSlab(0.02, 0.035, mat('#c4a896', { surface: 'stone' }), DECK - 0.047));
  // 海側の壁に並ぶ細い窓
  const slots = [];
  for (let i = 0; i < 26; i++) for (const s of [-1, 1]) slots.push({ position: [POINT.x - 1.35 + i * 0.105, 0.39, POINT.z + s * 1.323], scale: [0.045, 0.09, 0.012] });
  g.add(instanced(unit, glass, slots));
  return g;
}
// 正面の大階段（陸側）
function stairs() {
  const steps = [];
  const N = 16;
  for (let i = 0; i < N; i++) steps.push({ position: [POINT.x - 3.2 + (i + 0.5) * (0.86 / N), 0.14 + ((i + 1) / N) * (DECK - 0.17) * 0.5, POINT.z], scale: [0.86 / N + 0.003, ((i + 1) / N) * (DECK - 0.17), 2.2], color: i % 2 ? '#ffffff' : '#ece2da' });
  const g = group(0, 0, 0, instanced(unit, granite(), steps));
  for (const s of [-1, 1]) g.add(box(0.9, 0.2, 0.06, graniteDark(), POINT.x - 2.78, 0.2, POINT.z + s * 1.14));
  return g;
}

// ---- 貝がらの屋根 ----
// すべての屋根は、同じ大きさの球から切り出した形。根もとの1点から肋骨が扇のように広がり、まんなかの棟で出会う
const R = 1.62;
const CENTER = [-0.985, 0.2];
const FOOT = 0.62;
const pole = [(FOOT - CENTER[0]) / R, -CENTER[1] / R];
const up = [-pole[1], pole[0]];
// 肋骨 phi（+：口のほうへ傾く）にそって、角度 th だけ進んだ点
const onSphere = (phi, th, r = R) => {
  const [c, s] = [Math.cos(th), Math.sin(th)];
  return [CENTER[0] + r * (c * pole[0] + s * Math.cos(phi) * up[0]), CENTER[1] + r * (c * pole[1] + s * Math.cos(phi) * up[1]), r * s * Math.sin(phi)];
};
// 肋骨が棟（x = 0）にとどく角度
function reach(phi) {
  let [a, b] = [0.02, 2.2];
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2;
    if (onSphere(phi, m)[0] > 0) a = m;
    else b = m;
  }
  return a;
}
// s：大きさ、front・back：口と背中の肋骨の傾き。口は +z を向く
function shell(s, { front = 0.32, back = -1.12, wide = 1 } = {}) {
  const g = group();
  const RIBS = 44;
  const STEPS = 30;
  const rim = '#cfc8bb';
  const pos = [];
  const col = [];
  const nor = [];
  const c = new THREE.Color();
  const put = (p, n, side) => {
    pos.push(p[0] * side * s * wide, p[1] * s, p[2] * s);
    nor.push(n[0] * side, n[1], n[2]);
    col.push(c.r, c.g, c.b);
  };
  const outward = (p) => [(p[0] - CENTER[0]) / R, (p[1] - CENTER[1]) / R, p[2] / R];
  const at = (i, j, r) => {
    const phi = back + ((front - back) * i) / RIBS;
    return onSphere(phi, 0.03 + (reach(phi) - 0.03) * (j / STEPS), r);
  };
  for (const side of [1, -1]) {
    for (let i = 0; i < RIBS; i++) for (let j = 0; j < STEPS; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      // 白とクリーム色のタイルが、矢羽根の模様に並ぶ
      const seam = i % 4 === 0;
      const shade = [[0, 0.45], [1, 0], [1, 0], [0, 0.45]];
      const order = side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const k of order) {
        c.set('#f6f2e8').lerp(new THREE.Color('#d9d0bd'), (seam ? shade[k][1] : 0) + (((j + (i % 4)) % 6) === 0 ? 0.28 : 0));
        put(q[k], outward(q[k]), side);
      }
      // 内側のコンクリート
      const u = [at(i, j, R - 0.045), at(i + 1, j, R - 0.045), at(i + 1, j + 1, R - 0.045), at(i, j + 1, R - 0.045)];
      for (const k of [...order].reverse()) {
        c.set(i % 4 < 2 ? '#b9ad9c' : '#a19584');
            put(u[k], outward(u[k]).map((v) => -v), side);
      }
    }
    // 口と背中のふち
    for (const [i, dir] of [[RIBS, 1], [0, -1]]) for (let j = 0; j < STEPS; j++) {
      const q = [at(i, j), at(i, j + 1), at(i, j + 1, R - 0.045), at(i, j, R - 0.045)];
      c.set(rim);
      for (const k of side * dir > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) put(q[k], [0, 0, dir], side);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  const skin = mesh(geo, tile);
  skin.userData.noMerge = true;
  g.add(skin);
  // 口をふさぐガラスの壁：上は屋根にそい、下は前へせり出す
  const wall = [];
  const M = 18;
  const phi = front - 0.16;
  const edge = (j) => onSphere(phi, 0.05 + (reach(phi) - 0.05) * (j / M), R - 0.06).map((v) => v * s);
  const bars = [];
  for (let j = 0; j < M; j++) {
    const [a, b] = [edge(j), edge(j + 1)];
    const lean = (y) => 0.3 * s * Math.max(0, 1 - y / (0.75 * s)) ** 1.4;
    const N = 8;
    for (let i = 0; i < N; i++) {
      const p = (e, u) => [e[0] * wide * u, e[1], e[2] + lean(e[1]) * (1 - u * u)];
      const [u0, u1] = [(i / N) * 2 - 1, ((i + 1) / N) * 2 - 1];
      const [A, B, C, D] = [p(a, u0), p(a, u1), p(b, u1), p(b, u0)];
      wall.push(...A, ...B, ...C, ...A, ...C, ...D);
      if (i && j < M - 1) bars.push([A, D]);
    }
  }
  const pane = new THREE.BufferGeometry();
  pane.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wall), 3));
  pane.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((wall.length / 3) * 2), 2));
  pane.computeVertexNormals();
  g.add(mesh(pane, glass));
  const bronze = mat('#8d6f52', { metalness: 0.4, roughness: 0.5 });
  for (const [A, D] of bars) g.add(beam([A[0], A[1], A[2] + 0.004], [D[0], D[1], D[2] + 0.004], 0.0055, bronze, 0.0055, 4));
  // 根もとの台
  for (const side of [-1, 1]) g.add(box(0.13 * s, 0.09 * s, 0.24 * s, mat('#c9bfae', { surface: 'stone' }), side * FOOT * s * wide, -0.02, 0.02 * s));
  return g;
}
// 屋根を舞台の向きに置く。x：前後の位置、turn：向き（1：港、-1：陸）
const sail = (x, s, turn = 1, options) => place(shell(s, options), x, 0, 0, turn > 0 ? Math.PI / 2 : -Math.PI / 2);
const HALLS = [{ z: 0.64, k: 1, turn: 0.06 }, { z: -0.66, k: 0.84, turn: -0.06 }]; // コンサートホールと、オペラ劇場
const hall = (n, ...sails) => place(group(0, 0, 0, ...sails), POINT.x, DECK, POINT.z + HALLS[n].z, HALLS[n].turn);
const mainShell = (n) => hall(n, sail(-0.42, 1.1 * HALLS[n].k, 1, { back: -1.02 }));
const northShells = (n) => hall(n, sail(0.55, 0.84 * HALLS[n].k), sail(1.32, 0.56 * HALLS[n].k, 1, { front: 0.42 }));
const southShell = (n) => hall(n, sail(-1.42, 0.72 * HALLS[n].k, -1, { front: 0.36 }));
const restaurant = () => place(group(0, 0, 0, sail(0.1, 0.27), sail(-0.14, 0.25, -1)), POINT.x - 2.02, DECK, POINT.z - 0.02, 0.1);

// ---- ハーバーブリッジ ----
const SPAN = [[-4.55, 0.35], [0.55, -4.75]];
const LONG = Math.hypot(SPAN[1][0] - SPAN[0][0], SPAN[1][1] - SPAN[0][1]);
const onBridge = (...children) => place(group(0, 0, 0, ...children), (SPAN[0][0] + SPAN[1][0]) / 2, 0, (SPAN[0][1] + SPAN[1][1]) / 2, Math.PI / 4);
const ROAD = 0.82;
function pylons() {
  const stone = mat('#b8a88f', { surface: 'stone' });
  const g = onBridge();
  for (const s of [-1, 1]) {
    g.add(box(0.5, 0.75, 0.86, mat('#a29379', { surface: 'stone' }), s * (LONG / 2 + 0.1), 0.05, 0));
    for (const z of [-0.33, 0.33]) {
      const p = group(s * (LONG / 2 + 0.05), 0.78, z);
      const shaft = mesh(new THREE.CylinderGeometry(0.135, 0.185, 0.95, 4).rotateY(Math.PI / 4), stone, 0, 0.475, 0);
      p.add(shaft, box(0.225, 0.05, 0.225, mat('#cdbea6', { surface: 'stone' }), 0, 0.93, 0), box(0.16, 0.08, 0.16, stone, 0, 0.98, 0));
      for (const a of [-1, 1]) p.add(box(0.05, 0.28, 0.02, mat('#6d6252'), 0, 0.35, a * 0.118));
      g.add(p);
    }
  }
  return g;
}
const N = 28;
const low = (t) => 0.42 + 1.62 * (1 - (2 * t - 1) ** 2);
const high = (t) => low(t) + 0.2 + 0.26 * (2 * t - 1) ** 2 * smooth(1.02, 0.8, Math.abs(2 * t - 1)) + 0.12 * Math.abs(2 * t - 1);
function arch() {
  const g = onBridge();
  const metal = steel();
  const p = (f, i, z) => [(i / N - 0.5) * LONG, f(i / N), z];
  const add = (a, b, r) => g.add(beam(a, b, r, metal, r, 4));
  for (const z of [-0.24, 0.24]) for (let i = 0; i < N; i++) {
    add(p(low, i, z), p(low, i + 1, z), 0.024);
    add(p(high, i, z), p(high, i + 1, z), 0.021);
    add(p(low, i, z), p(high, i, z), 0.012);
    add(i < N / 2 ? p(high, i, z) : p(low, i, z), i < N / 2 ? p(low, i + 1, z) : p(high, i + 1, z), 0.01);
  }
  for (let i = 0; i <= N; i += 1) {
    add(p(high, i, -0.24), p(high, i, 0.24), 0.01);
    if (i < N) add(p(high, i, i % 2 ? -0.24 : 0.24), p(high, i + 1, i % 2 ? 0.24 : -0.24), 0.008);
  }
  return g;
}
function roadway() {
  const g = onBridge();
  const metal = steel();
  g.add(box(LONG + 0.5, 0.045, 0.6, metal, 0, ROAD - 0.06, 0), box(LONG + 1.3, 0.02, 0.54, mat('#54575a'), 0, ROAD - 0.012, 0));
  const lines = [];
  for (let i = 0; i < 46; i++) for (const z of [-0.09, 0.09]) lines.push({ position: [(i / 45 - 0.5) * LONG, ROAD + 0.01, z], scale: [0.06, 0.004, 0.01] });
  g.add(instanced(unit, mat('#e6e3da'), lines));
  // つり材と、橋を縁どる明かり
  const hangers = [];
  const lights = [];
  for (let i = 0; i <= N; i++) for (const z of [-0.24, 0.24]) {
    const [x, y] = [(i / N - 0.5) * LONG, low(i / N)];
    if (y > ROAD + 0.05) hangers.push({ position: [x, (y + ROAD) / 2, z], scale: [0.012, y - ROAD, 0.012] });
    lights.push({ position: [x, high(i / N) + 0.03, z], scale: 0.022 });
  }
  for (const z of [-0.3, 0.3]) for (let i = 0; i <= 60; i++) hangers.push({ position: [(i / 60 - 0.5) * LONG, ROAD + 0.04, z], scale: [0.008, 0.07, 0.008] });
  g.add(instanced(unit, metal, hangers), instanced(new THREE.SphereGeometry(1, 6, 5), lamp, lights));
  return g;
}
function traffic() {
  const g = onBridge();
  for (let i = 0; i < 9; i++) {
    const car = group();
    const body = mat(['#c9463c', '#ece9e2', '#3f6a8a', '#2f3336', '#d9a441'][i % 5]);
    car.add(box(0.11, 0.03, 0.05, body, 0, 0.012, 0), box(0.06, 0.025, 0.044, mat('#2f3a42'), -0.005, 0.042, 0));
    g.add(car);
  }
  return g;
}

// ---- 街 ----
const TOWERS = [[-4.95, 1.35, 0.42, 1.75, '#8fa3ad'], [-4.45, 1.0, 0.36, 1.35, '#c9c2b4'], [-4.4, 1.75, 0.4, 2.15, '#6f8796'], [-4.95, 2.05, 0.38, 1.3, '#d4cec2'], [-3.85, 1.55, 0.3, 1.05, '#a9b3b5'], [-5.05, 0.75, 0.3, 0.95, '#b8a48e']];
function city() {
  const g = group();
  TOWERS.forEach(([x, z, w, h, color], i) => {
    const wall = windowWall(color, { glass: i % 2 ? '#4d6473' : '#3f5a6b', bay: 0.06, floor: 0.07, frame: i % 2 ? 0.18 : 0.1, lit });
    const t = place(group(), x, 0.2, z, 0.5 + i * 0.3);
    t.add(box(w, h, w * 0.85, wall), box(w * 0.7, 0.12, w * 0.6, wall, 0, h, 0), box(w * 1.02, 0.03, w * 0.87, mat('#8a8d8c'), 0, h - 0.012, 0), box(w * 0.3, 0.07, w * 0.25, mat('#7a7d7c'), 0, h + 0.12, 0));
    if (i === 2) t.add(mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.4, 5), mat('#8a8d8c'), 0, h + 0.38, 0));
    g.add(t);
  });
  // シドニー・タワー
  const gold = mat('#c79a3f', { metalness: 0.7, roughness: 0.35 });
  g.add(place(group(0, 0, 0, mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.95, 12), mat('#c9c2b4'), 0, 0.97, 0), lathe([[0.04, 1.9], [0.15, 2.02], [0.17, 2.12], [0.17, 2.2], [0.13, 2.25], [0.1, 2.33], [0.03, 2.36], [0.012, 2.62], [0, 2.62]], gold, 20), mesh(new THREE.CylinderGeometry(0.173, 0.173, 0.035, 20), glass, 0, 2.16, 0)), -4.0, 0.2, 2.2));
  return g;
}
// 岸の遊歩道と街灯、カフェの傘
function forecourt() {
  const g = group();
  const slabs = [];
  const r = rng(9);
  for (let x = -3.75; x < -2.4; x += 0.2) for (let z = 0.35; z < 2.3; z += 0.2) if (shore(x, z) > 0.12) slabs.push({ position: [x, 0.25, z], scale: [0.19, 0.05, 0.19], color: ['#ffffff', '#ece4dc', '#ddd2c8'][Math.floor(r() * 3)] });
  g.add(instanced(unit, mat('#c0a898', { surface: 'stone' }), slabs));
  const posts = [];
  const bulbs = [];
  const edge = footprint(0.13);
  for (let i = 0; i < edge.length; i++) {
    const [a, b] = [edge[i], edge[(i + 1) % edge.length]];
    if (i === edge.length - 1) continue;
    const n = Math.max(1, Math.round(a.distanceTo(b) / 0.4));
    for (let k = 0; k < n; k++) {
      const p = a.clone().lerp(b, (k + 0.5) / n);
      posts.push({ position: [POINT.x + p.x, 0.4, POINT.z - p.y], scale: [0.012, 0.28, 0.012] });
      bulbs.push({ position: [POINT.x + p.x, 0.555, POINT.z - p.y], scale: 0.024 });
    }
  }
  g.add(instanced(unit, mat('#5d6468'), posts), instanced(new THREE.SphereGeometry(1, 8, 6), lamp, bulbs));
  for (let i = 0; i < 6; i++) {
    const [x, z] = [-3.6 + (i % 3) * 0.3, 2.0 + Math.floor(i / 3) * 0.26];
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), mat('#5d6468'), x, 0.37, z), mesh(new THREE.ConeGeometry(0.12, 0.06, 8), mat('#f2eee4'), x, 0.48, z));
  }
  return g;
}

// ---- 船 ----
function ferry() {
  const g = group();
  const [green, cream] = [mat('#2f5f45'), mat('#ecdfae')];
  g.add(hull(0.95, 0.26, 0.12, green), box(0.7, 0.08, 0.2, cream, 0, 0.09, 0), box(0.72, 0.018, 0.23, green, 0, 0.17, 0), box(0.56, 0.07, 0.17, cream, 0, 0.188, 0), box(0.6, 0.015, 0.2, green, 0, 0.258, 0), box(0.1, 0.06, 0.12, cream, 0.2, 0.273, 0), box(0.1, 0.06, 0.12, cream, -0.2, 0.273, 0), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10), green, 0, 0.32, 0));
  const panes = [];
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) panes.push(box(0.035, 0.032, 0.006, glass, -0.3 + i * 0.055, 0.115, s * 0.101), ...(i > 0 && i < 11 ? [box(0.035, 0.03, 0.006, glass, -0.3 + i * 0.055, 0.208, s * 0.086)] : []));
  g.add(...panes);
  return g;
}
function yacht(s, color) {
  const g = group();
  g.add(hull(0.5 * s, 0.13 * s, 0.07 * s, mat('#f4f2ec')), mesh(new THREE.CylinderGeometry(0.006 * s, 0.008 * s, 0.85 * s, 6), mat('#a9adb0'), 0.04 * s, 0.47 * s, 0));
  const cloth = (points, bulge) => {
    const [a, b, c] = points;
    const pos = [];
    const K = 6;
    const at = (u, v) => {
      const w = 1 - u - v;
      return [(a[0] * w + b[0] * u + c[0] * v) * s, (a[1] * w + b[1] * u + c[1] * v) * s, bulge * s * Math.sin(Math.PI * Math.min(1, u + v)) * 4 * w * 0.8 * (1 - w)];
    };
    for (let i = 0; i < K; i++) for (let j = 0; j < K - i; j++) {
      pos.push(...at(i / K, j / K), ...at((i + 1) / K, j / K), ...at(i / K, (j + 1) / K));
      if (j < K - i - 1) pos.push(...at((i + 1) / K, j / K), ...at((i + 1) / K, (j + 1) / K), ...at(i / K, (j + 1) / K));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.computeVertexNormals();
    return geo;
  };
  g.add(mesh(cloth([[0.02, 0.12], [-0.22, 0.13], [0.03, 0.88]], 0.05), mat('#f7f5ef', { side: THREE.DoubleSide })), mesh(cloth([[0.23, 0.09], [0.06, 0.11], [0.05, 0.74]], 0.05), mat(color, { side: THREE.DoubleSide })));
  return g;
}
const COURSES = [ // [まんなか x, z, 半径 x, z, 速さ, 位相]
  [0.4, -1.75, 2.6, 0.55, 0.06, 0], [1.2, 3.75, 2.0, 0.42, 0.07, 2], [4.35, 0.2, 0.2, 2.0, 0.06, 1], [-0.2, -1.8, 2.0, 0.4, -0.05, 3.3], [1.0, 3.7, 1.5, 0.3, -0.06, 5], [4.4, 0.0, 0.18, 1.5, -0.05, 4],
];

export default class SydneyOpera extends StagedWorld {
  static staticParts = ['island', 'podium', 'stairs', 'concert', 'opera', 'northConcert', 'northOpera', 'southShells', 'restaurant', 'pylons', 'arch', 'road', 'city', 'forecourt'];
  constructor(scene) {
    const green = (x, z) => shore(x, z) > 0.28 && !(Math.abs(x - POINT.x) < 3.5 && Math.abs(z - POINT.z) < 1.6) && !(x < -2.2 && x > -3.95 && z > 0.2 && z < 2.45) && !TOWERS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.42) && Math.hypot(x + 4.0, z - 2.2) > 0.3 && Math.abs(x + z + 4.2) > 0.6;
    super(scene, getWorld('opera').stages, {
      island: islandBase({ seed: 81, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#8f8068' }),
      ground: ground(),
      water: lake(land, SEA, { radius: 5.45, deep: '#1d5f78', shallow: '#5aa0a0', depth: 0.42 }),
      seawall: seawall(),
      gardens: group(0, 0, 0, grass(roundOutline(81), { seed: 81, count: 1700, height: 0.09, heightAt: land, avoid: (x, z) => !green(x, z) }), trees(scatter(84, { seed: 82, radius: 5.65, size: [0.17, 0.32], y: (x, z) => land(x, z) - 0.02, ok: green }), { seed: 83, colors: ['#4f7a36', '#3f652d', '#61883f', '#587a3a'] })),
      podium: podium(),
      pylons: pylons(),
      stairs: stairs(),
      concert: mainShell(0),
      arch: arch(),
      northConcert: northShells(0),
      opera: mainShell(1),
      road: roadway(),
      northOpera: northShells(1),
      southShells: group(0, 0, 0, southShell(0), southShell(1)),
      city: city(),
      restaurant: restaurant(),
      forecourt: forecourt(),
      ferries: group(0, 0, 0, ferry(), ferry(), ferry()),
      yachts: group(0, 0, 0, yacht(1, '#d95f4a'), yacht(0.85, '#f7f5ef'), yacht(0.95, '#3f7fa8')),
      traffic: traffic(),
      visitors: group(0, 0, 0, people([[-3.3, 0.27, 0.8, '#c9584a'], [-3.05, 0.27, 1.1, '#3f6a8a'], [-2.8, 0.27, 1.6, '#d9a441'], [-3.4, 0.27, 1.7, '#ece4d3'], [-1.45, DECK, 1.1, '#4f7a5a'], [-1.3, DECK, 1.35, '#c9584a'], [3.0, DECK, 1.05, '#3f6a8a'], [2.95, DECK, 1.45, '#ece4d3'], [2.6, DECK, 0.4, '#d9a441']]), birds(8, [1.2, 3.0, 1.2])),
      complete: fireworks([[-3.0, 3.6, -1.2, '#ffcf6a'], [-1.9, 4.4, -2.2, '#ff7a6a'], [-0.7, 3.8, -3.2, '#9fe0ff'], [-2.6, 5.1, -2.9, '#f0a8ff']]),
    });
    for (const key of ['ferries', 'yachts', 'traffic']) for (const b of this.parts[key].children) mergeStatic(b);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    lamp.emissive.set(night ? '#ffe2a8' : '#000000');
    glass.emissive.set(night ? '#d98a3a' : '#000000');
    glass.emissiveIntensity = 0.75;
    [...this.parts.ferries.children, ...this.parts.yachts.children].forEach((b, i) => {
      const [x, z, rx, rz, speed, phase] = COURSES[i];
      const a = time * speed + phase;
      b.position.set(x + Math.cos(a) * rx, SEA - 0.03 + Math.sin(time * 1.1 + i) * 0.006, z + Math.sin(a) * rz);
      const [dx, dz] = [-Math.sin(a) * rx * Math.sign(speed), Math.cos(a) * rz * Math.sign(speed)];
      b.rotation.set(i > 2 ? 0.08 + Math.sin(time * 0.8 + i) * 0.03 : 0, Math.atan2(-dz, dx), 0);
    });
    this.parts.traffic.children.forEach((car, i) => {
      const dir = i % 2 ? 1 : -1;
      const t = (((time * 0.045 * dir + i * 0.37) % 1) + 1) % 1;
      car.position.set((t - 0.5) * (LONG + 0.3), ROAD, dir * -0.16);
      car.rotation.y = dir > 0 ? 0 : Math.PI;
    });
    flock(this.parts.visitors.children[1], time);
    burst(this.parts.complete, time, night);
  }
}
