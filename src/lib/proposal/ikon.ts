'use client';
// Ikon garis sederhana (24×24) untuk slide proposal — dirender ke PNG di browser supaya tampil sama di semua PowerPoint.
const P: Record<string, string> = {
  gudang: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-7h10v7"/><path d="M7 17.5h10"/>',
  palet: '<path d="M3 15h18v3H3z"/><path d="M5 18v2M12 18v2M19 18v2"/><path d="M5 9h6v6H5z"/><path d="M13 5h6v10h-6z"/>',
  orang: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.6 14.2c3 .4 5.4 2.8 5.4 5.8"/>',
  forklift: '<path d="M2 17h10V9H7l-2.5 4H2z"/><path d="M12 17V4"/><path d="M12 14h7M12 10h5"/><path d="M19 4v13h3"/><circle cx="5" cy="19" r="1.7"/><circle cx="10" cy="19" r="1.7"/>',
  truk: '<path d="M2 6h11v10H2z"/><path d="M13 9h4.5l3.5 3.5V16h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h3v3H8z"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  grafik: '<path d="M4 20V4M4 20h16"/><path d="M8.5 16v-4M12.5 16V8M16.5 16v-6"/>',
  kotak: '<path d="M3 7.5 12 3l9 4.5-9 4.5z"/><path d="M3 7.5v9L12 21l9-4.5v-9"/><path d="M12 12v9"/>',
  tameng: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  layer: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  harga: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  cek: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  panah: '<path d="M4 12h15"/><path d="M14 7l5 5-5 5"/>',
  tinggi: '<path d="M12 3v18"/><path d="M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  dok: '<path d="M3 10h18v10H3z"/><path d="M3 10l3-5h12l3 5"/><path d="M8 20v-6h8v6"/>',
  dokumen: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  rak: '<path d="M4 3v18M20 3v18"/><path d="M4 8h16M4 14h16M4 20h16"/><path d="M7 5h4v3H7zM13 11h4v3h-4zM7 17h4v3H7z"/>',
  sinyal: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8 15.5a6 6 0 0 1 8 0"/><circle cx="12" cy="19" r="1.2"/><path d="M2 9.5a14 14 0 0 1 20 0"/>',
  bintang: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  rapat: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M7 20c0-2.8 2.2-5 5-5s5 2.2 5 5"/><path d="M1.5 18c0-2 1.6-3.6 3.5-3.6M22.5 18c0-2-1.6-3.6-3.5-3.6"/>',
};
export type NamaIkon = keyof typeof P;

const cache = new Map<string, string>();
/** PNG dataURL (tanpa awalan "data:") untuk satu ikon & warna; null bila tidak di browser. */
export async function ikonPng(nama: string, warna: string, px = 128): Promise<string | null> {
  if (typeof document === 'undefined' || !P[nama]) return null;
  const k = `${nama}|${warna}|${px}`;
  if (cache.has(k)) return cache.get(k)!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${px}" height="${px}" fill="none" stroke="#${warna}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[nama]}</svg>`;
  const img = new Image();
  await new Promise<void>((ok, gagal) => { img.onload = () => ok(); img.onerror = () => gagal(new Error('ikon')); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  c.getContext('2d')!.drawImage(img, 0, 0, px, px);
  const url = c.toDataURL('image/png').replace(/^data:/, '');
  cache.set(k, url);
  return url;
}

/** Siapkan semua ikon dalam beberapa warna sekaligus (dipakai sinkron saat menyusun slide). */
export async function siapkanIkon(warna: string[]) {
  const peta = new Map<string, string>();
  for (const n of Object.keys(P)) for (const w of warna) { const u = await ikonPng(n, w); if (u) peta.set(`${n}|${w}`, u); }
  return peta;
}
