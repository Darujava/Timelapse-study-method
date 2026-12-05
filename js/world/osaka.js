// 大阪の駅前：勉強時間（分）に合わせて、ふたつの高いビルにはさまれた駅と、線路をおおう大きな屋根ができていく
// まわりの建物は PLATEAU（LOD2・LOD1）、道路・鉄道・ホームは OpenStreetMap から。大屋根は PLATEAU の輪郭・高さに合わせた手作り
import { StagedWorld, ambience, group, mesh, mat, THREE } from './kit.js';
import { getWorld } from './worlds.js';
import { OSAKA_LOD2 } from './osaka-lod2.js';
import { OSAKA_MAP } from './osaka-map.js';
import { makeCity } from './city-kit.js';

const NORTH_GATE = 87; // 北の高いビル
const SOUTH_GATE = 104; // 南の高いビル
const data = {
  ...OSAKA_MAP,
  island: OSAKA_LOD2.island,
  buildings: OSAKA_LOD2.buildings.map((b) => ({ id: b.id, o: b.edge, h: b.top, base: 0, ...(b.lod1 ? {} : { lod2: { wall: b.wall, roof: b.roof } }) })),
};
const city = makeCity(data, { S: 0.026, VY: 1.1 });
const gate = (b) => b.id === NORTH_GATE || b.id === SOUTH_GATE;
const low = (b) => !gate(b) && b.h < 20;
const mid = (b) => !gate(b) && b.h >= 20 && b.h < 60;
const tall = (b) => !gate(b) && b.h >= 60;

// 大屋根（PLATEAU の輪郭から）：長さ約185m（線路の向き）、幅約100m、てっぺん約49m。幅の向きにゆるく曲がるガラスの屋根
const ROOF_GLASS = new THREE.MeshStandardMaterial({ color: '#cfe3ee', transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide, emissive: '#000000' });
const ROOF = { c: [-16.7 + -0.847 * 5.8 + 0.531 * -8.7, -18.5 + 0.531 * 5.8 + 0.847 * -8.7], axis: [-0.847, 0.531], L: 185, W: 100, top: 49, sag: 8 };

