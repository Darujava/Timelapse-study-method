// ペトラ：ばら色の崖に彫られた宝物殿と、岩の都
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, rockGeometry, rockMat, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, v2 } from './monument-kit.js';
import { crag, people, place, terrain, unit } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#c39a6b', '#ab8258'];
const rose = () => mat('#c17a57', { surface: 'stone' });
const light = () => mat('#d2936d', { surface: 'stone' });
const deep = () => mat('#99573f', { surface: 'stone' });
const lamp = new THREE.MeshStandardMaterial({ color: '#3a2119', roughness: 1 }); // 岩室の奥
const flame = new THREE.MeshStandardMaterial({ color: '#e8ddc4', roughness: 1 }); // 道に並ぶ紙袋のろうそく

const FRONT = -1.55; // 宝物殿の正面
const THEATRE = [-3.35, 3.0];
const land = (x, z) => 0.1 + Math.max(0, fbm3(x * 0.45, 5, z * 0.45, 4) + 0.05) * 0.55 * smooth(1.6, 3.4, Math.abs(x - z * 0.25)) * smooth(5.9, 4.6, Math.hypot(x, z));

function sand() {
  const [a, b, c, d] = [...SOIL, '#d6b184', '#a56c4b'].map((v) => new THREE.Color(v));
  return terrain(land, (col, x, y, z) => {
    col.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.7, 2, z * 0.7, 4))).lerp(d, smooth(0.05, 0.35, fbm3(x * 0.4, 8, z * 0.4, 3)) * 0.6);
    // 踏みならされた道
    col.lerp(c, smooth(0.85, 0.35, Math.abs(x - Math.sin(z * 0.7) * 0.35 + fbm3(x, 1, z, 2) * 0.4)) * smooth(-1.6, -0.6, z) * 0.8);
  }, { seed: 33, base: SOIL, surface: 'sand' });
}

const cliffs = () => crag([[-3.1, -1.5], [-1.75, -1.35], [-1.62, FRONT], [1.62, FRONT], [1.75, -1.35], [2.7, -1.55], [3.35, -2.6], [2.9, -4.4], [0.9, -5.2], [-1.6, -5.1], [-3.2, -4.0]], 4.75, { seed: 3, flat: (x, z) => smooth(1.95, 1.55, Math.abs(x)) * smooth(-2.3, -1.8, z) });
const westCliff = () => crag([[-3.75, -2.6], [-3.6, 0.9], [-4.3, 1.45], [-5.2, 0.9], [-5.35, -1.3], [-4.6, -3.0]], 2.75, { seed: 7, flat: (x, z) => smooth(-4.1, -3.8, x) * smooth(1.2, 0.8, z) });
const eastCliff = () => group(0, 0, 0, crag([[3.6, -3.2], [3.8, -1.5], [4.7, -0.75], [5.3, -1.4], [4.9, -2.8]], 2.0, { seed: 11 }), crag([[4.4, 0.1], [4.6, 1.0], [5.2, 1.1], [5.4, 0.3]], 0.85, { seed: 12, rough: 0.7 }));

// 柱：台座と、葉飾りの柱頭
function column(h, r, material = light()) {
  const g = group();
  g.add(box(r * 3, r * 0.9, r * 3, material), lathe([[r * 1.35, r * 0.9], [r * 1.3, r * 1.3], [r, r * 1.6], [r * 0.88, h - r * 2.6], [r * 1.05, h - r * 2.4], [r * 1.1, h - r * 1.5], [r * 1.5, h - r * 0.6], [0, h - r * 0.6]], material, 18), box(r * 3.1, r * 0.6, r * 3.1, material, 0, h - r * 0.6, 0));
  const leaves = [];
  for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) {
    const a = ((i + k * 0.5) / 9) * Math.PI * 2;
    const y = h - r * (2.1 - k * 0.75);
    leaves.push(place(mesh(new THREE.ConeGeometry(r * 0.32, r * 0.95, 4), material), Math.cos(a) * r * (1.08 + k * 0.14), y, Math.sin(a) * r * (1.08 + k * 0.14), -a));
  }
  g.add(...leaves);
  return g;
}
// 横に渡る軒の帯。歯飾りつき
function cornice(w, d, y, z, material = light()) {
  const g = group();
  g.add(box(w, 0.09, d, material, 0, y, z), box(w + 0.05, 0.035, d + 0.05, rose(), 0, y + 0.09, z), box(w + 0.12, 0.045, d + 0.1, material, 0, y + 0.125, z));
  for (let i = 0; i < w / 0.075; i++) g.add(box(0.034, 0.03, 0.03, material, -w / 2 + (i + 0.5) * 0.075, y + 0.07, z + d / 2 + 0.01));
  return g;
}
const gable = (w, h, d, material, y, z, x = 0) => mesh(new THREE.ExtrudeGeometry(new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(0, h)]), { depth: d, bevelEnabled: false }), material, x, y, z);

