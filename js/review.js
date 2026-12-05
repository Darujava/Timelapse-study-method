// 撮影後（書き出しモード）の画面：完成イメージ、書き出し、保存、書き出しの設定
import { exportMp4, exportSeconds, canExport } from './exporter.js';
import { drawClock } from './overlay.js';
import { activeElapsed } from './recorder.js';
import { saveVideo, canPickSaveLocation } from './save.js';
import { escapeHtml, formatDuration, fileStamp } from './ui.js';

const $ = (id) => document.getElementById(id);

export class Review {
  constructor({ store, recorder, banners, settings, saveSettings, onChange }) {
    this.store = store;
    this.recorder = recorder;
    this.banners = banners;
    this.settings = settings;
    this.saveSettings = saveSettings;
    this.onChange = onChange;
    this.exporting = false;
    this.result = null; // { blob, url, name }
    this.posterUrl = null;
    this.posterKey = '';
    this.posterCanvas = document.createElement('canvas');

    this.el = {
      poster: $('review-poster'),
      chip: $('review-chip'),
      resultVideo: $('result-video'),
      progressWrap: $('export-progress-wrap'),
      progress: $('export-progress'),
      progressText: $('export-progress-text'),
      summary: $('export-summary'),
      exportButton: $('export-button'),
      saveButton: $('save-button'),
      shareButton: $('share-button'),
      deflicker: $('deflicker-check'),
      clock: $('clock-check'),
      clockPositions: [...document.querySelectorAll('input[name="clock-position"]')],
      intro: $('intro-check'),
      introTitle: $('intro-title'),
      outro: $('outro-check'),
      workCanvas: $('work-canvas'),
    };
    this.bindOptions();
    this.el.exportButton.addEventListener('click', () => this.runExport());
    this.el.saveButton.addEventListener('click', () => this.runSave());
    this.el.shareButton.addEventListener('click', () => this.runShare());
  }

  options() {
    const s = this.settings;
    return {
      deflicker: s.deflicker,
      clock: { enabled: s.clock, position: s.clockPosition },
      intro: { enabled: s.intro, title: s.introTitle },
      outro: { enabled: s.outro },
    };
  }

  bindOptions() {
    const { el, settings } = this;
    el.deflicker.checked = settings.deflicker;
    el.clock.checked = settings.clock;
    el.intro.checked = settings.intro;
    el.outro.checked = settings.outro;
    el.introTitle.value = settings.introTitle;
    for (const radio of el.clockPositions) radio.checked = radio.value === settings.clockPosition;

    const changed = () => {
      this.saveSettings();
      this.clearResult(); // 設定が変わったら書き出し直す
      this.onChange();
    };
    el.deflicker.addEventListener('change', () => ((settings.deflicker = el.deflicker.checked), changed()));
    el.clock.addEventListener('change', () => ((settings.clock = el.clock.checked), changed()));
    el.intro.addEventListener('change', () => ((settings.intro = el.intro.checked), changed()));
    el.outro.addEventListener('change', () => ((settings.outro = el.outro.checked), changed()));
    el.introTitle.addEventListener('change', () => ((settings.introTitle = el.introTitle.value.trim()), changed()));
    for (const radio of el.clockPositions) {
      radio.addEventListener('change', () => ((settings.clockPosition = radio.value), changed()));
    }
  }

  // 画面の更新（app.js の render から呼ばれる）
  update(session) {
    const { el, settings } = this;
    const { main, total } = exportSeconds(session, settings.length, this.options());
    const end = session.stoppedAt ?? session.startedAt;
    const short = main < settings.length;
    el.summary.textContent =
      `${formatDuration(activeElapsed(session, end))} の撮影から、${Math.round(total)}秒（${session.width}×${session.height}）の動画を作ります。` +
      (short ? ' 撮影が短いため、設定した長さより短くなります。' : '');

    el.exportButton.hidden = Boolean(this.result);
    el.exportButton.disabled = this.exporting || !canExport();
    el.exportButton.textContent = this.exporting ? '書き出し中…' : 'MP4に書き出す';
    el.saveButton.hidden = !this.result;
    el.saveButton.textContent = canPickSaveLocation() ? '保存先を選んで保存' : 'ダウンロード';
    el.shareButton.hidden = !this.result?.canShare;

    el.poster.hidden = Boolean(this.result);
    el.resultVideo.hidden = !this.result;
    el.chip.hidden = Boolean(this.result);
    el.chip.textContent = '書き出しのイメージ（最後のコマ）';
    el.clockPositions.forEach((r) => (r.disabled = this.exporting || !settings.clock));
    el.introTitle.disabled = this.exporting || !settings.intro;
    for (const input of [el.deflicker, el.clock, el.intro, el.outro]) input.disabled = this.exporting;

    this.updatePoster(session);
  }

