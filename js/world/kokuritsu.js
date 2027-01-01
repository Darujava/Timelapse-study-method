// 国立競技場：木の軒が重なる楕円のスタジアムと、9レーンの陸上トラック、まわりの杜
import { THREE, StagedWorld, ambience, group, instanced, islandBase, mat } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { scatter, trees } from './monument-kit.js';
import { birds, burst, crowd, fireworks, flock, people, terrain } from './scenery-kit.js';
import { glow, lampposts, light, pack, ribbon } from './europe-kit.js';
import { EAVES, G, at, audience, eave, events, floodlights, frame, hall, lap, lapLength, laneRadius, lines, m3, pane, pitch, roof, screens, seats, skyWalk, spot, sweep, tier, track, trusses, turf } from './kokuritsu-parts.js';
import { getWorld } from './worlds.js';

const SEED = 91;
const SOIL = ['#6a8242', '#54703a'];
const lamp = glow('#efe6d2', 0.6);
const land = (x, z) => 0.15 + fbm3(x * 0.6, 5, z * 0.6, 3) * 0.05 * smooth(1.1, 1.3, out(x, z));
// 1 が建物のふち。それより外が大きい
function out(x, z) {
  return Math.hypot(x / 4.72, z / 3.55);
}
// 広場から外へのびる4本の道
const PATHS = [[[3.2, 3.0], [3.7, 3.7], [3.75, 4.5]], [[-3.2, 3.0], [-3.6, 3.7], [-3.6, 4.6]], [[3.2, -3.0], [3.6, -3.7], [3.5, -4.6]], [[-3.2, -3.0], [-3.7, -3.6], [-3.8, -4.4]], [[0, 3.6], [0.1, 4.5], [0, 5.6]]];
const pathPoints = PATHS.flatMap((p) => new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(14));
const free = (x, z, gap = 0) => out(x, z) > 1.15 + gap * 0.25 && pathPoints.every((p) => Math.hypot(p.x - x, p.z - z) > 0.2 + gap);

function ground() {
  const [a, b, dust] = [...SOIL, '#a99c80'].map((c) => new THREE.Color(c));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)));
    c.lerp(dust, smooth(1.18, 1.08, out(x, z)));
  }, { seed: SEED, base: SOIL });
}
function plaza() {
  const g = group(0, 0, 0, sweep([[0, 0], [1.16, 0], [1.17, -0.8]], mat('#c9c3b6', { surface: 'stone', side: THREE.DoubleSide })));
  for (const p of PATHS) g.add(ribbon(p, 0.3, mat('#c9c3b6', { surface: 'stone' }), (x, z) => land(x, z) + 0.015));
  // 外まわりの段差のない敷石の帯
  g.add(sweep([[1.085, 0.45], [1.1, 0.45]], mat('#8f8a80', { surface: 'stone', side: THREE.DoubleSide })));
  return g;
}
// 軒の先に植えた草木
function eaveGreens() {
  const list = [];
  const colors = ['#5f7f3c', '#6f8f48', '#4d6b34', '#87994f'];
  EAVES.forEach((y, j) => {
    for (let i = 0; i < 230; i++) {
      const s = (i + ((i * 0.618 + j * 0.3) % 1) * 0.8) / 230;
      const size = 0.03 + ((i * 0.37 + j * 0.21) % 1) * 0.022;
      list.push({ position: at(s, 1.012, y + 1.4), rotation: [0, i * 2.4, 0], scale: [size * 1.5, size * 0.8, size * 1.1], color: colors[(i * 7 + j) % 4] });
    }
  });
  for (let i = 0; i < 90; i++) list.push({ position: at(i / 90, 0.995, 35.2), rotation: [0, i * 1.7, 0], scale: 0.036, color: colors[i % 4] });
  return instanced(clumpGeometry('leaf', 16), leafMat('leaf'), list);
}

