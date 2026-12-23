// Kursor mengikuti alat: tanda bidik di titik kerja + ikon alat di sampingnya.
import { ICONS } from './icons.js';

const IKON = { place: 'component', area: 'rect' };
const TANPA_BIDIK = new Set(['orbit', 'pan']); // ikonnya sendiri yang jadi kursor

export function kursorAlat(nama) {
  const ikon = ICONS[IKON[nama] || nama];
  if (nama === 'select' || !ikon) return 'default';
  const isi = ikon.slice(ikon.indexOf('>') + 1, ikon.lastIndexOf('</svg>'));
  const lapis = (x, y, s) =>
    `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<g color="#ffffff" stroke="#ffffff" stroke-width="4.5">${isi.replace(/stroke-width="[^"]*"/g, '')}</g>` +
    `<g color="#16213a" stroke="#16213a" stroke-width="1.8">${isi}</g></g>`;
  const bidik = '<path d="M8 1v14M1 8h14" stroke="#ffffff" stroke-width="3.4"/><path d="M8 1v14M1 8h14" stroke="#16213a" stroke-width="1.3"/>';
  const bebas = TANPA_BIDIK.has(nama);
  const gambar = bebas ? lapis(4, 4, 1) : bidik + lapis(12, 12, 0.8);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${gambar}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${bebas ? '16 16' : '8 8'}, crosshair`;
}
