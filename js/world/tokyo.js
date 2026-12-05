// 東京の駅前：勉強時間（分）に合わせて、赤れんがの駅舎と丸の内の高いビルが建ち、電車と新幹線が行き交う
// 建物の形は PLATEAU の LOD2（千代田区 2025年度）、道路・鉄道は OpenStreetMap から
import { StagedWorld, ambience, group } from './kit.js';
import { getWorld } from './worlds.js';
import { TOKYO_LOD2 } from './tokyo-lod2.js';
import { TOKYO_MAP } from './tokyo-map.js';
import { makeCity } from './city-kit.js';

const STATION_ID = 90; // 赤れんがの駅舎（南北のドームつき）
const SHEDS = [14, 21, 30, 31, 43, 45, 76, 83, 91, 105]; // ホームの屋根（線路の上）
const data = {
  ...TOKYO_MAP,
  island: TOKYO_LOD2.island,
  buildings: TOKYO_LOD2.buildings.map((b) => ({ id: b.id, o: b.edge, h: b.top, base: 0, lod2: { wall: b.wall, roof: b.roof } })),
};
const city = makeCity(data, { S: 0.026, VY: 1.1 });
const special = (b) => b.id === STATION_ID || SHEDS.includes(b.id);
const low = (b) => !special(b) && b.h < 25;
const mid = (b) => !special(b) && b.h >= 25 && b.h < 80;
const tall = (b) => !special(b) && b.h >= 80;

export default class Tokyo extends StagedWorld {
  static staticParts = ['site', 'roads', 'areas', 'rails', 'sheds', 'low', 'mid', 'trees', 'tall', 'station', 'lamps'];

  constructor(scene) {
    const parts = {
      site: city.site(),
      roads: city.roads(),
      areas: city.areas(),
      rails: city.railways(),
      sheds: city.buildingsWhere((b) => SHEDS.includes(b.id), { roofOnly: true, color: '#b7bec4' }),
      low: city.buildingsWhere(low),
      mid: city.buildingsWhere(mid),
      trees: group(0, 0, 0, city.trees({ minWidth: 14, step: 18, max: 50 }), city.woods({ step: 9, max: 160 })),
      tall: city.buildingsWhere(tall),
      // 赤れんがの壁に、窓の模様。屋根（ドーム）は暗い灰色
      station: city.buildingsWhere((b) => b.id === STATION_ID, { color: '#a4523a', roofColor: '#4a4e54' }),
      lamps: city.lamps({ step: 26 }),
      trains: city.trains([
        { line: 'rail', cars: 6, length: 20, body: '#d8dbe0', stripe: '#8fc31f', phase: 0, period: 50, side: 0 },
        { line: 'jr', cars: 6, length: 20, body: '#d8dbe0', stripe: '#e8772e', phase: 0.4, period: 54, side: 0 },
        { line: 'shinkansen', cars: 8, length: 25, width: 3.3, body: '#f6f6f4', stripe: '#1f4f9a', phase: 0.7, period: 64, side: 0 },
      ]),
      people: group(0, 0, 0, city.people({ count: 120 })),
      complete: group(),
    };
    super(scene, getWorld('tokyo').stages, parts);
    this.root.position.set(-city.center[0] * city.S, 0, -city.center[1] * city.S);
  }

  tick(minutes, time) {
    city.setNight(minutes >= 600 && ambience.night);
    city.moveTrains(this.parts.trains, time);
    city.movePeople(this.parts.people.children[0], time);
  }
}
