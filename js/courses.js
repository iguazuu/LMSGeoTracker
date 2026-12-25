/* Manajemen mata kuliah. */
(function (App) {
  const U = App.U, DB = App.DB, S = App.state;

  App.views.courses = () => {
    const list = App.courseStats().sort((a, b) => a.c.nama.localeCompare(b.c.nama, 'id'));
    const head = `<div class="toolbar end"><button class="btn btn-primary" data-action="course-add">${U.icon('plus')}<span>Tambah Mata Kuliah</span></button></div>`;
    if (!list.length) return head + U.empty('Belum ada mata kuliah', 'Tambahkan mata kuliah atau impor file Excel.', '<a class="btn" href="#/io">Import Excel</a>');
    return head + `<div class="grid cards">${list.map(({ c, s }) => `<article class="card course-card" style="border-top-color:${c.warna}">
      <div class="row between"><h2>${U.esc(c.nama)}</h2><input type="color" value="${c.warna}" data-change="course-color" data-id="${U.esc(c.id)}" title="Ubah warna" aria-label="Warna ${U.esc(c.nama)}"></div>
      <p><b>${s.total}</b> tugas · <b>${U.fmtPct(s.pct)}</b></p>${App.progress(s.pct, c.nama)}
      <div class="chips">${U.STATUSES.map(st => `<span class="chip status-${st}">${st} <b>${s[st]}</b></span>`).join('')}</div>
      <div class="row"><button class="btn btn-sm" data-action="view-course" data-id="${U.esc(c.id)}">${U.icon('list-checks')}<span>Lihat tugas</span></button>
      <button class="btn btn-sm" data-action="course-edit" data-id="${U.esc(c.id)}">${U.icon('pencil')}<span>Edit</span></button>
      <button class="btn btn-sm btn-danger" data-action="course-delete" data-id="${U.esc(c.id)}">${U.icon('trash-2')}<span>Hapus</span></button></div></article>`).join('')}</div>`;
  };

  function form(id) {
    const old = id ? App.course(id) : null;
    const m = U.modal({
      title: old ? 'Edit mata kuliah' : 'Tambah mata kuliah',
      body: `<form id="course-form"><label class="field"><span>Nama mata kuliah *</span><input name="nama" value="${U.esc(old?.nama || '')}" autofocus></label>
        <label class="field"><span>Warna</span><input type="color" name="warna" value="${old?.warna || App.nextColor(S.courses.map(c => c.warna))}"></label><p class="error" role="alert" hidden></p></form>`,
      footer: '<button class="btn" data-no>Batal</button><button class="btn btn-primary" type="submit" form="course-form">Simpan</button>'
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    const f = m.el.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      const nama = f.nama.value.replace(/\s+/g, ' ').trim();
      const error = t => { const p = f.querySelector('.error'); p.textContent = t; p.hidden = false; };
      if (!nama) return error('Nama wajib diisi.');
      if (S.courses.some(c => c.id !== old?.id && c.nama.toLowerCase() === nama.toLowerCase())) return error('Nama mata kuliah sudah ada.');
      try { await DB.saveCourse({ ...(old || { id: U.uid() }), nama, warna: f.warna.value }, old); } catch { return; }
      m.close();
      U.toast('Mata kuliah disimpan.');
    };
  }

  async function remove(id) {
    const c = App.course(id);
    const n = S.tasks.filter(t => t.mataKuliahId === id).length;
    if (!n) {
      if (!await U.confirm({ title: 'Hapus mata kuliah?', message: `Hapus <b>${U.esc(c.nama)}</b>?`, ok: 'Hapus', danger: true })) return;
      try { await DB.deleteCourse(id); U.toast('Mata kuliah dihapus.'); } catch { /* sudah dilaporkan */ }
      return;
    }
    const others = S.courses.filter(x => x.id !== id);
    const m = U.modal({
      title: 'Mata kuliah masih memiliki tugas',
      body: `<p><b>${U.esc(c.nama)}</b> memiliki <b>${n} tugas</b>. Tugas tidak akan dihapus.</p>
        ${others.length ? `<label class="field"><span>Pindahkan tugas ke</span><select><option value="">Pilih mata kuliah…</option>${U.options(others.map(x => [x.id, x.nama]))}</select></label>`
    : '<p>Tidak ada mata kuliah lain. Tambahkan mata kuliah tujuan terlebih dahulu.</p>'}`,
      footer: `<button class="btn" data-no>Batal</button>${others.length ? '<button class="btn btn-danger" data-yes>Pindahkan dan hapus</button>' : ''}`
    });
    m.el.querySelector('[data-no]').onclick = () => m.close();
    const yes = m.el.querySelector('[data-yes]');
    if (yes) yes.onclick = async () => {
      const target = m.el.querySelector('select').value;
      if (!target) return U.toast('Pilih mata kuliah tujuan.', 'error');
      try { await DB.deleteCourse(id, target); } catch { return; }
      m.close();
      U.toast('Tugas dipindahkan dan mata kuliah dihapus.');
    };
  }

  Object.assign(App.actions, {
    'course-add': () => form(),
    'course-edit': el => form(el.dataset.id),
    'course-delete': el => remove(el.dataset.id)
  });
  App.changes['course-color'] = async el => {
    const old = App.course(el.dataset.id);
    try { await DB.saveCourse({ ...old, warna: el.value }, old); U.toast('Warna mata kuliah diubah.'); } catch { /* sudah dilaporkan */ }
  };
})(window.App);
