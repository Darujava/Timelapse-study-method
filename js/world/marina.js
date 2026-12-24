// マリーナベイ：3つの塔に船がのるホテルと、湾をかこむシンガポールの名所
import { THREE, StagedWorld, ambience, beam, group, instanced, islandBase, mat, mergeStatic, mesh, rng } from './kit.js';
import { clumpGeometry, fbm3, grass, leafMat, roundOutline, smooth } from './nature.js';
import { box, lathe, scatter, sugarPalms, trees, v2 } from './monument-kit.js';
import { burst, fireworks, hull, lake, people, place, terrain, unit, windowWall } from './scenery-kit.js';
import { getWorld } from './worlds.js';

const SOIL = ['#5f7d3a', '#48672f'];
const SEA = 0.13;
const lit = { value: 0 }; // 夜の窓の明るさ
const white = () => mat('#ecebe6', { roughness: 0.55 });
const lamp = new THREE.MeshStandardMaterial({ color: '#ddd8c8', roughness: 0.6 }); // 街灯と縁どりの明かり
const violet = new THREE.MeshStandardMaterial({ color: '#8f4f86', roughness: 0.7 }); // スーパーツリーの枝
const helixLight = new THREE.MeshStandardMaterial({ color: '#c3c9cc', metalness: 0.6, roughness: 0.35 });

