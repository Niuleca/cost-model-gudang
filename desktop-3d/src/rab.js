// RAB, perkiraan listrik, dan kebutuhan WiFi/CCTV/keselamatan dari isi model.
import { KATEGORI } from './katalog.js';

// satu baris per jenis benda (definisi) yang ada di model
export function daftarBarang(root) {
  const qty = new Map();
  for (const i of root.instances.values()) qty.set(i.defId, (qty.get(i.defId) || 0) + 1);
  const out = [];
  for (const [defId, n] of qty) {
    const d = root.defs.get(defId);
    if (!d) continue;
    const m = d.meta || {};
    if (m.jenis === 'kolom' || m.jenis === 'blok' || m.jenis === 'tulisan') continue;
    if ((m.jenis === 'orang' || d.type === 'group') && !(m.harga > 0)) continue;
    const kategori = m.jenis === 'rak' ? 'Racking' : m.kategori || (m.jenis === 'lampu' ? 'Listrik & Pencahayaan' : m.jenis === 'orang' ? 'Orang' : 'Lainnya');
    const lampuLama = m.jenis === 'lampu' && m.watt === undefined;
    out.push({
      defId, nama: d.name, kategori, qty: n, satuan: m.jenis === 'rak' ? 'rak' : 'unit',
      harga: m.harga > 0 ? m.harga : 0, link: m.link || '',
      watt: lampuLama ? Math.round((m.lumen || 0) / 135) : m.watt || 0,
      jam: lampuLama ? 10 : m.jam || 0,
      rab: m.rab !== false, barang: m.barang || (m.jenis === 'lampu' ? 'lampu-' + m.tipe : ''),
    });
  }
  const urut = (k) => (KATEGORI.indexOf(k) + 1) || 99;
  return out.sort((a, b) => urut(a.kategori) - urut(b.kategori) || a.nama.localeCompare(b.nama));
}

// jumlah palet untuk mengisi penuh rak & blok, dipisah menurut jenis dan ukurannya
export function kebutuhanPalet(root) {
  const peta = new Map();
  for (const i of root.instances.values()) {
    const m = root.defs.get(i.defId)?.meta;
    if (!(m?.posisiPalet > 0)) continue;
    const mm = (v) => Math.round(v * 1000).toLocaleString('id-ID');
    const jenis = m.jenisPalet === 'plastik' ? 'plastik' : 'kayu';
    const ukuran = m.paletP && m.paletL ? `${mm(m.paletP)}×${mm(m.paletL)}${m.tebalPalet ? '×' + mm(m.tebalPalet) : ''} mm` : '';
    const k = jenis + ukuran;
    if (!peta.has(k)) peta.set(k, { jenis, ukuran, qty: 0 });
    peta.get(k).qty += m.posisiPalet;
  }
  return [...peta.values()];
}

export function totalRab(rows) {
  return rows.filter((r) => r.rab).reduce((s, r) => s + r.qty * r.harga, 0);
}

// asumsi perkiraan (bisa diubah di Excel; rumusnya ikut menghitung)
export const ASUMSI = {
  tarif: 1115, // Rp per kWh
  hari: 26, // hari kerja per bulan
  faktorPakai: 0.7, // tidak semua beban menyala bersamaan
  cosPhi: 0.85,
  luasPerAp: 400, // m² per access point (gudang berak)
  luasPerCctv: 300, // m² per kamera area
  luasPerApar: 200, // m² per APAR
  lux: 200,
  lumenLampu: 20000,
  faktorCahaya: 0.48, // faktor utilisasi × pemeliharaan
};

