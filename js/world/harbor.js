// 港町：勉強時間（分）に合わせて家並みが増え、港がにぎわう
import { StagedWorld, mergeStatic, ambience } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './harbor-parts.js';

export default class Harbor extends StagedWorld {
  static staticParts = ['island', 'road', 'quay', 'houses', 'market', 'uptown', 'complete'];
  constructor(scene) {
    const windowMat = p.makeWindowMat();
    super(scene, getWorld('harbor').stages, {
      island: p.island(),
      road: p.road(),
      quay: p.quay(),
      houses: p.houses(windowMat),
      boats: p.boats(),
      market: p.market(),
      uptown: p.uptown(windowMat),
      lighthouse: p.lighthouse(),
      church: p.church(),
      fishing: p.fishing(),
      gulls: p.gulls(),
      yacht: p.yacht(),
      ferry: p.ferry(windowMat),
      complete: p.lamps(),
    });
    this.windowMat = windowMat;
    // 動く部品も、中身どうしは動かないのでまとめる（回る光・時計の針・羽は別）
    const { boats, fishing, yacht, ferry, lighthouse, church } = this.parts;
    boats.children.forEach((b) => mergeStatic(b));
    [fishing, yacht, ferry].forEach((b) => mergeStatic(b));
    mergeStatic(lighthouse, [lighthouse.userData.rotor]);
    mergeStatic(church, [church.userData.hand]);
  }

  tick(minutes, time) {
    const { boats, fishing, yacht, ferry, gulls, lighthouse, church } = this.parts;
    const lit = minutes >= 600;

    // 舟は波にゆられる
    boats.children.forEach((b, i) => {
      b.position.y = p.SEA_Y + 0.2 + Math.sin(time * 1.4 + i) * 0.05;
      b.rotation.z = Math.sin(time * 1.1 + i) * 0.06;
    });
    for (const [b, k] of [[fishing, 0.18], [yacht, 0.15], [ferry, 0.25]]) {
      b.position.y = p.SEA_Y + k + Math.sin(time * 0.9 + b.position.x) * 0.04;
      b.rotation.z = Math.sin(time * 0.8 + b.position.z) * 0.03;
    }

    // カモメ：港の上を回る
    gulls.children.forEach((bird) => {
      const { left, right, phase, radius } = bird.userData;
      const a = time * 0.3 + phase;
      bird.position.set(Math.cos(a) * radius, 3.2 + Math.sin(time + phase) * 0.4, 3 + Math.sin(a) * radius * 0.6);
      bird.rotation.y = -a;
      const flap = Math.sin(time * 5 + phase) * 0.5;
      left.rotation.z = flap;
      right.rotation.z = -flap;
    });

    // 時計の針は、今の時刻に合わせる
    const now = new Date();
    church.userData.hand.rotation.z = -((now.getHours() % 12) / 12 + now.getMinutes() / 720) * Math.PI * 2;

    // 完成：灯台の光が回り、窓に明かりがともる
    const { lamp, rotor, beamMat } = lighthouse.userData;
    lamp.material.emissive.set(lit ? '#ffd770' : '#000000');
    beamMat.opacity = lit ? 0.16 : 0;
    rotor.rotation.y = time * 0.6;
    const windows = lit && ambience.night;
    this.windowMat.emissive.set(windows ? '#ffbf5a' : '#000000');
    this.windowMat.emissiveIntensity = windows ? 0.9 : 0;
  }
}
