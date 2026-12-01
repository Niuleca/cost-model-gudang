'use client';
// Slide proyek untuk PPT proposal — gaya mengikuti Company Profile LX Pantos (judul "Topik: Sorotan merah",
// kartu abu gelap, angka merah, pita bawah). Semua teks & tabel tetap bisa diedit di PowerPoint.
// Header (logo LX, "Indonesia", tagline) datang dari layout "MAIN" template saat digabung.
import type { HasilTender } from '@/lib/engine/index.ts';
import type { TenderRow } from '@/lib/tender';

export interface GambarProposal { data: string; w: number; h: number }   // data = dataURL
export interface DataProposal { t: TenderRow; h: HasilTender; layout?: GambarProposal | null; fotoGudang?: GambarProposal | null }

const INK = '3A3330', RED = 'AA2D2A', GRAY = '756762', DARK = '4A403C', LIGHT = 'F6F2F1', LINE = 'D8CECC', WHITE = 'FFFFFF';
const FONT = 'Arial';
const W = 13.333, X0 = 0.45, XR = 12.88, LEBAR = XR - X0;

const f0 = (n: number | null | undefined) => Math.round(Number(n) || 0).toLocaleString('en-US');
const f1 = (n: number | null | undefined) => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('en-US');
const idr = (n: number | null | undefined) => `IDR ${f0(n)}`;
const UOM_EN: Record<string, string> = { palet: 'pallet', pallet: 'pallet', karton: 'carton', dus: 'carton', case: 'case', pcs: 'pcs', bag: 'bag', sak: 'bag', ton: 'ton', cbm: 'CBM', liter: 'liter',
  pail: 'pail', drum: 'drum', ibc: 'IBC', pack: 'pack', roll: 'roll', order: 'order', line: 'order line', lokasi: 'location', 'm²': 'm²', m2: 'm²', unit: 'unit', kg: 'kg' };
