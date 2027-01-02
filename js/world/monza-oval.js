// モンツァの旧コース：1955年の高速オーバル。すり鉢のようにせり上がるコンクリートのバンクと、それをささえる骨組み
import { THREE, group, instanced, mat, rng } from './kit.js';
import { fbm3, leafMat, clumpGeometry, smooth } from './nature.js';
import { unit } from './scenery-kit.js';
import { lattice3, pack, raw } from './europe-kit.js';
import { CIRCUITS } from './circuits-data.js';

const WIDE = 0.17; // 幅
const HIGH = 0.145; // バンクのいちばん高い所（いちばん急な所は約38度）
const COLS = 6;
const N = 440;
export const CROSS = 0.2805; // 今のコースをまたぐ所

// 中心線に沿った点。side は右（内側）が正
export function ovalLine(track) {
  const pts = CIRCUITS.monza.oval.map(([x, z]) => track.map(x, z)).map(([x, z]) => new THREE.Vector3(x, 0, z));
  const fine = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(N);
  // 幅を実物より広くしているので、そのままだと今のコースと重なる。最初のシケインの横は内側へ、パラボリカの先は外側へ少しよける
  const near = (x, z, from, to) => {
    let best = { d: 9 };
    for (let u = from; u < to; u += 0.0005) { const c = track.at(u); const d = Math.hypot(c.x - x, c.z - z); if (d < best.d) best = { d, c, s: (z - c.z) * Math.sin(c.turn) - (x - c.x) * Math.cos(c.turn) }; }
    return best;
  };
  const dodge = fine.map((p, i) => {
    const [u, a, b] = [i / N, fine[Math.max(0, i - 1)], fine[Math.min(N, i + 1)]];
    const k = u < 0.5 ? 0.1 * smooth(0.05, 0.105, u) * smooth(0.2, 0.135, u) : -0.05 * smooth(0.82, 0.89, u) * smooth(0.965, 0.92, u);
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    return [(-(b.z - a.z) / d) * k, ((b.x - a.x) / d) * k];
  });
  fine.forEach((p, i) => { p.x += dodge[i][0]; p.z += dodge[i][1]; });
  const nodes = fine.map((p, i) => {
    const [a, b] = [fine[Math.max(0, i - 1)], fine[Math.min(N, i + 1)]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: p.x, z: p.z, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d };
  });
  // 南北のカーブだけがせり上がり、直線では平ら
  const bank = (u) => Math.max(smooth(0.035, 0.12, u) * smooth(0.4, 0.325, u), smooth(0.645, 0.73, u) * smooth(0.955, 0.885, u));
  // 地面をなめらかにしてから、今のコースの上だけ持ち上げる
  const under = nodes.map(({ x, z, tx, tz }) => Math.max(...[-0.5, 0, 0.5].map((s) => track.land(x - tz * WIDE * s, z + tx * WIDE * s))));
  nodes.forEach((n, i) => {
    let [sum, all] = [0, 0];
    for (let k = -12; k <= 12; k++) { const j = Math.max(0, Math.min(N, i + k)); const w = 13 - Math.abs(k); sum += under[j] * w; all += w; }
    const u = i / N;
    n.u = u;
    n.bank = bank(u);
    n.y = Math.max(sum / all, under[i] - 0.015) + 0.035 + 0.25 * smooth(CROSS - 0.1, CROSS - 0.018, u) * smooth(CROSS + 0.1, CROSS + 0.018, u);
  });
  // 合流する所は、今のコースのふちで切りそろえ、路面の高さもそろえる。離れた所では、あいだに草地を残す
  for (const n of nodes) {
    [n.right, n.left] = [WIDE / 2, WIDE / 2];
    const north = n.u < 0.18;
    if (!north && n.u < 0.84) continue;
    const { d, c, s } = near(n.x, n.z, north ? 0.04 : 0.86, north ? 0.18 : 0.99);
    const room = ((north ? s : -s) < 0 ? -d : d) - track.half + 0.006 - 0.05 * (north ? smooth(0.045, 0.1, n.u) : smooth(0.95, 0.9, n.u));
    n[north ? 'left' : 'right'] = Math.min(WIDE / 2, room);
    const k = north ? smooth(0.085, 0.045, n.u) : smooth(0.915, 0.955, n.u);
    if (d < 0.5) n.y += (c.y - 0.003 - n.y) * k;
  }
  // t：内側の端が 0、外側の端が 1
  const at = (f, t, up = 0) => {
    const i = Math.max(0, Math.min(N - 1, Math.floor(f * N)));
    const k = f * N - i;
    const [a, b] = [nodes[i], nodes[i + 1]];
    const m = (p) => a[p] + (b[p] - a[p]) * k;
    const [tx, tz, s] = [m('tx'), m('tz'), m('right') - (m('right') + m('left')) * t];
    const slope = m('bank') * HIGH * 1.9 * t ** 0.9 / WIDE;
    return { x: m('x') - tz * s, y: m('y') + m('bank') * HIGH * t ** 1.9 + up, z: m('z') + tx * s, turn: Math.atan2(tx, tz), roll: Math.atan(slope), pitch: -Math.atan(((b.y - a.y) * N) / length) };
  };
  const length = nodes.slice(1).reduce((s, n, i) => s + Math.hypot(n.x - nodes[i].x, n.z - nodes[i].z), 0);
  const gap = (x, z) => { let best = 99; for (let i = 0; i <= N; i += 3) best = Math.min(best, (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2); return Math.sqrt(best); };
  return { nodes, at, length, gap };
}

// 路面：古びたコンクリート。継ぎ目、しみ、こけ
export function ovalRoad(oval) {
  const [pos, col] = [[], []];
  const [a, b, c, moss] = ['#a7a59c', '#8b8a83', '#74736d', '#77804f'].map((h) => new THREE.Color(h));
  const shade = new THREE.Color();
  const push = (p, t) => {
    pos.push(p.x, p.y, p.z);
    shade.copy(a).lerp(b, smooth(-0.15, 0.25, fbm3(p.x * 2.6, 3, p.z * 2.6, 3)));
    shade.lerp(c, smooth(0.1, 0.4, fbm3(p.x * 9, 8, p.z * 9, 2)) * 0.6);
    shade.lerp(moss, (smooth(0.14, 0.0, t) + smooth(0.9, 1, t) * 0.5) * 0.55);
    col.push(shade.r, shade.g, shade.b);
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < COLS; j++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([m, n]) => [oval.at(m / N, n / COLS), n / COLS]);
    for (const k of [0, 1, 2, 0, 2, 3]) push(...q[k]);
  }
  const road = raw(pos, mat('#fffefa', { surface: 'stone', vertexColors: true, side: THREE.DoubleSide }));
  road.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  road.userData.noMerge = true;
  // 継ぎ目と、走る帯を分ける線
  const lines = [];
  const strip = (f0, f1, t0, t1) => {
    const [p, q, r, s] = [oval.at(f0, t0, 0.005), oval.at(f1, t0, 0.005), oval.at(f1, t1, 0.005), oval.at(f0, t1, 0.005)];
    for (const v of [p, q, r, p, r, s]) lines.push(v.x, v.y, v.z);
  };
  const dark = [];
  for (let i = 6; i < N - 8; i += 3) for (let j = 0; j < COLS; j++) {
    const [f0, f1] = [i / N, i / N + 0.00022];
    const [p, q, r, s] = [oval.at(f0, j / COLS, 0.004), oval.at(f1, j / COLS, 0.004), oval.at(f1, (j + 1) / COLS, 0.004), oval.at(f0, (j + 1) / COLS, 0.004)];
    for (const v of [p, q, r, p, r, s]) dark.push(v.x, v.y, v.z);
  }
  for (let i = 10; i < N - 12; i++) {
    strip(i / N, (i + 1) / N, 0.035, 0.06);
    if (i % 3 === 0) for (const t of [1 / 3, 2 / 3]) strip(i / N, (i + 1) / N, t - 0.011, t + 0.011);
  }
  return group(0, 0, 0, road, raw(lines, mat('#d9d7cb', { side: THREE.DoubleSide })), raw(dark, mat('#5e5d57', { side: THREE.DoubleSide })));
}
// 外側をささえるコンクリートの骨組みと、ふちのガードレール、またぐ所の橋台
export function ovalFrame(oval, track) {
  const plates = [];
  const rods = [];
  const rails = [];
  const weeds = [];
  const r = rng(77);
  const { land, away, half } = track;
  const clear = (n, out = 0.06) => away(n.x, n.z) > half + out + 0.09;
  const rib = (f) => {
    const [inner, outer] = [oval.at(f, 0), oval.at(f, 1)];
    if (away(outer.x, outer.z) < half + 0.045 || away(inner.x, inner.z) < half + 0.045) return;
    for (let j = 0; j < COLS; j++) {
      const [a, b] = [oval.at(f, j / COLS, -0.012), oval.at(f, (j + 1) / COLS, -0.012)];
      const [c, d] = [Math.min(a.y, land(a.x, a.z) - 0.02), Math.min(b.y, land(b.x, b.z) - 0.02)];
      plates.push(a.x, a.y, a.z, b.x, b.y, b.z, b.x, d, b.z, a.x, a.y, a.z, b.x, d, b.z, a.x, c, a.z);
    }
  };
  for (let i = 8; i < N - 8; i += 2) {
    const n = oval.nodes[i];
    const over = Math.abs(n.u - CROSS) < 0.1;
    if (n.bank > 0.06 || over) {
      rib(n.u);
      const top = oval.at(n.u, 1);
      const foot = land(top.x, top.z) - 0.03;
      if (clear(top, 0) && top.y - foot > 0.06) {
        rods.push([[top.x, foot, top.z], [top.x, top.y - 0.01, top.z], 0.016]);
        const q = oval.at(Math.min(1, n.u + 2 / N), 1);
        if (away(q.x, q.z) > half + 0.09) for (const k of [0.33, 0.7]) rods.push([[top.x, foot + (top.y - foot) * k, top.z], [q.x, land(q.x, q.z) - 0.03 + (q.y - land(q.x, q.z) + 0.03) * k, q.z], 0.01]);
      }
    }
  }
  // 床板のふち
  const edge = [];
  for (let i = 4; i < N - 4; i++) for (const t of [0, 1]) {
    const [a, b] = [oval.at(i / N, t), oval.at((i + 1) / N, t)];
    edge.push(a.x, a.y, a.z, b.x, b.y, b.z, b.x, b.y - 0.028, b.z, a.x, a.y, a.z, b.x, b.y - 0.028, b.z, a.x, a.y - 0.028, a.z);
  }
  // 橋の所は裏にも板を張る
  for (let i = Math.round((CROSS - 0.03) * N); i < (CROSS + 0.03) * N; i++) for (let j = 0; j < COLS; j++) {
    const [a, b, c, d] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([m, n]) => oval.at(m / N, n / COLS, -0.028));
    edge.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
  }
  for (let i = 14; i < N - 14; i += 2) {
    const [a, b] = [oval.at(i / N, 1), oval.at((i + 2) / N, 1)];
    if (away(a.x, a.z) < half + 0.03 && Math.abs(i / N - CROSS) > 0.05) continue;
    rods.push([[a.x, a.y - 0.01, a.z], [a.x, a.y + 0.045, a.z], 0.007]);
    for (const k of [0.022, 0.04]) rails.push([[a.x, a.y + k, a.z], [b.x, b.y + k, b.z], 0.007]);
  }
  for (let i = 0; i < 260; i++) {
    const p = oval.at(0.04 + r() * 0.9, r() > 0.45 ? -0.02 - r() * 0.03 : 1.03);
    if (away(p.x, p.z) < half + 0.1) continue;
    weeds.push({ position: [p.x, land(p.x, p.z) + 0.01, p.z], scale: 0.022 + r() * 0.03, rotation: [0, r() * 6, 0], color: ['#6f8440', '#5a7434', '#879350'][Math.floor(r() * 3)] });
  }
  const concrete = mat('#99978e', { surface: 'stone', side: THREE.DoubleSide });
  return pack(group(0, 0, 0, raw(plates, concrete), raw(edge, concrete), lattice3(rods, mat('#8f8d85', { surface: 'stone' })), lattice3(rails, mat('#a8a49a', { roughness: 0.6 })), instanced(clumpGeometry('leaf', 14), leafMat('leaf'), weeds)));
}

