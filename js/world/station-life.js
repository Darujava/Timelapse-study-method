// 駅前の島の、街のにぎわい：並木・銅像・街灯・路面電車・バスと車・タクシー・人
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { STATION } from './station-data.js';
import { clumpGeometry, leafMat } from './nature.js';
import { crowd } from './scenery-kit.js';
import { S, AVENUE, TRACKS, CROSS, YARD_RUNS, viaductLine, insideIsland, insideBuilding } from './station-parts.js';

const free = (p, margin = 3) => insideIsland(p, 2) && !insideBuilding(p, margin);
const onRoad = ([x, z]) => (x > AVENUE.x0 - 1 && z > AVENUE.z0 - 1 && z < AVENUE.z1 + 1) || (x > CROSS.x0 - 1 && x < CROSS.x1 + 1);
const inPlaza = (p) => STATION.plaza && pointIn(p, STATION.plaza);
function pointIn([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[j];
    if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) c = !c;
  }
  return c;
}

// 歩道ぞいの点（大通りの両側と、南北の道の両側）
function sidewalkSpots(step, inset) {
  const spots = [];
  for (const z of [AVENUE.z0 - inset, AVENUE.z1 + inset]) for (let x = CROSS.x1 + 8; x < 200; x += step) spots.push([x, z]);
  for (const x of [CROSS.x0 - inset, CROSS.x1 + inset]) {
    for (let z = -140; z < 140; z += step) if (z < AVENUE.z0 - 8 || z > AVENUE.z1 + 8) spots.push([x, z]);
  }
  return spots.filter((p) => free(p, 2));
}

// ===== 並木（大通りと南北の道） =====
export function trees() {
  const r = rng(5);
  const spots = sidewalkSpots(22, 3);
  // 広場の木も少し
  const max = spots.length + 7;
  for (let i = 0; i < 200 && spots.length < max; i++) {
    const p = [-75 + r() * 70, -110 + r() * 220];
    if (inPlaza(p) && free(p, 5) && !onRoad(p) && spots.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 14)) spots.push(p);
  }
  const trunks = spots.map(([x, z]) => ({ position: [x * S, 0.2, z * S] }));
  const crowns = [];
  spots.forEach(([x, z], i) => {
    crowns.push({ position: [x * S, 0.42 + r() * 0.06, z * S], scale: [0.2 + r() * 0.05, 0.17, 0.2 + r() * 0.05], rotation: [0, i, 0], color: ['#5f7f45', '#6c8a4e', '#54733d'][i % 3] });
  });
  const g = group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.018, 0.026, 0.3, 6), mat('#6b4a36'), trunks), instanced(clumpGeometry('tree', 46), leafMat('tree'), crowns));
  g.userData.spots = spots;
  return g;
}

// ===== 駅前の銅像（台座の上に人物と、お供の動物） =====
export function statue() {
  const spot = [[-28, -8], [-30, 0], [-24, -16], [-36, 8], [-20, 30], [-40, -30]].find((p) => free(p, 5) && !onRoad(p)) ?? [-28, -8];
  const g = group(spot[0] * S, 0.07, spot[1] * S);
  const stone = mat('#bdb6aa', { flatShading: true });
  const bronze = mat('#6e5a3a', { metalness: 0.55, roughness: 0.45 });
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 16), stone, 0, 0.03, 0));
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.2, 0.14), stone, 0, 0.16, 0));
  const body = group(0, 0.26, 0);
  body.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.14, 8), bronze, 0, 0.07, 0));
  body.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), bronze, 0, 0.17, 0));
  body.add(beam([0.03, 0.12, 0], [0.09, 0.2, 0], 0.012, bronze, 0.01, 5)); // 掲げた腕
  body.add(beam([-0.03, 0.12, 0], [-0.06, 0.06, 0.02], 0.012, bronze, 0.01, 5));
  g.add(body);
  // 足元の動物（犬・猿・鳥のような小さな像）
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.035, 0.025), bronze, 0.08, 0.29, 0.03));
  g.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), bronze, -0.07, 0.29, 0.04));
  g.add(mesh(new THREE.ConeGeometry(0.018, 0.05, 6), bronze, 0.02, 0.29, -0.06));
  g.userData.spot = spot;
  return g;
}