// 9人のランナー。レーンごとに、トラックを回りつづける
const RUN = 0.36;
function runners() {
  const im = crowd(['#d8463a', '#f3f1ea', '#2f5f9e', '#e6b93f', '#3d8a5a', '#c96a2c', '#7a4a9a', '#2c2f36', '#e88fb0']);
  race(im, 0);
  return im;
}
const runner = new THREE.Object3D();
function race(im, time) {
  for (let i = 0; i < 9; i++) {
    const r = laneRadius(i);
    const d = 30 + time * (8.6 + Math.sin(i * 2.3) * 0.35) + (lapLength(r) - lapLength(laneRadius(0)));
    const [x, z, turn] = lap(r, d);
    const [px, py, pz] = m3(x, 1.35, z);
    runner.position.set(px, py + Math.abs(Math.sin(time * 9 + i)) * 0.006, pz);
    runner.rotation.set(0.14, turn, 0, 'YXZ');
    runner.scale.setScalar(RUN);
    runner.updateMatrix();
    im.setMatrixAt(i, runner.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
}
function visitors() {
  const wear = ['#d8463a', '#f3f1ea', '#2f5f9e', '#e6b93f', '#3d4148', '#7fae6a'];
  const list = [];
  for (let i = 0; i < 54; i++) {
    const s = (i * 0.618) % 1;
    list.push([...at(s, 1.07 + ((i * 0.37) % 1) * 0.075, 0.45), wear[i % 6]]);
  }
  for (let i = 0; i < 18; i++) list.push([...at((i * 0.618) % 1, 0.985, 34.3), wear[(i * 5) % 6]]);
  return people(list, { s: 0.34 });
}

export default class Kokuritsu extends StagedWorld {
  static staticParts = ['island', 'plaza', 'field', 'track', 'lines', 'frame', 'tier1', 'tier2', 'tier3', 'eave1', 'eave2', 'eave3', 'skywalk', 'grand', 'roof', 'screens', 'events'];
  constructor(scene) {
    const ring = Array.from({ length: 30 }, (_, i) => at(i / 30, 1.13, 0));
    super(scene, getWorld('kokuritsu').stages, {
      island: islandBase({ seed: SEED, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#857d72' }),
      ground: ground(),
      plaza: plaza(),
      field: pitch(),
      track: track(),
      lines: lines(),
      frame: pack(frame()),
      tier1: pack(tier(0)),
      tier2: pack(tier(1)),
      tier3: pack(tier(2)),
      seats: seats(),
      eave1: eave(EAVES[0]),
      eave2: eave(EAVES[1]),
      eave3: eave(EAVES[2]),
      skywalk: skyWalk(),
      grand: eave(41, { from: 0.9, to: 1.065, count: 540, deep: 1.4 }),
      truss: trusses(),
      roof: roof(),
      screens: screens(),
      events: events(),
      greens: eaveGreens(),
      woods: group(
        0, 0, 0,
        trees(scatter(95, { seed: 93, radius: 5.45, size: [0.17, 0.27], y: (x, z) => land(x, z) - 0.02, ok: (x, z) => free(x, z, 0.12) }), { seed: 8, colors: ['#4f7035', '#5f8040', '#6d8a45', '#43612f'] }),
        grass(roundOutline(SEED), { seed: SEED, count: 1300, height: 0.075, heightAt: land, colors: ['#6f8a42', '#5d7a38', '#86954e'], avoid: (x, z) => !free(x, z) }),
      ),
      runners: runners(),
      audience: audience(),
      lamps: group(0, 0, 0, lampposts(ring.map(([x, , z]) => [x, G, z, 0.24]), lamp, { size: 0.8 }), floodlights()),
      complete: group(0, 0, 0, birds(9, [0, 3.1, 0], { color: '#f4f2ec', size: 0.42 }), fireworks([[-2.2, 3.3, -1.4, '#ffd27a'], [0.3, 3.9, 0.4, '#ff8a7a'], [2.4, 3.4, -0.8, '#9fd0ff'], [1.2, 3.1, 1.6, '#b6f2a8']]), visitors()),
    });
  }

  tick(minutes, time) {
    const night = ambience.night;
    const on = night && minutes >= this.unlockedAt('lamps');
    light(lamp, on, '#ffdf9f', 1);
    light(spot, on, '#fff6e0', 1.6);
    light(pane, on, '#ffb765', 0.75);
    light(hall, on, '#ffcf90', 0.6);
    // 夜は屋根の先の照明で、芝が明るく見える
    for (const m of turf) light(m, on, '#2f6a22', 0.55);
    if (minutes >= this.unlockedAt('runners')) race(this.parts.runners, time);
    const [flying, show] = this.parts.complete.children;
    flock(flying, time);
    burst(show, time, night && minutes >= 600);
  }
}
