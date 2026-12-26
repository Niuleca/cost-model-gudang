# Esa — Aplikasi Desktop Layout Gudang 3D

<img src="assets/logo.png" width="72" alt="Logo Esa" />

Aplikasi pemodelan 3D untuk Windows yang berjalan **offline**. Cara kerjanya mengikuti alur kerja
pemodelan "tarik-dorong" (push/pull) yang umum, dengan tampilan, ikon, dan nama sendiri.
Dibuat khusus untuk merancang layout gudang dan nantinya dihubungkan ke perhitungan biaya.

## 0.18.0

- **Tampilan baru:** menu (Berkas, Ubah, Tampilan, Kamera, Gambar, Alat, Desain Gudang, Simulasi, Material & Cahaya, Pratinjau, Biaya & Penawaran, Utilitas, Jendela, Bantuan), bilah standar, bilah GUDANG, palet alat dua kolom, panel kanan yang bisa dilipat, dan bilah status (posisi palet, CBM, peringatan).
- **Alat gambar baru:** Lasso, garis bebas, persegi panjang miring, busur dari pusat, busur 3 titik, juring, ikuti jalur (Follow Me), busur derajat, sumbu gambar, bidang potong, posisi kamera, jalan, lihat sekeliling.
- **Bilah GUDANG:** bangunan, atap + rangka, lantai, mezzanine, office, loading dock (dinding ikut dilubangi), pintu, ramp, area segregasi, marka gang, jalur pejalan kaki, arsir, wizard layout otomatis, simulasi alat angkut & dock, dan penawaran ke Excel (tarif diisi sendiri).
- **Peringatan aturan gudang** otomatis: reach truck 11 m, 1,2 m ke atap, 0,15 m ke beam, gang minimal 3,3 m, underpass 6 m, rak menumpuk. Batasnya bisa diubah.
- **Lapisan (tag), Adegan, Gaya, Bayangan & Kabut, Outliner, Instruktur** di panel kanan.
- **Impor dan ekspor DWG / DXF** (berkas CAD masuk sebagai garis di lantai, terkunci, untuk dijiplak).

## 0.17.0

- **Jarak Otomatis (J):** tunjuk satu permukaan (atas barang, sisi rak, bawah beam, lantai) dan jarak tegak lurus ke benda terdekat di depannya langsung tampil. Klik untuk menyimpan ukurannya. Beam di tepi barang tetap terbaca walau kursor di tengah barang.
- **Pengaturan Racking:** mengubah clearance, tinggi pallet, tinggi barang, atau profil beam langsung mengubah tinggi tiap level. Level yang sengaja dibuat lebih longgar tidak diubah. Kotak info menampilkan jarak barang ke beam yang sebenarnya, dan tombol "Sesuaikan otomatis" muncul bila ada yang kurang.
- **Samakan di semua rak:** satu centang untuk memakai clearance, beam, pallet, dan barang yang sama di semua rak; jumlah bay dan level masing-masing tetap.
- Clearance bawaan rak baru menjadi 0,15 m, dan jarak di gambar persis sama dengan isiannya (dulu selisih 1 mm).
- Tulisan ukuran pada garis yang pendek tampil mendatar di sampingnya supaya terbaca, dan bisa diklik di tulisannya.

## 0.16.1

- **Excel mapping dengan lebar bay campuran:** bila ada bay yang lebih lebar (mis. bay underpass 3,5 m untuk 3 palet di antara bay 2,3 m), nomor bay di peta tetap urut, tidak ada garis kosong palsu, dan letaknya sama dengan gambar denah.

## 0.16.0

- **Tulisan 3D:** tulisan sungguhan di model dengan **tinggi huruf dalam meter**. Tombol huruf A di bilah alat, atau *Alat › Tulisan 3D…*. Bisa beberapa baris, rebah di lantai atau berdiri, rata kiri/tengah/kanan, warna bebas, datar atau bertebal. Dialognya menampilkan lebar jadinya sebelum ditempatkan. Klik 2x untuk mengubah. Tidak masuk RAB dan tidak dianggap halangan oleh Rak Massal.
- **Excel mapping dan denah rak:** rak yang sedang disembunyikan tetap dihitung, dan sekarang juga tetap tampil di gambarnya.

