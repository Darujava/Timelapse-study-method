// 雪山とロッジ：勉強時間（分）に合わせて雪景色が広がり、ロッジがにぎわう
import { StagedWorld, ambience, mergeStatic } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './snow-parts.js';

export default class Snow extends StagedWorld {
  static staticParts = ['island', 'snow', 'pines', 'path', 'snowman', 'lodge', 'mountain', 'cabins'];
  constructor(scene) {
    const windowMat = p.makeWindowMat();
    const lodge = p.lodge(windowMat);
    super(scene, getWorld('snow').stages, {
      island: p.island(),
      snow: p.snow(),
      pines: p.pines(),
      path: p.path(),
      snowman: p.snowman(),
      lodge,
      smoke: p.smoke(lodge),
      lake: p.lake(),
      mountain: p.mountain(),
      lift: p.lift(),
      sled: p.sled(),
      cabins: p.cabins(windowMat),
      aurora: p.aurora(),
      complete: p.snowfall(),
    });
    this.windowMat = windowMat;
    const { lift, lake, sled } = this.parts;
    mergeStatic(lift, lift.userData.chairs);
    lift.userData.chairs.forEach((c) => mergeStatic(c));
    mergeStatic(lake, [lake.userData.skater]);
    mergeStatic(sled.userData.s);
  }

  tick(minutes, time, moving) {
    const { smoke, lake, lift, sled, aurora, complete } = this.parts;
    // 暖炉に火が入ったら、窓に明かりがともる
    const lit = minutes >= 90;
    this.windowMat.emissive.set(lit ? '#ffb45a' : '#000000');
    this.windowMat.emissiveIntensity = lit ? 0.8 : 0;

    if (moving) {
      // 煙：ゆらゆらと上って消える
      const pos = smoke.geometry.attributes.position;
      const { base, seeds } = smoke.userData;
      for (let i = 0; i < pos.count; i++) {
        const k = (time * 0.25 + seeds[i]) % 1;
        pos.setXYZ(i, base.x + Math.sin(time + i) * 0.15 * k + k * 0.6, base.y + k * 2.4, base.z + Math.cos(time * 0.7 + i) * 0.15 * k);
      }
      pos.needsUpdate = true;

      // 雪：ゆっくり落ちる
      const flakes = complete.userData.flakes.geometry.attributes.position;
      for (let i = 0; i < flakes.count; i++) {
        let y = flakes.getY(i) - 0.012;
        if (y < 0.2) y = 7;
        flakes.setY(i, y);
        flakes.setX(i, flakes.getX(i) + Math.sin(time * 0.6 + i) * 0.003);
      }
      flakes.needsUpdate = true;

      // オーロラ：帯が波打つ
      aurora.userData.ribbons.forEach((ribbon) => {
        const rp = ribbon.geometry.attributes.position;
        const { base, phase } = ribbon.userData;
        for (let i = 0; i < rp.count; i++) {
          const x = base[i * 3];
          rp.setZ(i, Math.sin(x * 0.45 + time * 0.5 + phase) * 0.9);
          rp.setY(i, base[i * 3 + 1] + Math.sin(x * 0.3 + time * 0.3 + phase) * 0.3);
        }
        rp.needsUpdate = true;
        ribbon.material.opacity = (0.22 + Math.sin(time * 0.7 + phase) * 0.1) * (ambience.night ? 1 : 0.2); // 明るいうちは、ほとんど見えない
      });
    }

    // スケート：湖の上を回る
    const a = time * 0.6;
    lake.userData.skater.position.set(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.56);
    lake.userData.skater.rotation.y = -a;

    // リフト：椅子がケーブルにそって上り下りする
    const { chairs, a: from, b: to } = lift.userData;
    chairs.forEach((c) => {
      const t = (time * 0.04 + c.userData.offset) % 1;
      const up = c.userData.side > 0;
      const k = up ? t : 1 - t;
      c.position.set(from.x + (to.x - from.x) * k + c.userData.side, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k);
    });

    // そり：斜面を滑り降りて、また上へ
    const k = (time * 0.12) % 1;
    sled.userData.s.position.set(-3.6 + k * 2.4, 0.25, -2.2 + k * 3.2);
    sled.userData.s.rotation.y = Math.atan2(2.4, 3.2);
  }
}
