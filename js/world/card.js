// 撮影ページの「育てている島」カード（3D は使わない。ワールドページで見る）
import { WorldProgress, isComplete, STORAGE_KEY } from './progress.js';
import { getWorld, stageInfo, scaledStages, finishMinutes } from './worlds.js';

const $ = (id) => document.getElementById(id);

export function minutesText(minutes) {
  const total = Math.floor(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}分`;
  return m ? `${h}時間${m}分` : `${h}時間`;
}

// 同じワールドの何個目の島か
export function islandNumber(islands, island) {
  return islands.filter((i) => i.world === island.world).indexOf(island) + 1;
}

export function islandName(islands, island) {
  const n = islandNumber(islands, island);
  return `${getWorld(island.world).name}${n > 1 ? `（${n}つ目）` : ''}`;
}

export class WorldCard {
  constructor() {
    this.progress = new WorldProgress();
    this.enabled = false;
    this.lastKey = null;
    this.el = {
      card: $('world-card'),
      title: $('world-card-title'),
      stage: $('world-card-stage'),
      bar: $('world-card-progress'),
      nextLabel: $('world-card-next-label'),
      next: $('world-card-next'),
      finishLabel: $('world-card-finish-label'),
      finish: $('world-card-finish'),
      news: $('world-card-news'),
    };
    // ワールドページで島を切り替えたら、こちらにも反映する
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY) return;
      this.reload();
    });
  }

  // ほかの画面や端末で変わった記録を読み直す
  reload() {
    this.progress.reload();
    this.lastKey = null;
    this.update(false, { keepTick: true });
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.el.card.hidden = !enabled;
  }

  // 撮影中は経過時間を足していき、表示を更新する
  update(recording, { keepTick = false } = {}) {
    if (!keepTick) this.progress.tick(recording);
    if (!this.enabled) return;
    const { el, progress } = this;
    const island = progress.activeIsland;

    if (!island || isComplete(island)) {
      el.title.textContent = island ? `${islandName(progress.islands, island)}は完成しました` : '名所を選んでいません';
      el.stage.textContent = 'Terra の「Atlas」で、次の名所を選んでください。それまでの撮影時間は貯金され、次の名所に足されます。';
      el.bar.value = 1;
      el.nextLabel.textContent = '貯金';
      el.next.textContent = minutesText((progress.data.bankMs + progress.pendingMs) / 60000);
      el.finishLabel.textContent = '完成した名所';
      el.finish.textContent = `${progress.completedCount}つ`;
      return;
    }

    const world = getWorld(island.world);
    const minutes = progress.minutesOf(island);
    const stages = scaledStages(world);
    const { index, current, next } = stageInfo(stages, minutes);
    const finish = finishMinutes(world);

    el.title.textContent = islandName(progress.islands, island);
    el.stage.textContent = `${current.name}　${current.note}`;
    el.bar.value = minutes / finish;
    el.nextLabel.textContent = next ? `次は「${next.name}」` : '発展';
    el.next.textContent = next ? `あと ${minutesText(Math.max(1, next.at - minutes))}` : 'すべて完成';
    el.finishLabel.textContent = `完成まで（全${minutesText(finish)}）`;
    el.finish.textContent = `あと ${minutesText(Math.max(1, finish - minutes))}`;

    // 撮影中に新しく発展したら知らせる
    const key = `${island.id}:${index}`;
    if (this.lastKey && this.lastKey.startsWith(`${island.id}:`) && key !== this.lastKey) {
      el.news.textContent = `新しく「${current.name}」ができました`;
      el.news.hidden = false;
      el.news.classList.remove('world-news-in');
      void el.news.offsetWidth;
      el.news.classList.add('world-news-in');
    }
    this.lastKey = key;
  }
}
