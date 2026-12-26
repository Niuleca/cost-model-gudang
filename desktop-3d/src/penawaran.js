// Simulasi kebutuhan alat angkut dari jarak di layout, dan lembar penawaran (Excel).
// Semua tarif diisi pengguna; tidak ada harga bawaan.
import ExcelJS from 'exceljs';

export const SIMULASI_AWAL = {
  masuk: 100, // palet masuk per hari
  keluar: 100, // palet keluar per hari
  puncak: 1.3, // faktor puncak
  jam: 8, // jam kerja per shift
  shift: 1,
  efisiensi: 0.85,
  kecepatan: 1.8, // m/s rata-rata reach truck
  angkat: 0.3, // m/s angkat/turun garpu
  tangani: 90, // detik ambil + taruh per siklus
  paletPerTruk: 20,
  menitPerTruk: 45, // waktu satu truk di dock
};

// jarak rata-rata (Manhattan) dari dock ke posisi palet, dan tinggi level rata-rata
export function jarakLayout(root) {
  const dock = [];
  const rak = [];
  for (const inst of root.instances.values()) {
    const m = root.defs.get(inst.defId)?.meta;
    if (!m) continue;
    const b = m.jenis === 'dock' || m.jenis === 'rak' || m.jenis === 'blok' ? root.instanceBounds(inst.id) : null;
    if (!b) continue;
    const c = { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 };
    if (m.jenis === 'dock') dock.push(c);
    else {
      const e = m.elevasi || [];
      const tinggi = e.length ? e.reduce((s, z) => s + z, 0) / (e.length + (m.lantaiDasar ? 1 : 0)) : 1;
      rak.push({ ...c, pp: m.posisiPalet || 0, tinggi, y0: b.min.y });
    }
  }
  const pp = rak.reduce((s, r) => s + r.pp, 0);
  if (!pp) return { pp: 0, jarak: 40, tinggi: 3, dock: dock.length, perkiraan: true };
  // tanpa dock: dianggap bongkar muat di sisi depan (Y terkecil)
  const titik = dock.length ? dock : [{ x: rak.reduce((s, r) => s + r.x, 0) / rak.length, y: Math.min(...rak.map((r) => r.y0)) - 10 }];
  let jarak = 0;
  let tinggi = 0;
  for (const r of rak) {
    const d = titik.reduce((s, t) => s + Math.abs(r.x - t.x) + Math.abs(r.y - t.y), 0) / titik.length;
    jarak += d * r.pp;
    tinggi += r.tinggi * r.pp;
  }
  return { pp, jarak: jarak / pp, tinggi: tinggi / pp, dock: dock.length, perkiraan: !dock.length };
}

export function simulasi(layout, isian = {}) {
  const v = { ...SIMULASI_AWAL, ...isian };
  const siklus = (2 * layout.jarak) / v.kecepatan + (2 * layout.tinggi) / v.angkat + v.tangani;
  const ppJam = (3600 / siklus) * v.efisiensi;
  const palet = (v.masuk + v.keluar) * v.puncak;
  const jamHari = v.jam * v.shift;
  const reach = palet > 0 ? Math.max(1, Math.ceil(palet / (ppJam * jamHari))) : 0;
  const truk = palet / Math.max(1, v.paletPerTruk);
  const dockPerlu = palet > 0 ? Math.max(1, Math.ceil((truk * v.menitPerTruk) / 60 / jamHari)) : 0;
  return { siklus, ppJam, palet, reach, truk, dockPerlu };
}

export const TARIF_AWAL = { pelanggan: '', bulan: 36, pp: 0, simpan: 0, masuk: 0, keluar: 0, volMasuk: 3000, volKeluar: 3000, tetap: 0, ppn: 11 };