// ---- 湾 ----
const BAY = { x: 0.1, z: 1.05, a: 3.55, b: 2.3 };
const edge = (x, z) => {
  const k = (Math.abs((x - BAY.x) / BAY.a) ** 2.6 + Math.abs((z - BAY.z) / BAY.b) ** 2.6) ** (1 / 2.6);
  return (1 - k) * Math.min(BAY.a, BAY.b); // 正：海、負：陸
};
const land = (x, z) => 0.2 - smooth(-0.02, 0.12, edge(x, z)) * 0.55;
const bayLine = (grow, n = 120) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  const p = (v) => Math.sign(v) * Math.abs(v) ** (2 / 2.6);
  return [BAY.x + p(Math.cos(a)) * (BAY.a + grow), BAY.z + p(Math.sin(a)) * (BAY.b + grow)];
});
function ground() {
  const [a, b, bed] = [...SOIL, '#5d7f78'].map((v) => new THREE.Color(v));
  return terrain(land, (c, x, y, z) => {
    c.copy(a).lerp(b, smooth(-0.2, 0.25, fbm3(x * 0.8, 1, z * 0.8, 4)) * 0.8).lerp(bed, smooth(0.02, 0.1, edge(x, z)));
  }, { seed: 53, base: SOIL });
}
// 岸の遊歩道：湾をかこむ敷石と手すり
function promenade() {
  const g = group();
  const loop = (out, into, h, material, y) => {
    const toShape = (list) => list.map(([x, z]) => v2(x, -z));
    const shape = new THREE.Shape(toShape(bayLine(out)));
    shape.holes.push(new THREE.Shape(toShape(bayLine(into))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    g.add(mesh(geo, material, 0, y, 0));
  };
  loop(0.4, -0.02, 0.09, mat('#b9b0a0', { surface: 'stone' }), 0.15);
  loop(0.03, -0.05, 0.36, mat('#8f8a80', { surface: 'stone' }), -0.1);
  loop(-0.05, -0.13, 0.12, mat('#a59d8e', { surface: 'stone' }), 0.05);
  const posts = bayLine(0.02, 150).map(([x, z]) => ({ position: [x, 0.3, z], scale: [0.012, 0.09, 0.012] }));
  const lights = bayLine(0.33, 44).map(([x, z]) => ({ position: [x, 0.37, z], scale: [0.012, 0.28, 0.012] }));
  const bulbs = bayLine(0.33, 44).map(([x, z]) => ({ position: [x, 0.52, z], scale: 0.024 }));
  g.add(instanced(unit, mat('#5d6468'), [...posts, ...lights]), instanced(new THREE.SphereGeometry(1, 8, 6), lamp, bulbs));
  const rail = new THREE.CatmullRomCurve3(bayLine(0.02, 60).map(([x, z]) => new THREE.Vector3(x, 0.345, z)), true);
  g.add(mesh(new THREE.TubeGeometry(rail, 160, 0.008, 5, true), mat('#5d6468')));
  return g;
}

// ---- マリーナベイ・サンズ ----
const MBS = [0.35, -2.55];
const HIGH = 3.0;
const TOWERS = [-1.45, 0, 1.45];
// 湾側の脚は垂直に近く、裏側の脚は大きく反って寄りかかる
function sands() {
  const g = group(MBS[0], 0.2, MBS[1]);
  const front = windowWall('#9fb2b8', { glass: '#3f6172', bay: 0.075, floor: 0.085, frame: 0.1, lit });
  const back = windowWall('#d8d5cb', { glass: '#5d7480', bay: 0.09, floor: 0.085, frame: 0.2, lit });
  const N = 16;
  TOWERS.forEach((x, k) => {
    const spread = 0.62 + k * 0.05;
    const leg = (z0, z1, thick, power, material) => {
      const outer = [];
      const inner = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const z = z1 + (z0 - z1) * (1 - t) ** power;
        outer.push(v2(-(z + thick / 2), t * HIGH));
        inner.unshift(v2(-(z - thick / 2), t * HIGH));
      }
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape([...outer, ...inner]), { depth: 0.98, bevelEnabled: false });
      geo.translate(0, 0, -0.49);
      geo.rotateY(Math.PI / 2);
      return mesh(geo, material, x, 0, 0);
    };
    g.add(leg(0.26, 0.13, 0.17, 1.6, front), leg(-spread, -0.08, 0.17, 2.1, back));
    // 側面の白い縁
    for (const s of [-1, 1]) g.add(box(0.025, HIGH, 0.035, white(), x + s * 0.49, 0, 0.225));
    g.add(box(1.02, 0.09, 0.5, white(), x, HIGH - 0.02, 0.02));
  });
  // 足もとをつなぐガラスのロビー
  g.add(box(4.0, 0.24, 0.42, windowWall('#c9cdca', { glass: '#5b7f8a', bay: 0.14, floor: 0.12, frame: 0.12, lit }), 0, 0, 0.08));
  return g;
}
// 塔の上の船：スカイパーク
function skypark() {
  const g = group(MBS[0], 0.2 + HIGH + 0.07, MBS[1] + 0.03);
  const L = 2.62;
  const outline = [];
  const N = 40;
  const at = (t, s) => {
    const x = -L + t * L * 2;
    const w = 0.33 * (1 - Math.abs(t * 2 - 1) ** 4.5) ** 0.6;
    return [x, s * w + 0.16 * Math.sin(t * Math.PI) - 0.1];
  };
  for (let i = 0; i <= N; i++) outline.push(at(i / N, 1));
  for (let i = N; i >= 0; i--) outline.push(at(i / N, -1));
  const plate = (scale, h, y, material) => {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, z]) => v2(x * (scale + 1) * 0.5, -(z * scale)))), { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return mesh(geo, material, 0, y, 0);
  };
  g.add(plate(0.62, 0.06, 0, white()), plate(0.86, 0.06, 0.055, white()), plate(1, 0.075, 0.11, white()), plate(0.93, 0.012, 0.183, mat('#b59a72', { surface: 'wood' })), plate(1.02, 0.02, 0.145, lamp));
  // 空に浮かぶプールと、デッキの庭
  g.add(box(2.7, 0.02, 0.13, mat('#4fa8b8', { roughness: 0.06, metalness: 0.2 }), 0.1, 0.193, 0.24), box(2.74, 0.022, 0.02, white(), 0.1, 0.19, 0.16));
  for (const [x, w] of [[-0.75, 0.5], [0.75, 0.42]]) g.add(box(w, 0.13, 0.17, windowWall('#c9cdca', { glass: '#5b7f8a', bay: 0.09, floor: 0.09, frame: 0.12, lit }), x, 0.19, -0.02), box(w + 0.07, 0.02, 0.24, white(), x, 0.32, -0.02));
  const palms = Array.from({ length: 15 }, (_, i) => [-1.75 + i * 0.25, 0.19, i % 2 ? -0.1 : 0.06, 0.1]).filter(([x]) => Math.abs(Math.abs(x) - 0.75) > 0.3);
  g.add(sugarPalms(palms, { seed: 5 }), people([[-2.2, 0.195, -0.02, '#c8452e'], [-2.3, 0.195, 0.05, '#3f6f9a'], [0.3, 0.195, 0.12, '#e8e2d2'], [2.0, 0.195, 0.02, '#e0b04a']], { s: 0.6 }));
  return g;
}

