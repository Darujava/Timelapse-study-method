// 撮影ページの主役になるダイヤル：中央に時間、まわりの120本の目盛りに進み具合
// ・自動で終了を設定しているとき：1周が撮影の始まりから終わりまで
// ・設定していないとき：1周が60分（1時間ごとに最初から塗り直す）
import { loadDesignFonts } from './design/common.js';

const TICKS = 120;
const CENTER = 370;
const OUTER = 352;
const SOON_MS = 5 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');

// 残り時間：1:02:03 / 2:03
export function remainingText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// 残り時間を言葉で：1時間2分 / 35分52秒 / 40秒
function remainingWords(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}時間${m}分`;
  return m ? `${m}分${pad(s)}秒` : `${s}秒`;
}

export class Dial {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.root = $('dial');
    this.label = $('dial-label');
    this.time = $('dial-time');
    this.note = $('dial-note');
    this.filled = null;
    this.ticks = Array.from({ length: TICKS }, (_, i) => {
      const angle = (i / TICKS) * 2 * Math.PI;
      const major = i % 10 === 0;
      const inner = major ? 308 : 322;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', CENTER + inner * Math.sin(angle));
      line.setAttribute('y1', CENTER - inner * Math.cos(angle));
      line.setAttribute('x2', CENTER + OUTER * Math.sin(angle));
      line.setAttribute('y2', CENTER - OUTER * Math.cos(angle));
      if (major) line.setAttribute('class', 'major');
      return line;
    });
    $('dial-ticks').append(...this.ticks);
    loadDesignFonts();
  }

  // 撮影前。plannedMs：自動終了までの長さ（なければ null）、endText：終了する時刻
  showReady({ plannedMs, endText }) {
    if (plannedMs) this.write('自動で終了', remainingText(plannedMs), `今始めると ${endText} に終了`);
    else this.write('経過時間', '0:00:00', '終了時刻は決めていません');
    this.fill(0);
    this.setState('ready');
  }

  // 撮影中。elapsedText：経過時間、plan：自動終了の予定 { total, remaining, endText }（なければ null）
  showActive({ elapsed, elapsedText, plan, paused }) {
    let note = '';
    if (plan) {
      const soon = plan.remaining <= SOON_MS;
      note = `${soon ? 'まもなく終了' : `${plan.endText} に終了`}　あと${remainingWords(plan.remaining)}`;
      this.fill(1 - Math.max(0, plan.remaining) / Math.max(1, plan.total));
    } else {
      this.fill((elapsed % HOUR_MS) / HOUR_MS);
    }
    this.write(paused ? '一時停止中' : '経過時間', elapsedText, note);
    this.setState(paused ? 'paused' : 'recording');
  }

  write(label, time, note) {
    this.label.textContent = label;
    this.time.textContent = time;
    this.time.classList.toggle('dial-time-long', time.length > 7);
    this.note.textContent = note;
  }

  setState(state) {
    this.root.dataset.state = state;
  }

  // 目盛りを割合の分だけ塗る。始めたことが分かるよう、撮影中は最低1本塗る
  fill(ratio) {
    const count = ratio > 0 ? Math.min(TICKS, Math.max(1, Math.floor(ratio * TICKS))) : 0;
    if (count === this.filled) return;
    this.filled = count;
    this.ticks.forEach((tick, i) => tick.classList.toggle('on', i < count));
  }
}
