// ワールドの作り（必要になったときに読み込む）と、土台を持たないワールド用の島
import { group } from '../world/kit.js';
import { grass, landform, roundOutline } from '../world/nature.js';

export const LOADERS = {
  garden: () => import('../world/garden.js'),
  aquarium: () => import('../world/aquarium.js'),
  botanical: () => import('../world/botanical.js'),
  harbor: () => import('../world/harbor.js'),
  snow: () => import('../world/snow.js'),
  observatory: () => import('../world/observatory.js'),
  campus: () => import('../world/campus.js'),
  station: () => import('../world/station.js'),
  sannomiya: () => import('../world/sannomiya.js'),
  expo: () => import('../world/expo.js'),
  kyoto: () => import('../world/kyoto.js'),
  osaka: () => import('../world/osaka.js'),
  tokyo: () => import('../world/tokyo.js'),
};

// 島の土台（水槽など、土台を持たないワールド用と、まだ始めていない島用）。bare：草を生やさない
export function baseIsland({ bare = false, ...options } = {}) {
  const outline = roundOutline(bare ? 5 : 2);
  const g = landform({ outline, seed: bare ? 5 : 2, ...options });
  if (!bare) g.add(grass(outline));
  return g;
}

// ワールドを1つ組み立てる（parent に入れる）。戻り値の world.update で育ち具合を変える
export async function buildWorld(id, parent) {
  const { default: WorldClass } = await (LOADERS[id] ?? LOADERS.garden)();
  if (WorldClass.needsBase) parent.add(baseIsland());
  const holder = group(0, WorldClass.lift ?? 0, 0);
  holder.scale.setScalar(WorldClass.scale ?? 1);
  parent.add(holder);
  return new WorldClass(holder);
}
