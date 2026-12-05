// 三宮の街：勉強時間（分）に合わせて、神戸・三宮の駅のまわりが建ち、電車が行き交う
// 建物・鉄道・道路の形は OpenStreetMap のデータから作る（高さは高さ・階数のタグから）
import { StagedWorld, ambience, group, mesh, mat, THREE } from './kit.js';
import { getWorld } from './worlds.js';
import { SANNOMIYA } from './sannomiya-data.js';
import { makeCity } from './city-kit.js';

// 写真で確かめた形：駅ビルの低い部分はれんが色の6階ほど（線路は3階あたりを通る）
// 線路は低い部分の南側を通り、西のドーム屋根へ入る（低い部分は線路の北、塔の足もと）
const PODIUM = SANNOMIYA.buildings.find((b) => b.id === 'hankyu-podium');
{
  const st = (s0, t0) => [0.71 * s0 + 0.7 * t0, 0.7 * s0 - 0.71 * t0];
  const [s0, s1, t0, t1] = [-100, -84, -74, -12];
  PODIUM.o = [st(s0, t0), st(s1, t0), st(s1, t1), st(s0, t1)];
  PODIUM.h = 26;
  delete PODIUM.gap;
}
const city = makeCity(SANNOMIYA, { S: 0.04, VY: 1.15 });

// 東の面（フラワーロード側）：南寄りに2階分ほどのガラスのアーチ窓、北の角に丸い塔（てっぺんにふた）
function hankyuFront() {
  const { S, VY } = city;
  const g = group();
  const [, , c, d] = PODIUM.o; // c：東の面の南の角、d：北の角
  const len = Math.hypot(d[0] - c[0], d[1] - c[1]);
  const ux = (d[0] - c[0]) / len;
  const uz = (d[1] - c[1]) / len;
  const angle = -Math.atan2(uz, ux);
  const out = [uz, -ux]; // 面の外向き（東）
  // アーチ窓：幅 9m、下の高さ 1m、上は半円（てっぺん 14m）
  const W = 9;
  const top = 14;
  const r = W / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, top - r);
  shape.absarc(0, top - r, r, 0, Math.PI, false);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false });
  geo.scale(S, S * VY, S);
  const at = 7; // 南の角からの距離
  const px = c[0] + ux * at + out[0] * 0.4;
  const pz = c[1] + uz * at + out[1] * 0.4;
  const glass = mesh(geo, mat('#3b4a55', { roughness: 0.2, metalness: 0.3, transparent: true, opacity: 0.85 }), px * S, 0.07 + 1 * S * VY, pz * S);
  glass.rotation.y = angle;
  g.add(glass);
  // 窓の格子（縦の線）とふち
  const frame = mat('#d9cdb8');
  for (let i = -1; i <= 1; i++) {
    const m = mesh(new THREE.BoxGeometry(0.3 * S, (top - r + Math.sqrt(Math.max(0, r * r - (i * 2.2) ** 2)) - 1) * S * VY, 0.3 * S), frame);
    m.position.set((px + ux * i * 2.2 + out[0] * 0.5) * S, 0.07 + ((top - r + Math.sqrt(Math.max(0, r * r - (i * 2.2) ** 2))) / 2 + 0.5) * S * VY, (pz + uz * i * 2.2 + out[1] * 0.5) * S);
    m.rotation.y = angle;
    g.add(m);
  }
  const ring = mesh(new THREE.TorusGeometry(r * S, 0.45 * S, 6, 24, Math.PI), frame, (px + out[0] * 0.5) * S, 0.07 + (1 + top - r) * S * VY, (pz + out[1] * 0.5) * S);
  ring.rotation.y = angle;
  ring.scale.set(1, VY, 1);
  g.add(ring);
  // 北の角の丸い塔：れんが色の円柱、上に白っぽいふたと小さなガラスの塔
  const brick = city.wallMat('#8f6f58');
  const cyl = mesh(city.setWindowUV(new THREE.CylinderGeometry(6 * S, 6 * S, 30 * S * VY, 28)), brick, d[0] * S, 0.07 + 15 * S * VY, d[1] * S);
  g.add(cyl);
  g.add(mesh(new THREE.CylinderGeometry(7 * S, 6.6 * S, 1.2 * S * VY, 28), mat('#e5ddcf'), d[0] * S, 0.07 + 30.6 * S * VY, d[1] * S));
  g.add(mesh(new THREE.CylinderGeometry(2.2 * S, 2.2 * S, 4 * S * VY, 16), mat('#9fb4c0', { transparent: true, opacity: 0.8 }), d[0] * S, 0.07 + 33 * S * VY, d[1] * S));
  return g;
}
// 阪急の駅ビル：高い塔と、線路をまたぐ低い階（アーチの開口）
const STATION_BUILDING = (b) => b.name === '神戸阪急ビル東館' || b.id === 'hankyu-podium';
const low = (b) => !STATION_BUILDING(b) && b.h < 15;
const mid = (b) => !STATION_BUILDING(b) && b.h >= 15 && b.h < 40;
const tall = (b) => !STATION_BUILDING(b) && b.h >= 40;

