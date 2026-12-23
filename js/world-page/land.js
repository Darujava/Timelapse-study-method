// Terra の陸地：名所をのせる1つの島（丘・砂浜・崖・林・道）
import { THREE, group, instanced, mat, mesh, rng } from '../world/kit.js';
import { cliff, clumpGeometry, fbm3, grass, groundMat, leafMat, outward, peak, shoreRocks, smooth } from '../world/nature.js';
import { shoreline } from './water.js';
import { TERRAIN } from './layout.js';

const AROUND = 320; // 1周の分割
const BEACH = 5; // 砂浜が海へのびる長さ
const SEED = 5;
const TAU = Math.PI * 2;

const angleGap = (a, b) => Math.abs(((((a - b) % TAU) + TAU * 1.5) % TAU) - Math.PI);

// 点から多角形の縁までの距離（中なら負）
function edgeDistance(points, x, z) {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[j];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) inside = !inside;
  }
  return inside ? -best : best;
}

// sites：[{ world, x, z, reach, outline（中心から見た輪郭）, coastal }]
export function buildLand({ radius, sites }) {
  const root = group();
  const outline = Array.from({ length: AROUND }, (_, i) => {
    const a = (i / AROUND) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const d = radius(a) * (1 + Math.max(-0.02, fbm3(c * 1.5 + SEED, s * 1.5, SEED, 5) * 0.2));
    return [c * d, s * d];
  });
  const rim = outline.map(([x, z]) => Math.hypot(x, z));
  const rimAt = (a) => {
    const k = ((((a / TAU) % 1) + 1) % 1) * AROUND;
    const i = Math.floor(k);
    return rim[i % AROUND] * (1 - (k - i)) + rim[(i + 1) % AROUND] * (k - i);
  };

  // 砂浜：南東と西。海に面した名所の所は崖のまま残す
  const ports = sites.filter((s) => s.coastal).map((s) => ({ a: Math.atan2(s.z, s.x), wide: 7.5 / Math.hypot(s.x, s.z) }));
  const beach = (a) => {
    const open = Math.max(0, Math.min(1, (0.85 - angleGap(a, 0.95)) / 0.45), Math.min(1, (0.55 - angleGap(a, 2.7)) / 0.4));
    return ports.reduce((v, p) => v * smooth(p.wide, p.wide + 0.25, angleGap(a, p.a)), open);
  };

  // いちばん近い名所と、その縁までの距離
  const nearest = (x, z) => {
    let gap = 99;
    let site = null;
    for (const s of sites) {
      const rough = Math.hypot(x - s.x, z - s.z) - s.reach;
      if (rough >= gap) continue;
      const d = rough > 3 || !s.local ? rough : edgeDistance(s.local, x - s.x, z - s.z);
      if (d < gap) [gap, site] = [d, s];
    }
    return [gap, site];
  };

  // 道：新しい名所から、いちばん近い前の名所へ
  const paths = sites.slice(1).map((s, i) => {
    const to = sites.slice(0, i + 1).reduce((a, b) => (Math.hypot(a.x - s.x, a.z - s.z) <= Math.hypot(b.x - s.x, b.z - s.z) ? a : b));
    return [s.x, s.z, to.x, to.z];
  });
  const pathGap = (x, z) => {
    let best = 99;
    for (const [ax, az, bx, bz] of paths) {
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best > 3 ? best : best + fbm3(x * 0.35, 1, z * 0.35, 2) * 1.6;
  };

  const height = (x, z, [gap] = nearest(x, z), path = pathGap(x, z)) => {
    const a = Math.atan2(z, x);
    const toSea = rimAt(a) - Math.hypot(x, z);
    const hill = Math.max(0, fbm3(x * 0.09 + SEED, 2, z * 0.09, 5) + 0.18) * 4.6;
    let h = 0.05 + hill * smooth(0.3, 6, gap) * smooth(0.5, 7, toSea) * (1 - smooth(1.6, 0.5, path) * 0.55);
    h += fbm3(x * 0.8, SEED, z * 0.8, 3) * 0.06;
    if (gap < 0.5) {
      // 名所の縁に、草地がふぞろいにかぶさる
      const ragged = fbm3(x * 0.9, 7, z * 0.9, 3) * 0.9;
      h = Math.min(h, 0.17 + 0.05 * ragged - smooth(0.15, -0.55, gap + ragged * 0.5) * 0.9);
    }
    const sand = beach(a) * smooth(4.5, 0, toSea);
    return h * (1 - sand) - sand * 0.02;
  };

  root.add(terrain({ outline, rimAt, beach, nearest, pathGap, height }));
  root.add(cliff(outline, { seed: SEED, rim: -0.12 }));
  const clear = (x, z) => beach(Math.atan2(z, x)) > 0.15 || nearest(x, z)[0] < 0.6;
  root.add(shoreRocks(outline, { seed: SEED, count: Math.min(90, Math.round(Math.max(...rim) * 3)), avoid: clear }));
  const dirs = outward(outline);
  root.add(shoreline(outline.map(([x, z], i) => {
    const out = beach((i / AROUND) * TAU) * BEACH * 0.55;
    return [x + dirs[i][0] * out, z + dirs[i][1] * out];
  })));

  // 雪山の名所の後ろに、山並みを足す
  const peaks = sites.filter((s) => s.world === 'snow').flatMap((s) => {
    const out = Math.hypot(s.x, s.z) > 1 ? Math.atan2(s.z, s.x) : -Math.PI / 2;
    return [[-0.75, 7.6, 3, 4.2], [0, 8, 3.7, 5.6], [0.75, 7.8, 2.8, 3.4]].map(([turn, d, r, h], i) => ({ x: s.x + Math.cos(out + turn) * d, z: s.z + Math.sin(out + turn) * d, radius: r, height: h, seed: 3 + i * 3, snowFrom: 0.45 }));
  });
  for (const p of peaks) {
    const m = peak(p);
    m.position.set(p.x, height(p.x, p.z) - 0.4, p.z);
    root.add(m);
  }

  const wild = (x, z) => {
    const a = Math.atan2(z, x);
    const [gap, site] = nearest(x, z);
    const { spread } = TERRAIN[site?.world] ?? { spread: 0 };
    const toSea = rimAt(a) - Math.hypot(x, z);
    return { gap: gap - spread * 0.7, toSea: toSea - beach(a) * 3.2, onPeak: peaks.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius * 0.8) };
  };
  root.add(...woods({ rimAt, wild, pathGap, height, size: Math.max(...rim) }));
  const area = rim.reduce((sum, r) => sum + (r * r * Math.PI) / AROUND, 0);
  root.add(
    grass(outline, {
      count: Math.min(7000, Math.round(area * 9)),
      height: 0.13,
      heightAt: (x, z) => height(x, z),
      avoid: (x, z) => {
        const w = wild(x, z);
        return w.gap < 0.1 || w.toSea < 0.1 || w.onPeak || pathGap(x, z) < 0.5;
      },
    }),
  );
  return root;
}