// ringkasan penawaran per bulan
export function hitungPenawaran(t) {
  const baris = [
    { nama: 'Sewa simpan (storage)', qty: t.pp, satuan: 'posisi palet / bulan', tarif: t.simpan },
    { nama: 'Handling masuk (inbound)', qty: t.volMasuk, satuan: 'palet / bulan', tarif: t.masuk },
    { nama: 'Handling keluar (outbound)', qty: t.volKeluar, satuan: 'palet / bulan', tarif: t.keluar },
    { nama: 'Biaya tetap lain', qty: 1, satuan: 'bulan', tarif: t.tetap },
  ];
  const bulanan = baris.reduce((s, b) => s + b.qty * b.tarif, 0);
  const ppn = (bulanan * t.ppn) / 100;
  return { baris, bulanan, ppn, total: bulanan + ppn, kontrak: (bulanan + ppn) * t.bulan };
}

export async function lembarPenawaran(t, { judul, cbmPerPP = 0 }) {
  const h = hitungPenawaran(t);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Penawaran', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToHeight: 0 } });
  ws.columns = [{ width: 34 }, { width: 14 }, { width: 24 }, { width: 18 }, { width: 20 }];
  const font = (c, extra = {}) => (c.font = { name: 'Arial', size: 10, ...extra });
  const tulis = (alamat, nilai, extra, format) => {
    const c = ws.getCell(alamat);
    c.value = nilai;
    font(c, extra);
    if (format) c.numFmt = format;
    return c;
  };
  const biru = { color: { argb: 'FF0000FF' } };
  const tebal = { bold: true };
  const rp = '"Rp" #,##0;("Rp" #,##0);-';
  tulis('A1', 'PENAWARAN JASA PERGUDANGAN', { bold: true, size: 14 });
  tulis('A2', `Kepada: ${t.pelanggan || '(isi nama pelanggan)'}`);
  tulis('A3', `Layout: ${judul}`);
  tulis('A4', `Tanggal: ${new Date().toLocaleDateString('id-ID')}`);
  tulis('A6', 'Masa kontrak (bulan)', tebal);
  tulis('B6', t.bulan, biru, '0');
  tulis('A7', 'PPN (%)', tebal);
  tulis('B7', t.ppn / 100, biru, '0%');
  if (cbmPerPP > 0) {
    tulis('A8', 'CBM per posisi palet', tebal);
    tulis('B8', cbmPerPP, biru, '0.00');
    tulis('C8', 'Kapasitas CBM:');
    tulis('D8', { formula: 'B11*B8', result: t.pp * cbmPerPP }, {}, '#,##0');
  }
  ['Komponen', 'Jumlah', 'Satuan', 'Tarif (Rp)', 'Per bulan (Rp)'].forEach((v, i) => {
    const c = ws.getCell(10, i + 1);
    c.value = v;
    font(c, { bold: true, color: { argb: 'FFFFFFFF' } });
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D7874' } };
  });
  h.baris.forEach((b, i) => {
    const r = 11 + i;
    tulis(`A${r}`, b.nama);
    tulis(`B${r}`, b.qty, biru, '#,##0');
    tulis(`C${r}`, b.satuan);
    tulis(`D${r}`, b.tarif, biru, rp);
    tulis(`E${r}`, { formula: `B${r}*D${r}`, result: b.qty * b.tarif }, {}, rp);
  });
  tulis('A15', 'Subtotal per bulan', tebal);
  tulis('E15', { formula: 'SUM(E11:E14)', result: h.bulanan }, tebal, rp);
  tulis('A16', 'PPN');
  tulis('E16', { formula: 'E15*B7', result: h.ppn }, {}, rp);
  tulis('A17', 'Total per bulan', tebal);
  tulis('E17', { formula: 'E15+E16', result: h.total }, tebal, rp);
  tulis('A18', 'Total selama kontrak', tebal);
  tulis('E18', { formula: 'E17*B6', result: h.kontrak }, tebal, rp);
  tulis('A20', 'Angka biru bisa diubah. Tarif diisi sendiri oleh penyusun penawaran.', { italic: true, color: { argb: 'FF666666' } });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
