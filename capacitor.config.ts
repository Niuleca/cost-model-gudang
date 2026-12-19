// Pembungkus aplikasi Android (dan nanti iOS). Seluruh isi aplikasi ikut dibundel ke
// dalam APK, jadi aplikasi berjalan penuh tanpa internet.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.my.esapanghegar.gudang3d',
  appName: 'Gudang3D',
  webDir: 'dist',
  android: {
    // Buffer alfa dimatikan: tampilan 3D jadi lebih cepat dan tidak tembus ke latar.
    backgroundColor: '#11161dff',
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: '#11161dff',
    contentInset: 'always',
  },
  server: {
    // Tidak ada server: berkas dibaca langsung dari dalam aplikasi.
    androidScheme: 'https',
  },
};

export default config;