// ---- アートサイエンス・ミュージアム：蓮の花の形 ----
function lotusMuseum() {
  const g = group(2.7, 0.16, -0.95);
  g.scale.setScalar(1.05);
  g.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.07, 40), mat('#a59d8e', { surface: 'stone' }), 0, 0.03, 0), mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.02, 40), mat('#4b8088', { roughness: 0.08, metalness: 0.2 }), 0, 0.07, 0), mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.2, 20), mat('#5b7f8a', { roughness: 0.25 }), 0, 0.15, 0));
  const heights = [0.95, 0.72, 0.6, 0.5, 0.44, 0.42, 0.47, 0.56, 0.7, 0.88];
  heights.forEach((h, k) => {
    // 指のような花びら：根元から外へ反って立ち上がる
    const pos = [];
    const S = 14;
    const R = 12;
    const ringAt = (t) => {
      const out = 0.1 + 0.56 * Math.sin(t * 1.35) * (0.82 + h * 0.2);
      const up = 0.17 + h * (1 - Math.cos(t * 1.45)) * 0.92;
      const wide = 0.045 + 0.125 * t;
      const thick = 0.04 + 0.05 * Math.sin(t * Math.PI * 0.8);
      const tilt = t * 1.15;
      return Array.from({ length: R }, (_, i) => {
        const a = (i / R) * Math.PI * 2;
        const [u, v] = [Math.cos(a) * thick, Math.sin(a) * wide];
        return [out - u * Math.sin(tilt), up + u * Math.cos(tilt), v];
      });
    };
    for (let j = 0; j < S; j++) {
      const [p, q] = [ringAt(j / S), ringAt((j + 1) / S)];
      for (let i = 0; i < R; i++) {
        const n = (i + 1) % R;
        pos.push(...p[i], ...q[n], ...p[n], ...p[i], ...q[i], ...q[n]);
      }
    }
    const last = ringAt(1);
    const glassPos = [];
    for (let i = 1; i < R - 1; i++) glassPos.push(...last[0], ...last[i], ...last[i + 1]);
    for (const [list, m] of [[pos, mat('#ecebe6', { roughness: 0.5, side: THREE.DoubleSide })], [glassPos, mat('#3f5f6c', { roughness: 0.15, side: THREE.DoubleSide })]]) {
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list), 3));
      geo = THREE.mergeVertices(geo, 1e-4);
      geo.computeVertexNormals();
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      g.add(place(mesh(geo, m), 0, 0, 0, (k / heights.length) * Math.PI * 2 + 2.2));
    }
  });
  return g;
}