## 0.15.1

- **Excel mapping: gambar denah sama dengan peta angkanya.** Tiap bay di gambar memakai angka PP dan warna yang sama dengan sel petanya, nomor baris dan nomor bay sama, underpass ditandai, dan sisi depan/belakang tertulis. Baris sejajar X digambar terputar, mengikuti petanya.
- **Peta PP & CBM:** lebar gangway mengikuti jarak sebenarnya, row spacer lebar (menyesuaikan pilar) terlihat sebagai celah tipis, makin tinggi rak makin gelap warnanya, bay di atas underpass berwarna jingga.
- **Denah di Excel rak & RAB:** bila rak banyak, nomor ditulis di dalam tiap rak (tidak lagi saling menumpuk) dan nomor barisnya sama dengan Excel mapping.

## 0.15.0

- **Mapping PP & CBM ke Excel** (menu Gudang, Berkas › Ekspor, atau tombol di panel Komponen & Rak). Peta rak dari atas, satu sel = satu bay, berisi PP dan CBM; dilengkapi denah, kop gambar, target CBM, dan rencana inbound per bulan dengan warna per bulan. Rumusnya hidup: ubah sel kuning (CBM per PP, palet, level, rencana, target) dan angka lain ikut berubah. Tiap grup rak menjadi satu lembar, atau semua digabung dalam satu lembar.
- **Rak Massal memakai standar jarak gudang**: gangway rak ke rak bawaan 3,3 m (umumnya 3,3 / 3,4 / 3,5) dan row spacer 0,3 m (umumnya 0,3 / 0,5). Row spacer melebar sendiri hanya di pasangan rak yang memuat pilar.
- Info langsung di dialog menampilkan PP = CBM, lebar gangway, dan row spacer hasil susunan, serta peringatan bila ada pilar di gangway.
- Rak Massal bisa dijalankan di dalam bangunan utuh: atap, mezzanine, dan bangunan besar tidak lagi dianggap penghalang; yang dihitung hanya bagian yang benar-benar ada di lantai rak.
- Perbaikan: baris rak tepi yang tidak terjangkau dari gangway tidak lagi dibuat, tiang dinding membuat baris tepi maju sedikit (bukan bergeser jauh), dan underpass tetap lurus walau ada baris yang terpotong pilar.

## 0.14.1

- Lantai polos: grid kotak-kotak tidak lagi tampil saat Esa dibuka. Bila perlu, nyalakan lewat Tampilan › Grid lantai (kotak-kotak); pilihan ini diingat.

## 0.14.0

- **Sembunyikan & Tampilkan di klik kanan** untuk satu benda, satu grup, maupun hasil blok (Ctrl+H). **Tampilkan ▸** berisi daftar benda tersembunyi menurut nama, jadi bisa dimunculkan satu per satu, yang terakhir saja, atau semuanya (Ctrl+Shift+H). Kunci/Buka kunci juga berlaku untuk grup.
- Benda yang disembunyikan di dalam grup tetap ikut saat grupnya dipindah, disalin, atau dihapus.
- **Barang di atas palet digambar seluas palet** (sebelumnya 3 cm lebih masuk di tiap sisi), sehingga volumenya sesuai ukuran yang diisi. Pengaturan rak dan panel info menampilkan **CBM per palet** dan tinggi totalnya.
- **Jenis palet** kayu atau plastik biru di rak, blok tumpuk, dan palet bermuatan; RAB memisahkan jumlahnya menurut jenis dan ukuran.
- Truk boks, trailer, dan kontainer: kepala putih, boks/kontainer #AA2D2A. Kepala trailer kini sama bentuknya dengan truk boks (kaca miring, spion, gril, spoiler).

## 0.13.0

- **Layar hitam saat menggeser banyak benda diperbaiki**: memori kartu grafis tidak lagi menumpuk setiap gerakan mouse, dan benda tidak terlempar jauh bila kursor mendekati cakrawala.
- **Kursor mengikuti alat**: ikon Geser, Putar, Hapus, Cat, dan lainnya tampil di samping tanda bidik.
- **Pilar H-beam** dan **pilar kotak** di Pustaka › Bangunan & Pintu; panjang, lebar, dan tinggi diatur dari Pengaturan komponen.

## 0.12.0

