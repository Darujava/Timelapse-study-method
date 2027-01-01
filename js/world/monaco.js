// モナコ市街地コース：港をかこむ坂の街をぬけるコース。カジノ、ヘアピン、トンネル、プール、ヨットの港
import { THREE, ambience, group, instanced, islandBase, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, leafMat, rockGeometry, rockMat, smooth } from './nature.js';
import { box, datePalms, scatter, trees } from './monument-kit.js';
import { birds, burst, fireworks, flock, hull, place, unit } from './scenery-kit.js';
import { glow, lampposts, lattice3, light, openWater, pack, windows } from './europe-kit.js';
import { CircuitWorld, bigScreens, boards, flags, gantry, grid, kerbsOf, lay, meadow, onlookers, pits, race, rails, stands, surfaceOf } from './circuit-base.js';
import { getWorld } from './worlds.js';

const SEED = 111;
const SOIL = ['#8a8a5c', '#6c7446'];
const SEA = 0.13;
const lamp = glow('#efe6d2', 0.6);
const pane = glow('#51636f', 0.25);
const cabin = glow('#2f4250', 0.2);
const tunnelLamp = glow('#f2e2b8', 0.5);
// 高低差は約42m。スタートは海ぞい、カジノがいちばん高い
const HEIGHTS = [[0, 0], [0.06, 2.5], [0.12, 12], [0.1566, 19], [0.2108, 30], [0.271, 42], [0.3011, 41], [0.3433, 36], [0.3824, 26], [0.4059, 22], [0.4336, 17], [0.4746, 13.5], [0.5812, 5], [0.6384, 2.5], [0.7167, 1.5], [0.813, 2], [0.8793, 2.8], [0.9545, 1]];

let made = null;
function course() {
  if (made) return made;
  // 先にコースの内外を調べ、港と外海だけを水にする
  const t = lay('monaco', { half: 0.066, heights: HEIGHTS, rise: 0.0195, base: 0.22, flat: 0.1, shape: (x, z, y, d) => coast(x, z, y, d) });
  made = t;
  return t;
}
// 海岸線：コースの海側（右下）が海。岸のすぐ外は護岸、港の中も水
const SHORE = [[3.0, -6.5], [2.95, -4.6], [3.05, -3.1], [2.7, -2.0], [1.95, -1.15], [0.9, -0.55], [-0.4, -0.25], [-1.9, -0.05], [-2.55, 0.35], [-2.7, 1.1], [-2.4, 1.6], [-2.2, 2.3], [-2.25, 2.75], [-1.85, 3.3], [-1.35, 3.75], [-1.5, 6.5]];
const BAY = [...SHORE, [7.5, 7.5], [7.5, -6.5]];
// 岸からの距離。海の側が +
function sea(x, z) {
  let best = 1e9;
  let inside = false;
  for (let i = 0; i < BAY.length; i++) {
    const [[a, b], [c, d]] = [BAY[i], BAY[(i + 1) % BAY.length]];
    if (b > z !== d > z && x < a + ((z - b) / (d - b)) * (c - a)) inside = !inside;
    if (i >= SHORE.length - 1) continue;
    const k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
    best = Math.min(best, Math.hypot(x - a - (c - a) * k, z - b - (d - b) * k));
  }
  return inside ? best : -best;
}
// モナコの岩山（宮殿のある岬）
const ROCK = [-0.1, 4.45];
const rocky = (x, z) => smooth(1.5, 0.72, Math.hypot((x - ROCK[0]) / 1.35, (z - ROCK[1]) / 0.8));
function coast(x, z, y, d) {
  const out = sea(x, z);
  const hill = Math.max(0, -out - 0.5) * 0.24 + fbm3(x * 0.8, 2, z * 0.8, 3) * 0.12;
  const ground = y - 0.04 + Math.min(1.75, hill * smooth(0.12, 1.1, d));
  const wet = smooth(-0.02, 0.07, out);
  const level = ground * (1 - wet) + -0.25 * wet;
  const k = rocky(x, z);
  return Math.max(level, k * 0.78 + (k > 0.02 ? fbm3(x * 2, 5, z * 2, 3) * 0.12 * k : 0) - (1 - k) * 0.3);
}