// 宝物殿の下の階：6本の柱と、入口
const H1 = 1.62;
function lower() {
  const g = group(0, 0.1, FRONT);
  g.add(box(3.1, 0.1, 0.72, rose(), 0, -0.02, 0.32), box(1.5, 0.08, 0.95, light(), 0, -0.04, 0.42), box(3.0, H1, 0.12, rose(), 0, 0.05, 0));
  g.add(box(0.62, 1.14, 0.03, light(), 0, 0.08, 0.06), box(0.42, 1.0, 0.035, lamp, 0, 0.08, 0.065), box(0.74, 0.07, 0.06, light(), 0, 1.2, 0.07));
  for (const s of [-1, 1]) {
    // 馬を引く人の浮き彫り
    const relief = mat('#b56f4e', { surface: 'stone' });
    g.add(box(0.5, 0.95, 0.02, deep(), s * 1.03, 0.2, 0.06), box(0.14, 0.42, 0.05, relief, s * 1.1, 0.3, 0.08), mesh(new THREE.SphereGeometry(0.06, 10, 8), relief, s * 1.1, 0.8, 0.09), place(box(0.32, 0.15, 0.05, relief), s * 0.98, 0.5, 0.075, 0), box(0.05, 0.25, 0.04, relief, s * 0.86, 0.28, 0.08), box(0.09, 0.2, 0.05, relief, s * 0.85, 0.6, 0.08));
  }
  return g;
}
function columns() {
  const g = group(0, 0.16, FRONT);
  for (const x of [-1.32, -0.86, -0.42, 0.42, 0.86, 1.32]) g.add(place(column(H1 - 0.05, 0.085), x, 0, Math.abs(x) < 1 ? 0.5 : 0.24));
  g.add(cornice(3.05, 0.42, H1 - 0.05, 0.12), cornice(2.06, 0.42, H1 - 0.05, 0.42));
  g.add(gable(2.06, 0.34, 0.34, rose(), H1 + 0.12, 0.28), gable(1.7, 0.24, 0.03, deep(), H1 + 0.14, 0.61));
  for (const x of [-0.96, 0.96]) g.add(box(0.14, 0.14, 0.1, light(), x, H1 + 0.12, 0.56));
  // 上の階の土台
  g.add(box(3.0, 0.3, 0.3, rose(), 0, H1 + 0.12, 0.08));
  return g;
}
const Y2 = 0.16 + H1 + 0.42;
const H2 = 1.12;
// 上の階の両わき：割れた破風
function upper() {
  const g = group(0, Y2, FRONT);
  g.add(box(3.0, H2 + 0.55, 0.06, deep(), 0, 0, 0.0));
  for (const s of [-1, 1]) {
    g.add(box(0.72, H2, 0.2, rose(), s * 1.06, 0, 0.08), box(0.26, 0.72, 0.03, deep(), s * 1.06, 0.12, 0.18), box(0.1, 0.4, 0.05, light(), s * 1.06, 0.16, 0.18), mesh(new THREE.SphereGeometry(0.05, 10, 8), light(), s * 1.06, 0.62, 0.2));
    for (const x of [0.76, 1.36]) g.add(place(column(H2, 0.062), s * x, 0, 0.26));
    const top = cornice(0.86, 0.36, H2, 0.12);
    top.position.x = s * 1.06;
    g.add(top);
    // 外へ下る、半分の三角
    g.add(place(mesh(new THREE.ExtrudeGeometry(new THREE.Shape([v2(0, 0), v2(0.86, 0), v2(0, 0.36)].map((p) => v2(p.x * s, p.y))), { depth: 0.3, bevelEnabled: false }), rose()), s * 0.63, H2 + 0.16, 0));
    // 塔柱
    g.add(box(0.2, 0.46, 0.18, light(), s * 1.35, H2 + 0.2, 0.06));
  }
  return g;
}
// まんなかの円堂と、頂の壺
function tholos() {
  const g = group(0, Y2, FRONT + 0.16);
  g.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, H2, 24), rose(), 0, H2 / 2, 0.02), box(0.24, 0.72, 0.05, deep(), 0, 0.12, 0.33), box(0.1, 0.42, 0.06, light(), 0, 0.16, 0.35), mesh(new THREE.SphereGeometry(0.055, 10, 8), light(), 0, 0.64, 0.37));
  for (const a of [-1.15, -0.42, 0.42, 1.15]) g.add(place(column(H2, 0.055), Math.sin(a) * 0.42, 0, 0.02 + Math.cos(a) * 0.42));
  g.add(lathe([[0.49, H2], [0.49, H2 + 0.09], [0.54, H2 + 0.11], [0.56, H2 + 0.16], [0.5, H2 + 0.2], [0.34, H2 + 0.42], [0.14, H2 + 0.6], [0.1, H2 + 0.66], [0.15, H2 + 0.7], [0.15, H2 + 0.74], [0, H2 + 0.74]], light(), 28));
  g.add(place(lathe([[0.05, 0], [0.09, 0.02], [0.05, 0.06], [0.13, 0.15], [0.155, 0.24], [0.12, 0.31], [0.055, 0.35], [0.075, 0.38], [0.03, 0.41], [0, 0.46]], light(), 20), 0, H2 + 0.74, 0));
  g.children[0].position.z = 0;
  return g;
}