- **Layar awal**: pilih templat Meter, Sentimeter, atau Milimeter (satuan, jarak kamera, dan grid menyesuaikan), buka berkas terakhir, atau buka berkas lain. Muncul saat aplikasi dibuka dan setiap **Baru** (Ctrl+N). Esc untuk menutup.
- **Simpan otomatis** tiap 20 detik ke salinan cadangan (berkas Anda tidak ditimpa tanpa Ctrl+S). Bila aplikasi tertutup paksa, cadangannya muncul di layar awal untuk dipulihkan.

## 0.11.1

- Potong Bidang: dua bidang yang bersilangan sampai tepi sekarang terbelah dua-duanya.
- Ekspor Excel tanpa rak (hanya barang atau blok tumpuk) tidak lagi bertanya "ekspor kosong".

## Rak & muatan (0.11)

- Rak: tiang biru berlubang, pengaku datar dan silang, tapak, beam oranye berkonektor.
- Palet kayu berpapan dengan kaki balok. **Bentuk muatan**: campuran, kardus bersusun, kardus strap + label fragile, wrapping plastik, atau polos. Pilih di Buat Rak, Blok Tumpuk, atau klik 2x rak.
- Komponen baru di kategori Racking: palet + kardus, palet + strap, palet + wrapping.
- Gudang besar terasa berat? Pilih muatan **Polos**.
- Rak di berkas lama: klik 2x lalu **Terapkan** untuk bentuk baru.

## Orang, elektronik & kendaraan lebih realis (0.10)

- 0.10.1: garis lebih tipis dan halus (gambar 2× bila ada kartu grafis); forklift, reach truck, pallet mover, dan hand pallet digambar ulang.

- Orang memakai tubuh dasar **MakeHuman (CC0)** yang disederhanakan (±3.000 segitiga). Lapangan: helm, rompi reflektif, safety shoes. Kantor: kemeja dan celana (manajer berjas).
- Baru: laptop, monitor PC, TV dinding, rak server 42U, workstation, meja manajer, truk trailer bak datar. Meja, kursi, roda, dan kabin truk diperbarui.
- Variasi warna orang dipakai bersama agar berkas tetap ringan.
- Data tubuh dibuat ulang dengan `node tools/buat-tubuh.mjs <makehuman/data>`.
- Orang di berkas lama tetap bentuk lama; ganti dengan menaruh ulang atau **Variasikan**.

## Pustaka komponen, rak per level, harga & RAB (0.9)

- Panel kanan **Pustaka Komponen**: pilih kategori atau cari, lalu **seret** ke lantai, atau klik barangnya lalu klik lantai berkali-kali (Tab = putar, Esc = selesai). Semua berukuran meter (1:1), bentuknya low-poly sederhana.
- **Klik 2x** (atau klik kanan › Pengaturan) pada rak: panjang beam, lebar frame, tinggi tiap level (**+ Tambah level**, boleh berbeda), jumlah bay, pallet & barang (P×L×T) dengan centang tampilkan atau tidak, underpass, harga, link.
- Pada barang lain: ukuran, tinggi pasang, harga, link pembelian, daya listrik, masuk RAB atau tidak, label.
- **Harga & RAB…** mengisi harga semua benda dalam satu tabel. Label harga bisa disembunyikan.
- **Hitung kebutuhan…**: perkiraan WiFi, CCTV, APAR, lampu, daya listrik, dan biaya per bulan.
- Ekspor Excel menambah lembar **RAB** (per kategori), **Listrik**, dan **Kebutuhan**.
- Harga dan link tidak diisi otomatis; angka kebutuhan adalah patokan awal, bukan desain instalasi.
- Untuk mengubah geometri satu benda: klik kanan › Edit komponen.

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

## Alat (versi 0.7)