// ---- マーライオン ----
const LION = [-2.75, 1.95];
function merlion() {
  const g = place(group(), LION[0], 0.24, LION[1], 0.35);
  const stone = mat('#ece9e0');
  // 湾へつき出した台
  g.add(box(0.95, 0.07, 0.7, mat('#b9b0a0', { surface: 'stone' }), 0, -0.06, 0), mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 24), mat('#5f8f98', { surface: 'stone' }), 0.1, 0.06, 0));
  // 魚の体：波の上に立ち、うろこがならぶ
  const spine = [[0.02, 0.1], [0.0, 0.24], [0.05, 0.4], [0.13, 0.55], [0.15, 0.7]];
  const curve = new THREE.CatmullRomCurve3(spine.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const scales = [];
  const R = (t) => 0.135 - 0.035 * t;
  g.add(mesh(new THREE.TubeGeometry(curve, 20, 0.115, 16), stone));
  for (let j = 0; j < 12; j++) {
    const p = curve.getPoint(j / 12);
    for (let i = 0; i < 14; i++) {
      const a = ((i + (j % 2) * 0.5) / 14) * Math.PI * 2;
      scales.push({ position: [p.x + Math.cos(a) * 0.113, p.y, Math.sin(a) * 0.113], rotation: [0, -a, -0.25], scale: [0.014, 0.036, 0.027] });
    }
  }
  g.add(instanced(new THREE.SphereGeometry(1, 7, 5), stone, scales));
  // 尾びれ
  const fin = new THREE.Shape([[0, 0], [-0.1, 0.05], [-0.2, 0.2], [-0.13, 0.18], [-0.14, 0.32], [-0.06, 0.2], [0, 0.26]].map(([x, y]) => v2(x, y)));
  g.add(mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.04, bevelEnabled: false }), stone, -0.07, 0.1, -0.02));
  // 頭とたてがみ
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(r, 18, 14), stone, x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
  };
  ball(0.13, 0.19, 0.84, 0, 1, 1.08, 0.95);
  ball(0.075, 0.3, 0.81, 0, 1.05, 0.72, 0.95);
  ball(0.03, 0.375, 0.85, 0);
  ball(0.055, 0.29, 0.74, 0, 1.1, 0.5, 0.9);
  const mane = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    const r = 0.115 + j * 0.013;
    mane.push({ position: [0.15 - j * 0.034, 0.86 + Math.cos(a) * r - j * 0.022, Math.sin(a) * r], rotation: [a, 0, 0.6 + j * 0.12], scale: [0.026, 0.062, 0.026] });
  }
  g.add(instanced(new THREE.SphereGeometry(1, 7, 6), stone, mane));
  for (const s of [-1, 1]) {
    ball(0.032, 0.17, 0.97, s * 0.09, 0.7, 1, 1);
    g.add(mesh(new THREE.SphereGeometry(0.013, 8, 6), mat('#4a4640'), 0.294, 0.875, s * 0.052));
  }
  // 口からふき出す水
  const jet = new THREE.CatmullRomCurve3([[0.36, 0.77], [0.62, 0.84], [0.9, 0.68], [1.12, 0.3], [1.2, -0.1]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const pos = [];
  for (let i = 0; i < 70; i++) {
    const t = i / 69;
    const p = jet.getPoint(t);
    pos.push({ position: [p.x, p.y + Math.sin(i * 2.4) * 0.012 * t, Math.cos(i * 1.9) * 0.03 * t], scale: [0.028 + t * 0.026, 0.022 + t * 0.022, 0.02 + t * 0.03] });
  }
  for (let i = 0; i < 26; i++) pos.push({ position: [1.2 + Math.cos(i * 2.4) * 0.12, -0.08 + ((i * 7) % 5) * 0.016, Math.sin(i * 2.4) * 0.12], scale: [0.04, 0.028, 0.04] });
  const spray = instanced(new THREE.SphereGeometry(1, 7, 5), mat('#f2f8fa', { transparent: true, opacity: 0.55, depthWrite: false }), pos);
  spray.castShadow = false;
  g.add(spray, people([[-0.3, 0.02, 0.2, '#c8452e'], [-0.2, 0.02, 0.26, '#e0b04a'], [-0.32, 0.02, -0.18, '#3f6f9a']], { s: 0.9 }));
  return g;
}

// ---- ヘリックス橋：DNA のような二重らせん ----
function helix() {
  const g = group();
  const path = new THREE.CatmullRomCurve3([[3.55, 0.36, -0.35], [3.1, 0.4, 0.55], [3.1, 0.4, 1.5], [3.5, 0.36, 2.4]].map((p) => new THREE.Vector3(...p)));
  const N = 150;
  const frame = (t) => {
    const p = path.getPoint(t);
    const d = path.getTangent(t);
    return [p, new THREE.Vector3(-d.z, 0, d.x).normalize()];
  };
  const coil = (r, turns, phase) => new THREE.CatmullRomCurve3(Array.from({ length: N + 1 }, (_, i) => {
    const [p, side] = frame(i / N);
    const a = (i / N) * turns * Math.PI * 2 + phase;
    return new THREE.Vector3(p.x + side.x * Math.cos(a) * r, p.y + 0.08 + Math.sin(a) * r, p.z + side.z * Math.cos(a) * r);
  }));
  for (const phase of [0, Math.PI * 0.45]) g.add(mesh(new THREE.TubeGeometry(coil(0.2, 5.5, phase), 260, 0.012, 6), helixLight));
  for (const phase of [0.6, Math.PI + 0.3]) g.add(mesh(new THREE.TubeGeometry(coil(0.165, -5.5, phase), 260, 0.009, 6), helixLight));
  const deck = [];
  for (let i = 0; i < 64; i++) {
    const [p] = frame((i + 0.5) / 64);
    const d = path.getTangent((i + 0.5) / 64);
    deck.push({ position: [p.x, p.y - 0.045, p.z], rotation: [0, Math.atan2(d.x, d.z), 0], scale: [0.24, 0.018, 0.05] });
  }
  g.add(instanced(unit, mat('#a39a88'), deck));
  for (const t of [0.22, 0.5, 0.78]) {
    const [p, side] = frame(t);
    for (const s of [-1, 1]) g.add(beam([p.x, -0.2, p.z], [p.x + side.x * s * 0.17, p.y - 0.05, p.z + side.z * s * 0.17], 0.02, mat('#b7bcbe', { metalness: 0.5, roughness: 0.4 })));
  }
  return g;
}

// ---- 金融街 ----
const SKYLINE = [[-3.55, -1.75, 0.6, 0.6, 2.9, 0], [-4.15, -0.95, 0.56, 0.6, 2.35, 1], [-2.75, -2.45, 0.62, 0.56, 2.5, 2], [-4.35, -0.1, 0.5, 0.6, 1.7, 3], [-3.6, -2.65, 0.56, 0.52, 3.35, 1], [-4.5, -1.8, 0.5, 0.56, 1.75, 2], [-2.0, -3.35, 0.6, 0.5, 1.9, 3], [-2.9, -3.55, 0.62, 0.52, 2.2, 0], [-4.35, 0.75, 0.52, 0.56, 1.15, 1]];
const SKIN = [['#8fa6b0', '#3d5a6c', 0.07, 0.09, 0.1], ['#c4bfb2', '#51646e', 0.1, 0.1, 0.2], ['#6f8a94', '#33505f', 0.12, 0.09, 0.08], ['#b3a795', '#4f6068', 0.09, 0.11, 0.22]];
function skyline(list) {
  const g = group();
  for (const [x, z, w, d, h, k] of list) {
    const [wall, glass, bay, floor, frame] = SKIN[k];
    const skin = windowWall(wall, { glass, bay, floor, frame, lit });
    const b = group(x, 0.17, z);
    b.add(box(w + 0.16, 0.06, d + 0.16, mat('#b0a898', { surface: 'stone' })), box(w + 0.08, 0.26, d + 0.08, windowWall('#c9c4b8', { glass: '#5b7480', bay: 0.12, floor: 0.12, frame: 0.12, lit }), 0, 0.05, 0));
    if (k === 0) b.add(box(w, h * 0.72, d, skin, 0, 0.28, 0), box(w * 0.76, h * 0.28, d * 0.76, skin, 0, 0.28 + h * 0.72, 0), box(w * 0.5, 0.12, d * 0.5, white(), 0, 0.28 + h, 0));
    else if (k === 1) b.add(box(w, h, d * 0.62, skin, 0, 0.28, 0), box(w * 0.62, h * 0.93, d, skin, 0, 0.28, 0), box(w * 0.4, 0.09, d * 0.4, white(), 0, 0.28 + h, 0));
    else if (k === 2) {
      // 斜めに切った頂
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(w / 2, h * 0.86), v2(-w / 2, h)]), { depth: d, bevelEnabled: false });
      geo.translate(0, 0, -d / 2);
      b.add(mesh(geo, skin, 0, 0.28, 0));
    } else {
      // 窓を描けるように、平らな面を並べた円い塔にする
      const round = new THREE.CylinderGeometry(w * 0.52, w * 0.52, h, 16).toNonIndexed();
      round.computeVertexNormals();
      b.add(mesh(round, skin, 0, 0.28 + h / 2, 0), mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.52, 0.1, 32), white(), 0, 0.33 + h, 0));
    }
    g.add(b);
  }
  return g;
}

