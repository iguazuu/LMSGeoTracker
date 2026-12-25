/* Riwayat aktivitas. */
(function (App) {
  const U = App.U, S = App.state;
  const F = { from: '', to: '', type: '', limit: 50 };
  const TYPES = {
    tambah: 'Tugas ditambahkan', status: 'Status diubah', deadline: 'Deadline diperbarui', catatan: 'Catatan diperbarui',
    edit: 'Informasi tugas diubah', hapus: 'Tugas dihapus', 'tambah-mk': 'Mata kuliah ditambahkan', 'edit-mk': 'Mata kuliah diubah',
    'hapus-mk': 'Mata kuliah dihapus', profil: 'Profil diubah', import: 'Import data', restore: 'Restore backup'
  };
  const short = s => (s.length > 80 ? s.slice(0, 80) + '…' : s);

  App.activityItem = a => `<li><time>${U.fmtTime(a.at)}</time><div><b>${TYPES[a.type] || U.esc(a.type)}</b> — ${U.esc(a.object)}
    ${a.before || a.after ? `<div class="meta">${a.before ? U.esc(short(a.before)) : '<i>kosong</i>'} → ${a.after ? U.esc(short(a.after)) : '<i>kosong</i>'}</div>` : ''}</div></li>`;

  const listHtml = () => {
    const list = S.activities.filter(a => (!F.type || a.type === F.type) &&
      (!F.from || U.localDay(a.at) >= F.from) && (!F.to || U.localDay(a.at) <= F.to));
    return `<p class="count">Menampilkan ${Math.min(F.limit, list.length)} dari ${list.length} aktivitas</p>
      ${list.length ? `<ul class="timeline">${list.slice(0, F.limit).map(App.activityItem).join('')}</ul>` : U.empty('Tidak ada aktivitas', 'Belum ada catatan untuk filter ini.', '<a class="btn" href="#/tasks">Buka Daftar Tugas</a>')}
      ${list.length > F.limit ? '<div class="row center"><button class="btn" data-action="act-more">Muat lebih banyak</button></div>' : ''}`;
  };

  App.views.activity = () => `<div class="toolbar">
        <label class="inline">Dari <input type="date" value="${F.from}" data-change="act-filter" data-key="from"></label>
        <label class="inline">Sampai <input type="date" value="${F.to}" data-change="act-filter" data-key="to"></label>
        <select data-change="act-filter" data-key="type" aria-label="Jenis aktivitas">${U.options([['', 'Semua jenis aktivitas'], ...Object.entries(TYPES)], F.type)}</select>
        <button class="btn" data-action="act-reset">Reset</button></div>
      <section class="card" id="act-list">${listHtml()}</section>`;
  App.changes['act-filter'] = el => { F[el.dataset.key] = el.value; F.limit = 50; document.getElementById('act-list').innerHTML = listHtml(); };
  Object.assign(App.actions, {
    'act-reset': () => { Object.assign(F, { from: '', to: '', type: '', limit: 50 }); App.render(); },
    'act-more': () => { F.limit += 100; App.render(); }
  });
})(window.App);