// ---- 街 ----
const CASINO = [0.42, -3.05];
const HOTEL = [2.25, -2.75];
const WALLS = ['#e9cf9c', '#e6b07c', '#efe0c0', '#dd9a76', '#f1e8d6', '#e2c088', '#d3d2c6', '#e8bfa2'];
const ROOFS = ['#b9684a', '#c47a56', '#a85a42', '#d8d2c6', '#c9c3b6'];
function city(pick) {
  const { land, away, half } = course();
  const r = rng(71);
  const [blocks, roofs, bands, rails2, holes, green] = [[], [], [], [], [], []];
  const taken = [];
  for (let tries = 0; tries < 5200 && taken.length < 330; tries++) {
    const [x, z] = [-5.3 + r() * 9.2, -5.3 + r() * 8.8];
    const [w, d] = [0.17 + r() * 0.17, 0.15 + r() * 0.12];
    const size = Math.hypot(w, d) / 2;
    const out = sea(x, z);
    if (Math.hypot(x, z) > 5.35 - size || out > -0.16 - size || away(x, z) < half + 0.1 + size) continue;
    if (Math.hypot(x - CASINO[0], z - CASINO[1]) < 0.85 || Math.hypot(x - HOTEL[0], z - HOTEL[1]) < 0.62) continue;
    if (x < -2.55 && x > -3.95 && z > 0.4 && z < 3.2) { if (away(x, z) < half + 0.32 + size) continue; }
    if (taken.some(([a, b, s]) => Math.hypot(x - a, z - b) < (s + size) * 0.82)) continue;
    taken.push([x, z, size]);
    // 海に近いほど高い建物が多い
    const tall = 0.26 + r() * 0.36 + (r() > 0.86 ? 0.45 + r() * 0.5 : 0) * smooth(-3.6, -0.8, out);
    const ground = Math.min(land(x, z), land(x + w / 2, z), land(x - w / 2, z), land(x, z + d / 2), land(x, z - d / 2));
    const lower = z > -1 && x < 0;
    const turn = lower ? Math.round(r() * 2 - 1) * 0.14 + 0.1 : 0.72 + (r() - 0.5) * 0.3;
    const item = { x, z, w, d, turn, y: ground - 0.06, h: tall + 0.06, k: taken.length };
    if (pick !== (taken.length % 2)) continue;
    const at = (u, v) => [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)];
    const top = item.y + item.h;
    blocks.push({ position: [x, item.y + item.h / 2, z], rotation: [0, turn, 0], scale: [w, item.h, d], color: WALLS[Math.floor(r() * 8)] });
    const flat = tall > 0.6 || r() > 0.5;
    roofs.push({ position: [x, top + 0.01, z], rotation: [0, turn, 0], scale: [w * 1.07, 0.02, d * 1.07], color: flat ? ROOFS[3 + (taken.length % 2)] : ROOFS[taken.length % 3] });
    if (flat) {
      roofs.push({ position: [x, top + 0.04, z], rotation: [0, turn, 0], scale: [w * 0.45, 0.06, d * 0.5], color: '#e9e4d8' });
      if (r() > 0.6) for (const u of [-0.32, 0.32]) { const [px, pz] = at(u * w, 0); green.push({ position: [px, top + 0.035, pz], scale: 0.035, rotation: [0, r() * 6, 0], color: '#5f7f3c' }); }
    } else roofs.push({ position: [x, top + 0.035, z], rotation: [0, turn, 0], scale: [w * 0.8, 0.035, d * 0.75], color: ROOFS[taken.length % 3] });
    const floors = Math.max(2, Math.floor(tall / 0.085));
    for (let f = 0; f < floors; f++) {
      const fy = item.y + 0.1 + (f / floors) * (item.h - 0.1);
      // 海側に張り出したベランダ
      const [bx, bz] = at(0, d / 2 + 0.008);
      bands.push({ position: [bx, fy, bz], rotation: [0, turn, 0], scale: [w * 0.94, 0.007, 0.03] });
      rails2.push({ position: [...[at(0, d / 2 + 0.022)].map(([a]) => a), fy + 0.016, at(0, d / 2 + 0.022)[1]], rotation: [0, turn, 0], scale: [w * 0.94, 0.022, 0.003] });
      const n = Math.max(2, Math.round(w / 0.07));
      for (let i = 0; i < n; i++) { const [px, pz] = at(((i + 0.5) / n - 0.5) * w * 0.92, d / 2 + 0.002); holes.push([px, fy + 0.01, pz, turn, 0.034, 0.046]); }
      const m = Math.max(1, Math.round(d / 0.08));
      for (const s of [-1, 1]) for (let i = 0; i < m; i++) { const [px, pz] = at(s * (w / 2 + 0.002), ((i + 0.5) / m - 0.5) * d * 0.9); holes.push([px, fy + 0.012, pz, turn + (s * Math.PI) / 2, 0.028, 0.04]); }
    }
  }
  return pack(group(
    0, 0, 0,
    instanced(unit, mat('#fffdf9', { surface: 'stone' }), blocks), instanced(unit, mat('#fffdfa'), roofs), instanced(unit, mat('#f3efe6'), [...bands]), instanced(unit, mat('#a9adb0'), rails2),
    windows(holes, { pane, kind: 'square', deep: 0.012 }), instanced(clumpGeometry('leaf', 16), leafMat('leaf'), green),
  ));
}
// カジノ：2つの塔のある白い宮殿と、前の庭
function casino() {
  const { land } = course();
  const y = land(...CASINO);
  const g = place(group(), CASINO[0], y - 0.02, CASINO[1], 0.72);
  const cream = mat('#eedfbf', { surface: 'stone' });
  const trim = mat('#f8f1de');
  const copper = mat('#7ea394', { roughness: 0.5 });
  const slate = mat('#7c8284');
  g.add(box(1.05, 0.04, 0.9, mat('#d8cdb6', { surface: 'stone' }), 0, -0.02, 0.12), box(0.78, 0.26, 0.32, cream, 0, 0.02, -0.06), box(0.82, 0.02, 0.36, trim, 0, 0.28, -0.06), box(0.34, 0.31, 0.38, cream, 0, 0.02, -0.03), box(0.37, 0.02, 0.41, trim, 0, 0.33, -0.03), box(0.7, 0.06, 0.24, slate, 0, 0.3, -0.06));
  const holes = [];
  for (let i = -3; i <= 3; i++) for (const fy of [0.05, 0.17]) holes.push([i * 0.105, fy, Math.abs(i) < 2 ? 0.163 : 0.103, 0, 0.05, 0.085]);
  for (const s of [-1, 1]) {
    g.add(box(0.13, 0.46, 0.13, cream, s * 0.24, 0.02, 0.09), box(0.155, 0.02, 0.155, trim, s * 0.24, 0.48, 0.09), box(0.1, 0.07, 0.1, trim, s * 0.24, 0.5, 0.09));
    const dome = mesh(new THREE.SphereGeometry(0.066, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper, s * 0.24, 0.57, 0.09);
    dome.scale.y = 1.25;
    g.add(dome, mesh(new THREE.ConeGeometry(0.01, 0.08, 6), mat('#d9b25a'), s * 0.24, 0.69, 0.09));
    holes.push([s * 0.24, 0.35, 0.157, 0, 0.05, 0.09]);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 20).rotateX(Math.PI / 2), mat('#f6f2e6'), 0, 0.4, 0.165), box(0.16, 0.12, 0.03, cream, 0, 0.34, 0.14));
  g.add(windows(holes, { pane, frame: trim, kind: 'arch', deep: 0.014 }));
  // 前の丸い池と花だん、ヤシ
  g.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 24), trim, 0, 0.03, 0.4), mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.01, 24), mat('#4f9ab0', { roughness: 0.1 }), 0, 0.047, 0.4));
  const beds = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; beds.push({ position: [Math.cos(a) * 0.19, 0.04, 0.4 + Math.sin(a) * 0.17], scale: 0.03, rotation: [0, i, 0], color: ['#d8456a', '#f2e6d0', '#e2a33a'][i % 3] }); }
  g.add(instanced(clumpGeometry('blossom', 16), leafMat('blossom'), beds), datePalms([[-0.47, 0.02, 0.3, 0.19], [0.47, 0.02, 0.3, 0.19], [-0.47, 0.02, 0.5, 0.17], [0.47, 0.02, 0.5, 0.18]], { seed: 6 }));
  return pack(g);
}
// ヘアピンのわきの大きなホテル。段々のテラスが海へ下り、その下をトンネルが通る
function hotel() {
  const { land } = course();
  const g = group();
  const y = Math.min(land(...HOTEL), land(HOTEL[0] + 0.2, HOTEL[1])) - 0.05;
  const h = place(group(), HOTEL[0], y, HOTEL[1], 1.25);
  const holes = [];
  for (let f = 0; f < 6; f++) {
    const d = 0.62 - f * 0.055;
    h.add(box(0.92 - f * 0.03, 0.085, d, mat('#f1eadb'), 0, f * 0.095, -f * 0.03), box(0.95 - f * 0.03, 0.012, d + 0.035, mat('#dccfb4'), 0, f * 0.095 + 0.083, -f * 0.03));
    for (let i = 0; i < 14; i++) holes.push([(i - 6.5) * 0.06, f * 0.095 + 0.02, d / 2 - f * 0.03 + 0.003, 0, 0.042, 0.05]);
  }
  h.add(windows(holes, { pane, kind: 'square', deep: 0.012 }), box(0.3, 0.02, 0.12, mat('#4fb0cc', { roughness: 0.1 }), 0.1, 0.575, -0.15), box(0.36, 0.012, 0.18, mat('#efe6d2'), 0.1, 0.57, -0.15));
  g.add(h);
  return pack(g);
}
// トンネル：海側に柱のならぶ回廊
const TUNNEL = [0.4746, 0.5812];
function tunnel() {
  const { course: c, half } = course();
  const g = group();
  const [walls, roofs, pillars, lamps, greens] = [[], [], [], [], []];
  const n = 42;
  for (let i = 0; i < n; i++) {
    const u = TUNNEL[0] + ((i + 0.5) / n) * (TUNNEL[1] - TUNNEL[0]);
    const long = ((TUNNEL[1] - TUNNEL[0]) * c.length) / n;
    const put = (list, side, y, w, h, l, color) => { const p = c.at(u, side); list.push({ position: [p.x, p.y + y, p.z], rotation: [0, p.turn, 0], scale: [w, h, l], ...(color ? { color } : {}) }); };
    put(walls, half + 0.05, 0.09, 0.05, 0.26, long * 1.08);
    put(roofs, 0, 0.215, half * 2 + 0.2, 0.03, long * 1.1);
    put(walls, -(half + 0.05), 0.165, 0.035, 0.07, long * 1.08);
    if (i % 2 === 0) put(pillars, -(half + 0.05), 0.06, 0.035, 0.2, 0.032);
    if (i % 2) put(lamps, half * 0.55, 0.196, 0.016, 0.008, long * 0.7);
    const p = c.at(u, ((i * 0.618) % 1 - 0.5) * 0.14);
    if (i % 2) greens.push({ position: [p.x, p.y + 0.245, p.z], scale: 0.04, rotation: [0, i, 0], color: i % 4 === 1 ? '#5c7c3a' : '#7a9448' });
  }
  const stone = mat('#dccfb4', { surface: 'stone' });
  g.add(instanced(unit, stone, walls), instanced(unit, mat('#cfc2a6', { surface: 'stone' }), roofs), instanced(unit, mat('#eee4cf'), pillars), instanced(unit, tunnelLamp, lamps), instanced(clumpGeometry('leaf', 20), leafMat('leaf'), greens));
  return pack(g);
}

