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
  greatwall: () => import('../world/greatwall.js'),
  guilin: () => import('../world/guilin.js'),
  halong: () => import('../world/halong.js'),
  everest: () => import('../world/everest.js'),
  petra: () => import('../world/petra.js'),
  borobudur: () => import('../world/borobudur.js'),
  bagan: () => import('../world/bagan.js'),
  gyeongbok: () => import('../world/gyeongbok.js'),
  taipei: () => import('../world/taipei.js'),
  marina: () => import('../world/marina.js'),
  giza: () => import('../world/giza.js'),
  opera: () => import('../world/opera.js'),
  uluru: () => import('../world/uluru.js'),
  baobab: () => import('../world/baobab.js'),
  kilimanjaro: () => import('../world/kilimanjaro.js'),
  victoria: () => import('../world/victoria.js'),
  liberty: () => import('../world/liberty.js'),
  grandcanyon: () => import('../world/grandcanyon.js'),
  goldengate: () => import('../world/goldengate.js'),
  chichen: () => import('../world/chichen.js'),
  machupicchu: () => import('../world/machupicchu.js'),
  corcovado: () => import('../world/corcovado.js'),
  moai: () => import('../world/moai.js'),
  kokuritsu: () => import('../world/kokuritsu.js'),
  suzuka: () => import('../world/suzuka.js'),
  monaco: () => import('../world/monaco.js'),
  silverstone: () => import('../world/silverstone.js'),
  spa: () => import('../world/spa.js'),
  monza: () => import('../world/monza.js'),
  angkor: () => import('../world/angkor.js'),
  tajmahal: () => import('../world/tajmahal.js'),
  eiffel: () => import('../world/eiffel.js'),
  bigben: () => import('../world/bigben.js'),
  colosseum: () => import('../world/colosseum.js'),
  sagrada: () => import('../world/sagrada.js'),
  parthenon: () => import('../world/parthenon.js'),
  montsaintmichel: () => import('../world/montsaintmichel.js'),
  neuschwanstein: () => import('../world/neuschwanstein.js'),
  stonehenge: () => import('../world/stonehenge.js'),
  santorini: () => import('../world/santorini.js'),
  basil: () => import('../world/basil.js'),
};

// 島の土台（水槽など、土台を持たないワールド用）
export function baseIsland() {
  const outline = roundOutline(2);
  const g = landform({ outline, seed: 2 });
  g.add(grass(outline));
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