// Perkiraan kebutuhan. luas = luas lantai (m²); dipasang = jumlah yang sudah ada di layout.
export function kebutuhan(root, luas, asumsi = ASUMSI) {
  const rows = daftarBarang(root);
  const jml = (...ids) => rows.filter((r) => ids.includes(r.barang)).reduce((s, r) => s + r.qty, 0);
  const pintu = jml('gate-gudang', 'pintu-darurat', 'pintu');
  const a = asumsi;
  const item = [
    { nama: 'WiFi access point', perlu: luas > 0 ? Math.max(1, Math.ceil(luas / a.luasPerAp)) : 0, ada: jml('wifi'), dasar: `1 per ${a.luasPerAp} m²` },
    { nama: 'CCTV', perlu: luas > 0 ? Math.ceil(luas / a.luasPerCctv) + pintu : pintu, ada: jml('cctv', 'cctv-dome'), dasar: `1 per ${a.luasPerCctv} m² + 1 per pintu/gate (${pintu})` },
    { nama: 'APAR', perlu: luas > 0 ? Math.max(2, Math.ceil(luas / a.luasPerApar)) : 0, ada: jml('apar'), dasar: `1 per ${a.luasPerApar} m², minimal 2` },
    { nama: 'Lampu high-bay', perlu: luas > 0 ? Math.ceil((a.lux * luas) / (a.lumenLampu * a.faktorCahaya)) : 0, ada: jml('lampu-highbay'), dasar: `${a.lux} lux, lampu ${a.lumenLampu.toLocaleString('id-ID')} lm` },
  ];
  const terpasang = rows.reduce((s, r) => s + r.qty * r.watt, 0) / 1000;
  const kwhHari = rows.reduce((s, r) => s + r.qty * r.watt * r.jam, 0) / 1000;
  return {
    luas, item,
    listrik: { kwTerpasang: terpasang, kwhHari, kwhBulan: kwhHari * a.hari, biayaBulan: kwhHari * a.hari * a.tarif, kva: (terpasang * a.faktorPakai) / a.cosPhi },
  };
}

