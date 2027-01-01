// サーキットの組み立て：コースと地形、ピット、スタンド、スタートの門、走る車たち
import { THREE, StagedWorld, ambience, group, instanced, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, leafMat, smooth } from './nature.js';
import { box } from './monument-kit.js';
import { people, place, terrain, unit } from './scenery-kit.js';
import { glow, light, pack, raw } from './europe-kit.js';
import { CIRCUITS } from './circuits-data.js';
import { Course, band, barriers, cars, grandstand, gravel, kerbs, pace, roadway, setCar } from './circuit-kit.js';

export const redLamp = glow('#4a1512', 0.5);
export const screenGlow = glow('#1d2c44', 0.4);
export const garage = glow('#34383d', 0.5);
export const boxGlass = glow('#4a6475', 0.2);

// 高低差の折れ線 [[u, 高さm], …] を、なめらかな輪にする
function profile(list) {
  const n = list.length;
  const p = (i) => { const k = ((i % n) + n) % n; return [list[k][0] + Math.floor(i / n), list[k][1]]; };
  const tilt = (i) => { const [a, b] = [p(i - 1), p(i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  return (u) => {
    let i = -1;
    while (i < n - 1 && p(i + 1)[0] <= u) i++;
    const [[a, ya], [b, yb]] = [p(i), p(i + 1)];
    const [d, t] = [b - a, (u - a) / (b - a)];
    return (2 * t ** 3 - 3 * t * t + 1) * ya + (t ** 3 - 2 * t * t + t) * d * tilt(i) + (3 * t * t - 2 * t ** 3) * yb + (t ** 3 - t * t) * d * tilt(i + 1);
  };
}

// コースと、それに沿った地形を用意する
// heights：高低差。rise：1m の高さ。base：いちばん低い路面の高さ。bridge：[u0, u1] は橋なので、地形を合わせない
// shape(x, z, y, d)：コースから離れた所の地形を変える（y：まわりの路面からなだらかにつないだ高さ、d：コースまでの距離）
export function lay(id, { size = 4.85, half = 0.075, heights, rise, base = 0.24, bridge = [2, 2], lift = () => 0, shape = (x, z, y) => y, count = 720, flat = 0.2 }) {
  const data = CIRCUITS[id];
  const K = size / data.radius;
  const high = profile(heights);
  const low = Math.min(...heights.map(([, y]) => y));
  const course = new Course(data.points.map(([x, z]) => [x * K, z * K]), { count, height: (u) => base + (high(u) - low) * rise + lift(u) });
  const nodes = course.nodes.filter((_, i) => i % 2 === 0 && !(i / count > bridge[0] && i / count < bridge[1]));
  const N = 150;
  const S = 6.3;
  const grid = new Float32Array((N + 1) * (N + 1));
  const far = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const [x, z] = [(i / N) * 2 * S - S, (j / N) * 2 * S - S];
    let [sum, all, best, near] = [0, 0, 1e9, 0];
    for (const n of nodes) {
      const d2 = (n.x - x) ** 2 + (n.z - z) ** 2;
      const w = 1 / (d2 + 0.02) ** 2;
      sum += n.y * w;
      all += w;
      if (d2 < best) { best = d2; near = n.y; }
    }
    const d = Math.sqrt(best);
    far[j * (N + 1) + i] = d;
    const k = smooth(half + 0.06, half + 0.06 + flat, d);
    grid[j * (N + 1) + i] = (near - 0.04) * (1 - k) + shape(x, z, sum / all, d) * k;
  }
  const read = (table) => (x, z) => {
    const [fx, fz] = [x, z].map((v) => Math.max(0, Math.min(N - 0.001, ((v + S) / (2 * S)) * N)));
    const [i, j] = [Math.floor(fx), Math.floor(fz)];
    const [a, b] = [fx - i, fz - j];
    const q = (di, dj) => table[(j + dj) * (N + 1) + i + di];
    return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b;
  };
  const land = read(grid);
  const away = read(far);
  return { id, course, half, K, land, away, pit: data.pit, at: (u, side = 0) => course.at(u, side), map: (x, z) => [x * K, z * K] };
}

export function meadow(track, { seed, base, colors, dust = '#9a8d62', surface = 'grass' }) {
  const [a, b, c2, d] = [...colors, dust].map((c) => new THREE.Color(c));
  return terrain(track.land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.7, 1, z * 0.7, 4)));
    c.lerp(c2, smooth(0.05, 0.4, fbm3(x * 1.6, 6, z * 1.6, 3)) * 0.6);
    c.lerp(d, smooth(track.half + 0.14, track.half + 0.05, track.away(x, z)) * 0.55);
  }, { seed, base, surface, seg: 230, rings: 92 });
}

