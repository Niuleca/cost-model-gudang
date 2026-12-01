// Grafik native Excel (chart DrawingML) — exceljs belum bisa menulis chart, jadi chart disuntikkan ke file .xlsx
// setelah ditulis. Seri grafik merujuk sel di sheet (rumus), jadi grafik ikut berubah saat input di Excel diubah.
import { PALET_GRAFIK_EXCEL, temaExcel } from '@/lib/excelTema';

export interface GrafikExcel {
  sheet: string;
  jenis: 'donut' | 'bar' | 'kolom';
  judul: string;
  /** kolom kategori & baris data (1-based) */
  katKol: number; r0: number; r1: number;
  seri: { nama: string; kol: number; cache?: number[] }[];
  katCache?: string[];
  /** posisi pojok kiri atas (1-based) & ukuran (px) */
  kol: number; baris: number; lebarPx: number; tinggiPx: number;
  fmt?: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function daftarGrafik(wb: any): GrafikExcel[] { return (wb._grafikLeca ??= []); }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const huruf = (c: number) => { let s = ''; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const rg = (sheet: string, c: number, r0: number, r1: number) => `'${sheet.replace(/'/g, "''")}'!$${huruf(c)}$${r0}:$${huruf(c)}$${r1}`;
const EMU = 9525;
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';

const isi = (hex: string) => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
const teks = (sz: number, warna: string, b = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b ? 1 : 0}">${isi(warna)}<a:latin typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="id-ID"/></a:p></c:txPr>`;

function strCache(xs?: string[]) {
  if (!xs) return '';
  return `<c:strCache><c:ptCount val="${xs.length}"/>${xs.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
}
function numCache(xs: number[] | undefined, fmt: string) {
  if (!xs) return '';
  return `<c:numCache><c:formatCode>${esc(fmt)}</c:formatCode><c:ptCount val="${xs.length}"/>${xs.map((v, i) => `<c:pt idx="${i}"><c:v>${Number.isFinite(v) ? v : 0}</c:v></c:pt>`).join('')}</c:numCache>`;
}

export function xmlChart(g: GrafikExcel): string {
  const pal = PALET_GRAFIK_EXCEL[temaExcel.tema];
  const fmt = g.fmt ?? '#,##0';
  const n = g.r1 - g.r0 + 1;
  const INK = temaExcel.tema === 'lx' ? '2B2322' : '1F1F1F', MUTED = temaExcel.tema === 'lx' ? '756762' : '6B6B6B';
  const cat = `<c:cat><c:strRef><c:f>${esc(rg(g.sheet, g.katKol, g.r0, g.r1))}</c:f>${strCache(g.katCache)}</c:strRef></c:cat>`;
  const val = (s: GrafikExcel['seri'][number]) => `<c:val><c:numRef><c:f>${esc(rg(g.sheet, s.kol, g.r0, g.r1))}</c:f>${numCache(s.cache, fmt)}</c:numRef></c:val>`;
  const judul = `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1">${isi(INK)}</a:defRPr></a:pPr><a:r><a:rPr lang="id-ID" sz="1200" b="1">${isi(INK)}<a:latin typeface="Arial"/></a:rPr><a:t>${esc(g.judul)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`;
  let plot: string;
  let legenda = '';
  if (g.jenis === 'donut') {
    const s = g.seri[0];
    const dpt = Array.from({ length: n }, (_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${isi(i < pal.length ? pal[i] : 'A3A3A3')}<a:ln w="19050">${isi('FFFFFF')}</a:ln></c:spPr></c:dPt>`).join('');
    const lbl = `<c:dLbls><c:numFmt formatCode="0.0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${teks(900, INK, true)}<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>`;
    plot = `<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(s.nama)}</c:v></c:tx>${dpt}${lbl}${cat}${val(s)}</c:ser><c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
    legenda = `<c:legend><c:legendPos val="r"/><c:overlay val="0"/>${teks(900, INK)}</c:legend>`;
  } else {
    const horiz = g.jenis === 'bar';
    const ser = g.seri.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.nama)}</c:v></c:tx><c:spPr>${isi(pal[i % pal.length])}</c:spPr><c:invertIfNegative val="0"/>`
      + `<c:dLbls><c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${teks(800, INK)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
      + `${cat}${val(s)}</c:ser>`).join('');
    const garisSumbu = `<c:spPr><a:ln w="6350">${isi('D9D9D9')}</a:ln></c:spPr>`;
    plot = `<c:barChart><c:barDir val="${horiz ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>`
      + `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${horiz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${garisSumbu}${teks(900, INK)}<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
      + `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz ? 't' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350">${isi('EEEEEE')}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${teks(800, MUTED)}<c:crossAx val="5001"/><c:crosses val="${horiz ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
    if (g.seri.length > 1) legenda = `<c:legend><c:legendPos val="t"/><c:overlay val="0"/>${teks(900, INK)}</c:legend>`;
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="${NS_R}"><c:roundedCorners val="0"/>`
    + `<c:chart>${judul}<c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>${legenda}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>`
    + `<c:spPr>${isi('FFFFFF')}<a:ln w="9525">${isi('D9D9D9')}</a:ln></c:spPr></c:chartSpace>`;
}

const anchor = (g: GrafikExcel, id: number, rid: string) =>
  `<xdr:oneCellAnchor><xdr:from><xdr:col>${g.kol - 1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.baris - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>`
  + `<xdr:ext cx="${g.lebarPx * EMU}" cy="${g.tinggiPx * EMU}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="Grafik ${id}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>`
  + `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;

const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Suntikkan grafik ke zip .xlsx (JSZip). */
export async function tambahGrafikXlsx(zip: any, grafik: GrafikExcel[]) {
  if (!grafik.length) return;
  const wbXml: string = await zip.file('xl/workbook.xml').async('string');
  const wbRels: string = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const target = (rid: string) => { const m = new RegExp(`<Relationship [^>]*Id="${rid}"[^>]*>`).exec(wbRels); const t = m && /Target="([^"]+)"/.exec(m[0]); return t ? t[1].replace(/^\/?xl\//, '').replace(/^\//, '') : null; };
  const fileSheet = new Map<string, string>();
  for (const m of wbXml.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"[^>]*\/>/g)) { const t = target(m[2]); if (t) fileSheet.set(unesc(m[1]), `xl/${t}`); }
  let ct: string = await zip.file('[Content_Types].xml').async('string');
  let nChart = Object.keys(zip.files).filter((f: string) => /^xl\/charts\/chart\d+\.xml$/.test(f)).length;
  let nDrawing = Object.keys(zip.files).filter((f: string) => /^xl\/drawings\/drawing\d+\.xml$/.test(f)).length;
  const perSheet = new Map<string, GrafikExcel[]>();
  for (const g of grafik) { const f = fileSheet.get(g.sheet); if (f) perSheet.set(f, [...(perSheet.get(f) ?? []), g]); }
  for (const [fSheet, gs] of perSheet) {
    const dir = fSheet.replace(/[^/]+$/, ''), base = fSheet.slice(dir.length);
    const fRels = `${dir}_rels/${base}.rels`;
    let sx: string = await zip.file(fSheet).async('string');
    let rels: string = zip.file(fRels) ? await zip.file(fRels).async('string') : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
    // drawing yang sudah ada (mis. logo) → tambahkan anchor ke sana; kalau belum ada → buat baru
    let fDrawing: string;
    const dm = /<drawing r:id="([^"]+)"\/>/.exec(sx);
    if (dm) {
      const rm = new RegExp(`<Relationship [^>]*Id="${dm[1]}"[^>]*>`).exec(rels)!;
      const t = /Target="([^"]+)"/.exec(rm[0])![1];
      fDrawing = t.startsWith('/') ? t.slice(1) : `xl/${t.replace(/^\.\.\//, '')}`;
    } else {
      fDrawing = `xl/drawings/drawing${++nDrawing}.xml`;
      while (zip.file(fDrawing)) fDrawing = `xl/drawings/drawing${++nDrawing}.xml`;
      zip.file(fDrawing, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="${NS_XDR}" xmlns:a="${NS_A}" xmlns:r="${NS_R}"></xdr:wsDr>`);
      ct = ct.replace('</Types>', `<Override PartName="/${fDrawing}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
      const rid = 'rIdGrafikDrw';
      rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="${NS_R}/drawing" Target="../drawings/${fDrawing.split('/').pop()}"/></Relationships>`);
      // posisi <drawing> menurut skema: sebelum legacyDrawing/…/tableParts dan extLst tingkat worksheet (= <extLst> terakhir; extLst di dalam cfRule lebih awal)
      const ext = sx.lastIndexOf('<extLst>');
      const sebelum = [...['<legacyDrawing', '<legacyDrawingHF', '<picture', '<oleObjects', '<controls', '<webPublishItems', '<tableParts'].map(t => sx.indexOf(t)), ext > sx.lastIndexOf('</conditionalFormatting>') ? ext : -1].filter(i => i >= 0);
      const pos = sebelum.length ? Math.min(...sebelum) : sx.lastIndexOf('</worksheet>');
      sx = sx.slice(0, pos) + `<drawing r:id="${rid}"/>` + sx.slice(pos);
      zip.file(fSheet, sx);
    }
    zip.file(fRels, rels);
    const fdRels = fDrawing.replace(/([^/]+)$/, '_rels/$1.rels');
    let drels: string = zip.file(fdRels) ? await zip.file(fdRels).async('string') : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
    let dx: string = await zip.file(fDrawing).async('string');
    if (!/xmlns:r=/.test(dx.slice(0, 600))) dx = dx.replace('<xdr:wsDr ', `<xdr:wsDr xmlns:r="${NS_R}" `);
    let anchors = '';
    gs.forEach((g, i) => {
      const fChart = `xl/charts/chart${++nChart}.xml`;
      zip.file(fChart, xmlChart(g));
      ct = ct.replace('</Types>', `<Override PartName="/${fChart}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`);
      const rid = `rIdGrafik${i + 1}`;
      drels = drels.replace('</Relationships>', `<Relationship Id="${rid}" Type="${NS_R}/chart" Target="../charts/chart${nChart}.xml"/></Relationships>`);
      anchors += anchor(g, 9000 + i, rid);
    });
    dx = dx.replace(/<\/xdr:wsDr>\s*$/, `${anchors}</xdr:wsDr>`);
    zip.file(fDrawing, dx);
    zip.file(fdRels, drels);
  }
  zip.file('[Content_Types].xml', ct);
}
