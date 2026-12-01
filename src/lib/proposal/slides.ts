'use client';
// Slide proyek untuk PPT proposal — gaya mengikuti Company Profile LX Pantos: judul "Topik: Sorotan merah",
// kartu abu gelap ber-ikon, kotak angka merah dengan ikon, pita bawah ber-ikon. Semua teks, tabel & bentuk bisa diedit.
// Header (logo LX, "Indonesia", tagline) datang dari layout "MAIN" template saat digabung.
import type { HasilTender } from '@/lib/engine/index.ts';
import type { TenderRow } from '@/lib/tender';
import { siapkanIkon } from '@/lib/proposal/ikon';

export interface GambarProposal { data: string; w: number; h: number }   // data = dataURL
export interface DataProposal { t: TenderRow; h: HasilTender; layout?: GambarProposal | null; fotoGudang?: GambarProposal | null }

const INK = '3A3330', RED = 'AA2D2A', GRAY = '756762', DARK = '4A403C', LIGHT = 'F6F2F1', PALE = 'EBE5E5', LINE = 'D8CECC', WHITE = 'FFFFFF', MUTED = 'A59C99';
const FONT = 'Arial';
const X0 = 0.45, XR = 12.88, LEBAR = XR - X0, Y0 = 1.9, YB = 6.32;   // area isi: Y0 … YB (pita bawah di 6.48)

const f0 = (n: number | null | undefined) => Math.round(Number(n) || 0).toLocaleString('en-US');
const f1 = (n: number | null | undefined) => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('en-US');
const idr = (n: number | null | undefined) => `IDR ${f0(n)}`;
const UOM_EN: Record<string, string> = { palet: 'pallet', pallet: 'pallet', karton: 'carton', dus: 'carton', case: 'case', pcs: 'pcs', bag: 'bag', sak: 'bag', ton: 'ton', cbm: 'CBM', liter: 'liter',
  pail: 'pail', drum: 'drum', ibc: 'IBC', pack: 'pack', roll: 'roll', order: 'order', line: 'order line', lokasi: 'location', 'm²': 'm²', m2: 'm²', unit: 'unit', kg: 'kg' };
const uomEn = (u: string | null | undefined) => UOM_EN[(u ?? '').trim().toLowerCase()] ?? (u ?? '-');
const ARUS_EN: Record<string, string> = { inbound: 'Inbound', outbound: 'Outbound', storage: 'Storage', vas: 'VAS' };
const LAYANAN_EN: Record<string, string> = { storage: 'Storage', handling_in: 'Handling In', handling_out: 'Handling Out', vas: 'Value Added Service', manajemen: 'Management fee' };
const IKON_LAYANAN: Record<string, string> = { storage: 'rak', handling_in: 'truk', handling_out: 'kotak', vas: 'bintang', manajemen: 'dokumen' };
const ASET_EN: Record<string, string> = { Rental: 'Rental warehouse', 'Own Asset': 'LX Pantos own asset', 'Built-to-Suit': 'Built-to-suit' };
const tgl = (s: string | null | undefined) => { if (!s) return 'To be confirmed'; const d = new Date(s); return isNaN(+d) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Pres = any; type Sld = any;
let IK = new Map<string, string>();

export async function buatSlideProyek(d: DataProposal, ids: string[]): Promise<{ buf: ArrayBuffer; ids: string[] }> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  IK = await siapkanIkon([RED, WHITE, GRAY]);
  const pres: Pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.author = 'LX Pantos Indonesia'; pres.company = 'PT LX Pantos Indonesia'; pres.title = `Proposal — ${d.t.customer}`;
  const dibuat: string[] = [];
  for (const id of ids) {
    const f = PEMBUAT[id];
    if (!f) continue;
    const s = pres.addSlide();
    s.background = { color: WHITE };
    f(pres, s, d);
    dibuat.push(id);
  }
  const buf = await pres.write({ outputType: 'arraybuffer' });
  return { buf: buf as ArrayBuffer, ids: dibuat };
}

