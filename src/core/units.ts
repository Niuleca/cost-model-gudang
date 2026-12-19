// Satuan dasar aplikasi: milimeter. Sumbu: X-Y = lantai, Z = tinggi.

const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

/**
 * Membaca ukuran ketikan pengguna menjadi milimeter.
 * Titik dan koma sama-sama dianggap pemisah desimal ("1,2m" = "1.2m").
 * Angka tanpa satuan dianggap milimeter. Satuan yang dikenal: mm, cm, m.
 * Mengembalikan null bila tidak valid.
 */
export function parseLength(input: string): number | null {
  const s = input.trim().toLowerCase().replace(',', '.');
  const m = /^(-?(?:\d+\.?\d*|\.\d+))\s*(mm|cm|m)?$/.exec(s);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return null;
  switch (m[2]) {
    case 'm':
      return value * 1000;
    case 'cm':
      return value * 10;
    default:
      return value;
  }
}

/** "12,5 m" untuk >= 1 m, selain itu "850 mm". */
export function formatLength(mm: number): string {
  if (!Number.isFinite(mm)) return '-';
  return Math.abs(mm) >= 1000 ? `${nf2.format(mm / 1000)} m` : `${nf0.format(mm)} mm`;
}

export function formatMeters(mm: number): string {
  return `${nf2.format(mm / 1000)} m`;
}

export function formatAreaM2(mm2: number): string {
  return `${nf1.format(mm2 / 1_000_000)} m²`;
}

/** Volume dari luas alas (mm²) dan tinggi (mm). */
export function formatVolumeM3(areaMm2: number, heightMm: number): string {
  return `${nf1.format((areaMm2 * heightMm) / 1_000_000_000)} m³`;
}

export function formatInt(n: number): string {
  return nf0.format(n);
}

export function formatPercent(ratio: number): string {
  return `${nf1.format(ratio * 100)}%`;
}

export const mm2ToM2 = (mm2: number): number => mm2 / 1_000_000;
