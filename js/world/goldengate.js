// サンフランシスコ：霧の海峡にかかる、朱色のゴールデンゲートブリッジ
import { THREE, StagedWorld, ambience, beam, group, growth, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { fbm3, grass, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, scatter, trees } from './monument-kit.js';
import { birds, burst, drift, fireworks, flock, hull, mist, people, place, unit, windowWall } from './scenery-kit.js';
import { glow, lampposts, lattice3, light, openWater, pack, prism, ribbon, sailboat, slab, wallRow, windows } from './europe-kit.js';
import { follow, relief } from './america-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#8a8a4a', '#6d7540'];
const SEA = 0.13;
const SEED = 141;
const lit = { value: 0 };
const lamp = glow('#e8dcc0');
const pane = glow('#3f4a52', 0.3);
const orange = new THREE.MeshStandardMaterial({ color: '#c4472f', roughness: 0.55, metalness: 0.15 }); // インターナショナル・オレンジ
const orangeDark = new THREE.MeshStandardMaterial({ color: '#a63a28', roughness: 0.6, metalness: 0.15 });

// ---- 橋の座標 ----（u：橋にそって左の岬から右の街へ、v：手前へ）
const TURN = 0.74;
const MID = [0.1, 0.35];
const [CS, SN] = [Math.cos(TURN), Math.sin(TURN)];
const at = (u, v) => [MID[0] + u * CS + v * SN, MID[1] - u * SN + v * CS];
const toUV = (x, z) => [(x - MID[0]) * CS - (z - MID[1]) * SN, (x - MID[0]) * SN + (z - MID[1]) * CS];
const onBridge = (...children) => place(group(0, 0, 0, ...children), MID[0], 0, MID[1], TURN);

// ---- 海峡の地形 ----
const DECK = 0.98;
const ROCK = at(-0.3, 3.55); // アルカトラズ島
const shores = (x, z) => {
  const [u, v] = toUV(x, z);
  const wave = fbm3(x * 0.8, 3, z * 0.8, 4);
  return {
    u, v,
    north: -3.1 - u + wave * 0.9 - 0.4 * smooth(0.6, 2.6, v),
    south: u - 2.95 + wave * 0.6 + 0.35 * smooth(1.2, 0.4, Math.abs(v)),
    isle: 0.62 - Math.hypot((x - ROCK[0]) * CS - (z - ROCK[1]) * SN, ((x - ROCK[0]) * SN + (z - ROCK[1]) * CS) * 1.7) + wave * 0.25,
  };
};
const shore = (x, z) => {
  const s = shores(x, z);
  return Math.max(s.north, s.south, s.isle);
};
const land = (x, z) => {
  const { u, v, north, south, isle } = shores(x, z);
  const best = Math.max(north, south, isle);
  if (best < 0) return 0.1 - smooth(0, -0.35, best) * 0.45;
  if (north === best) {
    // マリンの丘：海から急に立ち上がり、尾根がつづく
    const ridge = 1 - Math.abs(fbm3(x * 0.75, 6, z * 0.75, 3)) * 2.2;
    const h = 0.75 + 1.15 * Math.exp(-(((v + 0.5) / 1.7) ** 2)) + ridge * 0.35;
    const y = 0.1 + h * smooth(0, 1.35, north) + smooth(0, 0.18, north) * 0.22;
    // トンネルの入口まで、道の幅だけ切り通しにする
    const cut = smooth(0.52, 0.34, Math.abs(v)) * smooth(-4.4, -4.27, u);
    return y + (Math.min(y, DECK - 0.05) - y) * cut;
  }
  if (south === best) {
    // 橋のたもとの高台と、坂のある街
    const bluff = smooth(1.05, 0.5, Math.abs(v)) * smooth(0.1, 0.5, south);
    const hills = 0.3 + 0.26 * smooth(0.3, 1.6, south) + Math.max(0, fbm3(x * 0.6, 5, z * 0.6, 2)) * 0.35 * smooth(0.5, 1.2, south);
    const flat = 0.1 + (hills - 0.1) * smooth(0, 0.16, south);
    return flat + (DECK - 0.05 - flat) * bluff;
  }
  return 0.1 + smooth(0, 0.16, isle) * 0.24;
};
const ground = () => {
  const [gold, green, rock, bed, sand] = ['#a89a55', '#66793e', '#8b7458', '#4a7274', '#b8a47e'].map((c) => new THREE.Color(c));
  return relief(land, (c, x, y, z, ny) => {
    const { north, south } = shores(x, z);
    c.copy(green).lerp(gold, smooth(-0.15, 0.25, fbm3(x * 0.9, 1, z * 0.9, 4)) * (north > 0 ? 0.9 : 0.3));
    c.lerp(rock, smooth(0.86, 0.6, ny));
    const s = Math.max(north, south, shores(x, z).isle);
    c.lerp(sand, smooth(0.13, 0.03, s) * 0.7).lerp(bed, smooth(-0.02, -0.16, s));
  }, { seed: SEED, n: 170, surface: 'soil', base: SOIL });
};

