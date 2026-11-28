'use client';
import ExportButton from '@/components/ExportButton';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { rp, tanggal, INDUSTRI } from '@/lib/format';
import { useProfile } from '@/lib/useProfile';
import { STATUS, labelStatus, pillStatus } from '@/lib/status';

import { STATUS_DRAFT as DRAFT } from '@/lib/status';
import { namaDuplikat, duplikatTender } from '@/lib/duplikatTender';

interface Baris { simpleCm?: boolean | null;
  id: string; kode: string | null; customer: string; kab_kota: string; provinsi: string; industri: string | null; status: string; versi: number; updated_at: string; created_at: string; pic: string | null;
  hasil: { totalBiayaBulan?: number; redFlags?: { level: string }[]; simulasi?: { gpPersen: number }[] } | null;
  excel: { biayaBulan: number; gpPersen: number } | null;
  created_by: string | null; contoh_publik: boolean | null; tender_akses: { count: number }[] | null;
}
const biayaOf = (r: Baris) => r.hasil?.totalBiayaBulan ?? r.excel?.biayaBulan ?? null;
const gpOf = (r: Baris) => r.hasil?.simulasi?.[0]?.gpPersen ?? r.excel?.gpPersen ?? null;
/** Label berbagi: milik sendiri (pribadi / dibagikan), milik orang lain, atau contoh publik. */
function labelBagi(r: Baris, saya: string | undefined): { l: string; kelas: string } {
  if (r.contoh_publik) return { l: 'Contoh publik', kelas: 'info' };
  if (r.created_by !== saya) return { l: 'Dibagikan ke Anda', kelas: 'info' };
  return (r.tender_akses?.[0]?.count ?? 0) > 0 ? { l: 'Dibagikan', kelas: 'ok' } : { l: 'Pribadi', kelas: 'warn' };
}

