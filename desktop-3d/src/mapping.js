// Mapping PP & CBM ke Excel (.xlsx), sepenuhnya offline: peta rak dari atas (satu kolom = satu baris rak, satu sel = satu bay),
// jumlah PP dan CBM per bay, rencana inbound per bulan yang mewarnai peta, denah, dan kop gambar. Semua angka memakai rumus.
import { Matrix4, Vector3 } from 'three';
import ExcelJS from 'exceljs';
import { RACK_DEFAULTS, isiPalet, daftarAngka } from './rack.js';
import { garisUnderpass } from './gambarpeta.js';

const TIANG = 0.09;
export const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MENEMPEL = 1.5; // jarak antar baris di bawah ini = row spacer (digambar menempel), selebihnya gangway
const CELAH_LEBAR = 0.45; // row spacer selebar ini (menyesuaikan pilar) digambar sebagai celah tipis

// ---------- data dari model ----------
function bacaRak(root) {
  const out = [];
  const v = new Vector3();
  for (const inst of root.instances.values()) {
    const d = root.defs.get(inst.defId);
    if (d?.meta?.jenis !== 'rak') continue;
    const m = { ...RACK_DEFAULTS, ...d.meta };
    const M = new Matrix4().fromArray(inst.m);
    const w = (x, y) => v.set(x, y, 0).applyMatrix4(M).clone();
    const arah = Math.abs(inst.m[1]) > Math.abs(inst.m[0]) ? 'Y' : 'X';
    const u = arah === 'Y' ? 'y' : 'x'; // sepanjang baris
    const t = arah === 'Y' ? 'x' : 'y'; // melintang
    const pitch = m.panjangBay + TIANG;
    const pjg = m.panjangTotal || m.bay * pitch + TIANG;
    const pojok = [w(0, 0), w(pjg, 0), w(pjg, m.kedalaman), w(0, m.kedalaman)];
    const naik = new Set(m.bayUnderpass || []);
    const tingkat = m.level + (m.lantaiDasar ? 1 : 0);
    const levelUp = naik.size ? Math.max(0, tingkat - Math.round((m.posisiHilang || 0) / (m.paletPerBay * naik.size))) : tingkat;
    const skala = Math.hypot(inst.m[0], inst.m[1]) || 1;
    const bay = [];
    for (let j = 0; j < m.bay; j++) {
      const up = naik.has(j + 1);
      bay.push({ c: w(TIANG + j * pitch + m.panjangBay / 2, m.kedalaman / 2)[u], pitch: pitch * skala, palet: m.paletPerBay, level: up ? levelUp : tingkat, up });
    }
    out.push({
      kel: inst.kel || 0,
      arah,
      pitch: pitch * skala,
      dalam: m.kedalaman * skala,
      t0: Math.min(...pojok.map((p) => p[t])),
      t1: Math.max(...pojok.map((p) => p[t])),
      x0: Math.min(...pojok.map((p) => p.x)),
      x1: Math.max(...pojok.map((p) => p.x)),
      y0: Math.min(...pojok.map((p) => p.y)),
      y1: Math.max(...pojok.map((p) => p.y)),
      bay,
      cbm: isiPalet(m).cbm,
      pp: bay.reduce((s, b) => s + b.palet * b.level, 0),
    });
  }
  return out;
}

// ukuran lantai (bidang z = 0) tempat rak-rak ini berdiri
function lantaiRak(root, rak) {
  let box = null;
  for (const f of root.faces.values()) {
    const ps = f.loop.map((i) => root.pos(i));
    if (ps.some((p) => Math.abs(p.z) > 1e-6)) continue;
    const b = { x0: Math.min(...ps.map((p) => p.x)), x1: Math.max(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), y1: Math.max(...ps.map((p) => p.y)) };
    if (!rak.some((r) => (r.x0 + r.x1) / 2 > b.x0 && (r.x0 + r.x1) / 2 < b.x1 && (r.y0 + r.y1) / 2 > b.y0 && (r.y0 + r.y1) / 2 < b.y1)) continue;
    box = box ? { x0: Math.min(box.x0, b.x0), x1: Math.max(box.x1, b.x1), y0: Math.min(box.y0, b.y0), y1: Math.max(box.y1, b.y1) } : b;
  }
  return box;
}

