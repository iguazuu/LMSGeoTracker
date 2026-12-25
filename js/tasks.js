/* Halaman Daftar Tugas, detail, formulir, aksi massal. */
(function (App) {
  const U = App.U, DB = App.DB, S = App.state;

  const emptyFilter = () => ({ q: '', course: '', status: '', jenis: '', bentuk: '', minggu: '', deadline: '', from: '', to: '', pin: false });
  const V = App.taskView = { f: emptyFilter(), sort: 'nomor', dir: 1, page: 1, selected: new Set(), filtersOpen: false };

  const COLUMNS = App.COLUMNS = [
    ['nomor', 'No', 'nomor'], ['mk', 'Mata Kuliah', 'mk'], ['topik', 'Topik', 'topik'], ['kegiatan', 'Kegiatan Pembelajaran', 'kegiatan'],
    ['lms', 'Link LMS'], ['jenis', 'Jenis', 'jenis'], ['bentuk', 'Bentuk', 'bentuk'], ['minggu', 'Minggu', 'minggu'],
    ['deadline', 'Deadline', 'deadline'], ['status', 'Status', 'status'], ['catatan', 'Catatan'], ['hasil', 'Link Hasil'], ['aksi', 'Aksi']
  ];

  const cmp = (a, b) => String(a || '').localeCompare(String(b || ''), 'id', { numeric: true, sensitivity: 'base' });
  const SORTERS = {
    nomor: (a, b) => a.nomor - b.nomor,
    mk: (a, b) => cmp(App.course(a.mataKuliahId).nama, App.course(b.mataKuliahId).nama),
    topik: (a, b) => cmp(a.topik, b.topik),
    kegiatan: (a, b) => cmp(a.kegiatanPembelajaran, b.kegiatanPembelajaran),
    jenis: (a, b) => cmp(a.jenis, b.jenis),
    bentuk: (a, b) => cmp(a.bentuk, b.bentuk),
    minggu: (a, b) => cmp(a.minggu, b.minggu),
    deadline: (a, b) => cmp(a.deadline, b.deadline),
    status: (a, b) => U.STATUSES.indexOf(a.status) - U.STATUSES.indexOf(b.status),
    createdAt: (a, b) => cmp(a.createdAt, b.createdAt),
    updatedAt: (a, b) => cmp(a.updatedAt, b.updatedAt)
  };

  function matchDeadline(t, mode, f) {
    if (!mode) return true;
    const n = U.daysLeft(t.deadline);
    if (mode === 'none') return n === null;
    if (n === null) return false;
    if (mode === 'late') return n < 0 && t.status !== 'Selesai';
    if (mode === 'today') return n === 0;
    if (mode === 'tomorrow') return n === 1;
    if (mode === '3') return n >= 0 && n <= 3;
    if (mode === '7') return n >= 0 && n <= 7;
    return (!f.from || t.deadline >= f.from) && (!f.to || t.deadline <= f.to);
  }

  App.filteredTasks = () => {
    const f = V.f, q = f.q.trim().toLowerCase();
    const list = S.tasks.filter(t =>
      (!f.course || t.mataKuliahId === f.course) &&
      (!f.status || (f.status === 'open' ? t.status !== 'Selesai' : t.status === f.status)) &&
      (!f.jenis || t.jenis === f.jenis) &&
      (!f.bentuk || t.bentuk === f.bentuk) &&
      (!f.minggu || (f.minggu === '__none' ? !t.minggu : t.minggu === f.minggu)) &&
      matchDeadline(t, f.deadline, f) &&
      (!f.pin || t.favorit) &&
      (!q || [App.course(t.mataKuliahId).nama, t.topik, t.kegiatanPembelajaran, t.jenis, t.bentuk, t.catatan, t.catatanRevisi].join('\n').toLowerCase().includes(q)));
    const fn = SORTERS[V.sort] || SORTERS.nomor;
    return list.sort((a, b) => {
      /* Tanpa deadline selalu di bawah, apa pun arahnya. */
      if (V.sort === 'deadline' && !a.deadline !== !b.deadline) return a.deadline ? -1 : 1;
      return fn(a, b) * V.dir || a.nomor - b.nomor;
    });
  };

  App.showTasks = filter => {
    V.f = { ...emptyFilter(), ...filter };
    V.page = 1;
    V.selected.clear();
    U.closeAll();
    if (location.hash === '#/tasks') App.render(); else location.hash = '#/tasks';
  };

  const distinct = key => [...new Set(S.tasks.map(t => t[key]).filter(Boolean))].sort(cmp);
  const statusSelect = t => `<select class="status-select s-${t.status}" data-change="status" data-id="${U.esc(t.id)}" aria-label="Status tugas">${U.options(U.STATUSES, t.status)}</select>`;
  App.statusSelect = statusSelect;
  const badge = c => `<span class="course-badge" style="background:${c.warna};color:${U.textColor(c.warna)}">${U.esc(c.nama)}</span>`;
  App.badge = badge;
  const pinBtn = t => `<button class="icon-btn pin${t.favorit ? ' on' : ''}" data-action="pin" data-id="${U.esc(t.id)}" title="${t.favorit ? 'Lepas pin' : 'Pin tugas penting'}" aria-pressed="${!!t.favorit}">${U.icon('pin')}</button>`;
  const rowActions = t => `<button class="icon-btn" data-action="detail" data-id="${U.esc(t.id)}" title="Detail">${U.icon('eye')}</button>
    <button class="icon-btn" data-action="edit" data-id="${U.esc(t.id)}" title="Edit">${U.icon('pencil')}</button>
    <button class="icon-btn danger" data-action="delete" data-id="${U.esc(t.id)}" title="Hapus">${U.icon('trash-2')}</button>`;
  const deadlineCell = t => {
    const left = U.remaining(t), n = U.daysLeft(t.deadline);
    return `<button class="deadline-btn" data-action="quick-deadline" data-id="${U.esc(t.id)}" title="Ubah deadline">${t.deadline ? U.fmtDate(t.deadline) : '<span class="muted">+ Isi deadline</span>'}</button>
      ${left ? `<small class="left${n <= 1 ? ' urgent' : ''}">${left}</small>` : ''}`;
  };
  const sel = t => `<input type="checkbox" data-change="select" data-id="${U.esc(t.id)}" ${V.selected.has(t.id) ? 'checked' : ''} aria-label="Pilih tugas ${t.nomor}">`;

  const courseStyle = c => `style="background:${c.warna};color:${U.textColor(c.warna)}"`;

  function cell(key, t) {
    const c = App.course(t.mataKuliahId);
    switch (key) {
      case 'nomor': return `<td class="col-course" ${courseStyle(c)}>${t.nomor}</td>`;
      case 'mk': return `<td class="col-mk" ${courseStyle(c)}>${U.esc(c.nama)}</td>`;
      case 'topik': return `<td class="col-course" ${courseStyle(c)}>${U.esc(t.topik)}</td>`;
      case 'kegiatan': return `<td class="col-activity"><button class="link-btn clamp" data-action="detail" data-id="${U.esc(t.id)}">${U.esc(App.taskName(t))}</button></td>`;
      case 'lms': return `<td>${t.linkLMS ? U.linkBtn(t.linkLMS, 'LMS') : '<span class="muted">-</span>'}</td>`;
      case 'jenis': return `<td>${U.esc(t.jenis)}</td>`;
      case 'bentuk': return `<td>${U.esc(t.bentuk)}</td>`;
      case 'minggu': return `<td>${U.esc(t.minggu)}</td>`;
      case 'deadline': return `<td class="nowrap">${deadlineCell(t)}</td>`;
      case 'status': return `<td>${statusSelect(t)}</td>`;
      case 'catatan': return `<td class="col-note"><div class="clamp" title="${U.esc(t.catatan)}">${U.esc(t.catatan)}</div></td>`;
      case 'hasil': return `<td>${t.linkHasil ? U.linkBtn(t.linkHasil, 'Hasil') : '<span class="muted">-</span>'}</td>`;
      default: return `<td class="nowrap">${rowActions(t)}</td>`;
    }
  }

  function card(t) {
    const c = App.course(t.mataKuliahId);
    return `<article class="task-card status-${t.status}">
      <div class="card-head col-course" ${courseStyle(c)}><label class="check">${sel(t)} <span>No. ${t.nomor}${t.topik ? ' · ' + U.esc(t.topik) : ''}</span></label>${pinBtn(t)}</div>
      ${badge(c)}
      <button class="link-btn title" data-action="detail" data-id="${U.esc(t.id)}">${U.esc(App.taskName(t))}</button>
      <div class="meta">${[t.jenis, t.bentuk, t.minggu].filter(Boolean).map(U.esc).join(' · ')}</div>
      <div class="row">${deadlineCell(t)}</div>
      ${t.catatan ? `<div class="meta">Catatan: ${U.esc(t.catatan)}</div>` : ''}
      <div class="row between">${statusSelect(t)}<div class="nowrap">${t.linkLMS ? U.linkBtn(t.linkLMS, 'LMS') : ''} ${t.linkHasil ? U.linkBtn(t.linkHasil, 'Hasil') : ''}</div></div>
      <div class="row end">${rowActions(t)}</div></article>`;
  }

  function pager(pages) {
    if (pages <= 1) return '';
    const nums = [...new Set([1, pages, V.page - 1, V.page, V.page + 1])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    let prev = 0, html = '';
    nums.forEach(n => {
      if (n - prev > 1) html += '<span class="muted">…</span>';
      html += `<button class="btn btn-sm${n === V.page ? ' btn-primary' : ''}" data-action="page" data-page="${n}"${n === V.page ? ' aria-current="page"' : ''}>${n}</button>`;
      prev = n;
    });
    return `<nav class="pager" aria-label="Halaman">
      <button class="btn btn-sm" data-action="page" data-page="${V.page - 1}" ${V.page === 1 ? 'disabled' : ''}>${U.icon('chevron-left')}<span>Sebelumnya</span></button>${html}
      <button class="btn btn-sm" data-action="page" data-page="${V.page + 1}" ${V.page === pages ? 'disabled' : ''}><span>Berikutnya</span>${U.icon('chevron-right')}</button></nav>`;
  }

  /* Bagian hasil dirender terpisah agar kotak pencarian tidak kehilangan fokus. */
  function results() {
    const list = App.filteredTasks();
    const size = App.prefs.pageSize === 'all' ? Math.max(list.length, 1) : Number(App.prefs.pageSize);
    const pages = Math.max(1, Math.ceil(list.length / size));
    V.page = Math.min(Math.max(1, V.page), pages);
    const rows = list.slice((V.page - 1) * size, V.page * size);
    const ids = new Set(S.tasks.map(t => t.id));
    V.selected.forEach(id => { if (!ids.has(id)) V.selected.delete(id); });
    const range = list.length ? `${(V.page - 1) * size + 1}–${(V.page - 1) * size + rows.length}` : '0';

    const zoomBar = list.length ? `<div class="zoom" role="group" aria-label="Zoom tabel">
      <button class="btn btn-sm" data-action="zoom-out" title="Perkecil tabel" aria-label="Perkecil tabel">−</button>
      <button class="btn btn-sm zoom-value" data-action="zoom-reset" title="Kembali ke 100%">100%</button>
      <button class="btn btn-sm" data-action="zoom-in" title="Perbesar tabel" aria-label="Perbesar tabel">+</button>
      <button class="btn btn-sm${App.prefs.tableZoom === 'fit' ? ' btn-primary' : ''}" data-action="zoom-fit" aria-pressed="${App.prefs.tableZoom === 'fit'}">${U.icon('columns-3')}<span>Semua kolom</span></button></div>` : '';
    let html = `<div class="results-head"><p class="count">Menampilkan <b>${list.length}</b> dari ${S.tasks.length} tugas${list.length ? ` (baris ${range})` : ''}</p>${zoomBar}</div>`;
    if (V.selected.size) {
      const courses = S.courses.map(c => [c.id, c.nama]);
      html += `<div class="bulk"><b>${V.selected.size} dipilih</b>
        <button class="btn btn-sm" data-action="select-all">Pilih semua ${list.length} hasil</button>
        <button class="btn btn-sm" data-action="select-none">Batal pilih</button>
        <select data-change="bulk-status" aria-label="Ubah status"><option value="">Ubah status…</option>${U.options(U.STATUSES)}</select>
        <button class="btn btn-sm" data-action="bulk-done">${U.icon('check')}<span>Tandai selesai</span></button>
        <select data-change="bulk-course" aria-label="Ubah mata kuliah"><option value="">Ubah mata kuliah…</option>${U.options(courses)}</select>
        <button class="btn btn-sm" data-action="bulk-deadline">${U.icon('calendar-days')}<span>Atur deadline</span></button>
        <button class="btn btn-sm" data-action="bulk-export">${U.icon('download')}<span>Export</span></button>
        <button class="btn btn-sm btn-danger" data-action="bulk-delete">${U.icon('trash-2')}<span>Hapus</span></button></div>`;
    }
    if (!list.length) {
      return html + (S.tasks.length
        ? U.empty('Tidak ada hasil', 'Tidak ada tugas yang cocok dengan pencarian atau filter.', '<button class="btn btn-primary" data-action="reset-filter">Reset filter</button>')
        : U.empty('Belum ada tugas', 'Impor file Excel atau tambahkan tugas pertama.', '<a class="btn" href="#/io">Import Excel</a> <button class="btn btn-primary" data-action="add">Tambah tugas</button>'));
    }
    const hidden = App.prefs.hiddenColumns;
    const cols = COLUMNS.filter(c => !hidden.includes(c[0]));
    const allPage = rows.every(t => V.selected.has(t.id));
    const head = cols.map(([, label, sort]) => sort
      ? `<th aria-sort="${V.sort === sort ? (V.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-action="sort-col" data-key="${sort}">${label}${V.sort === sort ? U.icon(V.dir > 0 ? 'chevron-up' : 'chevron-down') : ''}</button></th>`
      : `<th>${label}</th>`).join('');
    const pageCheck = `<input type="checkbox" data-change="select-page" ${allPage ? 'checked' : ''} aria-label="Pilih semua di halaman ini">`;
    html += `<div class="table-wrap ${App.prefs.density}"><table class="task-table"><thead><tr><th>${pageCheck}</th><th></th>${head}</tr></thead><tbody>
      ${rows.map(t => `<tr class="status-${t.status}" data-row="${U.esc(t.id)}"><td class="col-check">${sel(t)}</td><td class="col-course" ${courseStyle(App.course(t.mataKuliahId))}>${pinBtn(t)}</td>${cols.map(c => cell(c[0], t)).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="card-list"><label class="check">${pageCheck} Pilih semua di halaman ini</label>${rows.map(card).join('')}</div>${pager(pages)}`;
    return html;
  }

  const activeFilters = () => Object.entries(V.f).filter(([k, v]) => v && !['q', 'from', 'to'].includes(k)).length;

  App.views.tasks = () => {
    const f = V.f;
    const courses = [...S.courses].sort((a, b) => cmp(a.nama, b.nama)).map(c => [c.id, c.nama]);
    const select = (key, label, opts) => `<label><span>${label}</span><select data-change="filter" data-key="${key}">${U.options(opts, f[key])}</select></label>`;
    const sortValue = `${V.sort}:${V.dir}`;
    const SORT_OPTIONS = [['nomor:1', 'Nomor'], ['mk:1', 'Mata kuliah A–Z'], ['mk:-1', 'Mata kuliah Z–A'], ['topik:1', 'Topik'], ['deadline:1', 'Deadline terdekat'],
      ['deadline:-1', 'Deadline terjauh'], ['status:1', 'Status'], ['createdAt:-1', 'Tanggal ditambahkan'], ['updatedAt:-1', 'Terakhir diperbarui']];
    if (!SORT_OPTIONS.some(o => o[0] === sortValue)) SORT_OPTIONS.push([sortValue, 'Sesuai judul kolom']);
    return `<div class="toolbar">
        <div class="search">${U.icon('search')}<input id="search" type="search" placeholder="Cari mata kuliah, topik, kegiatan, catatan…" value="${U.esc(f.q)}" data-input="search" aria-label="Cari tugas">
          <button class="icon-btn" data-action="clear-search" title="Hapus pencarian" ${f.q ? '' : 'hidden'}>${U.icon('x')}</button></div>
        <button class="btn" data-action="toggle-filters" aria-expanded="${V.filtersOpen}">${U.icon('filter')}<span>Filter${activeFilters() ? ` (${activeFilters()})` : ''}</span></button>
        <button class="btn hide-mobile" data-action="columns">${U.icon('columns-3')}<span>Kolom</span></button>
        <button class="btn btn-primary" data-action="add">${U.icon('plus')}<span>Tambah Tugas</span></button>
      </div>
      <div class="filters card${V.filtersOpen ? ' open' : ''}">
        ${select('course', 'Mata kuliah', [['', 'Semua mata kuliah'], ...courses])}
        ${select('status', 'Status', [['', 'Semua status'], ...U.STATUSES, ['open', 'Semua tugas belum selesai']])}
        ${select('jenis', 'Jenis', [['', 'Semua jenis'], ...distinct('jenis')])}
        ${select('bentuk', 'Bentuk', [['', 'Semua bentuk'], ...distinct('bentuk')])}
        ${select('minggu', 'Minggu', [['', 'Semua minggu'], ...distinct('minggu'), ['__none', 'Belum memiliki minggu']])}
        ${select('deadline', 'Deadline', [['', 'Semua deadline'], ['late', 'Terlambat'], ['today', 'Hari ini'], ['tomorrow', 'Besok'], ['3', 'Dalam 3 hari'], ['7', 'Dalam 7 hari'], ['none', 'Tanpa deadline'], ['range', 'Rentang tanggal']])}
        ${f.deadline === 'range' ? `<label><span>Dari</span><input type="date" value="${U.esc(f.from)}" data-change="filter" data-key="from"></label><label><span>Sampai</span><input type="date" value="${U.esc(f.to)}" data-change="filter" data-key="to"></label>` : ''}
        <label><span>Urutkan</span><select data-change="sort">${U.options(SORT_OPTIONS, sortValue)}</select></label>
        <label><span>Per halaman</span><select data-change="page-size">${U.options([[10, '10'], [25, '25'], [50, '50'], [100, '100'], ['all', 'Semua tugas']], App.prefs.pageSize)}</select></label>
        <label class="check"><input type="checkbox" data-change="filter-pin" ${f.pin ? 'checked' : ''}> Hanya yang dipin</label>
        <button class="btn" data-action="reset-filter">${U.icon('rotate-ccw')}<span>Reset Filter</span></button>
      </div>
      <div id="results">${results()}</div>`;
  };

  /* Zoom tabel. 'fit' = skala otomatis agar semua kolom terlihat tanpa geser. */
  let shownZoom = 1;
  App.applyZoom = () => {
    const wrap = document.querySelector('#results .table-wrap');
    if (!wrap) return;
    const table = wrap.querySelector('table');
    const pref = App.prefs.tableZoom;
    let z = pref === 'fit' ? 1 : pref / 100;
    table.style.zoom = z;
    if (pref === 'fit' && wrap.clientWidth) {
      if (wrap.scrollWidth > wrap.clientWidth) {
        z = Math.floor(wrap.clientWidth / wrap.scrollWidth * 100) / 100;
        table.style.zoom = z;
        while (wrap.scrollWidth > wrap.clientWidth && z > 0.2) { z -= 0.01; table.style.zoom = z; }
      }
    }
    shownZoom = z;
    const label = document.querySelector('.zoom-value');
    if (label) label.textContent = `${Math.round(z * 100)}%`;
  };
  const setZoom = value => {
    App.setPrefs({ tableZoom: value });
    refreshResults();
  };
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(App.applyZoom, 120); });

  const refreshResults = () => {
    const el = document.getElementById('results');
    if (!el) return;
    const left = el.querySelector('.table-wrap')?.scrollLeft || 0;
    el.innerHTML = results();
    const wrap = el.querySelector('.table-wrap');
    App.applyZoom();
    if (wrap) wrap.scrollLeft = left;
  };

  /* ---------- Status ---------- */
  App.setStatus = async (ids, status) => {
    let n;
    try { n = await DB.updateTasks(ids, { status }); } catch { App.render(); return; }
    if (n) U.toast(n === 1 ? `Status berhasil diubah menjadi ${status}.` : `${n} tugas diubah menjadi ${status}.`);
    if (status === 'Revisi' && n === 1 && ids.length === 1) revisionNote(ids[0]);
  };

  function revisionNote(id) {
    const t = App.task(id);
    const m = U.modal({
      title: 'Catatan revisi',
      body: `<p class="muted">${U.esc(App.taskName(t))}</p><label class="field"><span>Bagian yang harus diperbaiki (opsional)</span><textarea rows="4" autofocus>${U.esc(t.catatanRevisi)}</textarea></label>`,
      footer: '<button class="btn" data-no>Lewati</button><button class="btn btn-primary" data-yes>Simpan</button>'
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-yes]').onclick = async () => {
      try { await DB.updateTasks([id], { catatanRevisi: m.el.querySelector('textarea').value.trim() }); } catch { return; }
      m.close();
      U.toast('Catatan revisi disimpan.');
    };
  }

  function deadlineDialog(ids) {
    const one = ids.length === 1 ? App.task(ids[0]) : null;
    const m = U.modal({
      title: one ? 'Atur deadline' : `Atur deadline ${ids.length} tugas`,
      body: `${one ? `<p class="muted">${U.esc(App.taskName(one))}</p>` : ''}<label class="field"><span>Deadline</span><input type="date" value="${U.esc(one?.deadline || '')}" autofocus></label>`,
      footer: `<button class="btn" data-clear>Hapus deadline</button><button class="btn btn-primary" data-yes>Simpan</button>`
    });
    const save = async value => {
      try { await DB.updateTasks(ids, { deadline: value }); } catch { return; }
      m.close();
      U.toast(value ? 'Deadline disimpan.' : 'Deadline dihapus.');
    };
    m.el.querySelector('[data-clear]').onclick = () => save('');
    m.el.querySelector('[data-yes]').onclick = () => {
      const v = m.el.querySelector('input').value;
      if (!U.isDate(v)) return U.toast('Pilih tanggal terlebih dahulu.', 'error');
      save(v);
    };
  }

  /* ---------- Detail ---------- */
  let detail = null;
  const detailBody = t => {
    const row = (l, v) => `<dt>${l}</dt><dd>${v || '<span class="muted">-</span>'}</dd>`;
    const link = v => (U.safeUrl(v) ? `<a href="${U.esc(U.safeUrl(v))}" target="_blank" rel="noopener noreferrer">${U.esc(v)}</a>` : U.esc(v));
    return `<div class="detail-status status-${t.status}"><span>Status</span>${statusSelect(t)}</div>
      <dl>${row('No', t.nomor)}${row('Mata kuliah', badge(App.course(t.mataKuliahId)))}${row('Topik', U.esc(t.topik))}
      ${row('Kegiatan pembelajaran', U.esc(t.kegiatanPembelajaran))}${row('Jenis', U.esc(t.jenis))}${row('Bentuk', U.esc(t.bentuk))}${row('Minggu', U.esc(t.minggu))}
      ${row('Deadline', t.deadline ? `${U.fmtDate(t.deadline, 'full')} <small>${U.remaining(t)}</small>` : 'Tanpa deadline')}
      ${row('Catatan', U.esc(t.catatan).replace(/\n/g, '<br>'))}${row('Catatan revisi', U.esc(t.catatanRevisi).replace(/\n/g, '<br>'))}
      ${row('Link LMS', link(t.linkLMS))}${row('Link hasil', link(t.linkHasil))}
      ${row('Ditambahkan', U.fmtTime(t.createdAt))}${row('Diperbarui', U.fmtTime(t.updatedAt))}${row('Diselesaikan', U.fmtTime(t.completedAt))}</dl>`;
  };
  const detailFooter = t => `${U.linkBtn(t.linkLMS, 'Buka LMS', 'btn btn-primary')} ${U.linkBtn(t.linkHasil, 'Buka Link Hasil', 'btn')}
    <button class="btn" data-action="edit" data-id="${U.esc(t.id)}">${U.icon('pencil')}<span>Edit Tugas</span></button>
    <button class="btn btn-danger" data-action="delete" data-id="${U.esc(t.id)}">${U.icon('trash-2')}<span>Hapus Tugas</span></button>`;

  App.openDetail = id => {
    const t = App.task(id);
    if (!t) return U.toast('Tugas sudah tidak ada.', 'info');
    detail?.m.close();
    const m = U.modal({ title: 'Detail tugas', side: true, body: detailBody(t), footer: detailFooter(t), onClose: () => { if (detail?.m === m) detail = null; } });
    detail = { id, m };
  };
  App.refreshDetail = () => {
    if (!detail) return;
    const t = App.task(detail.id);
    if (!t) return detail.m.close();
    detail.m.el.querySelector('.modal-body').innerHTML = detailBody(t);
    detail.m.el.querySelector('footer').innerHTML = detailFooter(t);
  };

  /* ---------- Formulir tambah / edit ---------- */
  App.taskForm = id => {
    const t = id ? App.task(id) : null;
    const v = t || { status: 'Belum', mataKuliahId: V.f.course || S.courses[0]?.id || '__new' };
    const field = (name, label, type = 'text', extra = '') => `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${U.esc(v[name] || '')}" ${extra}></label>`;
    const select = (name, label, base) => {
      const values = [...new Set([...base, ...distinct(name), v[name]].filter(Boolean))];
      return `<label class="field"><span>${label}</span><select name="${name}">${U.options([['', '-'], ...values], v[name] || '')}</select></label>`;
    };
    /* Baris asli tanpa nama kegiatan tetap boleh disimpan saat diedit. */
    const needName = !t || !!t.kegiatanPembelajaran;
    const m = U.modal({
      title: t ? 'Edit tugas' : 'Tambah tugas', wide: true,
      body: `<form id="task-form" novalidate><div class="form-grid">
        <label class="field"><span>Mata Kuliah *</span><select name="mataKuliahId">${U.options([...S.courses.map(c => [c.id, c.nama]), ['__new', '+ Mata kuliah baru…']], v.mataKuliahId)}</select></label>
        <label class="field" data-new ${v.mataKuliahId === '__new' ? '' : 'hidden'}><span>Nama mata kuliah baru *</span><input name="newCourse"></label>
        ${field('topik', 'Topik', 'text', 'list="topik-list"')}<datalist id="topik-list">${distinct('topik').map(x => `<option value="${U.esc(x)}">`).join('')}</datalist>
        <label class="field full"><span>Kegiatan Pembelajaran ${needName ? '*' : ''}</span><textarea name="kegiatanPembelajaran" rows="2">${U.esc(v.kegiatanPembelajaran || '')}</textarea></label>
        ${field('linkLMS', 'Link LMS', 'url', 'placeholder="https://"')}${field('linkHasil', 'Link Hasil', 'url', 'placeholder="https://"')}
        ${select('jenis', 'Jenis', ['Individu', 'Kelompok'])}${select('bentuk', 'Bentuk', ['Assignment', 'Modul LMS', 'Quiz LMS'])}
        ${field('minggu', 'Minggu', 'text', 'list="minggu-list"')}<datalist id="minggu-list">${[...new Set([...distinct('minggu'), 'Semua Waktu', ...Array.from({ length: 16 }, (_, i) => `Minggu ${i + 1}`)])].map(x => `<option value="${U.esc(x)}">`).join('')}</datalist>
        ${field('deadline', 'Deadline', 'date')}
        <label class="field"><span>Status</span><select name="status">${U.options(U.STATUSES, v.status)}</select></label>
        <label class="field full"><span>Catatan</span><textarea name="catatan" rows="2">${U.esc(v.catatan || '')}</textarea></label>
        ${t ? `<label class="field full"><span>Catatan revisi</span><textarea name="catatanRevisi" rows="2">${U.esc(v.catatanRevisi || '')}</textarea></label>` : ''}
        </div><p class="error" role="alert" hidden></p></form>`,
      footer: `<button class="btn" data-no>Batal</button><button class="btn btn-primary" type="submit" form="task-form">${U.icon('save')}<span>${t ? 'Simpan Perubahan' : 'Simpan'}</span></button>`
    });
    const form = m.el.querySelector('form');
    m.el.querySelector('[data-no]').onclick = () => m.close();
    form.mataKuliahId.onchange = () => { form.querySelector('[data-new]').hidden = form.mataKuliahId.value !== '__new'; };
    form.onsubmit = async e => {
      e.preventDefault();
      const data = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, x.trim()]));
      const error = msg => { const p = form.querySelector('.error'); p.textContent = msg; p.hidden = false; };
      const newName = data.newCourse;
      delete data.newCourse;
      if (data.mataKuliahId === '__new' && !newName) return error('Mata kuliah wajib diisi.');
      if (needName && !data.kegiatanPembelajaran) return error('Kegiatan pembelajaran wajib diisi.');
      for (const [k, l] of [['linkLMS', 'Link LMS'], ['linkHasil', 'Link Hasil']]) {
        if (data[k] && data[k] !== t?.[k] && !U.safeUrl(data[k])) return error(`${l} harus diawali http:// atau https://`);
      }
      if (form.deadline.validity.badInput) return error('Tanggal deadline belum lengkap.');
      let newCourse = null;
      if (data.mataKuliahId === '__new') {
        const r = DB.findOrNewCourse(newName);
        data.mataKuliahId = r.course.id;
        if (r.isNew) newCourse = r.course;
      }
      const button = m.el.querySelector('[type=submit]');
      button.disabled = true;
      try {
        if (!t) await DB.addTask(data, newCourse);
        else {
          if (newCourse) await DB.saveCourse(newCourse);
          await DB.updateTasks([t.id], data);
        }
      } catch { button.disabled = false; return; }
      m.close();
      U.toast(t ? 'Perubahan tugas disimpan.' : 'Tugas berhasil ditambahkan.');
    };
  };

  async function remove(ids) {
    const list = ids.map(App.task).filter(Boolean);
    if (!list.length) return;
    const ok = await U.confirm({
      title: 'Hapus tugas?', danger: true, ok: 'Hapus',
      message: list.length === 1 ? `Hapus tugas <b>${U.esc(App.taskName(list[0]))}</b>?`
        : `Hapus <b>${list.length} tugas</b> terpilih?<ul>${list.slice(0, 5).map(t => `<li>${U.esc(App.taskName(t))}</li>`).join('')}${list.length > 5 ? '<li>…</li>' : ''}</ul>`
    });
    if (!ok) return;
    let removed;
    try { removed = await DB.deleteTasks(ids); } catch { return; }
    V.selected.clear();
    App.render();
    U.toast(removed.length === 1 ? 'Tugas dihapus.' : `${removed.length} tugas dihapus.`, 'ok', {
      label: 'Urungkan',
      run: async () => {
        try { await DB.restoreTasks(removed); U.toast('Penghapusan diurungkan.'); }
        catch (err) { U.toast(`Tidak dapat diurungkan: ${err.message}`, 'error'); }
      }
    });
  }

  const ids = () => [...V.selected];
  Object.assign(App.actions, {
    add: () => App.taskForm(),
    'zoom-out': () => setZoom(Math.max(30, Math.ceil(Math.round(shownZoom * 100) / 10) * 10 - 10)),
    'zoom-in': () => setZoom(Math.min(150, Math.floor(Math.round(shownZoom * 100) / 10) * 10 + 10)),
    'zoom-reset': () => setZoom(100),
    'zoom-fit': () => setZoom(App.prefs.tableZoom === 'fit' ? 100 : 'fit'),
    edit: el => App.taskForm(el.dataset.id),
    detail: el => App.openDetail(el.dataset.id),
    delete: el => remove([el.dataset.id]),
    'quick-deadline': el => deadlineDialog([el.dataset.id]),
    pin: async el => {
      const t = App.task(el.dataset.id);
      try { await DB.updateTasks([t.id], { favorit: !t.favorit }); } catch { return; }
      U.toast(t.favorit ? 'Pin dilepas.' : 'Tugas dipin.');
    },
    page: el => { V.page = Number(el.dataset.page); refreshResults(); document.getElementById('results').scrollIntoView({ block: 'start' }); },
    'sort-col': el => { const k = el.dataset.key; V.dir = V.sort === k ? -V.dir : 1; V.sort = k; V.page = 1; App.render(); },
    'toggle-filters': () => { V.filtersOpen = !V.filtersOpen; App.render(); },
    'reset-filter': () => { V.f = emptyFilter(); V.sort = 'nomor'; V.dir = 1; V.page = 1; App.render(); },
    'clear-search': () => { V.f.q = ''; V.page = 1; App.render(); document.getElementById('search')?.focus(); },
    'select-all': () => { App.filteredTasks().forEach(t => V.selected.add(t.id)); refreshResults(); },
    'select-none': () => { V.selected.clear(); refreshResults(); },
    'bulk-done': () => App.setStatus(ids(), 'Selesai'),
    'bulk-deadline': () => deadlineDialog(ids()),
    'bulk-export': () => App.IO.exportExcel(ids().map(App.task).filter(Boolean), 'Terpilih'),
    'bulk-delete': () => remove(ids()),
    columns: () => {
      const m = U.modal({
        title: 'Tampilkan kolom',
        body: COLUMNS.map(([k, l]) => `<label class="check"><input type="checkbox" data-change="column" data-key="${k}" ${App.prefs.hiddenColumns.includes(k) ? '' : 'checked'}> ${l}</label>`).join(''),
        footer: '<button class="btn btn-primary" data-ok>Selesai</button>'
      });
      m.el.querySelector('[data-ok]').onclick = () => m.close();
    }
  });
  Object.assign(App.changes, {
    status: el => App.setStatus([el.dataset.id], el.value),
    filter: el => {
      V.f[el.dataset.key] = el.value;
      V.page = 1;
      /* Input tanggal: cukup perbarui hasil agar fokus tidak hilang saat mengetik. */
      if (el.type === 'date') refreshResults(); else App.render();
    },
    'filter-pin': el => { V.f.pin = el.checked; V.page = 1; App.render(); },
    sort: el => { const [k, d] = el.value.split(':'); V.sort = k; V.dir = Number(d); V.page = 1; App.render(); },
    'page-size': el => { App.setPrefs({ pageSize: el.value === 'all' ? 'all' : Number(el.value) }); V.page = 1; App.render(); },
    column: el => {
      const set = new Set(App.prefs.hiddenColumns);
      el.checked ? set.delete(el.dataset.key) : set.add(el.dataset.key);
      App.setPrefs({ hiddenColumns: [...set] });
      App.render();
    },
    select: el => { el.checked ? V.selected.add(el.dataset.id) : V.selected.delete(el.dataset.id); refreshResults(); },
    'select-page': el => {
      const wrap = document.getElementById('results');
      wrap.querySelectorAll('tbody input[data-change=select]').forEach(c => el.checked ? V.selected.add(c.dataset.id) : V.selected.delete(c.dataset.id));
      refreshResults();
    },
    'bulk-status': el => { if (el.value) App.setStatus(ids(), el.value); },
    'bulk-course': async el => {
      const id = el.value;
      if (!id) return;
      const list = ids();
      if (!await U.confirm({ title: 'Ubah mata kuliah?', message: `Pindahkan ${list.length} tugas ke <b>${U.esc(App.course(id).nama)}</b>?` })) { el.value = ''; return; }
      try { await DB.updateTasks(list, { mataKuliahId: id }); U.toast('Mata kuliah diubah.'); } catch { /* sudah dilaporkan */ }
    }
  });
  App.inputs = { search: el => { V.f.q = el.value; V.page = 1; el.nextElementSibling.hidden = !el.value; refreshResults(); } };
})(window.App);
