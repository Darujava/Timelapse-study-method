// 日本庭園：勉強時間（分）に合わせて発展する
import * as THREE from '../../vendor/three.js';
import * as parts from './garden-parts.js';
import { STAGES } from './stages.js';

const GROW_SECONDS = 1.6;

// 出てくるときに少し行き過ぎて戻る（easeOutBack）
function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export class Garden {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = {
      island: parts.island(),
      grass: parts.grass(),
      stones: parts.steppingStones(),
      pond: parts.pond(),
      sakura: parts.sakura(),
      lantern: parts.lantern(),
      koi: parts.koi(),
      bridge: parts.bridge(),
      bamboo: parts.bamboo(),
      teahouse: parts.teahouse(),
      pagoda: parts.pagoda(),
      bloom: parts.petals(),
      complete: parts.fireflies(),
    };
    for (const item of Object.values(this.items)) {
      item.visible = false;
      this.root.add(item);
    }
    this.appearedAt = {}; // key → 出てきた時刻（秒）。null は最初から出ていた
    this.started = false;
  }

  // minutes：累計の勉強時間、time：経過秒、animate：動きを付けるか
  update(minutes, time, animate) {
    const unlocked = new Set(STAGES.filter((s) => minutes >= s.at).map((s) => s.key));
    for (const [key, item] of Object.entries(this.items)) {
      const on = unlocked.has(key);
      if (on && !(key in this.appearedAt)) {
        // 最初の表示ですでに解放済みのものは、アニメーションなしで出す
        this.appearedAt[key] = this.started && animate ? time : null;
      }
      if (!on) delete this.appearedAt[key];
      item.visible = on;
      if (!on) continue;
      const since = this.appearedAt[key];
      const t = since === null ? 1 : Math.min(1, (time - since) / GROW_SECONDS);
      const s = since === null ? 1 : Math.max(0.001, easeOutBack(t));
      if (!(item instanceof THREE.Points)) item.scale.setScalar(s);
    }
    this.started = true;

    this.growSakura(minutes);
    // 動きを減らす設定では時間を止めて、鯉などは止まった位置に置く
    this.animate(minutes, animate ? time : 0, animate);
  }

  // 桜は45分から480分にかけて少しずつ大きくなる
  growSakura(minutes) {
    const tree = this.items.sakura;
    if (!tree.visible) return;
    const g = THREE.MathUtils.clamp((minutes - 45) / (480 - 45), 0, 1);
    const appear = tree.scale.x; // 出てくるときのアニメーション
    tree.scale.setScalar(appear * (0.35 + g * 0.65));
    const bloom = minutes >= 480 ? 1 : 0.45 + g * 0.4;
    tree.userData.canopy.children.forEach((blob, i) => {
      blob.scale.setScalar(i < 3 || g > i / 10 ? bloom : 0.001);
    });
  }

  animate(minutes, time, moving) {
    const { koi, bloom, complete, lantern } = this.items;
    if (koi.visible) {
      koi.children.forEach((fish) => {
        const { radius, speed, phase } = fish.userData;
        const a = time * speed + phase;
        fish.position.set(parts.POND.x + Math.cos(a) * radius, 0.15, parts.POND.z + Math.sin(a) * radius);
        fish.rotation.y = -a;
      });
    }
    if (bloom.visible && moving) {
      const pos = bloom.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.006;
        if (y < 0.1) y = 3.5;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(time + i) * 0.003);
      }
      pos.needsUpdate = true;
    }
    if (complete.visible) {
      complete.material.opacity = moving ? 0.5 + Math.sin(time * 2) * 0.4 : 0.8;
      complete.rotation.y = time * 0.05;
    }
    // 完成すると灯籠に明かりがともる
    lantern.userData.light.material.emissive?.set(minutes >= 600 ? '#f5c75a' : '#000000');
  }
}
