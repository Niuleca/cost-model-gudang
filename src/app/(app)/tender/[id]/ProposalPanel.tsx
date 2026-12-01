'use client';
// Langkah 4.5 — Create PPT proposal: kerangka bab mengikuti sheet "Proposal Content" (skor per tahap),
// slide company profile diambil dari template (.pptx) yang di-upload admin, slide proyek dibuat dari data tender.
import { useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { TenderRow } from '@/lib/tender';
import type { HasilTender } from '@/lib/engine/index.ts';
import type { Profile } from '@/lib/useProfile';
import { ITEM_PROPOSAL, TAHAP, pilihanAwal, idxTahap, type Tahap } from '@/lib/proposal/bab';
import type { GambarProposal } from '@/lib/proposal/slides';
import type { LangkahRencana } from '@/lib/proposal/gabung';
import { BUCKET_FOTO, fotoDiStorage } from '@/lib/warehouse';

const BUCKET = 'proposal-template', FILE = 'company-profile.pptx';
/** Template bawaan (Company Profile 2026) — dipakai bila belum ada template yang di-upload admin. */
const BAWAAN = '/brand/company-profile-2026.pptx';

async function keGambar(b: Blob): Promise<GambarProposal> {
  const data = await new Promise<string>((ok, gagal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => gagal(r.error); r.readAsDataURL(b); });
  const img = new Image();
  await new Promise<void>((ok, gagal) => { img.onload = () => ok(); img.onerror = () => gagal(new Error('Gambar tidak bisa dibaca')); img.src = data; });
  // perkecil supaya file PPT tidak membengkak (sisi terpanjang ≤ 2000 px)
  const sk = Math.min(1, 2000 / Math.max(img.width, img.height));
  if (sk < 1 || !/^data:image\/(png|jpeg)/.test(data)) {
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sk); c.height = Math.round(img.height * sk);
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height };
  }
  return { data, w: img.width, h: img.height };
}

