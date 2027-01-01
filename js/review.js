// 撮影後（書き出しモード）の画面：完成イメージ、書き出し、保存、書き出しの設定
import { exportMp4, exportSeconds, canExport, deflickerGains, loadPictures, selectFrames, stripCountFor } from './exporter.js';
import { createOverlay, videoSize, INTRO_SECONDS, OUTRO_SECONDS } from './overlay.js';
import { activeElapsed } from './recorder.js';
import { saveVideo, canPickSaveLocation } from './save.js';
import { escapeHtml, formatDuration, fileStamp } from './ui.js';

// 書き出しのイメージ（静止画）の大きさと、最初の画面を見せる時点（文字が出そろったところ）
const POSTER_WIDTH = 1280;
const INTRO_STILL = INTRO_SECONDS * 0.64;
const POSTER_LABELS = { intro: '最初の画面', middle: '動画の途中', outro: '最後の画面' };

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
    this.posterAt = 'middle'; // 'intro' | 'middle' | 'outro'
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
      posterPlaces: [...document.querySelectorAll('input[name="preview-at"]')],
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
      design: s.design,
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

    const changed = () => this.optionsChanged();
    for (const radio of el.posterPlaces) {
      radio.addEventListener('change', () => {
        this.posterAt = radio.value;
        this.onChange();
      });
    }
    el.deflicker.addEventListener('change', () => ((settings.deflicker = el.deflicker.checked), changed()));
    el.clock.addEventListener('change', () => ((settings.clock = el.clock.checked), changed()));
    el.intro.addEventListener('change', () => ((settings.intro = el.intro.checked), changed()));
    el.outro.addEventListener('change', () => ((settings.outro = el.outro.checked), changed()));
    el.introTitle.addEventListener('change', () => ((settings.introTitle = el.introTitle.value.trim()), changed()));
    for (const radio of el.clockPositions) {
      radio.addEventListener('change', () => ((settings.clockPosition = radio.value), changed()));
    }
  }

  // 設定が変わったら書き出し直す
  optionsChanged() {
    this.saveSettings();
    this.clearResult();
    this.onChange();
  }

  // 画面の更新（app.js の render から呼ばれる）
  update(session) {
    const { el, settings } = this;
    const { main, total } = exportSeconds(session, settings.length, this.options());
    const end = session.stoppedAt ?? session.startedAt;
    const short = main < settings.length;
    const video = videoSize(settings.design, session);
    const vertical = settings.design === 'vertical';
    el.summary.textContent =
      `${formatDuration(activeElapsed(session, end))} の撮影から、${Math.round(total)}秒（${video.width}×${video.height}）の動画を作ります。` +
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
    // 動画に入れない場面は選べないようにする
    if (!settings[this.posterAt] && this.posterAt !== 'middle') this.posterAt = 'middle';
    for (const radio of el.posterPlaces) {
      radio.disabled = this.exporting || Boolean(this.result) || (radio.value !== 'middle' && !settings[radio.value]);
      radio.checked = radio.value === this.posterAt;
    }
    el.chip.textContent = `書き出しのイメージ（${POSTER_LABELS[this.posterAt]}）`;
    el.clockPositions.forEach((r) => (r.disabled = this.exporting || !settings.clock || vertical)); // 縦型は位置が決まっている
    el.introTitle.disabled = this.exporting || !(settings.intro || settings.outro || vertical); // 縦型は題名をずっと出す
    for (const input of [el.deflicker, el.clock, el.intro, el.outro]) input.disabled = this.exporting;

    this.updatePoster(session);
  }

  // 選んだ場面（最初・途中・最後）の、書き出したときと同じ見た目の静止画を作る
  async updatePoster(session) {
    if (!session.frames.length) return;
    const { settings, posterAt } = this;
    const key = JSON.stringify([session.startedAt, session.stoppedAt, session.frames.length, posterAt, settings.length, this.options()]);
    if (key === this.posterKey) return;
    this.posterKey = key;

    const scale = Math.min(1, POSTER_WIDTH / session.width);
    const size = { width: Math.round(session.width * scale), height: Math.round(session.height * scale) };
    const chosen = selectFrames(session.frames, Math.round(settings.length * session.fps));
    const middle = Math.floor(chosen.length * 0.6);
    // 途中の場面は1コマだけ使う
    const frames = posterAt === 'middle' ? [chosen[middle]] : chosen;
    const gains = (settings.deflicker ? deflickerGains(chosen) : chosen.map(() => 1)).slice(...(posterAt === 'middle' ? [middle, middle + 1] : []));
    const stripCount = posterAt === 'outro' ? stripCountFor(settings.design, size.width, size.height) : 0;
    const pictures = await loadPictures(this.store, frames, gains, { ...size, stripCount });
    const video = videoSize(settings.design, size);
    const overlay = await createOverlay({ design: settings.design, session, title: settings.introTitle, ...video, pictures, clock: settings.clock });
    if (key !== this.posterKey) return; // 待っている間に設定が変わった

    const canvas = this.posterCanvas;
    canvas.width = video.width;
    canvas.height = video.height;
    const ctx = canvas.getContext('2d');
    if (posterAt === 'intro') overlay.drawIntro(ctx, INTRO_STILL);
    else if (posterAt === 'outro') overlay.drawOutro(ctx, OUTRO_SECONDS);
    else if (overlay.drawFrame) overlay.drawFrame(ctx, pictures.first, frames[0].t, activeElapsed(session, frames[0].t));
    else {
      ctx.drawImage(pictures.first, 0, 0);
      if (settings.clock) overlay.drawClock(ctx, frames[0].t, activeElapsed(session, frames[0].t), settings.clockPosition);
    }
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
