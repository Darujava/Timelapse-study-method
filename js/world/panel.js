// 「勉強のワールド」パネル：ワールドの切り替え、育ち具合の表示、3D 表示の読み込み
// Three.js は大きいので、表示するときにだけ読み込む
import { WorldProgress } from './progress.js';
import { WORLDS, getWorld, stageInfo, scaledStages, baseMinutes } from './worlds.js';
import { saveFile } from '../save.js';
import { escapeHtml, fileStamp } from '../ui.js';

const $ = (id) => document.getElementById(id);

function minutesText(minutes) {
  const total = Math.floor(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}分`;
  return m ? `${h}時間${m}分` : `${h}時間`;
}

export class WorldPanel {
  // confirm：確認ダイアログ、banners：お知らせ（app.js から受け取る）
  constructor({ confirm, banners }) {
    this.confirm = confirm;
    this.banners = banners;
    this.progress = new WorldProgress();
    if (!WORLDS.some((w) => w.id === this.progress.active)) this.progress.active = WORLDS[0].id;
    this.el = {
      panel: $('world-panel'),
      canvas: $('world-canvas'),
      news: $('world-news'),
      title: $('world-title'),
      stage: $('world-stage'),
      total: $('world-total'),
      nextLabel: $('world-next-label'),
      next: $('world-next'),
      finish: $('world-finish'),
      finishLabel: $('world-finish-label'),
      bar: $('world-progress'),
      radios: [...document.querySelectorAll('input[name="world"]')],
      backupButton: $('world-backup-button'),
      restoreButton: $('world-restore-button'),
      restoreFile: $('world-restore-file'),
    };
    this.el.backupButton.addEventListener('click', () => this.backup());
    this.el.restoreButton.addEventListener('click', () => this.el.restoreFile.click());
    this.el.restoreFile.addEventListener('change', () => this.restoreFrom(this.el.restoreFile.files[0]));
    this.view = null;
    this.loading = null;
    this.enabled = false;
    this.lastIndex = null;

    for (const radio of this.el.radios) {
      radio.checked = radio.value === this.progress.active;
      radio.addEventListener('change', () => this.select(radio.value));
    }
  }

  async setEnabled(enabled) {
    this.enabled = enabled;
    this.el.panel.hidden = !enabled;
    if (!enabled || this.view || this.loading) return;
    this.loading = import('./world.js')
      .then(async ({ WorldView }) => {
        this.view = new WorldView(this.el.canvas);
        this.view.setMinutes(baseMinutes(getWorld(this.progress.active), this.progress.minutes));
        await this.view.setWorld(this.progress.active);
      })
      .catch((error) => {
        console.warn('3D を表示できません:', error);
        this.el.canvas.hidden = true;
      });
    await this.loading;
  }

  // 撮影中・一時停止中は復元できない（時間の足し込みとぶつからないように）
  setLocked(locked) {
    this.el.restoreButton.disabled = locked;
    this.el.restoreButton.title = locked ? '撮影を終了すると復元できます' : '';
  }

  // バックアップ：進み具合を JSON ファイルに保存する
  async backup() {
    const json = JSON.stringify(this.progress.exportData(), null, 2);
    const name = `timelapse-world-backup-${fileStamp(Date.now())}.json`;
    try {
      const { saved, name: savedName, downloaded } = await saveFile(new Blob([json], { type: 'application/json' }), name, {
        pickerId: 'timelapse-backup',
        description: 'バックアップ（JSON）',
        accept: { 'application/json': ['.json'] },
      });
      if (saved) {
        this.banners.show('world-backup', { kind: 'success', html: `<strong>${downloaded ? 'ダウンロードしました' : 'バックアップを保存しました'}：</strong>${escapeHtml(savedName)}` });
      }
    } catch (error) {
      this.banners.show('world-backup', { kind: 'warning', html: `<strong>バックアップできませんでした。</strong> ${escapeHtml(error.message)}` });
    }
  }

  // 復元：ファイルを読み、今の進み具合と比べて確認してから置き換える
  async restoreFrom(file) {
    this.el.restoreFile.value = '';
    if (!file) return;
    let restored;
    try {
      restored = WorldProgress.parseBackup(JSON.parse(await file.text()), WORLDS.map((w) => w.id));
    } catch (error) {
      const message = error instanceof SyntaxError ? 'JSON として読めませんでした' : error.message;
      this.banners.show('world-backup', { kind: 'warning', html: `<strong>復元できませんでした。</strong> ${escapeHtml(message)}` });
      return;
    }
    const lines = WORLDS.map((w) => {
      const now = minutesText((this.progress.data.worlds[w.id]?.totalMs ?? 0) / 60000);
      const next = minutesText(restored.worlds[w.id].totalMs / 60000);
      return `${w.name}：${now} → ${next}`;
    });
    const ok = await this.confirm({
      heading: 'バックアップから復元しますか？',
      body: `今の進み具合は、ファイルの内容に置き換わります。\n${lines.join('\n')}`,
      okLabel: '復元する',
      danger: true,
    });
    if (!ok) return;
    this.progress.restore(restored);
    for (const radio of this.el.radios) radio.checked = radio.value === restored.active;
    this.lastIndex = null;
    this.el.news.hidden = true;
    this.view?.setWorld(restored.active);
    this.update(false, { keepTick: true });
    this.banners.show('world-backup', { kind: 'success', html: '<strong>復元しました。</strong>' });
  }

  // ワールドを切り替える（撮影中なら、ここから先の時間はこのワールドに貯まる）
  select(id) {
    this.progress.active = id;
    this.lastIndex = null; // 切り替えた直後は「新しくできました」を出さない
    this.el.news.hidden = true;
    this.view?.setWorld(id);
    this.update(false, { keepTick: true });
  }

  // 撮影中は経過時間を足していき、表示を更新する
  update(recording, { keepTick = false } = {}) {
    if (!keepTick) this.progress.tick(recording);
    if (!this.enabled) return;
    const world = getWorld(this.progress.active);
    const minutes = this.progress.minutes;
    const stages = scaledStages(world);
    const { index, current, next, progress } = stageInfo(stages, minutes);
    const { el } = this;

    el.title.textContent = world.name;
    el.stage.textContent = `${current.name}　${current.note}`;
    el.total.textContent = minutesText(minutes);
    el.nextLabel.textContent = next ? `次は「${next.name}」` : '発展';
    el.next.textContent = next ? `あと ${minutesText(Math.max(1, next.at - minutes))}` : 'すべて完成';
    el.bar.value = progress;
    // 完成までの時間（最後の段階の時間が、そのワールドの完走時間）
    const finishAt = stages.at(-1).at;
    el.finishLabel.textContent = `完成まで（全${minutesText(finishAt)}）`;
    el.finish.textContent = minutes >= finishAt ? '完成しました' : `あと ${minutesText(Math.max(1, finishAt - minutes))}`;
    el.canvas.setAttribute('aria-label', `${world.name}：${current.name}まで発展しています`);

    // 新しく発展したら知らせる（最初の表示では出さない）
    if (this.lastIndex !== null && index > this.lastIndex) {
      el.news.textContent = `新しく「${current.name}」ができました`;
      el.news.hidden = false;
      el.news.classList.remove('world-news-in');
      void el.news.offsetWidth;
      el.news.classList.add('world-news-in');
    }
    this.lastIndex = index;
    this.view?.setMinutes(baseMinutes(world, minutes));
  }
}