// ===== 街灯（完成すると夜に灯る） =====
export const LAMP = mat('#fff4d6', { emissive: '#000000' });
export function lamps() {
  const spots = sidewalkSpots(16, 1.5);
  const poles = spots.map(([x, z]) => ({ position: [x * S, 0.07 + 0.18, z * S] }));
  const heads = spots.map(([x, z]) => ({ position: [x * S, 0.07 + 0.37, z * S] }));
  return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.006, 0.009, 0.36, 5), mat('#5d646b'), poles), instanced(new THREE.SphereGeometry(0.022, 8, 6), LAMP, heads));
}

// ===== 乗り物 =====
function vehicle({ length, width, height, body, stripe, windows = '#2e3a45' }) {
  const g = group();
  g.add(mesh(new THREE.BoxGeometry(length * S, height * S * 0.55, width * S), mat(body), 0, height * S * 0.38, 0));
  g.add(mesh(new THREE.BoxGeometry(length * S * 0.96, height * S * 0.32, width * S * 1.01), mat(windows, { roughness: 0.3 }), 0, height * S * 0.8, 0));
  g.add(mesh(new THREE.BoxGeometry(length * S, height * S * 0.06, width * S * 1.02), mat(body), 0, height * S * 0.98, 0));
  if (stripe) g.add(mesh(new THREE.BoxGeometry(length * S * 1.01, height * S * 0.08, width * S * 1.02), mat(stripe), 0, height * S * 0.6, 0));
  return g;
}

// 路面電車：2両つなぎ。行ったり来たりする
export function trams() {
  const g = group();
  const looks = [
    { body: '#f1ead8', stripe: '#d2562f' },
    { body: '#e8e4dc', stripe: '#2f6f9a' },
  ];
  TRACKS.forEach((z, i) => {
    const tram = group(0, 0.09, z * S);
    const look = looks[i % looks.length];
    tram.add(vehicle({ length: 8, width: 2.4, height: 3.6, ...look }).translateX(-4.2 * S));
    tram.add(vehicle({ length: 8, width: 2.4, height: 3.6, ...look }).translateX(4.2 * S));
    tram.userData = { z, dir: i === 0 ? 1 : -1, phase: i * 0.5 };
    g.add(tram);
  });
  return g;
}

