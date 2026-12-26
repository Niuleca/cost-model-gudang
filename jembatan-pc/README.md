# JembatanPC v1

Berbagi mouse, keyboard, dan file antara dua komputer Windows lewat jaringan lokal.
Aplikasi ini berdiri sendiri, terpisah dari cost-model-gudang.

## Cara pakai
1. Salin `JembatanPC-v1.exe` ke PC dan laptop. Keduanya harus di WiFi/LAN yang sama.
2. Komputer kedua: pilih **Komputer KEDUA**, klik **Mulai**. Bila Windows Firewall bertanya, izinkan untuk jaringan Private.
3. Komputer utama: pilih **Komputer UTAMA**, isi IP dan kode dari komputer kedua, pilih posisinya, klik **Mulai**.
4. Geser kursor melewati tepi layar untuk pindah. **Scroll Lock** menarik kursor kembali.
5. Kirim file: tombol **Kirim file** atau seret file ke jendela. Tersimpan di `Downloads\JembatanPC`.

## Batasan v1
- Jendela "Run as administrator" di komputer kedua hanya bisa dikendalikan bila JembatanPC juga dijalankan sebagai administrator.
- Ctrl+Alt+Del dan layar kunci/UAC tidak bisa dikendalikan.
- Folder belum bisa dikirim (kompres ke ZIP dulu). Clipboard belum dibagikan.

## Keamanan
Data dienkripsi (AES-256 + HMAC-SHA256) dengan kunci dari kode sambungan. Pakai hanya di jaringan yang dipercaya.

## Build
`./build.sh` (mono-mcs).
