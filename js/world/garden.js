// 日本庭園：勉強時間（分）に合わせて発展する
import { StagedWorld, growth, mergeStatic } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './garden-parts.js';
import * as b from './garden-buildings.js';

export default class Garden extends StagedWorld {
  static staticParts = ['island', 'moss', 'stones', 'karesansui', 'pond', 'lantern', 'fence', 'bridge', 'pine', 'bamboo', 'teahouse', 'pagoda'];
  constructor(scene) {
    super(scene, getWorld('garden').stages, {
      island: p.island(),
      moss: p.moss(),
      stones: p.steppingStones(),
      karesansui: p.karesansui(),
      pond: p.pond(),
      sakura: b.sakura(),
      lantern: b.lantern(),
      fence: p.fence(),
      koi: p.koi(),
      bridge: p.bridge(),
      pine: b.pine(),
      bamboo: b.bamboo(),
      teahouse: b.teahouse(),
      pagoda: b.pagoda(),
      bloom: b.petals(),
      complete: b.fireflies(),
    });
    // 桜の枝は木ごと大きくなるだけなので、木の中でまとめる
    mergeStatic(this.parts.sakura.userData.tree);
    this.parts.koi.children.forEach((fish) => mergeStatic(fish, [fish.userData.tail]));
  }

  tick(minutes, time, moving) {
    this.hideGroundUnder('moss');
    const { sakura, koi, bloom, complete, lantern } = this.parts;

    // 桜：45分から480分にかけて大きくなり、花が増える
    const g = growth(minutes, 45, 480);
    const { tree, flowers, total } = sakura.userData;
    tree.scale.setScalar(0.3 + g * 0.7);
    flowers.count = Math.max(4, Math.round(total * (minutes >= 480 ? 1 : 0.15 + g * 0.6)));

    // 鯉：池を回る。尾びれをふる
    koi.children.forEach((fish) => {
      const { radius, speed, phase, tail } = fish.userData;
      const a = time * speed + phase;
      fish.position.set(p.POND.x + Math.cos(a) * radius, 0.1, p.POND.z + Math.sin(a) * radius);
      fish.rotation.y = -a;
      tail.rotation.y = Math.sin(time * 6 + phase) * 0.4;
    });

    if (moving && bloom.parent.visible) {
      const pos = bloom.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.006;
        if (y < 0.1) y = 4;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(time + i) * 0.003);
      }
      pos.needsUpdate = true;
    }
    complete.material.opacity = moving ? 0.5 + Math.sin(time * 2) * 0.4 : 0.8;
    complete.rotation.y = time * 0.05;
    // 完成すると灯籠に明かりがともる
    lantern.userData.fire.material.emissive.set(minutes >= 600 ? '#f5b84a' : '#000000');
  }
}