const COLORS = Object.fromEntries(
  Object.entries({ grass: '#66793c', shade: '#4a5e30', dry: '#8c8a4c', sand: '#d2bd8f', wet: '#94805c', path: '#a18a62', rock: '#857a6d' }).map(([k, v]) => [k, new THREE.Color(v)]),
);

// 地面：中心から外へ輪を重ねた面。縁は崖へ垂れるか、砂浜になって海の中へ続く
function terrain({ outline, rimAt, beach, nearest, pathGap, height }) {
  const n = outline.length;
  const rings = Math.round(Math.min(110, Math.max(44, Math.max(...outline.map(([x, z]) => Math.hypot(x, z))) * 3.6)));
  const dirs = outward(outline);
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  const tint = new THREE.Color();
  const point = (x, y, z) => {
    const a = Math.atan2(z, x);
    const toSea = rimAt(a) - Math.hypot(x, z);
    const fine = fbm3(x * 0.5, 5, z * 0.5, 4);
    const wide = fbm3(x * 0.12, 9, z * 0.12, 3);
    c.copy(COLORS.grass).lerp(COLORS.shade, smooth(-0.25, 0.3, fine)).lerp(COLORS.dry, smooth(0.02, 0.4, wide + fine * 0.3) * 0.6);
    c.lerp(COLORS.rock, smooth(1.3, 2.4, y + fine * 1.4) * 0.6);
    c.lerp(COLORS.path, smooth(0.62, 0.3, pathGap(x, z)) * 0.9);
    const [gap, site] = nearest(x, z);
    const around = TERRAIN[site?.world];
    if (around) c.lerp(tint.set(around.tint), smooth(around.spread, 0.2, gap + fine * 4));
    c.lerp(COLORS.sand, beach(a) * smooth(3.4, 1.6, toSea + fine * 2.6));
    if (toSea < 0) c.lerp(COLORS.wet, beach(a) * smooth(-0.85, -1.3, y));
    pos.push(x, y, z);
    col.push(c.r, c.g, c.b);
  };
  point(0, height(0, 0), 0);
  let edge = [];
  for (let j = 1; j <= rings; j++) {
    const s = j / rings;
    edge = outline.map(([x, z]) => {
      const y = height(x * s * 0.9995, z * s * 0.9995);
      point(x * s, y, z * s);
      return y;
    });
  }
  const SKIRT = 12;
  for (let k = 1; k <= SKIRT; k++) {
    const t = k / SKIRT;
    outline.forEach(([x, z], i) => {
      const b = beach((i / n) * TAU);
      const rough = 0.7 + fbm3(x * 2, SEED, z * 2, 3);
      const out = b * BEACH * t + (1 - b) * 0.12 * Math.sin(Math.min(1, t * 1.6) * Math.PI) * rough;
      point(x + dirs[i][0] * out, edge[i] - b * t ** 1.25 * 2.6 - (1 - b) * t * (0.36 + 0.25 * rough), z + dirs[i][1] * out);
    });
  }
  const index = [];
  for (let i = 0; i < n; i++) index.push(0, 1 + ((i + 1) % n), 1 + i);
  for (let j = 0; j < rings + SKIRT - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = 1 + j * n + i;
      const b = 1 + j * n + ((i + 1) % n);
      index.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return mesh(geo, groundMat('soil'));
}

// 木：かたまって生え、林になる
function woods({ rimAt, wild, pathGap, height, size }) {
  const r = rng(SEED * 77);
  const greens = ['#5c7a38', '#4d6b30', '#6d8640', '#476434'];
  const most = Math.min(210, Math.round(size * size * 0.36));
  const trunks = [];
  const crowns = [];
  for (let tries = 0; tries < most * 24 && trunks.length < most; tries++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * rimAt(a) * 0.96;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (fbm3(x * 0.16, SEED + 3, z * 0.16, 3) < 0.03 + r() * 0.28) continue;
    const w = wild(x, z);
    if (w.gap < 0.7 || w.toSea < 0.8 || w.onPeak || pathGap(x, z) < 0.7) continue;
    const s = 0.42 + r() * 0.4;
    const y = height(x, z);
    const color = greens[Math.floor(r() * greens.length)];
    trunks.push({ position: [x, y + s * 0.6, z], scale: [s, s * 1.5, s] });
    crowns.push(
      { position: [x, y + s * 1.7, z], scale: [s, s * 1.05, s], rotation: [0, r() * 6, 0], color },
      { position: [x + (r() - 0.5) * s, y + s * 1.35, z + (r() - 0.5) * s], scale: s * 0.72, rotation: [r(), r() * 6, 0], color },
      { position: [x + (r() - 0.5) * s, y + s * 2.15, z + (r() - 0.5) * s], scale: s * 0.62, rotation: [r(), r() * 6, 0], color },
    );
  }
  if (!trunks.length) return [];
  return [instanced(new THREE.CylinderGeometry(0.07, 0.12, 1, 6), mat('#6b4a36'), trunks), instanced(clumpGeometry('tree', 60), leafMat('tree'), crowns)];
}
