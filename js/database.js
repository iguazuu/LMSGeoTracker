/* IndexedDB, state di memori, dan seluruh operasi data.
   Semua perubahan lewat DB.commit (satu transaksi atomik), sehingga mudah
   diganti/ditambah sinkronisasi (mis. Supabase) di kemudian hari. */
(function (App) {
  const U = App.U;
  const NAME = 'ppg-task-monitoring';
  const STORES = ['tasks', 'courses', 'activities', 'meta'];
  const DB = App.DB = {};
  const S = App.state = { tasks: [], courses: [], activities: [], profile: { nama: '', nim: '' }, flags: {} };
  let db = null;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(NAME) : null;

  const open = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => STORES.forEach(s => {
      if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' });
    });
    req.onsuccess = () => {
      db = req.result;
      db.onversionchange = () => db.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });

  const all = store => new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  DB.load = async () => {
    if (!db) await open();
    const [tasks, courses, activities, meta] = await Promise.all(STORES.map(all));
    S.tasks = tasks.sort((a, b) => a.nomor - b.nomor);
    S.courses = courses.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    S.activities = activities.sort((a, b) => b.at.localeCompare(a.at));
    const m = Object.fromEntries(meta.map(x => [x.key, x.value]));
    S.profile = m.profile || { nama: '', nim: '' };
    S.flags = m.flags || {};
  };

  const indicator = (cls, text) => {
    const el = document.getElementById('save-state');
    if (!el) return;
    el.className = `save-state ${cls}`;
    el.innerHTML = `${U.icon(cls === 'error' ? 'cloud-off' : cls === 'saving' ? 'loader' : 'circle-check')}<span>${text}</span>`;
  };

  /* ops: { clear:[store], put:{store:[obj]}, del:{store:[id]} } */
  DB.commit = async ops => {
    indicator('saving', 'Menyimpan');
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaksi dibatalkan'));
        try {
          (ops.clear || []).forEach(s => tx.objectStore(s).clear());
          Object.entries(ops.del || {}).forEach(([s, ids]) => ids.forEach(id => tx.objectStore(s).delete(id)));
          Object.entries(ops.put || {}).forEach(([s, rows]) => rows.forEach(r => tx.objectStore(s).put(r)));
        } catch (err) { tx.abort(); reject(err); }
      });
    } catch (err) {
      console.error(err);
      indicator('error', 'Gagal menyimpan');
      const full = err && err.name === 'QuotaExceededError';
      U.toast(full ? 'Gagal menyimpan: ruang penyimpanan browser penuh.' : `Gagal menyimpan, perubahan dibatalkan. ${err?.message || ''}`, 'error');
      throw err;
    }
    await DB.load();
    indicator('saved', 'Tersimpan');
    channel?.postMessage('changed');
    App.render();
  };
  if (channel) channel.onmessage = async () => { await DB.load(); App.render(); };

  const act = (type, object, before = '', after = '', taskId = '') =>
    ({ id: U.uid(), at: U.now(), type, object, before: String(before), after: String(after), taskId });

  /* ---------- Bantuan baca ---------- */
  App.course = id => S.courses.find(c => c.id === id) || { id: '', nama: '(Tanpa mata kuliah)', warna: '#CBD5E1' };
  App.task = id => S.tasks.find(t => t.id === id);
  App.taskName = t => t.kegiatanPembelajaran || `(Tanpa nama kegiatan) No. ${t.nomor}${t.topik ? ' · ' + t.topik : ''}`;
  App.stats = tasks => {
    const s = { total: tasks.length, Belum: 0, Proses: 0, Revisi: 0, Selesai: 0 };
    tasks.forEach(t => { s[t.status]++; });
    s.sisa = s.total - s.Selesai;
    s.pct = U.pct(s.Selesai, s.total);
    return s;
  };
  App.nextColor = (used) => U.PALETTE.find(c => !used.includes(c)) || `#${[0, 1, 2].map(() => (150 + Math.floor(Math.random() * 90)).toString(16)).join('')}`;

  /* ---------- Operasi tugas ---------- */
  const withStatus = (t, status, at) => ({
    ...t, status, updatedAt: at,
    completedAt: status === 'Selesai' ? (t.status === 'Selesai' && t.completedAt ? t.completedAt : at) : ''
  });

  /* patch: perubahan yang sama untuk beberapa tugas. */
  DB.updateTasks = async (ids, patch) => {
    const at = U.now(), put = [], logs = [];
    ids.map(App.task).filter(Boolean).forEach(old => {
      let t = { ...old, ...patch };
      if (patch.status !== undefined) t = { ...withStatus(old, patch.status, at), ...patch };
      const changed = Object.keys(patch).filter(k => (old[k] ?? '') !== (patch[k] ?? ''));
      if (!changed.length) return;
      t.updatedAt = at;
      const name = App.taskName(t);
      changed.forEach(k => {
        if (k === 'status') logs.push(act('status', name, old.status, t.status, t.id));
        else if (k === 'deadline') logs.push(act('deadline', name, U.fmtDate(old.deadline) || 'Tanpa deadline', U.fmtDate(t.deadline) || 'Tanpa deadline', t.id));
        else if (k === 'catatan' || k === 'catatanRevisi') logs.push(act('catatan', name, old[k] || '', t[k], t.id));
        else if (k === 'mataKuliahId') logs.push(act('edit', name, App.course(old[k]).nama, App.course(t[k]).nama, t.id));
        else if (k === 'favorit') logs.push(act('edit', name, old.favorit ? 'Dipin' : 'Tidak dipin', t.favorit ? 'Dipin' : 'Tidak dipin', t.id));
        else logs.push(act('edit', `${name} (${k})`, old[k] ?? '', t[k] ?? '', t.id));
      });
      put.push(t);
    });
    if (put.length) await DB.commit({ put: { tasks: put, activities: logs } });
    return put.length;
  };

  DB.findOrNewCourse = nama => {
    const clean = nama.replace(/\s+/g, ' ').trim();
    const found = S.courses.find(c => c.nama.toLowerCase() === clean.toLowerCase());
    return found ? { course: found, isNew: false }
      : { course: { id: U.uid(), nama: clean, warna: App.nextColor(S.courses.map(c => c.warna)), updatedAt: U.now() }, isNew: true };
  };

  DB.addTask = async (data, newCourse) => {
    const at = U.now();
    const t = {
      id: U.uid(), nomor: S.tasks.reduce((m, x) => Math.max(m, x.nomor || 0), 0) + 1,
      catatanRevisi: '', favorit: false, ...data,
      createdAt: at, updatedAt: at, completedAt: data.status === 'Selesai' ? at : ''
    };
    const logs = [act('tambah', App.taskName(t), '', t.status, t.id)];
    if (newCourse) logs.push(act('tambah-mk', newCourse.nama));
    await DB.commit({ put: { tasks: [t], courses: newCourse ? [newCourse] : [], activities: logs } });
  };

  DB.deleteTasks = async ids => {
    const removed = ids.map(App.task).filter(Boolean);
    await DB.commit({ del: { tasks: removed.map(t => t.id) }, put: { activities: removed.map(t => act('hapus', App.taskName(t), t.status, '', t.id)) } });
    return removed;
  };
  DB.restoreTasks = async tasks => {
    const ids = new Set(S.courses.map(c => c.id));
    if (tasks.some(t => !ids.has(t.mataKuliahId))) throw new Error('Mata kuliah tugas ini sudah dihapus');
    await DB.commit({ put: { tasks, activities: tasks.map(t => act('tambah', App.taskName(t), '', 'Dipulihkan (Urungkan)', t.id)) } });
  };

  /* ---------- Mata kuliah, profil ---------- */
  DB.saveCourse = async (course, old) => {
    const logs = [];
    if (!old) logs.push(act('tambah-mk', course.nama));
    else {
      if (old.nama !== course.nama) logs.push(act('edit-mk', course.nama, old.nama, course.nama));
      if (old.warna !== course.warna) logs.push(act('edit-mk', `Warna ${course.nama}`, old.warna, course.warna));
      if (!logs.length) return;
    }
    await DB.commit({ put: { courses: [{ ...course, updatedAt: U.now() }], activities: logs } });
  };
  DB.deleteCourse = async (id, targetId) => {
    const c = App.course(id), at = U.now();
    const moved = S.tasks.filter(t => t.mataKuliahId === id);
    if (moved.length && !targetId) throw new Error('Pilih mata kuliah tujuan');
    const logs = [act('hapus-mk', c.nama, moved.length ? `${moved.length} tugas` : '', moved.length ? `Dipindah ke ${App.course(targetId).nama}` : '')];
    await DB.commit({
      del: { courses: [id] },
      put: { tasks: moved.map(t => ({ ...t, mataKuliahId: targetId, updatedAt: at })), activities: logs }
    });
  };
  DB.saveProfile = async profile => {
    const old = S.profile;
    if (old.nama === profile.nama && old.nim === profile.nim) return;
    await DB.commit({ put: { meta: [{ key: 'profile', value: profile }], activities: [act('profil', 'Profil mahasiswa', `${old.nama} ${old.nim}`.trim(), `${profile.nama} ${profile.nim}`.trim())] } });
  };
  DB.setFlags = flags => DB.commit({ put: { meta: [{ key: 'flags', value: { ...S.flags, ...flags } }] } });

  /* ---------- Import / restore ---------- */
  DB.importData = async ({ tasks, courses, changed = [], profile, replace, fileName, dataVersion }) => {
    const prof = { nama: profile.nama || S.profile.nama, nim: profile.nim || S.profile.nim };
    await DB.commit({
      clear: replace ? ['tasks', 'courses'] : [],
      put: {
        tasks: [...changed, ...tasks], courses,
        meta: [{ key: 'profile', value: prof }, { key: 'flags', value: { ...S.flags, onboarded: true, ...(dataVersion ? { dataVersion } : {}) } }],
        activities: [act('import', fileName, '', replace ? `${tasks.length} tugas (ganti seluruh data)` : `${tasks.length} ditambahkan, ${changed.length} diperbarui`)]
      }
    });
  };
  DB.restoreBackup = async b => {
    await DB.commit({
      clear: STORES,
      put: {
        tasks: b.tasks, courses: b.courses,
        activities: [...b.activities, act('restore', 'Backup JSON', '', `${b.tasks.length} tugas dipulihkan`)],
        meta: [{ key: 'profile', value: b.profile }, { key: 'flags', value: { onboarded: true } }]
      }
    });
  };
})(window.App);