export default class Sannomiya extends StagedWorld {
  static staticParts = ['site', 'roads', 'areas', 'construction', 'jr', 'hankyu', 'portliner', 'low', 'mid', 'trees', 'tall', 'stationBuilding', 'lamps'];

  constructor(scene) {
    const parts = {
      site: city.site(),
      roads: city.roads(),
      areas: city.areas(),
      construction: city.construction({ floors: 9 }),
      jr: group(0, 0, 0, city.railways(['jr']), city.platforms(['jr'])),
      hankyu: group(0, 0, 0, city.railways(['hankyu']), city.platforms(['hankyu'], { roof: false }), city.vault(SANNOMIYA.station.dome)),
      portliner: group(0, 0, 0, city.railways(['portliner']), city.platforms(['portliner'], { roof: false })),
      low: city.buildingsWhere(low),
      mid: city.buildingsWhere(mid),
      trees: city.trees({ minWidth: 14, step: 20, max: 36 }),
      tall: city.buildingsWhere(tall),
      stationBuilding: group(
        0, 0, 0,
        city.buildingsWhere((b) => b.name === '神戸阪急ビル東館', { glass: true, color: '#6f6152' }),
        city.buildingsWhere((b) => b.id === 'hankyu-podium', { color: '#8f6f58' }),
        hankyuFront(),
      ),
      lamps: city.lamps(),
      hankyuTrain: city.trains([
        { line: 'hankyu', cars: 4, length: 19, body: '#5e1a22', roof: '#e8e2d0', phase: 0, period: 56, side: 1.8 },
        { line: 'hankyu', cars: 4, length: 19, body: '#5e1a22', roof: '#e8e2d0', phase: 0.5, period: 56, side: -1.8, reverse: true },
      ]),
      jrTrain: city.trains([
        { line: 'jr', cars: 5, length: 20, body: '#c9ccd0', stripe: '#1f5fa8', phase: 0.25, period: 48, side: 2 },
        { line: 'jr', cars: 5, length: 20, body: '#c9ccd0', stripe: '#1f5fa8', phase: 0.75, period: 48, side: -2, reverse: true },
      ]),
      portTrain: city.trains([{ line: 'portliner', cars: 4, length: 8.5, width: 2.4, height: 3, body: '#f2f2f0', stripe: '#2e8b57', phase: 0.1, period: 40 }]),
      people: group(0, 0, 0, city.people({ count: 90 })),
      complete: group(),
    };
    super(scene, getWorld('sannomiya').stages, parts);
    // 島の形の中心が真ん中に来るよう動かす
    this.root.position.set(-city.center[0] * city.S, 0, -city.center[1] * city.S);
  }

  tick(minutes, time) {
    city.setNight(minutes >= 600 && ambience.night);
    const { hankyuTrain, jrTrain, portTrain, people } = this.parts;
    city.moveTrains(hankyuTrain, time);
    city.moveTrains(jrTrain, time);
    city.moveTrains(portTrain, time);
    city.movePeople(people.children[0], time);
  }
}
