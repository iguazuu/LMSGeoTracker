/* Kalender deadline: grid di desktop, agenda di HP. */
(function (App) {
  const U = App.U, S = App.state;
  const now = new Date();
  const C = { y: now.getFullYear(), m: now.getMonth() + 1, course: '', status: '', selected: U.today() };

  const filtered = () => S.tasks.filter(t =>
    (!C.course || t.mataKuliahId === C.course) &&
    (!C.status || (C.status === 'open' ? t.status !== 'Selesai' : t.status === C.status)));

  const item = t => {
    const c = App.course(t.mataKuliahId);
    return `<button class="cal-item status-${t.status}" data-action="detail" data-id="${U.esc(t.id)}" style="border-left-color:${c.warna}">
      <span>${App.badge(c)}</span><span class="title">${U.esc(App.taskName(t))}</span><small>${t.status}${t.deadline ? ' · ' + U.fmtDate(t.deadline) : ''}</small></button>`;
  };

  App.views.calendar = () => {
    const tasks = filtered();
    const byDay = {};
    tasks.filter(t => t.deadline).forEach(t => (byDay[t.deadline] = byDay[t.deadline] || []).push(t));
    const first = new Date(C.y, C.m - 1, 1);
    const offset = (first.getDay() + 6) % 7; /* Senin = kolom pertama */
    const count = new Date(C.y, C.m, 0).getDate();
    const prefix = `${C.y}-${U.pad(C.m)}`;
    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<div class="day blank"></div>';
    for (let d = 1; d <= count; d++) {
      const key = U.ymd(C.y, C.m, d), list = byDay[key] || [];
      cells += `<button class="day${key === U.today() ? ' today' : ''}${key === C.selected ? ' selected' : ''}" data-action="cal-day" data-date="${key}" aria-label="${U.fmtDate(key, 'long')}, ${list.length} tugas">
        <b>${d}</b>${list.slice(0, 3).map(t => `<span class="ev status-${t.status}" title="${U.esc(App.taskName(t))} (${t.status})"><i style="background:${App.course(t.mataKuliahId).warna}"></i>${U.esc(App.taskName(t))}</span>`).join('')}
        ${list.length > 3 ? `<small>+${list.length - 3} lagi</small>` : ''}</button>`;
    }
    const monthDays = Object.keys(byDay).filter(k => k.startsWith(prefix)).sort();
    const agenda = monthDays.length ? monthDays.map(k => `<h3 class="group">${U.fmtDate(k, 'full')}</h3>${byDay[k].map(item).join('')}`).join('')
      : '<p class="muted">Tidak ada deadline pada bulan ini.</p>';
    const none = tasks.filter(t => !t.deadline).sort((a, b) => a.nomor - b.nomor);
    const selected = byDay[C.selected] || [];
    const courses = S.courses.map(c => [c.id, c.nama]);
    return `<div class="toolbar">
        <div class="row nowrap"><button class="btn" data-action="cal-prev" title="Bulan sebelumnya">${U.icon('chevron-left')}</button>
        <h2 class="month">${U.MONTHS[C.m - 1]} ${C.y}</h2>
        <button class="btn" data-action="cal-next" title="Bulan berikutnya">${U.icon('chevron-right')}</button></div>
        <button class="btn" data-action="cal-today">Hari ini</button>
        <select data-change="cal-course" aria-label="Filter mata kuliah">${U.options([['', 'Semua mata kuliah'], ...courses], C.course)}</select>
        <select data-change="cal-status" aria-label="Filter status">${U.options([['', 'Semua status'], ...U.STATUSES, ['open', 'Belum selesai']], C.status)}</select>
      </div>
      <section class="card cal-grid-card"><div class="cal-grid">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<div class="dow">${d}</div>`).join('')}${cells}</div></section>
      <section class="card cal-selected"><h2>${U.fmtDate(C.selected, 'full')}</h2>${selected.length ? selected.map(item).join('') : '<p class="muted">Tidak ada deadline pada tanggal ini.</p>'}</section>
      <section class="card cal-agenda"><h2>Agenda bulan ini</h2>${agenda}</section>
      <section class="card"><div class="row between"><h2>Tanpa deadline <span class="pill">${none.length}</span></h2><button class="btn btn-sm" data-action="no-deadline">Isi deadline di Daftar Tugas</button></div>
        <div class="scroll-box">${none.length ? none.map(item).join('') : '<p class="muted">Semua tugas sudah memiliki deadline.</p>'}</div></section>`;
  };

  const move = d => {
    const x = new Date(C.y, C.m - 1 + d, 1);
    C.y = x.getFullYear(); C.m = x.getMonth() + 1;
    C.selected = U.ymd(C.y, C.m, 1);
    App.render();
  };
  Object.assign(App.actions, {
    'cal-prev': () => move(-1),
    'cal-next': () => move(1),
    'cal-today': () => { const n = new Date(); C.y = n.getFullYear(); C.m = n.getMonth() + 1; C.selected = U.today(); App.render(); },
    'cal-day': el => { C.selected = el.dataset.date; App.render(); }
  });
  Object.assign(App.changes, {
    'cal-course': el => { C.course = el.value; App.render(); },
    'cal-status': el => { C.status = el.value; App.render(); }
  });
})(window.App);
