// ワールド図鑑：すべてのワールドを、解放する前から見られるようにする
// ・一覧：完成した姿の画像、完成までの時間、状態（育てている・完成・解放済み・未解放）
// ・詳しく：つまんで回せる3Dの見本、育ち具合のスライダー、段階の一覧、始める／鍵で解放する
import { syncNow } from '../world/sync.js';
import { WORLDS, scaledStages, stageInfo, finishMinutes, baseMinutes } from '../world/worlds.js';
import { isComplete } from '../world/progress.js';
import { minutesText } from '../world/card.js';
import { escapeHtml } from '../ui.js';
import { thumbUrl } from './preview.js';

const ORDER = ['garden', 'botanical', 'harbor', 'snow', 'aquarium', 'observatory', 'station', 'sannomiya', 'expo', 'kyoto', 'osaka', 'tokyo', 'campus'];

export class Catalog {
  constructor({ progress, preview, confirm, banners, onStart, onChanged }) {
    Object.assign(this, { progress, preview, confirm, banners, onStart, onChanged });
  }

  worlds() {
    return [...WORLDS].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  }

  status(world) {
    const islands = this.progress.islands.filter((i) => i.world === world.id);
    const done = islands.filter(isComplete).length;
    const growing = islands.some((i) => !isComplete(i));
    if (!this.progress.isUnlocked(world.id)) return { key: 'locked', label: '未解放' };
    if (growing) return { key: 'growing', label: '育てています' };
    if (done) return { key: 'done', label: `完成 ${done}回` };
    return { key: 'open', label: world.special ? '特別な名所' : '解放済み' };
  }

  keysText() {
    const keys = this.progress.keys;
    return keys
      ? `鍵が ${keys}つあります。好きな名所を解放できます。`
      : '名所を1つ完成させるごとに鍵が1つもらえます。鍵で、好きな名所を解放できます。';
  }

  // 一覧
  renderList(body) {
    const cards = this.worlds()
      .map((w) => {
        const st = this.status(w);
        return `<button type="button" class="wp-world" data-world="${w.id}" data-status="${st.key}">
          <span class="wp-world-thumb" data-thumb="${w.id}" aria-hidden="true"></span>
          <span class="wp-world-name">${escapeHtml(w.name)}</span>
          <small>完成まで${minutesText(finishMinutes(w))}</small>
          <span class="wp-badge" data-status="${st.key}">${st.key === 'locked' ? '🔒 ' : ''}${escapeHtml(st.label)}</span>
        </button>`;
      })
      .join('');
    body.innerHTML = `<p class="wp-text">${this.keysText()}</p><div class="wp-worlds">${cards}</div>`;
    body.querySelectorAll('[data-world]').forEach((b) => b.addEventListener('click', () => this.onOpenWorld?.(b.dataset.world)));
    body.querySelectorAll('[data-thumb]').forEach((slot) => (slot.style.backgroundImage = `url(${thumbUrl(slot.dataset.thumb)})`));
  }

  // 1つのワールドの詳しい情報
  renderWorld(body, id) {
    const w = WORLDS.find((x) => x.id === id);
    const st = this.status(w);
    const stages = scaledStages(w);
    const finish = finishMinutes(w);
    const unlocked = this.progress.isUnlocked(id);
    const canStart = this.progress.startableWorlds.some((x) => x.id === id);
    let action = '';
    if (canStart) action = '<button type="button" class="btn btn-filled" data-action="start">この名所を始める</button>';
    else if (unlocked) action = '<p class="wp-text">今育てている名所を完成させると、この名所を始められます。</p>';
    else if (this.progress.keys > 0) action = '<button type="button" class="btn btn-filled" data-action="unlock">鍵を使って解放する</button>';
    else action = '<p class="wp-text">名所を1つ完成させると鍵がもらえ、この名所を解放できます。</p>';

    const items = stages.map((s) => `<li data-state="todo" data-at="${s.at}"><span class="mark" aria-hidden="true">○</span><span>${escapeHtml(s.name)}</span><time>${minutesText(s.at)}</time></li>`).join('');
    body.innerHTML = `
      <div class="wp-detail">
      <div class="wp-detail-view">
      <div class="wp-preview" data-preview></div>
      <p class="wp-hint">ドラッグで回す・ホイールやピンチで拡大</p>
      <div class="field">
        <label for="preview-slider" class="field-label">見本の育ち具合：<span data-slider-label></span></label>
        <input id="preview-slider" class="wp-slider" type="range" min="0" max="${finish}" step="5" value="${finish}">
      </div>
      </div>
      <div class="wp-detail-info">
      <dl class="wp-stats">
        <div><dt>完成まで</dt><dd>${minutesText(finish)}</dd></div>
        <div><dt>状態</dt><dd>${escapeHtml(st.label)}</dd></div>
      </dl>
      ${action}
      <h3 class="wp-eyebrow">発展の段階</h3>
      <ol class="wp-timeline">${items}</ol>
      ${w.credit ? `<p class="wp-text wp-credit">${escapeHtml(w.credit)}</p>` : ''}
      </div>
      </div>`;

    const slider = body.querySelector('#preview-slider');
    const label = body.querySelector('[data-slider-label]');
    const list = [...body.querySelectorAll('.wp-timeline li')];
    const sync = () => {
      const minutes = Number(slider.value);
      const { index, current } = stageInfo(stages, minutes);
      label.textContent = `${minutesText(minutes)}（${current.name}）`;
      list.forEach((li, i) => {
        li.dataset.state = i < index ? 'done' : i === index ? 'current' : 'todo';
        li.querySelector('.mark').textContent = i < index ? '✓' : i === index ? '●' : '○';
      });
      this.preview.setMinutes(baseMinutes(w, minutes));
    };
    slider.addEventListener('input', sync);
    this.preview.startLive(body.querySelector('[data-preview]'), id, baseMinutes(w, finish));
    sync(); // 3D の準備を待たずに、段階の一覧を出す

    body.querySelector('[data-action="start"]')?.addEventListener('click', () => this.onStart(id));
    body.querySelector('[data-action="unlock"]')?.addEventListener('click', async () => {
      const ok = await this.confirm({ heading: `「${w.name}」を解放しますか？`, body: `鍵を1つ使います（残り ${this.progress.keys}つ）。`, okLabel: '解放する' });
      if (!ok) return;
      this.progress.unlockWorld(id);
      syncNow();
      this.banners.show('world', { kind: 'success', html: `<strong>「${escapeHtml(w.name)}」を解放しました。</strong>` });
      this.onChanged();
    });
  }
}