// 王家の墓：西の崖に並ぶ、大きな岩窟のファサード
function tombs() {
  const g = place(group(), -3.47, 0.12, -0.3, Math.PI / 2);
  for (const [x, w, h] of [[-1.05, 0.95, 1.75], [0.05, 1.05, 2.05], [1.15, 0.9, 1.6]]) {
    const t = group(x, 0, 0);
    t.add(box(w, h, 0.18, rose()), box(w * 0.26, h * 0.42, 0.02, lamp, 0, 0.05, 0.095), gable(w * 0.44, 0.14, 0.05, light(), h * 0.47, 0.09));
    for (let i = 0; i < 4; i++) t.add(place(column(h * 0.62, 0.04), (i / 3 - 0.5) * w * 0.84, 0.03, 0.12));
    const trim = cornice(w, 0.2, h * 0.65, 0.05);
    t.add(trim);
    for (let i = 0; i < 5; i++) t.add(box(w * 0.1, h * 0.17, 0.05, light(), (i / 4 - 0.5) * w * 0.82, h * 0.77, 0.08));
    // 階段形の飾り
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) t.add(box(w * 0.12, 0.055 * (4 - i), 0.12, light(), s * w * (0.44 - i * 0.115), h, 0.02));
    g.add(t);
  }
  g.add(box(3.3, 0.12, 0.5, light(), 0.05, -0.06, 0.3));
  return g;
}

// 岩を彫った円形劇場
function theatre() {
  const g = place(group(), THEATRE[0], land(...THEATRE) - 0.05, THEATRE[1], 0.85);
  const ROWS = 9;
  for (let i = 0; i < ROWS; i++) {
    const [r0, r1] = [0.52 + i * 0.1, 0.52 + (i + 1) * 0.1];
    const ringShape = new THREE.Shape();
    const N = 30;
    const arc = (r, k) => v2(Math.cos((k / N) * Math.PI) * r, Math.sin((k / N) * Math.PI) * r);
    ringShape.setFromPoints([...Array.from({ length: N + 1 }, (_, k) => arc(i === ROWS - 1 ? r1 + 0.12 : r1, k)), ...Array.from({ length: N + 1 }, (_, k) => arc(r0, N - k))]);
    const geo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.08 + i * 0.075, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    g.add(mesh(geo, i % 2 ? rose() : light()));
  }
  for (let k = 1; k < 5; k++) {
    // 客席を分ける通路
    const a = (k / 5) * Math.PI;
    for (let i = 0; i < ROWS; i++) g.add(place(box(0.1, 0.04, 0.06, deep()), Math.cos(a) * (0.55 + i * 0.1), 0.08 + i * 0.075, -Math.sin(a) * (0.55 + i * 0.1), a));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 30), light(), 0, 0.05, 0), box(1.7, 0.1, 0.24, rose(), 0, 0.03, 0.3));
  for (const x of [-0.7, -0.42, 0.42, 0.7]) g.add(place(column([0.62, 0.4, 0.62, 0.28][Math.round((x + 0.7) / 0.47)], 0.035), x, 0.12, 0.32));
  return g;
}