const uomEn = (u: string | null | undefined) => UOM_EN[(u ?? '').trim().toLowerCase()] ?? (u ?? '-');
const ARUS_EN: Record<string, string> = { inbound: 'Inbound', outbound: 'Outbound', storage: 'Storage', vas: 'VAS' };
const LAYANAN_EN: Record<string, string> = { storage: 'Storage', handling_in: 'Handling In', handling_out: 'Handling Out', vas: 'Value Added Service', manajemen: 'Management fee' };
const ASET_EN: Record<string, string> = { Rental: 'Rental warehouse', 'Own Asset': 'LX Pantos own asset', 'Built-to-Suit': 'Built-to-suit' };
const tgl = (s: string | null | undefined) => { if (!s) return 'To be confirmed'; const d = new Date(s); return isNaN(+d) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Pres = any; type Sld = any;

export async function buatSlideProyek(d: DataProposal, ids: string[]): Promise<{ buf: ArrayBuffer; ids: string[] }> {
  const PptxGenJS = (await import('pptxgenjs')).default;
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
function judul(s: Sld, a: string, b: string, sub: string) {
  s.addText([{ text: `${a}: `, options: { color: INK } }, { text: b, options: { color: RED } }],
    { x: X0, y: 0.78, w: 11.4, h: 0.62, fontFace: FONT, fontSize: 28, bold: true, margin: 0, valign: 'middle', fit: 'shrink' });
  s.addText(sub, { x: X0, y: 1.38, w: LEBAR, h: 0.36, fontFace: FONT, fontSize: 14, color: GRAY, margin: 0, valign: 'middle' });
}
function kepalaKartu(pres: Pres, s: Sld, x: number, y: number, w: number, teks: string) {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h: 0.42, fill: { color: DARK }, line: { color: DARK }, rectRadius: 0.06 });
  s.addText(teks, { x: x + 0.15, y, w: w - 0.3, h: 0.42, fontFace: FONT, fontSize: 13.5, bold: true, color: WHITE, margin: 0, valign: 'middle' });
}
function panel(pres: Pres, s: Sld, x: number, y: number, w: number, h: number) {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, fill: { color: LIGHT }, line: { color: LIGHT }, rectRadius: 0.06 });
}
function stat(pres: Pres, s: Sld, x: number, y: number, w: number, h: number, angka: string, label: string) {
  panel(pres, s, x, y, w, h);
  s.addText(angka, { x: x + 0.08, y: y + 0.1, w: w - 0.16, h: h * 0.55, fontFace: FONT, fontSize: 22, bold: true, color: RED, align: 'center', valign: 'middle', margin: 0, fit: 'shrink' });
  s.addText(label, { x: x + 0.08, y: y + h * 0.6, w: w - 0.16, h: h * 0.32, fontFace: FONT, fontSize: 10.5, color: INK, align: 'center', valign: 'top', margin: 0 });
}
function poin(s: Sld, x: number, y: number, w: number, h: number, baris: (string | [string, string])[], size = 12) {
  const runs: any[] = [];
  baris.forEach((b, i) => {
    const akhir = i === baris.length - 1;
    const par = { bullet: { code: '25A0' }, paraSpaceAfter: 5 };
    if (Array.isArray(b)) {
      runs.push({ text: `${b[0]} `, options: { ...par, bold: true, color: RED } });
      runs.push({ text: b[1], options: { color: INK, breakLine: !akhir } });
    } else runs.push({ text: b, options: { ...par, color: INK, breakLine: !akhir } });
  });
  s.addText(runs, { x, y, w, h, fontFace: FONT, fontSize: size, valign: 'top', margin: 0.05 });
}
/** Pita bawah seperti company profile: label merah + 4–5 poin. */
function pita(pres: Pres, s: Sld, label: string, items: string[]) {
  s.addShape(pres.ShapeType.roundRect, { x: X0, y: 6.48, w: LEBAR, h: 0.72, fill: { color: LIGHT }, line: { color: LIGHT }, rectRadius: 0.06 });
  s.addShape(pres.ShapeType.homePlate, { x: X0, y: 6.48, w: 2.75, h: 0.72, fill: { color: RED }, line: { color: RED } });
  s.addText(label, { x: X0 + 0.2, y: 6.48, w: 2.3, h: 0.72, fontFace: FONT, fontSize: 13, bold: true, color: WHITE, margin: 0, valign: 'middle' });
  const x1 = X0 + 2.95, lebar = (XR - x1 - 0.1) / Math.max(1, items.length);
  items.forEach((t, i) => {
    if (i > 0) s.addShape(pres.ShapeType.line, { x: x1 + i * lebar - 0.06, y: 6.65, w: 0, h: 0.38, line: { color: LINE, width: 0.75 } });
    s.addText(t, { x: x1 + i * lebar, y: 6.52, w: lebar - 0.14, h: 0.64, fontFace: FONT, fontSize: 9.5, color: INK, margin: 0, valign: 'middle' });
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
  s.addTable([hdr, ...body], { x, y, w, colW, fontFace: FONT, fontSize: size, border: { type: 'solid', pt: 0.5, color: LINE }, margin: [3, 5, 3, 5], valign: 'middle', autoPage: false, rowH: opsi.h ?? 0.3 });
}
function kotakGambar(pres: Pres, s: Sld, g: GambarProposal | null | undefined, x: number, y: number, w: number, h: number, kosong: string) {
  if (g) {
    const sk = Math.min(w / g.w, h / g.h), gw = g.w * sk, gh = g.h * sk;
    s.addImage({ data: g.data.replace(/^data:/, ''), x: x + (w - gw) / 2, y: y + (h - gh) / 2, w: gw, h: gh });
    return;
  }
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, fill: { color: LIGHT }, line: { color: LINE, width: 1, dashType: 'dash' }, rectRadius: 0.06 });
  s.addText(kosong, { x: x + 0.3, y, w: w - 0.6, h, fontFace: FONT, fontSize: 12, color: GRAY, align: 'center', valign: 'middle' });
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
  return { t, h, sto, inb, out, mpAktif, mheAktif, s0, ex, gd: t.asumsi.gudang ?? null,
    lokasi: `${t.kab_kota}, ${t.provinsi}`, kontrak: `${t.durasi_kontrak_bulan} months`,
    pola: `${t.jumlah_shift} shift × ${f1(t.jam_kerja_per_shift || t.jam_efektif_per_shift)} hours, ${t.hari_kerja_per_minggu} days/week` };
}

