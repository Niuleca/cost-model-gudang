#!/bin/bash
# Klik dua kali berkas ini untuk membuat installer .dmg Gudang3D.
# Tidak perlu mengetik apa pun dan tidak perlu password admin.
# Node.js diunduh sendiri ke dalam folder proyek bila belum terpasang di Mac ini.

set -u
cd "$(dirname "$0")" || exit 1

BIRU=$'\033[1;34m'; HIJAU=$'\033[1;32m'; MERAH=$'\033[1;31m'; NORMAL=$'\033[0m'
langkah() { printf '\n%s==> %s%s\n' "$BIRU" "$1" "$NORMAL"; }
gagal() {
  printf '\n%sGAGAL: %s%s\n\n' "$MERAH" "$1" "$NORMAL"
  printf 'Salin pesan di atas dan kirim ke Claude supaya bisa dibantu.\n'
  printf 'Tekan Enter untuk menutup jendela ini.\n'
  read -r _
  exit 1
}

clear
printf '%s' "$BIRU"
cat <<'JUDUL'
  ____           _                   _____ ____
 / ___|_   _  __| | __ _ _ __   __ _|___ /|  _ \
| |  _| | | |/ _` |/ _` | '_ \ / _` | |_ \| | | |
| |_| | |_| | (_| | (_| | | | | (_| |___) | |_| |
 \____|\__,_|\__,_|\__,_|_| |_|\__, |____/|____/
                               |___/
JUDUL
printf '%s\n' "$NORMAL"
printf 'Pembuat installer Gudang3D untuk macOS.\n'
printf 'Proses ini butuh internet dan sekitar 5 sampai 15 menit saat pertama kali.\n'
printf 'Jendela ini boleh ditinggal; jangan ditutup sampai selesai.\n'

# ---- 1. Node.js ----
langkah "Memeriksa Node.js"

NODE_CUKUP=0
if command -v node >/dev/null 2>&1; then
  VERSI_MAYOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
  if [ "$VERSI_MAYOR" -ge 20 ] 2>/dev/null; then
    printf 'Node.js sudah ada: %s\n' "$(node -v)"
    NODE_CUKUP=1
  else
    printf 'Node.js terpasang tapi terlalu lama (%s). Versi 20 ke atas yang dibutuhkan.\n' "$(node -v)"
  fi
else
  printf 'Node.js belum terpasang di Mac ini.\n'
fi

if [ "$NODE_CUKUP" -eq 0 ]; then
  # Node dipasang di dalam folder proyek saja, bukan ke sistem, jadi tidak butuh password
  # dan tidak mengubah apa pun di luar folder ini.
  # Versi persis dicari dari daftar resmi Node, supaya tidak patah saat versi berganti.
  NODE_VERSI=$(curl -fsSL --max-time 30 https://nodejs.org/dist/index.json 2>/dev/null \
    | tr ',' '\n' | grep -o '"version":"v22\.[0-9.]*"' | head -1 | cut -d'"' -f4)
  [ -n "$NODE_VERSI" ] || NODE_VERSI="v22.11.0"
  case "$(uname -m)" in
    arm64) NODE_ARCH="darwin-arm64" ;;
    x86_64) NODE_ARCH="darwin-x64" ;;
    *) gagal "Jenis prosesor $(uname -m) tidak dikenali." ;;
  esac
  NODE_NAMA="node-${NODE_VERSI}-${NODE_ARCH}"
  NODE_DIR="$PWD/.node/${NODE_NAMA}"

  if [ ! -x "$NODE_DIR/bin/node" ]; then
    langkah "Mengunduh Node.js ${NODE_VERSI} (${NODE_ARCH}), sekitar 40 MB"
    mkdir -p "$PWD/.node" || gagal "Tidak bisa membuat folder .node"
    curl -fL --progress-bar \
      "https://nodejs.org/dist/${NODE_VERSI}/${NODE_NAMA}.tar.gz" \
      -o "$PWD/.node/node.tar.gz" || gagal "Gagal mengunduh Node.js. Cek koneksi internet."
    tar -xzf "$PWD/.node/node.tar.gz" -C "$PWD/.node" || gagal "Gagal membuka berkas Node.js."
    rm -f "$PWD/.node/node.tar.gz"
  fi
  export PATH="$NODE_DIR/bin:$PATH"
  command -v node >/dev/null 2>&1 || gagal "Node.js tetap tidak bisa dijalankan."
  printf 'Node.js siap: %s (dipakai hanya di folder ini)\n' "$(node -v)"
fi

# ---- 2. Dependensi ----
langkah "Memasang dependensi (paling lama di tahap ini)"
npm install --no-audit --no-fund || gagal "npm install tidak berhasil."

# ---- 3. Tes ----
langkah "Menjalankan tes"
npm test || gagal "Ada tes yang tidak lulus. Installer tidak dibuat."

# ---- 4. Installer ----
ARSITEKTUR=$([ "$(uname -m)" = "arm64" ] && echo "--arm64" || echo "--x64")
langkah "Membuat installer .dmg untuk Mac ini ($(uname -m))"
npm run build || gagal "Build aplikasi tidak berhasil."
npx electron-builder --mac "$ARSITEKTUR" || gagal "Pembuatan .dmg tidak berhasil."

# ---- 5. Selesai ----
BERKAS=$(ls -t release/*.dmg 2>/dev/null | head -1)
[ -n "$BERKAS" ] || gagal "Installer .dmg tidak ditemukan di folder release."

printf '\n%s==> SELESAI%s\n\n' "$HIJAU" "$NORMAL"
printf 'Installer: %s\n\n' "$PWD/$BERKAS"
printf 'Langkah terakhir:\n'
printf '  1. Klik dua kali berkas .dmg yang barusan terbuka di Finder.\n'
printf '  2. Seret ikon Gudang3D ke folder Applications.\n'
printf '  3. Buka Applications, KLIK KANAN pada Gudang3D, pilih Open, lalu Open lagi.\n'
printf '     Langkah klik kanan ini hanya perlu sekali, karena aplikasi belum\n'
printf '     ditandatangani secara digital. Setelah itu bisa dibuka biasa.\n\n'

open -R "$BERKAS" 2>/dev/null

printf 'Tekan Enter untuk menutup jendela ini.\n'
read -r _