// 横の位置 side が、コースの別の所にかかるときは反対側にする
const clearSide = (track, u, side) => {
  const room = (v) => { const p = track.course.at(u, v); return track.away(p.x, p.z); };
  return room(side) < Math.abs(side) * 0.72 && room(-side) > room(side) ? -side : side;
};

// ---- 路面 ----
export const surfaceOf = (track, options) => roadway(track.course, track.half, options);
export const kerbsOf = (track, options) => kerbs(track.course, track.half, { tight: 1.3, wide: track.half * 0.5, block: track.half * 0.65, ...options });
export const gravelOf = (track, options) => gravel(track.course, track.half, { tight: 1.1, ground: track.land, ...options });
// スタートとゴールの市松もようと、スタート位置の白い枠
export function grid(track, { slots = 20, pitch = 0.085 } = {}) {
  const { course, half } = track;
  const [checks, boxes] = [[], []];
  const s = half / 5;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
    const p = course.at(((j - 1) * s) / course.length, (i - 4) * s * 1.05, 0.014);
    checks.push({ position: [p.x, p.y, p.z], rotation: [0, p.turn, 0], scale: [s, 0.004, s], color: (i + j) % 2 ? '#f4f3ee' : '#1b1c1e' });
  }
  for (let i = 0; i < slots; i++) {
    const back = -0.1 - i * pitch;
    const side = (i % 2 ? 1 : -1) * half * 0.42;
    for (const [dx, dz, w, l] of [[0, 0.03, half * 0.62, 0.006], [-half * 0.31, 0.01, 0.006, 0.045], [half * 0.31, 0.01, 0.006, 0.045]]) {
      const p = course.at((back + dz) / course.length, side + dx, 0.013);
      boxes.push({ position: [p.x, p.y, p.z], rotation: [0, p.turn, 0], scale: [w, 0.003, l] });
    }
  }
  return group(0, 0, 0, instanced(unit, mat('#fffefd'), checks), instanced(unit, mat('#eeeeea'), boxes));
}
// スタートの門：5つの赤い灯
export function gantry(track, u = 0.002, color = '#2b2f35') {
  const { course, half } = track;
  const p = course.at(u);
  const g = place(group(), p.x, p.y, p.z, p.turn);
  const w = half * 2 + 0.14;
  const metal = mat(color);
  const posts = [-1, 1].flatMap((s) => [{ position: [(s * w) / 2, 0.17, 0], scale: [0.026, 0.4, 0.026] }]);
  g.add(instanced(unit, metal, [...posts, { position: [0, 0.37, 0], scale: [w + 0.03, 0.07, 0.03] }]));
  const lamps = [];
  for (let i = 0; i < 5; i++) for (const y of [0.385, 0.358]) lamps.push({ position: [(i - 2) * 0.032, y, -0.018], rotation: [Math.PI / 2, 0, 0], scale: [0.0095, 0.006, 0.0095] });
  g.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 10), redLamp, lamps));
  return g;
}