// ---- エスプラネード：ドリアンのような、とげの並ぶ2つの屋根 ----
function esplanade() {
  const g = place(group(), -1.95, 0.18, 4.0, 0.12);
  g.add(box(2.1, 0.12, 1.0, mat('#c9c0ae', { surface: 'stone' })));
  const spikes = [];
  for (const [x, sx, sy, sz] of [[-0.5, 0.52, 0.42, 0.4], [0.52, 0.46, 0.36, 0.36]]) {
    const dome = mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat('#5f7d86', { roughness: 0.2 }), x, 0.12, 0);
    dome.scale.set(sx, sy, sz);
    g.add(dome);
    for (let j = 0; j < 10; j++) {
      const e = (j / 10) * (Math.PI / 2);
      const n = Math.max(4, Math.round(26 * Math.cos(e)));
      for (let i = 0; i < n; i++) {
        const a = ((i + (j % 2) * 0.5) / n) * Math.PI * 2;
        const [cx, cy, cz] = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
        spikes.push({ position: [x + cx * sx * 1.02, 0.12 + cy * sy * 1.02, cz * sz * 1.02], rotation: [0, -a, Math.PI / 2 - 0.3 - (Math.PI / 2 - e) * 0.7 - Math.PI / 2], scale: [0.03, 0.045, 0.04] });
      }
    }
  }
  g.add(instanced(new THREE.ConeGeometry(1, 1.4, 4), mat('#c3bda9', { metalness: 0.45, roughness: 0.45 }), spikes));
  return g;
}

