// Tema warna export Excel — mengikuti pilihan tema di header (Umum / Leca / LX Pantos).
// Dipasang sekali sebelum workbook disusun; semua sheet membaca warna dari objek C (exportRumus).
import { C } from '@/lib/exportRumus';

export type TemaExcel = 'umum' | 'leca' | 'lx';

const DASAR = { ...C };
type Warna = Partial<typeof C>;

const TEMA: Record<TemaExcel, Warna> = {
  umum: {},
  leca: {
    BANNER: 'FF141414', BANNER_INK: 'FFFFFFFF', BANNER_TAG: 'FFF26B1D', BANNER_SUB: 'FFBDB5AE', BANNER_GARIS: 'FFF26B1D',
    AKSEN: 'FFF26B1D', KPI: 'FFFFF2E8', HDR_RUMUS: 'FFF3E3D6', HDR_INPUT: 'FFF7EFE8', HASIL: 'FFEDE4DC',
    MENU_ON: 'FFF26B1D', MENU_ON_INK: 'FFFFFFFF', MENU_OFF: 'FFF3E3D6', MENU_OFF_INK: 'FF141414',
    TAB_UTAMA: 'FF141414', TAB_HASIL: 'FFF26B1D', BAR: 'FFF26B1D', MUTED: 'FF6B625C',
  },
  lx: {
    BANNER: 'FFEBE5E5', BANNER_INK: 'FFB93946', BANNER_TAG: 'FFAA2D2A', BANNER_SUB: 'FF756762', BANNER_GARIS: 'FF753146',
    AKSEN: 'FFAA2D2A', KPI: 'FFF8F3F3', HDR_RUMUS: 'FFD8CECC', HDR_INPUT: 'FFEBE5E5', HASIL: 'FFE9E1E0', INK: 'FF2B2322', MUTED: 'FF756762',
    MENU_ON: 'FFAA2D2A', MENU_ON_INK: 'FFFFFFFF', MENU_OFF: 'FFF5F1F1', MENU_OFF_INK: 'FF753146',
    TAB_UTAMA: 'FFAA2D2A', TAB_HASIL: 'FF982B2F', BAR: 'FFAA2D2A',
  },
};

/** Palet seri grafik (sama dengan grafik di web per tema). */
export const PALET_GRAFIK_EXCEL: Record<TemaExcel, string[]> = {
  umum: ['2A78D6', 'EB6834', '1BAF7A', 'EDA100', 'E87BA4', '008300', '6250D6', 'E34948'],
  leca: ['F26B1D', '2F2F2F', 'F7B27A', '8A3B12', '9C8F86', 'C4520F', '5A5A5A', 'E3C2A6'],
  lx: ['AA2D2A', '8C7C76', 'E0A19C', '3D3533', 'D8CECC', '753146', 'D8706A', '5C4A46'],
};

export interface LogoExcel { buffer: ArrayBuffer; lebar: number; tinggi: number }
export const temaExcel: { tema: TemaExcel; logo: LogoExcel | null } = { tema: 'umum', logo: null };

/** Tema aktif dari halaman (atribut data-tema di <html>). */
export function temaDariHalaman(): TemaExcel {
  if (typeof document === 'undefined') return 'umum';
  const t = document.documentElement.getAttribute('data-tema');
  return t === 'leca' || t === 'lx' ? t : 'umum';
}

/** Pasang warna tema ke objek C (dikembalikan ke dasar dulu supaya tidak bercampur dengan export sebelumnya). */
export async function pasangTemaExcel(tema: TemaExcel = temaDariHalaman()) {
  Object.assign(C, DASAR, TEMA[tema]);
  temaExcel.tema = tema;
  temaExcel.logo = null;
  if (tema === 'lx' && typeof fetch !== 'undefined') {
    try {
      const r = await fetch(typeof window !== 'undefined' ? '/brand/lx-pantos-logo.png' : 'http://lokal/brand/lx-pantos-logo.png');
      if (r.ok) temaExcel.logo = { buffer: await r.arrayBuffer(), lebar: 1302, tinggi: 235 };
    } catch { /* tanpa logo → teks "LX Pantos" */ }
  }
}