// 列柱通り：倒れた柱も残る
function colonnade() {
  const g = group();
  const slabs = [];
  const r = rng(14);
  for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) slabs.push({ position: [1.3 + k * 0.2 + (r() - 0.5) * 0.02, land(1.6, 1) + 0.02, 0.75 + i * 0.25], rotation: [0, (r() - 0.5) * 0.08, 0], scale: [0.185, 0.03, 0.235], color: ['#ffffff', '#e8d9c8', '#d9c6b2'][Math.floor(r() * 3)] });
  g.add(instanced(unit, mat('#c9a17a', { surface: 'stone' }), slabs));
  [1.15, 1.02, 0.42, 1.15, 0.7, 1.1].forEach((h, i) => {
    const z = 0.95 + i * 0.66;
    if (Math.hypot(1.1, z) < 5.4) g.add(place(column(h, 0.06), 1.12, land(1.12, z), z));
    if (i !== 2 && i !== 4) g.add(place(column([0.5, 1.1, 0, 0.35, 0, 0.9][i], 0.06), 2.12, land(2.12, z), z));
  });
  for (let i = 0; i < 4; i++) {
    const drum = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.15, 14), light(), 2.35 + i * 0.17, land(2.4, 2.4) + 0.06, 2.35 + i * 0.05);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = -0.25;
    g.add(drum);
  }
  return g;
}

// ラクダ
function camel(x, z, turn, rider, lying = false) {
  const g = place(group(), x, land(x, z) - (lying ? 0.13 : 0), z, turn);
  const fur = mat('#b98f5f', { surface: 'thatch' });
  const part = (sx, sy, sz, px, py, pz) => {
    const m = mesh(new THREE.SphereGeometry(1, 12, 9), fur, px, py, pz);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  };
  part(0.17, 0.085, 0.075, 0, 0.29, 0);
  part(0.075, 0.075, 0.05, 0.0, 0.365, 0);
  const neck = [[0.13, 0.29], [0.21, 0.28], [0.26, 0.35], [0.27, 0.45]];
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neck.map(([a, b]) => new THREE.Vector3(a, b, 0))), 12, 0.028, 8), fur));
  part(0.055, 0.028, 0.025, 0.305, 0.46, 0);
  if (!lying) for (const [a, b] of [[0.12, 0.035], [0.12, -0.035], [-0.12, 0.035], [-0.12, -0.035]]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.012, 0.27, 7), fur, a, 0.135, b));
  const cloth = mesh(new THREE.CylinderGeometry(0.083, 0.095, 0.15, 14, 1, true, -1.9, 3.8), mat(rider ?? '#a3352c', { side: THREE.DoubleSide }), -0.01, 0.31, 0);
  cloth.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  cloth.rotation.order = 'YXZ';
  g.add(box(0.13, 0.02, 0.17, mat(rider ?? '#a3352c'), 0, 0.4, 0), box(0.12, 0.1, 0.02, mat('#d9a441'), 0, 0.3, 0.082), box(0.12, 0.1, 0.02, mat('#d9a441'), 0, 0.3, -0.082));
  if (rider) g.add(people([[0, 0.4, 0, '#ece4d3']], { s: 1.05 }));
  return g;
}

function oleander() {
  const spots = scatter(20, { seed: 51, radius: 5.4, size: [0.15, 0.26], y: (x, z) => land(x, z), ok: open });
  const r = rng(6);
  const leaves = [];
  const blooms = [];
  for (const [x, y, z, s] of spots) for (let i = 0; i < 4; i++) {
    const [px, pz] = [x + (r() - 0.5) * s, z + (r() - 0.5) * s];
    leaves.push({ position: [px, y + s * 0.6, pz], scale: s * 0.62, rotation: [0, r() * 6, 0], color: ['#6f8048', '#5c7040', '#7f8c55'][i % 3] });
    if (i % 2) blooms.push({ position: [px, y + s * 0.72, pz], scale: s * 0.6, rotation: [r(), r() * 6, 0], color: ['#d9688f', '#e79ab4', '#f0e6e2'][Math.floor(r() * 3)] });
  }
  return group(0, 0, 0, instanced(clumpGeometry('leaf', 50), leafMat('leaf'), leaves), instanced(clumpGeometry('blossom', 24), leafMat('blossom'), blooms));
}

