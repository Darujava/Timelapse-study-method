// 星空の天文台：勉強時間（分）に合わせて丘に天文台ができ、空がにぎやかになる
import { StagedWorld, mergeStatic } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './observatory-parts.js';

export default class Observatory extends StagedWorld {
  static staticParts = ['island', 'hill', 'path', 'scope', 'benches', 'building', 'planetarium', 'complete'];
  constructor(scene) {
    super(scene, getWorld('observatory').stages, {
      island: p.island(),
      hill: p.hill(),
      path: p.path(),
      scope: p.scope(),
      benches: p.benches(),
      building: p.building(),
      dome: p.dome(),
      telescope: p.telescope(),
      dish: p.dish(),
      planetarium: p.planetarium(),
      orrery: p.orrery(),
      meteors: p.meteors(),
      complete: p.constellations(),
    });
    const { dome, telescope, dish } = this.parts;
    mergeStatic(dome.userData.rotor);
    mergeStatic(telescope.userData.pivot);
    mergeStatic(dish, [dish.userData.head]);
    mergeStatic(dish.userData.head);
  }

  tick(minutes, time, moving) {
    const { dome, telescope, dish, orrery, meteors, complete } = this.parts;
    // ドームと大望遠鏡は、ゆっくり同じ向きへ回る
    const turn = time * 0.08;
    dome.userData.rotor.rotation.y = turn;
    telescope.userData.pivot.rotation.y = turn;
    // 電波望遠鏡は、左右に首を振る
    dish.userData.head.rotation.y = Math.sin(time * 0.2) * 1.2;

    orrery.userData.planets.forEach((planet) => {
      const { radius, speed, phase } = planet.userData;
      const a = time * speed * 0.5 + phase;
      planet.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    });

    // 流れ星：ときどき空を横切る
    meteors.children.forEach((streak) => {
      const k = (time * 0.18 + streak.userData.phase) % 1;
      const visible = moving && k < 0.25;
      const t = k / 0.25;
      streak.material.opacity = visible ? Math.sin(t * Math.PI) * 0.9 : 0;
      streak.position.set(-5 + t * 8 + streak.userData.phase * 4, 8 - t * 3, -3 + streak.userData.phase * 5);
    });

    if (moving) complete.rotation.y = time * 0.01;
  }
}
