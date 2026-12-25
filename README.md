# PPG Task Monitoring Dashboard

Aplikasi pribadi (single-user, offline-first) untuk memantau tugas perkuliahan PPG.
HTML, CSS, dan JavaScript murni. Tanpa backend, login, atau langkah build.

## 1. Menjalankan aplikasi

**Cara paling mudah:** ekstrak ZIP, lalu klik dua kali `index.html` (Chrome, Edge, atau Firefox).
Jangan membukanya langsung dari dalam ZIP.

**Server lokal (disarankan, agar mode offline/PWA aktif):** buka terminal di folder ini.

```bash
python -m http.server 8000      # Windows; di Mac/Linux: python3
```

Buka `http://localhost:8000`.

> Data disimpan **per alamat**. Data yang diisi lewat `file://`, `localhost`, dan GitHub Pages
> adalah tiga database berbeda. Pilih satu cara dan tetap gunakan. Untuk pindah, pakai Backup/Restore.
> Pada `file://`, jangan memindahkan atau mengganti nama folder tanpa backup lebih dulu.

## 2. File bawaan dan upload Excel

- **File bawaan:** `Kalender LMS.xlsx` sudah disertakan dan otomatis dimuat saat aplikasi pertama kali dipakai.
- **Unduh:** tombol **Unduh Kalender LMS.xlsx** di Dashboard atau menu **Import & Export**.
- **Upload:** **Import & Export → Pilih file Excel**, periksa ringkasan, lalu **Import**.
  Pilihan: **Perbarui dari file** (status, catatan, link hasil, dan pin dipertahankan; data tugas mengikuti file;
  tugas baru ditambahkan), **Tambahkan saja**, atau **Ganti seluruh data**.
- **Muat ulang file bawaan:** memakai ringkasan dan pilihan yang sama.
  "Ganti seluruh data" mengembalikan status ke isi file dan menghapus perubahan Anda, jadi backup dulu.
- **Mengganti file bawaan:** jalankan `python tools/perbarui-file-bawaan.py "file.xlsx"`, lalu unggah `data/default-data.js` ke GitHub.
- **Pemberitahuan pembaruan:** saat pengguna lama membuka aplikasi dan file bawaan berubah, muncul tawaran
  **Perbarui sekarang** (progres tetap), **Nanti saja**, atau **Abaikan versi ini**.
  Jangan ubah nomor tugas lama di Excel; tambahkan tugas baru di bawah dengan nomor lanjutan.

Data yang sudah tersimpan tidak pernah ditimpa otomatis.

## 3. Menambah tugas

**Daftar Tugas → Tambah Tugas.** Mata kuliah dan kegiatan pembelajaran wajib diisi.
Pilih `+ Mata kuliah baru…` untuk membuat mata kuliah dari formulir.

## 4. Mengubah status

Kolom Pin, No, Mata Kuliah, dan Topik mengikuti warna mata kuliah; kolom lain mengikuti warna status.
Untuk melihat seluruh kolom sekaligus, klik **Semua kolom** di atas tabel (atau atur dengan − / +).

Pakai dropdown **Status** di baris/kartu tugas. Warna baris, statistik, dan riwayat langsung diperbarui.
Untuk banyak tugas sekaligus, centang lalu gunakan bilah aksi (status, mata kuliah, deadline, export, hapus).

## 5. Mengedit dan menghapus

Ikon pensil untuk edit, ikon tempat sampah untuk hapus (dengan konfirmasi). Setelah menghapus,
tombol **Urungkan** tersedia selama 10 detik. Klik nama kegiatan untuk panel detail.
Deadline bisa diisi cepat dengan mengklik kolom Deadline.

## 6. Warna mata kuliah

**Mata Kuliah** atau **Pengaturan**, lalu klik kotak warna. Warna status tidak memengaruhinya.

## 7. Backup dan restore

**Import & Export → Backup JSON** menghasilkan `PPG-Backup-YYYY-MM-DD.json`.
**Restore dari JSON** memvalidasi file, menampilkan ringkasan, dan meminta konfirmasi.
Lakukan backup rutin: menghapus data browser akan menghapus database.

## 8. Export Excel

Tersedia semua tugas, per mata kuliah, per status, hasil filter, atau tugas terpilih.
Berisi sheet DASHBOARD dan DAFTAR TUGAS dengan 12 kolom asli.
Pin dan catatan revisi tidak termasuk di Excel, hanya di backup JSON.

## 9. Penggunaan offline

Semua library, font, dan ikon ada di dalam folder; tidak memakai CDN.
Lewat `file://` otomatis offline. Lewat localhost/HTTPS, buka sekali saat tersambung, lalu
service worker menyimpan aset. Di Android: menu Chrome → **Tambahkan ke layar utama**.

## 10. Deploy ke GitHub Pages

1. Buat repository baru di GitHub.
2. Unggah **isi** folder ini (`index.html` harus ada di akar repository).
3. **Settings → Pages → Deploy from a branch → main / (root) → Save.**
4. Buka `https://NAMA-ANDA.github.io/NAMA-REPO/`, lalu import Excel atau restore backup di sana.

File bawaan (`data/default-data.js`) ikut terunggah dan **dapat diunduh siapa pun** yang membuka alamat situs.
Jangan jadikan file berisi nama, NIM, atau nilai pribadi sebagai bawaan bila situsnya publik.
Jangan mengunggah backup JSON ke repository.

Saat online, aplikasi mengambil file terbaru dari server ketika dibuka. Setelah mengunggah perubahan, tunggu sekitar 10 menit, lalu tutup dan buka lagi aplikasinya.

## Struktur

```
index.html  manifest.json  service-worker.js
css/    style, dashboard, tasks, responsive
data/   default-data.js (file Excel bawaan)
tools/  perbarui-file-bawaan.py
js/     app, utils, database, dashboard, tasks, courses, calendar, activity, import-export, settings
libs/   exceljs (Excel), chart (diagram), lucide (ikon)
assets/ ikon dan font Inter
```

## Catatan teknis

- IndexedDB `ppg-task-monitoring`: store `tasks`, `courses`, `activities`, `meta`. Preferensi di LocalStorage.
- Semua penulisan melewati `DB.commit` (satu transaksi). ID berupa UUID dan ada `updatedAt`,
  sehingga sinkronisasi (misalnya Supabase) dapat ditambahkan di `js/database.js`.
- Excel dibaca dengan ExcelJS (alternatif SheetJS) agar warna dan dropdown status ikut saat export.
- Deadline disimpan sebagai `YYYY-MM-DD` dan dihitung dengan tanggal lokal perangkat.