| Tombol | Alat | Keterangan |
|---|---|---|
| Spasi | Pilih | Klik, Shift untuk tambah/kurangi, klik 2x = bidang + garisnya, 3x = semua yang terhubung, seret = kotak pilih (kiri→kanan: harus di dalam, kanan→kiri: tersentuh) |
| L | Garis | Klik titik demi titik. Garis yang menutup akan membentuk bidang, garis di atas bidang akan membelah bidang |
| R | Persegi panjang | Di lantai atau di permukaan bidang mana pun. Ketik `12;8` lalu Enter |
| P | Tarik/Dorong | Klik bidang, gerakkan, klik. Ketik jarak lalu Enter. Klik 2x = ulangi jarak terakhir. Ctrl = bidang asal tetap, Alt = stretch (lihat bagian Push/Pull) |
| M | Pindah/Salin | Ctrl = salin. Setelah menyalin, ketik `x5` (larik 5 buah) atau `/5` (bagi rata) |
| E | Hapus | Klik atau seret melewati garis |
| A | Busur 2 titik | Klik awal, akhir, lalu tarik lengkungannya. Ketik `16s` untuk jumlah segmen |
| C | Lingkaran | Klik pusat lalu jari-jari, atau ketik jari-jari + Enter. `48s` = 48 sisi |
| — | Poligon | Seperti lingkaran; `8s` = segi-8 |
| Q | Putar | Klik pusat, titik acuan, lalu putar (snap 15°) atau ketik sudut. Ctrl = salin, lalu `x5` / `/5` |
| S | Skala | Klik jangkar, titik acuan, tarik. Ketik faktor (`0,5`), ukuran (`150cm`), `-1` = cermin, `2;1;1` per sumbu. Ketik faktor tanpa klik = skala dari dasar tengah pilihan |
| F | Offset | Klik bidang lalu geser ke dalam/luar, atau ketik jarak (negatif = ke luar) |
| T | Meteran & garis bantu | Ukur dua titik (ΔX, ΔY, ΔZ) dan beri titik bantu. Klik garis lalu geser = garis bantu sejajar; ketik jarak. Ctrl = hanya mengukur |
| J | Jarak otomatis | Tunjuk satu permukaan: jarak ke benda di depannya langsung tampil. Klik = simpan ukurannya |
| — | Teks | Klik titik acuan lalu letak tulisan; isi otomatis koordinat/panjang/luas/nama komponen. Klik 2x untuk mengubah |
| — | Zoom jendela | Seret kotak area yang ingin diperbesar |
| — | Tulisan 3D | Isi tulisan, tinggi huruf (m), posisi, dan warna, lalu klik letaknya. Tab = putar. Klik 2x untuk mengubah |
| D | Ukuran (dimensi) | Klik titik awal, titik akhir, lalu geser untuk menaruh garis ukur dan klik. Klik di tengah garis = langsung ukur garis itu. Ukuran ikut berubah bila titiknya dipindah |
| B | Cat | Warnai bidang. Ctrl = semua yang terhubung, Shift = semua bermaterial sama, Alt = ambil material |
| O / H / Z | Orbit / Geser / Zoom | Orbit berporos di titik bawah kursor; seret ke atas = model ikut naik (bisa dibalik: Tampilan › Balik arah orbit). Tombol tengah **atau klik kanan + seret** = orbit, tambah Shift = geser, roda = zoom ke arah kursor. Klik kanan tanpa seret = menu |
| V | Paralel / perspektif | Proyeksi paralel: garis sejajar tetap sejajar, skala sama di seluruh layar |
| Shift+T | Denah | Pandangan atas + proyeksi paralel, untuk layout gudang |

**Inferensi otomatis:** titik ujung, **perpotongan** dua garis, **arah sumbu yang bertemu garis** (mis. tarik lurus sampai menyentuh garis lain), titik tengah (juga garis pendek dan garis rak/grup/komponen; yang terdekat ke kursor menang), pada garis, pada bidang, titik asal, dan sejajar
sumbu X/Y/Z. Panah → ← ↑ mengunci sumbu X/Y/Z, panah ↓ melepas kunci, tahan Shift untuk mengunci
arah yang sedang terdeteksi.

**Input ukuran:** cukup ketik angka saat menggambar (tidak perlu klik kotaknya), lalu Enter.
Desimal memakai koma atau titik (`5,25`), dan bisa memakai satuan `mm`, `cm`, atau `m`.