// ---- ピット ----
// side：1 は進む向きの右。本線からなだらかに分かれ、また合流する
export function pits(track, { side = 1, from = track.pit[0] - 1, to = track.pit[1], build = [-0.03, 0.03], floors = 2, roof = '#c9cbca', wall = '#d8d9d6', gap = 0.16, deep = 0.24 } = {}) {
  const { course, half, land } = track;
  const g = group();
  const line = (u) => side * (half + gap) * Math.min(smooth(from, from + 0.022, u), smooth(to, to - 0.022, u));
  const U = (i) => i / course.count;
  g.add(band(course, (_, i) => line(U(i)) - 0.05, (_, i) => line(U(i)) + 0.05, 0.004, mat('#55575a', { surface: 'stone' }), { from, to, drop: 0.07 }));
  g.add(band(course, (_, i) => line(U(i)) - side * 0.05 - 0.004, (_, i) => line(U(i)) - side * 0.05 + 0.004, 0.012, mat('#eeeeea'), { from: from + 0.022, to: to - 0.022 }));
  const [u0, u1] = build;
  const long = (u1 - u0) * course.length;
  // 作業場の床と、本線との間の壁
  g.add(band(course, side > 0 ? half + gap + 0.05 : -(half + gap + 0.17 + deep), side > 0 ? half + gap + 0.17 + deep : -(half + gap + 0.05), 0.002, mat('#8b8d8e', { surface: 'stone' }), { from: u0 - 0.004, to: u1 + 0.004, drop: 0.12 }));
  const bays = Math.max(6, Math.round(long / 0.15));
  const [blocks, doors, glass, roofs, wallBits, frames, tyres] = [[], [], [], [], [], [], []];
  const H = 0.13;
  for (let i = 0; i < bays; i++) {
    const u = u0 + ((i + 0.5) / bays) * (u1 - u0);
    const w = (long / bays) * 1.02;
    const put = (list, off, y, sx, sy, sz, color) => {
      const p = course.at(u, side * (half + gap + off));
      list.push({ position: [p.x, p.y + y, p.z], rotation: [0, p.turn, 0], scale: [sx, sy, sz], ...(color ? { color } : {}) });
    };
    const face = 0.17;
    put(blocks, face + deep / 2, (H * floors) / 2, deep, H * floors, w);
    put(doors, face - 0.002, H * 0.4, 0.012, H * 0.74, w * 0.84);
    put(frames, face - 0.02, H * 0.94, 0.05, 0.02, w, ['#c9302c', '#2b5ea8', '#e2b63c', '#3c8a5c', '#d8733a', '#6a7278', '#35a3a0', '#7a3f8f', '#eeeeea', '#1f2a44'][i % 10]);
    for (let f = 1; f < floors; f++) put(glass, face - 0.002, H * (f + 0.52), 0.012, H * 0.56, w * 0.94);
    put(roofs, face + deep / 2 - 0.05, H * floors + 0.014, deep + 0.18, 0.022, w * 1.01);
    if (i % 3 === 1) put(blocks, face + deep * 0.6, H * floors + 0.04, deep * 0.3, 0.04, w * 0.5);
    put(wallBits, -gap + 0.045, 0.03, 0.012, 0.055, w);
    for (const t of [-0.3, 0.3]) {
      const p = course.at(u + (t * w) / course.length, side * (half + gap + 0.145));
      tyres.push({ position: [p.x, p.y + 0.014, p.z], scale: [0.013, 0.024, 0.013] });
    }
  }
  g.add(instanced(unit, mat(wall), blocks), instanced(unit, garage, doors), instanced(unit, mat('#fffdfc'), frames), instanced(unit, boxGlass, glass), instanced(unit, mat(roof), roofs), instanced(unit, mat('#f1f0ec'), wallBits), instanced(new THREE.CylinderGeometry(1, 1, 1, 8), mat('#232427'), tyres));
  const crew = [];
  const r = rng(61);
  for (let i = 0; i < 34; i++) {
    const p = course.at(u0 + r() * (u1 - u0), side * (half + gap + 0.08 + r() * 0.06));
    crew.push([p.x, p.y + 0.004, p.z, ['#c9302c', '#2b5ea8', '#e2b63c', '#3c8a5c', '#eeeeea', '#1f2a44'][Math.floor(r() * 6)]]);
  }
  g.add(people(crew, { s: 0.36 }));
  g.userData.land = land;
  return pack(g);
}