// ---- ガーデンズ・バイ・ザ・ベイ ----
const GROVE = [[4.35, -1.3, 1.3], [4.85, -0.55, 1.0], [4.35, 0.15, 1.15], [4.95, 0.65, 0.85], [3.85, -2.05, 0.95], [4.75, -2.05, 1.1]];
function supertrees() {
  const g = group();
  const leaves = [];
  const r = rng(12);
  const rods = [];
  for (const [x, z, h] of GROVE) {
    const s = h / 1.3;
    g.add(place(lathe([[0.1 * s, 0], [0.07 * s, h * 0.3], [0.062 * s, h * 0.65], [0.1 * s, h * 0.85], [0.14 * s, h * 0.92]], mat('#7a5a6a'), 14), x, 0.18, z));
    // 幹をおおう植物
    for (let i = 0; i < 46; i++) {
      const [a, t] = [r() * 6.28, r() * 0.8];
      leaves.push({ position: [x + Math.cos(a) * 0.075 * s, 0.18 + t * h, z + Math.sin(a) * 0.075 * s], rotation: [r() * 6, r() * 6, 0], scale: 0.05 * s, color: ['#5d8a3f', '#7a9a48', '#b0567f', '#4b7436'][i % 4] });
    }
    // 枝：上で大きく開く
    const N = 20;
    const R = 0.5 * s;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const pts = [[0.08 * s, h * 0.6], [0.13 * s, h * 0.86], [R * 0.62, h * 1.02], [R, h * 1.07]].map(([d, y]) => [x + Math.cos(a) * d, 0.18 + y, z + Math.sin(a) * d]);
      for (let k = 0; k < 3; k++) rods.push([pts[k], pts[k + 1]]);
      const b = ((i + 0.5) / N) * Math.PI * 2;
      rods.push([[x + Math.cos(a) * R * 0.62, 0.18 + h * 1.02, z + Math.sin(a) * R * 0.62], [x + Math.cos(b) * R * 0.98, 0.18 + h * 1.066, z + Math.sin(b) * R * 0.98]]);
    }
    for (const [d, y] of [[0.62, 1.02], [0.82, 1.05], [1, 1.07]]) g.add(mesh(new THREE.TorusGeometry(R * d, 0.007, 5, 36).rotateX(Math.PI / 2), violet, x, 0.18 + h * y, z));
  }
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Object3D();
  g.add(instanced(new THREE.CylinderGeometry(0.007, 0.007, 1, 5), violet, rods.map(([a, b]) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const d = q.clone().sub(p);
    turn.quaternion.setFromUnitVectors(up, d.clone().normalize());
    return { position: p.add(q).multiplyScalar(0.5).toArray(), rotation: [turn.rotation.x, turn.rotation.y, turn.rotation.z], scale: [1, d.length(), 1] };
  })), instanced(clumpGeometry('leaf', 40), leafMat('leaf'), leaves));
  // 木をつなぐ空中の歩道
  const way = new THREE.CatmullRomCurve3([[4.35, 0.92, -1.17], [4.62, 0.92, -0.75], [4.72, 0.92, -0.35], [4.35, 0.92, 0.02]].map((p) => new THREE.Vector3(...p)));
  const walk = mesh(new THREE.TubeGeometry(way, 30, 0.035, 6), mat('#e0a53a'));
  walk.scale.y = 0.35;
  walk.position.y = 0.6;
  g.add(walk);
  return g;
}
// 貝のような2つの温室
function domes() {
  const g = group();
  const pane = mat('#8fb6bd', { roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.78 });
  for (const [x, z, sx, sy, sz, turn] of [[4.0, 2.05, 0.75, 0.5, 0.5, 0.75], [3.35, 3.05, 0.58, 0.6, 0.42, 0.75]]) {
    const d = place(group(), x, 0.18, z, turn);
    const shell = mesh(new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2), pane);
    shell.scale.set(sx, sy, sz);
    d.add(shell);
    for (let i = 0; i <= 11; i++) {
      const k = (i / 11) * 2 - 1;
      const w = Math.sqrt(Math.max(0.02, 1 - k * k));
      const arc = mesh(new THREE.TorusGeometry(1, 0.018 / Math.max(0.3, w * sz), 5, 26, Math.PI), white(), k * sx, 0, 0);
      arc.rotation.y = Math.PI / 2;
      arc.scale.set(w * sz * 1.02, w * sy * 1.03, 0.9);
      d.add(arc);
    }
    d.add(trees([[-0.25, 0, 0, 0.12], [0.1, 0, 0.08, 0.14], [0.28, 0, -0.08, 0.1]], { seed: 6, colors: ['#5d8a3f', '#b0567f', '#7a9a48'] }));
    g.add(d);
  }
  return g;
}

