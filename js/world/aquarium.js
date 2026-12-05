// 水族館：勉強時間（分）に合わせて生きものが増える大水槽
import { THREE, StagedWorld, growth, mergeStatic } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './aquarium-parts.js';

const dummy = new THREE.Object3D();

// 楕円の道を進む。位置と向き（進行方向）を返す
function loop(time, speed, rx, rz, y, phase = 0) {
  const a = time * speed + phase;
  const x = Math.cos(a) * rx;
  const z = Math.sin(a) * rz;
  const dx = -Math.sin(a) * rx;
  const dz = Math.cos(a) * rz;
  return { x, y, z, yaw: Math.atan2(dx, dz) };
}

function place(obj, { x, y, z, yaw }) {
  obj.position.set(x, y, z);
  obj.rotation.y = yaw;
}

function rise(points, speed) {
  const pos = points.geometry.attributes.position;
  const [bx, by] = points.userData.base;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) + speed;
    if (y > p.TANK.h - 0.5) y = by;
    pos.setY(i, y);
    pos.setX(i, bx + Math.sin(y * 3 + i) * 0.08);
  }
  pos.needsUpdate = true;
}

export default class Aquarium extends StagedWorld {
  static staticParts = ['tank', 'water', 'reef', 'wreck', 'complete'];
  // ワールドページでは、島の上に水槽を置く（土台を足し、少し小さくして台の脚を地面にそろえる）
  static needsBase = true;
  static scale = 0.7;
  static lift = 1.05;

  constructor(scene) {
    super(scene, getWorld('aquarium').stages, {
      tank: p.tank(),
      water: p.water(),
      plants: p.plants(),
      reef: p.reef(),
      school: p.school(),
      clownfish: p.clownfish(),
      ray: p.ray(),
      jelly: p.jelly(),
      turtle: p.turtle(),
      wreck: p.wreck(),
      manta: p.manta(),
      whaleshark: p.whaleShark(),
      complete: p.lightRays(),
    });
    // 泳ぐ生きものも、体の中身どうしは動かないのでまとめる（ひれ・羽・かさは別）
    const { clownfish, ray, jelly, turtle, manta, whaleshark } = this.parts;
    clownfish.userData.fishes.forEach((f) => mergeStatic(f, [f.userData.tail]));
    mergeStatic(clownfish, [clownfish.userData.anemone, ...clownfish.userData.fishes]);
    mergeStatic(ray, [ray.userData.body]);
    jelly.children.forEach((j) => mergeStatic(j, [j.userData.bell]));
    mergeStatic(turtle, turtle.userData.flippers);
    mergeStatic(manta, manta.userData.wings);
    mergeStatic(whaleshark, [whaleshark.userData.tail]);
  }

  tick(minutes, time, moving) {
    const { water, plants, school, clownfish, ray, jelly, turtle, manta, whaleshark, complete } = this.parts;

    if (moving) {
      rise(water.userData.bubbles, 0.02);
      complete.children.filter((c) => c instanceof THREE.Points).forEach((b) => rise(b, 0.025));
    }
    plants.children.forEach((bunch) => {
      bunch.rotation.z = Math.sin(time * 0.8 + bunch.userData.phase) * 0.08;
      bunch.rotation.x = Math.cos(time * 0.6 + bunch.userData.phase) * 0.05;
    });

    // 小魚の群れ：45分で8匹、10時間で最大まで増える
    school.count = Math.round(8 + growth(minutes, 45, 600) * (p.SCHOOL_MAX - 8));
    const c = loop(time, 0.22, 3.2, 1.0, 2.7 + Math.sin(time * 0.4) * 0.7);
    school.userData.offsets.forEach(([ox, oy, oz, ph], i) => {
      if (i >= school.count) return;
      dummy.position.set(c.x + ox + Math.sin(time * 1.3 + ph) * 0.12, c.y + oy + Math.sin(time * 1.7 + ph) * 0.08, c.z + oz);
      dummy.rotation.set(0, c.yaw + Math.sin(time * 2 + ph) * 0.15, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      school.setMatrixAt(i, dummy.matrix);
    });
    school.instanceMatrix.needsUpdate = true;

    // クマノミ：イソギンチャクのまわりを回る
    clownfish.userData.fishes.forEach((f) => {
      const o = loop(time, 0.9, 0.6, 0.5, 0.55 + Math.sin(time + f.userData.phase) * 0.1, f.userData.phase);
      place(f, o);
      f.userData.tail.rotation.y = Math.sin(time * 10 + f.userData.phase) * 0.5;
    });
    clownfish.userData.anemone.rotation.y = Math.sin(time * 0.7) * 0.1;

    place(ray, loop(time, 0.15, 3.5, 1.2, 0.5));
    ray.userData.body.rotation.z = Math.sin(time * 1.6) * 0.12;

    jelly.children.forEach((j) => {
      const { base, phase, bell } = j.userData;
      j.position.y = base + Math.sin(time * 0.5 + phase) * 0.4;
      bell.scale.y = 1 + Math.sin(time * 2 + phase) * 0.15;
    });

    place(turtle, loop(time, 0.12, 3.4, 1.3, 3.1 + Math.sin(time * 0.3) * 0.3, 2));
    turtle.userData.flippers.forEach((f, i) => (f.rotation.z = Math.sin(time * 2 + (i % 2) * Math.PI) * 0.4));

    const mo = loop(time, 0.1, 3.3, 1.1, 4.0 + Math.sin(time * 0.25) * 0.2, 4);
    place(manta, mo);
    manta.userData.wings.forEach((w, i) => (w.rotation.y = Math.sin(time * 1.4) * 0.3 * (i ? -1 : 1)));

    place(whaleshark, loop(time, 0.06, 2.4, 0.8, 2.5, 1));
    whaleshark.userData.tail.rotation.y = Math.sin(time * 1.2) * 0.25;
  }
}