// ---- スタンドなど ----
// p からコースの u の所を向く角度
const facing = (track, u, p) => { const q = track.course.at(u); return Math.atan2(q.x - p.x, q.z - p.z); };
// list：[u, 横の位置（右が正）, 幅, 段, { 屋根など, turn }]。コースのほうを向けて置く
const SEATS = 0.58;
// スタンドの前列の中央と向き。コースの別の所にかかるときは、反対側や、もう少し外へずらす
function seatOf(track, [u, want, w, rows, { turn = 0 } = {}]) {
  const deep = rows * 0.058 * SEATS;
  let best = null;
  for (const grow of [0, 0.12, 0.24, 0.36]) for (const sign of [1, -1]) {
    const p = track.course.at(u, sign * (want + Math.sign(want) * grow));
    const face = facing(track, u, p) + turn;
    const [s, c] = [Math.sin(face), Math.cos(face)];
    let room = 9;
    for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) for (const b of [0, 0.5, 1]) room = Math.min(room, track.away(p.x + c * a * w - s * b * deep, p.z - s * a * w - c * b * deep));
    const seat = { x: p.x, y: p.y, z: p.z, face, deep, w, room };
    if (room > track.half + 0.07) return seat;
    if (!best || room > best.room) best = seat;
  }
  return best;
}
// スタンドが占める範囲（木を植えないため）。fields と同じ並び
export const standPlots = (track, list) => list.map((item) => {
  const { x, z, face, deep, w } = seatOf(track, item);
  return [x - (Math.sin(face) * deep) / 2, z - (Math.cos(face) * deep) / 2, w + 0.1, deep + 0.16, face];
});
export function stands(track, list) {
  const g = group();
  list.forEach((item, i) => {
    const [, , w, rows, { turn, ...options } = {}] = item;
    const seat = seatOf(track, item);
    const s = grandstand(w / SEATS, rows, { seed: i + 3, ...options });
    s.scale.setScalar(SEATS);
    s.rotation.y = seat.face;
    s.position.set(seat.x, Math.max(track.land(seat.x, seat.z), seat.y - 0.04), seat.z);
    g.add(s);
  });
  return pack(g);
}
// 大型画面。list：[u, 横の位置]
export function bigScreens(track, list) {
  const [frames, faces] = [[], []];
  for (const [u, want] of list) {
    const side = clearSide(track, u, want);
    const p = track.course.at(u, side);
    const y = track.land(p.x, p.z);
    const turn = facing(track, u, p);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    frames.push({ position: [p.x, y + 0.34, p.z], rotation: [0, turn, 0], scale: [0.42, 0.25, 0.03] });
    for (const k of [-0.15, 0.15]) frames.push({ position: [p.x + c * k, y + 0.12, p.z - s * k], rotation: [0, turn, 0], scale: [0.02, 0.26, 0.02] });
    faces.push({ position: [p.x + s * 0.018, y + 0.34, p.z + c * 0.018], rotation: [0, turn, 0], scale: [0.39, 0.22, 0.006] });
  }
  return group(0, 0, 0, instanced(unit, mat('#2c3036'), frames), instanced(unit, screenGlow, faces));
}
// コースぞいの広告のような色板（文字はなし）。ranges：[はじめ, おわり, 横の位置]
export function boards(track, ranges, colors = ['#c9302c', '#f1efe9', '#2b5ea8', '#e2b63c', '#1f2a44', '#3c8a5c']) {
  const list = [];
  for (const [from, to, side] of ranges) {
    const n = Math.round(((to - from) * track.course.length) / 0.19);
    for (let i = 0; i < n; i++) {
      const p = track.course.at(from + ((i + 0.5) / n) * (to - from), side);
      list.push({ position: [p.x, Math.max(track.land(p.x, p.z), p.y - 0.04) + 0.035, p.z], rotation: [0, p.turn, 0], scale: [0.01, 0.05, 0.18], color: colors[Math.floor(i / 2) % colors.length] });
    }
  }
  return instanced(unit, mat('#fffcfd'), list);
}
export const rails = (track, ranges, options) => barriers(track.course, ranges, { ground: track.land, ok: (x, z, side) => track.away(x, z) > Math.abs(side) * 0.8, ...options });
// 立ち見の人たち。list：[u, 横の位置, 人数, 広がり]
export function onlookers(track, list, seed = 5) {
  const r = rng(seed);
  const wear = ['#d8342c', '#f4f2ea', '#f08a24', '#27509c', '#2c2f36', '#37a59a', '#e2b63c'];
  const all = list.flatMap(([u, want, n, wide]) => [[u, clearSide(track, u, want), n, wide]]).flatMap(([u, side, n, wide]) => Array.from({ length: n }, () => {
    const p = track.course.at(u + ((r() - 0.5) * wide) / track.course.length, side + Math.sign(side) * r() * 0.16);
    return [p.x, track.land(p.x, p.z), p.z, wear[Math.floor(r() * 7)]];
  }));
  return people(all, { s: 0.34 });
}
// 旗。list：[x, y, z, 色]
export function flags(list, high = 0.42) {
  const cloth = new THREE.PlaneGeometry(1, 1, 6, 1);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) + 0.5) * 5) * 0.12 * (pos.getX(i) + 0.5));
  cloth.computeVertexNormals();
  return group(
    0, 0, 0,
    instanced(unit, mat('#d9dadb'), list.map(([x, y, z]) => ({ position: [x, y + high / 2, z], scale: [0.009, high, 0.009] }))),
    instanced(cloth, mat('#fffbfd', { side: THREE.DoubleSide }), list.map(([x, y, z, color], i) => ({ position: [x + 0.068, y + high - 0.045, z], rotation: [0, Math.sin(i) * 0.3, 0], scale: [0.13, 0.08, 0.13], color }))),
  );
}

