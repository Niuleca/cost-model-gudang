# Gudang3D

Aplikasi desktop offline untuk mendesain layout gudang dalam 3D, dengan dua mode:

- **Layout Gudang** — objek gudang berparameter (dinding, kolom, rack, area), lalu hitung posisi pallet dan utilisasi ruang. Mengikuti pola kerja CLASS.
- **Modeling** — gambar garis atau persegi, lalu tarik jadi bentuk 3D. Mengikuti pola kerja SketchUp.

Semuanya berjalan tanpa internet. Tidak ada login, tidak ada server, tidak ada data yang keluar dari komputer.

---

## Menjalankan untuk pengembangan

Butuh [Node.js](https://nodejs.org) versi 22 atau lebih baru.

```bash
npm install          # sekali saja
npm run dev          # buka http://localhost:5173 di browser
npm start            # jalankan sebagai aplikasi desktop Electron
npm test             # jalankan tes otomatis
npm run typecheck    # periksa tipe TypeScript
```

## Membuat installer

```bash
npm run dist:mac     # hasil: release/Gudang3D-0.1.0-arm64.dmg dan -x64.dmg
npm run dist:win     # hasil: release/Gudang3D Setup 0.1.0.exe
npm run dist:linux   # hasil: release/Gudang3D-0.1.0.AppImage
```

Aturan yang tidak bisa dihindari:

| Target | Harus dibuat di | Catatan |
|---|---|---|
| `.dmg` | macOS | Tidak bisa dibuat dari Windows atau Linux. |
| `.exe` | Windows, atau macOS/Linux + Wine | Paling aman di Windows. |

Kalau hanya punya satu jenis komputer, pakai GitHub Actions: dorong repo ke GitHub, lalu jalankan workflow **Build installer** dari tab Actions. Runner macOS dan Windows milik GitHub akan membuat kedua installer dan mengunggahnya sebagai artifact. Mendorong tag versi (`git tag v0.1.0 && git push --tags`) sekalian membuat Release.

### Tanda tangan digital

Installer saat ini belum ditandatangani, jadi:

- **Windows** menampilkan peringatan SmartScreen saat pertama dipasang. Pengguna klik "More info" lalu "Run anyway".
- **macOS** menahan aplikasi saat pertama dibuka. Pengguna klik kanan pada aplikasi lalu pilih **Open**.

Untuk menghilangkan peringatan itu:

- macOS: perlu akun Apple Developer (99 USD/tahun) dan sertifikat Developer ID Application. Isi `identity` di `electron-builder.yml`, lalu isi secret `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, dan `APPLE_TEAM_ID` untuk notarisasi.
- Windows: perlu sertifikat code signing OV dari penerbit sertifikat. Isi secret `CSC_LINK` (file .pfx dalam base64) dan `CSC_KEY_PASSWORD`. Peringatan SmartScreen tetap muncul sampai reputasi berkasnya terbentuk.

---

## Android (APK)

Pembungkus Android memakai [Capacitor](https://capacitorjs.com): seluruh isi aplikasi ikut masuk ke dalam APK, jadi aplikasi berjalan penuh tanpa internet.

APK **tidak bisa dibuat tanpa Android SDK**. Dua cara:

**Lewat GitHub Actions (tanpa perlu komputer).** Buka tab Actions di repo, pilih workflow **Build APK Android**, tekan Run workflow. Sekitar lima menit kemudian APK-nya muncul sebagai artifact dan bisa diunduh langsung dari ponsel. Mendorong tag versi (`v0.1.0`) sekalian membuat Release dengan tautan unduh tetap.

**Di komputer sendiri.** Butuh Android Studio (atau Android SDK + JDK 21):

```bash
npm run build:web
npx cap sync android
cd android && ./gradlew assembleDebug
# hasil: android/app/build/outputs/apk/debug/app-debug.apk
```

Memasang di ponsel: buka berkas .apk, lalu izinkan "Pasang aplikasi tidak dikenal" untuk aplikasi tempat berkas itu dibuka. APK debug ditandatangani dengan kunci debug — cukup untuk dipakai sendiri, belum untuk Play Store. Untuk Play Store perlu akun Google Play Console (25 USD sekali bayar) dan APK/AAB yang ditandatangani kunci rilis sendiri.

### Catatan khusus ponsel

- Satu jari memakai alat yang sedang aktif; dua jari untuk cubit zoom, geser (tampak atas) atau memutar (tampak 3D).
- Toolbar pindah ke bawah agar terjangkau jempol; panel kanan jadi lembar yang ditarik dari bawah.
- Menyimpan berkas di ponsel lewat folder Dokumen aplikasi, lalu ditawarkan lembar berbagi. Di peramban tetap memakai unduhan biasa.

## iOS (iPhone / iPad)

Proyek iOS **belum** disiapkan di repo ini, karena membangunnya tidak bisa dilakukan tanpa Mac:

| Kebutuhan | Keterangan |
|---|---|
| Mac + Xcode | Satu-satunya cara membangun aplikasi iOS. Tidak ada jalan lain, termasuk dari Windows atau Linux. |
| Akun Apple Developer | 99 USD per tahun. Tanpa ini, aplikasi hanya bisa dipasang 7 hari lalu mati sendiri. |
| TestFlight | Cara termudah memasang ke iPhone sendiri setelah akunnya ada. |

Bila akunnya sudah ada, langkahnya: `npm i @capacitor/ios && npx cap add ios`, lalu build lewat Xcode atau runner macOS di GitHub Actions.

## Struktur folder

```
electron/           proses utama Electron: jendela, menu, dialog berkas, autosave
  main.ts           titik masuk aplikasi desktop
  preload.ts        jembatan sempit antara halaman dan sistem
  menu.ts           menu aplikasi (Bahasa Indonesia)
  ipc.ts            nama channel dan bentuk datanya

src/core/           logika murni, tidak bergantung React maupun Three.js — semuanya ada tesnya
  units.ts          satuan milimeter, pembacaan "12 m" dan "1,5m"
  geometry.ts       titik, poligon, perpotongan
  model.ts          struktur data objek dan proyek
  commands.ts       setiap perubahan model, supaya bisa di-undo
  store.ts          state dokumen, riwayat undo/redo, pratinjau seret
  picking.ts        memilih objek di bidang lantai
  snap.ts           tangkap titik ujung, kunci sumbu, grid
  capacity.ts       posisi pallet, utilisasi, peringatan layout
  serialization.ts  format berkas .gudang3d dan migrasi versi
  sanitize.ts       membatasi nilai ke rentang wajar

src/view/           tampilan Three.js
  viewport.ts       kamera 2D dan 3D, grid, koordinat layar ke dunia
  buildScene.ts     membangun bentuk 3D dari parameter objek
  palette.ts        warna

src/app/            antarmuka React
  App.tsx           penyambung menu, papan ketik, autosave
  toolController.ts mesin status alat gambar
  ...               toolbar, panel properti, panel statistik, panel layer

build/              ikon aplikasi
samples/            berkas contoh .gudang3d
scripts/            pembuat berkas contoh dan uji tampilan
tests/              tes otomatis
```

### Prinsip yang dipegang

1. **Objek disimpan sebagai parameter, bukan mesh.** Satu rack hanya menyimpan angka (bay, level, tinggi); bentuk 3D-nya dibuat ulang setiap kali digambar. Berkas proyek jadi kecil dan ukurannya bisa diubah kapan saja.
2. **Semua perubahan lewat Command.** Tidak ada kode yang mengubah model langsung, jadi undo/redo selalu benar.
3. **Satuan selalu milimeter, sumbu Z ke atas.** Three.js bawaannya Y ke atas; itu diubah sekali di `viewport.ts`.
4. **Perhitungan kapasitas wajib ada tesnya.** Angka yang dipakai untuk cost model tidak boleh salah diam-diam.
5. **Tidak memuat apa pun dari internet.** Semua pustaka dibundel ke dalam aplikasi.

---

## Format berkas

Berkas `.gudang3d` adalah JSON biasa, bisa dibuka dengan editor teks:

```json
{
  "format": "gudang3d",
  "schemaVersion": 1,
  "app": "Gudang3D 0.1.0",
  "savedAt": "2026-12-19T05:00:00.000Z",
  "project": {
    "name": "Contoh Gudang 60x36",
    "units": "mm",
    "settings": { "gridSize": 100, "clearHeight": 12000, "pallet": { } },
    "layers": { },
    "objects": { },
    "order": []
  }
}
```

Setiap perubahan struktur wajib menaikkan `SCHEMA_VERSION` di `src/core/model.ts` dan menambah langkah migrasi di `serialization.ts`, supaya berkas lama tetap bisa dibuka.

---

## Rumus kapasitas

```
Posisi pallet per rack = bay × level × pallet per bay-level × jumlah baris
                         (SPR 1 = 2 baris, SPR 0,5 = 1 baris)

Panjang rack           = bay × panjang beam + lebar upright
Kedalaman total        = baris × kedalaman + (baris − 1) × celah antar baris
Tinggi rack            = level × tinggi antar level

Utilisasi lantai       = total luas lantai rack ÷ luas dalam dinding tertutup
Utilisasi tinggi       = tinggi rack tertinggi ÷ tinggi bebas gudang
```

Luas gudang dihitung dari dinding tertutup terbesar, diukur pada garis tengah dinding.

Aplikasi memberi peringatan bila: ada rack di luar batas gudang, ada rack saling bertumpuk, ada rack lebih tinggi dari tinggi bebas, atau belum ada dinding tertutup sehingga utilisasi tidak bisa dihitung.

---

## Yang belum ada

Daftar ini sengaja dibuka supaya jelas apa yang masih kurang dibanding CLASS dan SketchUp:

- Simulasi operasi (alur inbound/outbound, manpower, MHE, What-If) — tahap berikutnya
- Impor denah DXF dan gambar latar
- Mezzanine, atap, dan dock sebagai objek tersendiri
- Ekspor PDF, Excel, dan glTF
- Komponen pakai-ulang buatan sendiri di Mode Modeling
- Lengkung (busur, lingkaran) dan Follow Me di Mode Modeling