export default function ProposalPanel({ t, hasil, profile }: { t: TenderRow; hasil: HasilTender | null; profile: Profile | null }) {
  const sb = supabaseBrowser();
  const [tahap, setTahap] = useState<Tahap>('round1');
  const [pilih, setPilih] = useState<Record<string, boolean>>(() => pilihanAwal('round1'));
  const [tpl, setTpl] = useState<{ ada: boolean; diubah?: string; ukuran?: number } | null>(null);
  const [layout, setLayout] = useState<GambarProposal | null>(null);
  const [foto, setFoto] = useState<GambarProposal | null>(null);
  const [fotoSumber, setFotoSumber] = useState<'gudang' | 'upload' | null>(null);
  const [proses, setProses] = useState<string | null>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const bolehUpload = !!profile && (profile.is_master || profile.role === 'admin' || profile.role === 'manager');

  async function cekTemplate() {
    const { data } = await sb.storage.from(BUCKET).list('', { search: FILE });
    const f = ((data ?? []) as { name: string; updated_at?: string | null; created_at?: string | null; metadata?: { size?: number } | null }[]).find(x => x.name === FILE);
    setTpl(f ? { ada: true, diubah: f.updated_at ?? f.created_at ?? undefined, ukuran: f.metadata?.size } : { ada: false });
  }
  useEffect(() => { void cekTemplate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // foto gudang terpilih (bila ada) dipakai otomatis di slide Warehouse
  useEffect(() => {
    const p = t.asumsi.gudang?.foto?.[0];
    if (!p || fotoSumber === 'upload') return;
    (async () => {
      try {
        const blob = fotoDiStorage(p) ? (await sb.storage.from(BUCKET_FOTO).download(p)).data : await (await fetch(p)).blob();
        if (blob) { setFoto(await keGambar(blob)); setFotoSumber('gudang'); }
      } catch { /* tanpa foto → kotak "Insert warehouse photo" */ }
    })();
  }, [t.asumsi.gudang?.foto]); // eslint-disable-line react-hooks/exhaustive-deps

  const gantiTahap = (x: Tahap) => { setTahap(x); setPilih(pilihanAwal(x)); };
  const bab = useMemo(() => {
    const m = new Map<string, typeof ITEM_PROPOSAL>();
    for (const i of ITEM_PROPOSAL) m.set(`${i.bab}|${i.babNama}`, [...(m.get(`${i.bab}|${i.babNama}`) ?? []), i]);
    return [...m.entries()];
  }, []);
  const nSlide = ITEM_PROPOSAL.filter(i => pilih[i.id]).reduce((a, i) => a + i.slide.length, 0);

  async function uploadTemplate(f: File) {
    if (!/\.pptx$/i.test(f.name)) { setPesan({ ok: false, teks: 'Template harus file .pptx (company profile).' }); return; }
    setProses('Mengunggah template…'); setPesan(null);
    const { error } = await sb.storage.from(BUCKET).upload(FILE, f, { upsert: true, contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
    setProses(null);
    if (error) { setPesan({ ok: false, teks: `Upload gagal: ${error.message}` }); return; }
    setPesan({ ok: true, teks: 'Template company profile diperbarui — PPT berikutnya memakai versi ini.' });
    void cekTemplate();
  }

  async function buat() {
    if (!hasil) { setPesan({ ok: false, teks: 'Hitung dulu (Summary cost) sebelum membuat proposal.' }); return; }
    setPesan(null);
    try {
      setProses('Mengambil template company profile…');
      let tplBuf: ArrayBuffer | null = null;
      if (tpl?.ada) { const { data } = await sb.storage.from(BUCKET).download(FILE); if (data) tplBuf = await data.arrayBuffer(); }
      if (!tplBuf) { const r = await fetch(BAWAAN); if (!r.ok) throw new Error('Template company profile tidak bisa diambil — coba muat ulang halaman.'); tplBuf = await r.arrayBuffer(); }
      setProses('Membuat slide proyek…');
      const dipilih = ITEM_PROPOSAL.filter(i => pilih[i.id]);
      const idBaru = dipilih.flatMap(i => i.slide.filter(s => s.jenis === 'baru').map(s => (s as { id: string }).id));
      const { buatSlideProyek } = await import('@/lib/proposal/slides');
      const g = await buatSlideProyek({ t, h: hasil, layout, fotoGudang: foto }, idBaru);
      const rencana: LangkahRencana[] = dipilih.flatMap(i => i.slide.map(s => s.jenis === 'template' ? { jenis: 'template' as const, kunci: s.kunci, no: s.no } : { jenis: 'baru' as const, urut: g.ids.indexOf(s.id) }))
        .filter(l => l.jenis === 'template' || l.urut >= 0);
      setProses('Menggabungkan dengan company profile…');
      const { gabungProposal } = await import('@/lib/proposal/gabung');
      const bulan = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      const blob = await gabungProposal(tplBuf, g.buf, rencana, {
        label: `PROPOSAL FOR ${t.customer.toUpperCase()}`, judul1: 'Warehouse Solution', judul2: 'Proposal',
        deskripsi: `Warehouse & distribution solution for ${t.customer} in ${t.kab_kota}, ${t.provinsi} — prepared by LX Pantos Indonesia.`,
        tanggal: bulan, lokasi: `${t.kab_kota}, ${t.provinsi}`,
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Proposal_${(t.kode || t.customer).replace(/[^\w-]+/g, '_')}_${TAHAP.find(x => x.v === tahap)?.l.split(' ')[0] ?? tahap}.pptx`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setPesan({ ok: true, teks: `PPT proposal dibuat (${rencana.length} slide). Slide proyek bisa diedit langsung di PowerPoint; isian bertanda [ ] perlu dilengkapi.` });
    } catch (e) {
      setPesan({ ok: false, teks: (e as Error).message });
    } finally { setProses(null); }
  }

  return <div className="card proposal-panel">
    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div><h2 style={{ margin: 0 }}>Create PPT proposal</h2>
        <p className="small muted">Kerangka bab mengikuti <b>Proposal Content</b> (skor kepentingan per tahap). Slide company profile diambil dari template; slide kebutuhan, solusi & commercial dibuat dari data tender ini.</p></div>
    </div>

    <div className="proposal-atas">
      <label className="f"><span>Tahap proposal</span>
        <select value={tahap} onChange={e => gantiTahap(e.target.value as Tahap)}>{TAHAP.map(x => <option key={x.v} value={x.v}>{x.l}</option>)}</select></label>
      <div className="small muted">Bab dengan skor ≥ 3 untuk tahap ini dicentang otomatis — boleh diubah manual.</div>
    </div>

    <div className="proposal-bab">
      {bab.map(([k, items]) => {
        const [no, nama] = k.split('|');
        return <section key={k}>
          <h3>{Number(no) > 0 && Number(no) < 13 ? `${no}. ` : ''}{nama}</h3>
          {items.map(i => <label key={i.id} className="proposal-item">
            <input type="checkbox" checked={!!pilih[i.id]} disabled={i.wajib} onChange={e => setPilih(p => ({ ...p, [i.id]: e.target.checked }))} />
            <span>{i.nama}</span>
            <small className="muted">{i.slide.some(s => s.jenis === 'template') ? 'company profile' : 'dari data tender'}{i.wajib ? '' : ` · skor ${i.skor[idxTahap(tahap)]}`}</small>
          </label>)}
        </section>;
      })}
    </div>

    <div className="proposal-gambar">
      <label className="f"><span>Gambar layout (opsional)</span>
        <input type="file" accept="image/png,image/jpeg" onChange={async e => { const f = e.target.files?.[0]; if (f) setLayout(await keGambar(f)); }} />
        <small className="muted">{layout ? '✓ dipakai di slide Layout design' : 'Unduh PNG dari langkah 3.5 Layout 2D, lalu pilih di sini'}</small></label>
      <label className="f"><span>Foto gudang (opsional)</span>
        <input type="file" accept="image/png,image/jpeg" onChange={async e => { const f = e.target.files?.[0]; if (f) { setFoto(await keGambar(f)); setFotoSumber('upload'); } }} />
        <small className="muted">{foto ? (fotoSumber === 'gudang' ? '✓ foto gudang terpilih (3.1) dipakai' : '✓ foto upload dipakai') : 'Kosong = kotak "Insert warehouse photo"'}</small></label>
    </div>

    <div className="proposal-bawah">
      <div className="small">
        Template company profile: {tpl == null ? 'memeriksa…' : tpl.ada ? <b>tersedia{tpl.diubah ? ` · diperbarui ${new Date(tpl.diubah).toLocaleDateString('id-ID')}` : ''}{tpl.ukuran ? ` · ${(tpl.ukuran / 1048576).toFixed(1)} MB` : ''}</b> : <b>bawaan (Company Profile 2026)</b>}
        {bolehUpload && <label className="link-kecil" style={{ marginLeft: 10, cursor: 'pointer' }}>{tpl?.ada ? 'Ganti template…' : 'Pakai versi lain…'}
          <input type="file" accept=".pptx" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void uploadTemplate(f); e.target.value = ''; }} /></label>}
      </div>
      <button type="button" onClick={buat} disabled={!!proses || tpl == null || !hasil}>{proses ?? `Buat PPT proposal (${nSlide} slide)`}</button>
    </div>
    {pesan && <p className={`small ${pesan.ok ? 'ok' : 'bad'}`} role="status">{pesan.teks}</p>}
  </div>;
}
