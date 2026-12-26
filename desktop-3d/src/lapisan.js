// Lapisan (tag) bawaan dan penentuan lapisan sebuah benda dari jenisnya.
export const LAPISAN_BAWAAN = [
  { id: 'umum', nama: 'Umum', warna: '#6b7078', cad: 'UMUM', aci: 7 },
  { id: 'bangunan', nama: 'Bangunan', warna: '#8b7a62', cad: 'BANGUNAN', aci: 8 },
  { id: 'rak', nama: 'Rak', warna: '#2f6fc0', cad: 'RAK', aci: 5 },
  { id: 'area', nama: 'Area Lantai', warna: '#d9a52b', cad: 'AREA-LANTAI', aci: 2 },
  { id: 'peralatan', nama: 'Peralatan', warna: '#d9822b', cad: 'PERALATAN', aci: 30 },
  { id: 'mep', nama: 'MEP & Keamanan', warna: '#c0392b', cad: 'MEP-KEAMANAN', aci: 1 },
  { id: 'anotasi', nama: 'Anotasi', warna: '#7a4fb0', cad: 'ANOTASI', aci: 6 },
  { id: 'cad', nama: 'Impor CAD', warna: '#2f9e6e', cad: 'IMPOR-CAD', aci: 3 },
];

const BANGUNAN = ['dinding', 'atap', 'lantai', 'mezzanine', 'office', 'dock', 'ramp', 'kolom'];
const MEP = ['Listrik & Pencahayaan', 'IT & Keamanan', 'Safety', 'Utilitas', 'Pendingin & Ventilasi'];

export function lapisanBawaan(meta) {
  const j = meta?.jenis;
  if (j === 'rak' || j === 'blok') return 'rak';
  if (BANGUNAN.includes(j)) return 'bangunan';
  if (['area', 'gang', 'jalur', 'arsir'].includes(j)) return 'area';
  if (j === 'tulisan') return 'anotasi';
  if (j === 'cad') return 'cad';
  if (j === 'lampu') return 'mep';
  if (j === 'orang') return 'peralatan';
  if (j === 'barang') {
    if (meta.kategori === 'Bangunan & Pintu') return 'bangunan';
    if (MEP.includes(meta.kategori)) return 'mep';
    if (meta.kategori === 'Lainnya') return 'umum';
    return 'peralatan';
  }
  return 'umum';
}

export const lapisanInstance = (root, inst) => inst.lapis || lapisanBawaan(root.defs.get(inst.defId)?.meta);