**Menu:** Berkas (Baru, Buka, Simpan, Simpan Sebagai, Kembalikan ke tersimpan, Ekspor OBJ/STL/PNG/Excel,
Cetak Ctrl+P, Keluar), Edit (Urungkan, Potong/Salin/Tempel Ctrl+X/C/V, Tempel di Tempat Ctrl+Shift+V,
Sembunyikan Ctrl+H, Tampilkan, Tampilkan Semua Ctrl+Shift+H, Kunci/Buka Kunci, Hapus Semua Garis Bantu), Tampilan (grid, sumbu,
garis bantu, X-ray, Gaya Bidang: rangka / garis tersembunyi / berwarna / tekstur / monokrom, satuan),
Kamera (Sebelumnya/Berikutnya, pandangan standar iso/atas/depan/belakang/kiri/kanan, Paralel,
Perspektif, Denah, Zoom Jendela, Zoom Semua), Gambar, Alat, Gudang, Bantuan.

**Sembunyikan & kunci** berlaku untuk grup/komponen: yang terkunci tidak bisa dipindah, diputar,
diskala, diedit, atau dihapus (kotaknya merah saat dipilih). Ekspor PNG menyertakan ukuran dan teks.

**Warna & material:** 12 warna dasar, warna bebas (pemilih warna), material gudang (lantai epoksi,
marka kuning, rangka & balok rak, palet kayu/plastik, panel sandwich, atap spandek) dan material umum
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

**Mapping PP & CBM ke Excel** (menu Gudang / Berkas › Ekspor, atau tombol *Mapping PP & CBM*): isi CBM per PP,
nama area, target, dan rencana inbound per bulan (mis. `3000;3000;2000`). Isian area tersimpan di berkas `.esa`;
nama perusahaan, penggambar, divisi, dan pimpinan diingat di komputer ini.

**Berkas:** format `.esa` (menyimpan material, ukuran, kamera, proyeksi, dan satuan) dan ekspor `.obj`.
Berkas lama `.rancang` tetap bisa dibuka.

## Push/Pull (0.7.4)

1. **Bidang 2D jadi 3D:** klik bidang, gerakkan, klik lagi.
2. **Tambah tinggi/tebal:** Push/Pull lagi pada atap atau sisi; sisi yang sebidang otomatis menyatu.
3. **Dinding dari denah:** gambar denah, Offset (F) ke dalam selebar tebal dinding, lalu tarik cincinnya ke atas.
4. **Lubang:** gambar bentuk di permukaan, dorong ke dalam. Didorong sampai sisi seberang (snap ke
   titik/bidang belakang, tulisan *Setinggi bidang ini*) = **lubang tembus**; kurang dari itu = ceruk.
5. **Rak, meja, struktur:** tarik daun meja, lalu kaki-kaki (gambar persegi di bawah daun, tarik ke bawah), dst.
6. **Ukuran presisi:** ketik jarak + Enter kapan saja. Sesudah selesai, ketik lagi untuk mengubah jarak terakhir.
7. **Klik 2x** pada bidang = ulangi jarak Push/Pull terakhir.
8. **Ctrl** (tekan sekali saat memakai alat) = ekstrusi baru, bidang asal tetap ada (mis. untuk lantai bertingkat).
9. **Alt** = mode Stretch: bidang digeser, bidang di sekitarnya ikut melar (tidak ada bidang samping baru).
10. **Setelah Potong Bidang:** Edit › *Potong Bidang (Intersect Faces)* › Dengan model / Dengan pilihan
    (juga di klik kanan saat bidang dipilih) membuat garis di tempat bidang saling menembus. Potongannya
    menjadi bidang tersendiri yang bisa di-Push/Pull.

Catatan: Potong Bidang bekerja pada geometri di konteks yang sedang dibuka (di luar grup, atau di dalam
grup yang sedang diedit).

## Persegi tegak (0.8.2)

Alat Persegi (R) kini bisa menggambar persegi tegak seperti di SketchUp:

- **Arah mengikuti titik yang dituju:** klik pojok pertama (mis. ujung atas tiang rak), lalu arahkan ke
  titik yang lebih rendah/tinggi (mis. ujung bawah tiang sebelah). Persegi otomatis berdiri tegak.
  Titik setinggi = persegi mendatar.
- **Mulai di sisi grup/rak/komponen:** persegi menempel di sisi itu.
- **Tombol panah:** → tegak searah sumbu merah, ← tegak searah sumbu hijau, ↑ mendatar, ↓ lepas.
- Ketik `panjang;lebar` + Enter tetap berlaku untuk persegi tegak (lebar = tinggi).