// ---- シンガポール・フライヤー ----
function flyer() {
  const g = place(group(), 2.55, 0.18, 4.25, -0.55);
  const steel = mat('#d9dcdc', { roughness: 0.4 });
  const R = 0.98;
  const wheel = group(0, 1.2, 0);
  for (const s of [-0.05, 0.05]) wheel.add(mesh(new THREE.TorusGeometry(R, 0.013, 6, 80), steel, 0, 0, s));
  wheel.add(mesh(new THREE.TorusGeometry(R - 0.01, 0.009, 5, 80), lamp), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 14).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    wheel.add(beam([Math.cos(a) * 0.04, Math.sin(a) * 0.04, i % 2 ? 0.06 : -0.06], [Math.cos(a) * R, Math.sin(a) * R, i % 2 ? 0.05 : -0.05], 0.0035, steel, 0.0035, 4));
  }
  const cabins = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    cabins.push({ position: [Math.cos(a) * (R + 0.055), Math.sin(a) * (R + 0.055), 0], rotation: [Math.PI / 2, 0, 0], scale: [0.032, 0.05, 0.032] });
  }
  wheel.add(instanced(new THREE.CapsuleGeometry(1, 0.9, 4, 10), mat('#eef1f1', { roughness: 0.3 }), cabins));
  g.add(wheel, mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.14, 32), windowWall('#d8d5cb', { glass: '#5d7480', bay: 0.09, floor: 0.14, frame: 0.16, lit }), 0, 0.07, 0));
  for (const s of [-1, 1]) for (const x of [-0.36, 0.36]) g.add(beam([x, 0, s * 0.36], [0, 1.2, s * 0.09], 0.022, steel, 0.016, 8));
  g.userData = { wheel };
  return g;
}

// 川船と、遊覧の水陸両用車
function boats() {
  const g = group();
  const list = [[-1.3, 1.4, '#8f3b2a', 1], [0.9, 2.2, '#2f6f5a', 1], [1.5, 0.35, '#3f5f8a', 0.9], [-0.3, 2.75, '#b5832f', 0.85]];
  for (const [x, z, color, s] of list) {
    const b = place(group(), x, SEA - 0.03, z);
    b.scale.setScalar(s);
    b.add(hull(0.66, 0.2, 0.1, mat(color)), box(0.36, 0.015, 0.17, mat('#c8452e'), -0.03, 0.2, 0), box(0.3, 0.02, 0.012, lamp, -0.03, 0.185, 0.085));
    for (const a of [-0.17, 0.11]) for (const c of [-0.07, 0.07]) b.add(box(0.01, 0.12, 0.01, mat('#7a5534'), a, 0.08, c));
    b.add(people([[-0.08, 0.07, 0, '#e8e2d2'], [0.03, 0.07, 0.02, '#3f6f9a']], { s: 0.65 }));
    b.userData = { x, z, phase: x * 2 };
    mergeStatic(b);
    g.add(b);
  }
  return g;
}

// 夜の光のショー：船の上から空へのびる光
function beams() {
  const g = group();
  [['#6fd0ff', -2.1], ['#9f8fff', -1.1], ['#7fffd8', 0], ['#ff9fd8', 1.1], ['#6fd0ff', 2.1]].forEach(([color, x], i) => {
    const geo = new THREE.CylinderGeometry(0.16, 0.02, 4.2, 12, 1, true);
    geo.translate(0, 2.1, 0);
    const ray = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ray.position.set(MBS[0] + x, 0.2 + HIGH + 0.25, MBS[1]);
    ray.userData = { phase: i * 1.3 };
    g.add(ray);
  });
  return g;
}