// ---------------------------------------------------------------- komponen
function ikon(s: Sld, nama: string, x: number, y: number, uk: number, warna = RED) {
  const d = IK.get(`${nama}|${warna}`);
  if (d) s.addImage({ data: d, x, y, w: uk, h: uk });
}
function bulat(pres: Pres, s: Sld, nama: string, x: number, y: number, d: number, bg = WHITE, fg = RED) {
  s.addShape(pres.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color: bg }, line: { color: bg === WHITE ? LINE : bg, width: 0.75 } });
  ikon(s, nama, x + d * 0.22, y + d * 0.22, d * 0.56, fg);
}
function judul(s: Sld, a: string, b: string, sub: string) {
  s.addText([{ text: `${a}: `, options: { color: INK } }, { text: b, options: { color: RED } }],
    { x: X0, y: 0.78, w: 11.4, h: 0.62, fontFace: FONT, fontSize: 28, bold: true, margin: 0, valign: 'middle', fit: 'shrink' });
  s.addText(sub, { x: X0, y: 1.38, w: LEBAR, h: 0.36, fontFace: FONT, fontSize: 14, color: GRAY, margin: 0, valign: 'middle' });
}
function kepalaKartu(pres: Pres, s: Sld, x: number, y: number, w: number, teks: string, ik?: string) {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h: 0.42, fill: { color: DARK }, line: { color: DARK }, rectRadius: 0.06 });
  if (ik) ikon(s, ik, x + 0.13, y + 0.08, 0.26, WHITE);
  s.addText(teks, { x: x + (ik ? 0.48 : 0.15), y, w: w - (ik ? 0.6 : 0.3), h: 0.42, fontFace: FONT, fontSize: 13.5, bold: true, color: WHITE, margin: 0, valign: 'middle' });
}
function panel(pres: Pres, s: Sld, x: number, y: number, w: number, h: number, warna = LIGHT) {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, fill: { color: warna }, line: { color: warna }, rectRadius: 0.06 });
}
/** Kotak angka seperti "Key Facts" company profile: ikon merah, angka besar merah, label. */
function stat(pres: Pres, s: Sld, x: number, y: number, w: number, h: number, angka: string, label: string, ik?: string) {
  panel(pres, s, x, y, w, h);
  const ui = Math.min(0.44, h * 0.3);
  if (ik) ikon(s, ik, x + (w - ui) / 2, y + 0.12, ui, RED);
  const ya = y + (ik ? 0.12 + ui + 0.02 : 0.1);
  s.addText(angka, { x: x + 0.08, y: ya, w: w - 0.16, h: h * 0.3, fontFace: FONT, fontSize: 21, bold: true, color: RED, align: 'center', valign: 'middle', margin: 0, fit: 'shrink' });
  s.addText(label, { x: x + 0.08, y: ya + h * 0.3, w: w - 0.16, h: y + h - (ya + h * 0.3) - 0.06, fontFace: FONT, fontSize: 10, color: INK, align: 'center', valign: 'top', margin: 0 });
}
/** Baris ikon: lingkaran ikon + label merah + nilai. */
function barisIkon(pres: Pres, s: Sld, x: number, y: number, w: number, h: number, ik: string, label: string, nilai: string) {
  bulat(pres, s, ik, x, y + (h - 0.4) / 2, 0.4, LIGHT, RED);
  s.addText([{ text: `${label}  `, options: { bold: true, color: RED, fontSize: 10.5 } }, { text: nilai, options: { color: INK, fontSize: 11.5 } }],
    { x: x + 0.52, y, w: w - 0.52, h, fontFace: FONT, valign: 'middle', margin: 0, fit: 'shrink' });
}
/** Kotak info kecil: ikon + label abu + nilai tebal. */
function info(pres: Pres, s: Sld, x: number, y: number, w: number, h: number, ik: string, label: string, nilai: string) {
  panel(pres, s, x, y, w, h);
  ikon(s, ik, x + 0.14, y + 0.14, 0.32, RED);
  s.addText(label, { x: x + 0.56, y: y + 0.1, w: w - 0.66, h: 0.32, fontFace: FONT, fontSize: 9.5, color: GRAY, margin: 0, valign: 'middle' });
  s.addText(nilai, { x: x + 0.14, y: y + 0.5, w: w - 0.28, h: h - 0.58, fontFace: FONT, fontSize: 12.5, bold: true, color: INK, margin: 0, valign: 'top', fit: 'shrink' });
}
/** Pita bawah seperti company profile: label merah ber-ikon + poin ber-ikon. */
function pita(pres: Pres, s: Sld, label: string, ikLabel: string, items: [string, string][]) {
  s.addShape(pres.ShapeType.roundRect, { x: X0, y: 6.48, w: LEBAR, h: 0.72, fill: { color: LIGHT }, line: { color: LIGHT }, rectRadius: 0.06 });
  s.addShape(pres.ShapeType.homePlate, { x: X0, y: 6.48, w: 2.75, h: 0.72, fill: { color: RED }, line: { color: RED } });
  ikon(s, ikLabel, X0 + 0.17, 6.6, 0.48, WHITE);
  s.addText(label, { x: X0 + 0.8, y: 6.48, w: 1.75, h: 0.72, fontFace: FONT, fontSize: 12.5, bold: true, color: WHITE, margin: 0, valign: 'middle' });
  const x1 = X0 + 2.95, lebar = (XR - x1 - 0.1) / Math.max(1, items.length);
  items.forEach(([ik, t], i) => {
    if (i > 0) s.addShape(pres.ShapeType.line, { x: x1 + i * lebar - 0.08, y: 6.65, w: 0, h: 0.38, line: { color: LINE, width: 0.75 } });
    ikon(s, ik, x1 + i * lebar, 6.62, 0.42, GRAY);
    s.addText(t, { x: x1 + i * lebar + 0.5, y: 6.52, w: lebar - 0.62, h: 0.64, fontFace: FONT, fontSize: 9.5, color: INK, margin: 0, valign: 'middle' });
  });
}
type Sel = string | { text: string; options?: Record<string, unknown> };
function tabel(s: Sld, x: number, y: number, w: number, header: string[], rows: Sel[][], colW?: number[], opsi: { size?: number; kanan?: number[]; h?: number } = {}) {
  const size = opsi.size ?? 10.5;
  const kanan = new Set(opsi.kanan ?? []);
  const body = rows.map((r, i) => r.map((c, j) => {
    const o = typeof c === 'string' ? { text: c, options: {} } : { text: c.text, options: c.options ?? {} };
    return { text: o.text, options: { fill: { color: i % 2 ? LIGHT : WHITE }, color: INK, align: kanan.has(j) ? 'right' : 'left', ...o.options } };
  }));
  const hdr = header.map((t, j) => ({ text: t, options: { bold: true, color: WHITE, fill: { color: DARK }, align: kanan.has(j) ? 'right' : 'left' } }));
  s.addTable([hdr, ...body], { x, y, w, colW, fontFace: FONT, fontSize: size, border: { type: 'solid', pt: 0.5, color: LINE }, margin: [3, 6, 3, 6], valign: 'middle', autoPage: false, rowH: opsi.h ?? 0.3 });
  return y + (rows.length + 1) * (opsi.h ?? 0.3);
}
function gambar(s: Sld, g: GambarProposal, x: number, y: number, w: number, h: number, isi = false) {
  // isi = true → gambar mengisi kotak (dipotong), false → muat utuh di tengah
  if (isi) { s.addImage({ data: g.data.replace(/^data:/, ''), x, y, w, h, sizing: { type: 'cover', w, h } }); return; }
  const sk = Math.min(w / g.w, h / g.h), gw = g.w * sk, gh = g.h * sk;
  s.addImage({ data: g.data.replace(/^data:/, ''), x: x + (w - gw) / 2, y: y + (h - gh) / 2, w: gw, h: gh });
}
/** Label merah miring di bawah foto (seperti "LX Pantos Indonesia – Head Office" di company profile). */
function labelFoto(pres: Pres, s: Sld, x: number, y: number, w: number, judulL: string, sub: string, ik = 'pin') {
  s.addShape(pres.ShapeType.parallelogram, { x: x - 0.4, y, w, h: 0.68, fill: { color: RED }, line: { color: RED } });
  s.addShape(pres.ShapeType.rect, { x: x - 0.02, y, w: 0.3, h: 0.68, fill: { color: RED }, line: { color: RED } });
  ikon(s, ik, x + 0.12, y + 0.14, 0.4, WHITE);
  s.addText([{ text: judulL, options: { bold: true, fontSize: 13, breakLine: true } }, { text: sub, options: { fontSize: 10 } }],
    { x: x + 0.62, y: y + 0.04, w: w - 1.2, h: 0.6, fontFace: FONT, color: WHITE, margin: 0, valign: 'middle', fit: 'shrink' });
}

// ---------------------------------------------------------------- data turunan
function ringkas(d: DataProposal) {
  const { t, h } = d;
  const vol = (a: string) => h.volume.find(v => v.arus === a);
  const sto = vol('storage'), inb = vol('inbound'), out = vol('outbound');
  const mpAktif = h.manpower.filter(m => m.headcount > 0);
  const mheAktif = h.mhe.filter(m => m.unit > 0);
  const s0 = h.simulasi[0];
  const ex = h.space.excel;
  const rak = [ex.sd.ppReq > 0 ? 'selective rack' : '', ex.dd.ppReq > 0 ? 'double-deep rack' : '', ex.block.ppReq > 0 ? 'block stacking' : '', ex.floor.ppReq > 0 ? 'floor pallet' : ''].filter(Boolean).join(' + ');
  return { t, h, sto, inb, out, mpAktif, mheAktif, s0, ex, rak, gd: t.asumsi.gudang ?? null,
    lokasi: `${t.kab_kota}, ${t.provinsi}`, kontrak: `${t.durasi_kontrak_bulan} months`,
    pola: `${t.jumlah_shift} shift × ${f1(t.jam_kerja_per_shift || t.jam_efektif_per_shift)} hours, ${t.hari_kerja_per_minggu} days/week` };
}

