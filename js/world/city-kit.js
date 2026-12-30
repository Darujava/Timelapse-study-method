// 街の島の共通部品：地図のデータ（輪郭・高さ・線）から、島・道路・建物・高架の線路・電車・並木・人を作る
// 使い方：makeCity(data, options) で道具一式を作り、各ワールドで段階ごとに部品を呼ぶ
import { THREE, mat, mesh, group, rng, beam, instanced } from './kit.js';
import { cliff, clumpGeometry, leafMat, polygonOutline, shoreRocks } from './nature.js';
import { crowd } from './scenery-kit.js';

export function makeCity(data, { S = 0.04, VY = 1.15 } = {}) {
  const ISLAND = data.island;
  const sign = Math.sign(ISLAND.reduce((s, q, k) => s + q[0] * ISLAND[(k + 1) % ISLAND.length][1] - ISLAND[(k + 1) % ISLAND.length][0] * q[1], 0));

  function insideIsland(p, margin = 0) {
    return ISLAND.every((a, i) => {
      const b = ISLAND[(i + 1) % ISLAND.length];
      const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      return sign * cross >= margin * Math.hypot(b[0] - a[0], b[1] - a[1]);
    });
  }

  function pointInPolygon([x, z], poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[j];
      if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) c = !c;
    }
    return c;
  }

  // 建物の外まわりの四角。先にこれで外れているものを除く（輪郭の点が多く、全部調べると重い）
  const boxes = data.buildings.map((b) => {
    const xs = b.o.map((q) => q[0]);
    const zs = b.o.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  const nearBox = ([x, z], margin, [x0, z0, x1, z1]) => x >= x0 - margin && x <= x1 + margin && z >= z0 - margin && z <= z1 + margin;
  const insideBuilding = (p, margin = 0) =>
    data.buildings.some((b, i) => nearBox(p, margin, boxes[i]) && [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].some(([dx, dz]) => pointInPolygon([p[0] + dx, p[1] + dz], b.o)));

  // 輪郭を y から height だけ押し出す
  function footprint(outline, height, y = 0) {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x * S, -z * S)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, height), bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, 0);
    return geo;
  }

  // 窓の模様（壁の横の位置と高さから描く。夜は一部がともる）
  const WINDOW = { lit: { value: 0 } };
  const wallMats = new Map();
  function wallMat(color, glass = false) {
    const key = `${color}:${glass}`;
    if (wallMats.has(key)) return wallMats.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    m.color.multiplyScalar(glass ? 1 : 0.72); // 日なたで白く飛ばないように
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uLit = WINDOW.lit;
      shader.uniforms.uBay = { value: 3.2 * S };
      shader.uniforms.uFloor = { value: 3.6 * S * VY };
      shader.uniforms.uGlass = { value: glass ? 1 : 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWin;\nvarying float vUp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWin = uv;\nvUp = abs(normal.y);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vWin;\nvarying float vUp;\nuniform float uLit;\nuniform float uBay;\nuniform float uFloor;\nuniform float uGlass;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 cell = vec2(vWin.x / uBay, vWin.y / uFloor);
          vec2 f = fract(cell);
          float wall = 1.0 - step(0.5, vUp);
          float side = mix(0.2, 0.04, uGlass);
          float win = wall * step(side, f.x) * step(f.x, 1.0 - side) * step(mix(0.32, 0.12, uGlass), f.y) * step(f.y, 0.86) * step(1.0, cell.y);
          float shop = wall * (1.0 - step(0.85, cell.y)) * step(0.12, cell.y) * step(0.08, f.x) * step(f.x, 0.92);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.22, 0.29, 0.36), vec3(0.42, 0.55, 0.64), uGlass), max(win * 0.85, shop * 0.7));
          float on = step(0.42, fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLit * (win * on + shop) * vec3(1.0, 0.82, 0.55) * 0.9;');
    };
    wallMats.set(key, m);
    return m;
  }

  // 窓の模様用に uv を「横の位置（x+z）」と「高さ」にする
  function setWindowUV(geo) {
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) + pos.getZ(i);
      uv[i * 2 + 1] = pos.getY(i);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }

  const WALLS = ['#ece7dd', '#d6d0c6', '#c4c9ce', '#e4d9c6', '#b4bec8', '#cfc3b2', '#a99f94', '#dcd6cc', '#c9b8a6'];
  const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

  // 建物：高さまで押し出す。gap があれば、その高さだけ空けて（線路が通る）上下に分ける
  // LOD2 の三角形（デシメートル）から形を作る
  function trisGeometry(arr) {
    const pos = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      pos[i] = arr[i] * 0.1 * S;
      pos[i + 1] = arr[i + 1] * 0.1 * S * VY + 0.07;
      pos[i + 2] = arr[i + 2] * 0.1 * S;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return setWindowUV(geo);
  }
  const ROOFS = ['#9aa0a6', '#8c9298', '#a7a39b', '#7f868d'];

  // plain：窓の模様のない、ふつうの材質（塔など）
  // roofOnly：屋根の面と柱だけ（ホームの屋根など。下を電車が通る）
  function building(b, { glass = false, color, plain = false, roofOnly = false, roofColor } = {}) {
    const g = group();
    if (roofOnly && b.lod2) {
      if (b.lod2.roof.length) g.add(mesh(trisGeometry(b.lod2.roof), mat(color ?? '#aeb6bd', { side: THREE.DoubleSide })));
      const posts = b.o.filter((_, i) => i % 3 === 0).map(([x, z]) => ({ position: [x * S, 0.07 + (b.h * S * VY) / 2, z * S], scale: [1, (b.h * S * VY) / 0.2, 1] }));
      g.add(instanced(new THREE.CylinderGeometry(0.5 * S, 0.5 * S, 0.2, 6), mat('#8a9096'), posts));
      return g;
    }
    const wall = plain ? mat(color ?? '#f3f1ec', { side: THREE.DoubleSide }) : wallMat(color ?? WALLS[hash(b.id) % WALLS.length], glass);
    if (b.lod2) {
      if (!plain) wall.side = THREE.DoubleSide;
      if (b.lod2.wall.length) g.add(mesh(trisGeometry(b.lod2.wall), wall));
      if (b.lod2.roof.length) g.add(mesh(trisGeometry(b.lod2.roof), plain ? wall : mat(roofColor ?? ROOFS[hash(b.id) % ROOFS.length], { side: THREE.DoubleSide })));
      return g;
    }
    const Y = 0.07;
    const parts = b.gap ? [[b.base, b.gap[0]], [b.gap[1], b.h]] : [[b.base, b.h]];
    for (const [y0, y1] of parts) {
      if (y1 - y0 < 0.5) continue;
      g.add(mesh(setWindowUV(footprint(b.o, (y1 - y0) * S * VY, Y + y0 * S * VY)), wall));
    }
    if (b.gap) {
      // 空けたところの柱
      const posts = b.o.filter((_, i) => i % 2 === 0).map(([x, z]) => ({ position: [x * S, Y + ((b.gap[0] + b.gap[1]) / 2) * S * VY, z * S], scale: [1, ((b.gap[1] - b.gap[0]) * S * VY) / 0.2, 1] }));
      g.add(instanced(new THREE.BoxGeometry(0.9 * S, 0.2, 0.9 * S), wallMat('#d8d4cc'), posts));
    }
    return g;
  }

  const buildingsWhere = (test, opts) => group(0, 0, 0, ...data.buildings.filter(test).map((b) => building(b, typeof opts === 'function' ? opts(b) : opts)));

  // 島の土台
  function site({ top = '#c9c5bd' } = {}) {
    const outline = polygonOutline(ISLAND.map(([x, z]) => [x * S, z * S]));
    const g = group(0, 0, 0, cliff(outline, { seed: 2 }), shoreRocks(outline, { seed: 2 }));
    g.add(mesh(footprint(ISLAND, 0.06, 0), mat(top, { surface: 'stone' })));
    return g;
  }

  // 点の列にそって、細長い箱を並べる
  function along(points, width, height, y, material) {
    const g = group();
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1) + width * 0.15;
      if (len < 0.2) continue;
      const m = mesh(new THREE.BoxGeometry(len * S, height, width * S), material, ((x1 + x2) / 2) * S, y, ((z1 + z2) / 2) * S);
      m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      m.castShadow = false;
      g.add(m);
    }
    return g;
  }

  // 道路（車道はアスファルト、歩行者の道は明るい舗装）
  function roads() {
    const g = group();
    const asphalt = mat('#5a5e64');
    const walk = mat('#d9cfbf');
    const line = mat('#f2f2ee');
    for (const r of data.roads) {
      const pedestrian = ['pedestrian', 'footway', 'living_street'].includes(r.k);
      g.add(along(r.pts, r.w, 0.012, 0.072 + (pedestrian ? 0.001 : 0), pedestrian ? walk : asphalt));
      if (r.w >= 14) g.add(along(r.pts, 0.25, 0.004, 0.08, line));
    }
    return g;
  }

  // 高架の線路：柱の上の床と、レール
  const RAIL_STYLE = {
    hankyu: { deck: '#b9b4aa', width: 9 },
    jr: { deck: '#c2bdb3', width: 7 },
    portliner: { deck: '#d4d6d8', width: 4.5 },
    shinkansen: { deck: '#cfccc4', width: 11 },
    kintetsu: { deck: '#bdb7ab', width: 8 },
    rail: { deck: '#c2bdb3', width: 6 },
  };
  function railways(lines = Object.keys(RAIL_STYLE)) {
    const g = group();
    const railMat = mat('#9aa0a6', { metalness: 0.6, roughness: 0.35 });
    const pillars = [];
    for (const r of data.rails.filter((x) => lines.includes(x.line))) {
      const st = RAIL_STYLE[r.line] ?? RAIL_STYLE.rail;
      const y = 0.07 + r.h * S * VY;
      if (r.h < 2) g.add(along(r.pts, 3.4, 0.02, 0.08, mat('#8b8378', { flatShading: true })));
      else g.add(along(r.pts, st.width, 0.8 * S * VY, y - 0.4 * S * VY, mat(st.deck)));
      if (r.line !== 'portliner') for (const side of [-0.75, 0.75]) g.add(along(offset(r.pts, side), 0.14, 0.012, y + 0.01, railMat));
      let acc = 0;
      for (let i = 1; i < r.pts.length; i++) {
        acc += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
        if (acc < 14 || r.h < 2) continue;
        acc = 0;
        const [x, z] = r.pts[i];
        if (insideIsland([x, z], 2) && !insideBuilding([x, z])) pillars.push({ position: [x * S, 0.07 + (r.h * S * VY) / 2, z * S], scale: [1, (r.h * S * VY) / 0.2, 1] });
      }
    }
    g.add(instanced(new THREE.BoxGeometry(1.4 * S, 0.2, 1.4 * S), mat('#c8c3b9'), pillars));
    return g;
  }

  // 線を横にずらす
  function offset(pts, d) {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] + (-(b[1] - a[1]) / len) * d, p[1] + ((b[0] - a[0]) / len) * d];
    });
  }

  // 線の上の位置（長さ）から、点と向きを返す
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

  function vehicle({ length, width, height, body, stripe, roof, windows = '#2e3a45' }) {
    const g = group();
    g.add(mesh(new THREE.BoxGeometry(length * S, height * S * 0.55, width * S), mat(body), 0, height * S * 0.38, 0));
    g.add(mesh(new THREE.BoxGeometry(length * S * 0.96, height * S * 0.32, width * S * 1.01), mat(windows, { roughness: 0.3 }), 0, height * S * 0.8, 0));
    g.add(mesh(new THREE.BoxGeometry(length * S, height * S * 0.08, width * S * 1.02), mat(roof ?? body), 0, height * S * 0.98, 0));
    if (stripe) g.add(mesh(new THREE.BoxGeometry(length * S * 1.01, height * S * 0.08, width * S * 1.02), mat(stripe), 0, height * S * 0.6, 0));
    return g;
  }

  // 電車：線のいちばん長い区間を、入ってきて止まり、出ていく（島の端では見えなくなる）
  function trains(specs) {
    const g = group();
    for (const sp of specs) {
      const runs = data.rails.filter((r) => r.line === sp.line).map((r) => r.pts);
      const run = runs.reduce((a, b) => (polyline(b).length > (a ? polyline(a).length : 0) ? b : a), null);
      if (!run) continue;
      const path = polyline(sp.reverse ? [...run].reverse() : run);
      const t = group();
      for (let k = 0; k < sp.cars; k++) {
        const car = vehicle({ length: sp.length - 1, width: sp.width ?? 2.8, height: sp.height ?? 3.8, body: sp.body, stripe: sp.stripe, roof: sp.roof });
        car.position.y = 0.07 + (data.rails.find((r) => r.line === sp.line).h + 0.2) * S * VY;
        car.userData.offset = (k - (sp.cars - 1) / 2) * sp.length;
        t.add(car);
      }
      t.userData = { path, phase: sp.phase ?? 0, period: sp.period ?? 60, half: (sp.cars * sp.length) / 2, side: sp.side ?? 0 };
      g.add(t);
    }
    return g;
  }

  function moveTrains(g, time) {
    for (const t of g.children) {
      const { path, phase, period, half, side } = t.userData;
      const L = path.length;
      const u = (((time / period + phase) % 1) + 1) % 1;
      const from = -half - 5;
      const stop = L / 2;
      const to = L + half + 5;
      let c;
      if (u < 0.32) c = from + (stop - from) * Math.sin((u / 0.32) * (Math.PI / 2));
      else if (u < 0.52) c = stop;
      else if (u < 0.84) c = stop + (to - stop) * (1 - Math.cos(((u - 0.52) / 0.32) * (Math.PI / 2)));
      else c = to;
      for (const car of t.children) {
        const d = c + car.userData.offset;
        car.visible = d > 1 && d < L - 1;
        if (!car.visible) continue;
        const p = path.at(d);
        const nx = Math.sin(p.angle) * side;
        const nz = Math.cos(p.angle) * side;
        car.position.x = (p.x + nx) * S;
        car.position.z = (p.z + nz) * S;
        car.rotation.y = p.angle;
      }
    }
  }

  // 並木（道路の両側）
  function trees({ minWidth = 14, step = 18, max = 40 } = {}) {
    const r = rng(17);
    const spots = [];
    for (const road of data.roads.filter((x) => x.w >= minWidth)) {
      const path = polyline(road.pts);
      for (let d = step / 2; d < path.length && spots.length < max; d += step) {
        const p = path.at(d);
        for (const s of [-1, 1]) {
          const off = (road.w / 2 + 1.5) * s;
          const q = [p.x + Math.sin(p.angle) * off, p.z + Math.cos(p.angle) * off];
          if (insideIsland(q, 3) && !insideBuilding(q, 1.5) && spots.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 8)) spots.push(q);
        }
      }
    }
    const trunks = spots.map(([x, z]) => ({ position: [x * S, 0.2, z * S] }));
    const crowns = spots.map(([x, z], i) => ({ position: [x * S, 0.42 + r() * 0.05, z * S], rotation: [0, i, 0], scale: [0.2 + r() * 0.05, 0.17, 0.2 + r() * 0.05], color: ['#5f7f45', '#6c8a4e', '#54733d'][i % 3] }));
    return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.018, 0.026, 0.3, 6), mat('#6b4a36'), trunks), instanced(clumpGeometry('tree', 46), leafMat('tree'), crowns));
  }

  // 人：歩道や広場をゆっくり行き来する
  function people({ count = 80 } = {}) {
    const r = rng(23);
    const walkers = [];
    const walkways = data.roads.filter((x) => ['pedestrian', 'footway', 'living_street'].includes(x.k) || x.w >= 10);
    for (let i = 0; i < count * 8 && walkers.length < count; i++) {
      const road = walkways[Math.floor(r() * walkways.length)];
      if (!road) break;
      const path = polyline(road.pts);
      const p = path.at(r() * path.length);
      const pedestrian = ['pedestrian', 'footway', 'living_street'].includes(road.k);
      const off = pedestrian ? (r() - 0.5) * road.w * 0.6 : (road.w / 2 + 1.2) * (r() < 0.5 ? -1 : 1);
      const q = [p.x + Math.sin(p.angle) * off, p.z + Math.cos(p.angle) * off];
      if (!insideIsland(q, 2) || insideBuilding(q, 0.5)) continue;
      walkers.push({ x: q[0], z: q[1], a: -p.angle, range: 2 + r() * 4, speed: 0.15 + r() * 0.2, color: ['#2f3a4a', '#a8463a', '#e6e1d6', '#4a6a8a', '#6a5a4a', '#3a4a3a'][i % 6] });
    }
    const im = crowd(walkers.map((w) => w.color));
    im.userData.walkers = walkers;
    return im;
  }

  const dummy = new THREE.Object3D();
  function movePeople(im, time) {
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

  // 街灯（夜に灯る材質を返す）
  const LAMP = mat('#fff4d6', { emissive: '#000000' });
  function lamps({ step = 24 } = {}) {
    const spots = [];
    for (const road of data.roads.filter((x) => x.w >= 10)) {
      const path = polyline(road.pts);
      for (let d = step / 2; d < path.length; d += step) {
        const p = path.at(d);
        const off = road.w / 2 + 0.8;
        const q = [p.x + Math.sin(p.angle) * off, p.z + Math.cos(p.angle) * off];
        if (insideIsland(q, 2) && !insideBuilding(q, 1)) spots.push(q);
      }
    }
    return group(
      0, 0, 0,
      instanced(new THREE.CylinderGeometry(0.006, 0.009, 0.36, 5), mat('#5d646b'), spots.map(([x, z]) => ({ position: [x * S, 0.25, z * S] }))),
      instanced(new THREE.SphereGeometry(0.022, 8, 6), LAMP, spots.map(([x, z]) => ({ position: [x * S, 0.44, z * S] }))),
    );
  }

  function setNight(lit) {
    WINDOW.lit.value = lit ? 1 : 0;
    LAMP.emissive.set(lit ? '#ffd98a' : '#000000');
    LAMP.emissiveIntensity = lit ? 1.2 : 0;
  }

  // 広場（明るい舗装）と芝生
  function areas(kinds) {
    const g = group();
    for (const a of (data.areas ?? []).filter((x) => !kinds || kinds.includes(x.k))) {
      if (a.k === 'square') g.add(mesh(footprint(a.o, 0.004, 0.073), mat('#e2d9c9')));
      if (a.k === 'grass' || a.k === 'garden') g.add(mesh(footprint(a.o, 0.02, 0.073), mat('#7fae5a')));
      if (a.k === 'forest') g.add(mesh(footprint(a.o, 0.02, 0.072), mat('#5d8a45')));
      if (a.k === 'parking') g.add(mesh(footprint(a.o, 0.004, 0.073), mat('#8f9296')));
      if (a.k === 'water') {
        const w = mesh(footprint(a.o, 0.01, 0.064), mat('#4f8fbf', { roughness: 0.15, metalness: 0.1 }));
        w.castShadow = false;
        g.add(w);
      }
    }
    return g;
  }

  // 面の中に、点をほぼ等間隔に散らす
  function scatter(poly, step, r, margin = 0) {
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    const out = [];
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += step) {
        const p = [x + (r() - 0.5) * step * 0.8, z + (r() - 0.5) * step * 0.8];
        if (pointInPolygon(p, poly) && insideIsland(p, margin) && !insideBuilding(p, 1)) out.push(p);
      }
    }
    return out;
  }

  // 森・並木・一本の木（丸い木と、少し細い木をまぜる）
  function woods({ step = 7, max = 900 } = {}) {
    const r = rng(29);
    let spots = [];
    for (const a of (data.areas ?? []).filter((x) => x.k === 'forest')) spots.push(...scatter(a.o, step, r, 2));
    for (const row of data.treeRows ?? []) {
      const path = polyline(row);
      for (let d = 0; d < path.length; d += 6) {
        const p = path.at(d);
        if (insideIsland([p.x, p.z], 2)) spots.push([p.x, p.z]);
      }
    }
    for (const t of data.trees ?? []) spots.push(t);
    if (spots.length > max) spots = spots.filter((_, i) => i % Math.ceil(spots.length / max) === 0);
    const trunks = spots.map(([x, z]) => ({ position: [x * S, 0.16, z * S], scale: [1, 0.8, 1] }));
    const crowns = spots.map(([x, z], i) => {
      const s = 0.13 + r() * 0.08;
      return { position: [x * S, 0.3 + s * 0.6, z * S], rotation: [0, i, 0], scale: [s, s * (0.8 + r() * 0.5), s], color: ['#4f6f3a', '#5f7d45', '#435f35', '#6f874c'][i % 4] };
    });
    return group(0, 0, 0, instanced(new THREE.CylinderGeometry(0.014, 0.02, 0.3, 5), mat('#6b4a36'), trunks), instanced(clumpGeometry('tree', 46), leafMat('tree'), crowns));
  }

  // 花壇：芝生の上に色とりどりの花
  function flowers({ step = 3 } = {}) {
    const r = rng(31);
    const spots = [];
    for (const a of (data.areas ?? []).filter((x) => x.k === 'garden')) spots.push(...scatter(a.o, step, r, 1));
    return instanced(new THREE.SphereGeometry(1, 6, 4), mat('#ffffff'), spots.map(([x, z], i) => ({ position: [x * S, 0.1, z * S], scale: 0.035, color: ['#e94f6b', '#f2c53d', '#f08a3c', '#ffffff', '#c45ad8'][i % 5] })));
  }

  // 大きな屋根の一部（立体トラスの屋根）：高い柱の上に、上下2枚の面と縁のトラス
  function spaceFrame({ height = 30, depth = 7.6 } = {}) {
    const g = group();
    const frame = mat('#c9ccd0', { metalness: 0.4, roughness: 0.5 });
    for (const a of (data.areas ?? []).filter((x) => x.k === 'bigroof')) {
      const y0 = 0.07 + height * S * VY;
      const y1 = y0 + depth * S * VY;
      for (const y of [y0, y1]) g.add(mesh(footprint(a.o, 0.4 * S, y), frame));
      // 面の格子（上下をつなぐ斜めの部材のかわりに、細い柱を並べる）
      const r = rng(37);
      const nodes = scatter(a.o, 10.8, () => 0.5 + (r() - 0.5) * 0.01, 0);
      g.add(instanced(new THREE.CylinderGeometry(0.004, 0.004, 1, 4), frame, nodes.map(([x, z]) => ({ position: [x * S, (y0 + y1) / 2, z * S], scale: [1, y1 - y0, 1] }))));
      // 縁
      for (let i = 0; i < a.o.length; i++) {
        const [x1, z1] = a.o[i];
        const [x2, z2] = a.o[(i + 1) % a.o.length];
        for (const y of [y0, y1]) g.add(beam([x1 * S, y, z1 * S], [x2 * S, y, z2 * S], 0.008, frame, 0.008, 4));
      }
      // 支える柱
      const xs = a.o.map((p) => p[0]);
      const zs = a.o.map((p) => p[1]);
      for (const [x, z] of [[Math.min(...xs) + 4, (Math.min(...zs) + Math.max(...zs)) / 2], [Math.max(...xs) - 4, (Math.min(...zs) + Math.max(...zs)) / 2]]) {
        g.add(mesh(new THREE.CylinderGeometry(1.6 * S, 1.9 * S, height * S * VY, 10), mat('#d4d0c6'), x * S, 0.07 + (height * S * VY) / 2, z * S));
      }
    }
    return g;
  }

  // 工事中の敷地：土・仮囲い・鉄骨の柱と床・タワークレーン
  function construction({ floors = 8 } = {}) {
    const g = group();
    for (const a of (data.areas ?? []).filter((x) => x.k === 'construction')) {
      g.add(mesh(footprint(a.o, 0.01, 0.073), mat('#a8916f')));
      // 仮囲い（白い板）
      for (let i = 0; i < a.o.length; i++) {
        const [x1, z1] = a.o[i];
        const [x2, z2] = a.o[(i + 1) % a.o.length];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const m = mesh(new THREE.BoxGeometry(len * S, 3 * S * VY, 0.3 * S), mat('#eef0f0'), ((x1 + x2) / 2) * S, 0.07 + 1.5 * S * VY, ((z1 + z2) / 2) * S);
        m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        g.add(m);
      }
      // 鉄骨：敷地の中ほどの四角に、柱と各階の床
      const xs = a.o.map((p) => p[0]);
      const zs = a.o.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const w = (Math.max(...xs) - Math.min(...xs)) * 0.45;
      const d = (Math.max(...zs) - Math.min(...zs)) * 0.45;
      const steel = mat('#b0563a', { metalness: 0.3 });
      const cols = [];
      for (let i = 0; i <= 4; i++) for (let k = 0; k <= 3; k++) {
        const x = cx - w / 2 + (w * i) / 4;
        const z = cz - d / 2 + (d * k) / 3;
        if (pointInPolygon([x, z], a.o)) cols.push({ position: [x * S, 0.07 + floors * 2 * S * VY, z * S], scale: [1, (floors * 4 * S * VY) / 0.2, 1] });
      }
      g.add(instanced(new THREE.BoxGeometry(0.6 * S, 0.2, 0.6 * S), steel, cols));
      for (let f = 1; f <= floors; f++) g.add(mesh(new THREE.BoxGeometry(w * S, 0.25 * S, d * S), mat('#9aa0a6'), cx * S, 0.07 + f * 4 * S * VY, cz * S));
      // タワークレーン（2基）
      for (const [dx, dz, rot] of [[-w * 0.6, -d * 0.2, 0.6], [w * 0.55, d * 0.3, 2.4]]) {
        const h = (floors * 4 + 22) * S * VY;
        const crane = group((cx + dx) * S, 0.07, (cz + dz) * S);
        crane.add(mesh(new THREE.BoxGeometry(1.6 * S, h, 1.6 * S), mat('#e0b230'), 0, h / 2, 0));
        const jib = group(0, h, 0, mesh(new THREE.BoxGeometry(40 * S, 1.2 * S, 1.2 * S), mat('#e0b230'), 12 * S, 0, 0), mesh(new THREE.BoxGeometry(4 * S, 3 * S, 3 * S), mat('#d8d4cc'), -8 * S, 0, 0));
        jib.rotation.y = rot;
        crane.add(jib);
        g.add(crane);
      }
    }
    return g;
  }

  // 高架のホーム：線路の高さの上に低い床。屋根つき（roof）なら、中ほどに屋根と柱
  function platforms(lines, { roof = true } = {}) {
    const g = group();
    const slab = mat('#c4bfb5');
    const roofMat = mat('#aeb6bd', { side: THREE.DoubleSide });
    const posts = [];
    for (const p of (data.platforms ?? []).filter((x) => !lines || lines.includes(x.line))) {
      const top = p.h + 1.0;
      g.add(mesh(footprint(p.o, 1.4 * S * VY, 0.07 + (p.h - 0.4) * S * VY), slab));
      if (!roof) continue;
      g.add(mesh(footprint(p.o, 0.35 * S * VY, 0.07 + (top + 4.2) * S * VY), roofMat));
      // 柱：いちばん遠い2点を結ぶ線にそって
      let a = p.o[0];
      let b = p.o[0];
      for (const q of p.o) for (const r of p.o) if (Math.hypot(q[0] - r[0], q[1] - r[1]) > Math.hypot(a[0] - b[0], a[1] - b[1])) [a, b] = [q, r];
      const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const cx = p.o.reduce((s0, q) => s0 + q[0], 0) / p.o.length;
      const cz = p.o.reduce((s0, q) => s0 + q[1], 0) / p.o.length;
      for (let d = -len / 2 + 6; d < len / 2 - 6; d += 12) {
        const x = cx + ((b[0] - a[0]) / len) * d;
        const z = cz + ((b[1] - a[1]) / len) * d;
        if (pointInPolygon([x, z], p.o)) posts.push({ position: [x * S, 0.07 + (top + 2.1) * S * VY, z * S], scale: [1, (4.2 * S * VY) / 0.2, 1] });
      }
    }
    g.add(instanced(new THREE.CylinderGeometry(0.4 * S, 0.4 * S, 0.2, 6), mat('#8a9096'), posts));
    return g;
  }

  // かまぼこ形（ドーム状）の屋根：a から b まで、半径 r、ホームの高さ y から
  function vault({ a, b, r, y }, { color = '#93a69b', ribs = 8 } = {}) {
    const g = group();
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const holder = group(((a[0] + b[0]) / 2) * S, 0.07 + y * S * VY, ((a[1] + b[1]) / 2) * S);
    holder.rotation.y = angle;
    const shell = mesh(new THREE.CylinderGeometry(r * S, r * S, len * S, 28, 1, true, 0, Math.PI), mat(color, { side: THREE.DoubleSide, metalness: 0.2, roughness: 0.6 }));
    shell.rotation.z = Math.PI / 2;
    shell.scale.set(VY, 1, 1);
    holder.add(shell);
    // 骨組みのリブ
    const rib = mat('#5f6b66');
    for (let i = 0; i <= ribs; i++) {
      const x = (-len / 2 + (len * i) / ribs) * S;
      const t = mesh(new THREE.TorusGeometry(r * S, 0.35 * S, 4, 24, Math.PI), rib, x, 0, 0);
      t.rotation.y = Math.PI / 2;
      t.scale.set(1, VY, 1);
      holder.add(t);
    }
    g.add(holder);
    return g;
  }

  // 半円のアーチ：線路が出入りする建物の側面（c 中心、w 幅、angle 線路の向き、y0 下の高さ、h 開口の高さ）
  function archFace({ c, w, angle }, { y0 = 7.5, h = 13, color = '#e7e0d2', depth = 1.6 } = {}) {
    const r = w / 2;
    const W = w + 8;
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0);
    shape.lineTo(W / 2, 0);
    shape.lineTo(W / 2, h);
    shape.lineTo(-W / 2, h);
    shape.closePath();
    const hole = new THREE.Shape();
    const spring = Math.max(0.2, h - r - 0.8);
    hole.moveTo(-r, 0);
    hole.lineTo(-r, spring);
    hole.absarc(0, spring, r, Math.PI, 0, true);
    hole.lineTo(r, 0);
    hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    geo.scale(S, S * VY, S);
    const m = mesh(geo, mat(color), c[0] * S, 0.07 + y0 * S * VY, c[1] * S);
    // 線路の向きに垂直な面にする
    m.rotation.y = angle;
    // アーチのふち
    const ring = mesh(new THREE.TorusGeometry(r * S, 0.6 * S, 6, 24, Math.PI), mat('#b9a98c'), 0, spring * S * VY, (depth / 2 + 0.1) * S);
    ring.scale.set(1, VY, 1);
    m.add(ring);
    return m;
  }

  const center = (() => {
    const xs = ISLAND.map((p) => p[0]);
    const zs = ISLAND.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  })();

  return { S, VY, data, center, platforms, vault, archFace, areas, construction, woods, flowers, spaceFrame, scatter, insideIsland, insideBuilding, pointInPolygon, footprint, wallMat, setWindowUV, building, buildingsWhere, site, along, roads, railways, trains, moveTrains, trees, people, movePeople, lamps, setNight, polyline, vehicle };
}
