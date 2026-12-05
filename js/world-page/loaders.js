// ワールドの作り（必要になったときに読み込む）と、土台を持たないワールド用の島
import { THREE, mat, mesh, group, jitter } from '../world/kit.js';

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

// 島の土台（水槽など、土台を持たないワールド用と、まだ始めていない島用）
export function baseIsland(top = '#86b860') {
  return group(
    0,
    0,
    0,
    mesh(jitter(new THREE.CylinderGeometry(6, 5.4, 1.2, 28, 2), 0.18, 1), mat('#8a6a4a', { flatShading: true }), 0, -0.6, 0),
    mesh(jitter(new THREE.CylinderGeometry(5.4, 2.6, 2.6, 18, 3), 0.45, 2), mat('#6f6259', { flatShading: true }), 0, -2.5, 0),
    mesh(new THREE.CylinderGeometry(5.92, 5.92, 0.1, 48), mat(top), 0, 0.05, 0),
  );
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