// ---- 橋 ----
const TOWER = 2.28; // まんなかから塔まで
const HIGH = 3.05; // 塔の高さ
const END = 4.0; // ケーブルの端
const SIDE = 0.235; // 左右のケーブル
function piers() {
  const g = onBridge();
  const concrete = mat('#a89c8a', { surface: 'stone' });
  for (const s of [-1, 1]) g.add(slab(Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return [s * TOWER + Math.cos(a) * 0.24, Math.sin(a) * 0.46];
  }), 0.34, concrete, -0.05), box(0.36, 0.05, 0.72, mat('#c0b49f', { surface: 'stone' }), s * TOWER, 0.28, 0));
  // 端の石積みの橋台
  for (const s of [-1, 1]) g.add(box(0.3, 0.75, 0.52, concrete, s * (END - 0.02), DECK - 0.72, 0), box(0.34, 0.05, 0.56, mat('#c0b49f', { surface: 'stone' }), s * (END - 0.02), DECK - 0.09, 0));
  return g;
}
const LEVELS = [DECK, 1.55, 2.05, 2.5, HIGH - 0.09]; // 横梁の高さ
function tower(s) {
  const g = onBridge();
  const t = group(s * TOWER, 0, 0);
  for (const z of [-SIDE, SIDE]) {
    // 上へ行くほど細くなる脚。縦の溝を、重ねた板で見せる
    let y = 0.33;
    [[DECK, 0.15, 0.125], [1.55, 0.135, 0.112], [2.05, 0.12, 0.1], [2.5, 0.105, 0.088], [HIGH, 0.09, 0.076]].forEach(([top, w, d]) => {
      t.add(box(w, top - y, d, orange, 0, y, z), box(w * 0.62, top - y, d + 0.022, orange, 0, y, z), box(w + 0.022, top - y, d * 0.58, orange, 0, y, z), box(w + 0.03, 0.022, d + 0.03, orangeDark, 0, top - 0.018, z));
      y = top;
    });
    t.add(box(0.07, 0.05, 0.06, orangeDark, 0, HIGH, z), mesh(new THREE.SphereGeometry(0.016, 8, 6), lamp, 0, HIGH + 0.075, z));
  }
  // 段のついたアール・デコの横梁
  LEVELS.slice(1).forEach((y, i) => {
    const h = 0.17 - i * 0.018;
    t.add(box(0.075, h, SIDE * 2 - 0.06, orange, 0, y - h, 0), box(0.09, 0.024, SIDE * 2 - 0.06, orangeDark, 0, y - 0.03, 0), box(0.09, 0.02, SIDE * 2 - 0.06, orangeDark, 0, y - h - 0.004, 0));
    for (let k = -3; k <= 3; k++) t.add(box(0.088, h - 0.05, 0.016, orange, 0, y - h + 0.02, k * 0.045));
    for (const z of [-1, 1]) t.add(box(0.07, 0.05, 0.05, orange, 0, y - h - 0.048, z * (SIDE - 0.075)));
  });
  // 道路の下のX形の筋交い
  for (const [a, b] of [[0.36, 0.64], [0.64, 0.9]]) for (const x of [-0.035, 0.035]) t.add(beam([x, a, -SIDE], [x, b, SIDE], 0.016, orange, 0.016, 4), beam([x, a, SIDE], [x, b, -SIDE], 0.016, orange, 0.016, 4));
  t.add(box(0.08, 0.03, SIDE * 2, orange, 0, 0.625, 0));
  g.add(t);
  return g;
}
const cableAt = (u) => {
  const a = Math.abs(u);
  if (a <= TOWER) return DECK + 0.13 + (HIGH - DECK - 0.1) * (a / TOWER) ** 2;
  const t = (a - TOWER) / (END - TOWER);
  return HIGH + 0.03 + (DECK + 0.03 - HIGH) * t - 0.16 * Math.sin(t * Math.PI);
};
function cables() {
  const g = onBridge();
  for (const z of [-SIDE, SIDE]) {
    const pts = Array.from({ length: 97 }, (_, i) => {
      const u = (i / 96) * END * 2 - END;
      return new THREE.Vector3(u, cableAt(u), z);
    });
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.018, 7), orange));
  }
  return g;
}
function hangers() {
  const rods = [];
  for (let u = -END + 0.12; u < END; u += 0.098) if (Math.abs(Math.abs(u) - TOWER) > 0.08) for (const z of [-SIDE, SIDE]) for (const o of [-0.008, 0.008]) rods.push([[u + o, DECK, z], [u + o, cableAt(u), z], 0.0045]);
  return onBridge(lattice3(rods, orange));
}
function deck() {
  const g = onBridge();
  const len = END * 2 + 1.5;
  g.add(box(len, 0.03, 0.4, mat('#55585a'), 0.1, DECK - 0.03, 0), box(END * 2, 0.02, 0.05, mat('#9b9184'), 0, DECK - 0.012, 0.215), box(END * 2, 0.02, 0.05, mat('#9b9184'), 0, DECK - 0.012, -0.215));
  const marks = [];
  for (let i = 0; i < 74; i++) for (const z of [-0.065, 0.065]) marks.push({ position: [(i / 73 - 0.5) * (len - 0.1) + 0.1, DECK + 0.004, z], scale: [0.05, 0.004, 0.007] });
  g.add(instanced(unit, mat('#ece6d6'), marks), box(len - 0.1, 0.006, 0.009, mat('#d9a93c'), 0.1, DECK - 0.001, 0));
  // 道路をささえるトラス
  const rods = [];
  const N = 62;
  for (const z of [-0.2, 0.2]) {
    rods.push([[-END + 0.1, DECK - 0.15, z], [END - 0.1, DECK - 0.15, z], 0.016], [[-END + 0.1, DECK - 0.04, z], [END - 0.1, DECK - 0.04, z], 0.016]);
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N - 0.5) * (END * 2 - 0.2), ((i + 1) / N - 0.5) * (END * 2 - 0.2)];
      rods.push([[a, DECK - 0.15, z], [a, DECK - 0.04, z], 0.008], [[a, i % 2 ? DECK - 0.15 : DECK - 0.04, z], [b, i % 2 ? DECK - 0.04 : DECK - 0.15, z], 0.008]);
    }
  }
  for (let i = 0; i <= N; i++) {
    const a = (i / N - 0.5) * (END * 2 - 0.2);
    rods.push([[a, DECK - 0.15, -0.2], [a, DECK - 0.15, 0.2], 0.008]);
  }
  for (const z of [-0.243, 0.243]) {
    rods.push([[-END, DECK + 0.055, z], [END, DECK + 0.055, z], 0.006]);
    for (let i = 0; i <= 120; i++) rods.push([[(i / 120 - 0.5) * END * 2, DECK, z], [(i / 120 - 0.5) * END * 2, DECK + 0.055, z], 0.004]);
  }
  g.add(lattice3(rods, orange));
  return g;
}
// 橋の下のれんがの砦と、それをまたぐアーチ
function fort() {
  const g = onBridge();
  const [cx, w] = [3.13, 0.62];
  const rods = [];
  const M = 12;
  const y = (t) => 0.44 + 0.3 * (1 - (2 * t - 1) ** 2);
  for (const z of [-0.17, 0.17]) for (let i = 0; i < M; i++) {
    const [a, b] = [i / M, (i + 1) / M];
    const X = (t) => cx + (t - 0.5) * 0.98;
    rods.push([[X(a), y(a), z], [X(b), y(b), z], 0.02], [[X(a), y(a), z], [X(a), DECK - 0.15, z], 0.011]);
  }
  g.add(lattice3(rods, orange));
  const brick = mat('#9c5f48', { surface: 'stone' });
  const f = group(cx, 0.1, 0.02);
  f.add(box(w, 0.3, 0.46, brick), box(w + 0.03, 0.025, 0.49, mat('#b98a70', { surface: 'stone' }), 0, 0.3, 0), box(w - 0.12, 0.012, 0.34, mat('#6f6a62'), 0, 0.322, 0));
  f.add(windows([0.06, 0.18].flatMap((h) => wallRow({ y: h, w, d: 0.46 }, { step: 0.085, width: 0.04, height: 0.07 })), { pane: mat('#33291f'), frame: mat('#b98a70'), kind: 'round', deep: 0.012 }));
  g.add(f);
  return g;
}
// 丘をぬける、虹をえがいたトンネル
function tunnel() {
  const g = onBridge();
  const t = place(group(), -4.25, DECK - 0.02, 0, Math.PI / 2);
  t.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateZ(0), mat('#1f2224', { side: THREE.DoubleSide }), 0, 0.03, -0.24));
  ['#c9463c', '#dd8a3a', '#e3c24a', '#5d9a55', '#3f77a8', '#7a5a9c'].forEach((c, i) => t.add(mesh(new THREE.TorusGeometry(0.215 + (5 - i) * 0.02, 0.0125, 6, 30, Math.PI), mat(c), 0, 0.03, 0.02)));
  t.add(mesh(new THREE.TorusGeometry(0.345, 0.03, 6, 30, Math.PI), mat('#a89c8a', { surface: 'stone' }), 0, 0.03, 0.005));
  g.add(t);
  return g;
}

