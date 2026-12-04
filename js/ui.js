// 画面まわりの小さな部品：表示の整形、お知らせ、確認ダイアログ

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatInterval(ms) {
  const sec = ms / 1000;
  if (sec < 60) return `${Number(sec.toFixed(sec < 1 ? 2 : 1))}秒`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s ? `${m}分${s}秒` : `${m}分`;
}

// 「あと何分」の大まかな表示
export function formatRemaining(ms) {
  const min = Math.ceil(ms / 60000);
  if (min <= 1) return 'あと1分以内';
  if (min < 60) return `あと${min}分`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `あと${h}時間${m}分` : `あと${h}時間`;
}

export function fileStamp(time) {
  const d = new Date(time);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// ===== お知らせ =====
// kind: 'info' | 'warning' | 'success'
export function createBanners(container) {
  function remove(id) {
    container.querySelector(`[data-id="${id}"]`)?.remove();
  }

  function show(id, { html, kind = 'info', actions = [], dismissible = true }) {
    remove(id);
    const banner = document.createElement('div');
    banner.className = `banner${kind === 'info' ? '' : ` banner-${kind}`}`;
    banner.dataset.id = id;
    banner.setAttribute('role', kind === 'warning' ? 'alert' : 'status');

    const text = document.createElement('p');
    text.className = 'banner-text';
    text.innerHTML = html;
    banner.append(text);

    const all = dismissible ? [...actions, { label: '閉じる', onClick: () => remove(id) }] : actions;
    if (all.length) {
      const wrap = document.createElement('div');
      wrap.className = 'actions';
      for (const { label, onClick } of all) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-text';
        button.textContent = label;
        button.addEventListener('click', onClick);
        wrap.append(button);
      }
      banner.append(wrap);
    }
    container.append(banner);
  }

  return { show, remove };
}

// ===== 確認ダイアログ =====
export function createConfirm(dialog) {
  const title = dialog.querySelector('#confirm-title');
  const text = dialog.querySelector('#confirm-text');
  const ok = dialog.querySelector('#confirm-ok');

  return function confirm({ heading, body, okLabel, danger = false }) {
    title.textContent = heading;
    text.textContent = body;
    ok.textContent = okLabel;
    ok.className = `btn ${danger ? 'btn-danger' : 'btn-filled'}`;
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
      dialog.returnValue = 'cancel';
      dialog.showModal();
    });
  };
}
