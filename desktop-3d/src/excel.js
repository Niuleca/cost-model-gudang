// Ekspor jumlah rak & posisi palet ke Excel (.xlsx), sepenuhnya offline.
// Sheet: Ringkasan (total + isian untuk cost model), Daftar Rak (satu baris per rak), Per Jenis, Denah (gambar).
import ExcelJS from 'exceljs';
import { lembarRab } from './rab.js';

const NAVY = 'FF1D2436';
const PEACH = 'FFF29466';
const PEACH_SOFT = 'FFFCE3D5';
const GRID = 'FFD9D4C7';
const LANTAI = 'FFF6F2E8';

// ---------- data rak dari model ----------
export function rackReport(root) {
  const racks = [];
  for (const inst of root.instances.values()) {
    const d = root.defs.get(inst.defId);
    const m = d && d.meta;
    if (!m || m.jenis !== 'rak') continue;
    const b = root.instanceBounds(inst.id);
    const e = inst.m; // Matrix4 kolom-utama: e[0]=cos, e[1]=sin
    let arah = Math.round((Math.atan2(e[1], e[0]) * 180) / Math.PI);
    if (arah < 0) arah += 360;
    const tingkat = m.level + (m.lantaiDasar ? 1 : 0);
    racks.push({
      instanceId: inst.id,
      defId: d.id,
      nama: d.name,
      bay: m.bay,
      panjangBay: m.panjangBay,
      pitch: +(m.panjangBay + 0.09).toFixed(3),
      panjangTotal: m.panjangTotal,
      kedalaman: m.kedalaman,
      tinggi: m.tinggi,
      level: m.level,
      lantaiDasar: !!m.lantaiDasar,
      tingkat,
      paletPerBay: m.paletPerBay,
      posisiPalet: m.posisiPalet,
      hilang: m.posisiHilang || 0,
      underpass: (m.bayUnderpass || []).join(', '),
      b2b: m.beamToBeamHitung && m.beamToBeamHitung.length ? [...new Set(m.beamToBeamHitung.map((x) => round(x, 3)))].join(' / ') : m.ruangLevel ? String(round(m.ruangLevel, 3)) : '',
      tinggiBarang: m.tinggiBarang || 0,
      x: b ? b.min.x : 0,
      y: b ? b.min.y : 0,
      cx: b ? (b.min.x + b.max.x) / 2 : 0,
      cy: b ? (b.min.y + b.max.y) / 2 : 0,
      top: b ? b.max.z : 0,
      kotak: b ? { x0: b.min.x, y0: b.min.y, x1: b.max.x, y1: b.max.y } : null,
      arah,
      tapak: round(m.panjangTotal * m.kedalaman, 4),
    });
  }
  // nomor rak urut dari depan ke belakang (Y), lalu kiri ke kanan (X), sama dengan nomor di gambar denah
  racks.sort((a, b) => (Math.abs(a.y - b.y) > 0.3 ? a.y - b.y : a.x - b.x));
  racks.forEach((r, i) => (r.no = i + 1));

  // jenis = nama + spesifikasi: rak yang dibuat dua kali dengan ukuran sama digabung,
  // nama sama dengan ukuran berbeda diberi akhiran agar rumus COUNTIF tidak menghitung ganda
  const types = new Map();
  const namaDipakai = new Map();
  for (const r of racks) {
    const key = JSON.stringify([r.nama, r.bay, r.panjangBay, r.kedalaman, r.tinggi, r.level, r.lantaiDasar, r.paletPerBay, r.underpass, r.b2b]);
    if (!types.has(key)) {
      const n = (namaDipakai.get(r.nama) || 0) + 1;
      namaDipakai.set(r.nama, n);
      types.set(key, { ...r, nama: n > 1 ? `${r.nama} (${n})` : r.nama, jumlah: 0 });
    }
    const t = types.get(key);
    t.jumlah++;
    r.nama = t.nama;
  }
  // blok tumpuk: per lajur, dikelompokkan per jenis (dalam × tingkat)
  const blok = new Map();
  for (const inst of root.instances.values()) {
    const d = root.defs.get(inst.defId);
    const m = d && d.meta;
    if (!m || m.jenis !== 'blok') continue;
    const key = d.id;
    if (!blok.has(key)) blok.set(key, { nama: d.name, dalam: m.dalam, tingkat: m.tingkat, posisi: m.posisiPalet, tapak: round(m.paletL * m.panjangLajur, 4), jumlah: 0 });
    blok.get(key).jumlah++;
  }
  const blokJenis = [...blok.values()].sort((a, b) => b.dalam - a.dalam || b.jumlah - a.jumlah);
  const totals = {
    lajur: blokJenis.reduce((s, b) => s + b.jumlah, 0),
    posisiBlok: blokJenis.reduce((s, b) => s + b.jumlah * b.posisi, 0),
    rak: racks.length,
    bay: racks.reduce((s, r) => s + r.bay, 0),
    posisiPalet: racks.reduce((s, r) => s + r.posisiPalet, 0),
    tapak: round(racks.reduce((s, r) => s + r.tapak, 0), 4),
  };
  return { racks, types: [...types.values()].sort((a, b) => b.jumlah - a.jumlah), totals, blokJenis };
}

