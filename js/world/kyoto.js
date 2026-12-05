// 京都の駅前：勉強時間（分）に合わせて、駅ビルと白い塔のある駅前が建ち、電車が行き交う
// 建物の形は PLATEAU の LOD2、道路・鉄道・広場は OpenStreetMap から
import { StagedWorld, ambience, group, mat } from './kit.js';
import { getWorld } from './worlds.js';
import { KYOTO_LOD2 } from './kyoto-lod2.js';
import { KYOTO_MAP } from './kyoto-map.js';
import { makeCity } from './city-kit.js';

const TOWER_ID = 243; // 白い塔（いちばん高い）
const STATION_ID = 260; // 駅ビル
const data = {
  ...KYOTO_MAP,
  island: KYOTO_LOD2.island,
  buildings: KYOTO_LOD2.buildings.map((b) => ({ id: b.id, o: b.edge, h: b.top, base: 0, lod2: { wall: b.wall, roof: b.roof } })),
};
const city = makeCity(data, { S: 0.032, VY: 1.1 });
const special = (b) => b.id === TOWER_ID || b.id === STATION_ID;
const low = (b) => !special(b) && b.h < 15;
const mid = (b) => !special(b) && b.h >= 15 && b.h < 35;
const tall = (b) => !special(b) && b.h >= 35;

export default class Kyoto extends StagedWorld {
  static staticParts = ['site', 'roads', 'areas', 'rails', 'low', 'mid', 'trees', 'tall', 'stationBuilding', 'tower', 'lamps'];

  constructor(scene) {
    const parts = {
      site: city.site(),
      roads: city.roads(),
      areas: city.areas(),
      rails: city.railways(),
      low: city.buildingsWhere(low),
      mid: city.buildingsWhere(mid),
      trees: city.trees({ minWidth: 14, step: 20, max: 40 }),
      tall: city.buildingsWhere(tall),
      stationBuilding: city.buildingsWhere((b) => b.id === STATION_ID, { glass: true, color: '#c9d0d6' }),
      tower: city.buildingsWhere((b) => b.id === TOWER_ID, { color: '#f3f1ed', plain: true }),
      lamps: city.lamps({ step: 26 }),
      trains: city.trains([
        { line: 'jr', cars: 5, length: 20, body: '#d8dbe0', stripe: '#1f5fa8', phase: 0, period: 50, side: 0 },
        { line: 'shinkansen', cars: 6, length: 25, width: 3.3, body: '#f6f6f4', stripe: '#1f4f9a', phase: 0.4, period: 64, side: 0 },
        { line: 'kintetsu', cars: 4, length: 20, body: '#e8e4da', stripe: '#c0392b', phase: 0.7, period: 56, side: 0 },
      ]),
      people: group(0, 0, 0, city.people({ count: 100 })),
      complete: group(),
    };
    super(scene, getWorld('kyoto').stages, parts);
    this.root.position.set(-city.center[0] * city.S, 0, -city.center[1] * city.S);
    // 完成すると、夜は白い塔がライトアップされる
    this.parts.tower.traverse((o) => {
      if (o.isMesh && !this.towerMat) this.towerMat = o.material;
    });
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    city.setNight(night);
    if (this.towerMat) {
      this.towerMat.emissive.set(night ? '#fff1d6' : '#000000');
      this.towerMat.emissiveIntensity = night ? 0.55 : 0;
    }
    city.moveTrains(this.parts.trains, time);
    city.movePeople(this.parts.people.children[0], time);
  }
}
