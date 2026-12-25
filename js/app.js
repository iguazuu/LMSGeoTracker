/* Kerangka aplikasi: navigasi, render, event, notifikasi, onboarding. */
(function (App) {
  const U = App.U, DB = App.DB, S = App.state;
  const PAGES = [['dashboard', 'Dashboard', 'layout-dashboard'], ['tasks', 'Daftar Tugas', 'list-checks'], ['courses', 'Mata Kuliah', 'book-open'],
    ['calendar', 'Kalender Deadline', 'calendar-days'], ['activity', 'Riwayat Aktivitas', 'history'], ['io', 'Import & Export', 'arrow-down-up'], ['settings', 'Pengaturan', 'settings']];
  const page = () => { const p = location.hash.replace('#/', ''); return PAGES.some(x => x[0] === p) ? p : 'dashboard'; };
  const $ = id => document.getElementById(id);

  const reminders = () => S.tasks.filter(t => {
    const n = U.daysLeft(t.deadline);
    return t.status !== 'Selesai' && n !== null && n <= App.prefs.notifyDays;
  }).sort((a, b) => a.deadline.localeCompare(b.deadline));

  App.render = () => {
    const p = page(), info = PAGES.find(x => x[0] === p);
    const active = document.activeElement;
    const focus = active?.id ? `#${active.id}` : active?.dataset?.change && active.dataset.id ? `[data-change="${active.dataset.change}"][data-id="${CSS.escape(active.dataset.id)}"]` : '';
    const scroll = [...document.querySelectorAll('.table-wrap,.scroll-box')].map(e => [e.scrollLeft, e.scrollTop]);
    const y = window.scrollY;

    document.body.classList.toggle('mini', App.prefs.sidebarMini);
    document.body.classList.toggle('mobile-table', App.prefs.mobileView === 'table');
    document.title = `${info[1]} · PPG Task Monitoring`;
    $('page-title').textContent = info[1];
    $('identity').innerHTML = `<b>${U.esc(S.profile.nama) || 'Nama belum diisi'}</b><small>${S.profile.nim ? 'NIM ' + U.esc(S.profile.nim) : 'NIM belum diisi'}</small>`;
    $('nav').innerHTML = PAGES.map(([k, label, icon]) => `<a href="#/${k}" class="${k === p ? 'active' : ''}" ${k === p ? 'aria-current="page"' : ''} title="${label}">${U.icon(icon)}<span>${label}</span></a>`).join('');
    const count = App.prefs.notify ? reminders().length : 0;
    $('bell-count').textContent = count;
    $('bell-count').hidden = !count;
    $('view').innerHTML = App.views[p]();
    App.afterRender();
    App.applyZoom();
    App.refreshDetail();
    if (p === 'settings') App.storageInfo();

    if (App.lastPage === p) {
      window.scrollTo(0, y);
      document.querySelectorAll('.table-wrap,.scroll-box').forEach((e, i) => { if (scroll[i]) [e.scrollLeft, e.scrollTop] = scroll[i]; });
      if (focus && !document.querySelector('.overlay')) document.querySelector(focus)?.focus({ preventScroll: true });
    } else window.scrollTo(0, 0);
    App.lastPage = p;
  };

  function showReminders() {
    const list = reminders();
    const m = U.modal({
      title: 'Notifikasi deadline',
      body: !App.prefs.notify ? '<p>Notifikasi dinonaktifkan. Aktifkan di Pengaturan.</p>'
        : list.length ? list.map(t => `<button class="cal-item status-${t.status}" data-action="detail" data-id="${U.esc(t.id)}" style="border-left-color:${App.course(t.mataKuliahId).warna}"><span class="title">${U.esc(App.taskName(t))}</span><small>${U.fmtDate(t.deadline)} · ${U.remaining(t)}</small></button>`).join('')
          : `<p>Tidak ada tugas terlambat atau jatuh tempo dalam ${App.prefs.notifyDays} hari.</p>`
    });
    return m;
  }

  function onboarding() {
    const m = U.modal({
      title: 'Selamat datang di PPG Task Monitoring',
      body: `<p>Mulai dengan mengimpor file <b>Kalender LMS.xlsx</b>. Data disimpan hanya di browser perangkat ini.</p>
        <label class="dropzone" tabindex="0">${U.icon('file-spreadsheet', 'xl')}<b>Pilih atau seret file Excel ke sini</b><span class="muted">.xlsx</span><input type="file" accept=".xlsx" hidden></label>`,
      footer: `<label class="btn file">Restore backup JSON<input type="file" accept=".json" data-json></label><button class="btn" data-skip>Mulai tanpa import</button>`
    });
    const zone = m.el.querySelector('.dropzone'), input = zone.querySelector('input');
    const take = async f => { if (!f) return; m.close(); await App.IO.previewFile(f); };
    input.onchange = () => take(input.files[0]);
    zone.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
    zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
    zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = e => { e.preventDefault(); take(e.dataTransfer.files[0]); };
    m.el.querySelector('[data-json]').onchange = e => { const f = e.target.files[0]; m.close(); App.IO.restoreFile(f); };
    m.el.querySelector('[data-skip]').onclick = async () => { try { await DB.setFlags({ onboarded: true }); } catch { /* dilaporkan */ } m.close(); };
  }

  const closeDrawer = () => document.body.classList.remove('drawer');
  Object.assign(App.actions, {
    onboarding,
    go: el => { location.hash = el.dataset.to; },
    menu: () => {
      if (window.matchMedia('(max-width: 820px)').matches) document.body.classList.toggle('drawer');
      else { App.setPrefs({ sidebarMini: !App.prefs.sidebarMini }); document.body.classList.toggle('mini', App.prefs.sidebarMini); setTimeout(App.applyZoom, 250); }
    },
    'close-drawer': closeDrawer,
    notifications: showReminders,
    top: () => window.scrollTo({ top: 0, behavior: 'smooth' })
  });

  const dispatch = (map, attr) => e => {
    const el = e.target.closest?.(`[data-${attr}]`);
    if (!el) return;
    const fn = map()?.[el.dataset[attr]];
    if (fn) fn(el, e);
  };
  document.addEventListener('click', dispatch(() => App.actions, 'action'));
  document.addEventListener('change', dispatch(() => App.changes, 'change'));
  document.addEventListener('input', dispatch(() => App.inputs, 'input'));
  window.addEventListener('hashchange', () => { closeDrawer(); U.closeAll(); App.render(); });
  window.addEventListener('scroll', () => { $('to-top').hidden = !(page() === 'tasks' && window.scrollY > 500); }, { passive: true });

  async function start() {
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = U.icon(el.dataset.icon) + el.innerHTML; });
    try { await DB.load(); }
    catch (err) {
      console.error(err);
      $('view').innerHTML = U.empty('Penyimpanan tidak tersedia', 'IndexedDB tidak dapat dibuka. Jangan gunakan mode penyamaran, lalu muat ulang halaman. ' + U.esc(err?.message || ''));
      return;
    }
    App.render();
    if (!S.tasks.length && !S.flags.onboarded) {
      /* Pemakaian pertama: muat file bawaan; bila gagal, tawarkan upload manual. */
      try { await App.IO.loadDefault(); }
      catch (err) { console.error(err); onboarding(); }
    } else if (App.prefs.notify) {
      const list = reminders();
      const late = list.filter(t => U.daysLeft(t.deadline) < 0).length;
      if (late) U.toast(`${late} tugas terlambat.`, 'error');
      if (list.length - late) U.toast(`${list.length - late} tugas mendekati deadline.`, 'info');
    }
    App.IO.checkUpdate().catch(err => console.error(err));
    let day = U.today();
    setInterval(() => { App.tick(); if (U.today() !== day && !document.querySelector('.overlay')) { day = U.today(); App.render(); } }, 1000);
    navigator.storage?.persist?.().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('service-worker.js').catch(err => console.warn('Service worker gagal', err));
    }
  }
  start();
})(window.App);