const open = (x, z) => !(z < -0.9 && Math.abs(x) < 3.7) && !(x < -3.1 && z < 1.7) && !(x > 3.3 && z < 1.4) && Math.hypot(x - THEATRE[0], z - THEATRE[1]) > 1.75 && Math.abs(x) > 0.85 && !(x > 0.9 && x < 2.6 && z > 0.4);

// ろうそくの道：完成すると、夜に火がともる
function candles() {
  const bags = [];
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) {
    const z = -0.75 + i * 0.4;
    const x = Math.sin(z * 0.7) * 0.3 + s * 0.52;
    if (Math.hypot(x, z) < 5.4) bags.push({ position: [x, land(x, z) + 0.045, z], rotation: [0, i, 0], scale: [0.06, 0.09, 0.06] });
  }
  for (let i = 0; i < 20; i++) bags.push({ position: [(i / 19 - 0.5) * 2.8, 0.15, -0.62 + Math.sin(i * 1.7) * 0.12], scale: [0.055, 0.08, 0.055] });
  return instanced(unit, flame, bags);
}

export default class Petra extends StagedWorld {
  static staticParts = ['island', 'lower', 'columns', 'upper', 'tholos', 'tombs', 'theatre', 'colonnade', 'visitors'];
  constructor(scene) {
    const r = rng(60);
    super(scene, getWorld('petra').stages, {
      island: islandBase({ seed: 33, top: SOIL[0], top2: SOIL[1], surface: 'sand', rock: '#a9694c', soil: '#9a6242', moss: '#a5774f' }),
      sand: sand(),
      stones: group(0, 0, 0, instanced(rockGeometry(43, 3), rockMat(), scatter(60, { seed: 52, radius: 5.6, size: [0.05, 0.2], ok: open }).map(([x, , z, s]) => ({ position: [x, land(x, z), z], rotation: [r() * 6, r() * 6, 0], scale: [s * 1.2, s * 0.8, s], color: ['#b9714f', '#cf9068', '#a5634a'][Math.floor(r() * 3)] }))), grass(roundOutline(33), { seed: 33, count: 420, height: 0.1, colors: ['#a99a5a', '#8f8a4c', '#b8a768'], heightAt: land, avoid: (x, z) => !open(x, z) })),
      cliffs: cliffs(),
      westCliff: westCliff(),
      lower: lower(),
      columns: columns(),
      tombs: tombs(),
      upper: upper(),
      eastCliff: eastCliff(),
      tholos: tholos(),
      theatre: theatre(),
      colonnade: colonnade(),
      oleander: oleander(),
      camels: group(0, 0, 0, camel(-0.75, 0.55, 0.4, null, true), camel(0.35, 1.75, 1.2, '#a3352c'), camel(0.1, 2.65, 1.35, '#2f5f7a')),
      visitors: people([[0.3, 0.1, -0.35, '#3f6a8a'], [0.5, 0.1, -0.3, '#c9a24a'], [-0.35, land(-0.35, 1.2), 1.2, '#ece4d3'], [1.55, land(1.55, 1.6) + 0.03, 1.6, '#b5503a'], [1.75, land(1.75, 1.75) + 0.03, 1.75, '#4f7a5a'], [-2.9, land(-2.9, 0.1), 0.1, '#ece4d3']]),
      complete: candles(),
    });
    for (const c of this.parts.camels.children) mergeStatic(c);
  }

  tick(minutes, time) {
    const lit = minutes >= 600 && ambience.night;
    lamp.emissive.set(lit ? '#c9702a' : '#000000');
    flame.emissive.set(lit ? '#ffab4a' : '#000000');
    flame.emissiveIntensity = 1.3 + Math.sin(time * 5) * 0.15;
    // 人を乗せたラクダは、ゆっくり道を行き来する
    [1, 2].forEach((i) => {
      const c = this.parts.camels.children[i];
      const a = time * 0.09 + i * 0.55;
      const z = 2.2 + Math.sin(a) * 1.7;
      const x = Math.sin(z * 0.7) * 0.3;
      c.position.set(x, land(x, z) + Math.abs(Math.sin(time * 2 + i)) * 0.01, z);
      c.rotation.y = Math.cos(a) > 0 ? -Math.PI / 2 : Math.PI / 2;
    });
  }
}
