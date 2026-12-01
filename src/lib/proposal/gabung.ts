'use client';
// Menggabungkan slide proyek (dibuat pptxgenjs) ke dalam template company profile (.pptx) di browser:
// slide template yang dipilih dipertahankan apa adanya, slide baru disalin beserta gambar/grafiknya dan
// dipasangkan ke layout "MAIN" template (header logo LX & tagline), lalu urutan slide disusun ulang.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Zip = any;

export type LangkahRencana = { jenis: 'template'; kunci: string[]; no: number } | { jenis: 'baru'; urut: number };
export interface TeksCover { judul1?: string; judul2?: string; label?: string; deskripsi?: string; tanggal?: string; lokasi?: string }

const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT_SLIDE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const CT_CHART = 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const relsDari = (xml: string) => [...xml.matchAll(/<Relationship\b[^>]*\/>/g)].map(m => ({
  xml: m[0], id: /Id="([^"]+)"/.exec(m[0])![1], type: /Type="([^"]+)"/.exec(m[0])![1], target: /Target="([^"]+)"/.exec(m[0])![1], external: /TargetMode="External"/.test(m[0]),
}));
const relsXml = (rs: { id: string; type: string; target: string; external?: boolean }[]) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rs.map(r => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(unesc(r.target))}"${r.external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
/** Gabungkan path relatif terhadap folder part sumber. */
const resolve = (dir: string, target: string) => {
  if (target.startsWith('/')) return target.slice(1);
  const bag = dir.split('/').filter(Boolean);
  for (const p of target.split('/')) { if (p === '..') bag.pop(); else if (p !== '.') bag.push(p); }
  return bag.join('/');
};
const relPath = (part: string) => part.replace(/([^/]+)$/, '_rels/$1.rels');
const teksSlide = (xml: string) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => unesc(m[1])).join(' ');

