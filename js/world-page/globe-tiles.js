// Atlas の地球の細かい絵：近づいたときに、見えている所だけを読み込んで重ねる
// icons/atlas/{段}/{列}_{行}.webp（正距円筒図を分けたもの。段が1つ上がると細かさが2倍になる）
import { THREE } from '../world/kit.js';

const TILE = 512;
const LEVELS = [1, 2, 3].map((level) => ({ level, cols: 8 << level, rows: 4 << level }));
const LOADING = 6; // 同時に読み込む数
const KEEP = 90; // 覚えておく数（多いと iPad のメモリを使いすぎる）
const FADE_MS = 220;
const loader = new THREE.TextureLoader();
const url = (level, x, y) => new URL(`../../icons/atlas/${level}/${x}_${y}.webp${new URL(import.meta.url).search}`, import.meta.url).href;

export class GlobeTiles {
  // material(map, box, fade)：地球と同じ塗り方の、1枚分の材質を作る
  constructor({ material, redraw, reducedMotion }) {
    Object.assign(this, { material, redraw, reducedMotion });
    this.group = new THREE.Group();
    this.tiles = new Map();
    this.loading = 0;
    this.places = LEVELS.map(({ level, cols, rows }) => {
      const list = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const theta = ((y + 0.5) / rows) * Math.PI;
          const phi = ((x + 0.5) / cols) * Math.PI * 2;
          const at = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
          list.push({ key: `${level}/${x}_${y}`, level, x, y, cols, rows, at, reach: (Math.PI / rows) * 0.72 });
        }
      }
      return list;
    });
  }

  // 画面の細かさに足りる、いちばん粗い段（0 は、もとの1枚の絵で足りる）
  levelFor(camera, height) {
    const away = Math.max(0.1, camera.position.length() - 1);
    const perTurn = (height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * away)) * Math.PI * 2;
    if (perTurn * 0.8 <= 4096) return 0;
    return (LEVELS.find(({ cols }) => cols * TILE >= perTurn * 0.8) ?? LEVELS.at(-1)).level;
  }

  // height：描く画面の高さ（実際の画素の数）
  update(camera, height, now) {
    const target = this.levelFor(camera, height);
    const wanted = target ? this.seen(this.places[target - 1], camera).slice(0, KEEP) : [];
    for (const place of wanted) {
      const tile = this.tiles.get(place.key);
      if (tile) tile.used = now;
      else if (this.loading < LOADING) this.load(place, now);
    }
    let fading = false;
    for (const tile of this.tiles.values()) {
      if (!tile.mesh) continue;
      tile.mesh.visible = tile.place.level <= target + 1;
      const fade = this.reducedMotion() ? 1 : Math.min(1, (now - tile.shown) / FADE_MS);
      tile.mesh.material.uniforms.uFade.value = Math.max(0, fade);
      fading ||= fade < 1;
    }
    this.forget(now);
    return fading; // まだ浮かび上がっている途中なら、次のコマも描く
  }

  // 見えているものを、画面のまん中に近い順に
  seen(places, camera) {
    const eye = camera.position;
    const d = eye.length();
    const horizon = Math.acos(1 / d);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const v = new THREE.Vector3();
    const found = [];
    for (const place of places) {
      const angle = Math.acos(THREE.MathUtils.clamp(place.at.dot(eye) / d, -1, 1));
      if (angle > horizon + place.reach) continue;
      v.copy(place.at).applyMatrix4(camera.matrixWorldInverse);
      if (Math.abs(v.x) > -v.z * tan * camera.aspect + place.reach || Math.abs(v.y) > -v.z * tan + place.reach) continue;
      found.push({ place, angle });
    }
    return found.sort((a, b) => a.angle - b.angle).map((f) => f.place);
  }

  async load(place, now) {
    const tile = { place, used: now, mesh: null };
    this.tiles.set(place.key, tile);
    this.loading += 1;
    try {
      const map = await loader.loadAsync(url(place.level, place.x, place.y));
      await map.image.decode(); // 描くときに画面が止まらないように、先にほどいておく
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const { x, y, cols, rows, level } = place;
      const turn = (Math.PI * 2) / cols;
      const tall = Math.PI / rows;
      const geometry = new THREE.SphereGeometry(1, 10, 10, x * turn, turn, y * tall, tall);
      tile.mesh = new THREE.Mesh(geometry, this.material(map, [x / cols, 1 - (y + 1) / rows, 1 / cols, 1 / rows]));
      tile.mesh.renderOrder = level;
      tile.shown = performance.now();
      this.group.add(tile.mesh);
    } catch {
      // 読めなかった所は、粗い絵のまま。しばらくしたら、また読む
      setTimeout(() => this.tiles.delete(place.key), 20_000);
    }
    this.loading -= 1;
    this.redraw();
  }

  // 覚えすぎた分を、長く使っていない順に捨てる（いま見えているものは残す）
  forget(now) {
    const ready = [...this.tiles.values()].filter((t) => t.mesh);
    if (ready.length <= KEEP) return;
    const old = ready.filter((t) => t.used !== now).sort((a, b) => a.used - b.used);
    for (const { place, mesh } of old.slice(0, ready.length - KEEP)) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.uniforms.uMap.value.dispose();
      mesh.material.dispose();
      this.tiles.delete(place.key);
    }
  }
}
