'use client';
// Duplikat tender: salin semua isian & hasil hitung ke tender baru (kode baru, status draft, versi 1) — nama customer bisa diganti (default "Nippon Indosari 1").
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { TenderRow } from '@/lib/tender';
import { namaDuplikat, duplikatTender } from '@/lib/duplikatTender';

export default function DuplikatTender({ t, simple }: { t: TenderRow; simple: boolean }) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState('');
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const sb = supabaseBrowser();

  async function mulai() {
    setPesan(null); setBuka(true);
    setNama(await namaDuplikat(sb, t.customer));
  }

  async function duplikat() {
    setSibuk(true); setPesan(null);
    const r = await duplikatTender(sb, t.id, nama);
    setSibuk(false);
    if (r.error || !r.id) { setPesan(r.error ?? 'Gagal menduplikat'); return; }
    router.push(`/${simple ? 'simple' : 'tender'}/${r.id}`);
  }

  if (!buka) return <button className="ghost" onClick={mulai} title="Salin semua isian & hasil ke tender baru">Duplikat tender</button>;
  return (
    <div className="hapus-box" role="dialog" aria-label="Duplikat tender">
      <p className="small"><b>Duplikat {t.kode ?? t.customer}</b> — semua isian & hasil hitung disalin ke tender baru (kode baru, status Draft, versi 1). Tender asli tidak berubah. Akses berbagi, log status & tugas implementasi tidak ikut disalin.</p>
      <label className="f" htmlFor="dup-nama">Nama customer untuk salinan
        <input id="dup-nama" value={nama} onChange={e => setNama(e.target.value)} autoComplete="off" /></label>
      {pesan && <p className="small error" role="alert">{pesan}</p>}
      <div className="row">
        <button disabled={sibuk || !nama.trim()} onClick={duplikat}>{sibuk ? 'Menyalin…' : 'Buat salinan'}</button>
        <button className="ghost" onClick={() => { setBuka(false); setPesan(null); }}>Batal</button>
      </div>
    </div>);
}