// ---- 港 ----
function quay() {
  const g = group();
  const shore = [];
  // 岸にそった護岸の石
  const pts = [[2.0, -1.12], [0.95, -0.52], [-0.38, -0.22], [-1.88, -0.02], [-2.5, 0.38], [-2.64, 1.1], [-2.34, 1.62], [-2.14, 2.3], [-2.18, 2.75], [-1.8, 3.27]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [[a, b], [c, d]] = [pts[i], pts[i + 1]];
    shore.push({ position: [(a + c) / 2, SEA + 0.0, (b + d) / 2], rotation: [0, Math.atan2(c - a, d - b), 0], scale: [0.09, 0.2, Math.hypot(c - a, d - b) * 1.03] });
  }
  // 桟橋と、沖の防波堤
  const piers = [[-1.0, 0.62, 0.05, 1.45], [-0.25, 0.5, 0.05, 1.4], [0.5, 0.25, 0.05, 1.35]].map(([x, z, w, l]) => ({ position: [x, SEA + 0.05, z], rotation: [0, -0.12, 0], scale: [w, 0.03, l] }));
  const side = [[-1.82, 1.2], [-1.78, 1.72], [-1.68, 2.24]].map(([x, z]) => ({ position: [x, SEA + 0.05, z], rotation: [0, 0.1, 0], scale: [0.75, 0.03, 0.045] }));
  const wall = [[0.75, 2.55, 1.9, -0.35], [2.5, 1.0, 1.5, -0.95]].map(([x, z, l, t]) => ({ position: [x, SEA + 0.02, z], rotation: [0, t, 0], scale: [l, 0.2, 0.14] }));
  g.add(instanced(unit, mat('#c9c0ad', { surface: 'stone' }), [...shore, ...wall]), instanced(unit, mat('#a98d68', { surface: 'wood' }), [...piers, ...side]));
  for (const [x, z, color] of [[-0.12, 2.23, '#3c8a5c'], [2.06, 0.38, '#c9302c']]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.26, 12), mat('#f2efe6'), x, SEA + 0.24, z), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12), mat(color), x, SEA + 0.4, z));
  return pack(g);
}
// 船首が +x のヨット
function yacht(s, tone = 0) {
  const g = group();
  const white = mat('#f6f5f0', { roughness: 0.35 });
  g.add(hull(1, 0.24, 0.13, mat(['#f4f3ee', '#26344c', '#f4f3ee', '#3c4248'][tone], { roughness: 0.3 })));
  for (const [w, h, d, x, y, m] of [[0.6, 0.05, 0.19, -0.1, 0.1, white], [0.54, 0.02, 0.216, -0.09, 0.112, cabin], [0.44, 0.05, 0.165, -0.13, 0.15, white], [0.38, 0.018, 0.19, -0.11, 0.164, cabin], [0.26, 0.035, 0.13, -0.17, 0.2, white], [0.3, 0.008, 0.15, -0.17, 0.235, white]]) g.add(box(w, h, d, m, x, y, 0));
  g.add(box(0.012, 0.1, 0.012, mat('#d6d8d8'), -0.2, 0.24, 0), box(0.05, 0.008, 0.09, mat('#d6d8d8'), -0.2, 0.3, 0));
  g.scale.setScalar(s);
  return g;
}
function harbor() {
  const g = group();
  const r = rng(33);
  const list = [];
  for (const [x, z] of [[-1.0, 0.62], [-0.25, 0.5], [0.5, 0.25]]) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const off = -0.55 + i * 0.225;
    list.push([x + s * 0.24 - off * 0.12, z + off, 0.33 + r() * 0.07, s > 0 ? 0 : Math.PI]);
  }
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) list.push([-2.0 + k * 0.22 + i * 0.05, 1.2 + i * 0.52 + s * 0.16, 0.24 + r() * 0.05, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
  list.push([1.35, 1.1, 0.95, 0.6], [2.9, -0.75, 1.1, -0.9], [2.2, 2.6, 0.75, 2.4], [3.9, 0.6, 0.6, 1.9], [0.25, 1.75, 0.55, 0.2]);
  list.forEach(([x, z, s, turn], i) => { const y = yacht(s, i % 4); y.position.set(x, SEA - 0.008 * s, z); y.rotation.y = turn; g.add(y); });
  return g;
}
// プール。コースがまわりをぬける
function pool() {
  const g = group();
  const { course: c, half } = course();
  const [p, q] = [c.at(0.79, half + 0.2), c.at(0.79)];
  const turn = q.turn;
  const y = q.y - 0.01;
  const h = place(group(), p.x, y, p.z, turn);
  h.add(box(0.3, 0.02, 0.66, mat('#e6dcc6', { surface: 'stone' }), 0, -0.02, 0), box(0.18, 0.012, 0.48, mat('#39a7d0', { roughness: 0.08 }), 0, 0.002, 0));
  const lanes = [];
  for (let i = -2; i <= 2; i++) lanes.push({ position: [i * 0.034, 0.017, 0], scale: [0.003, 0.003, 0.47] });
  h.add(instanced(unit, mat('#e8f3f6'), lanes));
  const shade = [];
  for (let i = 0; i < 7; i++) shade.push({ position: [-0.125, 0.06, -0.27 + i * 0.09], scale: [0.032, 0.022, 0.032], color: i % 2 ? '#f4f1e8' : '#d8453a' });
  h.add(instanced(new THREE.ConeGeometry(1, 1, 8), mat('#fffcfa'), shade), lattice3(shade.map(({ position: [a, , b] }) => [[a, 0, b], [a, 0.06, b], 0.004]), mat('#cfd2d2')));
  g.add(h);
  return pack(g);
}
// 岬の上の宮殿
function palace() {
  const { land } = course();
  const g = place(group(), ROCK[0], land(...ROCK) - 0.03, ROCK[1], -0.15);
  const stone = mat('#efe0c4', { surface: 'stone' });
  const roof = mat('#b9684a');
  g.add(box(0.85, 0.2, 0.2, stone), box(0.88, 0.02, 0.23, roof, 0, 0.2, 0), box(0.2, 0.16, 0.36, stone, -0.4, 0, -0.05));
  const teeth = [];
  for (const [x, z, h] of [[-0.43, 0.06, 0.34], [0.43, 0.06, 0.34], [0.1, -0.08, 0.3]]) {
    g.add(box(0.13, h, 0.13, stone, x, 0, z));
    for (const a of [-0.05, 0, 0.05]) for (const b of [-0.058, 0.058]) teeth.push({ position: [x + a, h + 0.014, z + b], scale: [0.026, 0.03, 0.016] }, { position: [x + b, h + 0.014, z + a], scale: [0.016, 0.03, 0.026] });
  }
  const holes = [];
  for (let i = -4; i <= 4; i++) for (const y of [0.03, 0.12]) holes.push([i * 0.078, y, 0.102, 0, 0.032, 0.05]);
  g.add(instanced(unit, stone, teeth), windows(holes, { pane, kind: 'arch', deep: 0.012 }), lattice3([[[0.43, 0.34, 0.06], [0.43, 0.52, 0.06], 0.007]], mat('#dcdcd8')), box(0.1, 0.032, 0.003, mat('#d8342c'), 0.485, 0.485, 0.06), box(0.1, 0.032, 0.003, mat('#f6f4ee'), 0.485, 0.453, 0.06));
  const houses = [];
  const r = rng(8);
  for (let i = 0; i < 15; i++) houses.push({ position: [-0.62 - r() * 0.45 + (i > 7 ? 1.6 : 0), 0.035, -0.18 + r() * 0.4], rotation: [0, r(), 0], scale: [0.11, 0.15 + r() * 0.06, 0.1], color: WALLS[i % 8] });
  g.add(instanced(unit, mat('#fffdf9', { surface: 'stone' }), houses), instanced(unit, roof, houses.map((h) => ({ ...h, position: [h.position[0], h.position[1] + h.scale[1] / 2 + 0.008, h.position[2]], scale: [0.12, 0.018, 0.11], color: undefined }))));
  return pack(g);
}

export default class Monaco extends CircuitWorld {
  static staticParts = ['island', 'road', 'start', 'pits', 'casino', 'hotel', 'tunnel', 'quay', 'yachts', 'pool', 'palace'];
  constructor(scene) {
    const t = course();
    const { half, land, away } = t;
    const ring = Array.from({ length: 26 }, (_, i) => i / 26).filter((u) => u < 0.46 || u > 0.59);
    const palms = [0.02, 0.035, 0.05, 0.6, 0.655, 0.67, 0.685, 0.7, 0.73, 0.745].map((u, i) => { const p = t.at(u, (u < 0.06 || u > 0.25 && u < 0.3 ? -1 : 1) * (half + 0.085)); return [p.x, land(p.x, p.z) - 0.01, p.z, 0.2 + (i % 3) * 0.03]; }).filter(([x, , z]) => away(x, z) > half + 0.05 && sea(x, z) < 0.05);
    super(scene, getWorld('monaco').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#a59a86' }),
      ground: meadow(t, { seed: SEED, base: SOIL, colors: ['#8d8a66', '#6c7a48', '#a59c7c'], dust: '#a8a192', surface: 'soil' }),
      sea: openWater(land, SEA, { seed: SEED, deep: '#2b7f9e', shallow: '#62bfc2', depth: 0.34, only: (x, z) => sea(x, z) > -0.25 }),
      road: surfaceOf(t),
      quay: quay(),
      cliffs: instanced(rockGeometry(44, 3), rockMat(), [...Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 2; return { position: [ROCK[0] + Math.cos(a) * 1.5, 0.08, ROCK[1] + Math.sin(a) * 0.86], scale: [0.2, 0.22 + (i % 3) * 0.07, 0.17], rotation: [0, i * 2.1, 0], color: '#b3a68e' }; }), ...Array.from({ length: 20 }, (_, i) => ({ position: [3.12 - i * 0.012 - (i > 10 ? (i - 10) * 0.075 : 0), 0.08, -4.3 + i * 0.125 + (i > 10 ? (i - 10) * 0.05 : 0)], scale: 0.1 + (i % 4) * 0.02, rotation: [i, i * 2, 0], color: '#a99d86' }))].filter(({ position: [x, , z] }) => Math.hypot(x, z) < 5.55 && away(x, z) > half + 0.16)),
      kerbs: kerbsOf(t, { tight: 2.2, skip: [TUNNEL] }),
      city1: city(0),
      start: group(0, 0, 0, grid(t), gantry(t)),
      pits: pits(t, { side: 1, from: -0.1, to: 0.05, build: [-0.066, 0.012], floors: 2, gap: 0.125, deep: 0.13, wall: '#eeeae0' }),
      barriers: rails(t, [[0.03, 0.47, -(half + 0.032)], [0.055, 0.47, half + 0.032], [0.585, 0.9, -(half + 0.032)], [0.585, 0.76, half + 0.032], [0.82, 0.9, half + 0.032]], { high: 0.045, ok: (x, z) => away(x, z) > half + 0.018 }),
      tunnel: tunnel(),
      casino: casino(),
      city2: city(1),
      hotel: hotel(),
      palms: group(0, 0, 0, datePalms(palms, { seed: 12 }), trees(scatter(80, { seed: 113, radius: 5.45, size: [0.07, 0.12], y: (x, z) => land(x, z) - 0.01, ok: (x, z) => sea(x, z) < -0.2 && away(x, z) > half + 0.13 && away(x, z) < 2.6 }), { seed: 9, colors: ['#5c7a3a', '#4c6a32', '#708a48'] })),
      pool: pool(),
      stands: stands(t, [[0.985, -0.2, 0.9, 7, { roof: false, seat: '#c23a30' }], [0.03, -0.2, 0.6, 7, { roof: false, seat: '#3f6fa8' }], [0.735, 0.19, 0.42, 6, { roof: false, seat: '#c23a30' }], [0.69, 0.18, 0.5, 5, { roof: false, seat: '#3f6fa8' }]]),
      yachts: harbor(),
      palace: palace(),
      boards: boards(t, [[0.605, 0.625, -0.14], [0.66, 0.71, -0.135], [0.18, 0.21, -0.14], [0.07, 0.12, -0.14]]),
      screens: bigScreens(t, [[0.075, -0.28], [0.69, -0.24]]),
      cars: race(t, { size: 0.165, lap: 26, count: 10 }),
      fans: onlookers(t, [[0.265, -0.2, 22, 0.5], [0.3, 0.2, 18, 0.5], [0.385, 0.2, 18, 0.3], [0.9, 0.17, 18, 0.3], [0.66, 0.16, 16, 0.5], [0.1, -0.18, 20, 0.6]]),
      lamps: lampposts(ring.map((u, i) => { const p = t.at(u, (i % 2 ? 1 : -1) * (half + 0.055)); return [p.x, p.y - 0.03, p.z, 0.22]; }), lamp, { size: 0.65 }),
      complete: group(0, 0, 0, birds(8, [1.2, 2.3, 0.8], { color: '#f7f6f0', size: 0.4 }), fireworks([[0.6, 2.4, 1.5, '#ffd27a'], [1.9, 2.9, 0.6, '#ff8a7a'], [3.0, 2.5, -0.4, '#9fd0ff']]), flags(Array.from({ length: 10 }, (_, i) => { const p = t.at(0.01 + i * 0.0045, half + 0.05); return [p.x, p.y - 0.03, p.z, i % 2 ? '#f6f4ee' : '#d8342c']; }), 0.3)),
    });
  }

  tick(minutes, time, moving) {
    super.tick(minutes, time, moving);
    const night = ambience.night;
    light(lamp, night && minutes >= this.unlockedAt('lamps'), '#ffdf9f', 1);
    light(pane, night, '#ffc878', 0.75);
    light(cabin, night, '#ffdca0', 0.8);
    light(tunnelLamp, true, '#ffd890', night ? 1.5 : 0.9);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
    this.parts.yachts.position.y = Math.sin(time * 0.8) * 0.004;
  }
}