// ---------- lembar Excel ----------
export function lembarRab(wb, root, { judul, lantai, ringkas, barisRingkas, gaya }) {
  const { title, header, fill, thin, NAVY, PEACH, PEACH_SOFT, LANTAI } = gaya;
  const rows = daftarBarang(root);
  const rab = rows.filter((r) => r.rab);
  for (const p of kebutuhanPalet(root)) rab.push({ nama: `Palet ${p.jenis} ${p.ukuran} (sesuai kapasitas penuh rak + blok)`, kategori: 'Racking', qty: p.qty, satuan: 'palet', harga: 0, link: '' });
  const urut = (k) => (KATEGORI.indexOf(k) + 1) || 99;
  rab.sort((a, b) => urut(a.kategori) - urut(b.kategori));

  const kuning = fill('FFFFF2B3');
  const kepala = (ws, baris, kol) => {
    kol.forEach(([h, w], i) => {
      ws.getColumn(i + 1).width = w;
      header(ws.getCell(baris, i + 1)).value = h;
    });
    ws.getRow(baris).height = 30;
  };
  const sel = (ws, r, c, v, fmt) => {
    const x = ws.getCell(r, c);
    x.value = v;
    if (fmt) x.numFmt = fmt;
    x.border = thin();
    return x;
  };
  const tebal = (ws, r, n) => {
    for (let c = 1; c <= n; c++) {
      const x = ws.getCell(r, c);
      x.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      x.fill = fill(NAVY);
    }
  };

  // ----- RAB per kategori -----
  const ws = wb.addWorksheet('RAB', { properties: { tabColor: { argb: PEACH } }, views: [{ state: 'frozen', ySplit: 3 }] });
  const kol = [['No', 6], ['Kategori', 24], ['Uraian', 56], ['Jumlah', 10], ['Satuan', 8], ['Harga satuan (Rp)', 18], ['Total (Rp)', 20], ['Link pembelian', 50]];
  title(ws, 'RAB', `${judul} · isi kolom kuning bila harga belum ada`, kol.length);
  kepala(ws, 3, kol);
  let r = 4;
  let no = 1;
  const subtotal = [];
  for (const kat of [...new Set(rab.map((x) => x.kategori))]) {
    const isi = rab.filter((x) => x.kategori === kat);
    const r0 = r;
    for (const x of isi) {
      sel(ws, r, 1, no++, '0');
      sel(ws, r, 2, kat);
      sel(ws, r, 3, x.nama);
      sel(ws, r, 4, x.qty, '#,##0');
      sel(ws, r, 5, x.satuan);
      const h = sel(ws, r, 6, x.harga || null, '#,##0');
      if (!x.harga) h.fill = kuning;
      sel(ws, r, 7, { formula: `D${r}*F${r}`, result: x.qty * x.harga }, '#,##0');
      const l = sel(ws, r, 8, /^https?:\/\//i.test(x.link) ? { text: x.link, hyperlink: x.link } : x.link || '');
      if (x.link) l.font = { color: { argb: 'FF1F5FA8' }, underline: true };
      r++;
    }
    const total = isi.reduce((s, x) => s + x.qty * x.harga, 0);
    sel(ws, r, 3, `Subtotal ${kat}`);
    sel(ws, r, 7, { formula: `SUM(G${r0}:G${r - 1})`, result: total }, '#,##0');
    for (let c = 1; c <= kol.length; c++) {
      ws.getCell(r, c).font = { bold: true };
      ws.getCell(r, c).fill = fill(PEACH_SOFT);
    }
    subtotal.push({ kat, sel: `G${r}`, total });
    r++;
  }
  const grand = subtotal.reduce((s, x) => s + x.total, 0);
  sel(ws, r, 3, 'TOTAL RAB');
  sel(ws, r, 7, subtotal.length ? { formula: subtotal.map((x) => x.sel).join('+'), result: grand } : 0, '#,##0');
  tebal(ws, r, kol.length);
  const totalRef = `'RAB'!$G$${r}`;

  // ----- Listrik -----
  const a = ASUMSI;
  const k = kebutuhan(root, lantai);
  const li = wb.addWorksheet('Listrik', { properties: { tabColor: { argb: NAVY } } });
  title(li, 'Perkiraan Listrik', 'kolom kuning boleh diubah', 7);
  [['Tarif (Rp/kWh)', a.tarif], ['Hari kerja per bulan', a.hari], ['Faktor pemakaian serentak', a.faktorPakai], ['Cos phi', a.cosPhi]].forEach(([n, v], i) => {
    li.getCell(3 + i, 1).value = n;
    const c = li.getCell(3 + i, 2);
    c.value = v;
    c.fill = kuning;
  });
  const lk = [['Peralatan', 56], ['Jumlah', 10], ['Watt per unit', 14], ['Jam per hari', 13], ['kW terpasang', 14], ['kWh per hari', 14], ['kWh per bulan', 15]];
  kepala(li, 8, lk);
  const pakai = rows.filter((x) => x.watt > 0);
  let q = 9;
  for (const x of pakai) {
    sel(li, q, 1, x.nama);
    sel(li, q, 2, x.qty, '0');
    sel(li, q, 3, x.watt, '#,##0').fill = kuning;
    sel(li, q, 4, x.jam, '0.0').fill = kuning;
    sel(li, q, 5, { formula: `B${q}*C${q}/1000`, result: (x.qty * x.watt) / 1000 }, '#,##0.00');
    sel(li, q, 6, { formula: `E${q}*D${q}`, result: (x.qty * x.watt * x.jam) / 1000 }, '#,##0.00');
    sel(li, q, 7, { formula: `F${q}*$B$4`, result: (x.qty * x.watt * x.jam * a.hari) / 1000 }, '#,##0');
    q++;
  }
  const akhir = Math.max(q - 1, 9);
  sel(li, q, 1, 'TOTAL');
  sel(li, q, 5, { formula: `SUM(E9:E${akhir})`, result: k.listrik.kwTerpasang }, '#,##0.00');
  sel(li, q, 6, { formula: `SUM(F9:F${akhir})`, result: k.listrik.kwhHari }, '#,##0.00');
  sel(li, q, 7, { formula: `SUM(G9:G${akhir})`, result: k.listrik.kwhBulan }, '#,##0');
  tebal(li, q, 7);
  sel(li, q + 2, 1, 'Perkiraan biaya listrik per bulan (Rp)');
  sel(li, q + 2, 2, { formula: `G${q}*B3`, result: Math.round(k.listrik.biayaBulan) }, '#,##0').fill = fill(PEACH_SOFT);
  sel(li, q + 3, 1, 'Perkiraan daya tersambung (kVA)');
  sel(li, q + 3, 2, { formula: `E${q}*B5/B6`, result: k.listrik.kva }, '#,##0.0').fill = fill(PEACH_SOFT);
  li.getCell(q + 5, 1).value = 'Perkiraan awal untuk RAB, bukan perhitungan instalasi. Daya kabel, MCB, dan panel tetap dihitung oleh instalatir listrik.';
  li.getCell(q + 5, 1).font = { italic: true, size: 9 };

  // ----- WiFi, CCTV & keselamatan -----
  const kb = wb.addWorksheet('Kebutuhan', { properties: { tabColor: { argb: NAVY } } });
  title(kb, 'Kebutuhan WiFi, CCTV, APAR & Lampu', 'perkiraan dari luas lantai', 5);
  kb.getCell('A3').value = 'Luas lantai (m²)';
  kb.getCell('B3').value = Math.round(lantai * 100) / 100;
  kb.getCell('B3').fill = kuning;
  kb.getCell('B3').numFmt = '#,##0.00';
  kepala(kb, 5, [['Perlengkapan', 28], ['Perkiraan perlu', 16], ['Sudah di layout', 16], ['Kurang', 10], ['Dasar perhitungan', 56]]);
  const pintu = rows.filter((x) => ['gate-gudang', 'pintu-darurat', 'pintu'].includes(x.barang)).reduce((s, x) => s + x.qty, 0);
  const rumus = [
    `IF(B3>0,MAX(1,ROUNDUP(B3/${a.luasPerAp},0)),0)`,
    `IF(B3>0,ROUNDUP(B3/${a.luasPerCctv},0),0)+${pintu}`,
    `IF(B3>0,MAX(2,ROUNDUP(B3/${a.luasPerApar},0)),0)`,
    `IF(B3>0,ROUNDUP(${a.lux}*B3/(${a.lumenLampu}*${a.faktorCahaya}),0),0)`,
  ];
  k.item.forEach((x, i) => {
    const n = 6 + i;
    sel(kb, n, 1, x.nama);
    sel(kb, n, 2, { formula: rumus[i], result: x.perlu }, '0');
    sel(kb, n, 3, x.ada, '0');
    sel(kb, n, 4, { formula: `MAX(0,B${n}-C${n})`, result: Math.max(0, x.perlu - x.ada) }, '0');
    sel(kb, n, 5, x.dasar);
  });
  kb.getCell('A11').value = 'Angka ini patokan awal. Titik WiFi perlu survei sinyal; CCTV, APAR, dan lampu mengikuti desain serta aturan setempat.';
  kb.getCell('A11').font = { italic: true, size: 9 };
  for (let i = 0; i < pakai.length; i++) li.getRow(9 + i).fill = i % 2 ? fill(LANTAI) : undefined;

  // ----- ringkasan -----
  let n = barisRingkas;
  const baris = (label, value, unit, fmt = '#,##0') => {
    ringkas.getCell(n, 2).value = label;
    ringkas.getCell(n, 3).value = value;
    ringkas.getCell(n, 3).numFmt = fmt;
    ringkas.getCell(n, 4).value = unit;
    n++;
  };
  ringkas.getCell(n, 2).value = 'RAB & utilitas';
  ringkas.getCell(n, 2).font = { bold: true, color: { argb: NAVY } };
  n++;
  baris('Total RAB (lihat lembar RAB)', { formula: totalRef, result: grand }, 'Rp');
  baris('Daya terpasang', Math.round(k.listrik.kwTerpasang * 100) / 100, 'kW', '#,##0.00');
  baris('Perkiraan biaya listrik per bulan', Math.round(k.listrik.biayaBulan), 'Rp');
}