export async function gabungProposal(templateBuf: ArrayBuffer, baruBuf: ArrayBuffer, rencana: LangkahRencana[], cover?: TeksCover): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zt: Zip = await JSZip.loadAsync(templateBuf);
  const zg: Zip = await JSZip.loadAsync(baruBuf);
  const baca = async (z: Zip, p: string) => (z.file(p) ? (await z.file(p).async('string')) as string : null);

  let pres = (await baca(zt, 'ppt/presentation.xml'))!;
  let presRels = relsDari((await baca(zt, 'ppt/_rels/presentation.xml.rels'))!);
  let ct = (await baca(zt, '[Content_Types].xml'))!;

  // --- slide template sesuai urutan
  const sldIds = [...pres.matchAll(/<p:sldId [^>]*id="(\d+)"[^>]*r:id="([^"]+)"[^>]*\/>/g)].map(m => ({ id: Number(m[1]), rid: m[2] }));
  const tSlides = sldIds.map(s => ({ ...s, part: resolve('ppt', presRels.find(r => r.id === s.rid)!.target) }));
  const teks = await Promise.all(tSlides.map(async s => (await baca(zt, s.part)) ?? ''));
  const cari = (l: Extract<LangkahRencana, { jenis: 'template' }>) => {
    // cocokkan ke judul (awal teks slide) supaya kata yang sama di pita bawah slide lain tidak salah terpilih
    for (const k of l.kunci) { const i = teks.findIndex(x => teksSlide(x).slice(0, 160).toLowerCase().includes(k.toLowerCase())); if (i >= 0) return i; }
    return l.no - 1 < tSlides.length ? l.no - 1 : -1;
  };

  // --- layout "MAIN" (header logo & tagline) untuk slide baru
  const layouts = Object.keys(zt.files).filter(f => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(f));
  let layoutMain = '';
  for (const f of layouts) if (/<p:cSld name="MAIN"/.test((await baca(zt, f)) ?? '')) layoutMain = f;
  if (!layoutMain && tSlides[1]) { const rl = relsDari((await baca(zt, relPath(tSlides[1].part))) ?? ''); const l = rl.find(r => r.type.endsWith('/slideLayout')); if (l) layoutMain = resolve('ppt/slides', l.target); }
  if (!layoutMain) layoutMain = layouts[0];

  // --- salin slide baru
  const nomorMaks = (pola: RegExp) => Math.max(0, ...Object.keys(zt.files).map(f => Number(pola.exec(f)?.[1] ?? 0)));
  let nSlide = nomorMaks(/^ppt\/slides\/slide(\d+)\.xml$/);
  let nChart = nomorMaks(/^ppt\/charts\/chart(\d+)\.xml$/);
  const gSlides = Object.keys(zg.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)![1]) - Number(/(\d+)\.xml$/.exec(b)![1]));
  const tambahCt = (part: string, tipe: string) => { if (!ct.includes(`PartName="/${part}"`)) ct = ct.replace('</Types>', `<Override PartName="/${part}" ContentType="${tipe}"/></Types>`); };
  const pastikanDefault = (ext: string, tipe: string) => { if (!new RegExp(`<Default Extension="${ext}"`, 'i').test(ct)) ct = ct.replace('<Default ', `<Default Extension="${ext}" ContentType="${tipe}"/><Default `); };
  pastikanDefault('png', 'image/png'); pastikanDefault('jpeg', 'image/jpeg'); pastikanDefault('jpg', 'image/jpeg'); pastikanDefault('xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const salinBiner = async (dari: string, ke: string) => zt.file(ke, await zg.file(dari).async('uint8array'));
  const partBaru: string[] = [];
  for (let k = 0; k < gSlides.length; k++) {
    const src = gSlides[k];
    const tujuan = `ppt/slides/slide${++nSlide}.xml`;
    zt.file(tujuan, (await baca(zg, src))!);
    const rels = relsDari((await baca(zg, relPath(src))) ?? '');
    const out: { id: string; type: string; target: string; external?: boolean }[] = [];
    for (const r of rels) {
      if (r.external) { out.push(r); continue; }
      const t = r.type.split('/').pop();
      if (t === 'slideLayout') { out.push({ ...r, target: `../slideLayouts/${layoutMain.split('/').pop()}` }); continue; }
      if (t === 'notesSlide') continue;
      const asal = resolve('ppt/slides', r.target);
      if (t === 'chart') {
        const nama = `chart${++nChart}.xml`;
        zt.file(`ppt/charts/${nama}`, (await baca(zg, asal))!);
        tambahCt(`ppt/charts/${nama}`, CT_CHART);
        const cr = relsDari((await baca(zg, relPath(asal))) ?? '');
        const cOut = [];
        for (const c of cr) {
          if (c.external) { cOut.push(c); continue; }
          const ca = resolve('ppt/charts', c.target), cn = `ppt/embeddings/leca_${nChart}_${ca.split('/').pop()}`;
          await salinBiner(ca, cn);
          cOut.push({ ...c, target: `../embeddings/${cn.split('/').pop()}` });
        }
        zt.file(`ppt/charts/_rels/${nama}.rels`, relsXml(cOut));
        out.push({ ...r, target: `../charts/${nama}` });
        continue;
      }
      // gambar / media lain
      const ke = `ppt/media/leca_${nSlide}_${asal.split('/').pop()}`;
      await salinBiner(asal, ke);
      out.push({ ...r, target: `../media/${ke.split('/').pop()}` });
    }
    zt.file(relPath(tujuan), relsXml(out));
    tambahCt(tujuan, CT_SLIDE);
    partBaru.push(tujuan);
  }

  // --- susun ulang daftar slide
  let idMaks = Math.max(255, ...sldIds.map(s => s.id));
  const dipakai = new Set<number>();
  const daftar: { id: number; rid: string }[] = [];
  for (const l of rencana) {
    if (l.jenis === 'template') { const i = cari(l); if (i < 0 || dipakai.has(i)) continue; dipakai.add(i); daftar.push({ id: tSlides[i].id, rid: tSlides[i].rid }); }
    else { const part = partBaru[l.urut]; if (!part) continue; const rid = `rIdLeca${l.urut + 1}`; presRels.push({ id: rid, type: `${NS_R}/slide`, target: part.replace(/^ppt\//, ''), xml: '', external: false }); daftar.push({ id: ++idMaks, rid }); }
  }
  // buang slide template yang tidak dipakai (part, rels, notes, content type)
  for (let i = 0; i < tSlides.length; i++) {
    if (dipakai.has(i)) continue;
    const s = tSlides[i];
    const rl = relsDari((await baca(zt, relPath(s.part))) ?? '');
    for (const r of rl) if (r.type.endsWith('/notesSlide')) { const np = resolve('ppt/slides', r.target); zt.remove(np); zt.remove(relPath(np)); ct = ct.replace(new RegExp(`<Override PartName="/${np.replace(/\//g, '\\/')}"[^>]*/>`), ''); }
    zt.remove(s.part); zt.remove(relPath(s.part));
    ct = ct.replace(new RegExp(`<Override PartName="/${s.part.replace(/\//g, '\\/')}"[^>]*/>`), '');
    presRels = presRels.filter(r => r.id !== s.rid);
  }
  pres = pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${daftar.map(s => `<p:sldId id="${s.id}" r:id="${s.rid}"/>`).join('')}</p:sldIdLst>`);
  zt.file('ppt/presentation.xml', pres);
  zt.file('ppt/_rels/presentation.xml.rels', relsXml(presRels));
  zt.file('[Content_Types].xml', ct);
  const app = await baca(zt, 'docProps/app.xml');
  if (app) zt.file('docProps/app.xml', app.replace(/<Slides>\d+<\/Slides>/, `<Slides>${daftar.length}</Slides>`));

  // --- teks cover (slide template pertama yang dipakai & berisi "COMPANY PROFILE")
  if (cover) {
    const i = teks.findIndex(x => /COMPANY PROFILE/i.test(teksSlide(x)));
    if (i >= 0 && dipakai.has(i)) {
      let x = teks[i];
      const ganti = (lama: RegExp, baru?: string) => { if (baru == null) return; x = x.replace(lama, `<a:t>${esc(baru)}</a:t>`); };
      ganti(/<a:t>COMPANY PROFILE[^<]*<\/a:t>/, cover.label);
      ganti(/<a:t>LX Pantos<\/a:t>/, cover.judul1);
      ganti(/<a:t>Indonesia<\/a:t>/, cover.judul2);
      ganti(/<a:t>(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}<\/a:t>/, cover.tanggal);
      ganti(/<a:t>Cikarang Barat, Bekasi<\/a:t>/, cover.lokasi);
      if (cover.deskripsi) x = x.replace(/<a:p>(?:(?!<\/a:p>)[\s\S])*?Your end-to-end(?:(?!<\/a:p>)[\s\S])*?<\/a:p>/, p => {
        let pertama = true;
        return p.replace(/<a:t>[^<]*<\/a:t>/g, () => { const r = pertama ? `<a:t>${esc(cover.deskripsi!)}</a:t>` : '<a:t></a:t>'; pertama = false; return r; });
      });
      zt.file(tSlides[i].part, x);
    }
  }

  // --- bersihkan media / grafik yang tidak lagi dirujuk (dari slide yang dibuang) & entri folder di zip
  for (const f of Object.keys(zt.files)) if (zt.files[f]?.dir) delete zt.files[f];   // hanya entri folder (zt.remove akan ikut menghapus isinya)
  // dua putaran: grafik yatim dibuang dulu, lalu embedding / media yang hanya dirujuk grafik itu
  for (let putaran = 0; putaran < 2; putaran++) {
    const dirujuk = new Set<string>();
    for (const f of Object.keys(zt.files).filter(n => n.endsWith('.rels'))) {
      const dir = f.replace(/_rels\/[^/]+\.rels$/, '').replace(/\/$/, '');
      for (const r of relsDari((await baca(zt, f)) ?? '')) if (!r.external) dirujuk.add(resolve(dir, r.target));
    }
    for (const f of Object.keys(zt.files)) {
      if (!zt.files[f]) continue;
      if (/^ppt\/(media|embeddings)\//.test(f) && !dirujuk.has(f)) zt.remove(f);
      if (/^ppt\/charts\/[^/]+\.xml$/.test(f) && !dirujuk.has(f)) { zt.remove(f); zt.remove(relPath(f)); ct = ct.replace(new RegExp(`<Override PartName="/${f.replace(/\//g, '\\/')}"[^>]*/>`), ''); }
    }
  }
  zt.file('[Content_Types].xml', ct);

  return zt.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', compression: 'DEFLATE' });
}