// ---------------------------------------------------------------- slide
const PEMBUAT: Record<string, (pres: Pres, s: Sld, d: DataProposal) => void> = {
  exec(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Executive Summary', r.t.customer, `Warehouse & distribution solution in ${r.lokasi} — ${r.kontrak} contract, ${ASET_EN[r.t.skenario_aset] ?? r.t.skenario_aset}`);
    const wk = 6.1;
    kepalaKartu(pres, s, X0, 1.9, wk, 'Your Requirements');
    const req: [string, string][] = [];
    if (r.sto) req.push(['Storage:', `peak ${f0(r.sto.peakBulan)} ${uomEn(r.sto.uom)} (average ${f0(r.sto.rataRataBulan)})`]);
    if (r.inb) req.push(['Inbound:', `${f0(r.inb.rataRataBulan)} ${uomEn(r.inb.uom)}/month, peak ${f0(r.inb.peakBulan)}`]);
    if (r.out) req.push(['Outbound:', `${f0(r.out.rataRataBulan)} ${uomEn(r.out.uom)}/month, peak ${f0(r.out.peakBulan)}`]);
    req.push(['Operation:', r.pola]);
    req.push(['Go-live:', tgl(r.t.tanggal_go_live)]);
    poin(s, X0 + 0.1, 2.42, wk - 0.2, 2.0, req, 12);
    const x2 = X0 + wk + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Our Solution');
    const rak = [r.ex.sd.ppReq > 0 ? 'selective rack' : '', r.ex.dd.ppReq > 0 ? 'double-deep rack' : '', r.ex.block.ppReq > 0 ? 'block stacking' : ''].filter(Boolean).join(' + ');
    const sol: [string, string][] = [
      ['Warehouse:', `${f0(r.h.space.totalM2)} m² ${r.t.skema === 'Shared' ? 'shared' : 'dedicated'} facility in ${r.t.kab_kota}`],
      ['Storage:', `${f0(r.h.space.ppDesain)} pallet positions${rak ? ` — ${rak}` : ''}`],
      ['Team:', `${f0(r.h.totalHeadcount)} people across ${r.mpAktif.length} roles`],
      ['Equipment:', r.mheAktif.length ? r.mheAktif.map(m => `${f0(m.unit)} × ${m.nama}`).join(', ') : 'manual handling'],
      ['System:', 'integrated WMS with real-time inventory visibility'],
    ];
    poin(s, x2 + 0.1, 2.42, w2 - 0.2, 2.0, sol, 12);
    const tiles: [string, string][] = [[`${f0(r.h.space.totalM2)} m²`, 'Warehouse area'], [f0(r.h.space.ppDesain), 'Pallet positions'], [f0(r.h.totalHeadcount), 'Dedicated people'],
      [r.s0 ? idr(r.s0.pendapatanBulan) : '-', 'Est. monthly charge at MGV (excl. VAT)']];
    const tw = (LEBAR - 0.3) / 4;
    tiles.forEach(([a, b], i) => stat(pres, s, X0 + i * (tw + 0.1), 4.6, tw, 1.55, a, b));
    pita(pres, s, 'Why this solution', ['Designed from your volume & SKU data', 'Right-sized space & manpower', 'Integrated WMS / TMS', `Go-live: ${tgl(r.t.tanggal_go_live)}`]);
  },

  'req-umum'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Customer Requirement', 'General & Specific', 'Our understanding of your operation, scope and expectations');
    const w1 = 6.1;
    kepalaKartu(pres, s, X0, 1.9, w1, 'General Requirement');
    tabel(s, X0, 2.4, w1, ['Item', 'Requirement'], [
      ['Customer', r.t.customer], ['Industry', r.t.industri ?? '-'], ['Location', r.lokasi], ['Operation scheme', r.t.skema === 'Shared' ? 'Shared warehouse' : 'Dedicated warehouse'],
      ['Asset scenario', ASET_EN[r.t.skenario_aset] ?? r.t.skenario_aset], ['Contract period', r.kontrak], ['Target go-live', tgl(r.t.tanggal_go_live)],
      ['Working pattern', r.pola], ['Payment term', `${r.t.payment_term_hari} days`],
    ], [1.9, w1 - 1.9], { size: 10.5 });
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Product Profile');
    const pr = (r.t.asumsi.produk ?? []).filter(p => p.nama || p.kode).slice(0, 5);
    if (pr.length) tabel(s, x2, 2.4, w2, ['Product / SKU', 'UoM', 'Per pallet', 'Weight (kg)'],
      pr.map(p => [p.nama || p.kode, uomEn(p.uom), f0(p.upp), f1(p.beratKg)]), [w2 - 3.1, 1.0, 1.0, 1.1], { size: 10, kanan: [2, 3] });
    else s.addText('Product data to be completed (SKU list, dimension, weight per unit).', { x: x2, y: 2.45, w: w2, h: 0.5, fontFace: FONT, fontSize: 11, color: GRAY });
    const yk = 2.4 + (pr.length ? (pr.length + 1) * 0.3 + 0.25 : 0.75);
    kepalaKartu(pres, s, x2, yk, w2, 'Specific Requirement');
    const khusus: string[] = [];
    if (r.h.volume.some(v => v.arus === 'vas' && v.peakBulan > 0)) khusus.push('Value added services (VAS) included in scope');
    if (r.t.skema !== 'Shared') khusus.push('Dedicated team and storage area for your products');
    khusus.push('[Add customer-specific requirements — e.g. temperature, DG, security, reporting]');
    poin(s, x2 + 0.1, yk + 0.5, w2 - 0.2, 6.3 - yk - 0.5, khusus, 11);
    pita(pres, s, 'Scope of Service', ['Receiving & put-away', 'Storage & inventory control', 'Picking & dispatch', r.h.volume.some(v => v.arus === 'vas') ? 'Value added services' : 'Reporting & KPI']);
  },

  'req-vol'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Volume Profile', 'Storage & Throughput', 'Inventory and handling volume used to size space, manpower and equipment');
    const w1 = 7.2;
    kepalaKartu(pres, s, X0, 1.9, w1, 'Volume per Month');
    const urut = ['storage', 'inbound', 'outbound', 'vas'];
    const vs = [...r.h.volume].sort((a, b) => urut.indexOf(a.arus) - urut.indexOf(b.arus));
    tabel(s, X0, 2.4, w1, ['Flow', 'UoM', 'Average', 'Peak', 'MGV', 'Design / day'],
      vs.map(v => [ARUS_EN[v.arus] ?? v.arus, uomEn(v.uom), f0(v.rataRataBulan), f0(v.peakBulan), f0(v.komitmenBulan), v.arus === 'storage' ? f0(v.peakBulan) : f0(v.desainPerHari)]),
      [1.45, 1.1, 1.15, 1.15, 1.15, 1.2], { kanan: [2, 3, 4, 5] });
    const dataGrafik = vs.filter(v => v.arus !== 'storage');
    if (dataGrafik.length) {
      s.addChart(pres.ChartType.bar, [
        { name: 'Average / month', labels: dataGrafik.map(v => `${ARUS_EN[v.arus] ?? v.arus} (${uomEn(v.uom)})`), values: dataGrafik.map(v => Math.round(v.rataRataBulan)) },
        { name: 'Peak / month', labels: dataGrafik.map(v => `${ARUS_EN[v.arus] ?? v.arus} (${uomEn(v.uom)})`), values: dataGrafik.map(v => Math.round(v.peakBulan)) },
      ], { x: X0, y: 2.4 + (vs.length + 1) * 0.3 + 0.2, w: w1, h: Math.max(1.6, 6.3 - (2.4 + (vs.length + 1) * 0.3 + 0.2)), barDir: 'col', barGrouping: 'clustered',
        chartColors: [GRAY, RED], showLegend: true, legendPos: 't', legendFontSize: 9, legendFontFace: FONT, showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 8, dataLabelFormatCode: '#,##0',
        catAxisLabelFontSize: 9, catAxisLabelFontFace: FONT, valAxisMinVal: 0, valAxisLabelFontSize: 8, valAxisLabelFormatCode: '#,##0', valGridLine: { color: 'EEEEEE', size: 0.5 }, catGridLine: { style: 'none' } });
    }
    const x2 = X0 + w1 + 0.23, w2 = XR - x2, th = 1.0;
    const tiles: [string, string][] = [[f0(r.h.space.ppDesain), 'Peak pallet positions (design)'],
      [r.inb ? f0(r.inb.desainPerHari) : '-', `Inbound / day (${uomEn(r.inb?.uom)})`], [r.out ? f0(r.out.desainPerHari) : '-', `Outbound / day (${uomEn(r.out?.uom)})`],
      [f1(r.h.kalender.hariOperasionalBulan), 'Operating days / month']];
    tiles.forEach(([a, b], i) => stat(pres, s, x2, 1.9 + i * (th + 0.12), w2, th, a, b));
    pita(pres, s, 'Sizing Basis', ['Peak volume → capacity & staging', 'Average volume → manpower plan', 'MGV → rate card basis', `${f1(r.h.kalender.hariOperasionalBulan)} operating days / month`]);
  },

  'sol-wh'(pres, s, d) {
    const r = ringkas(d);
    const gd = r.gd;
    judul(s, 'Solution', 'Warehouse Facility', gd ? `${gd.nama} — ${gd.kab_kota}, ${gd.provinsi}` : `Proposed facility in ${r.lokasi}`);
    const w1 = 6.6;
    kotakGambar(pres, s, d.fotoGudang, X0, 1.9, w1, 4.4, 'Insert warehouse photo');
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Building Specification');
    const dm = r.ex.dimensi;
    const rows: string[][] = [];
    if (gd) { rows.push(['Warehouse', gd.nama]); if (gd.alamat) rows.push(['Address', gd.alamat]); rows.push(['Available area', `${f0(gd.luas_m2)} m²`]); }
    rows.push(['Required area', `${f0(r.h.space.totalM2)} m²`]);
    if (dm.panjangM > 0 && dm.lebarM > 0) rows.push(['Building dimension', `${f1(dm.panjangM)} m × ${f1(dm.lebarM)} m`]);
    const tinggi = gd?.tinggi_bersih_m ?? (dm.sisiM > 0 ? dm.sisiM : null);
    if (tinggi) rows.push(['Clear height', `${f1(tinggi)} m${dm.tengahM > 0 && !gd?.tinggi_bersih_m ? ` (center ${f1(dm.tengahM)} m)` : ''}`]);
    if (gd?.jumlah_dock) rows.push(['Loading dock', `${f0(gd.jumlah_dock)}`]);
    if (gd?.jumlah_gate) rows.push(['Gate', `${f0(gd.jumlah_gate)}`]);
    if (gd?.daya_lantai_ton_m2) rows.push(['Floor load', `${f1(gd.daya_lantai_ton_m2)} ton/m²`]);
    rows.push(['Asset scenario', ASET_EN[r.t.skenario_aset] ?? r.t.skenario_aset]);
    tabel(s, x2, 2.4, w2, ['Item', 'Specification'], rows, [1.9, w2 - 1.9], { size: 10.5 });
    const yk = 2.4 + (rows.length + 1) * 0.3 + 0.25;
    if (yk < 5.6) {
      kepalaKartu(pres, s, x2, yk, w2, 'Supporting Facility');
      poin(s, x2 + 0.1, yk + 0.5, w2 - 0.2, 6.3 - yk - 0.5, ['[Confirm with site: genset, hydrant & sprinkler, canteen, prayer room, parking, distance to port / toll]'], 10.5);
    }
    pita(pres, s, 'Facility Highlights', [`${f0(r.h.space.totalM2)} m² operating area`, `${f0(r.h.space.ppDesain)} pallet positions`, gd?.jumlah_dock ? `${f0(gd.jumlah_dock)} loading docks` : 'Loading dock & staging area', 'CCTV & access control']);
  },

  'sol-layout'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Solution', 'Layout Design', 'Storage concept, product flow and space composition');
    const w1 = 7.6;
    kotakGambar(pres, s, d.layout, X0, 1.9, w1, 4.4, 'Insert layout drawing\n(export PNG from Leca step 3.5 Layout 2D)');
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Space Composition');
    const sp = r.h.space;
    tabel(s, x2, 2.4, w2, ['Area', 'm²'], [
      ['Storage area', f0(sp.storageM2)], ['Staging inbound', f0(sp.stagingInM2)], ['Staging outbound', f0(sp.stagingOutM2)],
      ['Office & facility', f0(sp.fasilitasM2)], ['Allowance / gangway', f0(sp.allowanceM2)],
      [{ text: 'Total', options: { bold: true } }, { text: f0(sp.totalM2), options: { bold: true, color: RED } }],
    ], [w2 - 1.4, 1.4], { kanan: [1] });
    const y2 = 2.4 + 7 * 0.3 + 0.25;
    kepalaKartu(pres, s, x2, y2, w2, 'Storage Capacity');
    const ex = r.ex;
    const cap: string[][] = [];
    if (ex.sd.ppReq > 0) cap.push(['Selective rack', f0(ex.sd.ppReq), `${ex.sd.level ?? sp.levelRak}`]);
    if (ex.dd.ppReq > 0) cap.push(['Double-deep rack', f0(ex.dd.ppReq), `${ex.dd.level ?? sp.levelRak}`]);
    if (ex.block.ppReq > 0) cap.push(['Block stacking', f0(ex.block.ppReq), `${ex.block.tumpuk ?? '-'}`]);
    if (ex.floor.ppReq > 0) cap.push(['Floor pallet', f0(ex.floor.ppReq), '1']);
    tabel(s, x2, y2 + 0.5, w2, ['Type', 'Positions', 'Level'], cap.length ? cap : [['-', '-', '-']], [w2 - 2.2, 1.2, 1.0], { kanan: [1, 2] });
    pita(pres, s, 'Product Flow', ['Receiving & checking', 'Put-away to location', 'Replenishment & picking', 'Staging & loading']);
  },

  'sol-labor'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Solution', 'Labor & Organization', `${f0(r.h.totalHeadcount)} people — ${r.pola}`);
    const w1 = 5.4;
    kepalaKartu(pres, s, X0, 1.9, w1, 'Workload Driver');
    const vs = r.h.volume.filter(v => v.arus !== 'storage');
    tabel(s, X0, 2.4, w1, ['Flow', 'UoM', 'Per day', 'Per shift'], vs.map(v => [ARUS_EN[v.arus] ?? v.arus, uomEn(v.uom), f0(v.desainPerHari), f0(v.desainPerShift)]),
      [1.5, 1.2, 1.35, 1.35], { kanan: [2, 3] });
    const y2 = 2.4 + (vs.length + 1) * 0.3 + 0.25;
    kepalaKartu(pres, s, X0, y2, w1, 'Working Hours');
    tabel(s, X0, y2 + 0.5, w1, ['Item', 'Value'], [
      ['Shift', `${r.t.jumlah_shift}`], ['Hours / shift (effective)', `${f1(r.t.jam_kerja_per_shift)} (${f1(r.t.jam_efektif_per_shift)})`],
      ['Working days / week', `${r.t.hari_kerja_per_minggu}`], ['Operating days / year', f0(r.h.kalender.hariOperasional)],
    ], [3.2, w1 - 3.2], { kanan: [1] });
    // organization chart: pimpinan → pendukung (indirect) → tim operasi (direct)
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Organization Chart');
    const atasan = /(manager|spv|supervisor|head|kepala|leader|koordinator|coordinator|foreman|chief)/i;
    const lv1 = r.mpAktif.filter(m => atasan.test(m.roleName));
    const lv2 = r.mpAktif.filter(m => !atasan.test(m.roleName) && m.jenis !== 'Direct');
    const lv3 = r.mpAktif.filter(m => !atasan.test(m.roleName) && m.jenis === 'Direct');
    const kotak = (xs: typeof r.mpAktif, y: number, merah: boolean) => {
      const n = Math.max(1, Math.min(xs.length, 5)), bw = Math.min(2.2, (w2 - 0.2 - (n - 1) * 0.12) / n);
      const total = n * bw + (n - 1) * 0.12, xa = x2 + (w2 - total) / 2;
      xs.slice(0, 5).forEach((m, i) => {
        const bx = xa + i * (bw + 0.12);
        s.addShape(pres.ShapeType.roundRect, { x: bx, y, w: bw, h: 0.72, fill: { color: merah ? RED : i % 2 ? LIGHT : 'EBE5E5' }, line: { color: merah ? RED : LINE, width: 0.75 }, rectRadius: 0.06 });
        s.addText([{ text: m.roleName, options: { bold: true, breakLine: true } }, { text: `${f0(m.headcount)} person${m.headcount > 1 ? 's' : ''}` }],
          { x: bx + 0.05, y, w: bw - 0.1, h: 0.72, fontFace: FONT, fontSize: 9.5, color: merah ? WHITE : INK, align: 'center', valign: 'middle', margin: 0, fit: 'shrink' });
      });
      if (xs.length > 5) s.addText(`+ ${xs.length - 5} more roles`, { x: x2, y: y + 0.74, w: w2, h: 0.22, fontFace: FONT, fontSize: 8.5, color: GRAY, align: 'center', margin: 0 });
    };
    const baris = [lv1, lv2, lv3].filter(x => x.length);
    const yBaris = [2.55, 3.75, 4.95];
    baris.forEach((xs, i) => {
      if (i > 0) s.addShape(pres.ShapeType.line, { x: x2 + w2 / 2, y: yBaris[i - 1] + 0.72, w: 0, h: yBaris[i] - yBaris[i - 1] - 0.72, line: { color: GRAY, width: 1 } });
      kotak(xs, yBaris[i], i === 0 && xs === lv1);
    });
    pita(pres, s, 'Resource Plan', [`${f0(r.h.totalHeadcount)} total headcount`, `${f0(lv3.reduce((a, m) => a + m.headcount, 0))} direct operation`, `${f0([...lv1, ...lv2].reduce((a, m) => a + m.headcount, 0))} supervision & support`, 'Hiring & training before go-live']);
  },

  'sol-mhe'(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Solution', 'MHE & IT Device', 'Equipment sized from handling hours per shift; IT devices to run WMS operation');
    const w1 = 6.1;
    kepalaKartu(pres, s, X0, 1.9, w1, 'Material Handling Equipment');
    tabel(s, X0, 2.4, w1, ['Equipment', 'Qty', 'Scheme'], r.mheAktif.length ? r.mheAktif.map(m => [m.nama, f0(m.unit), m.mode === 'beli' ? 'Purchase' : 'Rental']) : [['Manual handling', '-', '-']],
      [w1 - 2.4, 1.0, 1.4], { kanan: [1] });
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'IT Device & Network');
    const it = (r.t.asumsi.it?.lines ?? []).filter(l => Number(l.qty) > 0).slice(0, 10);
    tabel(s, x2, 2.4, w2, ['Item', 'Group', 'Qty'], it.length ? it.map(l => [l.item, l.kelompok, f0(l.qty)]) : [['Scanner, PC / laptop, printer, access point', 'Hardware', '-']],
      [w2 - 2.9, 1.9, 1.0], { kanan: [2], size: 10 });
    pita(pres, s, 'Equipment Plan', [`${f0(r.mheAktif.reduce((a, m) => a + m.unit, 0))} MHE units`, 'Preventive maintenance schedule', 'RF scanning for every transaction', 'Spare unit for peak days']);
  },

  kom(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Commercial', 'Rate Card & Terms', `All rates in IDR, excluding VAT — based on minimum guaranteed volume (MGV)`);
    const w1 = 7.6;
    kepalaKartu(pres, s, X0, 1.9, w1, 'Rate Card');
    const rows: Sel[][] = r.h.rateCard.filter(rc => rc.tarifPerUnit > 0).map(rc => [LAYANAN_EN[rc.bucket] ?? rc.bucket, `per ${uomEn(rc.uom)}${rc.bucket === 'storage' ? ' / month' : ''}`, f0(rc.volumeTarif), { text: f0(rc.tarifPerUnit), options: { bold: true, color: RED } }]);
    for (const x of r.h.tarifTambahan.items ?? []) if (x.tarifPerUnit > 0) rows.push([x.nama, `per ${uomEn(x.satuan)}`, x.volumeBulan ? f0(x.volumeBulan) : '-', { text: f0(x.tarifPerUnit), options: { bold: true, color: RED } }]);
    tabel(s, X0, 2.4, w1, ['Service', 'Charging unit', 'MGV / month', 'Rate (IDR)'], rows.length ? rows : [['-', '-', '-', '-']], [2.5, 2.0, 1.45, 1.65], { kanan: [2, 3] });
    const yk = 2.4 + (Math.max(1, rows.length) + 1) * 0.3 + 0.25;
    if (r.s0 && yk < 5.5) {
      stat(pres, s, X0, yk, (w1 - 0.1) / 2, 1.1, idr(r.s0.pendapatanBulan), 'Estimated monthly charge at MGV');
      stat(pres, s, X0 + (w1 + 0.1) / 2, yk, (w1 - 0.1) / 2, 1.1, idr(r.s0.pendapatanBulan * r.t.durasi_kontrak_bulan), `Estimated contract value (${r.kontrak})`);
    }
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Terms & Charging Mechanism');
    const pj = r.h.pajak;
    const sto = r.h.rateCard.find(rc => rc.bucket === 'storage');
    poin(s, x2 + 0.1, 2.42, w2 - 0.2, 3.9, [
      ['Contract:', r.kontrak],
      ['Payment term:', `${r.t.payment_term_hari} days after invoice`],
      ['VAT:', pj?.ppn === 'include' ? `included in rates (${f1((pj.ppnPersen ?? 0.11) * 100)}%)` : `excluded, charged at ${f1((pj?.ppnPersen ?? 0.11) * 100)}% on invoice`],
      ['Withholding tax:', pj?.pph === 'include' ? 'PPh 23 borne by LX Pantos' : 'PPh 23 per prevailing regulation'],
      ['Fixed charge:', sto ? `storage per ${uomEn(sto.uom)} per month, minimum ${f0(sto.volumeTarif)} (MGV)` : 'storage per month (MGV)'],
      ['Variable charge:', 'handling in / out per actual volume; additional services per actual'],
      ['Validity:', '[to be confirmed]'],
    ], 11);
    pita(pres, s, 'Pricing Principle', ['Fixed cost → storage charge', 'Volume-driven cost → handling charge', 'Aligned with your charging template', 'Simple invoice at operation']);
  },

  impl(pres, s, d) {
    const r = ringkas(d);
    judul(s, 'Project Implementation', 'Timeline to Go-Live', `Target go-live: ${tgl(r.t.tanggal_go_live)} — 12-week preparation, 4-week hypercare`);
    const fase: [string, number, number, boolean?][] = [
      ['Contract signing & project kick-off', -12, -11], ['Site readiness & racking installation', -11, -4], ['MHE delivery & IT set-up (WMS configuration, interface)', -8, -2],
      ['Hiring prior go-live (manpower & operator)', -6, -2], ['Training & team building', -3, -1], ['Trial run / UAT & stock transfer', -2, 0], ['Go-live', 0, 0, true], ['Hypercare & stabilization', 0, 4],
    ];
    const xl = X0, wl = 4.2, xg = xl + wl, wg = XR - xg, w0 = -12, w1 = 4, n = w1 - w0 + 1, cw = wg / n, y0 = 1.95, rh = 0.48;
    s.addShape(pres.ShapeType.roundRect, { x: xl, y: y0, w: LEBAR, h: 0.38, fill: { color: DARK }, line: { color: DARK }, rectRadius: 0.04 });
    s.addText('Activity', { x: xl + 0.15, y: y0, w: wl - 0.2, h: 0.38, fontFace: FONT, fontSize: 11, bold: true, color: WHITE, margin: 0, valign: 'middle' });
    for (let k = 0; k < n; k++) s.addText(w0 + k === 0 ? 'GL' : `W${w0 + k > 0 ? '+' : ''}${w0 + k}`, { x: xg + k * cw, y: y0, w: cw, h: 0.38, fontFace: FONT, fontSize: 8.5, bold: true, color: WHITE, align: 'center', valign: 'middle', margin: 0 });
    fase.forEach(([nama, a, b, ms], i) => {
      const y = y0 + 0.45 + i * rh;
      if (i % 2) s.addShape(pres.ShapeType.rect, { x: xl, y, w: LEBAR, h: rh, fill: { color: LIGHT }, line: { color: LIGHT } });
      s.addText(nama, { x: xl + 0.15, y, w: wl - 0.2, h: rh, fontFace: FONT, fontSize: 10.5, color: INK, bold: !!ms, margin: 0, valign: 'middle' });
      if (ms) s.addShape(pres.ShapeType.diamond, { x: xg + (a - w0) * cw + cw / 2 - 0.14, y: y + rh / 2 - 0.14, w: 0.28, h: 0.28, fill: { color: RED }, line: { color: RED } });
      else s.addShape(pres.ShapeType.roundRect, { x: xg + (a - w0) * cw + 0.03, y: y + 0.12, w: (b - a + 1) * cw - 0.06, h: rh - 0.24, fill: { color: i >= 6 ? GRAY : RED }, line: { color: i >= 6 ? GRAY : RED }, rectRadius: 0.05 });
    });
    s.addShape(pres.ShapeType.line, { x: xg + (0 - w0) * cw + cw / 2, y: y0 + 0.4, w: 0, h: fase.length * rh + 0.05, line: { color: RED, width: 1, dashType: 'dash' } });
    pita(pres, s, 'Readiness Gates', ['Site & racking ready (W-4)', 'People hired & trained (W-1)', 'WMS UAT signed-off (W-1)', 'Go-live & daily review']);
  },

  case(pres, s) {
    judul(s, 'Case Study', 'Proven Results', 'Similar operations delivered by LX Pantos in Indonesia and other countries');
    const wk = (LEBAR - 0.23) / 2;
    [0, 1].forEach(i => {
      const x = X0 + i * (wk + 0.23);
      kepalaKartu(pres, s, x, 1.9, wk, `[Customer ${i + 1} — industry]`);
      panel(pres, s, x, 2.4, wk, 3.85);
      s.addText([
        { text: 'Challenge', options: { bold: true, color: RED, breakLine: true } }, { text: '[Describe the customer situation and pain points]', options: { color: GRAY, breakLine: true } },
        { text: ' ', options: { breakLine: true } },
        { text: 'Solution', options: { bold: true, color: RED, breakLine: true } }, { text: '[Warehouse, process, system and team set-up]', options: { color: GRAY, breakLine: true } },
        { text: ' ', options: { breakLine: true } },
        { text: 'Result', options: { bold: true, color: RED, breakLine: true } }, { text: '[Measured outcome — accuracy, lead time, cost saving]', options: { color: GRAY } },
      ], { x: x + 0.2, y: 2.5, w: wk - 0.4, h: 3.6, fontFace: FONT, fontSize: 12, valign: 'top', margin: 0 });
    });
    pita(pres, s, 'Case Highlights', ['[Key figure 1]', '[Key figure 2]', '[Key figure 3]', '[Key figure 4]']);
  },

  akun(pres, s) {
    judul(s, 'Account Management', 'Governance & Relationship', 'A structured review rhythm from daily operation to quarterly business review');
    const w1 = 7.0;
    kepalaKartu(pres, s, X0, 1.9, w1, 'Governance Structure');
    tabel(s, X0, 2.4, w1, ['Forum', 'Frequency', 'Participants', 'Focus'], [
      ['Operation meeting', 'Daily', 'Site team & customer PIC', 'Volume plan, issues, priorities'],
      ['KPI report', 'Weekly', 'Site manager', 'KPI dashboard & actions'],
      ['Performance review', 'Monthly', 'Account manager & customer', 'KPI trend, cost, improvement'],
      ['Business review (QBR)', 'Quarterly', 'Management both sides', 'Strategy, growth, contract'],
    ], [1.75, 1.05, 2.0, 2.2], { size: 10 });
    const x2 = X0 + w1 + 0.23, w2 = XR - x2;
    kepalaKartu(pres, s, x2, 1.9, w2, 'Proposed KPI (to be agreed)');
    tabel(s, x2, 2.4, w2, ['KPI', 'Target'], [
      ['Inventory accuracy', '[≥ 99.5%]'], ['Order / picking accuracy', '[≥ 99.5%]'], ['On-time dispatch', '[≥ 98%]'], ['Receiving within SLA', '[≥ 98%]'], ['Damage rate', '[≤ 0.05%]'],
    ], [w2 - 1.5, 1.5], { kanan: [1] });
    kepalaKartu(pres, s, X0, 4.25, w1, 'Post-Implementation Relationship');
    poin(s, X0 + 0.1, 4.75, w1 - 0.2, 1.5, ['Single point of contact: dedicated account manager', 'Escalation matrix from site to management level', 'Continuous improvement projects reviewed every quarter'], 11);
    pita(pres, s, 'Partnership', ['Transparent KPI', 'Fast escalation', 'Continuous improvement', 'Long-term growth']);
  },

  why(pres, s) {
    judul(s, 'Why', 'LX Pantos', 'Six reasons to choose LX Pantos as your logistics partner');
    const poinWhy: [string, string][] = [
      ['Global network', 'Korea\'s No. 1 logistics company — about 380 networks and 290 warehouses in 36 countries.'],
      ['Local since 1997', 'Integrated warehouse, transport, forwarding and customs team across Indonesia.'],
      ['Own-asset facilities', 'Own CDCs in Cibitung (24,000 m²) and Cikarang (10,500 m²) with regional warehouses.'],
      ['Integrated WMS & TMS', 'One order flow from warehouse to delivery with real-time status.'],
      ['QHSE first', 'Certified management system (ISO 9001 · 45001 · 27001) and routine safety programs.'],
      ['Data-driven design', 'This solution is sized from your volume, SKU and working pattern — Define to Deploy.'],
    ];
    const kw = (LEBAR - 0.4) / 3, kh = 2.05;
    poinWhy.forEach(([a, b], i) => {
      const x = X0 + (i % 3) * (kw + 0.2), y = 1.95 + Math.floor(i / 3) * (kh + 0.18);
      panel(pres, s, x, y, kw, kh);
      s.addShape(pres.ShapeType.ellipse, { x: x + 0.2, y: y + 0.2, w: 0.55, h: 0.55, fill: { color: RED }, line: { color: RED } });
      s.addText(String(i + 1), { x: x + 0.2, y: y + 0.2, w: 0.55, h: 0.55, fontFace: FONT, fontSize: 16, bold: true, color: WHITE, align: 'center', valign: 'middle', margin: 0 });
      s.addText(a, { x: x + 0.9, y: y + 0.2, w: kw - 1.05, h: 0.55, fontFace: FONT, fontSize: 15, bold: true, color: RED, valign: 'middle', margin: 0 });
      s.addText(b, { x: x + 0.2, y: y + 0.9, w: kw - 0.4, h: kh - 1.0, fontFace: FONT, fontSize: 11.5, color: INK, valign: 'top', margin: 0 });
    });
    pita(pres, s, 'Our Promise', ['Beyond Logistics, Beside You', 'Reliable', 'Efficient', 'Flexible']);
  },
};
void W;