  // 最後のコマに、時刻の表示を重ねた完成イメージを作る
  async updatePoster(session) {
    const last = session.frames.at(-1);
    if (!last) return;
    const key = `${session.startedAt}:${last.id}:${this.settings.clock}:${this.settings.clockPosition}`;
    if (key === this.posterKey) return;
    this.posterKey = key;
    const blob = await this.store.getFrameBlob(last.id);
    if (!blob || key !== this.posterKey) return;
    const image = await createImageBitmap(blob);
    const canvas = this.posterCanvas;
    canvas.width = session.width;
    canvas.height = session.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    if (this.settings.clock) drawClock(ctx, canvas.width, canvas.height, last.t, activeElapsed(session, last.t), this.settings.clockPosition);
    canvas.toBlob((posterBlob) => {
      if (!posterBlob || key !== this.posterKey) return;
      if (this.posterUrl) URL.revokeObjectURL(this.posterUrl);
      this.posterUrl = URL.createObjectURL(posterBlob);
      this.el.poster.src = this.posterUrl;
    }, 'image/jpeg', 0.85);
  }

  clearResult() {
    if (this.result) URL.revokeObjectURL(this.result.url);
    this.result = null;
    this.el.resultVideo.removeAttribute('src');
    this.el.resultVideo.load?.();
  }

  reset() {
    this.clearResult();
    this.posterKey = '';
    if (this.posterUrl) URL.revokeObjectURL(this.posterUrl);
    this.posterUrl = null;
    this.el.poster.removeAttribute('src');
  }

  async runExport() {
    const session = this.recorder.session;
    if (!session || this.exporting) return;
    const { el } = this;
    this.exporting = true;
    this.clearResult();
    el.progressWrap.hidden = false;
    el.progress.value = 0;
    el.progressText.textContent = '0%';
    this.onChange();
    try {
      const { blob } = await exportMp4({
        store: this.store,
        session,
        outputSeconds: this.settings.length,
        options: this.options(),
        canvas: el.workCanvas,
        onProgress: (ratio) => {
          el.progress.value = ratio;
          el.progressText.textContent = `${Math.floor(ratio * 100)}%`;
        },
      });
      const name = `timelapse-${fileStamp(session.startedAt)}.mp4`;
      const file = new File([blob], name, { type: 'video/mp4' });
      // macOS の共有メニュー（「写真に追加」など）に渡せるか
      const canShare = Boolean(navigator.canShare?.({ files: [file] }));
      this.result = { blob, file, canShare, url: URL.createObjectURL(blob), name };
      el.resultVideo.src = this.result.url;
    } catch (error) {
      this.banners.show('export', { kind: 'warning', html: `<strong>書き出しに失敗しました。</strong> ${escapeHtml(error.message)}` });
    } finally {
      this.exporting = false;
      el.progressWrap.hidden = true;
      this.onChange();
      if (this.result) el.saveButton.focus();
    }
  }

  // macOS の共有メニューを開く。「写真に追加」を選ぶと写真アプリに入る
  async runShare() {
    if (!this.result?.canShare) return;
    try {
      await navigator.share({ files: [this.result.file], title: this.result.name });
    } catch (error) {
      if (error.name === 'AbortError') return; // メニューを閉じただけ
      this.banners.show('saved', { kind: 'warning', html: `<strong>共有できませんでした。</strong> ${escapeHtml(error.message)}` });
    }
  }

  async runSave() {
    if (!this.result) return;
    try {
      const { saved, name, downloaded } = await saveVideo(this.result.blob, this.result.name);
      if (!saved) return;
      this.banners.show('saved', {
        kind: 'success',
        html:
          `<strong>${downloaded ? 'ダウンロードしました' : '保存しました'}：</strong>${escapeHtml(name)}` +
          (downloaded ? '（保存先を選ぶには、Safari の「設定」→「一般」→「ファイルのダウンロード先」を「ダウンロードごとに確認」にしてください）' : ''),
      });
    } catch (error) {
      this.banners.show('saved', { kind: 'warning', html: `<strong>保存できませんでした。</strong> ${escapeHtml(error.message)}` });
    }
  }
}
