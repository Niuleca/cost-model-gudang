'use client';
import ExportButton from '@/components/ExportButton';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { angka, persen, rp, tanggal, INDUSTRI } from '@/lib/format';
import { labelStatus, pillStatus, MENANG, KALAH } from '@/lib/status';
import Grafik, { ringkasRp, warnaKe } from '@/components/Grafik';

interface Ov {
  id: string; kode: string | null; customer: string; industri: string | null; provinsi: string; kab_kota: string; tipe_gudang: string;
  skema: string; status: string; created_at: string; durasi_kontrak_bulan: number; jumlah_shift: number;
  biaya_bulan: number | null; pendapatan_bulan: number | null; gp_persen: number | null; headcount: number | null; luas_m2: number | null;
  posisi_palet: number | null; tarif_storage: number | null; uom_storage: string | null; tarif_handling_in: number | null;
  tarif_handling_out: number | null; uom_handling: string | null; uom_handling_out: string | null; simple_cm: boolean | null;
  vol_storage: number | null; vol_handling_in: number | null; vol_handling_out: number | null;
}

const MAKS_PILIH = 6;

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const selisih = (x: number | null, ref: number | null) => x == null || ref == null || ref === 0 ? null : x / ref - 1;

/** Menu 10 · Perbandingan harga dengan project sebelumnya (UoM sama, filter industri/provinsi/tipe). */
export default function Perbandingan() {
  const [rows, setRows] = useState<Ov[]>([]);
  const [acuan, setAcuan] = useState('');
  const [f, setF] = useState({ industri: '', provinsi: '', tipe: '', hasil: '' });
  const [pilih, setPilih] = useState<string[]>([]);
  const togglePilih = (id: string) => setPilih(p => p.includes(id) ? p.filter(x => x !== id) : p.length >= MAKS_PILIH ? p : [...p, id]);
  const terpilih = pilih.map(id => rows.find(r => r.id === id)).filter((r): r is Ov => !!r);
  useEffect(() => {
    supabaseBrowser().from('tender_overview').select('*').eq('jenis_tender', 'warehouse').not('biaya_bulan', 'is', null).order('created_at', { ascending: false })
      .then(({ data }: { data: unknown }) => setRows((data ?? []) as Ov[]));
  }, []);

  const ref = rows.find(r => r.id === acuan) ?? null;
  const pembanding = useMemo(() => rows.filter(r => r.id !== acuan
    && (!f.industri || r.industri === f.industri) && (!f.provinsi || r.provinsi === f.provinsi) && (!f.tipe || r.tipe_gudang === f.tipe)
    && (!f.hasil || (f.hasil === 'menang' ? MENANG.includes(r.status) : f.hasil === 'kalah' ? KALAH.includes(r.status) : true))
    && (!ref || (r.uom_storage === ref.uom_storage && r.uom_handling === ref.uom_handling && (r.uom_handling_out ?? r.uom_handling) === (ref.uom_handling_out ?? ref.uom_handling)))), [rows, acuan, f, ref]);

  const biayaM2 = (r: Ov) => r.biaya_bulan && r.luas_m2 ? Number(r.biaya_bulan) / Number(r.luas_m2) : null;
  const med = {
    storage: median(pembanding.map(r => Number(r.tarif_storage)).filter(Boolean)),
    hi: median(pembanding.map(r => Number(r.tarif_handling_in)).filter(Boolean)),
    ho: median(pembanding.map(r => Number(r.tarif_handling_out)).filter(Boolean)),
    gp: median(pembanding.map(r => Number(r.gp_persen)).filter(x => x !== 0)),
    m2: median(pembanding.map(biayaM2).filter((x): x is number => x != null)),
  };
  const provinsi = Array.from(new Set(rows.map(r => r.provinsi))).sort();
  const tipe = Array.from(new Set(rows.map(r => r.tipe_gudang))).sort();

  const Delta = ({ x, r }: { x: number | null; r: number | null }) => {
    const d = selisih(x, r); if (d == null) return null;
    return <div className="small" style={{ color: Math.abs(d) < 0.1 ? 'var(--muted)' : d > 0 ? 'var(--warn)' : 'var(--accent)' }}>{d > 0 ? '+' : ''}{(d * 100).toFixed(0)}% vs median</div>;
  };

  return (
    <>
      <div className="head"><div><div className="eyebrow">Menu 10 · Perbandingan harga</div><h1>Bandingkan dengan project sebelumnya</h1></div>
        <ExportButton nama="Perbandingan_Harga" rows={(ref ? [ref, ...pembanding] : pembanding).map(r => ({ ...r, status: labelStatus(r.status), biaya_m2: biayaM2(r) }))}
          kolom={[{ key: 'kode', label: 'Kode' }, { key: 'customer', label: 'Customer' }, { key: 'industri', label: 'Industri' }, { key: 'kab_kota', label: 'Lokasi' },
            { key: 'status', label: 'Status' }, { key: 'jumlah_shift', label: 'Shift', type: 'number' }, { key: 'luas_m2', label: 'Luas (m²)', type: 'number' },
            { key: 'headcount', label: 'Headcount', type: 'number' }, { key: 'tarif_storage', label: 'Tarif storage', type: 'number' }, { key: 'uom_storage', label: 'UoM storage' },
            { key: 'tarif_handling_in', label: 'Tarif handling in', type: 'number' }, { key: 'tarif_handling_out', label: 'Tarif handling out', type: 'number' },
            { key: 'uom_handling', label: 'UoM handling in' }, { key: 'uom_handling_out', label: 'UoM handling out' }, { key: 'biaya_m2', label: 'Biaya per m² per bulan', type: 'number' }, { key: 'gp_persen', label: 'GP', type: 'percent' }]} /></div>
      <div className="card">
        <div className="grid3">
          <label className="f" htmlFor="acuan">Tender acuan
            <select id="acuan" value={acuan} onChange={e => setAcuan(e.target.value)}><option value="">— tanpa acuan —</option>{rows.map(r => <option key={r.id} value={r.id}>{r.kode} · {r.customer}</option>)}</select></label>
          <label className="f" htmlFor="pi">Industri<select id="pi" value={f.industri} onChange={e => setF({ ...f, industri: e.target.value })}><option value="">Semua</option>{INDUSTRI.map(i => <option key={i}>{i}</option>)}</select></label>
          <label className="f" htmlFor="pp">Provinsi<select id="pp" value={f.provinsi} onChange={e => setF({ ...f, provinsi: e.target.value })}><option value="">Semua</option>{provinsi.map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="f" htmlFor="pt">Tipe gudang<select id="pt" value={f.tipe} onChange={e => setF({ ...f, tipe: e.target.value })}><option value="">Semua</option>{tipe.map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="f" htmlFor="ph">Hasil<select id="ph" value={f.hasil} onChange={e => setF({ ...f, hasil: e.target.value })}><option value="">Semua</option><option value="menang">Menang saja</option><option value="kalah">Kalah saja</option></select></label>
        </div>
        {ref && <p className="small muted">Hanya membandingkan tender dengan UoM storage “{ref.uom_storage}” dan handling “{ref.uom_handling}” yang sama. Tarif berbeda wajar bila lokasi (UMK), shift, atau skema berbeda.</p>}
      </div>

      <div className="kpis">
        <div className="kpi"><span className="small muted">Median tarif storage</span><b>{rp(med.storage)}</b>{ref && <Delta x={ref.tarif_storage} r={med.storage} />}</div>
        <div className="kpi"><span className="small muted">Median handling in</span><b>{rp(med.hi)}</b>{ref && <Delta x={ref.tarif_handling_in} r={med.hi} />}</div>
        <div className="kpi"><span className="small muted">Median handling out</span><b>{rp(med.ho)}</b>{ref && <Delta x={ref.tarif_handling_out} r={med.ho} />}</div>
        <div className="kpi"><span className="small muted">Median biaya per m²/bln</span><b>{rp(med.m2)}</b>{ref && <Delta x={biayaM2(ref)} r={med.m2} />}</div>
        <div className="kpi"><span className="small muted">Median GP</span><b>{persen(med.gp)}</b>{ref && <span className="small muted">acuan {persen(ref.gp_persen)}</span>}</div>
        <div className="kpi"><span className="small muted">Jumlah pembanding</span><b>{pembanding.length}</b></div>
      </div>

      <BandingTerpilih rows={terpilih} onHapus={id => setPilih(p => p.filter(x => x !== id))} onKosongkan={() => setPilih([])} />
      <div className="tablewrap"><table>
        <thead><tr><th className="kol-pilih" title={`Pilih maksimal ${MAKS_PILIH} project untuk dibandingkan`}>Banding</th><th>Tender</th><th>Industri</th><th>Lokasi</th><th>Status</th><th className="num">Shift</th><th className="num">Luas</th><th className="num">HC</th>
          <th className="num">Storage</th><th className="num">Handling in</th><th className="num">Handling out</th><th className="num">Biaya/m²</th><th className="num">GP</th><th>Dibuat</th></tr></thead>
        <tbody>
          {ref && <Baris r={ref} acuan biayaM2={biayaM2} dipilih={pilih.includes(ref.id)} onPilih={togglePilih} penuh={pilih.length >= MAKS_PILIH} />}
          {pembanding.map(r => <Baris key={r.id} r={r} biayaM2={biayaM2} dipilih={pilih.includes(r.id)} onPilih={togglePilih} penuh={pilih.length >= MAKS_PILIH} />)}
          {pembanding.length === 0 && <tr><td colSpan={14} className="muted">Tidak ada tender pembanding dengan filter ini.</td></tr>}
        </tbody>
      </table></div>
    </>
  );
}

function Baris({ r, acuan, biayaM2, dipilih, onPilih, penuh }: { r: Ov; acuan?: boolean; biayaM2: (r: Ov) => number | null; dipilih: boolean; onPilih: (id: string) => void; penuh: boolean }) {
  return (
    <tr style={acuan ? { background: 'var(--input)' } : dipilih ? { background: 'var(--res)' } : undefined}>
      <td className="kol-pilih"><input type="checkbox" aria-label={`Bandingkan ${r.kode}`} checked={dipilih} disabled={!dipilih && penuh} onChange={() => onPilih(r.id)} /></td>
      <td><Link href={`/${r.simple_cm ? 'simple' : 'tender'}/${r.id}`}>{r.kode}</Link>{acuan && <span className="pill info" style={{ marginLeft: 6 }}>acuan</span>}<div className="small muted">{r.customer}</div></td>
      <td className="small">{r.industri ?? '—'}</td><td className="small">{r.kab_kota}</td>
      <td><span className={`pill ${pillStatus(r.status)}`}>{labelStatus(r.status)}</span></td>
      <td className="num">{r.jumlah_shift}</td><td className="num">{angka(r.luas_m2)}</td><td className="num">{r.headcount ?? '—'}</td>
      <td className="num">{rp(r.tarif_storage)}<div className="small muted">/{r.uom_storage ?? '-'}</div></td>
      <td className="num">{rp(r.tarif_handling_in)}<div className="small muted">/{r.uom_handling ?? '-'}</div></td>
      <td className="num">{rp(r.tarif_handling_out)}<div className="small muted">/{r.uom_handling_out ?? r.uom_handling ?? '-'}</div></td><td className="num">{rp(biayaM2(r))}</td><td className="num">{persen(r.gp_persen)}</td>
      <td className="small">{tanggal(r.created_at)}</td>
    </tr>
  );
}

/** Perbandingan project yang dicentang: matriks (baris = ukuran, kolom = project) dengan batang mini & penanda
 *  termurah/termahal, lalu 2 grafik ringkas. */
function BandingTerpilih({ rows, onHapus, onKosongkan }: { rows: Ov[]; onHapus: (id: string) => void; onKosongkan: () => void }) {
  if (!rows.length) return <div className="card banding-kosong small muted">Centang kolom <b>Banding</b> pada 2–{MAKS_PILIH} project di tabel untuk membandingkan tarif storage, handling in/out, luas & throughput.</div>;
  const n = (x: number | null) => (x == null ? null : Number(x));
  const uom = { storage: (r: Ov) => r.uom_storage ?? '-', in: (r: Ov) => r.uom_handling ?? '-', out: (r: Ov) => r.uom_handling_out ?? r.uom_handling ?? '-' };
  type Ukuran = { label: string; nilai: (r: Ov) => number | null; satuan: (r: Ov) => string; uang?: boolean; murahBaik?: boolean };
  const grup: { judul: string; ukuran: Ukuran[] }[] = [
    { judul: 'Tarif (harga jual per unit)', ukuran: [
      { label: 'Storage', nilai: r => n(r.tarif_storage), satuan: r => `/${uom.storage(r)}`, uang: true, murahBaik: true },
      { label: 'Handling in', nilai: r => n(r.tarif_handling_in), satuan: r => `/${uom.in(r)}`, uang: true, murahBaik: true },
      { label: 'Handling out', nilai: r => n(r.tarif_handling_out), satuan: r => `/${uom.out(r)}`, uang: true, murahBaik: true },
    ] },
    { judul: 'Kapasitas', ukuran: [
      { label: 'Luas gudang', nilai: r => n(r.luas_m2), satuan: () => 'm²' },
      { label: 'Volume storage / bln', nilai: r => n(r.vol_storage), satuan: r => uom.storage(r).replace(/\/bulan$/, '') },
    ] },
    { judul: 'Throughput per bulan', ukuran: [
      { label: 'Inbound', nilai: r => n(r.vol_handling_in), satuan: r => uom.in(r) },
      { label: 'Outbound', nilai: r => n(r.vol_handling_out), satuan: r => uom.out(r) },
    ] },
  ];
  const fmt = (u: Ukuran, v: number | null) => (v == null || !v ? '—' : u.uang ? rp(v) : angka(v));
  const kolGrid = { gridTemplateColumns: `minmax(96px, 0.7fr) repeat(${rows.length}, minmax(0, 1fr))` };
  const nama = rows.map(r => r.kode ?? r.customer);
  return <div className="card banding">
    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
      <div><h2 style={{ margin: 0 }}>Perbandingan {rows.length} project</h2>
        <p className="small muted" style={{ margin: '2px 0 0' }}>Batang = besar nilai dibanding project lain di baris yang sama · <span className="bd-tag murah">termurah</span> <span className="bd-tag mahal">termahal</span> hanya bila UoM sama</p></div>
      <button type="button" className="ghost" onClick={onKosongkan}>Kosongkan pilihan</button>
    </div>
    {rows.length < 2 && <p className="small muted">Pilih minimal 1 project lagi.</p>}
    <div className="bd-wrap"><div className="bd-matriks" style={kolGrid} role="table">
      <div className="bd-pojok" role="columnheader" />
      {rows.map((r, i) => <div key={r.id} className="bd-kepala" role="columnheader" style={{ borderTopColor: warnaKe(i) }}>
        <div className="bd-kepala-atas"><Link href={`/${r.simple_cm ? 'simple' : 'tender'}/${r.id}`}>{r.kode}</Link>
          <button type="button" className="ghost banding-x" aria-label={`Keluarkan ${r.kode}`} onClick={() => onHapus(r.id)}>✕</button></div>
        <b className="bd-nama" title={r.customer}>{r.customer}</b>
        <span className="small muted">{r.kab_kota} · {r.jumlah_shift} shift</span>
      </div>)}
      {grup.map(g => <Fragment key={g.judul}>
        <div className="bd-grup" role="rowheader" style={{ gridColumn: `1 / span ${rows.length + 1}` }}>{g.judul}</div>
        {g.ukuran.map(u => {
          const vs = rows.map(u.nilai);
          const ada = vs.filter((v): v is number => v != null && v > 0);
          const maks = Math.max(0, ...ada);
          const samaUom = new Set(rows.filter((_, i) => vs[i]).map(r => u.satuan(r).toLowerCase())).size <= 1;
          const min = ada.length > 1 && samaUom ? Math.min(...ada) : null, max = ada.length > 1 && samaUom ? maks : null;
          return <Fragment key={u.label}>
            <div className="bd-label" role="rowheader">{u.label}{!samaUom && <span className="bd-beda" title="UoM berbeda antar project — tidak sebanding langsung">UoM beda</span>}</div>
            {rows.map((r, i) => {
              const v = vs[i];
              const tag = u.murahBaik && v ? (v === min ? 'murah' : v === max ? 'mahal' : '') : '';
              return <div key={r.id} className="bd-sel" role="cell">
                <div className="bd-angka"><b>{fmt(u, v)}</b>{v ? <span>{u.satuan(r)}</span> : null}{tag && <span className={`bd-tag ${tag}`}>{tag === 'murah' ? 'termurah' : 'termahal'}</span>}</div>
                <div className="bd-bar"><i style={{ width: `${v && maks ? Math.max(3, (v / maks) * 100) : 0}%`, background: warnaKe(i), opacity: samaUom ? 1 : 0.45 }} /></div>
              </div>;
            })}
          </Fragment>;
        })}
      </Fragment>)}
    </div></div>
    {rows.length >= 2 && <div className="banding-grafik">
      <Grafik judul="Tarif per layanan" keterangan="tiap warna = 1 project (Rp per UoM masing-masing)" kategori={['Storage', 'Handling in', 'Handling out']}
        seri={rows.map((r, i) => ({ nama: nama[i], nilai: [Number(r.tarif_storage) || 0, Number(r.tarif_handling_in) || 0, Number(r.tarif_handling_out) || 0] }))}
        jenis="kolom" pilihan={['kolom', 'batang']} fmt={rp} fmtSumbu={(v: number) => ringkasRp(v)} />
      <Grafik judul="Throughput per bulan" keterangan="volume dasar tarif (MGV), satuan sesuai UoM" kategori={['Inbound', 'Outbound']}
        seri={rows.map((r, i) => ({ nama: nama[i], nilai: [Number(r.vol_handling_in) || 0, Number(r.vol_handling_out) || 0] }))}
        jenis="kolom" pilihan={['kolom', 'batang']} fmt={(v: number) => angka(v)} fmtSumbu={(v: number) => angka(v)} />
    </div>}
  </div>;
}