## Putar & balik benda (0.8.1)

- **Alat Putar (Q):** arahkan kursor ke sisi grup/komponen/rak dulu. Busur derajat ikut berdiri di sisi
  itu (berwarna merah/hijau/biru sesuai sumbunya), jadi benda bisa diputar tegak atau dibalik, tidak hanya
  di lantai. Panah →/←/↑ tetap mengunci sumbu merah/hijau/biru.
- **Klik kanan › Putar & Balik Arah** (juga di menu Edit), untuk grup, komponen, rak, maupun geometri:
  putar 90° kiri/kanan, **putar 180° (balik atas–bawah)**, putar 90° tegak, dan **Balik Arah** merah/hijau/biru
  (cermin). Benda diputar di tempatnya dan alasnya tetap di lantai.

## Rak, rak massal & blok tumpuk (0.8)

**Buat Rak Palet** (menu Gudang) kini dihitung seperti di lapangan:

- **Palet & barang:** ukuran palet, tebal palet, **tinggi barang di atas palet**, clearance, tinggi profil balok.
- **Beam to beam otomatis** = palet + barang + clearance + balok (mis. 0,15 + 1,50 + 0,10 + 0,12 = 1,87 m),
  atau ketik sendiri per level, mis. `2;1,8` (level berikutnya memakai angka terakhir).
- **Jumlah level** tetap, atau `0` = sebanyak yang muat di bawah **tinggi maks. barang teratas**.
- **Underpass:** nomor bay yang dijadikan terowongan (mis. `2` atau `2;5`) dan tinggi bebasnya. Level di
  bawah tinggi bebas dihapus, diberi balok pengaman kuning, dan posisi palet dikurangi otomatis.
- Kotak info di bawah dialog langsung menunjukkan beam to beam, atas balok tiap level, tinggi tiang, dan
  jumlah posisi palet.

**Rak Massal di Area…** — pilih bidang lantai lalu jalankan, atau klik dua pojok area (bisa ketik
`panjang;lebar` + Enter). Mengisi seluruh area sekaligus:

- Arah baris X/Y, **back-to-back** atau tunggal, lebar gangway (rak ke rak), row spacer, jarak ke tepi,
  gang potong (tiap N bay), dan **underpass tiap N bay**.
- **Menyesuaikan kolom/pilar:** kolom, dinding, dan benda di area terdeteksi otomatis. Cara penyesuaian:
  *Otomatis* (pilih yang posisi paletnya paling banyak), *Kolom di celah back-to-back* (modul digeser supaya
  pilar jatuh di row spacer), atau *Potong baris di sekitar kolom*. Kolom di gangway dihindari.
- Pratinjau biru tampil di belakang dialog dan berubah saat isian diubah, lengkap dengan jumlah rak, bay,
  dan posisi palet. Hasilnya satu grup (Ctrl+Z membatalkan semuanya); *Rak Massal di area terakhir*
  membuka ulang dialog di area yang sama.

**Blok Tumpuk (Block Stack) di Area…** — lajur palet ditumpuk tanpa rak: ukuran palet, tinggi barang,
jumlah tingkat (atau dibatasi tinggi maks.), kedalaman lajur, lorong. Lajur yang terhalang kolom
dipendekkan, bukan dibuang.

**Grid Kolom / Pilar…** — membuat kolom beton dari titik awal, jumlah, dan bentang (bentang bisa
berbeda-beda, mis. `12;12;9`).

**Excel:** Daftar Rak menambah kolom beam to beam, tinggi barang, bay underpass, dan posisi yang hilang
karena underpass; lembar baru **Blok Tumpuk**; Ringkasan menjumlah posisi palet rak + blok.

Catatan: area berupa persegi panjang searah sumbu X/Y.

## Kelancaran untuk gudang besar (0.8)

- Rak/komponen yang sama digambar bersamaan (instancing): 600 rak turun dari ±2.800 menjadi ±11 draw call.
- Snap ke titik rak dan pemilihan memakai struktur pencarian (BVH), jadi kursor tetap ringan walau ada
  ratusan ribu titik.
- Memindah/menyalin grup rak (alat Pindah) tidak lagi memuat ulang seluruh model pada tiap gerakan mouse.