// ---- 1950年代のレースカー ----
// 葉巻のような車体に、むき出しの細いタイヤ。長さ 1、前が +z
const COLORS = ['#a8231e', '#c9ced0', '#a8231e', '#2f5b45', '#27509c'];
export function classics(oval, { size = 0.125 } = {}) {
  const ball = (w, h, l, y, z) => new THREE.SphereGeometry(1, 14, 10).scale(w, h, l).translate(0, y, z);
  const body = THREE.mergeGeometries([ball(0.1, 0.085, 0.47, 0.12, 0), ball(0.075, 0.075, 0.2, 0.17, -0.24)], false);
  const wheel = (s, z) => new THREE.CylinderGeometry(0.088, 0.088, 0.04, 14).rotateZ(Math.PI / 2).translate(s * 0.17, 0.088, z);
  const axle = (z) => new THREE.BoxGeometry(0.32, 0.014, 0.016).translate(0, 0.095, z);
  const black = THREE.mergeGeometries([wheel(1, 0.28), wheel(-1, 0.28), wheel(1, -0.27), wheel(-1, -0.27), ball(0.05, 0.03, 0.075, 0.19, -0.06)], false);
  const im = instanced(body, mat('#fffdfa', { roughness: 0.26 }), COLORS.map((color) => ({ color })));
  for (const [geo, m] of [[black, mat('#232326', { roughness: 0.7 })], [THREE.mergeGeometries([axle(0.28), axle(-0.27), axle(-0.27)], false), mat('#9ba0a3', { roughness: 0.4 })], [ball(0.034, 0.036, 0.036, 0.245, -0.09), mat('#efe9da', { roughness: 0.4 })]]) {
    const part = instanced(geo, m, COLORS.map(() => ({})));
    part.instanceMatrix = im.instanceMatrix;
    part.castShadow = false;
    part.frustumCulled = false;
    im.add(part);
  }
  im.frustumCulled = false;
  im.userData = { oval, size };
  parade(im, 0);
  return im;
}
const spot = new THREE.Object3D();
// 旧コースだけを走る。合流する所では小さくして、次の周へつなぐ
export function parade(im, time) {
  const { oval, size } = im.userData;
  for (let i = 0; i < COLORS.length; i++) {
    const f = (((time / 30 - i * 0.05 - (i > 2 ? 0.07 : 0)) % 1) + 1) % 1;
    const p = oval.at(Math.min(0.9999, f), 0.52 + Math.sin(i * 2.3 + time * 0.1) * 0.16, 0.006);
    const show = smooth(0.006, 0.03, f) * smooth(0.985, 0.955, f);
    spot.position.set(p.x, p.y, p.z);
    spot.rotation.set(p.pitch, p.turn, p.roll, 'YXZ');
    spot.scale.setScalar(Math.max(0.0001, size * show));
    spot.updateMatrix();
    im.setMatrixAt(i, spot.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
}