// luas bidang lantai (z = 0, menghadap atas/bawah) di model utama
export function floorArea(model) {
  let a = 0;
  for (const f of model.faces.values()) {
    const n = model.faceNormal(f);
    if (Math.abs(Math.abs(n.z) - 1) < 1e-6 && Math.abs(model.pos(f.loop[0]).z) < 1e-6) a += model.faceArea(f);
  }
  return a;
}

// ---------- penulisan workbook ----------
export async function buildRackWorkbook(root, { judul = 'Tanpa judul', planImage = null } = {}) {
  const rep = rackReport(root);
  const lantai = floorArea(root);
  const b = root.bounds();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Esa';
  wb.created = new Date();

  const ringkas = wb.addWorksheet('Ringkasan', { properties: { tabColor: { argb: PEACH } }, views: [{ showGridLines: false }] });
  const daftar = wb.addWorksheet('Daftar Rak', { properties: { tabColor: { argb: NAVY } }, views: [{ state: 'frozen', ySplit: 3 }] });
  const jenis = wb.addWorksheet('Per Jenis', { properties: { tabColor: { argb: NAVY } }, views: [{ state: 'frozen', ySplit: 3 }] });

  // ----- Daftar Rak -----
  const kolom = [
    ['No', 6, 'no', '0'],
    ['Jenis rak', 40, 'nama', '@'],
    ['Bay', 7, 'bay', '0'],
    ['Panjang balok (m)', 11, 'panjangBay', '0.00'],
    ['Lebar bay / pitch (m)', 11, 'pitch', '0.00'],
    ['Panjang rak (m)', 11, 'panjangTotal', '0.00'],
    ['Kedalaman (m)', 11, 'kedalaman', '0.00'],
    ['Tinggi (m)', 9, 'tinggi', '0.00'],
    ['Level balok', 8, 'level', '0'],
    ['Lantai dasar', 8, 'lantaiDasar', '@'],
    ['Tingkat palet', 8, 'tingkat', '0'],
    ['Palet per level per bay', 10, 'paletPerBay', '0'],
    ['Beam to beam (m)', 11, 'b2b', '@'],
    ['Tinggi barang (m)', 9, 'tinggiBarang', '0.00'],
    ['Bay underpass', 9, 'underpass', '@'],
    ['Posisi hilang (underpass)', 10, 'hilang', '#,##0'],
    ['Posisi palet', 10, 'posisiPalet', '#,##0'],
    ['Luas tapak (m²)', 11, 'tapak', '#,##0.00'],
    ['Posisi X (m)', 10, 'x', '0.00'],
    ['Posisi Y (m)', 10, 'y', '0.00'],
    ['Arah (°)', 8, 'arah', '0'],
  ];
  const C = Object.fromEntries(kolom.map((k, i) => [k[2], i + 1]));
  const L = (key) => colLetter(C[key]);
  title(daftar, 'Daftar Rak', `${judul} · ${rep.totals.rak} rak · ${fmtInt(rep.totals.posisiPalet)} posisi palet`, kolom.length);
  const H = 3;
  kolom.forEach(([h, w], i) => {
    daftar.getColumn(i + 1).width = w;
    const c = daftar.getCell(H, i + 1);
    c.value = h;
    header(c);
  });
  daftar.getRow(H).height = 32;
  const r0 = H + 1;
  rep.racks.forEach((r, i) => {
    const row = r0 + i;
    for (const [, , key, fmt] of kolom) {
      const c = daftar.getCell(row, C[key]);
      if (key === 'lantaiDasar') c.value = r.lantaiDasar ? 'Ya' : 'Tidak';
      else if (key === 'tingkat') c.value = { formula: `${L('level')}${row}+IF(${L('lantaiDasar')}${row}="Ya",1,0)`, result: r.tingkat };
      else if (key === 'posisiPalet') c.value = { formula: `${L('bay')}${row}*${L('paletPerBay')}${row}*${L('tingkat')}${row}-${L('hilang')}${row}`, result: r.posisiPalet };
      else if (key === 'tapak') c.value = { formula: `${L('panjangTotal')}${row}*${L('kedalaman')}${row}`, result: r.tapak };
      else c.value = typeof r[key] === 'number' ? round(r[key], 3) : r[key];
      c.numFmt = fmt;
      c.border = thin();
      if (i % 2) c.fill = fill(LANTAI);
    }
  });
  const rN = r0 + Math.max(rep.racks.length, 1) - 1;
  const rT = rN + 1;
  const sum = (key, result) => ({ formula: `SUM(${L(key)}${r0}:${L(key)}${rN})`, result });
  daftar.getCell(rT, C.nama).value = 'TOTAL';
  daftar.getCell(rT, C.no).value = { formula: `COUNT(${L('no')}${r0}:${L('no')}${rN})`, result: rep.totals.rak };
  daftar.getCell(rT, C.bay).value = sum('bay', rep.totals.bay);
  daftar.getCell(rT, C.posisiPalet).value = sum('posisiPalet', rep.totals.posisiPalet);
  daftar.getCell(rT, C.tapak).value = sum('tapak', rep.totals.tapak);
  for (let c = 1; c <= kolom.length; c++) {
    const cell = daftar.getCell(rT, c);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill(NAVY);
    cell.numFmt = kolom[c - 1][3] === '@' ? '@' : kolom[c - 1][3];
  }
  daftar.autoFilter = { from: { row: H, column: 1 }, to: { row: rN, column: kolom.length } };
  const ref = (key) => `'Daftar Rak'!$${L(key)}$${r0}:$${L(key)}$${rN}`;

  // ----- Per Jenis -----
  const kj = [
    ['Jenis rak', 40], ['Jumlah rak', 10], ['Bay per rak', 9], ['Total bay', 9], ['Tingkat palet', 9],
    ['Palet per level per bay', 10], ['Posisi palet per rak', 11], ['Total posisi palet', 12], ['Luas tapak per rak (m²)', 12], ['Total luas tapak (m²)', 12],
  ];
  title(jenis, 'Per Jenis Rak', 'Jumlah dihitung dari sheet Daftar Rak', kj.length);
  kj.forEach(([h, w], i) => {
    jenis.getColumn(i + 1).width = w;
    header(jenis.getCell(H, i + 1)).value = h;
  });
  jenis.getRow(H).height = 32;
  rep.types.forEach((t, i) => {
    const row = r0 + i;
    const vals = [
      t.nama,
      { formula: `COUNTIF(${ref('nama')},A${row})`, result: t.jumlah },
      t.bay,
      { formula: `B${row}*C${row}`, result: t.jumlah * t.bay },
      t.tingkat,
      t.paletPerBay,
      t.hilang ? t.posisiPalet : { formula: `C${row}*E${row}*F${row}`, result: t.posisiPalet },
      { formula: `B${row}*G${row}`, result: t.jumlah * t.posisiPalet },
      round(t.tapak, 3),
      { formula: `B${row}*I${row}`, result: round(t.jumlah * t.tapak, 4) },
    ];
    const fm = ['@', '0', '0', '#,##0', '0', '0', '#,##0', '#,##0', '#,##0.00', '#,##0.00'];
    vals.forEach((v, c) => {
      const cell = jenis.getCell(row, c + 1);
      cell.value = v;
      cell.numFmt = fm[c];
      cell.border = thin();
    });
  });
  const jN = r0 + Math.max(rep.types.length, 1) - 1;
  const jT = jN + 1;
  jenis.getCell(jT, 1).value = 'TOTAL';
  for (const [col, res] of [['B', rep.totals.rak], ['D', rep.totals.bay], ['H', rep.totals.posisiPalet], ['J', rep.totals.tapak]]) {
    jenis.getCell(`${col}${jT}`).value = { formula: `SUM(${col}${r0}:${col}${jN})`, result: res };
  }
  for (let c = 1; c <= kj.length; c++) {
    const cell = jenis.getCell(jT, c);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill(NAVY);
    cell.numFmt = c >= 9 ? '#,##0.00' : '#,##0';
  }

  // ----- Ringkasan -----
  ringkas.getColumn(1).width = 3;
  ringkas.getColumn(2).width = 46;
  ringkas.getColumn(3).width = 16;
  ringkas.getColumn(4).width = 14;
  ringkas.getColumn(5).width = 44;
  const t1 = ringkas.getCell('B2');
  t1.value = 'Ringkasan Rak & Posisi Palet';
  t1.font = { bold: true, size: 16, color: { argb: NAVY } };
  ringkas.getCell('B3').value = `Model: ${judul} · diekspor dari Esa, ${new Date().toLocaleString('id-ID')}`;
  ringkas.getCell('B3').font = { color: { argb: 'FF6B7280' }, italic: true };

  let r = 5;
  const sect = (t) => {
    ringkas.mergeCells(r, 2, r, 5);
    const c = ringkas.getCell(r, 2);
    c.value = t;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fill(NAVY);
    c.alignment = { indent: 1, vertical: 'middle' };
    ringkas.getRow(r).height = 20;
    r++;
  };
  const line = (label, value, unit, note = '', opt = {}) => {
    const row = r++;
    ringkas.getCell(row, 2).value = label;
    const v = ringkas.getCell(row, 3);
    v.value = value;
    v.numFmt = opt.fmt || '#,##0';
    v.alignment = { horizontal: 'right' };
    if (opt.bold) {
      v.font = { bold: true, size: 12 };
      v.fill = fill(PEACH_SOFT);
    }
    ringkas.getCell(row, 4).value = unit;
    ringkas.getCell(row, 4).font = { color: { argb: 'FF6B7280' } };
    ringkas.getCell(row, 5).value = note;
    ringkas.getCell(row, 5).font = { color: { argb: 'FF6B7280' }, size: 9 };
    for (let c = 2; c <= 5; c++) ringkas.getCell(row, c).border = { bottom: { style: 'thin', color: { argb: GRID } } };
    return `$C$${row}`;
  };

  sect('Kapasitas rak');
  line('Jumlah rak', { formula: `'Daftar Rak'!$${L('no')}$${rT}`, result: rep.totals.rak }, 'rak');
  line('Jumlah jenis rak', rep.types.length, 'jenis');
  line('Total bay', { formula: `'Daftar Rak'!$${L('bay')}$${rT}`, result: rep.totals.bay }, 'bay');
  const cPP = line('Total posisi palet', { formula: `'Daftar Rak'!$${L('posisiPalet')}$${rT}`, result: rep.totals.posisiPalet }, 'PP', 'Termasuk lantai dasar bila dipakai', { bold: true });
  const cTapak = line('Luas tapak rak', { formula: `'Daftar Rak'!$${L('tapak')}$${rT}`, result: rep.totals.tapak }, 'm²', 'Panjang rak × kedalaman, tanpa gang', { fmt: '#,##0.00' });
  r++;
  let cBlok = null;
  if (rep.blokJenis.length) {
    sect('Blok tumpuk (block stack)');
    line('Jumlah lajur', { formula: `'Blok Tumpuk'!$B$${4 + rep.blokJenis.length}`, result: rep.totals.lajur }, 'lajur');
    cBlok = line('Posisi palet blok tumpuk', { formula: `'Blok Tumpuk'!$F$${4 + rep.blokJenis.length}`, result: rep.totals.posisiBlok }, 'PP', 'Lajur × dalam × tingkat', { bold: true });
    line('Total posisi palet (rak + blok)', { formula: `${cPP}+${cBlok}`, result: rep.totals.posisiPalet + rep.totals.posisiBlok }, 'PP', '', { bold: true });
    r++;
  }
  sect('Luas gudang (dari model)');
  const cLantai = line('Luas lantai (bidang di z = 0)', round(lantai, 2), 'm²', lantai ? 'Gambar lantai gudang sebagai bidang agar terhitung' : 'Belum ada bidang lantai di model', { fmt: '#,##0.00' });
  if (b) line('Ukuran batas model (X × Y × Z)', `${fmt2(b.max.x - b.min.x)} × ${fmt2(b.max.y - b.min.y)} × ${fmt2(b.max.z - b.min.z)}`, 'm');
  line('Luas lantai per posisi palet', { formula: `IFERROR(${cLantai}/${cPP},0)`, result: rep.totals.posisiPalet ? round(lantai / rep.totals.posisiPalet, 4) : 0 }, 'm²/PP', 'Termasuk gang dan area lain di lantai', { fmt: '0.00' });
  line('Persentase tapak rak terhadap lantai', { formula: `IFERROR(${cTapak}/${cLantai},0)`, result: lantai ? round(rep.totals.tapak / lantai, 6) : 0 }, '', '', { fmt: '0.0%' });
  r++;

  // isian yang bisa disalin ke panel Space (SPR) di web cost model; diambil dari jenis rak terbanyak
  const t = rep.types[0];
  sect('Isian untuk cost model · Space › SPR (selective pallet rack)');
  if (t) {
    if (rep.types.length > 1) {
      ringkas.getCell(r, 2).value = `Ada ${rep.types.length} jenis rak; nilai di bawah memakai jenis terbanyak: ${t.nama}. Total posisi palet tetap dari semua rak.`;
      ringkas.getCell(r, 2).font = { italic: true, color: { argb: 'FFB45309' }, size: 9 };
      r++;
    }
    line('Total posisi palet', { formula: cPP, result: rep.totals.posisiPalet }, 'PP', 'A · Capacity Requirement', { bold: true });
    line('Depth', t.kedalaman, 'm', 'Kedalaman rangka rak', { fmt: '0.00' });
    line('Width (lebar bay)', t.pitch, 'm', 'Panjang balok + tiang', { fmt: '0.00' });
    line('Palet per level per bay', t.paletPerBay, 'palet');
    line('Level of rack', t.tingkat, 'level', t.lantaiDasar ? 'Termasuk lantai dasar' : 'Tanpa lantai dasar');
    line('SPR capacity per bay', t.tingkat * t.paletPerBay, 'palet', 'Level × palet per level');
    line('Tinggi rak', t.tinggi, 'm', 'Tinggi tiang', { fmt: '0.00' });
  } else {
    ringkas.getCell(r++, 2).value = 'Belum ada rak di model. Buat lewat menu Desain Gudang › Buat Rak Palet.';
  }
  r++;
  ringkas.getCell(r, 2).value = 'Rincian per rak ada di sheet "Daftar Rak", per jenis di "Per Jenis", dan gambar denah bernomor di "Denah".';
  ringkas.getCell(r, 2).font = { size: 9, color: { argb: 'FF6B7280' } };

  // ----- Blok Tumpuk -----
  if (rep.blokJenis.length) {
    const bs = wb.addWorksheet('Blok Tumpuk', { properties: { tabColor: { argb: PEACH } }, views: [{ state: 'frozen', ySplit: 3 }] });
    const kb = [['Jenis lajur', 44], ['Jumlah lajur', 11], ['Palet ke dalam', 10], ['Tingkat', 9], ['Posisi per lajur', 11], ['Total posisi palet', 13], ['Tapak per lajur (m²)', 12], ['Total tapak (m²)', 12]];
    title(bs, 'Blok Tumpuk', `${judul} · ${rep.totals.lajur} lajur · ${fmtInt(rep.totals.posisiBlok)} posisi palet`, kb.length);
    kb.forEach(([h, w], i) => {
      bs.getColumn(i + 1).width = w;
      header(bs.getCell(H, i + 1)).value = h;
    });
    bs.getRow(H).height = 32;
    rep.blokJenis.forEach((t, i) => {
      const row = r0 + i;
      const vals = [t.nama, t.jumlah, t.dalam, t.tingkat, { formula: `C${row}*D${row}`, result: t.posisi }, { formula: `B${row}*E${row}`, result: t.jumlah * t.posisi }, t.tapak, { formula: `B${row}*G${row}`, result: round(t.jumlah * t.tapak, 4) }];
      const fm = ['@', '#,##0', '0', '0', '#,##0', '#,##0', '#,##0.00', '#,##0.00'];
      vals.forEach((v, c) => {
        const cell = bs.getCell(row, c + 1);
        cell.value = v;
        cell.numFmt = fm[c];
        cell.border = thin();
      });
    });
    const bN = r0 + rep.blokJenis.length - 1;
    const bT = bN + 1;
    bs.getCell(bT, 1).value = 'TOTAL';
    for (const [col, res] of [['B', rep.totals.lajur], ['F', rep.totals.posisiBlok], ['H', 0]]) bs.getCell(`${col}${bT}`).value = { formula: `SUM(${col}${r0}:${col}${bN})`, result: res };
    for (let c = 1; c <= kb.length; c++) {
      const cell = bs.getCell(bT, c);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = fill(NAVY);
      cell.numFmt = c >= 7 ? '#,##0.00' : '#,##0';
    }
  }

  // ----- Denah -----
  if (planImage) {
    const denah = wb.addWorksheet('Denah', { properties: { tabColor: { argb: PEACH } }, views: [{ showGridLines: false }] });
    denah.getCell('A1').value = planImage.padat
      ? 'Denah area rak (tampak atas). Nomor di dalam rak = kolom No di sheet Daftar Rak; nomor di atas = nomor baris, sama dengan Excel mapping. Perbesar (zoom) untuk membaca nomornya.'
      : 'Denah (tampak atas, proyeksi paralel). Nomor = kolom No di sheet Daftar Rak.';
    denah.getCell('A1').font = { bold: true, color: { argb: NAVY } };
    const id = wb.addImage({ base64: planImage.dataUrl, extension: 'png' });
    const scale = Math.min(1, (planImage.padat ? 1900 : 1100) / planImage.width);
    denah.addImage(id, { tl: { col: 0, row: 1.5 }, ext: { width: planImage.width * scale, height: planImage.height * scale } });
  }

  lembarRab(wb, root, { judul, lantai, ringkas, barisRingkas: r + 2, gaya: { title, header, fill, thin, colLetter, NAVY, PEACH, PEACH_SOFT, GRID, LANTAI } });

  const buf = await wb.xlsx.writeBuffer();
  return { data: new Uint8Array(buf), report: rep };
}

// ---------- bantuan gaya ----------
function title(ws, text, sub, cols) {
  ws.mergeCells(1, 1, 1, cols);
  const c = ws.getCell(1, 1);
  c.value = `${text} — ${sub}`;
  c.font = { bold: true, size: 13, color: { argb: NAVY } };
  ws.getRow(1).height = 22;
}

function header(c) {
  c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  c.fill = fill(NAVY);
  c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
  c.border = thin();
  return c;
}

function fill(argb) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function thin() {
  const s = { style: 'thin', color: { argb: GRID } };
  return { top: s, left: s, bottom: s, right: s };
}

function colLetter(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function round(v, d) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function fmt2(v) {
  return round(v, 2).toLocaleString('id-ID');
}

function fmtInt(v) {
  return Math.round(v).toLocaleString('id-ID');
}