function greenery() {
  const built = [[...MBS, 2.6, 0.95], [2.7, -0.95, 0.75, 0.75], [...LION, 0.6, 0.6], [-1.95, 4.0, 1.25, 0.75], [4.0, 2.05, 0.8, 0.7], [3.35, 3.05, 0.65, 0.6], [2.55, 4.25, 0.6, 0.6], ...SKYLINE.map(([x, z]) => [x, z, 0.45, 0.45]), ...GROVE.map(([x, z]) => [x, z, 0.16, 0.16])];
  return (x, z, gap = 0) => edge(x, z) < -0.45 - gap && !built.some(([bx, bz, w, d]) => Math.abs(x - bx) < w + gap && Math.abs(z - bz) < d + gap);
}

export default class MarinaBay extends StagedWorld {
  static staticParts = ['island', 'promenade', 'sands', 'skypark', 'skylineWest', 'skylineNorth', 'esplanade', 'museum', 'helix', 'merlion', 'supertrees', 'domes'];
  constructor(scene) {
    const free = greenery();
    const spots = scatter(78, { seed: 91, radius: 5.65, size: [0.17, 0.3], y: () => 0.16, ok: (x, z) => free(x, z, 0.06) });
    super(scene, getWorld('marina').stages, {
      island: islandBase({ seed: 53, top: SOIL[0], top2: SOIL[1], surface: 'soil', rock: '#857d72' }),
      ground: ground(),
      water: lake(land, SEA, { x: BAY.x, z: BAY.z, radius: 0.01 + 4.0, deep: '#22606c', shallow: '#4f8f92', depth: 0.42 }),
      promenade: promenade(),
      gardens: group(0, 0, 0, grass(roundOutline(53), { seed: 53, count: 1900, height: 0.09, y: 0.17, avoid: (x, z) => !free(x, z) }), trees(spots, { seed: 92, colors: ['#4f7a36', '#3f652d', '#61883f'] })),
      skylineWest: skyline(SKYLINE.slice(0, 4)),
      merlion: merlion(),
      esplanade: esplanade(),
      skylineNorth: skyline(SKYLINE.slice(4)),
      sands: sands(),
      palms: sugarPalms(bayLine(0.62, 40).filter(([x, z], i) => i % 2 === 0 && Math.hypot(x, z) < 5.3 && Math.hypot(x - LION[0], z - LION[1]) > 0.7 && Math.hypot(x - 2.7, z + 0.95) > 0.85 && !(z < -1.3 && Math.abs(x) < 3) && !(x > 2 && z > 1.4) && !(z > 3.3 && x < -0.6)).map(([x, z]) => [x, 0.17, z, 0.3]), { seed: 3 }),
      museum: lotusMuseum(),
      skypark: skypark(),
      helix: helix(),
      supertrees: supertrees(),
      domes: domes(),
      flyer: flyer(),
      boats: boats(),
      complete: group(0, 0, 0, beams(), fireworks([[-1.2, 4.3, 0.6, '#ffcf6a'], [1.6, 4.8, 0.2, '#ff7a6a'], [0.2, 5.4, 0.9, '#9fe0ff'], [-2.3, 5.2, 0.0, '#f0a8ff']])),
    });
    mergeStatic(this.parts.flyer, [this.parts.flyer.userData.wheel]);
    mergeStatic(this.parts.flyer.userData.wheel);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    lit.value = night ? 1 : 0;
    lamp.emissive.set(night ? '#ffe2a8' : '#000000');
    violet.emissive.set(night ? '#a03fd0' : '#000000');
    violet.emissiveIntensity = 0.9 + Math.sin(time * 0.8) * 0.3;
    helixLight.emissive.set(night ? '#7a4fd8' : '#000000');
    helixLight.emissiveIntensity = 0.6;
    this.parts.flyer.userData.wheel.rotation.z = time * 0.05;
    this.parts.boats.children.forEach((b, i) => {
      const { x, z, phase } = b.userData;
      const a = time * 0.11 + phase;
      b.position.set(x + Math.sin(a) * 0.6, SEA - 0.03 + Math.sin(time * 1.2 + i) * 0.006, z + Math.cos(a) * 0.22);
      b.rotation.y = Math.atan2(Math.sin(a) * 0.22, Math.cos(a) * 0.6);
    });
    const [rays, show] = this.parts.complete.children;
    rays.visible = night;
    for (const ray of rays.children) {
      const { phase } = ray.userData;
      ray.rotation.set(0.35 + Math.sin(time * 0.4 + phase) * 0.35, 0, Math.sin(time * 0.33 + phase * 2) * 0.5);
    }
    burst(show, time, night);
  }
}
