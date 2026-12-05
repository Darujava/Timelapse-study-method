// 「勉強の庭」パネル：育ち具合の表示と、3D 表示の読み込み
// Three.js は大きいので、表示するときにだけ読み込む
import { WorldProgress } from './progress.js';
import { stageInfo } from './stages.js';

const $ = (id) => document.getElementById(id);

function minutesText(minutes) {
  const total = Math.floor(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}分`;
  return m ? `${h}時間${m}分` : `${h}時間`;
}

export class WorldPanel {
  constructor() {
    this.progress = new WorldProgress();
    this.el = {
      panel: $('world-panel'),
      canvas: $('world-canvas'),
      news: $('world-news'),
      stage: $('world-stage'),
      total: $('world-total'),
      nextLabel: $('world-next-label'),
      next: $('world-next'),
      bar: $('world-progress'),
    };
    this.view = null;
    this.loading = null;
    this.enabled = false;
    this.lastIndex = null;
  }

  async setEnabled(enabled) {
    this.enabled = enabled;
    this.el.panel.hidden = !enabled;
    if (!enabled || this.view || this.loading) return;
    this.loading = import('./world.js')
      .then(({ WorldView }) => {
        this.view = new WorldView(this.el.canvas);
        this.view.setMinutes(this.progress.minutes);
      })
      .catch((error) => {
        console.warn('3D を表示できません:', error);
        this.el.canvas.hidden = true;
      });
    await this.loading;
  }

  // 撮影中は経過時間を足していき、表示を更新する
  update(recording) {
    this.progress.tick(recording);
    if (!this.enabled) return;
    const minutes = this.progress.minutes;
    const { index, current, next, progress } = stageInfo(minutes);
    const { el } = this;

    el.stage.textContent = `${current.name}　${current.note}`;
    el.total.textContent = minutesText(minutes);
    el.nextLabel.textContent = next ? `次は「${next.name}」` : '発展';
    el.next.textContent = next ? `あと ${minutesText(Math.max(1, next.at - minutes))}` : 'すべて完成';
    el.bar.value = progress;
    el.canvas.setAttribute('aria-label', `勉強の庭：${current.name}まで発展しています`);

    // 新しく発展したら知らせる（最初の表示では出さない）
    if (this.lastIndex !== null && index > this.lastIndex) {
      el.news.textContent = `新しく「${current.name}」ができました`;
      el.news.hidden = false;
      el.news.classList.remove('world-news-in');
      void el.news.offsetWidth;
      el.news.classList.add('world-news-in');
    }
    this.lastIndex = index;
    this.view?.setMinutes(minutes);
  }
}
