// 南北アメリカの名所に共通の部品：起伏の細かい大地、衣のひだのある像、顔、リャマ、旗
import { THREE, beam, group, instanced, mat, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, lattice, leafMat, roundOutline, smooth } from './nature.js';
import { painted } from './scenery-kit.js';

// ---- 大地 ----
// 島いっぱいに広がる、目の細かい起伏（段々畑や、階段のような崖が彫れる）。
// edge：'soft' は島のふちで地面の高さに戻し、'cut' は切り口の崖を見せる
export function relief(heightAt, colorAt, { seed = 1, n = 200, surface = 'rock', edge = 'soft', base } = {}) {
  const around = roundOutline(seed);
  const radius = (a) => {
    const k = ((a / (Math.PI * 2) + 1) % 1) * around.length;
    const [i, t] = [Math.floor(k), k % 1];
    const [p, q] = [around[i % around.length], around[(i + 1) % around.length]];
    return Math.hypot(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
  };
  const pos = [];
  const spot = (p, q) => {
    // 正方形の格子を、島の丸い輪郭に合わせてゆがめる
    const [x, z] = [p * Math.sqrt(1 - (q * q) / 2), q * Math.sqrt(1 - (p * p) / 2)];
    const s = radius(Math.atan2(z, x)) * (edge === 'soft' ? 0.993 : 0.985);
    return [x * s, z * s, Math.hypot(x, z)];
  };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const [x, z, d] = spot((i / n) * 2 - 1, (j / n) * 2 - 1);
    const y = heightAt(x, z);
    pos.push(x, edge === 'soft' ? y + (0.05 - y) * smooth(0.93, 1, d) : y, z);
  }
  const index = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i;
    index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const parts = [geo];
  if (edge === 'cut') {
    const ring = [];
    for (let i = 0; i < n; i++) ring.push([(i / n) * 2 - 1, -1]);
    for (let i = 0; i < n; i++) ring.push([1, (i / n) * 2 - 1]);
    for (let i = 0; i < n; i++) ring.push([1 - (i / n) * 2, 1]);
    for (let i = 0; i < n; i++) ring.push([-1, 1 - (i / n) * 2]);
    const tops = ring.map(([p, q]) => spot(p, q)).map(([x, z]) => [x, heightAt(x, z), z]);
    const ROWS = 30;
    const rows = Array.from({ length: ROWS + 1 }, (_, j) => tops.map(([x, y, z]) => {
      const t = j / ROWS;
      const h = y + (0.02 - y) * t;
      const a = Math.atan2(z, x);
      const push = (fbm3(Math.cos(a) * 7, h * 1.3, Math.sin(a) * 7, 3) * 0.32 + fbm3(Math.cos(a) * 2, h * 5, Math.sin(a) * 2, 2) * 0.12) * smooth(0, 0.1, t) * smooth(0, 0.5, y);
      const s = 1 + (push - 0.02) / Math.hypot(x, z);
      return [x * s, h, z * s];
    }));
    parts.push(lattice(rows, null));
  }
  const whole = parts.length > 1 ? THREE.mergeGeometries(parts, false) : geo;
  const at = whole.attributes.position;
  const up = whole.attributes.normal;
  const colors = new Float32Array(at.count * 3);
  const c = new THREE.Color();
  const rim = base && base.map((v) => new THREE.Color(v));
  const mixed = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    colorAt(c, x, y, z, up.getY(i));
    if (rim) c.lerp(mixed.copy(rim[0]).lerp(rim[1], smooth(-0.25, 0.3, fbm3(x * 0.55, 8, z * 0.55, 4))), smooth(5.1, 5.75, Math.hypot(x, z)));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  whole.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return painted(whole, surface);
}
// 高さを段々にする。step：1段の高さ、sharp：段のふちの切り立ち具合
export const terrace = (h, step, sharp = 0.75) => {
  const k = Math.floor(h / step);
  return (k + smooth(sharp, 1, h / step - k)) * step;
};
// 点の並びをなめらかにつないだ線と、そこまでの距離
export function course(points, steps = 90) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(steps).map((p) => [p.x, p.z]);
  const away = (x, z) => {
    let best = 99;
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = [path[i], path[i + 1]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    }
    return best;
  };
  return { path, away };
}

