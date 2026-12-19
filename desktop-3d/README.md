# Esa — Aplikasi Desktop Layout Gudang 3D

<img src="assets/logo.png" width="72" alt="Logo Esa" />

Aplikasi pemodelan 3D untuk Windows yang berjalan **offline**. Cara kerjanya mengikuti alur kerja
pemodelan "tarik-dorong" (push/pull) yang umum, dengan tampilan, ikon, dan nama sendiri.
Dibuat khusus untuk merancang layout gudang dan nantinya dihubungkan ke perhitungan biaya.

## Menjalankan

**Versi siap pakai (Windows):** ekstrak `Esa-win32-x64.zip`, lalu klik dua kali `Esa.exe`.
Tidak perlu instalasi atau internet.

**Dari kode sumber** (perlu Node.js 20+):

```bash
cd desktop-3d
npm install
npm start          # menjalankan aplikasi
npm test           # menguji mesin geometri
npm run dist:win   # membuat release/Esa-win32-x64 (Esa.exe, dengan ikon Esa)
```

## Alat (versi 0.5)

| Tombol | Alat | Keterangan |
|---|---|---|
| Spasi | Pilih | Klik, Shift untuk tambah/kurangi, klik 2x = bidang + garisnya, 3x = semua yang terhubung, seret = kotak pilih (kiri→kanan: harus di dalam, kanan→kiri: tersentuh) |
| L | Garis | Klik titik demi titik. Garis yang menutup akan membentuk bidang, garis di atas bidang akan membelah bidang |
| R | Persegi panjang | Di lantai atau di permukaan bidang mana pun. Ketik `12;8` lalu Enter |
| P | Tarik/Dorong | Klik bidang, gerakkan, klik. Ketik jarak lalu Enter. Klik 2x = ulangi jarak terakhir |
| M | Pindah/Salin | Ctrl = salin. Setelah menyalin, ketik `x5` (larik 5 buah) atau `/5` (bagi rata) |
| E | Hapus | Klik atau seret melewati garis |
| T | Meteran | Ukur jarak dua titik (lengkap dengan ΔX, ΔY, ΔZ) |
| D | Ukuran (dimensi) | Klik titik awal, titik akhir, lalu geser untuk menaruh garis ukur dan klik. Klik di tengah garis = langsung ukur garis itu. Ukuran ikut berubah bila titiknya dipindah |
| B | Cat | Warnai bidang. Ctrl = semua yang terhubung, Shift = semua bermaterial sama, Alt = ambil material |
| O / H / Z | Orbit / Geser / Zoom | Tombol tengah mouse = orbit, Shift + tengah = geser, roda = zoom ke arah kursor |
| V | Paralel / perspektif | Proyeksi paralel: garis sejajar tetap sejajar, skala sama di seluruh layar |
| Shift+T | Denah | Pandangan atas + proyeksi paralel, untuk layout gudang |

**Inferensi otomatis:** titik ujung, titik tengah, pada garis, pada bidang, titik asal, dan sejajar
sumbu X/Y/Z. Panah → ← ↑ mengunci sumbu X/Y/Z, panah ↓ melepas kunci, tahan Shift untuk mengunci
arah yang sedang terdeteksi.

**Input ukuran:** cukup ketik angka saat menggambar (tidak perlu klik kotaknya), lalu Enter.
Desimal memakai koma atau titik (`5,25`), dan bisa memakai satuan `mm`, `cm`, atau `m`.

**Menu:** Berkas (Baru, Buka, Simpan, Simpan Sebagai, Ekspor OBJ, Keluar), Edit, Tampilan
(grid, sumbu, mode X-ray, panel, satuan m/cm/mm), Kamera (Proyeksi Paralel, Perspektif, Denah,
pandangan standar), Gambar, Alat, Gudang, Bantuan.

**Warna & material:** 12 warna dasar, warna bebas (pemilih warna), material gudang (lantai epoksi,
marka kuning, rangka & balok rak, palet kayu, panel sandwich, atap spandek) dan material umum
(beton, aspal, bata, keramik 60×60, kayu, logam, rumput, kaca). Tekstur berukuran nyata dalam meter.

**Grup & Komponen:**
- Pilih geometri lalu tekan **G** (Buat Komponen) atau **Ctrl+G** (Buat Grup), atau lewat klik kanan / menu Edit.
- Komponen bisa diperbanyak (Pindah + Ctrl, lalu `x10`). **Klik 2x** untuk mengedit; semua salinan ikut berubah.
  Esc atau klik di ruang kosong untuk keluar. Grup bersifat mandiri (salinannya tidak ikut berubah).
- Klik kanan: Edit, Putar 90° kiri/kanan, Pecah (Explode), Pilih semua salinan, Ganti nama.
- Alat Cat pada komponen mewarnai bagian yang belum bermaterial; titik sudut komponen bisa di-snap.

**Rak palet (menu Gudang → Buat Rak Palet, atau panel Komponen & Rak):** isi jumlah bay, panjang
balok, kedalaman, tinggi, level balok, palet per bay, dan apakah lantai dasar dipakai. Rak dibuat sebagai
komponen lengkap dengan tiang, balok, palet, dan muatan, lalu ditempatkan dengan klik (Tab = putar 90°).
Panel Ringkasan Model menampilkan **jumlah rak** dan **total posisi palet**.

**Ekspor rak & palet ke Excel** (menu Gudang / Berkas, atau tombol *Ekspor Excel* di panel Komponen & Rak):
- **Ringkasan**: jumlah rak, total bay, **total posisi palet**, luas tapak rak, luas lantai (bidang di z = 0),
  luas lantai per posisi palet, dan blok *Isian untuk cost model* (Depth, Width, palet per level per bay,
  level of rack, kapasitas per bay) dengan nama yang sama seperti panel Space › SPR di web cost model.
- **Daftar Rak**: satu baris per rak (ukuran, level, posisi palet, posisi X/Y, arah). Total memakai rumus Excel.
- **Per Jenis**: jumlah rak per jenis dan total posisi palet (rumus COUNTIF/SUM ke Daftar Rak).
- **Denah**: gambar tampak atas dengan nomor rak yang sama dengan kolom No.

**Berkas:** format `.esa` (menyimpan material, ukuran, kamera, proyeksi, dan satuan) dan ekspor `.obj`.
Berkas lama `.rancang` tetap bisa dibuka.

## Struktur kode

- `src/model.js`: mesin geometri (titik, garis, bidang, push/pull, pembelahan bidang, penggabungan bidang sebidang)
- `src/viewer.js`: tampilan 3D (Three.js), kamera, dan picking
- `src/inference.js`: snap/inferensi
- `src/tools.js`: alat-alat
- `src/app.js`: antarmuka, urungkan/ulangi, berkas, mode edit grup/komponen, gambar ukuran (SVG)
- `build/icon.ico`, `assets/logo.png`: ikon dan logo Esa
- `src/rack.js`: pembuat rak palet selektif
- `src/excel.js`: ekspor jumlah rak & posisi palet ke .xlsx (ExcelJS, offline)
- `src/menu.js`, `src/dialog.js`: baris menu dan kotak dialog
- `main.cjs`, `preload.cjs`: jendela desktop Electron dan dialog berkas

## Rencana berikutnya

3. Busur/lingkaran, offset, putar, skala, garis bantu (guide)
4. Layer (tag) dan material buatan sendiri dari foto
5. Pustaka objek gudang: rak selektif, palet, dok, forklift
6. Lebar gang otomatis dari jarak antar-rak, dan berkas yang bisa langsung di-upload ke web cost model
