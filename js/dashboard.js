/* Dashboard: identitas, statistik, diagram, progres, prioritas, aktivitas. */
(function (App) {
  const U = App.U, S = App.state;
  let chart = null, courseSort = 'name';

  const SORTS = {
    name: (a, b) => a.c.nama.localeCompare(b.c.nama, 'id'),
    high: (a, b) => b.s.pct - a.s.pct,
    low: (a, b) => a.s.pct - b.s.pct,
    most: (a, b) => b.s.total - a.s.total,
    left: (a, b) => b.s.sisa - a.s.sisa
  };
  App.courseStats = () => S.courses.map(c => ({ c, s: App.stats(S.tasks.filter(t => t.mataKuliahId === c.id)) }));
  App.progress = (pct, label) => `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${U.esc(label)}"><i style="width:${pct}%"></i></div>`;

  const GROUPS = [['Terlambat', n => n < 0], ['Hari ini', n => n === 0], ['Besok', n => n === 1], ['Dalam 3 hari', n => n >= 2 && n <= 3], ['Dalam 7 hari', n => n >= 4 && n <= 7]];

  function priorityItem(t) {
    const c = App.course(t.mataKuliahId);
    return `<article class="priority status-${t.status}">
      <div>${App.badge(c)}<div class="title">${U.esc(App.taskName(t))}</div>
      <div class="meta">${U.icon('clock')} ${U.fmtDate(t.deadline)} · <b>${U.remaining(t)}</b> · ${t.status}</div></div>
      <div class="row">${U.linkBtn(t.linkLMS, 'Buka LMS')}<label class="inline">Ubah Status ${App.statusSelect(t)}</label>
      <button class="btn btn-sm" data-action="detail" data-id="${U.esc(t.id)}">${U.icon('eye')}<span>Detail</span></button></div></article>`;
  }

  function priority() {
    const open = S.tasks.filter(t => t.status !== 'Selesai' && U.isDate(t.deadline)).sort((a, b) => a.deadline.localeCompare(b.deadline));
    const html = GROUPS.map(([label, test]) => {
      const list = open.filter(t => test(U.daysLeft(t.deadline)));
      if (!list.length) return '';
      const more = list.length > 5 ? `<p class="muted">+ ${list.length - 5} tugas lainnya.</p>` : '';
      return `<h3 class="group${label === 'Terlambat' ? ' late' : ''}">${label} <span class="pill">${list.length}</span></h3>${list.slice(0, 5).map(priorityItem).join('')}${more}`;
    }).join('');
    if (html) return html;
    const next = open[0];
    return `<p class="muted">Tidak ada tugas yang terlambat atau jatuh tempo dalam 7 hari.</p>${next ? `<h3 class="group">Deadline berikutnya</h3>${priorityItem(next)}` : ''}`;
  }

  App.views.dashboard = () => {
    const s = App.stats(S.tasks), p = S.profile;
    const card = (label, value, icon, action) => `<button class="stat" ${action}><span class="stat-icon">${U.icon(icon)}</span><span class="stat-label">${label}</span><strong>${value}</strong></button>`;
    const go = status => `data-action="stat" data-status="${status}"`;
    const noDeadline = S.tasks.filter(t => !t.deadline);
    const courses = App.courseStats().sort((a, b) => SORTS[courseSort](a, b) || SORTS.name(a, b));
    if (!S.tasks.length && !S.courses.length) {
      return U.empty('Belum ada data', 'Impor file Kalender LMS.xlsx untuk memulai.', '<button class="btn btn-primary" data-action="onboarding">Import Excel</button> <button class="btn" data-action="add">Tambah tugas manual</button>');
    }
    return `${App.IO.hasUpdate() ? `<section class="card notice"><div>${U.icon('refresh-cw')} <b>Ada pembaruan daftar tugas.</b> Progres Anda tidak akan hilang.</div>
        <button class="btn btn-primary" data-action="show-update">Lihat pembaruan</button></section>` : ''}<section class="card hero">
        <div><p class="eyebrow">PPG Task Monitoring</p><h2>${U.esc(p.nama) || '<span class="muted">Nama belum diisi</span>'}</h2><p class="muted">NIM: ${U.esc(p.nim) || 'belum diisi'}</p>
        <button class="btn btn-sm" data-action="edit-profile">${U.icon('pencil')}<span>Edit Profil</span></button>
        <button class="btn btn-sm" data-action="download-default">${U.icon('download')}<span>Unduh Kalender LMS.xlsx</span></button></div>
        <div class="clock"><div id="clock-date"></div><strong id="clock-time"></strong></div></section>
      <div class="stats">
        ${card('Total Tugas', s.total, 'clipboard-list', go(''))}${card('Tugas Selesai', s.Selesai, 'circle-check', go('Selesai'))}
        ${card('Tugas Belum', s.Belum, 'circle-dashed', go('Belum'))}${card('Tugas Proses', s.Proses, 'loader', go('Proses'))}
        ${card('Tugas Revisi', s.Revisi, 'rotate-ccw', go('Revisi'))}${card('Total Mata Kuliah', S.courses.length, 'book-open', 'data-action="go" data-to="#/courses"')}
      </div>
      <div class="grid dash">
        <section class="card"><h2>Progres keseluruhan</h2>
          <div class="donut"><canvas id="donut" aria-label="Progres ${U.fmtPct(s.pct)}" role="img"></canvas><div class="donut-center"><strong>${U.fmtPct(s.pct)}</strong><span>selesai</span></div></div>
          <dl class="legend"><dt><i class="dot done"></i>Selesai</dt><dd>${s.Selesai}</dd><dt><i class="dot"></i>Belum selesai</dt><dd>${s.sisa}</dd><dt>Total tugas</dt><dd>${s.total}</dd><dt>Persentase</dt><dd>${U.fmtPct(s.pct)}</dd></dl></section>
        <section class="card"><h2>Tugas prioritas</h2><div class="scroll-box">${priority()}</div></section>
      </div>
      <section class="card notice"><div>${U.icon('calendar-x')} <b>${noDeadline.length} tugas</b> belum memiliki deadline (${noDeadline.filter(t => t.status !== 'Selesai').length} belum selesai).</div>
        <button class="btn" data-action="no-deadline" ${noDeadline.length ? '' : 'disabled'}>Lihat dan isi deadline</button></section>
      <section class="card"><div class="row between"><h2>Progres per mata kuliah</h2>
        <label class="inline">Urutkan <select data-change="course-sort">${U.options([['name', 'Nama A–Z'], ['high', 'Progres tertinggi'], ['low', 'Progres terendah'], ['most', 'Jumlah tugas terbanyak'], ['left', 'Tugas tersisa terbanyak']], courseSort)}</select></label></div>
        <div class="course-progress">${courses.map(({ c, s: cs }) => `<article style="--course:${c.warna}">
          <h3><i class="swatch" style="background:${c.warna}"></i>${U.esc(c.nama)}</h3>
          <p>${cs.Selesai} dari ${cs.total} tugas selesai — <b>${U.fmtPct(cs.pct)}</b> · ${cs.sisa} belum selesai</p>
          ${App.progress(cs.pct, c.nama)}
          <button class="btn btn-sm" data-action="view-course" data-id="${U.esc(c.id)}">Lihat Tugas</button></article>`).join('')}</div></section>
      <section class="card"><div class="row between"><h2>Aktivitas terbaru</h2><a href="#/activity">Lihat semua</a></div>
        ${S.activities.length ? `<ul class="timeline">${S.activities.slice(0, 6).map(App.activityItem).join('')}</ul>` : '<p class="muted">Belum ada aktivitas.</p>'}</section>`;
  };

  App.afterRender = () => {
    App.tick();
    chart?.destroy();
    chart = null;
    const canvas = document.getElementById('donut');
    if (!canvas || !window.Chart) return;
    const s = App.stats(S.tasks);
    chart = new Chart(canvas, {
      type: 'doughnut',
      data: { labels: ['Selesai', 'Belum selesai'], datasets: [{ data: s.total ? [s.Selesai, s.sisa] : [0, 1], backgroundColor: ['#3462A7', '#EAF0F9'], borderWidth: 0 }] },
      options: { cutout: '76%', maintainAspectRatio: false, animation: { duration: 350 }, plugins: { legend: { display: false }, tooltip: { enabled: s.total > 0 } } }
    });
  };

  App.tick = () => {
    const d = document.getElementById('clock-date');
    if (!d) return;
    const n = new Date();
    d.textContent = `${U.dayName(n)}, ${n.getDate()} ${U.MONTHS[n.getMonth()]} ${n.getFullYear()}`;
    document.getElementById('clock-time').textContent = `${U.pad(n.getHours())}.${U.pad(n.getMinutes())}.${U.pad(n.getSeconds())}`;
  };

  Object.assign(App.actions, {
    stat: el => App.showTasks({ status: el.dataset.status }),
    'no-deadline': () => App.showTasks({ deadline: 'none' }),
    'view-course': el => App.showTasks({ course: el.dataset.id })
  });
  App.changes['course-sort'] = el => { courseSort = el.value; App.render(); };
})(window.App);