// ---- 像 ----
// rows[j][i] = [x, y, z, 明るさ]。明るさ 0〜1 で dark から light へ塗る
export function skin(rows, [light, dark], { surface = 'plain', cap = false } = {}) {
  const geo = lattice(rows.map((row) => row.map(([x, y, z]) => [x, y, z])), cap ? rows.at(-1).reduce((s, p) => [s[0] + p[0] / rows[0].length, s[1] + p[1] / rows[0].length, s[2] + p[2] / rows[0].length], [0, 0, 0]) : null);
  const [a, b] = [light, dark].map((v) => new THREE.Color(v));
  const c = new THREE.Color();
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const n = rows[0].length;
  for (let i = 0; i < count; i++) {
    const p = rows[Math.min(rows.length - 1, Math.floor(i / n))][i % n];
    c.copy(b).lerp(a, p[3] ?? 1);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return painted(geo, surface);
}
const between = (profile, t) => {
  const k = Math.min(profile.length - 1.0001, t * (profile.length - 1));
  const i = Math.floor(k);
  const [p0, p1, p2, p3] = [profile[Math.max(0, i - 1)], profile[i], profile[i + 1], profile[Math.min(profile.length - 1, i + 2)]];
  const u = k - i;
  return p1.map((v, n) => 0.5 * (2 * v + (p2[n] - p0[n]) * u + (2 * p0[n] - 5 * v + 4 * p2[n] - p3[n]) * u * u + (3 * v - p0[n] - 3 * p2[n] + p3[n]) * u ** 3));
};
// 衣をまとった体。profile：下から [高さ, 横の半径, 前後の半径, まんなかの x, z]。
// fold(a, t)：ひだの波（-1〜1）、deep(t)：ひだの深さ
export function drape(profile, colors, { fold, deep, seg = 132, rows = 72 }) {
  return skin(Array.from({ length: rows + 1 }, (_, j) => {
    const t = 1 - j / rows;
    const [y, rx, rz, cx = 0, cz = 0] = between(profile.map((p) => [p[0], p[1], p[2], p[3] ?? 0, p[4] ?? 0]), t);
    return Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * Math.PI * 2;
      const f = fold(a, t);
      const k = 1 + f * deep(t);
      return [cx + Math.cos(a) * rx * k, y, cz + Math.sin(a) * rz * k, 0.42 + f * 0.58];
    });
  }), colors);
}
// 腕や袖。path：[x, y, z, 太さ, 平たさ]。ひだは腕を巻く
export function sleeve(path, colors, { folds = 5, deep = 0.09, seg = 40, rows = 34, seed = 1, along = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(rows, false);
  const out = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const p = curve.getPoint(t);
    const [r, flat = 1] = between(path.map((q) => [q[3], q[4] ?? 1]), t);
    out.push(Array.from({ length: seg }, (_, i) => {
      const a = -(i / seg) * Math.PI * 2;
      const f = Math.sin((along ? a * folds : t * folds * 6 + Math.sin(a + seed) * 1.6) + fbm3(Math.cos(a) + seed, t * 3, Math.sin(a), 2) * 3);
      const k = r * (1 + f * deep);
      const [u, v] = [Math.cos(a) * k, Math.sin(a) * k * flat];
      const [n, b] = [frames.normals[j], frames.binormals[j]];
      return [p.x + n.x * u + b.x * v, p.y + n.y * u + b.y * v, p.z + n.z * u + b.z * v, deep ? 0.6 + f * 0.4 : 0.85];
    }));
  }
  return skin(out, colors, { cap: true });
}
// 顔（+z を向く。高さ 2r ほど、まんなかが原点）。beard：ひげ、hair：髪のふくらみ
export function face(r, colors, { beard = 0, hair = 0.12 } = {}) {
  const bump = (u, v, a, b, wide, tall) => Math.exp(-(((u - a) / wide) ** 2) - ((v - b) / tall) ** 2);
  const [SEG, ROWS] = [72, 54];
  return skin(Array.from({ length: ROWS + 1 }, (_, j) => {
    const v = 1 - (j / ROWS) * 2; // 1：頭の上、-1：あごの下
    const ring = Math.sqrt(Math.max(0.0001, 1 - Math.abs(v) ** 2.3));
    return Array.from({ length: SEG }, (_, i) => {
      const a = (i / SEG) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const front = smooth(0.15, 0.6, s);
      const narrow = 1 - 0.3 * smooth(0.0, -1, v); // あごに向けて細く
      let d = 0;
      let shade = 0.8;
      if (s > 0) {
        d += bump(c, v, 0, -0.08, 0.1, 0.17) * 0.24 + bump(c, v, 0, 0.12, 0.07, 0.2) * 0.09; // 鼻
        d += bump(c, v, 0, 0.25, 0.42, 0.07) * 0.07; // 眉
        for (const e of [-0.3, 0.3]) {
          const eye = bump(c, v, e, 0.12, 0.13, 0.07);
          d -= eye * 0.1;
          shade -= eye * 0.55;
        }
        const lips = bump(c, v, 0, -0.4, 0.19, 0.035);
        d += lips * 0.045 + bump(c, v, 0, -0.52, 0.2, 0.03) * 0.03 - bump(c, v, 0, -0.455, 0.2, 0.02) * 0.045 + bump(c, v, 0, -0.78, 0.25, 0.16) * 0.08;
        shade -= bump(c, v, 0, -0.455, 0.2, 0.03) * 0.5;
        if (beard) {
          const b = smooth(-0.3, -0.62, v + Math.abs(c) * -0.35) * front;
          d += beard * b * (1 + Math.sin(c * 40 + v * 9) * 0.18);
          shade -= b * (0.22 + Math.sin(c * 40 + v * 9) * 0.16);
        }
      }
      // 髪：まんなかで分けて、うしろへ流れる
      const locks = Math.max(smooth(0.3, 0.1, s), smooth(0.42, 0.62, v + Math.abs(c) * 0.25)) * smooth(-1.05, -0.75, v);
      const wave = Math.sin(v * 26 + Math.sin(a * 3) * 2 + a * 4);
      d += locks * (hair + wave * 0.03);
      shade += locks * (wave * 0.25 - 0.22);
      const k = ring * narrow * (1 + d);
      return [c * k * r * 0.76, v * r, (s * k * 0.92 + (s > 0 ? d * 0.25 * front : 0)) * r, shade];
    });
  }), colors);
}