// ---- 街 ----
const y0 = (x, z) => land(x, z);
const TOWERS = [[3.75, -1.35, 0.34, 1.25, '#8fa3ad'], [4.25, -1.55, 0.36, 1.7, '#b7b2a6'], [4.75, -1.2, 0.32, 1.1, '#a5968a'], [3.65, -1.95, 0.34, 0.95, '#c9bda6'], [4.2, -2.15, 0.34, 1.35, '#6f8796'], [3.75, -2.6, 0.32, 1.0, '#b59a84']];
function downtown() {
  const g = group();
  TOWERS.forEach(([u, v, w, h, color], i) => {
    const [x, z] = at(u, v);
    const wall = windowWall(color, { glass: i % 2 ? '#4d6473' : '#465a66', bay: 0.055, floor: 0.062, frame: 0.17, lit });
    const t = place(group(), x, y0(x, z) - 0.08, z, TURN);
    t.add(box(w, h, w * 0.86, wall), box(w * 1.02, 0.026, w * 0.88, mat('#8a8d8c'), 0, h - 0.01, 0), box(w * 0.42, 0.08, w * 0.4, mat('#7a7d7c'), 0, h + 0.016, 0));
    g.add(t);
  });
  // とがったピラミッド形のビル
  const [px, pz] = at(4.72, -1.8);
  const pyramid = place(group(), px, y0(px, pz) - 0.08, pz, TURN);
  const cone = new THREE.CylinderGeometry(0.012, 0.29, 2.2, 4).toNonIndexed();
  cone.rotateY(Math.PI / 4);
  cone.computeVertexNormals();
  pyramid.add(mesh(cone, windowWall('#e2ddd0', { glass: '#586a74', bay: 0.05, floor: 0.055, frame: 0.2, lit }), 0, 1.1, 0), box(0.05, 0.62, 0.3, mat('#d8d2c4'), 0, 0.95, 0), mesh(new THREE.ConeGeometry(0.026, 0.4, 4).rotateY(Math.PI / 4), mat('#c9ced0', { metalness: 0.5, roughness: 0.4 }), 0, 2.32, 0));
  g.add(pyramid);
  return g;
}
// 坂にならぶ、色とりどりのビクトリア様式の家
const ROW = ['#e8d3c0', '#a9c2c9', '#e3c98a', '#c79a94', '#b7c3a0', '#d9dfe2', '#caa6b8', '#dcb27c'];
function ladies() {
  const g = group();
  const glass = [];
  ROW.forEach((color, i) => {
    const [u, v] = [3.95, 1.32 + i * 0.262];
    const [x, z] = at(u, v);
    if (Math.hypot(x, z) > 5.35) return;
    const h = place(group(), x, y0(...at(3.75, v)) - 0.03, z, TURN - Math.PI / 2);
    const [wall, white, trim] = [mat(color), mat('#f3eee2'), mat(['#8a5f4a', '#5f7480', '#7d5a48', '#6b7a5a'][i % 4])];
    h.add(box(0.235, 0.46, 0.36, wall, 0, 0, 0));
    // 出窓と、とがった破風
    h.add(box(0.11, 0.34, 0.05, wall, -0.045, 0.04, 0.2), box(0.13, 0.018, 0.07, white, -0.045, 0.38, 0.2), box(0.13, 0.018, 0.07, white, -0.045, 0.2, 0.2), box(0.25, 0.02, 0.39, white, 0, 0.45, 0));
    const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.13, 0), new THREE.Vector2(0.13, 0), new THREE.Vector2(0, 0.17)]), { depth: 0.38, bevelEnabled: false });
    h.add(mesh(gable, trim, 0, 0.468, -0.2));
    const front = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.105, 0), new THREE.Vector2(0.105, 0), new THREE.Vector2(0, 0.137)]), { depth: 0.012, bevelEnabled: false });
    h.add(mesh(front, wall, 0, 0.473, 0.178), box(0.035, 0.05, 0.008, pane, 0, 0.49, 0.192));
    h.add(box(0.062, 0.13, 0.012, trim, 0.07, 0.05, 0.182), box(0.08, 0.014, 0.05, white, 0.07, 0.19, 0.2));
    for (let k = 0; k < 4; k++) h.add(box(0.075, 0.012, 0.022, white, 0.07, 0.036 - k * 0.012, 0.2 + k * 0.02));
    for (const yy of [0.075, 0.25]) for (const xx of [-0.045]) glass.push([h, xx, yy]), h.add(box(0.07, 0.095, 0.006, pane, xx, yy, 0.227), box(0.006, 0.095, 0.009, white, xx, yy, 0.228));
    h.add(box(0.045, 0.09, 0.006, pane, 0.07, 0.25, 0.182), box(0.058, 0.012, 0.012, white, 0.07, 0.343, 0.184));
    g.add(h);
  });
  return g;
}
// ケーブルカーの走る坂道
const STREET = [[3.0, 1.12], [3.3, 1.12], [3.42, 1.4], [3.42, 2.2], [3.42, 3.1]];
const streetPath = new THREE.CatmullRomCurve3(STREET.map(([u, v]) => { const [x, z] = at(u, v); return new THREE.Vector3(x, 0, z); })).getPoints(70);
const streetLine = new THREE.CatmullRomCurve3(streetPath.filter((_, i) => i % 5 === 0).map((p) => new THREE.Vector3(p.x, land(p.x, p.z) + 0.045, p.z)));
function street() {
  const path = streetPath.map((p) => [p.x, p.z]);
  const high = (x, z) => land(x, z) + 0.03;
  const g = group(0, 0, 0, ribbon(path, 0.26, mat('#66686a'), high, { curve: false }));
  for (const o of [-0.035, 0.035]) {
    const off = path.map(([x, z], i) => {
      const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [x - ((b[1] - a[1]) / l) * o, z + ((b[0] - a[0]) / l) * o];
    });
    g.add(ribbon(off, 0.012, mat('#b9b3a4'), (x, z) => high(x, z) + 0.012, { curve: false, thick: 0.01 }));
  }
  const posts = [];
  for (const i of [16, 34, 52, 68]) {
    const [a, b] = [path[i - 1], path[i + 1 > 70 ? 70 : i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [x, z] = [path[i][0] - ((b[1] - a[1]) / l) * -0.19, path[i][1] + ((b[0] - a[0]) / l) * -0.19];
    posts.push([x, land(x, z), z, 0.3]);
  }
  g.add(lampposts(posts, lamp));
  return g;
}
function cablecar() {
  const g = group();
  const [red, cream, wood] = [mat('#8f2f28'), mat('#e9dcb4'), mat('#7a5534', { surface: 'wood' })];
  g.add(box(0.27, 0.022, 0.12, wood, 0, 0.018, 0), box(0.14, 0.055, 0.115, red, -0.055, 0.04, 0), box(0.14, 0.05, 0.11, pane, -0.055, 0.094, 0), box(0.29, 0.018, 0.135, cream, 0, 0.148, 0), box(0.2, 0.016, 0.07, cream, 0, 0.165, 0), box(0.09, 0.02, 0.06, wood, 0.065, 0.055, 0), box(0.012, 0.03, 0.116, cream, 0.012, 0.07, 0));
  for (const x of [0.03, 0.08, 0.125, -0.125, -0.055, 0.012]) for (const z of [-0.056, 0.056]) g.add(box(0.007, 0.11, 0.007, cream, x, 0.04, z));
  g.add(people([[0.06, 0.028, 0.066, '#3f6a8a'], [0.1, 0.028, -0.06, '#d9a441']], { s: 0.6 }));
  return g;
}
// 桟橋と、日なたぼっこをするアシカ
const PIER = [2.5, 2.3];
function wharf() {
  const [x, z] = at(...PIER);
  const g = place(group(), x, 0, z, TURN);
  const wood = mat('#94795c', { surface: 'wood' });
  g.add(box(0.95, 0.03, 0.34, wood, 0.2, 0.24, 0));
  const piles = [];
  for (let i = 0; i < 6; i++) for (const s of [-0.14, 0.14]) piles.push({ position: [-0.22 + i * 0.17, 0.12, s], scale: [0.028, 0.3, 0.028] });
  g.add(instanced(unit, mat('#5f5244', { surface: 'wood' }), piles), box(0.36, 0.14, 0.2, mat('#5f8296'), 0.25, 0.27, -0.03), place(prism(0.001, 0.19, 0.09, 4, mat('#8c3f33')), 0.25, 0.41, -0.03));
  g.children.at(-1).scale.x = 1.6;
  for (let i = 0; i < 4; i++) g.add(box(0.05, 0.06, 0.006, pane, 0.13 + i * 0.08, 0.31, 0.073));
  const skin = mat('#6f5138');
  const r = rng(4);
  for (let k = 0; k < 3; k++) {
    const [fx, fz] = [-0.62 + (k % 2) * 0.05, -0.36 + k * 0.33];
    g.add(box(0.26, 0.03, 0.2, wood, fx, SEA - 0.008, fz));
    for (let i = 0; i < 3; i++) {
      const s = place(group(), fx - 0.07 + i * 0.07, SEA + 0.022, fz + (r() - 0.5) * 0.06, r() * 6);
      const body = mesh(new THREE.SphereGeometry(1, 12, 9), skin, 0, 0.018, 0);
      body.scale.set(0.055, 0.02, 0.022);
      s.add(body, beam([0.03, 0.02, 0], [0.058, 0.062, 0], 0.014, skin, 0.009, 8), mesh(new THREE.SphereGeometry(0.012, 8, 6), skin, 0.064, 0.066, 0));
      g.add(s);
    }
  }
  return g;
}
function alcatraz() {
  const [x, z] = ROCK;
  const g = place(group(), x, 0.3, z, TURN);
  const wall = mat('#d2c6ae', { surface: 'stone' });
  g.add(box(0.56, 0.15, 0.17, wall, 0.02, 0, 0), box(0.59, 0.016, 0.2, mat('#a89a82'), 0.02, 0.15, 0), box(0.2, 0.05, 0.1, wall, 0, 0.16, 0));
  g.add(windows([0.03, 0.09].flatMap((y) => wallRow({ x: 0.02, y, w: 0.56, d: 0.17 }, { step: 0.05, width: 0.02, height: 0.036 })), { pane, kind: 'square', deep: 0.02 }));
  g.add(place(group(0, 0, 0, prism(0.022, 0.035, 0.34, 8, mat('#ded5c2')), mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 10), lamp, 0, 0.36, 0), mesh(new THREE.ConeGeometry(0.028, 0.03, 10), mat('#8c3f33'), 0, 0.39, 0)), -0.36, -0.02, 0.02), mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 14), mat('#b7ab97'), 0.42, 0.13, -0.02));
  for (const [a, b] of [[-0.028, -0.028], [0.028, -0.028], [-0.028, 0.028], [0.028, 0.028]]) g.add(box(0.006, 0.12, 0.006, mat('#7a7266'), 0.42 + a, 0, -0.02 + b));
  return g;
}
// 岬の白い灯台
const POINT = [-3.42, 1.75];
function lighthouse() {
  const [x, z] = at(...POINT);
  const y = land(x, z) - 0.03;
  const g = place(group(), x, y, z, TURN);
  g.add(prism(0.06, 0.075, 0.34, 8, mat('#f1ede2')), mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.016, 16), mat('#33393c'), 0, 0.35, 0), mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.075, 12), lamp, 0, 0.395, 0), mesh(new THREE.ConeGeometry(0.06, 0.055, 12), mat('#8c3328'), 0, 0.46, 0), box(0.2, 0.12, 0.14, mat('#f1ede2'), 0.17, 0, 0), place(prism(0.001, 0.13, 0.07, 4, mat('#8c3328')), 0.17, 0.12, 0));
  return g;
}

