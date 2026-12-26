# JembatanPC v2

Berbagi mouse, keyboard, clipboard teks, dan file antara dua komputer Windows lewat jaringan lokal.
Aplikasi ini berdiri sendiri, terpisah dari cost-model-gudang.

## Cara pakai
1. Salin `JembatanPC-v2.exe` ke PC dan laptop. Keduanya harus di WiFi/LAN yang sama.
2. Komputer kedua: pilih **Komputer KEDUA**, klik **Mulai**. Bila Windows Firewall bertanya, izinkan untuk jaringan Private.
3. Komputer utama: pilih **Komputer UTAMA**, isi IP dan kode dari komputer kedua, pilih posisinya, klik **Mulai**.
4. Geser kursor melewati tepi layar untuk pindah. **Scroll Lock** menarik kursor kembali.
5. Kirim file: tombol **Kirim file** atau seret file ke jendela. Tersimpan di `Downloads\JembatanPC`.

6. Ambil file: **Lihat file komputer lain**, pilih file, klik **Ambil file**. Yang terlihat hanya folder yang dibagikan komputer itu (awalnya Documents, bisa diganti).
7. Clipboard: copy teks di satu komputer, paste di komputer lain.

Kedua komputer harus memakai versi yang sama.

## Batasan v2
- Jendela "Run as administrator" di komputer kedua hanya bisa dikendalikan bila JembatanPC juga dijalankan sebagai administrator.
- Ctrl+Alt+Del dan layar kunci/UAC tidak bisa dikendalikan.
- Folder belum bisa dikirim (kompres ke ZIP dulu). Clipboard hanya teks (maks. 60 KB). File diambil sebagai salinan, bukan diedit langsung di komputer asalnya.

## Keamanan
Data dienkripsi (AES-256 + HMAC-SHA256) dengan kunci dari kode sambungan. Pakai hanya di jaringan yang dipercaya.

## Build
`./build.sh` (mono-mcs).