// まわりの畑や駐車場。list：[x, z, 幅, 奥行き, 向き, 色, 畝の色, 畝の数]。地面にそわせる
export function fields(track, list) {
  const g = group();
  const rows = [];
  for (const [x, z, w, d, turn, color, ridge, n = 0, surface = 'soil'] of list) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (u, v, up) => { const [px, pz] = [x + u * c + v * s, z - u * s + v * c]; return [px, track.land(px, pz) + up, pz]; };
    const pos = [];
    const [nu, nv] = [Math.ceil(w / 0.12), Math.ceil(d / 0.12)];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const p = (a, b) => at((a / nu - 0.5) * w, (b / nv - 0.5) * d, 0.02);
      const [a, b, e, f] = [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)];
      pos.push(...a, ...b, ...e, ...a, ...e, ...f);
    }
    g.add(raw(pos, mat(color, { surface })));
    for (let k = 0; k < n; k++) for (let i = 0, m = Math.ceil(w / 0.16); i < m; i++) {
      const v = ((k + 0.5) / n - 0.5) * d;
      const [p, q] = [at((i / m - 0.5) * w, v, 0.03), at(((i + 1) / m - 0.5) * w, v, 0.03)];
      rows.push({ position: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], rotation: [0, turn, Math.atan2(q[1] - p[1], w / m)], scale: [(w / m) * 1.04, 0.028, (d / n) * 0.5], color: ridge });
    }
  }
  if (rows.length) g.add(instanced(unit, mat('#fffbfc', { surface: 'grass' }), rows));
  return g;
}
// 駐車場の車。fields と同じ並び
export function parked(track, list, seed = 9) {
  const r = rng(seed);
  const [bodies, tops] = [[], []];
  for (const [x, z, w, d, turn] of list) for (let v = -d / 2 + 0.08; v < d / 2 - 0.04; v += 0.17) for (let u = -w / 2 + 0.05; u < w / 2 - 0.02; u += 0.062) {
    if (r() > 0.8) continue;
    const [px, pz] = [x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)];
    const y = track.land(px, pz) + 0.022;
    const color = ['#e9e8e4', '#33373c', '#9a9fa3', '#a33a34', '#3a5f92', '#e9e8e4', '#5d6266'][Math.floor(r() * 7)];
    bodies.push({ position: [px, y + 0.014, pz], rotation: [0, turn, 0], scale: [0.036, 0.018, 0.084], color });
    tops.push({ position: [px, y + 0.028, pz], rotation: [0, turn, 0], scale: [0.031, 0.014, 0.044] });
  }
  const g = group(0, 0, 0, instanced(unit, mat('#fffcfe', { roughness: 0.4 }), bodies), instanced(unit, mat('#3b444c', { roughness: 0.3 }), tops));
  return g;
}