// ---------------------------------------------------------------- slide
const PEMBUAT: Record<string, (pres: Pres, s: Sld, d: DataProposal) => void> = {
  exec(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Executive Summary', r.t.customer, `Warehouse & distribution solution in ${r.lokasi} — ${r.kontrak} contract, ${ASET_EN[r.t.skenario_aset] ?? r.t.skenario_aset}`);
    // angka kunci
    const tiles: [string, string, string][] = [[`${f0(r.h.space.totalM2)} m²`, 'Warehouse area', 'gudang'], [f0(r.h.space.ppDesain), 'Pallet positions', 'rak'],
      [f0(r.h.totalHeadcount), 'Dedicated people', 'orang'], [r.s0 ? idr(r.s0.pendapatanBulan) : '-', 'Est. monthly charge at MGV (excl. VAT)', 'harga']];
    const tw = (LEBAR - 0.36) / 4;
    tiles.forEach(([a, b, ik], i) => stat(pres, s, X0 + i * (tw + 0.12), Y0, tw, 1.45, a, b, ik));
    // kebutuhan vs solusi
    const yk = Y0 + 1.6, wk = (LEBAR - 0.23) / 2, x2 = X0 + wk + 0.23;
    kepalaKartu(pres, s, X0, yk, wk, 'Your Requirements', 'target');
    kepalaKartu(pres, s, x2, yk, wk, 'Our Solution', 'cek');
    const req: [string, string, string][] = [];
    if (r.sto) req.push(['palet', 'Storage', `peak ${f0(r.sto.peakBulan)} ${uomEn(r.sto.uom)} · average ${f0(r.sto.rataRataBulan)}`]);
    if (r.inb) req.push(['truk', 'Inbound', `${f0(r.inb.rataRataBulan)} ${uomEn(r.inb.uom)}/month · peak ${f0(r.inb.peakBulan)}`]);
    if (r.out) req.push(['kotak', 'Outbound', `${f0(r.out.rataRataBulan)} ${uomEn(r.out.uom)}/month · peak ${f0(r.out.peakBulan)}`]);
    req.push(['jam', 'Operation', r.pola]);
    req.push(['kalender', 'Go-live', tgl(r.t.tanggal_go_live)]);
    const sol: [string, string, string][] = [
      ['gudang', 'Warehouse', `${f0(r.h.space.totalM2)} m² ${r.t.skema === 'Shared' ? 'shared' : 'dedicated'} facility, ${r.t.kab_kota}`],
      ['rak', 'Storage', `${f0(r.h.space.ppDesain)} pallet positions${r.rak ? ` · ${r.rak}` : ''}`],
      ['orang', 'Team', `${f0(r.h.totalHeadcount)} people across ${r.mpAktif.length} roles`],
      ['forklift', 'Equipment', r.mheAktif.length ? r.mheAktif.map(m => `${f0(m.unit)} × ${m.nama}`).join(', ') : 'manual handling'],
      ['monitor', 'System', 'integrated WMS, real-time inventory visibility'],
    ];
    const rh = (YB - (yk + 0.5)) / 5;
    req.forEach(([ik, a, b], i) => barisIkon(pres, s, X0 + 0.05, yk + 0.5 + i * rh, wk - 0.1, rh, ik, a, b));
    sol.forEach(([ik, a, b], i) => barisIkon(pres, s, x2 + 0.05, yk + 0.5 + i * rh, wk - 0.1, rh, ik, a, b));
    pita(pres, s, 'Why this solution', 'bintang', [['grafik', 'Designed from your volume & SKU data'], ['layer', 'Right-sized space & manpower'], ['monitor', 'Integrated WMS / TMS'], ['kalender', `Go-live: ${tgl(r.t.tanggal_go_live)}`]]);
  },

  'req-umum'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Customer Requirement', 'General & Specific', 'Our understanding of your operation, scope and expectations');
    const w1 = 7.3;
    kepalaKartu(pres, s, X0, Y0, w1, 'General Requirement', 'dokumen');
    const it: [string, string, string][] = [
      ['gudang', 'Customer', r.t.customer], ['bintang', 'Industry', r.t.industri ?? '-'], ['pin', 'Location', r.lokasi],
      ['layer', 'Operation scheme', r.t.skema === 'Shared' ? 'Shared warehouse' : 'Dedicated warehouse'], ['kotak', 'Asset scenario', ASET_EN[r.t.skenario_aset] ?? r.t.skenario_aset], ['dokumen', 'Contract period', r.kontrak],
      ['kalender', 'Target go-live', tgl(r.t.tanggal_go_live)], ['jam', 'Working pattern', r.pola], ['harga', 'Payment term', `${r.t.payment_term_hari} days`],
    ];
    const iw = (w1 - 0.24) / 3, ih = (YB - (Y0 + 0.55) - 0.24) / 3;
    it.forEach(([ik, a, b], i) => info(pres, s, X0 + (i % 3) * (iw + 0.12), Y0 + 0.55 + Math.floor(i / 3) * (ih + 0.12), iw, ih, ik, a, b));
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, Y0, w2, 'Product Profile', 'kotak');
    const pr = (r.t.asumsi.produk ?? []).filter(p => p.nama || p.kode).slice(0, 5);
    let yk: number;
    if (pr.length) yk = tabel(s, x2, Y0 + 0.5, w2, ['Product / SKU', 'UoM', '/ pallet', 'kg'], pr.map(p => [p.nama || p.kode, uomEn(p.uom), f0(p.upp), f1(p.beratKg)]), [w2 - 2.6, 0.9, 0.85, 0.85], { size: 9.5, kanan: [2, 3], h: 0.28 }) + 0.2;
    else { s.addText('[Product data to be completed — SKU list, dimension, weight per unit]', { x: x2, y: Y0 + 0.55, w: w2, h: 0.5, fontFace: FONT, fontSize: 10.5, color: GRAY }); yk = Y0 + 1.15; }
    kepalaKartu(pres, s, x2, yk, w2, 'Specific Requirement', 'target');
    const khusus: string[] = [];
    if (r.h.volume.some(v => v.arus === 'vas' && v.peakBulan > 0)) khusus.push('Value added services (VAS) in scope');
    if (r.t.skema !== 'Shared') khusus.push('Dedicated team & storage area');
    khusus.push('[Add customer-specific needs — temperature, DG, security, reporting]');
    const kh = Math.min(0.5, (YB - yk - 0.5) / khusus.length);
    khusus.forEach((k, i) => { ikon(s, 'cek', x2 + 0.05, yk + 0.55 + i * kh + (kh - 0.26) / 2, 0.26, RED); s.addText(k, { x: x2 + 0.4, y: yk + 0.55 + i * kh, w: w2 - 0.45, h: kh, fontFace: FONT, fontSize: 10.5, color: k.startsWith('[') ? GRAY : INK, margin: 0, valign: 'middle' }); });
    pita(pres, s, 'Scope of Service', 'kotak', [['truk', 'Receiving & put-away'], ['rak', 'Storage & inventory control'], ['kotak', 'Picking & dispatch'], [r.h.volume.some(v => v.arus === 'vas') ? 'bintang' : 'grafik', r.h.volume.some(v => v.arus === 'vas') ? 'Value added services' : 'Reporting & KPI']]);
  },

  'req-vol'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Volume Profile', 'Storage & Throughput', 'Inventory and handling volume used to size space, manpower and equipment');
    const w1 = 8.6;
    kepalaKartu(pres, s, X0, Y0, w1, 'Volume per Month', 'grafik');
    const urut = ['storage', 'inbound', 'outbound', 'vas'];
    const vs = [...r.h.volume].sort((a, b) => urut.indexOf(a.arus) - urut.indexOf(b.arus));
    const yT = tabel(s, X0, Y0 + 0.5, w1, ['Flow', 'UoM', 'Average', 'Peak', 'MGV', 'Design / day'],
      vs.map(v => [{ text: ARUS_EN[v.arus] ?? v.arus, options: { bold: true } }, uomEn(v.uom), f0(v.rataRataBulan), f0(v.peakBulan), f0(v.komitmenBulan), v.arus === 'storage' ? f0(v.peakBulan) : f0(v.desainPerHari)]),
      [1.7, 1.2, 1.4, 1.4, 1.4, 1.5], { kanan: [2, 3, 4, 5] });
    const dataGrafik = vs.filter(v => v.arus !== 'storage');
    if (dataGrafik.length) {
      const lab = dataGrafik.map(v => `${ARUS_EN[v.arus] ?? v.arus} (${uomEn(v.uom)})`);
      s.addChart(pres.ChartType.bar, [
        { name: 'Average / month', labels: lab, values: dataGrafik.map(v => Math.round(v.rataRataBulan)) },
        { name: 'Peak / month', labels: lab, values: dataGrafik.map(v => Math.round(v.peakBulan)) },
        { name: 'MGV / month', labels: lab, values: dataGrafik.map(v => Math.round(v.komitmenBulan)) },
      ], { x: X0, y: yT + 0.15, w: w1, h: Math.max(1.6, YB - yT - 0.15), barDir: 'col', barGrouping: 'clustered', barGapWidthPct: 60,
        chartColors: [LINE, RED, GRAY], showLegend: true, legendPos: 't', legendFontSize: 9, legendFontFace: FONT, showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 8, dataLabelFormatCode: '#,##0', dataLabelColor: INK,
        catAxisLabelFontSize: 9.5, catAxisLabelFontFace: FONT, catAxisLabelColor: INK, valAxisMinVal: 0, valAxisLabelFontSize: 8, valAxisLabelColor: GRAY, valAxisLabelFormatCode: '#,##0', valGridLine: { color: 'EEEEEE', size: 0.5 }, catGridLine: { style: 'none' } });
    }
    const x2 = X0 + w1 + 0.23, w2 = XR - x2, n = 4, th = (YB - Y0 - (n - 1) * 0.12) / n;
    const tiles: [string, string, string][] = [[f0(r.h.space.ppDesain), 'Peak pallet positions (design)', 'rak'],
      [r.inb ? f0(r.inb.desainPerHari) : '-', `Inbound / day (${uomEn(r.inb?.uom)})`, 'truk'], [r.out ? f0(r.out.desainPerHari) : '-', `Outbound / day (${uomEn(r.out?.uom)})`, 'kotak'],
      [f1(r.h.kalender.hariOperasionalBulan), 'Operating days / month', 'kalender']];
    tiles.forEach(([a, b, ik], i) => stat(pres, s, x2, Y0 + i * (th + 0.12), w2, th, a, b, ik));
    pita(pres, s, 'Sizing Basis', 'target', [['rak', 'Peak → capacity & staging'], ['orang', 'Average → manpower plan'], ['harga', 'MGV → rate card basis'], ['kalender', `${f1(r.h.kalender.hariOperasionalBulan)} operating days / month`]]);
  },

  'sol-wh'(pres, s, d) {
    const r = ringkas(d);
    const gd = r.gd;
    judul(s, 'Solution', 'Warehouse Facility', gd ? `${gd.nama} — ${gd.kab_kota}, ${gd.provinsi}` : `Proposed facility in ${r.lokasi}`);
    const w1 = 7.2, hF = YB - Y0;
    if (d.fotoGudang) gambar(s, d.fotoGudang, X0, Y0, w1, hF, true);
    else {
      panel(pres, s, X0, Y0, w1, hF, PALE);
      ikon(s, 'gudang', X0 + w1 / 2 - 0.9, Y0 + hF / 2 - 1.25, 1.8, MUTED);
      s.addText('[Insert warehouse photo]', { x: X0, y: Y0 + hF / 2 + 0.6, w: w1, h: 0.4, fontFace: FONT, fontSize: 12, color: GRAY, align: 'center', margin: 0 });
    }
    labelFoto(pres, s, X0, Y0 + hF - 0.68, 5.2, gd?.nama ?? `Warehouse in ${r.t.kab_kota}`, gd?.alamat ?? r.lokasi);
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, Y0, w2, 'Building Specification', 'gudang');
    const dm = r.ex.dimensi;
    const tinggi = gd?.tinggi_bersih_m ?? (dm.sisiM > 0 ? dm.sisiM : null);
    const spek: [string, string, string][] = [
      ['layer', 'Required area', `${f0(r.h.space.totalM2)} m²`],
      gd ? ['gudang', 'Available area', `${f0(gd.luas_m2)} m²`] : ['rak', 'Pallet positions', f0(r.h.space.ppDesain)],
      ['panah', 'Dimension', dm.panjangM > 0 && dm.lebarM > 0 ? `${f1(dm.panjangM)} × ${f1(dm.lebarM)} m` : '[to be confirmed]'],
      ['tinggi', 'Clear height', tinggi ? `${f1(tinggi)} m` : '[to be confirmed]'],
      ['dok', 'Loading dock / gate', gd?.jumlah_dock || gd?.jumlah_gate ? `${f0(gd?.jumlah_dock)} dock · ${f0(gd?.jumlah_gate)} gate` : '[to be confirmed]'],
      ['layer', 'Floor load', gd?.daya_lantai_ton_m2 ? `${f1(gd.daya_lantai_ton_m2)} ton/m²` : '[to be confirmed]'],
    ];
    const iw = (w2 - 0.12) / 2, ih = 0.9;
    spek.forEach(([ik, a, b], i) => info(pres, s, x2 + (i % 2) * (iw + 0.12), Y0 + 0.55 + Math.floor(i / 2) * (ih + 0.1), iw, ih, ik, a, b));
    const yk = Y0 + 0.55 + 3 * (ih + 0.1) + 0.05;
    kepalaKartu(pres, s, x2, yk, w2, 'Supporting Facility', 'tameng');
    s.addText('[Confirm with site: genset, hydrant & sprinkler, CCTV, canteen, prayer room, parking, distance to port / toll]',
      { x: x2 + 0.05, y: yk + 0.48, w: w2 - 0.1, h: YB - yk - 0.48, fontFace: FONT, fontSize: 10, color: GRAY, margin: 0, valign: 'top' });
    pita(pres, s, 'Facility Highlights', 'gudang', [['layer', `${f0(r.h.space.totalM2)} m² operating area`], ['rak', `${f0(r.h.space.ppDesain)} pallet positions`], ['dok', gd?.jumlah_dock ? `${f0(gd.jumlah_dock)} loading docks` : 'Loading dock & staging'], ['tameng', 'CCTV & access control']]);
  },

  'sol-layout'(pres, s, d) {
    const r = ringkas(d);
    const sp = r.h.space;
    judul(s, 'Solution', 'Layout Design', 'Storage concept, product flow and space composition');
    const w1 = 8.0, h1 = YB - Y0;
    if (d.layout) { panel(pres, s, X0, Y0, w1, h1, WHITE); gambar(s, d.layout, X0, Y0, w1, h1); }
    else {
      // ilustrasi komposisi luas: denah blok proporsional (bukan layout skala)
      const ex = r.ex.dimensi, rasio = ex.panjangM > 0 && ex.lebarM > 0 ? ex.panjangM / ex.lebarM : 2;
      let bw = w1 - 0.2, bh = bw / rasio; if (bh > h1 - 0.55) { bh = h1 - 0.55; bw = bh * rasio; }
      const bx = X0 + (w1 - bw) / 2, by = Y0 + 0.1;
      const blok: [string, number, string][] = [['Staging inbound', sp.stagingInM2, 'F0D9D7'], ['Storage area', sp.storageM2, RED], ['Staging outbound', sp.stagingOutM2, 'E3C3C0'], ['Office & facility', sp.fasilitasM2, LINE], ['Gangway / allowance', sp.allowanceM2, LIGHT]];
      const tot = blok.reduce((a, b) => a + Math.max(0, b[1]), 0) || 1;
      let x = bx;
      for (const [nm, v, w] of blok) {
        if (v <= 0) continue;
        const ww = bw * (v / tot);
        s.addShape(pres.ShapeType.rect, { x, y: by, w: ww, h: bh, fill: { color: w }, line: { color: WHITE, width: 2 } });
        const gelap = w === RED;
        s.addText([{ text: nm, options: { bold: true, breakLine: true } }, { text: `${f0(v)} m²` }],
          { x: x + 0.04, y: by, w: ww - 0.08, h: bh, fontFace: FONT, fontSize: ww > 1.2 ? 11 : 8, color: gelap ? WHITE : INK, align: 'center', valign: 'middle', margin: 0, fit: 'shrink', vert: ww < 0.8 ? 'vert270' : undefined });
        x += ww;
      }
      s.addShape(pres.ShapeType.rect, { x: bx, y: by, w: bw, h: bh, fill: { type: 'none' }, line: { color: DARK, width: 2 } });
      ikon(s, 'truk', bx - 0.02, by + bh + 0.08, 0.32, GRAY); ikon(s, 'panah', bx + 0.32, by + bh + 0.08, 0.32, RED);
      ikon(s, 'panah', bx + bw - 0.66, by + bh + 0.08, 0.32, RED); ikon(s, 'truk', bx + bw - 0.32, by + bh + 0.08, 0.32, GRAY);
      s.addText('Inbound  →  storage  →  outbound   ·   space composition illustration (not to scale) — attach layout drawing from step 3.5 for the real layout',
        { x: bx + 0.75, y: by + bh + 0.06, w: bw - 1.5, h: 0.36, fontFace: FONT, fontSize: 9, color: GRAY, align: 'center', margin: 0, valign: 'middle' });
      const yt = by + bh + 0.55;
      if (YB - yt > 1.0) {
        const ts: [string, string, string][] = [[`${f0(sp.totalM2)} m²`, 'Total area', 'layer'], [f0(sp.ppDesain), 'Pallet positions', 'rak'], [`${f0(sp.levelRak)}`, 'Rack levels', 'tinggi'], [`${f1(sp.m2PerPP)} m²`, 'Area per position', 'palet']];
        const tw = (w1 - 0.36) / 4;
        ts.forEach(([a1, b1, ik], i) => stat(pres, s, X0 + i * (tw + 0.12), yt, tw, Math.min(1.5, YB - yt), a1, b1, ik));
      }
    }
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, Y0, w2, 'Space Composition', 'layer');
    const y1 = tabel(s, x2, Y0 + 0.5, w2, ['Area', 'm²', '%'], [
      ['Storage area', f0(sp.storageM2), `${f0((sp.storageM2 / (sp.totalM2 || 1)) * 100)}%`], ['Staging inbound', f0(sp.stagingInM2), `${f0((sp.stagingInM2 / (sp.totalM2 || 1)) * 100)}%`],
      ['Staging outbound', f0(sp.stagingOutM2), `${f0((sp.stagingOutM2 / (sp.totalM2 || 1)) * 100)}%`], ['Office & facility', f0(sp.fasilitasM2), `${f0((sp.fasilitasM2 / (sp.totalM2 || 1)) * 100)}%`],
      ['Gangway / allowance', f0(sp.allowanceM2), `${f0((sp.allowanceM2 / (sp.totalM2 || 1)) * 100)}%`],
      [{ text: 'Total', options: { bold: true } }, { text: f0(sp.totalM2), options: { bold: true, color: RED } }, { text: '100%', options: { bold: true } }],
    ], [w2 - 1.9, 1.1, 0.8], { kanan: [1, 2] });
    kepalaKartu(pres, s, x2, y1 + 0.2, w2, 'Storage Capacity', 'rak');
    const ex = r.ex;
    const cap: string[][] = [];
    if (ex.sd.ppReq > 0) cap.push(['Selective rack', f0(ex.sd.ppReq), `${ex.sd.level ?? sp.levelRak}`]);
    if (ex.dd.ppReq > 0) cap.push(['Double-deep rack', f0(ex.dd.ppReq), `${ex.dd.level ?? sp.levelRak}`]);
    if (ex.block.ppReq > 0) cap.push(['Block stacking', f0(ex.block.ppReq), `${ex.block.tumpuk ?? '-'}`]);
    if (ex.floor.ppReq > 0) cap.push(['Floor pallet', f0(ex.floor.ppReq), '1']);
    tabel(s, x2, y1 + 0.7, w2, ['Type', 'Positions', 'Level'], cap.length ? cap : [['-', '-', '-']], [w2 - 2.0, 1.1, 0.9], { kanan: [1, 2] });
    pita(pres, s, 'Product Flow', 'panah', [['truk', 'Receiving & checking'], ['rak', 'Put-away to location'], ['kotak', 'Replenish & picking'], ['dok', 'Staging & loading']]);
  },

  'sol-labor'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Solution', 'Labor & Organization', `${f0(r.h.totalHeadcount)} people — ${r.pola}`);
    const w1 = 5.0;
    kepalaKartu(pres, s, X0, Y0, w1, 'Workload Driver', 'grafik');
    const vs = r.h.volume.filter(v => v.arus !== 'storage');
    const y1 = tabel(s, X0, Y0 + 0.5, w1, ['Flow', 'UoM', 'Per day', 'Per shift'], vs.map(v => [{ text: ARUS_EN[v.arus] ?? v.arus, options: { bold: true } }, uomEn(v.uom), f0(v.desainPerHari), f0(v.desainPerShift)]),
      [1.4, 1.1, 1.25, 1.25], { kanan: [2, 3] });
    kepalaKartu(pres, s, X0, y1 + 0.2, w1, 'Working Hours', 'jam');
    const jam: [string, string, string][] = [['jam', 'Shift', `${r.t.jumlah_shift} shift`], ['jam', 'Hours / shift', `${f1(r.t.jam_kerja_per_shift)} h (eff. ${f1(r.t.jam_efektif_per_shift)})`],
      ['kalender', 'Days / week', `${r.t.hari_kerja_per_minggu} days`], ['kalender', 'Operating days / year', `${f0(r.h.kalender.hariOperasional)} days`]];
    const iw = (w1 - 0.12) / 2, ih = Math.max(0.85, (YB - (y1 + 0.75) - 0.12) / 2);
    jam.forEach(([ik, a, b], i) => info(pres, s, X0 + (i % 2) * (iw + 0.12), y1 + 0.75 + Math.floor(i / 2) * (ih + 0.12), iw, ih, ik, a, b));
    // organization chart: pimpinan → pendukung → tim operasi
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, Y0, w2, 'Organization Chart', 'rapat');
    const atasan = /(manager|spv|supervisor|head|kepala|leader|koordinator|coordinator|foreman|chief)/i;
    const lv1 = r.mpAktif.filter(m => atasan.test(m.roleName));
    const lv2 = r.mpAktif.filter(m => !atasan.test(m.roleName) && m.jenis !== 'Direct');
    const lv3 = r.mpAktif.filter(m => !atasan.test(m.roleName) && m.jenis === 'Direct');
    const baris: { xs: typeof lv1; nama: string; merah: boolean }[] = [
      { xs: lv1, nama: 'Leadership', merah: true }, { xs: lv2, nama: 'Support', merah: false }, { xs: lv3, nama: 'Operation team', merah: false }].filter(b => b.xs.length);
    if (!baris.length) s.addText('[Manpower plan to be completed in Value Stream Mapping]', { x: x2, y: Y0 + 0.6, w: w2, h: 0.5, fontFace: FONT, fontSize: 11, color: GRAY, align: 'center' });
    const ruang = YB - (Y0 + 0.6), bh = 0.78, jarak = baris.length > 1 ? (ruang - baris.length * bh) / (baris.length - 1) : 0;
    const yb = baris.map((_, i) => Y0 + 0.6 + i * (bh + Math.min(jarak, 0.7)));
    baris.forEach((b, i) => {
      const xs = b.xs.slice(0, 5), n = xs.length, kw = Math.min(2.1, (w2 - 0.2 - (n - 1) * 0.12) / n);
      const total = n * kw + (n - 1) * 0.12, xa = x2 + (w2 - total) / 2;
      if (i > 0) {   // garis penghubung
        s.addShape(pres.ShapeType.line, { x: x2 + w2 / 2, y: yb[i - 1] + bh, w: 0, h: (yb[i] - yb[i - 1] - bh) / 2, line: { color: GRAY, width: 1 } });
        if (n > 1) s.addShape(pres.ShapeType.line, { x: xa + kw / 2, y: yb[i] - (yb[i] - yb[i - 1] - bh) / 2, w: total - kw, h: 0, line: { color: GRAY, width: 1 } });
      }
      xs.forEach((m, j) => {
        const bx = xa + j * (kw + 0.12);
        if (i > 0) s.addShape(pres.ShapeType.line, { x: bx + kw / 2, y: yb[i] - (yb[i] - yb[i - 1] - bh) / 2, w: 0, h: (yb[i] - yb[i - 1] - bh) / 2, line: { color: GRAY, width: 1 } });
        s.addShape(pres.ShapeType.roundRect, { x: bx, y: yb[i], w: kw, h: bh, fill: { color: b.merah ? RED : j % 2 ? LIGHT : PALE }, line: { color: b.merah ? RED : LINE, width: 0.75 }, rectRadius: 0.06 });
        ikon(s, 'orang', bx + 0.08, yb[i] + 0.08, 0.3, b.merah ? WHITE : RED);
        s.addText(f0(m.headcount), { x: bx + kw - 0.62, y: yb[i] + 0.06, w: 0.55, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: b.merah ? WHITE : RED, align: 'right', margin: 0, valign: 'middle' });
        s.addText(m.roleName, { x: bx + 0.08, y: yb[i] + 0.4, w: kw - 0.16, h: 0.34, fontFace: FONT, fontSize: 9.5, bold: true, color: b.merah ? WHITE : INK, align: 'left', valign: 'middle', margin: 0, fit: 'shrink' });
      });
      if (b.xs.length > 5) s.addText(`+${b.xs.length - 5} roles`, { x: XR - 1.2, y: yb[i] + bh, w: 1.2, h: 0.2, fontFace: FONT, fontSize: 8, color: GRAY, align: 'right', margin: 0 });
    });
    const nOps = lv3.reduce((a, m) => a + m.headcount, 0), nSup = [...lv1, ...lv2].reduce((a, m) => a + m.headcount, 0);
    pita(pres, s, 'Resource Plan', 'orang', [['orang', `${f0(r.h.totalHeadcount)} total headcount`], ['forklift', `${f0(nOps)} direct operation`], ['rapat', `${f0(nSup)} supervision & support`], ['cek', 'Hiring & training before go-live']]);
  },

  'sol-mhe'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Solution', 'MHE & IT Device', 'Equipment sized from handling hours per shift; IT devices to run WMS operation');
    const w1 = 6.6;
    kepalaKartu(pres, s, X0, Y0, w1, 'Material Handling Equipment', 'forklift');
    const mh = r.mheAktif.slice(0, 6);
    if (!mh.length) s.addText('Manual handling — no powered equipment required', { x: X0, y: Y0 + 0.6, w: w1, h: 0.5, fontFace: FONT, fontSize: 12, color: GRAY });
    const kol = mh.length > 2 ? 2 : Math.max(1, mh.length), bar = Math.ceil(mh.length / kol);
    const kw = (w1 - (kol - 1) * 0.12) / kol, kh = Math.min(1.5, (YB - (Y0 + 0.55) - (bar - 1) * 0.12) / Math.max(1, bar));
    mh.forEach((m, i) => {
      const x = X0 + (i % kol) * (kw + 0.12), y = Y0 + 0.55 + Math.floor(i / kol) * (kh + 0.12);
      panel(pres, s, x, y, kw, kh);
      bulat(pres, s, 'forklift', x + 0.15, y + (kh - 0.75) / 2, 0.75, WHITE, RED);
      s.addText([{ text: f0(m.unit), options: { fontSize: 26, bold: true, color: RED, breakLine: true } }, { text: 'units', options: { fontSize: 9.5, color: GRAY } }],
        { x: x + 1.0, y: y + 0.08, w: 0.75, h: kh - 0.16, fontFace: FONT, margin: 0, valign: 'middle' });
      s.addText([{ text: m.nama, options: { bold: true, fontSize: 11.5, color: INK, breakLine: true } }, { text: m.mode === 'beli' ? 'Purchase' : 'Rental', options: { fontSize: 9.5, color: GRAY } }],
        { x: x + 1.78, y: y + 0.08, w: kw - 1.86, h: kh - 0.16, fontFace: FONT, margin: 0, valign: 'middle', fit: 'shrink' });
    });
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, Y0, w2, 'IT Device & Network', 'monitor');
    const it = (r.t.asumsi.it?.lines ?? []).filter(l => Number(l.qty) > 0).slice(0, 10);
    tabel(s, x2, Y0 + 0.5, w2, ['Item', 'Group', 'Qty'], it.length ? it.map(l => [l.item, l.kelompok, f0(l.qty)]) : [['Scanner, PC / laptop, printer, access point', 'Hardware', '[tbc]']],
      [w2 - 2.6, 1.75, 0.85], { kanan: [2], size: 10 });
    pita(pres, s, 'Equipment Plan', 'forklift', [['forklift', `${f0(r.mheAktif.reduce((a, m) => a + m.unit, 0))} MHE units`], ['cek', 'Preventive maintenance'], ['sinyal', 'RF scanning every transaction'], ['tameng', 'Certified operators']]);
  },

  kom(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Commercial', 'Rate Card & Terms', 'All rates in IDR, excluding VAT — based on minimum guaranteed volume (MGV)');
    const rc = r.h.rateCard.filter(x => x.tarifPerUnit > 0);
    // kartu harga per layanan
    const n = Math.max(1, rc.length), cw = (LEBAR - (n - 1) * 0.15) / n, ch = 1.75;
    rc.forEach((x, i) => {
      const cx = X0 + i * (cw + 0.15);
      panel(pres, s, cx, Y0, cw, ch);
      s.addShape(pres.ShapeType.roundRect, { x: cx, y: Y0, w: cw, h: 0.46, fill: { color: DARK }, line: { color: DARK }, rectRadius: 0.06 });
      ikon(s, IKON_LAYANAN[x.bucket] ?? 'kotak', cx + 0.14, Y0 + 0.08, 0.3, WHITE);
      s.addText(LAYANAN_EN[x.bucket] ?? x.bucket, { x: cx + 0.52, y: Y0, w: cw - 0.6, h: 0.46, fontFace: FONT, fontSize: 13, bold: true, color: WHITE, margin: 0, valign: 'middle' });
      s.addText(idr(x.tarifPerUnit), { x: cx + 0.1, y: Y0 + 0.52, w: cw - 0.2, h: 0.62, fontFace: FONT, fontSize: 26, bold: true, color: RED, align: 'center', valign: 'middle', margin: 0, fit: 'shrink' });
      s.addText(`per ${uomEn(x.uom)}${x.bucket === 'storage' ? ' / month' : ''}`, { x: cx + 0.1, y: Y0 + 1.12, w: cw - 0.2, h: 0.28, fontFace: FONT, fontSize: 11, color: INK, align: 'center', margin: 0 });
      s.addText(`MGV ${f0(x.volumeTarif)} ${uomEn(x.uom)} / month`, { x: cx + 0.1, y: Y0 + 1.4, w: cw - 0.2, h: 0.26, fontFace: FONT, fontSize: 9.5, color: GRAY, align: 'center', margin: 0 });
    });
    if (!rc.length) s.addText('[Rate card to be calculated in Summary cost 4.1]', { x: X0, y: Y0 + 0.6, w: LEBAR, h: 0.5, fontFace: FONT, fontSize: 12, color: GRAY, align: 'center' });
    const yb = Y0 + ch + 0.22, w1 = 6.4;
    kepalaKartu(pres, s, X0, yb, w1, 'Terms & Charging Mechanism', 'dokumen');
    const pj = r.h.pajak;
    const sto = rc.find(x => x.bucket === 'storage');
    const term: [string, string, string][] = [
      ['kalender', 'Contract', `${r.kontrak} · payment ${r.t.payment_term_hari} days after invoice`],
      ['harga', 'Tax', `${pj?.ppn === 'include' ? 'VAT included in rates' : `VAT ${f1((pj?.ppnPersen ?? 0.11) * 100)}% added on invoice`} · ${pj?.pph === 'include' ? 'PPh 23 borne by LX Pantos' : 'PPh 23 per regulation'}`],
      ['rak', 'Fixed charge', sto ? `storage per ${uomEn(sto.uom)}/month, minimum ${f0(sto.volumeTarif)} (MGV)` : 'storage per month (MGV)'],
      ['truk', 'Variable charge', 'handling in / out & extra services per actual volume'],
    ];
    const th = (YB - (yb + 0.5)) / term.length;
    term.forEach(([ik, a, b], i) => barisIkon(pres, s, X0 + 0.05, yb + 0.5 + i * th, w1 - 0.1, th, ik, a, b));
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    const extra = (r.h.tarifTambahan.items ?? []).filter(x => x.tarifPerUnit > 0).slice(0, 4);
    if (extra.length) {
      kepalaKartu(pres, s, x2, yb, w2, 'Additional Charges', 'bintang');
      tabel(s, x2, yb + 0.5, w2, ['Service', 'Unit', 'Rate (IDR)'], extra.map(x => [x.nama, `per ${uomEn(x.satuan)}`, { text: f0(x.tarifPerUnit), options: { bold: true, color: RED } }]), [w2 - 2.6, 1.3, 1.3], { kanan: [2], size: 10, h: 0.28 });
    } else if (r.s0) {
      const sw = (w2 - 0.12) / 2, sh = YB - yb;
      stat(pres, s, x2, yb, sw, sh, idr(r.s0.pendapatanBulan), 'Estimated monthly charge at MGV', 'harga');
      stat(pres, s, x2 + sw + 0.12, yb, sw, sh, idr(r.s0.pendapatanBulan * r.t.durasi_kontrak_bulan), `Estimated contract value (${r.kontrak})`, 'grafik');
    }
    pita(pres, s, 'Pricing Principle', 'harga', [['rak', 'Fixed cost → storage'], ['truk', 'Volume cost → handling'], ['dokumen', 'Aligned with your template'], ['cek', 'Simple invoice at operation']]);
  },

  impl(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Project Implementation', 'Timeline to Go-Live', `Target go-live: ${tgl(r.t.tanggal_go_live)} — 12-week preparation, 4-week hypercare`);
    const fase: [string, string, number, number, boolean?][] = [
      ['dokumen', 'Contract signing & project kick-off', -12, -11], ['rak', 'Site readiness & racking installation', -11, -4], ['monitor', 'MHE delivery & IT set-up (WMS, interface)', -8, -2],
      ['orang', 'Hiring prior go-live (manpower & operator)', -6, -2], ['rapat', 'Training & team building', -3, -1], ['cek', 'Trial run / UAT & stock transfer', -2, 0], ['bintang', 'Go-live', 0, 0, true], ['tameng', 'Hypercare & stabilization', 0, 4],
    ];
    const xl = X0, wl = 4.4, xg = xl + wl, wg = XR - xg, w0 = -12, w1 = 4, n = w1 - w0 + 1, cw = wg / n, rh = (YB - Y0 - 0.45) / fase.length;
    s.addShape(pres.ShapeType.roundRect, { x: xl, y: Y0, w: LEBAR, h: 0.4, fill: { color: DARK }, line: { color: DARK }, rectRadius: 0.04 });
    s.addText('Activity', { x: xl + 0.15, y: Y0, w: wl - 0.2, h: 0.4, fontFace: FONT, fontSize: 11, bold: true, color: WHITE, margin: 0, valign: 'middle' });
    for (let k = 0; k < n; k++) s.addText(w0 + k === 0 ? 'GL' : `W${w0 + k > 0 ? '+' : ''}${w0 + k}`, { x: xg + k * cw, y: Y0, w: cw, h: 0.4, fontFace: FONT, fontSize: 8.5, bold: true, color: w0 + k === 0 ? 'F7C7C0' : WHITE, align: 'center', valign: 'middle', margin: 0 });
    fase.forEach(([ik, nama, a, b, ms], i) => {
      const y = Y0 + 0.45 + i * rh;
      if (i % 2) s.addShape(pres.ShapeType.rect, { x: xl, y, w: LEBAR, h: rh, fill: { color: LIGHT }, line: { color: LIGHT } });
      ikon(s, ik, xl + 0.1, y + (rh - 0.3) / 2, 0.3, ms ? RED : GRAY);
      s.addText(nama, { x: xl + 0.5, y, w: wl - 0.55, h: rh, fontFace: FONT, fontSize: 10.5, color: ms ? RED : INK, bold: !!ms, margin: 0, valign: 'middle' });
      if (ms) s.addShape(pres.ShapeType.diamond, { x: xg + (a - w0) * cw + cw / 2 - 0.16, y: y + rh / 2 - 0.16, w: 0.32, h: 0.32, fill: { color: RED }, line: { color: RED } });
      else s.addShape(pres.ShapeType.roundRect, { x: xg + (a - w0) * cw + 0.03, y: y + rh * 0.25, w: (b - a + 1) * cw - 0.06, h: rh * 0.5, fill: { color: i >= 6 ? GRAY : RED }, line: { color: i >= 6 ? GRAY : RED }, rectRadius: 0.05 });
    });
    s.addShape(pres.ShapeType.line, { x: xg + (0 - w0) * cw + cw / 2, y: Y0 + 0.42, w: 0, h: fase.length * rh, line: { color: RED, width: 1, dashType: 'dash' } });
    pita(pres, s, 'Readiness Gates', 'cek', [['rak', 'Site & racking ready (W-4)'], ['orang', 'People hired & trained (W-1)'], ['monitor', 'WMS UAT signed-off (W-1)'], ['bintang', 'Go-live & daily review']]);
  },

  case(pres, s) {
    judul(s, 'Case Study', 'Proven Results', 'Similar operations delivered by LX Pantos in Indonesia and other countries');
    const wk = (LEBAR - 0.23) / 2;
    [0, 1].forEach(i => {
      const x = X0 + i * (wk + 0.23);
      panel(pres, s, x, Y0, wk, YB - Y0, PALE);
      ikon(s, 'gudang', x + wk / 2 - 0.5, Y0 + 0.25, 1.0, MUTED);
      s.addText('[Site photo]', { x, y: Y0 + 1.25, w: wk, h: 0.3, fontFace: FONT, fontSize: 10, color: GRAY, align: 'center', margin: 0 });
      labelFoto(pres, s, x, Y0 + 1.62, wk * 0.78, `[Customer ${i + 1}]`, '[Industry · location · since year]', 'gudang');
      const bag: [string, string, string][] = [['target', 'Challenge', '[Customer situation & pain points]'], ['layer', 'Solution', '[Warehouse, process, system & team set-up]'], ['grafik', 'Result', '[Measured outcome — accuracy, lead time, saving]']];
      const bh = (YB - (Y0 + 2.42)) / 3;
      bag.forEach(([ik, a, b], j) => {
        const y = Y0 + 2.42 + j * bh;
        bulat(pres, s, ik, x + 0.2, y + (bh - 0.48) / 2, 0.48, WHITE, RED);
        s.addText([{ text: a, options: { bold: true, color: RED, breakLine: true, fontSize: 12 } }, { text: b, options: { color: GRAY, fontSize: 10.5 } }],
          { x: x + 0.82, y, w: wk - 1.0, h: bh, fontFace: FONT, margin: 0, valign: 'middle' });
      });
    });
    pita(pres, s, 'Case Highlights', 'bintang', [['grafik', '[Key figure 1]'], ['target', '[Key figure 2]'], ['jam', '[Key figure 3]'], ['cek', '[Key figure 4]']]);
  },

  akun(pres, s) {
    judul(s, 'Account Management', 'Governance & Relationship', 'A structured review rhythm from daily operation to quarterly business review');
    const forum: [string, string, string, string][] = [
      ['jam', 'Daily', 'Operation meeting', 'Volume plan, issues & priorities with your PIC'], ['grafik', 'Weekly', 'KPI report', 'KPI dashboard, root cause & actions'],
      ['rapat', 'Monthly', 'Performance review', 'KPI trend, cost & improvement plan'], ['bintang', 'Quarterly', 'Business review (QBR)', 'Strategy, growth & contract direction'],
    ];
    const fw = (LEBAR - 3 * 0.32) / 4, fh = 2.05;
    forum.forEach(([ik, a, b, c], i) => {
      const x = X0 + i * (fw + 0.32);
      panel(pres, s, x, Y0, fw, fh);
      bulat(pres, s, ik, x + 0.18, Y0 + 0.18, 0.62, RED, WHITE);
      s.addText(a, { x: x + 0.92, y: Y0 + 0.18, w: fw - 1.0, h: 0.62, fontFace: FONT, fontSize: 17, bold: true, color: RED, margin: 0, valign: 'middle' });
      s.addText([{ text: b, options: { bold: true, color: INK, fontSize: 12, breakLine: true } }, { text: c, options: { color: GRAY, fontSize: 10 } }],
        { x: x + 0.18, y: Y0 + 0.92, w: fw - 0.36, h: fh - 1.0, fontFace: FONT, margin: 0, valign: 'top' });
      if (i < 3) ikon(s, 'panah', x + fw + 0.02, Y0 + fh / 2 - 0.14, 0.28, GRAY);
    });
    const y2 = Y0 + fh + 0.22, w1 = 6.1;
    kepalaKartu(pres, s, X0, y2, w1, 'Post-Implementation Relationship', 'rapat');
    const rel: [string, string, string][] = [['orang', 'Single contact', 'dedicated account manager for your business'], ['panah', 'Escalation', 'matrix from site supervisor to country management'], ['grafik', 'Improvement', 'continuous improvement projects reviewed every quarter']];
    const rh = (YB - (y2 + 0.5)) / rel.length;
    rel.forEach(([ik, a, b], i) => barisIkon(pres, s, X0 + 0.05, y2 + 0.5 + i * rh, w1 - 0.1, rh, ik, a, b));
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, y2, w2, 'Proposed KPI (to be agreed)', 'target');
    tabel(s, x2, y2 + 0.5, w2, ['KPI', 'Target'], [['Inventory accuracy', '[≥ 99.5%]'], ['Order / picking accuracy', '[≥ 99.5%]'], ['On-time dispatch', '[≥ 98%]'], ['Receiving within SLA', '[≥ 98%]']],
      [w2 - 1.5, 1.5], { kanan: [1], h: 0.29 });
    pita(pres, s, 'Partnership', 'rapat', [['grafik', 'Transparent KPI'], ['panah', 'Fast escalation'], ['layer', 'Continuous improvement'], ['bintang', 'Long-term growth']]);
  },

  why(pres, s) {
    judul(s, 'Why', 'LX Pantos', 'Six reasons to choose LX Pantos as your logistics partner');
    const poinWhy: [string, string, string][] = [
      ['globe', 'Global network', 'Korea\'s No. 1 logistics company — about 380 networks and 290 warehouses in 36 countries.'],
      ['pin', 'Local since 1997', 'Integrated warehouse, transport, forwarding and customs team across Indonesia.'],
      ['gudang', 'Own-asset facilities', 'Own CDCs in Cibitung (24,000 m²) and Cikarang (10,500 m²) with regional warehouses.'],
      ['monitor', 'Integrated WMS & TMS', 'One order flow from warehouse to delivery with real-time status.'],
      ['tameng', 'QHSE first', 'Certified management system (ISO 9001 · 45001 · 27001) and routine safety programs.'],
      ['grafik', 'Data-driven design', 'This solution is sized from your volume, SKU and working pattern — Define to Deploy.'],
    ];
    const kw = (LEBAR - 0.4) / 3, kh = (YB - Y0 - 0.18) / 2;
    poinWhy.forEach(([ik, a, b], i) => {
      const x = X0 + (i % 3) * (kw + 0.2), y = Y0 + Math.floor(i / 3) * (kh + 0.18);
      panel(pres, s, x, y, kw, kh);
      s.addShape(pres.ShapeType.rect, { x, y, w: 0.08, h: kh, fill: { color: RED }, line: { color: RED } });
      bulat(pres, s, ik, x + 0.3, y + 0.25, 0.7, RED, WHITE);
      s.addText(String(i + 1).padStart(2, '0'), { x: x + kw - 0.9, y: y + 0.2, w: 0.75, h: 0.5, fontFace: FONT, fontSize: 22, bold: true, color: LINE, align: 'right', margin: 0 });
      s.addText(a, { x: x + 0.3, y: y + 1.05, w: kw - 0.5, h: 0.4, fontFace: FONT, fontSize: 15, bold: true, color: RED, valign: 'middle', margin: 0 });
      s.addText(b, { x: x + 0.3, y: y + 1.48, w: kw - 0.5, h: kh - 1.55, fontFace: FONT, fontSize: 11, color: INK, valign: 'top', margin: 0 });
    });
    pita(pres, s, 'Our Promise', 'bintang', [['tameng', 'Reliable'], ['grafik', 'Efficient'], ['layer', 'Flexible'], ['rapat', 'Beyond Logistics, Beside You']]);
  },
};