// 在来線の列車：カーブした線路にそって、ゆっくり行き来する
function polyline(points) {
  const acc = [0];
  for (let i = 1; i < points.length; i++) acc.push(acc[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const at = (d) => {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < d) i++;
    const k = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
    const [x1, z1] = points[i - 1];
    const [x2, z2] = points[i];
    return { x: x1 + (x2 - x1) * k, z: z1 + (z2 - z1) * k, angle: -Math.atan2(z2 - z1, x2 - x1) };
  };
  return { length: acc[acc.length - 1], at };
}

export function trains() {
  const g = group();
  const looks = [
    { track: 0, cars: 4, body: '#e9e6df', stripe: '#c8a02a', speed: 0.011, phase: 0 },
    { track: 3, cars: 3, body: '#e4e1d8', stripe: '#2f7a9a', speed: 0.014, phase: 0.7 },
    { track: 5, cars: 4, body: '#f1ece0', stripe: '#b8432f', speed: 0.009, phase: 1.3 },
  ];
  for (const look of looks) {
    const runs = YARD_RUNS[look.track] ?? [];
    const run = runs.reduce((a, b) => (b.length > (a?.length ?? 0) ? b : a), null);
    if (!run) continue;
    const path = polyline(run);
    const half = look.cars * 10;
    if (path.length < half * 2 + 4) continue;
    const train = group();
    for (let k = 0; k < look.cars; k++) {
      const car = vehicle({ length: 19, width: 2.9, height: 3.8, body: look.body, stripe: look.stripe });
      car.position.y = 0.1;
      car.userData.offset = (k - (look.cars - 1) / 2) * 20;
      train.add(car);
    }
    train.userData = { ...look, path, range: [half + 2, path.length - half - 2] };
    g.add(train);
  }
  return g;
}

export function moveTrains(g, time) {
  for (const t of g.children) {
    const { path, range, speed, phase } = t.userData;
    const u = (time * speed + phase) % 2;
    const k = u < 1 ? u : 2 - u;
    const center = range[0] + (range[1] - range[0]) * ((1 - Math.cos(k * Math.PI)) / 2);
    for (const car of t.children) {
      const p = path.at(center + car.userData.offset);
      car.position.x = p.x * S;
      car.position.z = p.z * S;
      car.rotation.y = p.angle;
    }
  }
}

// 新幹線：白い車体に青い帯、先頭と最後尾は長い鼻。高架ホームに入ってきて止まり、反対の端へ出ていく
function shinkansenCar(nose) {
  const g = vehicle({ length: 24, width: 3.3, height: 3.8, body: '#f6f6f4', stripe: '#1f4f9a', windows: '#24303c' });
  if (nose) {
    const cone = mesh(new THREE.ConeGeometry(1.75 * S, 9 * S, 10), mat('#f6f6f4'), nose * 16 * S, 1.6 * S, 0);
    cone.rotation.z = -nose * Math.PI / 2;
    cone.scale.set(1, 1, 0.95);
    g.add(cone);
  }
  return g;
}

export function shinkansen() {
  const g = group();
  [[272, 0, 1], [344, 0.5, -1]].forEach(([id, phase, dir]) => {
    const line = viaductLine(id);
    if (!line || line.points.length < 4) return;
    const path = polyline(line.points);
    const cars = 6;
    const train = group();
    for (let k = 0; k < cars; k++) {
      const nose = k === 0 ? -1 : k === cars - 1 ? 1 : 0;
      const car = shinkansenCar(nose);
      car.position.y = line.y;
      car.userData.offset = (k - (cars - 1) / 2) * 25;
      train.add(car);
    }
    train.userData = { path, phase, dir, half: cars * 12.5 };
    g.add(train);
  });
  return g;
}

// 1周：入ってくる（ゆっくり止まる）→ 止まっている → 出ていく → しばらく来ない
export function moveShinkansen(g, time) {
  const PERIOD = 70;
  for (const t of g.children) {
    const { path, phase, dir, half } = t.userData;
    const L = path.length;
    const u = (((time / PERIOD + phase) % 1) + 1) % 1;
    const from = -half - 10;
    const stop = L / 2;
    const to = L + half + 10;
    let c;
    if (u < 0.3) c = from + (stop - from) * Math.sin((u / 0.3) * Math.PI / 2);
    else if (u < 0.5) c = stop;
    else if (u < 0.8) c = stop + (to - stop) * (1 - Math.cos(((u - 0.5) / 0.3) * Math.PI / 2));
    else c = to;
    if (dir < 0) c = L - c;
    for (const car of t.children) {
      const d = c + car.userData.offset * dir;
      car.visible = d > 2 && d < L - 2;
      if (!car.visible) continue;
      const p = path.at(d);
      car.position.x = p.x * S;
      car.position.z = p.z * S;
      car.rotation.y = p.angle + (dir < 0 ? Math.PI : 0);
    }
  }
}

// バスと車：道を流れていく（左側通行）
const CAR_COLORS = ['#c7372f', '#f2f2ee', '#2c3e57', '#7a8088', '#e3b23c', '#3d6b4f', '#f2f2ee', '#22262b'];
export function traffic() {
  const g = group();
  const r = rng(9);
  const lanes = [
    { axis: 'x', at: AVENUE.z0 + 4, dir: 1 }, // 東へ（北側の車線）
    { axis: 'x', at: AVENUE.z1 - 4, dir: -1 }, // 西へ
    { axis: 'z', at: CROSS.x1 - 4, dir: 1 }, // 南へ（東側の車線）
    { axis: 'z', at: CROSS.x0 + 4, dir: -1 }, // 北へ
  ];
  lanes.forEach((lane, li) => {
    const count = lane.axis === 'x' ? 5 : 4;
    for (let k = 0; k < count; k++) {
      const bus = k === 0 && lane.axis === 'x';
      const v = bus ? vehicle({ length: 11, width: 2.5, height: 3.2, body: '#f4f1ea', stripe: li === 0 ? '#2f7a4a' : '#d06a2a' }) : vehicle({ length: 4.4, width: 1.8, height: 1.6, body: CAR_COLORS[Math.floor(r() * CAR_COLORS.length)] });
      v.position.y = 0.075;
      if (lane.axis === 'z') v.rotation.y = Math.PI / 2;
      v.userData = { lane, offset: k / count + r() * 0.08, speed: bus ? 0.016 : 0.022 + r() * 0.008 };
      g.add(v);
    }
  });
  return g;
}

// バスターミナルに止まっているバスと、タクシー乗り場
export function terminalVehicles() {
  const g = group();
  const spots = [];
  for (let z = -100; z <= 110 && spots.length < 5; z += 9) {
    for (let x = -80; x <= -20 && spots.length < 5; x += 6) {
      const p = [x, z];
      if (inPlaza(p) && free(p, 7) && !onRoad(p) && spots.every((q) => Math.hypot(q[0] - x, q[1] - z) > 16)) spots.push(p);
    }
  }
  spots.slice(0, 3).forEach(([x, z], i) => {
    const bus = vehicle({ length: 11, width: 2.5, height: 3.2, body: '#f4f1ea', stripe: ['#2f7a4a', '#d06a2a', '#2f6f9a'][i] });
    bus.position.set(x * S, 0.075, z * S);
    bus.rotation.y = Math.PI / 2;
    g.add(bus);
  });
  // タクシーは、南北の道の広場側に並ぶ
  for (let k = 0; k < 6; k++) {
    const z = AVENUE.z1 + 14 + k * 6;
    const p = [CROSS.x0 - 3, z];
    if (!insideIsland(p, 2) || insideBuilding(p, 2)) continue;
    const taxi = vehicle({ length: 4.4, width: 1.8, height: 1.6, body: k % 2 ? '#f0c23a' : '#2f3a4a' });
    taxi.position.set(p[0] * S, 0.075, z * S);
    taxi.rotation.y = Math.PI / 2;
    g.add(taxi);
  }
  return g;
}

// ===== 人：広場と歩道を、ゆっくり行き来する =====
export function people() {
  const r = rng(13);
  const walkers = [];
  for (let i = 0; i < 600 && walkers.length < 90; i++) {
    const p = r() < 0.55 ? [-80 + r() * 75, -110 + r() * 220] : [CROSS.x1 + 6 + r() * 130, r() < 0.5 ? AVENUE.z0 - 2 - r() * 3 : AVENUE.z1 + 2 + r() * 3];
    if (!free(p, 1.5) || (onRoad(p) && !(p[0] > CROSS.x1))) continue;
    walkers.push({ x: p[0], z: p[1], a: r() * Math.PI * 2, range: 2 + r() * 5, speed: 0.15 + r() * 0.2, color: ['#2f3a4a', '#a8463a', '#e6e1d6', '#4a6a8a', '#6a5a4a', '#3a4a3a'][i % 6] });
  }
  const im = crowd(walkers.map((w) => w.color));
  im.userData.walkers = walkers;
  return im;
}

const dummy = new THREE.Object3D();
export function movePeople(im, time) {
  im.userData.walkers.forEach((w, i) => {
    const t = time * w.speed + i;
    dummy.position.set((w.x + Math.cos(w.a) * Math.sin(t) * w.range) * S, 0.077 + Math.abs(Math.sin(t * 6)) * 0.004, (w.z + Math.sin(w.a) * Math.sin(t) * w.range) * S);
    dummy.rotation.y = Math.atan2(Math.cos(w.a), Math.sin(w.a)) + (Math.cos(t) < 0 ? Math.PI : 0);
    dummy.scale.setScalar(0.5);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
}

// 島の中で、ある直線上を動けるはんい
export function span(axis, at) {
  let a = null;
  let b = null;
  for (let s = -200; s <= 200; s += 1) {
    const p = axis === 'x' ? [s, at] : [at, s];
    if (insideIsland(p, 1)) {
      a ??= s;
      b = s;
    }
  }
  return [a ?? 0, b ?? 0];
}