function susunPeta(root, rak) {
  const Y = rak[0].arah === 'Y';
  // baris rak: rak yang segaris melintang menjadi satu kolom peta
  const baris = [];
  for (const r of [...rak].sort((a, b) => a.t0 + a.t1 - b.t0 - b.t1)) {
    const p = baris[baris.length - 1];
    const c = (r.t0 + r.t1) / 2;
    if (p && c - p.c < Math.min(p.dalam, r.dalam) * 0.5) {
      p.rak.push(r);
      p.t0 = Math.min(p.t0, r.t0);
      p.t1 = Math.max(p.t1, r.t1);
    } else baris.push({ c, t0: r.t0, t1: r.t1, dalam: r.dalam, rak: [r] });
  }
  // baris sejajar X digambar terputar 90° (bukan dicermin): atas = X besar, kiri = Y besar
  if (!Y) baris.reverse();
  const q = Math.min(...rak.map((r) => r.pitch));
  const semua = rak.flatMap((r) => r.bay.map((b) => b.c));
  const c1 = Math.max(...semua);
  // lebar bay campuran (mis. bay underpass 3,5 m di antara bay 2,3 m): nomor bay dihitung berurutan, bukan dari jaraknya
  const campur = rak.some((r) => r.pitch > q * 1.02);
  const ujung = Math.max(...rak.flatMap((r) => r.bay.map((b) => b.c + b.pitch / 2)));
  const petak = baris.map((b) => {
    const isi = new Map();
    let i0 = 0;
    let batas = ujung; // tepi bawah bay sebelumnya
    for (const bay of b.rak.flatMap((r) => r.bay).sort((m, n) => n.c - m.c)) {
      let i = campur ? i0 + Math.max(0, Math.round((batas - bay.c - bay.pitch / 2) / q)) : Math.round((c1 - bay.c) / q);
      i0 = i + 1;
      batas = bay.c - bay.pitch / 2;
      while (isi.has(i)) i++;
      isi.set(i, bay);
    }
    return isi;
  });
  // garis bay yang kosong di semua baris = lorong yang memotong rak; cukup satu garis
  const nMaks = Math.max(...petak.flatMap((p) => [...p.keys()])) + 1;
  const garis = [];
  for (let i = 0; i < nMaks; i++) {
    const ada = petak.some((p) => p.has(i));
    if (ada) garis.push(i);
    else if (garis.length && garis[garis.length - 1] !== null) garis.push(null);
  }
  // tipe bay: palet × level
  const tipe = new Map();
  for (const b of rak.flatMap((r) => r.bay)) {
    const key = `${b.palet}|${b.level}|${b.up ? 1 : 0}`;
    if (!tipe.has(key)) tipe.set(key, { key, palet: b.palet, level: b.level, up: b.up, jumlah: 0 });
    tipe.get(key).jumlah++;
  }
  const daftar = [...tipe.values()].sort((a, b) => a.up - b.up || b.jumlah - a.jumlah);
  const nUp = daftar.filter((t) => t.up).length;
  // makin tinggi makin gelap; bay di atas underpass berwarna jingga. Warna ini dipakai peta dan gambar denah.
  const biasa = daftar.filter((t) => !t.up).sort((a, b) => a.palet * a.level - b.palet * b.level);
  biasa.forEach((t, i) => (t.warna = BIRU[Math.min(BIRU.length - 1, i + (biasa.length < 3 ? 1 : 0))]));
  daftar.filter((t) => t.up).forEach((t) => (t.warna = JINGGA));
  daftar.forEach((t, i) => (t.nama = t.up ? (nUp > 1 ? `Bay underpass ${t.palet}×${t.level}` : 'Bay di atas underpass') : i === 0 ? (daftar.length - nUp > 1 ? 'Bay utama' : 'Semua bay biasa') : `Bay ${t.palet} palet × ${t.level} level`));
  if (daftar.length === 1) daftar[0].nama = 'Semua bay';
  const kolom = [];
  const gangway = [];
  const spacer = [];
  baris.forEach((b, i) => {
    if (i) {
      const p = baris[i - 1];
      const g = +(Y ? b.t0 - p.t1 : p.t0 - b.t1).toFixed(3);
      if (g > MENEMPEL) {
        kolom.push({ lorong: g });
        gangway.push(g);
      } else {
        spacer.push(g);
        if (g >= CELAH_LEBAR) kolom.push({ celah: g });
      }
    }
    kolom.push({ bay: garis.map((k) => { const x = k === null ? null : petak[i].get(k); return x ? `${x.palet}|${x.level}|${x.up ? 1 : 0}` : null; }) });
  });
  const letak = (i) => {
    const c = petak.filter((p) => p.has(i)).map((p) => p.get(i).c);
    return c.reduce((s, x) => s + x, 0) / c.length;
  };
  const pp = rak.reduce((s, r) => s + r.pp, 0);
  const lantai = lantaiRak(root, rak);
  const kotak = { x0: Math.min(...rak.map((r) => r.x0)), x1: Math.max(...rak.map((r) => r.x1)), y0: Math.min(...rak.map((r) => r.y0)), y1: Math.max(...rak.map((r) => r.y1)) };
  const k = lantai || kotak;
  return {
    arah: rak[0].arah,
    kolom,
    garis: garis.length,
    // letak sebenarnya di denah, urut sama dengan kolom dan garis peta
    pitch: q,
    garisC: garis.map((i) => (i === null ? null : campur ? letak(i) : c1 - i * q)),
    posisi: baris.map((b) => ({ t0: b.t0, t1: b.t1, bay: b.rak.flatMap((r) => r.bay.map((x) => ({ c: x.c, pitch: x.pitch, up: x.up, key: `${x.palet}|${x.level}|${x.up ? 1 : 0}` }))) })),
    tipe: daftar,
    baris: baris.length,
    jumlahBay: rak.reduce((s, r) => s + r.bay.length, 0),
    pp,
    cbm: pp ? rak.reduce((s, r) => s + r.pp * r.cbm, 0) / pp : 0, // rata-rata CBM per palet
    cbmBeda: new Set(rak.map((r) => r.cbm.toFixed(3))).size > 1,
    gangway,
    spacer,
    adaLantai: !!lantai,
    kotak: k,
    // panjang searah baris rak × lebar melintang
    p: Y ? k.y1 - k.y0 : k.x1 - k.x0,
    l: Y ? k.x1 - k.x0 : k.y1 - k.y0,
  };
}