// ---- 船と車 ----
function freighter() {
  const g = group();
  g.add(hull(1.35, 0.3, 0.17, mat('#2f3f52')), box(1.05, 0.02, 0.24, mat('#8c3b30'), 0.04, 0.135, 0), box(0.13, 0.27, 0.22, mat('#eee9de'), -0.46, 0.13, 0), box(0.15, 0.02, 0.26, mat('#eee9de'), -0.46, 0.36, 0), box(0.006, 0.035, 0.19, pane, -0.394, 0.32, 0), box(0.07, 0.11, 0.08, mat('#c4472f'), -0.56, 0.2, 0));
  const boxes = [];
  const colors = ['#b9473a', '#3f6a8a', '#d08a3a', '#4f7a5a', '#9a9d9c', '#7b4a5c'];
  const r = rng(21);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < (i === 6 ? 1 : 2 + Math.floor(r() * 2)); k++) boxes.push({ position: [-0.31 + i * 0.118, 0.182 + k * 0.056, (j - 1) * 0.076], scale: [0.112, 0.053, 0.072], color: colors[Math.floor(r() * colors.length)] });
  g.add(instanced(unit, mat('#ffffff'), boxes));
  return g;
}
function traffic() {
  const g = onBridge();
  for (let i = 0; i < 10; i++) {
    const car = group();
    const body = mat(['#f1eee6', '#3f6a8a', '#2f3336', '#d9a441', '#8a9a9c'][i % 5]);
    car.add(box(0.1, 0.028, 0.046, body, 0, 0.011, 0), box(0.056, 0.023, 0.04, mat('#2f3a42'), -0.005, 0.038, 0));
    g.add(car);
  }
  return g;
}
const YACHTS = [[...at(0.9, 2.5), 0.9, 0.5, 0.09, 0], [...at(-1.7, 2.2), 0.7, 0.5, -0.08, 2], [...at(1.3, 3.6), 0.6, 0.45, 0.07, 4], [...at(0.2, -2.6), 1.1, 0.5, 0.06, 1]];