// ---- 走る車 ----
const LIVERY = [['#c8221e', '#f2c12e'], ['#f08a1c', '#1d5fb8'], ['#22366e', '#e2482e'], ['#a9b0b4', '#35b0a8'], ['#0f5a4c', '#d8e84a'], ['#eceae4', '#c4302a'], ['#2f78c8', '#f4f2ea'], ['#26282c', '#e8364a'], ['#d9488a', '#3a62b8'], ['#3aa65a', '#f4f2ea']];
export function race(track, { count = 10, size = 0.19, lap = 30 } = {}) {
  const im = cars(Array.from({ length: count }, (_, i) => LIVERY[i % LIVERY.length]));
  Object.assign(im.userData, { track, size, run: pace(track.course, { lap }), count });
  drive(im, 0);
  return im;
}
export function drive(im, time) {
  const { track, size, run, count } = im.userData;
  const { course, half } = track;
  for (let i = 0; i < count; i++) {
    const t = time + 4 - i * 0.62 - (i > 5 ? 2.4 : 0) + Math.sin(time * 0.11 + i * 1.9) * 0.22;
    const u = run(t);
    const p = course.at(u);
    // 曲がり角では内側へ寄り、直線では左右に分かれる
    const line = Math.max(-0.45, Math.min(0.45, p.bend * 0.16)) * half + Math.sin(i * 2.4 + time * 0.17) * half * 0.22;
    const q = course.at(u, line, 0.013);
    setCar(im, i, q.x, q.y, q.z, q.turn, size, q.pitch);
  }
  im.instanceMatrix.needsUpdate = true;
}

// サーキットのワールドに共通の動き：車が走り、夜は明かりがつく
export class CircuitWorld extends StagedWorld {
  tick(minutes, time) {
    if (this.parts.cars && minutes >= this.unlockedAt('cars')) drive(this.parts.cars, time);
    const on = ambience.night;
    light(redLamp, minutes >= this.unlockedAt('cars') || on, '#ff2a1e', 1.2);
    light(screenGlow, true, on ? '#5f96d8' : '#31598c', 0.8);
    light(garage, on, '#ffe2b0', 0.9);
    light(boxGlass, on, '#ffd08a', 0.8);
  }
}