// pisah: 'grup' = satu lembar per grup rak (hasil Rak Massal), 'satu' = semua rak di satu lembar, kosong = otomatis
export function dataMapping(root, pisah = '') {
  const rak = bacaRak(root);
  const bagi = (kunci) => {
    const m = new Map();
    for (const r of rak) {
      const k = kunci(r);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return [...m.values()];
  };
  const urut = (a, b) => a.kotak.x0 - b.kotak.x0 || a.kotak.y0 - b.kotak.y0;
  const grup = rak.length ? bagi((r) => r.kel + r.arah).map((g) => susunPeta(root, g)).sort(urut) : [];
  const bisaPisah = grup.length > 1 && grup.length <= 8;
  const cara = bisaPisah ? pisah || (grup.every((g) => g.baris >= 3) ? 'grup' : 'satu') : 'satu';
  const area = cara === 'grup' ? grup : rak.length ? bagi((r) => r.arah).map((g) => susunPeta(root, g)).sort(urut) : [];
  let blok = 0;
  for (const i of root.instances.values()) {
    const m = root.defs.get(i.defId)?.meta;
    if (m?.jenis === 'blok') blok += m.posisiPalet || 0;
  }
  return { area, cara, bisaPisah, blok, grup: grup.length };
}

// "3000;3000;2000" -> [3000, 3000, 2000]; "3.000; 3.000" dan "3000,3000,2000" juga diterima
export function daftarRencana(t) {
  let s = String(t ?? '').trim();
  if (!/[;\s]/.test(s)) {
    const k = s.split(',');
    if (k.length > 1 && !(/^\d{1,3}$/.test(k[0]) && k.slice(1).every((x) => /^\d{3}$/.test(x)))) s = k.join(';');
  }
  s = s.replace(/(\d)[.,](?=\d{3}(\D|$))/g, '$1');
  return daftarAngka(s).map((x) => Math.max(0, x)).slice(0, 12);
}

// kode bulan tiap baris rak: ruang diisi dari kiri menurut rencana kumulatif, sisanya "Sisa"
export function isiBulan(cap, rencana, bulan) {
  const total = rencana.reduce((s, x) => s + x, 0);
  const kum = [];
  rencana.reduce((s, x, i) => (kum[i] = s + x), 0);
  const kode = [];
  let pakai = 0;
  cap.forEach((c, i) => {
    const kanan = cap.slice(i + 1).reduce((s, x) => s + x, 0);
    if (kanan >= total) kode.push('Sisa');
    else {
      kode.push(bulan[Math.min(bulan.length - 1, kum.filter((k) => k <= pakai + 1e-6).length)]);
      pakai += c;
    }
  });
  return kode;
}

// ---------- gaya ----------
const TEPI = 'FF0E2841';
const KUNING = 'FFFFF2B3';
const BIRU = ['FFF1F6FB', 'FFDCEAF7', 'FFBFD7EE', 'FF9FC3E6', 'FF84B0DB'];
const JINGGA = 'FFFFDDB3';
const BIRU2 = 'FFA6CAEC';
const HIJAU = 'FF47D359';
const HIJAU2 = 'FFC1F0C8';
const BAR = 'FFDAE9F8';
const WARNA = ['FFCAEDFB', 'FFFBE3D6', 'FFD9D2F0', 'FFF2CEEF', 'FFD9F2D0', 'FFBFE3DF', 'FFFFE1B8', 'FFD6DCE5', 'FFF7D0D0', 'FFE3E8B9', 'FFC6D9F7', 'FFE8D5C4'];
const ABU = 'FF7F7F7F';
const N0 = '#,##0';
const NG = '#,##0;[Red]-#,##0;"-"';
const tipis = { style: 'thin', color: { argb: TEPI } };
const KOTAK = { top: tipis, left: tipis, bottom: tipis, right: tipis };
const isiWarna = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb }, bgColor: { argb } });
export function huruf(n) {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
// lebar kolom peta mengikuti jarak sebenarnya: gangway 3,3 m = 3,7; lorong samping 6 m = 6,7
const lebarKolom = (k) => (k?.lorong ? Math.min(9, Math.max(3, (3.7 * k.lorong) / 3.3)) : k?.celah ? 1 : 5.5);
const bulat = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

function penulis(ws) {
  return (alamat, v, o = {}) => {
    const c = ws.getCell(alamat);
    if (v !== undefined) c.value = v;
    c.font = { name: 'Arial', size: o.size || 10, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || 'FF000000' } };
    c.alignment = { horizontal: o.al || 'center', vertical: 'middle', wrapText: !!o.wrap, indent: o.indent || 0 };
    if (o.f) c.numFmt = o.f;
    if (o.fill) c.fill = isiWarna(o.fill);
    if (o.b !== false) c.border = KOTAK;
    return c;
  };
}