export default class GoldenGate extends StagedWorld {
  static staticParts = ['island', 'piers', 'northTower', 'southTower', 'cables', 'deck', 'fort', 'tunnel', 'downtown', 'houses', 'wharf', 'alcatraz', 'lighthouse'];
  constructor(scene) {
    const clear = (x, z) => {
      const { u, v, north, south, isle } = shores(x, z);
      if (isle > 0) return false;
      if (north > 0.35) return Math.abs(v) > 0.75 || u < -5;
      if (south < 0.3) return false;
      return Math.abs(v) > 0.42 && !(u < 4.35 && v > 0.95) && !(v < -0.95 && v > -2.95 && u > 3.4);
    };
    const wooded = (x, z) => clear(x, z) && (shores(x, z).south > 0 || fbm3(x * 1.1, 9, z * 1.1, 2) > 0.02);
    const cars = traffic();
    super(scene, getWorld('goldengate').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#83786a' }),
      ground: ground(),
      water: openWater(land, SEA, { seed: SEED, deep: '#1f5566', shallow: '#5c9a98', depth: 0.4, only: (x, z) => shore(x, z) < 0.12 }),
      rocks: (() => {
        const r = rng(9);
        const list = [];
        for (let i = 0; i < 6000 && list.length < 130; i++) {
          const [x, z] = [(r() - 0.5) * 11.4, (r() - 0.5) * 11.4];
          const s = shore(x, z);
          if (Math.hypot(x, z) > 5.6 || s > 0.1 || s < -0.12) continue;
          const k = 0.04 + r() ** 2 * 0.12;
          list.push({ position: [x, SEA, z], rotation: [r() * 6, r() * 6, 0], scale: k, color: ['#8d7c68', '#75695c', '#a08d74'][i % 3] });
        }
        return instanced(rockGeometry(45, 2), rockMat(), list);
      })(),
      grass: grass(roundOutline(SEED), { seed: SEED, count: 1500, height: 0.08, colors: ['#a89f58', '#8f9650', '#758a42', '#bcae68'], heightAt: (x, z) => land(x, z) - 0.01, avoid: (x, z) => !(clear(x, z) && Math.hypot(x, z) < 5.6) }),
      piers: piers(),
      northTower: tower(-1),
      southTower: tower(1),
      cables: cables(),
      hangers: hangers(),
      deck: deck(),
      cypress: trees(scatter(80, { seed: 142, radius: 5.6, size: [0.17, 0.32], y: (x, z) => land(x, z) - 0.02, ok: wooded }), { seed: 143, colors: ['#41633a', '#385732', '#4f7142', '#5a7a45'] }),
      fort: fort(),
      tunnel: tunnel(),
      traffic: cars,
      street: street(),
      houses: ladies(),
      downtown: downtown(),
      cablecar: cablecar(),
      wharf: wharf(),
      alcatraz: alcatraz(),
      lighthouse: lighthouse(),
      freighter: freighter(),
      yachts: group(0, 0, 0, sailboat(1, '#f4f1ea'), sailboat(0.9, '#3f6a8a'), sailboat(0.85, '#c4472f'), sailboat(0.8, '#f4f1ea')),
      gulls: birds(8, [0.6, 2.2, 2.2]),
      fog: mist([[...at(-1.2, -0.2), 1.6], [...at(1.0, -0.5), 1.7], [...at(-1.6, -2.3), 1.8], [...at(-2.4, -0.9), 1.5], [...at(-0.6, -1.3), 1.7], [...at(1.4, -1.0), 1.5], [...at(-3.2, 0.3), 1.1], [...at(0.4, -2.6), 1.9], [...at(2.3, -0.2), 1.0]].map(([x, z, s], i) => [x, [0.55, 0.5, 0.6, 0.62, 0.75, 0.6, 1.25, 0.7, 0.6][i], z, s]), { opacity: 0.042 }),
      complete: group(0, 0, 0, lampposts(Array.from({ length: 42 }, (_, i) => {
        const [x, z] = at((Math.floor(i / 2) / 20 - 0.5) * (END * 2 - 0.3), i % 2 ? 0.218 : -0.218);
        return [x, DECK, z, 0.12];
      }), lamp, { color: '#a63a28', size: 0.62 }), fireworks([[...at(-0.9, -0.5), 4.0, '#ffcf6a'], [...at(0.9, -0.8), 4.5, '#ff7a6a'], [...at(2.6, 0.2), 4.2, '#9fe0ff'], [...at(-2.6, 0.2), 4.4, '#f0a8ff']].map(([x, z, y, c]) => [x, y, z, c]))),
    });
    for (const car of cars.children) mergeStatic(car);
    for (const b of [...this.parts.yachts.children, this.parts.freighter]) mergeStatic(b);
    mergeStatic(this.parts.cablecar);
    pack(this.parts.wharf);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    light(lamp, night, '#ffd98a', 1.4);
    light(pane, night, '#ffbf6a', 0.9);
    light(orange, night, '#b8391f', 0.5);
    light(orangeDark, night, '#9a2f1a', 0.45);
    // 塔が海から立ち上がる
    this.parts.northTower.scale.y = 0.1 + 0.9 * growth(minutes, 80, 190);
    this.parts.southTower.scale.y = 0.1 + 0.9 * growth(minutes, 150, 260);
    this.parts.traffic.children.forEach((car, i) => {
      const dir = i % 2 ? 1 : -1;
      const t = (((time * 0.03 * dir + i * 0.37) % 1) + 1) % 1;
      car.position.set((t - 0.5) * (END * 2 + 1.1), DECK, dir * 0.115);
      car.rotation.y = dir > 0 ? 0 : Math.PI;
    });
    const swing = Math.sin(time * 0.12);
    follow(this.parts.cablecar, streetLine, 0.5 + swing * 0.44);
    // 貨物船は海峡を通りぬける
    const s = (time * 0.012 + 0.6) % 1;
    const v = 3.6 - s * 7.6;
    const [x, z] = at(0.45 + Math.sin(v * 0.5) * 0.35, v);
    const ship = this.parts.freighter;
    ship.position.set(x, SEA - 0.045 + Math.sin(time * 0.8) * 0.004, z);
    ship.rotation.y = TURN + Math.PI / 2 + Math.cos(v * 0.5) * 0.17;
    ship.scale.setScalar(Math.max(0.001, smooth(0, 0.07, s) * smooth(1, 0.93, s)));
    this.parts.yachts.children.forEach((b, i) => {
      const [bx, bz, rx, rz, speed, phase] = YACHTS[i];
      const a = time * speed + phase;
      b.position.set(bx + Math.cos(a) * rx, SEA - 0.03 + Math.sin(time * 1.1 + i) * 0.006, bz + Math.sin(a) * rz);
      b.rotation.set(0.07 + Math.sin(time * 0.8 + i) * 0.03, Math.atan2(-Math.cos(a) * rz * Math.sign(speed), -Math.sin(a) * rx * Math.sign(speed)), 0);
    });
    flock(this.parts.gulls, time);
    drift(this.parts.fog, time);
    burst(this.parts.complete.children[1], time, night);
  }
}
