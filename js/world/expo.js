// 万博の公園：勉強時間（分）に合わせて、公園の芝生・池・森が育ち、大きな塔が少しずつ立ち上がる
// 公園の道・池・森・建物の形は OpenStreetMap から。塔は公表されている大きさをもとにした手作りの模型
import { StagedWorld, ambience, group } from './kit.js';
import { getWorld } from './worlds.js';
import { EXPO } from './expo-data.js';
import { makeCity } from './city-kit.js';
import { makeTower } from './expo-tower.js';

const city = makeCity(EXPO, { S: 0.028, VY: 1.15 });

export default class Expo extends StagedWorld {
  static staticParts = ['site', 'lawns', 'paths', 'water', 'woods', 'flowers', 'buildings', 'bigroof', 'towerBase', 'towerBody', 'towerArms', 'towerFaces', 'golden', 'lamps'];

  constructor(scene) {
    const tower = makeTower(city);
    // 塔は主役なので、少し大きめにする
    for (const key of ['base', 'body', 'arms', 'faces', 'golden']) tower[key].scale.setScalar(1.25);
    const parts = {
      site: city.site({ top: '#cfc8b8' }),
      lawns: city.areas(['grass', 'square', 'parking']),
      paths: city.roads(),
      water: city.areas(['water']),
      woods: group(0, 0, 0, city.areas(['forest']), city.woods({ step: 7, max: 900 })),
      flowers: group(0, 0, 0, city.areas(['garden']), city.flowers()),
      buildings: city.buildingsWhere(() => true),
      bigroof: city.spaceFrame({ height: 30, depth: 7.6 }),
      towerBase: tower.base,
      towerBody: tower.body,
      towerArms: tower.arms,
      towerFaces: tower.faces,
      golden: tower.golden,
      lamps: city.lamps({ step: 30 }),
      people: group(0, 0, 0, city.people({ count: 110 })),
      complete: group(),
    };
    super(scene, getWorld('expo').stages, parts);
    this.root.position.set(-city.center[0] * city.S, 0, -city.center[1] * city.S);
    this.eyeMat = tower.eyeMat;
  }

  tick(minutes, time) {
    const night = minutes >= 600 && ambience.night;
    city.setNight(night);
    // 完成すると、夜は金色の顔の目が光る
    this.eyeMat.emissive.set(night ? '#bfe3ff' : '#000000');
    this.eyeMat.emissiveIntensity = night ? 2 : 0;
    city.movePeople(this.parts.people.children[0], time);
  }
}
