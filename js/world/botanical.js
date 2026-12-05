// 植物園：勉強時間（分）に合わせて花が咲き、温室ができていく
import { StagedWorld, growth } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './botanical-parts.js';

export default class Botanical extends StagedWorld {
  static camera = { distance: 15.5, height: 0.62, target: [0, -0.2, 0], orbit: 'full' };
  static theme = {
    light: { sky: '#e3eef7', hemi: 1.45, sun: '#fff6e6', sunIntensity: 2.2 },
    dark: { sky: '#1b2333', hemi: 0.8, sun: '#ffd8b0', sunIntensity: 1.3 },
  };

  constructor(scene) {
    super(scene, getWorld('botanical').stages, {
      ground: p.ground(),
      beds: p.beds(),
      sprouts: p.sprouts(),
      tulips: p.tulips(),
      sunflowers: p.sunflowers(),
      fountain: p.fountain(),
      arch: p.roseArch(),
      frame: p.greenhouseFrame(),
      glass: p.greenhouseGlass(),
      palms: p.palms(),
      cacti: p.cacti(),
      butterflies: p.butterflies(),
      complete: p.lamps(),
    });
  }

  tick(minutes, time) {
    const { sprouts, tulips, sunflowers, fountain, palms, butterflies } = this.parts;

    // 芽は、その場所に花が咲いたら消える
    sprouts.userData.front.visible = minutes < 30;
    sprouts.userData.side.visible = minutes < 45;

    // チューリップ：30分から2時間で背が伸びる
    const t = 0.35 + growth(minutes, 30, 120) * 0.65;
    tulips.userData.stems.scale.y = t;
    tulips.userData.heads.position.y = 0.55 * (t - 1);

    // ひまわり：45分から4時間で大きくなり、花が少しゆれる
    const s = 0.35 + growth(minutes, 45, 240) * 1.05;
    sunflowers.userData.plants.forEach((plant, i) => {
      plant.scale.setScalar(s);
      plant.userData.head.rotation.y = Math.sin(time * 0.3 + i) * 0.15;
    });

    // 噴水：放物線を描く水しぶき
    const { spray, seeds } = fountain.userData;
    const pos = spray.geometry.attributes.position;
    seeds.forEach(([angle, offset], i) => {
      const k = (time * 0.7 + offset) % 1;
      const r = 0.12 + k * 0.75;
      pos.setXYZ(i, Math.cos(angle) * r, 1.6 + k * 1.1 - k * k * 1.9, Math.sin(angle) * r);
    });
    pos.needsUpdate = true;

    // ヤシ：4時間から10時間で大きくなる
    const palmScale = 0.45 + growth(minutes, 240, 600) * 0.55;
    palms.children.forEach((palm) => palm.scale.setScalar(palmScale));

    // 蝶：花壇の上をひらひら飛ぶ
    butterflies.children.forEach((b) => {
      const { left, right, phase, radius } = b.userData;
      const a = time * 0.35 + phase;
      b.position.set(Math.cos(a) * radius, 0.9 + Math.sin(time * 1.3 + phase) * 0.35, Math.sin(a) * radius * 0.8 + 1.0);
      b.rotation.y = -a;
      const flap = Math.sin(time * 12 + phase) * 0.9;
      left.rotation.y = flap;
      right.rotation.y = -flap;
    });
  }
}