function bigRoof() {
  const { S, VY } = city;
  const g = group(ROOF.c[0] * S, 0.07, ROOF.c[1] * S);
  g.rotation.y = Math.atan2(ROOF.axis[0], ROOF.axis[1]); // 中の z を線路の向きにそろえる
  const r = (ROOF.W ** 2 / 4 + ROOF.sag ** 2) / (2 * ROOF.sag);
  const yAt = (x) => ROOF.top - r + Math.sqrt(r * r - x * x); // 幅の位置 x（メートル）での高さ
  // 曲がった帯の形を、長さの向きに押し出す
  const band = (thick, depth) => {
    const shape = new THREE.Shape();
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const x = -ROOF.W / 2 + (ROOF.W * i) / n;
      const p = [x * S, yAt(x) * S * VY];
      if (i === 0) shape.moveTo(...p);
      else shape.lineTo(...p);
    }
    for (let i = n; i >= 0; i--) {
      const x = -ROOF.W / 2 + (ROOF.W * i) / n;
      shape.lineTo(x * S, (yAt(x) - thick) * S * VY);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: depth * S, bevelEnabled: false });
    geo.translate(0, 0, (-depth / 2) * S);
    return geo;
  };
  const glass = mesh(band(0.4, ROOF.L), ROOF_GLASS);
  glass.castShadow = false;
  g.add(glass);
  // 白い骨組み：幅の向きのアーチ（9mおき）と、長さの向きの線
  const white = mat('#f4f5f5', { roughness: 0.5 });
  const rib = band(1.4, 0.8);
  for (let z = -ROOF.L / 2; z <= ROOF.L / 2 + 0.1; z += ROOF.L / 20) {
    const m = mesh(rib, white, 0, 0.002, z * S);
    g.add(m);
  }
  for (let x = -ROOF.W / 2; x <= ROOF.W / 2 + 0.1; x += ROOF.W / 10) {
    g.add(mesh(new THREE.BoxGeometry(0.5 * S, 0.6 * S * VY, ROOF.L * S), white, x * S, (yAt(x) + 0.1) * S * VY, 0));
  }
  // 屋根を支える太い柱（ホームの上）
  for (const x of [-ROOF.W * 0.28, ROOF.W * 0.28]) {
    for (const z of [-ROOF.L * 0.33, 0, ROOF.L * 0.33]) {
      const h = yAt(x) - 1;
      g.add(mesh(new THREE.CylinderGeometry(1.2 * S, 1.6 * S, h * S * VY, 12), white, x * S, (h / 2) * S * VY, z * S));
    }
  }
  // 線路の上をまたぐ橋の駅舎（3階のコンコース）と、その上の広場（5階あたり）
  const concourse = city.wallMat('#dfe5ea', true);
  const bridge = mesh(city.setWindowUV(new THREE.BoxGeometry(ROOF.W * S, 8 * S * VY, 34 * S)), concourse, 0, 15 * S * VY, -ROOF.L * 0.22 * S);
  g.add(bridge);
  g.add(mesh(new THREE.BoxGeometry((ROOF.W + 4) * S, 0.8 * S * VY, 44 * S), mat('#e9e4da'), 0, 22 * S * VY, -ROOF.L * 0.22 * S));
  // 広場の手すりと、時計の柱
  g.add(mesh(new THREE.BoxGeometry((ROOF.W + 4) * S, 1.2 * S * VY, 0.4 * S), mat('#b9c3cb', { transparent: true, opacity: 0.7 }), 0, 23 * S * VY, (-ROOF.L * 0.22 + 22) * S));
  const clock = group(0, 26 * S * VY, -ROOF.L * 0.22 * S);
  clock.add(mesh(new THREE.CylinderGeometry(0.4 * S, 0.4 * S, 6 * S * VY, 8), mat('#555b60'), 0, -2 * S * VY, 0));
  const face = mesh(new THREE.CylinderGeometry(2.2 * S, 2.2 * S, 0.5 * S, 24), mat('#ffffff'), 0, 1.6 * S * VY, 0);
  face.rotation.x = Math.PI / 2;
  clock.add(face);
  g.add(clock);
  return g;
}

export default class Osaka extends StagedWorld {
  static staticParts = ['site', 'roads', 'areas', 'rails', 'low', 'mid', 'trees', 'tall', 'gates', 'roof', 'lamps'];

  constructor(scene) {
    const parts = {
      site: city.site(),
      roads: city.roads(),
      areas: city.areas(),
      rails: group(0, 0, 0, city.railways(), city.platforms(null)),
      low: city.buildingsWhere(low),
      mid: city.buildingsWhere(mid),
      trees: city.trees({ minWidth: 14, step: 22, max: 40 }),
      tall: city.buildingsWhere(tall),
      gates: city.buildingsWhere(gate, { glass: true, color: '#c4ccd3' }),
      roof: bigRoof(),
      lamps: city.lamps({ step: 28 }),
      trains: city.trains([
        { line: 'jr', cars: 6, length: 20, body: '#d8dbe0', stripe: '#1f5fa8', phase: 0, period: 52, side: 2 },
        { line: 'jr', cars: 6, length: 20, body: '#d8dbe0', stripe: '#1f5fa8', phase: 0.5, period: 52, side: -2, reverse: true },
        { line: 'rail', cars: 5, length: 20, body: '#e8772e', phase: 0.25, period: 46, side: 0 },
      ]),
      people: group(0, 0, 0, city.people({ count: 110 })),
      complete: group(),
    };
    super(scene, getWorld('osaka').stages, parts);
    this.root.position.set(-city.center[0] * city.S, 0, -city.center[1] * city.S);
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    city.setNight(night);
    // 夜は大屋根がほんのり光る
    ROOF_GLASS.emissive.set(night ? '#9fc4e0' : '#000000');
    ROOF_GLASS.emissiveIntensity = night ? 0.45 : 0;
    city.moveTrains(this.parts.trains, time);
    city.movePeople(this.parts.people.children[0], time);
  }
}
