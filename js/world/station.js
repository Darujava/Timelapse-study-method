// 駅前：勉強時間（分）に合わせて、駅前の街が順に建ち、にぎわっていく（建物の形は PLATEAU を加工）
import { StagedWorld, ambience, group, mergeStatic } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './station-parts.js';
import * as life from './station-life.js';

export default class Station extends StagedWorld {
  static staticParts = ['site', 'roads', 'plaza', 'tracks', 'railway', 'terminal', 'low', 'mid', 'trees', 'statue', 'tall', 'landmark', 'lamps', 'parked'];

  constructor(scene) {
    const parts = {
      site: p.site(),
      roads: p.roads(),
      plaza: p.plaza(),
      tracks: p.tracks(),
      railway: p.railway(),
      station: group(0, 0, 0, p.buildingsWhere(p.KIND.station), p.stationHouse()),
      terminal: p.buildingsWhere(p.KIND.terminal),
      parked: life.terminalVehicles(),
      low: p.buildingsWhere(p.KIND.low),
      mid: p.buildingsWhere(p.KIND.mid),
      trees: life.trees(),
      statue: life.statue(),
      tall: p.buildingsWhere(p.KIND.tall),
      landmark: p.buildingsWhere(p.KIND.landmark),
      lamps: life.lamps(),
      trams: life.trams(),
      trains: life.trains(),
      traffic: life.traffic(),
      people: group(0, 0, 0, life.people()),
      complete: group(),
    };
    super(scene, getWorld('station').stages, parts);
    // 駅舎は、時計の針だけ残してまとめる
    this.clock = parts.station.children[1].userData;
    mergeStatic(parts.station, [this.clock.hour, this.clock.minute]);
    // 乗り物が動けるはんい（大通りは駅前から東へ）
    for (const v of parts.traffic.children) {
      const { lane } = v.userData;
      const [a, b] = life.span(lane.axis, lane.at);
      v.userData.range = lane.axis === 'x' ? [Math.max(a, p.AVENUE.x0 + 4), b] : [a, b];
    }
    for (const t of parts.trams.children) {
      const [a, b] = life.span('x', t.userData.z);
      t.userData.range = [Math.max(a, p.AVENUE.x0 + 18), b - 9];
    }
  }

  tick(minutes, time) {
    // 完成すると、夕方と夜に窓と街灯がともる
    const lit = minutes >= 600 && ambience.night;
    p.WINDOW.lit.value = lit ? 1 : 0;
    life.LAMP.emissive.set(lit ? '#ffd98a' : '#000000');
    life.LAMP.emissiveIntensity = lit ? 1.2 : 0;

    // 駅舎の時計は今の時刻を指す
    const now = new Date();
    this.clock.hour.rotation.z = -((now.getHours() % 12) / 12 + now.getMinutes() / 720) * Math.PI * 2;
    this.clock.minute.rotation.z = -(now.getMinutes() / 60) * Math.PI * 2;

    const { trams, trains, traffic, people } = this.parts;
    // 駅の列車：ホームの端まで行ったら折り返す（端でゆっくりになる）
    for (const t of trains.children) {
      const { offset, speed, phase, range } = t.userData;
      const [a, b] = range;
      const u = (time * speed + phase) % 2;
      const k = u < 1 ? u : 2 - u;
      const eased = (1 - Math.cos(k * Math.PI)) / 2;
      const pt = p.railPoint(offset, a + (b - a) * eased);
      t.position.set(pt[0] * p.S, t.position.y, pt[1] * p.S);
    }
    // 路面電車：端まで行ったら折り返す（電停の近くでゆっくりになる）
    for (const t of trams.children) {
      const [a, b] = t.userData.range;
      const u = (time * 0.025 + t.userData.phase) % 2;
      const k = u < 1 ? u : 2 - u;
      const eased = k - Math.sin(k * Math.PI * 2) / (Math.PI * 2) * 0.6;
      const x = a + (b - a) * (t.userData.dir > 0 ? eased : 1 - eased);
      t.position.x = x * p.S;
    }
    // 車とバス：流れて、端まで行ったら反対の端から出てくる
    for (const v of traffic.children) {
      const { lane, offset, speed, range } = v.userData;
      const [a, b] = range;
      const k = (((time * speed + offset) % 1) + 1) % 1;
      const s = lane.dir > 0 ? a + (b - a) * k : b - (b - a) * k;
      if (lane.axis === 'x') v.position.set(s * p.S, v.position.y, lane.at * p.S);
      else v.position.set(lane.at * p.S, v.position.y, s * p.S);
    }
    life.movePeople(people.children[0], time);
  }
}