## Geser (Tangan) & kelancaran (0.7.5)

- **Geser memegang titik:** titik benda/lantai yang diklik saat mulai menyeret selalu menempel di bawah
  kursor, baik dengan alat Tangan (H), Shift + tombol tengah/kanan, maupun Shift saat alat Orbit.
  Sebelumnya kecepatan geser memakai jarak ke titik pusat kamera, sehingga model bisa meloncat jauh lebih
  cepat (atau lambat) daripada mouse.
- **Kartu grafis:** Esa meminta GPU yang kuat dan tetap memakai kartu grafis walau driver-nya masuk daftar
  blokir Chromium. *Bantuan › Tentang Esa* menampilkan kartu grafis yang dipakai; bila tertulis peringatan
  "digambar oleh prosesor", perbarui driver kartu grafis.
- **Resolusi dinamis:** bila gambar lambat (< ~25 fps) saat orbit/geser/zoom, resolusi diturunkan sementara
  agar gerakan tetap mulus, lalu kembali tajam begitu berhenti.
- Seretan yang dibatalkan sistem (layar sentuh/pena) tidak lagi membuat navigasi tersangkut.

## Latar & orbit (0.7.4)

Tampilan › **Latar**: *Langit + lantai putih* (bawaan), *Langit + lantai hitam*, *Putih polos*, *Hitam polos*,
*Krem (lama)*. Pilihan tersimpan otomatis. Orbit: seret ke atas = model ikut naik seperti diputar dengan
tangan; bila terasa terbalik, centang Tampilan › *Balik arah orbit atas/bawah*.

## Menggambar seperti biasa (0.7.3)

- Garis yang memotong garis lain otomatis membuat titik di perpotongannya, dan bidang terbelah sesuai garis.
- Persegi yang menimpa atau menempel ke garis/bidang lain ikut membelah bidang (tidak bertumpuk).
- Penghapus (E) / Delete pada garis pembagi menyatukan kembali kedua bidang; garis tepi luar menghapus bidangnya.

## Grup berisi rak/komponen (0.7.1)

Blok beberapa rak/komponen (boleh bersama garis & bidang), lalu klik kanan › **Buat Grup** atau Ctrl+G.
Isinya tetap rak/komponen asli (jumlah rak & palet di Excel tetap benar), tetapi dipilih, dipindah, diputar, dan disalin bersama.
Klik 2x = masuk grup untuk memilih satu objek (klik 2x lagi = edit objek itu); Esc atau klik di luar = keluar.
**Pecah** pada grup ini hanya melepas grupnya. Klik kanan tidak lagi membatalkan pilihan yang sudah diblok.

**Ember cat** pada rak, orang, atau model impor mengganti warna bagian yang diklik (mis. balok rak, muatan);
semua salinan komponen itu ikut berubah. Bagian bawaan tanpa material diwarnai per salinan.

## Orang, lampu & impor (baru di 0.7)

**Gudang › Tambah Orang…** membuat komponen manusia low-poly bergaya Esa (tanpa wajah, tinggi nyata dalam meter):
- **Pekerja gudang** (APD lengkap: helm, rompi high-vis dengan reflektor, sepatu safety), **supervisor/engineer**,
  **safety officer**: pose berdiri, berjalan, clipboard, menunjuk, inspeksi, diskusi.
- **Staf kantor** (kemeja rapi) dan **manajer/eksekutif** (jas/blazer, dasi): pose berdiri, duduk, mengetik
  (dengan meja & laptop), tablet, bawa laptop, presentasi, berkas, menyambut.
- Pria/wanita, jumlah, pose (atau acak), variasi warna seragam, gaya **3D** atau **siluet** (selalu menghadap kamera,
  cocok untuk diagram). Banyak orang ditaruh berurutan: klik, klik, klik; Shift+Tab memutar 45°.
- **Variasikan Orang Terpilih**: acak warna (atau warna & pose) agar orang yang berdampingan tidak terlihat kembar.
- Tinggi mata tersimpan di info komponen; **Render › Kamera Setinggi Mata** memasang kamera 1,6 m mendatar.

**Gudang › Tambah Lampu…**: high-bay, panel, atau lampu tabung pada tinggi pasang tertentu; menyala saat render.