function namaLembar(wb, nama) {
  const dasar = nama.replace(/[[\]:*?/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Mapping';
  let n = dasar;
  for (let i = 2; wb.worksheets.some((w) => w.name.toLowerCase() === n.toLowerCase()); i++) n = `${dasar} ${i}`;
  return n;
}

// ---------- satu lembar mapping ----------
// a: hasil susunPeta; o: { nama, cbm, rencana[], bulanAwal, target, tinggiTepi, tinggiTengah, dock, kop, gambar, tanggal, nomor }
function lembarMapping(wb, a, o) {
  const nama = namaLembar(wb, `Mapping ${o.nama}`);
  const ws = wb.addWorksheet(nama, { views: [{ showGridLines: false, zoomScale: 70 }], properties: { tabColor: { argb: HIJAU } } });
  const t = penulis(ws);
  const F = (formula, result) => ({ formula, result });
  const rencana = [...o.rencana];
  while (rencana.length < 6) rencana.push(0);
  const nb = rencana.length;
  const bulan = rencana.map((_, i) => NAMA_BULAN[(o.bulanAwal + i) % 12]);
  const BL = bulan.map((_, i) => huruf(5 + i)); // kolom bulan di tabel kiri
  const akhirKiri = 4 + nb;
  const k0 = akhirKiri + 2;
  const nk = a.kolom.length;
  const kl = k0 + nk - 1;
  const lebar = Math.max(nk, (nb + 1) * 3);
  const kz = k0 + lebar - 1;
  const A = huruf(k0);
  const Z = huruf(kl);
  const n = a.garis;
  const p0 = 3;
  const p1 = p0 + n - 1;
  const kode = p1 + 5;
  const c0 = kode + 1;
  const c1 = c0 + n - 1;
  const T = c1 + 2;
  [2, 17, 13, 11].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (let c = 5; c <= akhirKiri; c++) ws.getColumn(c).width = 11;
  ws.getColumn(akhirKiri + 1).width = 4;
  for (let c = k0; c <= kz; c++) ws.getColumn(c).width = lebarKolom(a.kolom[c - k0]);
  ws.getColumn(kz + 1).width = 13;

  // hasil hitung (disimpan bersama rumus agar pratinjau tanpa Excel juga benar)
  const ppTipe = new Map(a.tipe.map((x) => [x.key, x.palet * x.level]));
  const ppKol = a.kolom.map((k) => (k.bay ? k.bay.reduce((s, x) => s + (x ? ppTipe.get(x) : 0), 0) : null));
  const cap = ppKol.map((v) => (v === null ? null : v * o.cbm));
  const adaKol = cap.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  const kodeHasil = isiBulan(adaKol.map((i) => cap[i]), rencana, bulan);
  const totalPP = a.pp;
  const totalCBM = totalPP * o.cbm;
  const plan = rencana.reduce((s, x) => s + x, 0);
  const nyata = bulan.map((b) => adaKol.reduce((s, i, j) => s + (kodeHasil[j] === b ? cap[i] : 0), 0));
  const terpakai = nyata.reduce((s, x) => s + x, 0);

  // --- ukuran & total
  ['Name', 'P (mm)', 'L (mm)', 'H (Side)', 'H (Center)'].forEach((v, i) => t(huruf(2 + i) + 2, v, { bold: true }));
  const mm = (v) => (v > 0 ? Math.round(v * 1000) : null);
  [['Warehouse', mm(a.p), mm(a.l), mm(o.tinggiTepi), mm(o.tinggiTengah)], ['Loading Dock', mm(o.dock) || 0, o.dock > 0 ? mm(a.l) : 0, null, null]].forEach((r, i) => r.forEach((v, j) => t(huruf(2 + j) + (3 + i), v, { f: N0, fill: j && v === null ? KUNING : undefined })));
  const sqm = ((mm(a.p) + (mm(o.dock) || 0)) * mm(a.l)) / 1e6;
  t('B6', 'Total Sqm', { bold: true });
  t('C6', F('(C3*D3+C4*D4)/1000000', sqm), { f: N0 });
  t('B7', 'Total PP', { bold: true });
  t('C7', F(`SUM(${A}${p0}:${Z}${p1})`, totalPP), { f: N0 });
  t('B8', 'Total CBM', { bold: true });
  t('C8', F(`SUM(${A}${c0}:${Z}${c1})`, totalCBM), { f: N0 });
  t('B9', 'CBM per PP', { bold: true });
  t('C9', o.cbm, { f: '0.00', fill: KUNING, bold: true });
  // --- tipe bay
  const label = (alamat, akhir, v, x) => {
    ws.mergeCells(`${alamat}:${akhir}`);
    t(alamat, v, x);
  };
  label('E6', 'G6', 'Tipe bay', { bold: true });
  ['Palet', 'Level', 'PP / bay'].forEach((v, i) => t('HIJ'[i] + 6, v, { bold: true }));
  const alamatTipe = new Map();
  a.tipe.forEach((x, i) => {
    const r = 7 + i;
    label(`E${r}`, `G${r}`, x.nama, { fill: x.warna });
    t(`H${r}`, x.palet, { fill: KUNING });
    t(`I${r}`, x.level, { fill: KUNING });
    t(`J${r}`, F(`H${r}*I${r}`, x.palet * x.level), { bold: true });
    alamatTipe.set(x.key, { ref: `$J$${r}`, warna: x.warna });
  });
  // --- rencana inbound
  const rp = Math.max(12, 8 + a.tipe.length);
  const Ba = BL[0];
  const Bz = BL[nb - 1];
  ['Name', 'Capacity', 'GAP', ...bulan].forEach((v, i) => t(huruf(2 + i) + rp, v, { bold: true }));
  t(`B${rp + 1}`, 'Plan Inbound');
  t(`C${rp + 1}`, F(`SUM(${Ba}${rp + 1}:${Bz}${rp + 1})`, plan), { f: NG });
  t(`D${rp + 1}`, null);
  t(`B${rp + 2}`, 'Actual Space');
  t(`C${rp + 2}`, F(`SUM(${Ba}${rp + 2}:${Bz}${rp + 2})`, terpakai), { f: NG });
  t(`D${rp + 2}`, F(`C${rp + 2}-C${rp + 1}`, terpakai - plan), { f: NG, bold: true });
  t(`B${rp + 3}`, 'Plan kumulatif', { color: ABU });
  t(`C${rp + 3}`, F(`${Bz}${rp + 3}`, plan), { f: NG, color: ABU });
  t(`D${rp + 3}`, null);
  const KR = `$${A}$${kode}:$${Z}$${kode}`;
  const TR = `$${A}$${T}:$${Z}$${T}`;
  let kum = 0;
  BL.forEach((c, i) => {
    kum += rencana[i];
    t(c + (rp + 1), rencana[i], { f: NG, fill: KUNING });
    t(c + (rp + 2), F(`SUMIF(${KR},${c}${rp},${TR})`, nyata[i]), { f: NG });
    t(c + (rp + 3), F(`SUM($${Ba}${rp + 1}:${c}${rp + 1})`, kum), { f: NG, color: ABU });
  });
  // --- target
  t(`B${rp + 4}`, 'Target CBM');
  t(`C${rp + 4}`, o.target > 0 ? o.target : null, { f: NG, fill: KUNING });
  t(`D${rp + 4}`, F(`IF(C${rp + 4}>0,C8-C${rp + 4},"-")`, o.target > 0 ? totalCBM - o.target : '-'), { f: NG, bold: true });

  // --- denah + kop gambar
  const r0 = rp + 6;
  const kk = huruf(akhirKiri - 1);
  const kz2 = huruf(akhirKiri);
  let bawahGambar = r0;
  if (o.gambar) {
    let kolomPx = 0;
    for (let c = 2; c <= akhirKiri - 2; c++) kolomPx += ws.getColumn(c).width * 7 + 5;
    const w = Math.min(640, kolomPx - 8);
    const h = Math.min(520, (w * o.gambar.height) / o.gambar.width);
    const w2 = (h * o.gambar.width) / o.gambar.height;
    const id = wb.addImage({ base64: o.gambar.dataUrl, extension: 'png' });
    ws.addImage(id, { tl: { col: 1, row: r0 - 1 }, ext: { width: w2, height: h } });
    bawahGambar = r0 + Math.ceil(h / 20);
  }
  const kop = [['Document Number', o.kop.dokumen], ['Creation date', o.tanggal], ['Customer Name', o.kop.customer], ['Project Location', o.kop.lokasi], ['Drawing By', o.kop.digambar], ['Division', o.kop.divisi], ['Leads by', o.kop.pimpinan], ['Sheet Number', String(o.nomor)], ['Revision Number', o.kop.revisi]];
  ws.mergeCells(`${kk}${r0}:${kz2}${r0 + 1}`);
  t(`${kk}${r0}`, o.kop.perusahaan || null, { bold: true, size: 13, wrap: true, fill: o.kop.perusahaan ? undefined : KUNING });
  kop.forEach(([k, v], i) => {
    const r = r0 + 2 + i * 2;
    label(`${kk}${r}`, `${kz2}${r}`, k, { bold: true, size: 9 });
    label(`${kk}${r + 1}`, `${kz2}${r + 1}`, v || null, { size: 9, f: v instanceof Date ? 'dd mmmm yyyy' : undefined, fill: v ? undefined : KUNING });
  });
  const rb = Math.max(r0 + 2 + kop.length * 2, bawahGambar) + 1;
  t(`B${rb}`, o.judul, { bold: true, b: false, al: 'left', size: 12 });
  [['C6', ' Sqm', sqm], ['C7', ' PP', totalPP], ['C8', ' CBM', totalCBM]].forEach(([ref, s, v], i) => t(huruf(2 + i) + (rb + 1), F(ref, v), { f: `#,##0"${s}"`, b: false, al: 'left' }));
  const catatan = [
    'Sel kuning bisa diubah; angka lain ikut menghitung.',
    'Nama bulan di atas peta CBM terisi otomatis per baris rak. Bisa diganti lewat pilihan di selnya.',
    a.arah === 'Y' ? 'Peta dilihat dari atas seperti denah. Satu kolom = satu baris rak, satu sel = satu bay.' : 'Peta dilihat dari atas, diputar 90°: sisi atas peta = sisi kanan denah. Satu kolom = satu baris rak, satu sel = satu bay.',
    'Angka kecil di antara baris rak = lebar gangway dalam meter. Celah tipis = row spacer yang lebih lebar.',
    ...(o.gambar ? ['Gambar denah memakai nomor, angka PP, dan warna yang sama dengan peta PP; dibuat dari model saat ekspor.'] : []),
    ...(a.cbmBeda ? ['Isi palet antar rak berbeda; CBM per PP di atas adalah rata-ratanya.'] : []),
    ...(a.adaLantai ? [] : ['Lantai belum digambar di model; P dan L diambil dari batas rak.']),
    ...(o.blok > 0 ? [`Blok tumpuk ${o.blok.toLocaleString('id-ID')} PP di model tidak termasuk di peta ini.`] : []),
  ];
  catatan.forEach((v, i) => t(`B${rb + 3 + i}`, v, { b: false, al: 'left', size: 9, color: 'FF595959' }));

  // --- peta PP dan peta CBM
  let no = 0;
  let urut = 0;
  const kolAda = adaKol.map((i) => huruf(k0 + i));
  a.kolom.forEach((k, i) => {
    const c = huruf(k0 + i);
    if (k.celah) return;
    if (!k.bay) {
      t(`${c}${p0 - 1}`, bulat(k.lorong), { size: 6, b: false, color: ABU, f: '0.0#' });
      return;
    }
    t(`${c}${p0 - 1}`, ++no, { size: 9, bold: true, b: false, color: TEPI });
    k.bay.forEach((key, j) => {
      if (!key) return;
      const tp = alamatTipe.get(key);
      const warna = kodeHasil[urut] === 'Sisa' ? HIJAU : WARNA[bulan.indexOf(kodeHasil[urut])];
      t(`${c}${p0 + j}`, F(tp.ref, ppTipe.get(key)), { f: '0', fill: tp.warna, bold: true, size: 9 });
      t(`${c}${c0 + j}`, F(`${c}${p0 + j}*$C$9`, ppTipe.get(key) * o.cbm), { f: '0.0', fill: warna, bold: true, size: 9 });
    });
    const warna = kodeHasil[urut] === 'Sisa' ? HIJAU : WARNA[bulan.indexOf(kodeHasil[urut])];
    t(`${c}${T}`, F(`SUM(${c}${c0}:${c}${c1})`, cap[i]), { f: N0, bold: true, size: 9, fill: warna });
    const kiri = kolAda[urut - 1];
    const kanan = kolAda[urut + 1];
    const sisa = kanan ? `SUM(${kanan}${T}:$${Z}${T})` : '0';
    const pakai = kiri ? `SUM($${A}${T}:${kiri}${T})-SUMIF($${A}${kode}:${kiri}${kode},"Sisa",$${A}${T}:${kiri}${T})` : '0';
    t(`${c}${kode}`, F(`IF(${sisa}>=$C$${rp + 1},"Sisa",INDEX($${Ba}$${rp}:$${Bz}$${rp},MIN(${nb},1+SUMPRODUCT(--($${Ba}$${rp + 3}:$${Bz}$${rp + 3}<=${pakai}+0.000001)))))`, kodeHasil[urut]), { size: 8, bold: true, fill: warna });
    ws.getCell(`${c}${kode}`).dataValidation = { type: 'list', allowBlank: false, showErrorMessage: false, formulae: [`"Sisa,${bulan.join(',')}"`] };
    urut++;
  });
  // garis kosong = lorong yang memotong semua baris
  for (const q of [p0, c0]) {
    for (let j = 0; j < n; j++) {
      if (a.kolom.some((k) => k.bay && k.bay[j])) continue;
      if (nk > 1) ws.mergeCells(`${A}${q + j}:${Z}${q + j}`);
      t(`${A}${q + j}`, 'lorong tengah', { b: false, size: 8, italic: true, color: ABU });
    }
  }
  // nomor bay (1 = paling depan), sisi depan/belakang, dan tanda underpass; sama dengan yang tertulis di gambar denah
  const kn = huruf(akhirKiri + 1);
  const bayAda = a.garisC.filter((x) => x !== null).length;
  const naik = garisUnderpass(a).map((x) => a.garisC.findIndex((y) => y !== null && Math.abs(y - x.c) < a.pitch * 0.4)).filter((j) => j >= 0);
  const sisi = a.arah === 'Y' ? ['BELAKANG', 'DEPAN'] : ['KANAN', 'KIRI'];
  for (const q of [p0, c0]) {
    let nomor = bayAda;
    a.garisC.forEach((x, j) => x !== null && t(`${kn}${q + j}`, nomor--, { size: 8, b: false, color: ABU }));
    for (const j of naik) t(`${huruf(kz + 1)}${q + j}`, '◄ UNDERPASS', { size: 9, bold: true, b: false, al: 'left', color: 'FFB45309' });
    t(`${A}${q === p0 ? 1 : kode - 1}`, `▲ ${sisi[0]}`, { size: 9, bold: true, b: false, al: 'left', color: TEPI });
    t(`${A}${q + n}`, `▼ ${sisi[1]}`, { size: 9, bold: true, b: false, al: 'left', color: TEPI });
  }
  // warna mengikuti kode bulan (juga saat kode diganti lewat pilihan)
  let pr = 1;
  const aturan = (ref, awal, isiAngka) => {
    const kond = (x) => (isiAngka ? `AND(ISNUMBER(${awal}),${A}$${kode}=${x})` : `${A}$${kode}=${x}`);
    ws.addConditionalFormatting({
      ref,
      rules: ['"Sisa"', ...BL.map((c) => `$${c}$${rp}`)].map((x, i) => ({ type: 'expression', priority: pr++, formulae: [kond(x)], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: i ? WARNA[i - 1] : HIJAU } } } })),
    });
  };
  aturan(`${A}${kode}:${Z}${kode}`, `${A}${kode}`, false);
  aturan(`${A}${T}:${Z}${T}`, `${A}${T}`, true);
  aturan(`${A}${c0}:${Z}${c1}`, `${A}${c0}`, true);

  // --- kotak total & bilah bulan
  const kotak = (ka, kb, r, v, x) => {
    const bingkai = x.tepi;
    if (kb > ka) ws.mergeCells(r, ka, r, kb);
    t(huruf(ka) + r, v, { ...x, b: false });
    if (bingkai) for (let q = ka; q <= kb; q++) ws.getCell(r, q).border = { top: tipis, bottom: tipis, ...(q === ka ? { left: tipis } : {}), ...(q === kb ? { right: tipis } : {}) };
  };
  kotak(k0, k0 + 2, p1 + 2, 'PP', { fill: BIRU2, bold: true, tepi: true });
  kotak(k0 + 3, k0 + 8, p1 + 2, F('C7', totalPP), { f: N0, fill: BIRU[0], bold: true, tepi: true, al: 'right' });
  const lb = lebar / (nb + 1);
  const g = T + 2;
  const sisaCBM = totalCBM - terpakai;
  for (let i = 0; i <= nb; i++) {
    const ka = k0 + Math.round(i * lb);
    const kb = k0 + Math.round((i + 1) * lb) - (i < nb ? 2 : 1);
    const c = i ? BL[i - 1] : null;
    const w = i ? WARNA[i - 1] : HIJAU;
    kotak(ka, kb, g, c ? F(`${c}${rp}`, bulan[i - 1]) : 'Sisa', { fill: w, bold: true, size: 9 });
    kotak(ka, kb, g + 1, c ? F(`${c}${rp + 2}`, nyata[i - 1]) : F(`SUMIF(${KR},"Sisa",${TR})`, sisaCBM), { f: NG, fill: w, bold: true });
  }
  const m = k0 + Math.round(lb) - 2;
  kotak(k0, m, g + 3, F(`${A}${g + 1}`, sisaCBM), { f: '"Sisa "#,##0;;"Sisa -"', fill: HIJAU2, bold: true });
  kotak(m + 2, kz, g + 3, F(`C${rp + 2}`, terpakai), { f: '"Terpakai "#,##0" CBM";;"Belum ada rencana"', fill: BAR, bold: true });
  kotak(k0, k0 + 2, g + 5, 'CBM', { fill: HIJAU, bold: true, tepi: true });
  kotak(k0 + 3, k0 + 8, g + 5, F('C8', totalCBM), { f: N0, fill: HIJAU2, bold: true, tepi: true, al: 'right' });
  const akhir = Math.max(g + 5, rb + 3 + catatan.length);
  for (let r = 1; r <= akhir; r++) ws.getRow(r).height = 15;
  ws.pageSetup = { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 }, printArea: `A1:${huruf(kz + 1)}${akhir}` };
  return { nama: ws.name, plan: `C${rp + 1}`, target: `C${rp + 4}`, barisPP: `${A}${T}:${Z}${T}`, bay: `${A}${p0}:${Z}${p1}`, sqm, pp: totalPP, cbmPP: o.cbm, cbm: totalCBM, rencana: plan, tujuan: o.target > 0 ? o.target : 0, baris: a.baris, jumlahBay: a.jumlahBay };
}

