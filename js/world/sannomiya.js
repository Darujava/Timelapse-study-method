// 三宮の街：勉強時間（分）に合わせて、神戸・三宮の駅のまわりが建ち、電車が行き交う
// 建物・鉄道・道路の形は OpenStreetMap のデータから作る（高さは高さ・階数のタグから）
import { StagedWorld, ambience, group } from './kit.js';
import { getWorld } from './worlds.js';
import { SANNOMIYA } from './sannomiya-data.js';
import { makeCity } from './city-kit.js';

const city = makeCity(SANNOMIYA, { S: 0.04, VY: 1.15 });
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
        city.buildingsWhere((b) => b.name === '神戸阪急ビル東館', { glass: true, color: '#cdd5dc' }),
        city.buildingsWhere((b) => b.id === 'hankyu-podium', { color: '#e7e0d2' }),
        ...SANNOMIYA.station.arches.map((a) => city.archFace(a, { y0: 7.5, h: 13 })),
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