// 畑や駐車場（fields と同じ並び）の上かどうか
export const onPlots = (plots) => (x, z) => plots.some(([a, b, w, d, t]) => {
  const [u, v] = [(x - a) * Math.cos(t) - (z - b) * Math.sin(t), (x - a) * Math.sin(t) + (z - b) * Math.cos(t)];
  return Math.abs(u) < w / 2 + 0.08 && Math.abs(v) < d / 2 + 0.08;
});
// 生け垣。fields の区画を低い木で囲む
export function hedges(track, plots, { seed = 5, size = 0.055 } = {}) {
  const r = rng(seed);
  const list = [];
  for (const [x, z, w, d, t] of plots) {
    const [hw, hd] = [w / 2 + 0.05, d / 2 + 0.05];
    for (const [a, b, c, e] of [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]]) {
      const n = Math.round(Math.hypot(c - a, e - b) / (size * 1.5));
      for (let i = 0; i < n; i++) {
        const [u, v] = [a + ((c - a) * i) / n, b + ((e - b) * i) / n];
        const [px, pz] = [x + u * Math.cos(t) + v * Math.sin(t), z - u * Math.sin(t) + v * Math.cos(t)];
        if (track.away(px, pz) < track.half + 0.12 || Math.hypot(px, pz) > 5.6) continue;
        list.push({ position: [px, track.land(px, pz) + size * 0.5, pz], rotation: [0, r() * 6, 0], scale: [size * 1.15, size * (0.8 + r() * 0.5), size * 1.15], color: ['#4d6c30', '#5b7a38', '#44622c'][Math.floor(r() * 3)] });
      }
    }
  }
  return instanced(clumpGeometry('leaf', 18), leafMat('leaf'), list);
}
// キャンプ場のテント。list：[x, z, 広がり, 数]
export function camp(track, list, seed = 21) {
  const r = rng(seed);
  const [tents, domes] = [[], []];
  for (const [x, z, wide, n] of list) for (let i = 0; i < n; i++) {
    const [px, pz] = [x + (r() - 0.5) * wide * 2, z + (r() - 0.5) * wide * 1.3];
    if (track.away(px, pz) < track.half + 0.25 || Math.hypot(px, pz) > 5.5) continue;
    const color = ['#d8653a', '#3f7fb0', '#e2c04a', '#4f9a6a', '#e9e6dc', '#b8484a', '#7a6ab0'][Math.floor(r() * 7)];
    const s = 0.045 + r() * 0.02;
    (i % 3 ? domes : tents).push({ position: [px, track.land(px, pz) + (i % 3 ? 0 : s * 0.5), pz], rotation: [0, r() * 6, 0], scale: i % 3 ? [s, s * 0.8, s * 1.25] : [s * 1.3, s, s * 1.3], color });
  }
  return group(0, 0, 0, instanced(new THREE.ConeGeometry(1, 1, 4), mat('#fffefa'), tents), instanced(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fffefb'), domes));
}
// 工場や倉庫。list：[x, z, 幅, 奥行き, 高さ, 向き, 屋根の色]
export function works(track, list) {
  const { land } = track;
  const g = group();
  for (const [x, z, w, d, h, t, roof] of list) {
    const low = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => land(x + (a * w * Math.cos(t)) / 2 + (b * d * Math.sin(t)) / 2, z - (a * w * Math.sin(t)) / 2 + (b * d * Math.cos(t)) / 2))));
    const f = place(group(), x, low - 0.02, z, t);
    f.add(box(w, h, d, mat('#d5d9da'), 0, 0, 0), box(w + 0.02, 0.02, d + 0.02, mat(roof), 0, h, 0));
    const bits = [];
    for (let i = 0, n = Math.round(d / 0.12); i < n; i++) bits.push({ position: [0, h + 0.026, ((i + 0.5) / n - 0.5) * d], scale: [w * 0.9, 0.014, 0.022], color: '#c3c9cc' });
    for (let i = 0, n = Math.round(w / 0.16); i < n; i++) bits.push({ position: [((i + 0.5) / n - 0.5) * w, h * 0.36, d / 2 + 0.004], scale: [0.09, h * 0.58, 0.012], color: i % 3 ? '#8b969c' : '#5f7f9c' });
    bits.push({ position: [0, h * 0.86, 0], scale: [w + 0.006, h * 0.1, d + 0.006], color: '#6f93ad' });
    f.add(instanced(unit, mat('#fffcfc'), bits));
    g.add(f);
  }
  return g;
}