function lembarRingkasan(wb, ws, S, o) {
  const t = penulis(ws);
  const F = (formula, result) => ({ formula, result });
  [2, 40, 13, 12, 10, 14, 12, 14, 18, 16, 14, 16].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  t('B2', `Ringkasan PP dan CBM · ${o.judul}`, { bold: true, size: 14, b: false, al: 'left' });
  ['Layout', 'Luas (Sqm)', 'Baris rak', 'Bay', 'PP', 'CBM / PP', 'CBM', 'Rencana inbound', 'GAP rencana', 'Target CBM', 'GAP target'].forEach((v, i) => t(huruf(2 + i) + 4, v, { bold: true, fill: BIRU2 }));
  const selisih = (r, a, b, x, y) => F(`IF(${b}${r}>0,${a}${r}-${b}${r},"-")`, y > 0 ? x - y : '-');
  S.forEach((s, i) => {
    const r = 5 + i;
    const q = `'${s.nama}'!`;
    t(`B${r}`, s.nama, { al: 'left', indent: 1 });
    t(`C${r}`, F(`${q}C6`, s.sqm), { f: N0 });
    t(`D${r}`, F(`COUNT(${q}${s.barisPP})`, s.baris), { f: N0 });
    t(`E${r}`, F(`COUNT(${q}${s.bay})`, s.jumlahBay), { f: N0 });
    t(`F${r}`, F(`${q}C7`, s.pp), { f: N0, bold: true });
    t(`G${r}`, F(`${q}C9`, s.cbmPP), { f: '0.00' });
    t(`H${r}`, F(`${q}C8`, s.cbm), { f: N0, bold: true });
    t(`I${r}`, F(`${q}${s.plan}`, s.rencana), { f: NG });
    t(`J${r}`, selisih(r, 'H', 'I', s.cbm, s.rencana), { f: NG, bold: true });
    t(`K${r}`, F(`${q}${s.target}`, s.tujuan), { f: NG });
    t(`L${r}`, selisih(r, 'H', 'K', s.cbm, s.tujuan), { f: NG, bold: true });
  });
  const z = 4 + S.length;
  let r = z + 1;
  if (S.length > 1) {
    const jml = (k) => S.reduce((s, x) => s + x[k], 0);
    t(`B${r}`, 'Semua area', { al: 'left', indent: 1, bold: true, fill: BIRU[0] });
    for (const [c, k] of [['C', 'sqm'], ['D', 'baris'], ['E', 'jumlahBay'], ['F', 'pp'], ['H', 'cbm'], ['I', 'rencana'], ['K', 'tujuan']]) t(`${c}${r}`, F(`SUM(${c}5:${c}${z})`, jml(k)), { f: 'IK'.includes(c) ? NG : N0, bold: true, fill: BIRU[0] });
    t(`G${r}`, F(`IF(F${r}>0,H${r}/F${r},0)`, jml('pp') ? jml('cbm') / jml('pp') : 0), { f: '0.00', fill: BIRU[0] });
    t(`J${r}`, selisih(r, 'H', 'I', jml('cbm'), jml('rencana')), { f: NG, bold: true, fill: BIRU[0] });
    t(`L${r}`, selisih(r, 'H', 'K', jml('cbm'), jml('tujuan')), { f: NG, bold: true, fill: BIRU[0] });
    r++;
  }
  ['CBM = PP × CBM per PP. GAP = CBM − rencana atau target; merah berarti kurang.', `CBM per PP dan rencana diubah di lembar mapping masing-masing (sel kuning). Diekspor dari Esa, ${o.tanggal.toLocaleDateString('id-ID', { timeZone: 'UTC' })}.`, ...(o.blok > 0 ? [`Blok tumpuk ${o.blok.toLocaleString('id-ID')} PP di model tidak termasuk.`] : [])].forEach((v, i) => t(`B${r + 1 + i}`, v, { b: false, al: 'left', size: 9, color: 'FF595959' }));
  for (let i = 4; i < r; i++) ws.getRow(i).height = 20;
  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

// opsi: { judul, cbm, tinggiTepi, tinggiTengah, dock, bulanAwal (0-11), kop{}, tanggal, area: [{ nama, rencana[], target, gambar }] }
export async function buildMappingWorkbook(data, opsi) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Esa';
  wb.created = new Date();
  const sekarang = opsi.tanggal || new Date();
  const tanggal = new Date(Date.UTC(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate()));
  const ringkas = data.area.length > 1 ? wb.addWorksheet('Ringkasan', { views: [{ showGridLines: false }], properties: { tabColor: { argb: BIRU2 } } }) : null;
  const S = data.area.map((a, i) => {
    const o = opsi.area[i] || {};
    return lembarMapping(wb, a, {
      nama: o.nama || `Area ${i + 1}`,
      judul: `${opsi.judul} · ${o.nama || `Area ${i + 1}`}`,
      cbm: opsi.cbm > 0 ? opsi.cbm : bulat(a.cbm),
      rencana: o.rencana || [],
      target: o.target || 0,
      gambar: o.gambar || null,
      bulanAwal: opsi.bulanAwal || 0,
      tinggiTepi: opsi.tinggiTepi || 0,
      tinggiTengah: opsi.tinggiTengah || 0,
      dock: opsi.dock || 0,
      kop: opsi.kop || {},
      tanggal,
      nomor: i + 1,
      blok: data.blok,
    });
  });
  if (ringkas) lembarRingkasan(wb, ringkas, S, { judul: opsi.judul, tanggal, blok: data.blok });
  const buf = await wb.xlsx.writeBuffer();
  return { data: new Uint8Array(buf), lembar: S };
}