// ---- 動物 ----
// リャマ（+x を向く）。ribbon：耳と首の飾り
export function llama(s = 1, color = '#efe6d4', { ribbon = '#c8443a', low = false } = {}) {
  const g = group();
  const wool = mat(color, { surface: 'fur' });
  const leg = mat(color);
  const part = (material, x, y, z, a, b, c, turn = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 14, 10), material, x, y, z);
    m.scale.set(a, b, c);
    m.rotation.z = turn;
    g.add(m);
  };
  part(wool, 0, 0.185, 0, 0.115, 0.066, 0.058);
  part(wool, -0.06, 0.19, 0, 0.062, 0.066, 0.06);
  part(wool, 0.065, 0.19, 0, 0.055, 0.062, 0.054);
  part(wool, -0.123, 0.205, 0, 0.026, 0.03, 0.02, 0.6);
  const [hx, hy] = low ? [0.21, 0.13] : [0.135, 0.375];
  g.add(beam([0.085, 0.2, 0], [hx - 0.015, hy, 0], 0.043, wool, 0.028, 12));
  part(wool, hx, hy + 0.012, 0, 0.034, 0.03, 0.028);
  part(leg, hx + 0.036, hy + 0.002, 0, 0.028, 0.017, 0.017, -0.2);
  part(mat('#4c3b30'), hx + 0.06, hy, 0, 0.008, 0.009, 0.011);
  for (const z of [-1, 1]) {
    g.add(beam([hx - 0.012, hy + 0.03, z * 0.014], [hx - 0.006, hy + 0.078, z * 0.021], 0.009, leg, 0.002, 6));
    part(mat('#2c2420'), hx + 0.017, hy + 0.02, z * 0.024, 0.005, 0.006, 0.004);
    for (const x of [0.07, -0.075]) g.add(beam([x, 0.17, z * 0.03], [x, 0.075, z * 0.03], 0.025, wool, 0.014, 9), beam([x, 0.08, z * 0.03], [x, 0, z * 0.03], 0.0125, leg, 0.011, 7));
  }
  if (ribbon && !low) g.add(beam([0.112, 0.28, 0], [0.117, 0.297, 0], 0.037, mat(ribbon), 0.036, 12));
  g.scale.setScalar(s);
  return g;
}

// ---- 草木 ----
// 熱帯の森：もこもこの樹冠をすき間なく並べる。spots：[x, y, z, 大きさ]
export function canopy(spots, { colors = ['#3f6a2c', '#4d7a33', '#355c28', '#5b8839', '#2f5226'], seed = 3, leaves = 120 } = {}) {
  const r = rng(seed);
  return instanced(clumpGeometry('tree', Math.max(56, Math.min(90, leaves))), leafMat('tree'), spots.map(([x, y, z, s]) => ({ position: [x, y + s * 0.42, z], scale: [s * (0.75 + r() * 0.25), s * (0.62 + r() * 0.35), s * (0.75 + r() * 0.25)], rotation: [0, r() * 6, 0], color: colors[Math.floor(r() * colors.length)] })));
}

