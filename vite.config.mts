import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// CSP hanya disisipkan pada build produksi (mode dev butuh skrip inline untuk HMR).
const csp = {
  name: 'gudang3d-csp',
  apply: 'build' as const,
  transformIndexHtml(html: string): string {
    // Di Android/iOS, Capacitor menyajikan halaman dari https://localhost dan
    // menghubungi lapisan asli lewat skema capacitor://. Tanpa kedua asal ini
    // disebutkan, jembatan Capacitor diblokir dan fitur simpan berkas mati.
    const capacitor = 'https://localhost capacitor://localhost';
    const policy = [
      `default-src 'self' ${capacitor}`,
      `script-src 'self' ${capacitor}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${capacitor}`,
      "object-src 'none'",
      "base-uri 'none'",
    ].join('; ');
    return html.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`);
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