/** Menu 5 & 9 · Daftar tender dan riwayat pekerjaan (semua versi tersimpan, filter status/industri/tahun). */
export default function DaftarTender() {
  const { profile, loading } = useProfile();
  // /simple/draft: daftar Simple CM Warehouse (draft) — dibuka di tampilan 2 tab
  const simple = (usePathname() ?? '').startsWith('/simple');
  const urlTender = (r: { id: string; simpleCm?: boolean | null }) => `/${r.simpleCm || simple ? 'simple' : 'tender'}/${r.id}`;
  const [rows, setRows] = useState<Baris[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [fil, setFil] = useState({ q: '', status: '', industri: '', tahun: '', bagi: '' });
  const [draftSaja, setDraftSaja] = useState(false);
  const router = useRouter();
  const [pemilik, setPemilik] = useState<Record<string, string>>({});
  // aksi per baris: duplikat (isi nama salinan) / hapus (konfirmasi ketik kode)
  const [aksi, setAksi] = useState<{ id: string; jenis: 'dup' | 'hapus'; nama: string; ketik: string; sibuk: boolean; pesan: string | null } | null>(null);
  useEffect(() => { setDraftSaja(simple || new URLSearchParams(window.location.search).get('grup') === 'draft'); }, [simple]);
  useEffect(() => {
    supabaseBrowser().from('tenders').select('id, kode, customer, kab_kota, provinsi, industri, status, versi, updated_at, created_at, pic, hasil, created_by, contoh_publik, tender_akses(count), excel:asumsi->historis->ringkasan, simpleCm:asumsi->simpleCm').eq('jenis_tender', 'warehouse').order('updated_at', { ascending: false })
      .then(({ data, error }: { data: Baris[] | null; error: { message: string } | null }) => {
        if (error) { setErr(error.message); return; }
        setRows(data ?? []);
        // nama pembuat (PIC bila kolom PIC kosong)
        const ids = Array.from(new Set((data ?? []).map(x => x.created_by).filter(Boolean))) as string[];
        if (ids.length) supabaseBrowser().from('profiles').select('id, full_name, email').in('id', ids)
          .then(({ data: ps }: { data: { id: string; full_name: string | null; email: string | null }[] | null }) =>
            setPemilik(Object.fromEntries((ps ?? []).map(p => [p.id, p.full_name || p.email || '']))));
      });
  }, []);
  const bolehHapus = (r: Baris) => !!profile && (profile.role === 'admin' || profile.role === 'manager' || (r.created_by === profile.id && DRAFT.includes(r.status)));
  async function mulaiDup(r: Baris) {
    setAksi({ id: r.id, jenis: 'dup', nama: '', ketik: '', sibuk: false, pesan: null });
    const nama = await namaDuplikat(supabaseBrowser(), r.customer);
    setAksi(x => x && x.id === r.id && x.jenis === 'dup' ? { ...x, nama } : x);
  }
  async function jalankan(r: Baris) {
    if (!aksi) return;
    setAksi({ ...aksi, sibuk: true, pesan: null });
    const sb = supabaseBrowser();
    if (aksi.jenis === 'dup') {
      const h = await duplikatTender(sb, r.id, aksi.nama);
      if (h.error || !h.id) { setAksi(x => x && { ...x, sibuk: false, pesan: h.error ?? 'Gagal menduplikat' }); return; }
      router.push(urlTender({ id: h.id, simpleCm: r.simpleCm }));
      return;
    }
    const { data, error } = await sb.from('tenders').delete().eq('id', r.id).select('id');
    if (error) { setAksi(x => x && { ...x, sibuk: false, pesan: `Gagal menghapus: ${error.message}` }); return; }
    if (!data?.length) { setAksi(x => x && { ...x, sibuk: false, pesan: 'Tidak terhapus — hanya pembuat tender (draft) atau admin yang bisa menghapus.' }); return; }
    setRows(rs => rs.filter(x => x.id !== r.id)); setAksi(null);
  }

  if (!loading && profile && !['admin', 'manager', 'solution_design', 'commercial', 'finance', 'penguji'].includes(profile.role)) {
    return (
      <div className="card">
        <h2>Selamat datang, {profile.full_name || profile.email}</h2>
        <p>Role Anda mengelola master data dan tugas implementasi. Gunakan menu di samping untuk memperbarui data departemen Anda.</p>
      </div>
    );
  }

  const tahunList = Array.from(new Set(rows.map(r => r.created_at.slice(0, 4)))).sort().reverse();
  const tampil = rows.filter(r => (simple ? !!r.simpleCm : !r.simpleCm) && (fil.bagi !== 'saya' || r.created_by === profile?.id) && (fil.bagi !== 'lain' || r.created_by !== profile?.id) && (!draftSaja || DRAFT.includes(r.status)) && (!fil.status || r.status === fil.status) && (!fil.industri || r.industri === fil.industri)
    && (!fil.tahun || r.created_at.startsWith(fil.tahun))
    && (!fil.q || `${r.kode} ${r.customer} ${r.kab_kota} ${r.pic ?? ''}`.toLowerCase().includes(fil.q.toLowerCase())));

  return (
    <>
      <div className="head">
        <div><div className="eyebrow">{simple ? 'Cost Model Warehouse' : 'Tender'}</div><h1>{draftSaja ? 'Draft tender' : 'Semua tender'}</h1></div>
        <Link className="btn" href={simple ? '/simple/baru' : '/tender/baru'}>Tender baru</Link>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="row" role="group" aria-label="Tampilan">
        <button className={draftSaja ? '' : 'ghost'} aria-pressed={draftSaja} onClick={() => { setDraftSaja(true); window.history.replaceState(null, '', '/tender?grup=draft'); }}>Draft (masih disusun)</button>
        <button className={draftSaja ? 'ghost' : ''} aria-pressed={!draftSaja} onClick={() => { setDraftSaja(false); window.history.replaceState(null, '', '/tender'); }}>Semua tender</button>
      </div>
      <div className="row">
        <input aria-label="Cari" placeholder="Cari kode, customer, kota, PIC…" value={fil.q} onChange={e => setFil({ ...fil, q: e.target.value })} style={{ maxWidth: 260, background: 'var(--surface)' }} />
        <select aria-label="Status" value={fil.status} onChange={e => setFil({ ...fil, status: e.target.value })} style={{ maxWidth: 180 }}><option value="">Semua status</option>{STATUS.map(s => <option key={s.v} value={s.v}>{s.l}</option>)}</select>
        <select aria-label="Industri" value={fil.industri} onChange={e => setFil({ ...fil, industri: e.target.value })} style={{ maxWidth: 180 }}><option value="">Semua industri</option>{INDUSTRI.map(i => <option key={i}>{i}</option>)}</select>
        <select aria-label="Pemilik" value={fil.bagi} onChange={e => setFil({ ...fil, bagi: e.target.value })} style={{ maxWidth: 190 }}><option value="">Semua yang bisa saya buka</option><option value="saya">Project saya</option><option value="lain">Dibagikan ke saya</option></select>
        <select aria-label="Tahun" value={fil.tahun} onChange={e => setFil({ ...fil, tahun: e.target.value })} style={{ maxWidth: 120 }}><option value="">Semua tahun</option>{tahunList.map(t => <option key={t}>{t}</option>)}</select>
        <span className="small muted">{tampil.length} dari {rows.length} tender</span>
        <ExportButton nama="Daftar_Tender" rows={tampil.map(r => ({ ...r, status: labelStatus(r.status), biaya: biayaOf(r), gp: gpOf(r) }))}
          kolom={[{ key: 'kode', label: 'Kode' }, { key: 'customer', label: 'Customer' }, { key: 'industri', label: 'Industri' }, { key: 'provinsi', label: 'Provinsi' },
            { key: 'kab_kota', label: 'Kabupaten/kota' }, { key: 'pic', label: 'PIC' }, { key: 'status', label: 'Status' }, { key: 'versi', label: 'Versi', type: 'number' },
            { key: 'biaya', label: 'Biaya per bulan (Rp)', type: 'number' }, { key: 'gp', label: 'GP volume komitmen', type: 'percent' }, { key: 'created_at', label: 'Dibuat', type: 'date' }, { key: 'updated_at', label: 'Diubah', type: 'date' }]} />
      </div>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Kode</th><th>Customer</th><th>PIC</th><th>Industri</th><th>Lokasi</th><th>Status</th><th className="num">Biaya/bln</th><th className="num">GP komitmen</th><th>Red flag</th><th>Diubah</th><th>Aksi</th></tr></thead>
          <tbody>
            {tampil.length === 0 && <tr><td colSpan={11} className="muted">Belum ada tender yang bisa Anda buka. Buat dari tombol Tender baru, atau minta rekan membagikan project-nya ke Anda.</td></tr>}
            {tampil.map(r => {
              const kritis = r.hasil?.redFlags?.filter(f => f.level === 'kritis').length ?? 0;
              const gp = gpOf(r);
              const excel = !r.hasil && !!r.excel;
              const ak = aksi?.id === r.id ? aksi : null;
              return (<Fragment key={r.id}>
                <tr>
                  <td><Link href={urlTender(r)}>{r.kode ?? r.id.slice(0, 8)}</Link>{(() => { const b = labelBagi(r, profile?.id); return <div><span className={`pill ${b.kelas}`} style={{ fontSize: 11 }}>{b.l}</span></div>; })()}</td>
                  <td>{r.customer}</td>
                  <td className="small">{r.pic || (r.created_by ? pemilik[r.created_by] : '') || '—'}</td>
                  <td className="small">{r.industri ?? '—'}</td><td>{r.kab_kota}</td>
                  <td><span className={`pill ${pillStatus(r.status)}`}>{labelStatus(r.status)}</span> <span className="small muted">v{r.versi}</span></td>
                  <td className="num">{rp(biayaOf(r))}</td>
                  <td className="num">{gp == null ? '—' : (gp * 100).toFixed(1) + '%'}</td>
                  <td>{excel ? <span className="pill info">data Excel</span> : r.hasil ? (kritis ? <span className="pill bad">{kritis} kritis</span> : <span className="pill ok">aman</span>) : '—'}</td>
                  <td className="small">{tanggal(r.updated_at)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="ghost" style={{ padding: '3px 10px' }} onClick={() => mulaiDup(r)} title="Salin isian & hasil ke tender baru">Duplikat</button>{' '}
                    {bolehHapus(r) && <button type="button" className="danger" style={{ padding: '3px 10px' }} onClick={() => setAksi({ id: r.id, jenis: 'hapus', nama: '', ketik: '', sibuk: false, pesan: null })}>Hapus</button>}
                  </td>
                </tr>
                {ak && <tr className="baris-aksi"><td colSpan={11}>
                  {ak.jenis === 'dup'
                    ? <div className="row" style={{ alignItems: 'end', margin: 0 }}>
                        <label className="f" style={{ margin: 0, minWidth: 260 }}>Nama customer untuk salinan {r.kode}
                          <input value={ak.nama} placeholder="menyiapkan nama…" onChange={e => setAksi({ ...ak, nama: e.target.value })} autoComplete="off" /></label>
                        <button disabled={ak.sibuk || !ak.nama.trim()} onClick={() => jalankan(r)}>{ak.sibuk ? 'Menyalin…' : 'Buat salinan'}</button>
                        <button className="ghost" onClick={() => setAksi(null)}>Batal</button>
                        <span className="small muted">Semua isian & hasil disalin · status Draft, versi 1 · akses berbagi tidak ikut.</span>
                      </div>
                    : <div className="row" style={{ alignItems: 'end', margin: 0 }}>
                        <label className="f" style={{ margin: 0, minWidth: 260 }}>Hapus permanen {r.kode} ({r.customer})? Ketik <b>{r.kode ?? r.customer}</b>
                          <input value={ak.ketik} onChange={e => setAksi({ ...ak, ketik: e.target.value })} autoComplete="off" /></label>
                        <button className="danger" disabled={ak.sibuk || ak.ketik.trim() !== (r.kode ?? r.customer)} onClick={() => jalankan(r)}>{ak.sibuk ? 'Menghapus…' : 'Hapus permanen'}</button>
                        <button className="ghost" onClick={() => setAksi(null)}>Batal</button>
                        <span className="small muted">Versi hitung, quotation, log status & tugas implementasi ikut terhapus.</span>
                      </div>}
                  {ak.pesan && <p className="small error" role="alert" style={{ margin: '6px 0 0' }}>{ak.pesan}</p>}
                </td></tr>}
              </Fragment>);
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
