/* Import Excel, export Excel, backup & restore JSON. */
(function (App) {
  const U = App.U, DB = App.DB, S = App.state;
  const IO = App.IO = {};

  const HEADERS = ['NO', 'MATAKULIAH', 'TOPIK', 'KEGIATAN PEMBELAJARAN', 'LINK LMS', 'JENIS', 'BENTUK', 'MINGGU', 'DEADLINE', 'STATUS', 'CATATAN', 'LINK HASIL'];
  const KEYS = ['nomor', 'mataKuliah', 'topik', 'kegiatanPembelajaran', 'linkLMS', 'jenis', 'bentuk', 'minggu', 'deadline', 'status', 'catatan', 'linkHasil'];
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ALIASES = { NOMOR: 'NO', MATAKULIAH: 'MATAKULIAH', KEGIATAN: 'KEGIATANPEMBELAJARAN', LMS: 'LINKLMS', HASIL: 'LINKHASIL' };

  /* Ambil teks, tautan, dan nilai mentah dari satu sel ExcelJS. */
  function readCell(cell) {
    let v = cell.value, link = '';
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (v.hyperlink) { link = v.hyperlink; v = v.text ?? v.hyperlink; }
      else if ('formula' in v || 'sharedFormula' in v) v = v.result ?? '';
    }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (v.richText) v = v.richText.map(r => r.text).join('');
      else if (v.error) v = '';
    }
    if (!link && cell.hyperlink) link = cell.hyperlink;
    const text = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
    return { raw: v, text: text.trim(), link: String(link || '').trim() };
  }

  /* Excel menyimpan tanggal tanpa zona waktu; ExcelJS membacanya sebagai UTC,
     jadi komponen UTC dipakai agar tanggal tidak bergeser. */
  function readDate(c) {
    const fromDate = d => U.ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (c.raw instanceof Date) return fromDate(c.raw);
    if (typeof c.raw === 'number' && c.raw > 20000 && c.raw < 90000) return fromDate(new Date(Math.round((c.raw - 25569) * 86400000)));
    const s = c.text.toLowerCase();
    if (!s) return '';
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), r = '';
    if (m) r = U.ymd(+m[1], +m[2], +m[3]);
    else if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s))) r = U.ymd(+m[3], +m[2], +m[1]);
    else if ((m = /^(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})$/.exec(s))) {
      const i = U.MONTHS.findIndex(n => n.toLowerCase().startsWith(m[2]) || m[2].startsWith(n.toLowerCase().slice(0, 3)));
      if (i >= 0) r = U.ymd(+m[3], i + 1, +m[1]);
    }
    return U.isDate(r) ? r : null;
  }

  const title = s => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '');

  function readProfile(wb) {
    const ws = wb.worksheets.find(w => norm(w.name) === 'DASHBOARD');
    const p = { nama: '', nim: '' };
    if (!ws) return p;
    ws.eachRow(row => row.eachCell((cell, col) => {
      const label = norm(readCell(cell).text);
      const key = label === 'NAMA' || label === 'NAMAMAHASISWA' ? 'nama' : label === 'NIM' ? 'nim' : null;
      if (!key) return;
      for (let i = col + 1; i <= col + 4; i++) {
        const other = row.getCell(i);
        if (other.isMerged && other.master === cell) continue;
        const t = readCell(other).text.replace(/^:\s*/, '');
        if (t) { p[key] = t; break; }
      }
    }));
    return p;
  }

  IO.parseWorkbook = async buffer => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets.find(w => norm(w.name) === 'DAFTARTUGAS');
    if (!ws) throw new Error('Sheet "DAFTAR TUGAS" tidak ditemukan.');
    let headerRow = 0, cols = {};
    for (let r = 1; r <= Math.min(30, ws.rowCount) && !headerRow; r++) {
      const map = {};
      ws.getRow(r).eachCell((cell, c) => {
        const n = norm(readCell(cell).text);
        const i = HEADERS.findIndex(h => norm(h) === (ALIASES[n] || n));
        if (i >= 0 && !(KEYS[i] in map)) map[KEYS[i]] = c;
      });
      if (map.mataKuliah && map.kegiatanPembelajaran) { headerRow = r; cols = map; }
    }
    if (!headerRow) throw new Error('Baris header (MATAKULIAH, KEGIATAN PEMBELAJARAN) tidak ditemukan.');

    const rows = [], warnings = [];
    let skipped = 0;
    HEADERS.forEach((h, i) => { if (!cols[KEYS[i]]) warnings.push(`Kolom ${h} tidak ditemukan.`); });
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const c = {};
      KEYS.forEach(k => { c[k] = cols[k] ? readCell(row.getCell(cols[k])) : { raw: '', text: '', link: '' }; });
      if (!c.mataKuliah.text && !c.kegiatanPembelajaran.text && !c.topik.text && !c.linkLMS.text && !c.linkLMS.link) { skipped++; continue; }
      const t = {};
      KEYS.forEach(k => { t[k] = c[k].text; });
      ['linkLMS', 'linkHasil'].forEach(k => { t[k] = c[k].link || c[k].text; });
      if (t.linkLMS && !U.safeUrl(t.linkLMS)) warnings.push(`Baris ${r}: Link LMS bukan tautan web yang valid.`);
      t.mataKuliah = t.mataKuliah.replace(/\s+/g, ' ') || '(Tanpa mata kuliah)';
      if (!c.mataKuliah.text) warnings.push(`Baris ${r}: nama mata kuliah kosong.`);
      if (['individu', 'kelompok'].includes(t.jenis.toLowerCase())) t.jenis = title(t.jenis);
      t.nomor = Number.parseInt(t.nomor, 10) || rows.length + 1;
      const status = U.STATUSES.find(s => s.toLowerCase() === t.status.toLowerCase());
      if (t.status && !status) warnings.push(`Baris ${r}: status "${t.status}" tidak dikenal, dianggap Belum.`);
      t.status = status || 'Belum';
      const d = readDate(c.deadline);
      if (d === null) {
        warnings.push(`Baris ${r}: deadline "${c.deadline.text}" tidak terbaca, dipindah ke Catatan.`);
        t.catatan = [t.catatan, `Deadline asli: ${c.deadline.text}`].filter(Boolean).join(' | ');
      }
      t.deadline = d || '';
      rows.push(t);
    }
    const noName = rows.filter(t => !t.kegiatanPembelajaran).length;
    if (noName) warnings.unshift(`${noName} baris tidak memiliki nama Kegiatan Pembelajaran (tetap diimpor apa adanya).`);
    return { profile: readProfile(wb), rows, skipped, warnings };
  };

  const signature = (t, courseName) => [courseName, t.topik, t.kegiatanPembelajaran, U.safeUrl(t.linkLMS) || t.linkLMS, t.jenis, t.bentuk]
    .map(x => String(x || '').trim().toLowerCase()).join('\u0001');

  /* Potensi duplikasi: nama kegiatan/tautan sama di dalam file. */
  function duplicatesInFile(rows) {
    const seen = new Set();
    let n = 0;
    rows.forEach(t => {
      if (!t.kegiatanPembelajaran && !t.linkLMS) return;
      const k = [t.mataKuliah, t.topik, t.kegiatanPembelajaran].join('\u0001').toLowerCase();
      if (seen.has(k)) n++; else seen.add(k);
    });
    return n;
  }
  /* Pisahkan baris yang identik dengan tugas yang sudah tersimpan (dihitung per jumlah). */
  function splitExisting(rows) {
    const have = new Map();
    S.tasks.forEach(t => { const k = signature(t, App.course(t.mataKuliahId).nama); have.set(k, (have.get(k) || 0) + 1); });
    const fresh = [], existing = [];
    rows.forEach(t => {
      const k = signature(t, t.mataKuliah);
      if (have.get(k)) { have.set(k, have.get(k) - 1); existing.push(t); } else fresh.push(t);
    });
    return { fresh, existing };
  }

  function buildRecords(rows, replace, keepNomor) {
    const at = U.now();
    const courses = replace ? [] : [...S.courses];
    const added = [];
    let nomor = replace ? 0 : S.tasks.reduce((m, t) => Math.max(m, t.nomor || 0), 0);
    const taken = new Set(replace ? [] : S.tasks.map(t => t.nomor));
    const tasks = rows.map(r => {
      const { mataKuliah, ...rest } = r;
      let c = courses.find(x => x.nama.toLowerCase() === mataKuliah.toLowerCase());
      if (!c) {
        const old = S.courses.find(x => x.nama.toLowerCase() === mataKuliah.toLowerCase());
        c = { id: old?.id || U.uid(), nama: mataKuliah, warna: old?.warna || App.nextColor(courses.map(x => x.warna)), updatedAt: at };
        courses.push(c);
        added.push(c);
      }
      return {
        ...rest, id: U.uid(), nomor: replace || (keepNomor && !taken.has(rest.nomor)) ? (taken.add(rest.nomor), rest.nomor) : (taken.add(++nomor), nomor), mataKuliahId: c.id,
        catatanRevisi: '', favorit: false, createdAt: at, updatedAt: at, completedAt: rest.status === 'Selesai' ? at : ''
      };
    });
    return { tasks, courses: added };
  }

  /* Mode "Perbarui": data tugas diambil dari file, progres pengguna dipertahankan.
     Pasangan dicari lewat No + mata kuliah, lalu lewat nama kegiatan + tautan. */
  function planUpdate(rows) {
    const low = v => String(v || '').trim().toLowerCase();
    const url = v => U.safeUrl(v) || String(v || '');
    const courseOf = t => low(App.course(t.mataKuliahId).nama);
    const used = new Set(), pairs = new Map();
    const pair = (r, t) => { pairs.set(r, t); used.add(t.id); };
    rows.forEach(r => {
      const t = S.tasks.find(x => !used.has(x.id) && x.nomor === r.nomor && courseOf(x) === low(r.mataKuliah) &&
        /* Jangan menimpa tugas lain yang kebetulan bernomor sama. */
        ((!x.kegiatanPembelajaran && !x.linkLMS) || (x.linkLMS && url(x.linkLMS) === url(r.linkLMS)) ||
          (x.kegiatanPembelajaran && low(x.kegiatanPembelajaran) === low(r.kegiatanPembelajaran))));
      if (t) pair(r, t);
    });
    rows.filter(r => !pairs.has(r) && (r.kegiatanPembelajaran || r.linkLMS)).forEach(r => {
      const t = S.tasks.find(x => !used.has(x.id) && courseOf(x) === low(r.mataKuliah) &&
        low(x.kegiatanPembelajaran) === low(r.kegiatanPembelajaran) && url(x.linkLMS) === url(r.linkLMS) && low(x.topik) === low(r.topik));
      if (t) pair(r, t);
    });

    const at = U.now(), changed = [];
    pairs.forEach((t, r) => {
      const next = { ...t };
      /* Isi file menggantikan data lama, kecuali bila sel di file kosong. */
      ['topik', 'kegiatanPembelajaran', 'linkLMS', 'jenis', 'bentuk', 'minggu', 'deadline'].forEach(k => {
        if (r[k] && (k !== 'linkLMS' || url(r[k]) !== url(t[k]))) next[k] = r[k];
      });
      /* Catatan dan link hasil hanya diisi bila di aplikasi masih kosong. Status tidak disentuh. */
      ['catatan', 'linkHasil'].forEach(k => { if (!t[k] && r[k]) next[k] = r[k]; });
      if (Object.keys(next).some(k => next[k] !== t[k])) changed.push({ ...next, updatedAt: at });
    });
    return { changed, fresh: rows.filter(r => !pairs.has(r)) };
  }

  IO.previewFile = async file => {
    if (!file) return;
    let data;
    try {
      U.toast('Membaca file Excel…', 'info');
      data = await IO.parseWorkbook(await file.arrayBuffer());
    } catch (err) {
      console.error(err);
      U.toast(`File tidak dapat dibaca: ${err.message}`, 'error');
      return;
    }
    if (!data.rows.length) return U.toast('Tidak ada tugas yang dapat diimpor dari file ini.', 'error');
    const courses = new Set(data.rows.map(r => r.mataKuliah.toLowerCase())).size;
    const done = data.rows.filter(r => r.status === 'Selesai').length;
    const dupFile = duplicatesInFile(data.rows);
    const { existing } = splitExisting(data.rows);
    const has = S.tasks.length > 0;
    const plan = planUpdate(data.rows);
    const stat = (l, v) => `<div class="mini-stat"><strong>${v}</strong><span>${l}</span></div>`;
    const m = U.modal({
      title: 'Ringkasan sebelum import', wide: true,
      body: `<p class="muted">${U.esc(file.name)}</p>
        <div class="mini-grid">${stat('Tugas terbaca', data.rows.length)}${stat('Mata kuliah', courses)}${stat('Tugas selesai', done)}${stat('Baris kosong dilewati', data.skipped)}${stat('Potensi duplikasi di file', dupFile)}${stat('Sudah ada di aplikasi', existing.length)}</div>
        <p><b>Nama:</b> ${U.esc(data.profile.nama) || '<i>kosong di Excel</i>'} &nbsp; <b>NIM:</b> ${U.esc(data.profile.nim) || '<i>kosong di Excel</i>'}</p>
        ${data.warnings.length ? `<details class="warn-box" open><summary>${data.warnings.length} peringatan</summary><ul>${data.warnings.slice(0, 50).map(w => `<li>${U.esc(w)}</li>`).join('')}</ul></details>` : ''}
        <h3>Pratinjau 5 baris pertama</h3>
        <div class="table-scroll"><table class="simple"><tr><th>No</th><th>Mata kuliah</th><th>Kegiatan</th><th>Status</th></tr>
        ${data.rows.slice(0, 5).map(r => `<tr><td>${r.nomor}</td><td>${U.esc(r.mataKuliah)}</td><td>${U.esc(r.kegiatanPembelajaran)}</td><td>${r.status}</td></tr>`).join('')}</table></div>
        ${has ? `<fieldset><legend>Cara import</legend>
          <label class="check"><input type="radio" name="mode" value="update" checked> Perbarui dari file, progres dipertahankan (${plan.changed.length} diperbarui, ${plan.fresh.length} tugas baru)</label>
          <p class="muted">Status, catatan, link hasil, dan pin Anda tidak diubah. Topik, kegiatan, link LMS, jenis, bentuk, minggu, dan deadline mengikuti file.</p>
          <label class="check"><input type="radio" name="mode" value="append"> Tambahkan saja, tugas lama tidak diubah</label>
          <label class="check indent"><input type="checkbox" id="skip-existing" checked> Lewati ${existing.length} tugas yang sudah ada</label>
          <label class="check"><input type="radio" name="mode" value="replace"> Ganti seluruh data tugas dan mata kuliah</label></fieldset>` : ''}`,
      footer: `<button class="btn" data-no>Batal</button><button class="btn btn-primary" data-yes>${U.icon('upload')}<span>Import</span></button>`
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    const btn = m.el.querySelector('[data-yes]');
    btn.onclick = async () => {
      const mode = m.el.querySelector('input[name=mode]:checked')?.value;
      const replace = mode === 'replace';
      const update = mode === 'update' ? planUpdate(data.rows) : null;
      if (replace) {
        const ok = await U.confirm({
          title: 'Ganti seluruh data?', danger: true, ok: 'Ganti data',
          message: `${S.tasks.length} tugas yang tersimpan akan diganti dan tidak dapat diurungkan. <b>Disarankan membuat backup dulu.</b><br><br><button class="btn" data-action="backup">${U.icon('download')}<span>Backup sekarang</span></button>`
        });
        if (!ok) return;
      }
      const rows = update ? update.fresh : !replace && has && m.el.querySelector('#skip-existing').checked ? splitExisting(data.rows).fresh : data.rows;
      const changed = update ? update.changed : [];
      if (!rows.length && !changed.length) { m.close(); return U.toast('Data sudah sesuai dengan file. Tidak ada yang diubah.', 'info'); }
      btn.disabled = true;
      const rec = buildRecords(rows, replace, !!update);
      try {
        await DB.importData({ ...rec, changed, profile: data.profile, replace, fileName: file.name, dataVersion: file.dataVersion });
      } catch { btn.disabled = false; return; }
      m.close();
      U.toast('Data berhasil diimpor.');
      const result = U.modal({
        title: 'Hasil import',
        body: `<div class="mini-grid">${stat(update ? 'Tugas baru' : 'Tugas diimpor', rec.tasks.length)}${update ? stat('Tugas diperbarui', changed.length) : ''}${stat('Total mata kuliah', S.courses.length)}${stat('Selesai (diimpor)', rec.tasks.filter(t => t.status === 'Selesai').length)}${stat('Baris dilewati', data.skipped + (update ? 0 : data.rows.length - rows.length))}${stat('Potensi duplikasi', dupFile)}${stat('Peringatan', data.warnings.length)}</div>
          ${!S.profile.nama || !S.profile.nim ? '<p>Nama atau NIM belum ada. Lengkapi profil Anda agar tampil di dashboard dan hasil export.</p>' : ''}`,
        footer: `${!S.profile.nama || !S.profile.nim ? '<button class="btn" data-action="edit-profile">Isi profil</button>' : ''}<button class="btn btn-primary" data-go>Buka Dashboard</button>`
      });
      result.el.querySelector('[data-go]').onclick = () => { result.close(); location.hash = '#/dashboard'; App.render(); };
    };
  };

  /* ---------- File bawaan (data/default-data.js) ---------- */
  IO.defaultFile = () => {
    const d = window.DEFAULT_XLSX;
    const bytes = Uint8Array.from(atob(d.base64), c => c.charCodeAt(0));
    const file = new File([bytes], d.name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    file.dataVersion = d.version;
    return file;
  };
  /* Hanya untuk pemakaian pertama (database masih kosong). */
  IO.loadDefault = async () => {
    const file = IO.defaultFile();
    const data = await IO.parseWorkbook(await file.arrayBuffer());
    await DB.importData({ ...buildRecords(data.rows, false), profile: data.profile, replace: false, fileName: file.name, dataVersion: file.dataVersion });
    U.toast(`${data.rows.length} tugas dimuat dari file bawaan.`);
  };
  /* ---------- Pemberitahuan pembaruan file bawaan ---------- */
  const readDefault = async () => IO.parseWorkbook(await IO.defaultFile().arrayBuffer());
  const skipVersion = () => DB.setFlags({ dataVersion: window.DEFAULT_XLSX.version });
  IO.pendingUpdate = null;
  IO.hasUpdate = () => !!IO.pendingUpdate && S.flags.dataVersion !== window.DEFAULT_XLSX.version;

  IO.checkUpdate = async () => {
    if (!S.tasks.length || S.flags.dataVersion === window.DEFAULT_XLSX.version) return;
    const plan = planUpdate((await readDefault()).rows);
    if (!plan.changed.length && !plan.fresh.length) return skipVersion();
    IO.pendingUpdate = { fresh: plan.fresh.length, changed: plan.changed.length };
    App.render();
    IO.showUpdate();
  };

  IO.applyUpdate = async () => {
    const file = IO.defaultFile(), data = await readDefault();
    const plan = planUpdate(data.rows);
    const rec = buildRecords(plan.fresh, false, true);
    await DB.importData({ ...rec, changed: plan.changed, profile: data.profile, replace: false, fileName: file.name, dataVersion: file.dataVersion });
    U.toast(`Data diperbarui: ${rec.tasks.length} tugas baru, ${plan.changed.length} diubah. Progres Anda tetap.`);
  };

  IO.showUpdate = () => {
    const u = IO.pendingUpdate;
    if (!u) return;
    U.closeAll();
    const m = U.modal({
      title: 'Ada pembaruan daftar tugas',
      body: `<div class="mini-grid"><div class="mini-stat"><strong>${u.fresh}</strong><span>Tugas baru</span></div><div class="mini-stat"><strong>${u.changed}</strong><span>Tugas diperbarui</span></div></div>
        <p>Status, catatan, link hasil, dan pin Anda <b>tetap</b>. Topik, kegiatan, link LMS, jenis, bentuk, minggu, dan deadline mengikuti file terbaru. Tugas yang pernah Anda hapus dapat muncul lagi.</p>`,
      footer: `<button class="btn" data-skip>Abaikan versi ini</button><button class="btn" data-later>Nanti saja</button><button class="btn btn-primary" data-yes>Perbarui sekarang</button>`
    });
    m.el.querySelector('[data-later]').onclick = () => m.close();
    m.el.querySelector('[data-skip]').onclick = async () => { try { await skipVersion(); } catch { return; } m.close(); };
    const yes = m.el.querySelector('[data-yes]');
    yes.onclick = async () => {
      yes.disabled = true;
      try { await IO.applyUpdate(); }
      catch (err) { console.error(err); yes.disabled = false; return; }
      m.close();
    };
  };

  IO.downloadDefault = () => {
    const file = IO.defaultFile();
    U.download(file, file.name);
    U.toast(`${file.name} diunduh.`);
  };

  /* ---------- Export Excel ---------- */
  const argb = hex => 'FF' + hex.slice(1).toUpperCase();
  const fill = hex => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(hex) } });
  const STATUS_FILL = { Belum: '#FEE2E2', Proses: '#DBEAFE', Revisi: '#FEF3C7', Selesai: '#DCFCE7' };

  IO.buildWorkbook = tasks => {
    const wb = new ExcelJS.Workbook();
    const dash = wb.addWorksheet('DASHBOARD');
    const ws = wb.addWorksheet('DAFTAR TUGAS', { views: [{ state: 'frozen', ySplit: 1 }] });
    const widths = [6, 34, 14, 56, 40, 11, 14, 14, 13, 10, 24, 30];
    ws.columns = HEADERS.map((h, i) => ({ header: h, width: widths[i] }));
    ws.getRow(1).eachCell(c => { c.fill = fill('#3462A7'); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; });

    tasks.forEach(t => {
      const course = App.course(t.mataKuliahId);
      const link = v => (U.safeUrl(v) ? { text: v, hyperlink: v.trim() } : v || null);
      let deadline = null;
      if (U.isDate(t.deadline)) { const [y, m, d] = t.deadline.split('-').map(Number); deadline = new Date(Date.UTC(y, m - 1, d)); }
      const row = ws.addRow([t.nomor, course.nama, t.topik || null, t.kegiatanPembelajaran || null, link(t.linkLMS), t.jenis || null,
        t.bentuk || null, t.minggu || null, deadline, t.status, t.catatan || null, link(t.linkHasil)]);
      for (let i = 1; i <= HEADERS.length; i++) {
        const c = row.getCell(i);
        c.fill = fill(i <= 3 ? course.warna : STATUS_FILL[t.status]);
        c.alignment = { vertical: 'top', wrapText: i !== 5 && i !== 12 };
      }
      if (U.textColor(course.warna) === '#FFFFFF') [1, 2, 3].forEach(i => { row.getCell(i).font = { color: { argb: 'FFFFFFFF' } }; });
      [5, 12].forEach(i => { if (row.getCell(i).value?.hyperlink) row.getCell(i).font = { underline: true, color: { argb: 'FF3462A7' } }; });
      row.getCell(9).numFmt = 'dd/mm/yyyy';
      row.getCell(10).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Belum,Proses,Revisi,Selesai"'] };
    });
    ws.autoFilter = { from: 'A1', to: 'L1' };

    const n = Math.max(tasks.length + 1, 2);
    const st = App.stats(tasks);
    const range = col => `'DAFTAR TUGAS'!${col}2:${col}${n}`;
    dash.columns = [{ width: 32 }, { width: 22 }, { width: 16 }];
    dash.addRow(['Nama', S.profile.nama || null]);
    dash.addRow(['NIM', S.profile.nim || null]);
    dash.getCell('B2').numFmt = '@';
    dash.addRow([]);
    dash.addRow(['Jumlah Tugas', { formula: `COUNT(${range('A')})`, result: st.total }]);
    dash.addRow(['Tugas Selesai', { formula: `COUNTIF(${range('J')},"Selesai")`, result: st.Selesai }]);
    ['Belum', 'Proses', 'Revisi'].forEach((s, i) => dash.addRow([`Tugas ${s}`, { formula: `COUNTIF(${range('J')},"${s}")`, result: st[s] }]));
    dash.addRow(['Persentase Penyelesaian Tugas', { formula: 'IF(B4=0,0,B5/B4)', result: st.total ? st.Selesai / st.total : 0 }]);
    dash.getCell('B9').numFmt = '0.00%';
    dash.getColumn(1).font = { bold: true };
    dash.getColumn(2).alignment = { horizontal: 'left' };
    return wb;
  };

  IO.exportExcel = async (tasks, label) => {
    if (!tasks.length) return U.toast('Tidak ada tugas untuk diexport.', 'error');
    try {
      const sorted = [...tasks].sort((a, b) => a.nomor - b.nomor);
      const buf = await IO.buildWorkbook(sorted).xlsx.writeBuffer();
      const safe = String(label || 'Semua').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 50);
      U.download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Kalender LMS ${safe} ${U.today()}.xlsx`);
      U.toast(`${tasks.length} tugas berhasil diexport.`);
    } catch (err) {
      console.error(err);
      U.toast(`Export gagal: ${err.message}`, 'error');
    }
  };

  /* ---------- Backup & restore ---------- */
  IO.backupData = () => ({
    app: 'ppg-task-monitoring', version: 1, exportedAt: U.now(),
    profile: S.profile, settings: App.prefs, courses: S.courses, tasks: S.tasks, activities: S.activities
  });
  IO.backup = () => {
    U.download(new Blob([JSON.stringify(IO.backupData(), null, 2)], { type: 'application/json' }), `PPG-Backup-${U.today()}.json`);
    App.setPrefs({ lastBackup: U.now() });
    U.toast('Backup berhasil dibuat.');
  };

  /* Validasi struktur dan bersihkan tipe data. Melempar Error bila tidak sah. */
  IO.validateBackup = b => {
    const fail = m => { throw new Error(m); };
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (!obj(b) || b.app !== 'ppg-task-monitoring') fail('Ini bukan file backup PPG Task Monitoring.');
    if (b.version !== 1) fail('Versi backup tidak didukung.');
    if (!Array.isArray(b.tasks) || !Array.isArray(b.courses) || !Array.isArray(b.activities) || !obj(b.profile)) fail('Struktur backup tidak lengkap.');
    const str = v => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));
    const unique = (list, name) => {
      if (list.some(x => !obj(x) || typeof x.id !== 'string' || !x.id)) fail(`Data ${name} tanpa ID.`);
      if (new Set(list.map(x => x.id)).size !== list.length) fail(`ID ${name} ganda.`);
    };
    unique(b.courses, 'mata kuliah'); unique(b.tasks, 'tugas'); unique(b.activities, 'riwayat');
    const courses = b.courses.map(c => ({ ...c, nama: str(c.nama), warna: U.isColor(c.warna) ? c.warna : '#CBD5E1' }));
    const ids = new Set(courses.map(c => c.id));
    const tasks = b.tasks.map((t, i) => {
      if (!ids.has(t.mataKuliahId)) fail(`Tugas ke-${i + 1} merujuk mata kuliah yang tidak ada.`);
      if (!U.STATUSES.includes(t.status)) fail(`Tugas ke-${i + 1} memiliki status tidak dikenal.`);
      if (t.deadline && !U.isDate(t.deadline)) fail(`Tugas ke-${i + 1} memiliki deadline tidak valid.`);
      const o = { ...t, nomor: Number(t.nomor) || i + 1, favorit: !!t.favorit };
      ['topik', 'kegiatanPembelajaran', 'linkLMS', 'jenis', 'bentuk', 'minggu', 'deadline', 'catatan', 'catatanRevisi', 'linkHasil', 'createdAt', 'updatedAt', 'completedAt']
        .forEach(k => { o[k] = str(t[k]); });
      return o;
    });
    const activities = b.activities.map(a => ({ id: a.id, at: str(a.at), type: str(a.type), object: str(a.object), before: str(a.before), after: str(a.after), taskId: str(a.taskId) }));
    return { tasks, courses, activities, profile: { nama: str(b.profile.nama), nim: str(b.profile.nim) }, settings: obj(b.settings) ? b.settings : {}, exportedAt: str(b.exportedAt) };
  };

  IO.restoreFile = async file => {
    if (!file) return;
    let b;
    try { b = IO.validateBackup(JSON.parse(await file.text())); }
    catch (err) { return U.toast(`Restore dibatalkan: ${err instanceof SyntaxError ? 'file bukan JSON yang valid.' : err.message}`, 'error'); }
    const ok = await U.confirm({
      title: 'Restore dari backup?', danger: S.tasks.length > 0, ok: 'Restore',
      message: `<b>${U.esc(file.name)}</b><br>Dibuat: ${U.fmtTime(b.exportedAt) || '-'}<br>Profil: ${U.esc(b.profile.nama) || '-'} ${U.esc(b.profile.nim)}<br>
        ${b.tasks.length} tugas, ${b.courses.length} mata kuliah, ${b.activities.length} riwayat, beserta pengaturan.
        ${S.tasks.length ? `<br><br><b>Peringatan:</b> ${S.tasks.length} tugas yang ada sekarang akan diganti.` : ''}`
    });
    if (!ok) return;
    try { await DB.restoreBackup(b); } catch { return; }
    App.setPrefs(b.settings);
    U.toast('Data berhasil dipulihkan.');
    location.hash = '#/dashboard';
    App.render();
  };

  /* ---------- Halaman ---------- */
  App.views.io = () => {
    const courses = [...S.courses].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    return `<div class="grid two">
    <section class="card"><h2>${U.icon('file-spreadsheet')} File bawaan: Kalender LMS.xlsx</h2>
      <p class="muted">File asli yang disertakan dalam aplikasi dan dimuat otomatis saat pertama dipakai. Unduhan berisi file asli, bukan data terbaru Anda (gunakan Export Excel untuk itu).</p>
      <div class="row"><button class="btn btn-primary" data-action="download-default">${U.icon('download')}<span>Unduh Kalender LMS.xlsx</span></button>
      <button class="btn" data-action="load-default">${U.icon('rotate-ccw')}<span>Muat ulang file bawaan</span></button></div></section>
    <section class="card"><h2>${U.icon('upload')} Upload / Import Excel</h2>
      <p class="muted">Muat file <b>Kalender LMS.xlsx</b> (sheet DASHBOARD dan DAFTAR TUGAS). Ringkasan ditampilkan sebelum data disimpan.</p>
      <label class="btn btn-primary file">${U.icon('file-spreadsheet')}<span>Pilih file Excel</span><input type="file" accept=".xlsx" data-change="import-file"></label></section>
    <section class="card"><h2>${U.icon('download')} Export Excel</h2>
      <p class="muted">Kolom sama dengan file asli, lengkap dengan tautan, tanggal, dan warna.</p>
      <div class="row"><button class="btn btn-primary" data-action="export-all">Semua tugas (${S.tasks.length})</button>
      <button class="btn" data-action="export-filtered">Hasil filter saat ini (${App.filteredTasks().length})</button></div>
      <div class="row"><select id="ex-course" aria-label="Mata kuliah">${U.options(courses.map(c => [c.id, c.nama]))}</select><button class="btn" data-action="export-course">Export per mata kuliah</button></div>
      <div class="row"><select id="ex-status" aria-label="Status">${U.options(U.STATUSES)}</select><button class="btn" data-action="export-status">Export per status</button></div></section>
    <section class="card"><h2>${U.icon('database')} Backup dan restore</h2>
      <p class="muted">Backup JSON berisi profil, mata kuliah, warna, tugas, pengaturan, dan riwayat. Backup terakhir: <b>${App.prefs.lastBackup ? U.fmtTime(App.prefs.lastBackup) : 'belum pernah'}</b>.</p>
      <div class="row"><button class="btn btn-primary" data-action="backup">${U.icon('download')}<span>Backup JSON</span></button>
      <label class="btn file">${U.icon('rotate-ccw')}<span>Restore dari JSON</span><input type="file" accept=".json,application/json" data-change="restore-file"></label></div></section>
    <section class="card"><h2>${U.icon('info')} Pindah perangkat</h2>
      <p class="muted">Data tersimpan di browser perangkat ini saja dan <b>tidak</b> tersinkron otomatis antara laptop dan HP. Untuk memindahkan: buat Backup JSON di perangkat lama, lalu Restore di perangkat baru.</p></section>
    </div>`;
  };

  const takeFile = el => { const f = el.files[0]; el.value = ''; return f; };
  Object.assign(App.changes, {
    'import-file': el => IO.previewFile(takeFile(el)),
    'restore-file': el => IO.restoreFile(takeFile(el))
  });
  Object.assign(App.actions, {
    'show-update': () => IO.showUpdate(),
    'download-default': () => IO.downloadDefault(),
    'load-default': () => IO.previewFile(IO.defaultFile()),
    backup: () => IO.backup(),
    'export-all': () => IO.exportExcel(S.tasks, 'Semua'),
    'export-filtered': () => IO.exportExcel(App.filteredTasks(), 'Filter'),
    'export-course': () => { const id = document.getElementById('ex-course')?.value; IO.exportExcel(S.tasks.filter(t => t.mataKuliahId === id), App.course(id).nama); },
    'export-status': () => { const s = document.getElementById('ex-status').value; IO.exportExcel(S.tasks.filter(t => t.status === s), s); }
  });
})(window.App);