**Berkas › Impor Model 3D** (`.obj`, `.fbx`, `.glb`, `.gltf`): pilih satuan asal (otomatis ditebak) dan sumbu atas;
hasilnya jadi komponen dengan alas di lantai. Warna material ikut, tekstur gambar belum. Maksimum 200.000 segitiga.

**Garis halus**: garis lengkung pada orang/impor disembunyikan. Edit › Haluskan/Tegaskan Garis, Tampilan › Garis halus.
**Edit › Balik Bidang** dan gaya **Orientasi bidang** (sisi belakang biru) untuk memeriksa arah bidang.

## Render (baru di 0.7)

Menu **Render › Studio Render** (F9) dengan lima bagian:
1. **Persiapan scene**: jumlah bidang/objek/material, periksa orientasi bidang, hapus objek tersembunyi, bersihkan komponen tak terpakai.
2. **Cahaya & kamera**: langit + matahari (azimut, elevasi, kekuatan, bayangan), **HDRI** (`.hdr`/`.exr`, putar & kekuatan),
   lampu interior dari komponen lampu, eksposur, white balance (Kelvin), kamera layar atau **perspektif dua titik**, FOV.
3. **Kualitas**: resolusi (HD/Full HD/4K/bebas), sampel anti-alias (supersampling), ambient occlusion + denoiser.
4. **Render elements / pass**: pencahayaan, ambient occlusion, material ID, kedalaman (Z), normal.
5. **Eksekusi & finalisasi**: **Render Uji** (cepat, kecil) lalu **Render Akhir**, bloom/glare, kecerahan, kontras,
   saturasi, vinyet; simpan **PNG**, semua pass sebagai PNG terpisah, atau **EXR** (linear, tanpa grading).

Batasan: render memakai GPU (WebGL), belum ada mode CPU/path tracing dan pass refleksi. Berkas HDRI tidak disimpan di `.esa`
(hanya namanya), jadi perlu dipilih lagi setelah membuka berkas.

## Struktur kode

- `src/model.js`: mesin geometri (titik, garis, bidang, push/pull, pembelahan bidang, penggabungan bidang sebidang)
- `src/viewer.js`: tampilan 3D (Three.js), kamera, dan picking
- `src/inference.js`: snap/inferensi
- `src/tools.js`: alat dasar (pilih, garis, persegi, tarik/dorong, pindah, hapus, meteran, ukuran, cat, kamera)
- `src/tulisan.js`: tulisan 3D; bentuk huruf dari Droid Sans Bold (Apache License 2.0), dibuat oleh `tools/buat-huruf.mjs`
- `src/tools2.js`: busur, lingkaran, poligon, putar, skala, offset, teks, zoom jendela
- `src/export.js`: ekspor OBJ dan STL
- `src/app.js`: antarmuka, urungkan/ulangi, berkas, mode edit grup/komponen, gambar ukuran (SVG)
- `build/icon.ico`, `assets/logo.png`: ikon dan logo Esa
- `src/rack.js`: pembuat rak palet selektif, blok tumpuk, kolom
- `src/tata.js`: penataan rak massal & blok tumpuk di area (menghindari kolom)
- `src/gudang.js`: dialog Rak Massal, Blok Tumpuk, Grid Kolom, Mapping PP & CBM
- `src/mapping.js`: data & Excel mapping PP/CBM per bay
- `src/excel.js`: ekspor jumlah rak & posisi palet ke .xlsx (ExcelJS, offline)
- `src/menu.js`, `src/dialog.js`: baris menu dan kotak dialog
- `src/people.js`: orang prosedural & lampu
- `src/importer.js`: impor OBJ/FBX/glTF
- `src/render.js`, `src/studio.js`: mesin render dan Studio Render
- `main.cjs`, `preload.cjs`: jendela desktop Electron dan dialog berkas

## Rencana berikutnya

3. Tag (layer), Scene (pandangan tersimpan), Section Plane, Busur Pie/3 titik, Follow Me, Protraktor
4. Material buatan sendiri dari foto, impor DXF denah
5. Pustaka objek gudang: rak selektif, palet, dok, forklift
6. Lebar gang otomatis dari jarak antar-rak, dan berkas yang bisa langsung di-upload ke web cost model