// ---- 旗 ----
// ポールではためく旗。paintAt(u, v) が色を返す（u：ポールから 0〜1、v：上から 0〜1）。tick で wave(旗, time) を呼ぶ
export function flag(w, h, paintAt, [nu, nv] = [20, 13]) {
  const geo = new THREE.PlaneGeometry(w, h, nu, nv).toNonIndexed();
  geo.translate(w / 2, 0, 0);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const u = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 / w;
    const v = 0.5 - (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 / h;
    c.set(paintAt((Math.floor(u * nu) + 0.5) / nu, (Math.floor(v * nv) + 0.5) / nv));
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }));
  m.userData = { noMerge: true, w, rest: pos.array.slice() };
  wave(m, 0);
  return m;
}
export function wave(m, time) {
  const pos = m.geometry.attributes.position;
  const { rest, w } = m.userData;
  for (let i = 0; i < pos.count; i++) {
    const u = rest[i * 3] / w;
    pos.setY(i, rest[i * 3 + 1] - u * u * w * 0.12);
    pos.setZ(i, Math.sin(u * 7 - time * 4 + rest[i * 3 + 1] * 4) * w * 0.07 * u);
  }
  pos.needsUpdate = true;
  m.geometry.computeVertexNormals();
}
export const stars = (u, v) => (v < 7 / 13 && u < 0.4 ? (Math.floor(u * 20) + Math.floor(v * 13)) % 2 ? '#e9ecf4' : '#2f4377' : Math.floor(v * 13) % 2 ? '#f3efe8' : '#b9323c');

