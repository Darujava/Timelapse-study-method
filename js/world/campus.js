// 学び舎：勉強時間（分）に合わせて、思い出の校舎が順に建っていく（建物の形は PLATEAU を加工）
import { StagedWorld, mergeStatic, ambience } from './kit.js';
import { getWorld } from './worlds.js';
import * as p from './campus-parts.js';

export default class Campus extends StagedWorld {
  static staticParts = ['site', 'green', 'ground', 'gate', 'tennis', 'bikes', 'wingSouth', 'wingMiddle', 'wingNorth', 'corridor', 'hall', 'gym', 'special', 'misc', 'sakura', 'sports'];

  constructor(scene) {
    const windowMat = p.makeWindowMat();
    super(scene, getWorld('campus').stages, {
      site: p.site(),
      green: p.green(),
      ground: p.ground(),
      gate: p.gate(),
      tennis: p.tennis(),
      bikes: p.bikes(),
      wingSouth: p.buildings('wingSouth', windowMat),
      wingMiddle: p.buildings('wingMiddle', windowMat),
      wingNorth: p.buildings('wingNorth', windowMat),
      corridor: p.buildings('corridor', windowMat),
      hall: p.buildings('hall', windowMat),
      gym: p.buildings('gym', windowMat),
      special: p.buildings('special', windowMat),
      misc: p.buildings('misc', windowMat),
      sakura: p.sakura(),
      sports: p.sports(),
      complete: p.completion(),
    });
    this.windowMat = windowMat;
    const { complete } = this.parts;
    mergeStatic(complete, [complete.userData.hourPivot, complete.userData.minutePivot]);
  }

  tick(minutes) {
    // 完成すると、夕方と夜に窓の明かりがともる
    const lit = minutes >= 600 && ambience.night;
    this.windowMat.emissive.set(lit ? '#ffcf7a' : '#000000');
    this.windowMat.emissiveIntensity = lit ? 0.7 : 0;
    // 時計は今の時刻を指す
    const now = new Date();
    const { hourPivot, minutePivot } = this.parts.complete.userData;
    hourPivot.rotation.z = -((now.getHours() % 12) / 12 + now.getMinutes() / 720) * Math.PI * 2;
    minutePivot.rotation.z = -(now.getMinutes() / 60) * Math.PI * 2;
  }
}
