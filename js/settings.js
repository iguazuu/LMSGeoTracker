/* Preferensi (LocalStorage), profil, dan halaman Pengaturan. */
(function (App) {
  const U = App.U, DB = App.DB, S = App.state;
  const KEY = 'ppg-prefs';
  const DEFAULTS = { pageSize: 25, dateFormat: 'medium', density: 'comfortable', hiddenColumns: [], sidebarMini: false, notify: true, notifyDays: 3, lastBackup: '', mobileView: 'cards', tableZoom: 100 };

  /* Nilai dari LocalStorage/backup divalidasi sebelum dipakai. */
  const clean = p => {
    const o = { ...DEFAULTS, ...p };
    if (![10, 25, 50, 100, 'all'].includes(o.pageSize)) o.pageSize = 25;
    if (!['medium', 'long', 'numeric', 'full'].includes(o.dateFormat)) o.dateFormat = 'medium';
    if (!['comfortable', 'compact'].includes(o.density)) o.density = 'comfortable';
    if (!['cards', 'table'].includes(o.mobileView)) o.mobileView = 'cards';
    if (o.tableZoom !== 'fit') o.tableZoom = Math.min(150, Math.max(30, Number(o.tableZoom) || 100));
    if (!Array.isArray(o.hiddenColumns)) o.hiddenColumns = [];
    o.notifyDays = Math.min(30, Math.max(0, Number(o.notifyDays) || 0));
    return o;
  };
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* abaikan */ }
  App.prefs = clean(stored);
  App.setPrefs = patch => {
    App.prefs = clean({ ...App.prefs, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(App.prefs)); }
    catch { U.toast('Preferensi tidak dapat disimpan di browser ini.', 'error'); }
  };

  App.editProfile = () => {
    U.closeAll();
    const m = U.modal({
      title: 'Edit profil',
      body: `<form id="profile-form"><label class="field"><span>Nama mahasiswa</span><input name="nama" value="${U.esc(S.profile.nama)}" autofocus></label>
        <label class="field"><span>NIM</span><input name="nim" value="${U.esc(S.profile.nim)}" inputmode="numeric"></label></form>`,
      footer: '<button class="btn" data-no>Batal</button><button class="btn btn-primary" type="submit" form="profile-form">Simpan</button>'
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    const f = m.el.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      try { await DB.saveProfile({ nama: f.nama.value.trim(), nim: f.nim.value.trim() }); } catch { return; }
      m.close();
      U.toast('Profil disimpan.');
    };
  };

  App.views.settings = () => {
    const p = App.prefs;
    const select = (key, label, opts) => `<label class="field"><span>${label}</span><select data-change="pref" data-key="${key}">${U.options(opts, p[key])}</select></label>`;
    return `<div class="grid two">
      <section class="card"><h2>Profil mahasiswa</h2><p>Nama: <b>${U.esc(S.profile.nama) || '-'}</b><br>NIM: <b>${U.esc(S.profile.nim) || '-'}</b></p>
        <button class="btn btn-primary" data-action="edit-profile">Edit nama dan NIM</button></section>
      <section class="card"><h2>Tampilan</h2>
        ${select('pageSize', 'Jumlah tugas per halaman', [[10, '10'], [25, '25'], [50, '50'], [100, '100'], ['all', 'Semua tugas']])}
        ${select('dateFormat', 'Format tanggal Indonesia', [['medium', '24 Des 2026'], ['long', '24 Desember 2026'], ['numeric', '24/12/2026'], ['full', 'Kamis, 24 Desember 2026']])}
        ${select('density', 'Kerapatan tabel', [['comfortable', 'Nyaman'], ['compact', 'Ringkas']])}
        ${select('mobileView', 'Daftar tugas di HP', [['cards', 'Kartu'], ['table', 'Tabel (geser)']])}
        <button class="btn" data-action="columns">${U.icon('columns-3')}<span>Atur kolom tabel</span></button></section>
      <section class="card"><h2>Notifikasi dalam aplikasi</h2>
        <label class="check"><input type="checkbox" data-change="pref-check" data-key="notify" ${p.notify ? 'checked' : ''}> Ingatkan tugas terlambat dan mendekati deadline</label>
        <label class="field"><span>Ingatkan berapa hari sebelum deadline</span><input type="number" min="0" max="30" value="${p.notifyDays}" data-change="pref" data-key="notifyDays"></label>
        <p class="muted">Pengingat muncul saat aplikasi dibuka dan di ikon lonceng.</p></section>
      <section class="card"><h2>Warna mata kuliah</h2>${S.courses.length ? S.courses.map(c => `<label class="color-row"><input type="color" value="${c.warna}" data-change="course-color" data-id="${U.esc(c.id)}"> ${U.esc(c.nama)}</label>`).join('') : '<p class="muted">Belum ada mata kuliah.</p>'}</section>
      <section class="card"><h2>Backup dan restore</h2><p class="muted">Backup terakhir: <b>${p.lastBackup ? U.fmtTime(p.lastBackup) : 'belum pernah'}</b></p>
        <div class="row"><button class="btn btn-primary" data-action="backup">Backup JSON</button><label class="btn file">Restore JSON<input type="file" accept=".json,application/json" data-change="restore-file"></label></div></section>
      <section class="card"><h2>Penyimpanan lokal</h2>
        <p>${S.tasks.length} tugas, ${S.courses.length} mata kuliah, ${S.activities.length} riwayat.</p><p id="storage-info" class="muted">Memeriksa ruang penyimpanan…</p>
        <p class="warn-box">Data disimpan di IndexedDB browser ini. Menghapus data situs/browser akan menghapus database. Lakukan backup secara berkala. Data tidak tersinkron otomatis antarperangkat.</p>
        <button class="btn" data-action="persist">Minta penyimpanan permanen</button></section></div>`;
  };

  App.storageInfo = async () => {
    const el = document.getElementById('storage-info');
    if (!el) return;
    if (!navigator.storage?.estimate) { el.textContent = 'Informasi ruang tidak tersedia di browser ini.'; return; }
    const e = await navigator.storage.estimate();
    const persisted = await navigator.storage.persisted?.();
    el.textContent = `Terpakai ${(e.usage / 1048576).toFixed(2)} MB dari kuota ${(e.quota / 1048576).toFixed(0)} MB. Penyimpanan permanen: ${persisted ? 'aktif' : 'belum aktif'}.`;
  };

  Object.assign(App.actions, {
    'edit-profile': () => App.editProfile(),
    persist: async () => {
      const ok = await navigator.storage?.persist?.();
      U.toast(ok ? 'Penyimpanan permanen aktif.' : 'Browser belum mengizinkan penyimpanan permanen. Tetap lakukan backup berkala.', ok ? 'ok' : 'info');
      App.storageInfo();
    }
  });
  Object.assign(App.changes, {
    pref: el => {
      const k = el.dataset.key;
      const v = k === 'pageSize' && el.value !== 'all' ? Number(el.value) : el.value;
      App.setPrefs({ [k]: v }); App.render(); U.toast('Pengaturan disimpan.');
    },
    'pref-check': el => { App.setPrefs({ [el.dataset.key]: el.checked }); App.render(); U.toast('Pengaturan disimpan.'); }
  });
})(window.App);
