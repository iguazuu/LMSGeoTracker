/* Utilitas umum: teks, tanggal, tautan, ikon, toast, modal. */
window.App = { actions: {}, changes: {}, views: {} };

(function (App) {
  const U = App.U = {};

  U.STATUSES = ['Belum', 'Proses', 'Revisi', 'Selesai'];
  U.PALETTE = ['#C4B5FD', '#7DD3FC', '#5EEAD4', '#FDBA74', '#F9A8D4', '#A5B4FC',
    '#BEF264', '#D6BCAA', '#CBD5E1', '#E9A8F2', '#FCA5A5', '#FCD34D'];

  U.esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.uid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  U.now = () => new Date().toISOString();

  U.icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.LUCIDE[name] || ''}</svg>`;

  /* ---------- Tanggal (selalu kalender lokal, disimpan sebagai YYYY-MM-DD) ---------- */
  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  U.MONTHS = MONTHS;
  const pad = n => String(n).padStart(2, '0');
  U.pad = pad;
  U.ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  U.today = () => { const d = new Date(); return U.ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  U.isDate = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  };
  const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  /* Selisih hari kalender dari hari ini; null bila tanpa deadline. */
  U.daysLeft = s => (U.isDate(s) ? Math.round((utc(s) - utc(U.today())) / 86400000) : null);
  U.fmtDate = (s, style) => {
    if (!U.isDate(s)) return '';
    const [y, m, d] = s.split('-').map(Number);
    const f = style || App.prefs?.dateFormat || 'medium';
    if (f === 'numeric') return `${pad(d)}/${pad(m)}/${y}`;
    if (f === 'long') return `${d} ${MONTHS[m - 1]} ${y}`;
    const day = DAYS[new Date(utc(s)).getUTCDay()];
    if (f === 'full') return `${day}, ${d} ${MONTHS[m - 1]} ${y}`;
    return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
  };
  U.fmtTime = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `${U.fmtDate(U.ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()))}, ${pad(d.getHours())}.${pad(d.getMinutes())}`;
  };
  U.localDay = iso => { const d = new Date(iso); return U.ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  U.dayName = d => DAYS[d.getDay()];
  U.remaining = t => {
    const n = U.daysLeft(t.deadline);
    if (n === null) return '';
    if (t.status === 'Selesai') return '';
    if (n < 0) return `Terlambat ${-n} hari`;
    if (n === 0) return 'Hari ini';
    if (n === 1) return 'Besok';
    return `${n} hari lagi`;
  };

  U.pct = (a, b) => (b ? Math.round(a / b * 10000) / 100 : 0);
  U.fmtPct = n => n.toLocaleString('id-ID', { maximumFractionDigits: 2 }) + '%';

  /* Hanya tautan http/https yang boleh dibuka. */
  U.safeUrl = s => {
    try {
      const u = new URL(String(s || '').trim());
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  };
  U.linkBtn = (url, label, cls = 'btn btn-sm', icon = 'external-link') => {
    const safe = U.safeUrl(url);
    return safe
      ? `<a class="${cls}" href="${U.esc(safe)}" target="_blank" rel="noopener noreferrer">${U.icon(icon)}${label ? `<span>${label}</span>` : ''}</a>`
      : `<button class="${cls}" disabled title="${url ? 'Tautan tidak valid' : 'Tautan kosong'}">${U.icon(icon)}${label ? `<span>${label}</span>` : ''}</button>`;
  };

  U.textColor = hex => {
    const n = parseInt(hex.slice(1), 16);
    const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255));
    return l > 140 ? '#172B46' : '#FFFFFF';
  };
  U.isColor = c => /^#[0-9a-fA-F]{6}$/.test(c || '');

  U.download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  U.options = (list, selected) => list.map(o => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${U.esc(v)}"${String(v) === String(selected) ? ' selected' : ''}>${U.esc(l)}</option>`;
  }).join('');

  U.empty = (title, text, buttons = '') => `<div class="empty">${U.icon('clipboard-list', 'xl')}<h3>${title}</h3><p>${text}</p><div class="row center">${buttons}</div></div>`;

  /* ---------- Toast ---------- */
  U.toast = (msg, type = 'ok', action) => {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${U.icon(type === 'ok' ? 'circle-check' : type === 'info' ? 'info' : 'triangle-alert')}<span>${U.esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button');
      b.className = 'btn btn-sm';
      b.textContent = action.label;
      b.onclick = () => { el.remove(); action.run(); };
      el.appendChild(b);
    }
    document.getElementById('toasts').appendChild(el);
    setTimeout(() => el.remove(), action ? 10000 : type === 'error' ? 7000 : 3200);
  };

  /* ---------- Modal (bisa bertumpuk) ---------- */
  const stack = [];
  U.modal = ({ title, body, footer = '', side = false, wide = false, onClose }) => {
    const wrap = document.createElement('div');
    wrap.className = `overlay${side ? ' side' : ''}`;
    wrap.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(title)}" tabindex="-1">
      <header><h2>${U.esc(title)}</h2><button class="icon-btn" data-close title="Tutup" aria-label="Tutup">${U.icon('x')}</button></header>
      <div class="modal-body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</div>`;
    const prev = document.activeElement;
    const m = {
      el: wrap,
      close() {
        const i = stack.indexOf(m);
        if (i < 0) return;
        stack.splice(i, 1);
        wrap.remove();
        if (!stack.length) document.body.classList.remove('no-scroll');
        if (prev && prev.isConnected) prev.focus();
        onClose && onClose();
      }
    };
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) m.close(); });
    wrap.querySelector('[data-close]').onclick = () => m.close();
    document.getElementById('modals').appendChild(wrap);
    document.body.classList.add('no-scroll');
    stack.push(m);
    (wrap.querySelector('[autofocus]') || wrap.querySelector('.modal')).focus();
    return m;
  };
  U.closeAll = () => [...stack].reverse().forEach(m => m.close());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });

  U.confirm = ({ title, message, ok = 'Ya, lanjutkan', danger = false }) => new Promise(resolve => {
    let result = false;
    const m = U.modal({
      title,
      body: `<p>${message}</p>`,
      footer: `<button class="btn" data-no>Batal</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${ok}</button>`,
      onClose: () => resolve(result)
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-yes]').onclick = () => { result = true; m.close(); };
  });
})(window.App);
