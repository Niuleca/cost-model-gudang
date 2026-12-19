# Rancang — Aplikasi Desktop Layout Gudang 3D

Aplikasi pemodelan 3D untuk Windows yang berjalan **offline**. Cara kerjanya mengikuti alur kerja
pemodelan "tarik-dorong" (push/pull) yang umum, dengan tampilan, ikon, dan nama sendiri.
Dibuat khusus untuk merancang layout gudang dan nantinya dihubungkan ke perhitungan biaya.

## Menjalankan

**Versi siap pakai (Windows):** ekstrak `Rancang-win32-x64.zip`, lalu klik dua kali `Rancang.exe`.
Tidak perlu instalasi atau internet.

**Dari kode sumber** (perlu Node.js 20+):

```bash
cd desktop-3d
npm install
npm start          # menjalankan aplikasi
npm test           # menguji mesin geometri
npm run dist:win   # membuat release/Rancang-win32-x64 (Rancang.exe)
```

## Alat (versi 0.1)

| Tombol | Alat | Keterangan |
|---|---|---|
| Spasi | Pilih | Klik, Shift untuk tambah/kurangi, klik 2x = bidang + garisnya, 3x = semua yang terhubung, seret = kotak pilih (kiri→kanan: harus di dalam, kanan→kiri: tersentuh) |
| L | Garis | Klik titik demi titik. Garis yang menutup akan membentuk bidang, garis di atas bidang akan membelah bidang |
| R | Persegi panjang | Di lantai atau di permukaan bidang mana pun. Ketik `12;8` lalu Enter |
| P | Tarik/Dorong | Klik bidang, gerakkan, klik. Ketik jarak lalu Enter. Klik 2x = ulangi jarak terakhir |
| M | Pindah/Salin | Ctrl = salin. Setelah menyalin, ketik `x5` (larik 5 buah) atau `/5` (bagi rata) |
| E | Hapus | Klik atau seret melewati garis |
| T | Meteran | Ukur jarak dua titik (lengkap dengan ΔX, ΔY, ΔZ) |
| O / H / Z | Orbit / Geser / Zoom | Tombol tengah mouse = orbit, Shift + tengah = geser, roda = zoom ke arah kursor |

**Inferensi otomatis:** titik ujung, titik tengah, pada garis, pada bidang, titik asal, dan sejajar
sumbu X/Y/Z. Panah → ← ↑ mengunci sumbu X/Y/Z, panah ↓ melepas kunci, tahan Shift untuk mengunci
arah yang sedang terdeteksi.

**Input ukuran:** cukup ketik angka saat menggambar (tidak perlu klik kotaknya), lalu Enter.
Desimal memakai koma atau titik (`5,25`), dan bisa memakai satuan `mm`, `cm`, atau `m`.

**Berkas:** Simpan/Buka format `.rancang` dan ekspor `.obj` (bisa dibuka di aplikasi 3D lain).

## Struktur kode

- `src/model.js`: mesin geometri (titik, garis, bidang, push/pull, pembelahan bidang, penggabungan bidang sebidang)
- `src/viewer.js`: tampilan 3D (Three.js), kamera, dan picking
- `src/inference.js`: snap/inferensi
- `src/tools.js`: alat-alat
- `src/app.js`: antarmuka, urungkan/ulangi, berkas
- `main.cjs`, `preload.cjs`: jendela desktop Electron dan dialog berkas

## Rencana berikutnya

1. Group & Component (rak sebagai komponen yang bisa diperbanyak)
2. Proyeksi paralel (denah tampak atas yang presisi) dan dimensi/label
3. Busur/lingkaran, offset, putar, skala, garis bantu (guide)
4. Material/warna dan layer (tag)
5. Pustaka objek gudang: rak selektif, palet, dok, forklift
6. Hitung otomatis kapasitas palet dan luas area, lalu ekspor ke Excel cost model