// ---- 馬と乗り物 ----
// 馬・ラバ（+x を向く）。load：荷や鞍の色、low：草を食べている
export function horse(s = 1, color = '#7a4f34', { mane = '#2f231c', load, low = false } = {}) {
  const g = group();
  const [coat, dark] = [mat(color), mat(mane)];
  const part = (material, x, y, z, a, b, c, turn = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 14, 10), material, x, y, z);
    m.scale.set(a, b, c);
    m.rotation.z = turn;
    g.add(m);
  };
  part(coat, 0, 0.2, 0, 0.12, 0.056, 0.046);
  part(coat, -0.075, 0.205, 0, 0.056, 0.06, 0.047);
  part(coat, 0.075, 0.205, 0, 0.05, 0.058, 0.043);
  const [hx, hy] = low ? [0.2, 0.09] : [0.17, 0.315];
  g.add(beam([0.085, 0.215, 0], [hx, hy, 0], 0.041, coat, 0.023, 12), beam([0.07, 0.25, 0], [hx - 0.015, hy + (low ? 0.03 : 0.02), 0], 0.014, dark, 0.01, 6));
  part(coat, hx + 0.03, hy - (low ? 0.022 : 0.012), 0, 0.046, 0.021, 0.018, low ? -0.9 : -0.55);
  for (const z of [-1, 1]) {
    g.add(beam([hx - 0.004, hy + 0.012, z * 0.012], [hx - 0.006, hy + 0.044, z * 0.016], 0.007, coat, 0.002, 5));
    for (const x of [0.082, -0.088]) g.add(beam([x, 0.18, z * 0.026], [x - 0.004, 0.09, z * 0.026], 0.021, coat, 0.011, 8), beam([x - 0.004, 0.092, z * 0.026], [x, 0, z * 0.026], 0.0105, coat, 0.009, 7));
  }
  g.add(beam([-0.12, 0.23, 0], [-0.155, 0.1, 0], 0.013, dark, 0.007, 6));
  if (load) g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 14, 1, true, -1.9, 3.8).rotateX(Math.PI / 2).rotateY(Math.PI / 2), mat(load, { side: THREE.DoubleSide }), -0.005, 0.208, 0));
  g.scale.setScalar(s);
  return g;
}
// 線路。path：[[x, y, z], …]。枕木と2本のレール
export function railway(path, { gauge = 0.1, tie = '#5d4a38', closed = false } = {}) {
  const line = path.map((p) => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(line, closed);
  const n = Math.round(curve.getLength() / 0.09);
  const ties = [];
  const rails = [];
  const pts = curve.getSpacedPoints(n);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    dummy.position.copy(a);
    dummy.lookAt(b);
    const rotation = [dummy.rotation.x, dummy.rotation.y, dummy.rotation.z];
    ties.push({ position: [a.x, a.y + 0.006, a.z], rotation, scale: [gauge * 1.7, 0.014, 0.03] });
    const side = new THREE.Vector3(1, 0, 0).applyEuler(dummy.rotation);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    for (const s of [-0.5, 0.5]) rails.push({ position: [mid.x + side.x * gauge * s, mid.y + 0.02, mid.z + side.z * gauge * s], rotation, scale: [0.01, 0.014, a.distanceTo(b) * 1.04] });
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const g = group(0, 0, 0, instanced(box, mat(tie, { surface: 'wood' }), ties), instanced(box, mat('#8d8f90', { metalness: 0.6, roughness: 0.4 }), rails));
  return { track: g, curve };
}
// 線路や道にそって進める。t は 0〜1、車体は +x が前
const ahead = new THREE.Object3D();
export function follow(part, curve, t, back = false) {
  const u = Math.min(0.9999, Math.max(0, t));
  const p = curve.getPointAt(u);
  const d = curve.getTangentAt(u);
  if (back) d.negate();
  part.position.copy(p);
  ahead.rotation.set(0, Math.atan2(-d.z, d.x), Math.atan2(d.y, Math.hypot(d.x, d.z)), 'YXZ');
  part.quaternion.copy(ahead.quaternion);
}
// 客車。len：長さ、windows：窓の材質
export function carriage(color, glass, { len = 0.46, roof = '#d9d4c8', stripe = '#e8d9a8', h = 0.15 } = {}) {
  const g = group();
  const cube = (w, t, d, material, x, y, z) => g.add(mesh(new THREE.BoxGeometry(w, t, d), material, x, y, z));
  cube(len, h, 0.135, mat(color), 0, 0.055 + h / 2, 0);
  cube(len + 0.004, 0.012, 0.139, mat(stripe), 0, 0.055 + h * 0.36, 0);
  cube(len + 0.02, 0.022, 0.15, mat(roof), 0, 0.066 + h, 0);
  cube(len * 0.94, 0.03, 0.09, mat('#2f3336'), 0, 0.042, 0);
  const n = Math.round(len / 0.065) - 1;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) cube(0.042, h * 0.34, 0.004, glass, (i - (n - 1) / 2) * 0.063, 0.055 + h * 0.66, s * 0.069);
  for (const s of [-1, 1]) cube(0.004, h * 0.36, 0.09, glass, s * (len / 2 + 0.002), 0.055 + h * 0.66, 0);
  for (const x of [-len * 0.32, len * 0.32]) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 14).rotateX(Math.PI / 2), mat('#3a3d40'), x, 0.026, s * 0.052));
  return g;
}
// 蒸気機関車
export function locomotive(color = '#2f3436', trim = '#b9893c') {
  const g = group();
  const [body, gold, dark] = [mat(color), mat(trim, { metalness: 0.6, roughness: 0.35 }), mat('#23272a')];
  const cyl = (r, len, material, x, y, upright = false, r2 = r) => {
    const geo = new THREE.CylinderGeometry(r2, r, len, 18);
    if (!upright) geo.rotateZ(Math.PI / 2);
    g.add(mesh(geo, material, x, y, 0));
  };
  cyl(0.052, 0.27, body, 0.06, 0.128);
  cyl(0.054, 0.035, dark, 0.21, 0.128);
  for (const x of [-0.02, 0.08, 0.17]) cyl(0.0535, 0.008, gold, x, 0.128);
  cyl(0.015, 0.06, dark, 0.17, 0.2, true, 0.026);
  cyl(0.019, 0.03, gold, 0.075, 0.19, true, 0.014);
  cyl(0.013, 0.025, gold, 0.02, 0.188, true, 0.01);
  const cube = (w, h, d, material, x, y, z = 0) => g.add(mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z));
  cube(0.12, 0.13, 0.125, body, -0.135, 0.145);
  cube(0.15, 0.014, 0.145, mat('#8c3328'), -0.135, 0.217);
  for (const s of [-1, 1]) cube(0.05, 0.045, 0.004, mat('#cfd6d6'), -0.13, 0.17, s * 0.064);
  cube(0.4, 0.03, 0.09, dark, 0, 0.06);
  cube(0.045, 0.045, 0.1, mat('#8c3328'), 0.235, 0.045);
  for (const x of [-0.1, -0.02, 0.06]) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 18).rotateX(Math.PI / 2), mat('#8c3328'), x, 0.036, s * 0.055));
  for (const s of [-1, 1]) cube(0.2, 0.012, 0.008, gold, -0.01, 0.038, s * 0.066);
  for (const x of [0.13, 0.19]) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 14).rotateX(Math.PI / 2), dark, x, 0.02, s * 0.055));
  // 炭水車
  cube(0.17, 0.095, 0.12, body, -0.3, 0.115);
  cube(0.15, 0.02, 0.1, mat('#1b1d1f', { surface: 'rock' }), -0.3, 0.168);
  for (const x of [-0.35, -0.25]) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 14).rotateX(Math.PI / 2), dark, x, 0.026, s * 0.052));
  return g;
}
