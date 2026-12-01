'use client';
import { UOM_TARIF_STANDAR } from '@/lib/engine/index.ts';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'next/navigation';
import { BASIS_TARIF_DEFAULT, type BasisTarif } from '@/lib/engine/types';
import type { HasilTender, Bucket } from '@/lib/engine/index.ts';
import { rp, angka, persen, BUCKET_LABEL, labelKelompok } from '@/lib/format';
import type { TarifTambahanInput } from '@/lib/engine/index.ts';
import { LayananDijual, BarisTambahan } from './TarifTambahan';
import Grafik, { ringkasRp } from '@/components/Grafik';
import InputDesimal from '@/components/InputDesimal';

export interface Kurs { kode: string; rupiahPer: number; tanggal?: string }
const MATA_UANG: { kode: string; nama: string }[] = [
  { kode: 'USD', nama: 'Dolar AS' }, { kode: 'SGD', nama: 'Dolar Singapura' }, { kode: 'MYR', nama: 'Ringgit Malaysia' }, { kode: 'THB', nama: 'Baht Thailand' },
  { kode: 'VND', nama: 'Dong Vietnam' }, { kode: 'PHP', nama: 'Peso Filipina' }, { kode: 'KRW', nama: 'Won Korea' }, { kode: 'JPY', nama: 'Yen Jepang' },
  { kode: 'CNY', nama: 'Yuan Tiongkok' }, { kode: 'HKD', nama: 'Dolar Hong Kong' }, { kode: 'TWD', nama: 'Dolar Taiwan' }, { kode: 'INR', nama: 'Rupee India' },
  { kode: 'AUD', nama: 'Dolar Australia' }, { kode: 'EUR', nama: 'Euro' }, { kode: 'GBP', nama: 'Poundsterling' },
];
const fmtAsing = (v: number, kode: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: kode, maximumFractionDigits: ['JPY', 'KRW', 'VND'].includes(kode) ? 0 : 2 }).format(v);

/** Rate card dengan margin input user, total margin, simulasi bulanan/tahunan, konversi mata uang, porsi biaya per kategori. */
export interface Pajak { pph: 'include' | 'exclude'; ppn: 'include' | 'exclude'; ppnPersen: number }
export default function HasilKomersial({ h, marginManual, onMargin, kurs, onKurs, kontrakBulan, pajak, onPajak, uomRateCard, onUomRateCard, uomManual, onUomManual, layananJual, onLayananJual, tambahan, onTambahan, hariTarif, onHariTarif, bagian = 'semua', basisTarif, onBasisTarif , onBukaKategori, ringkas = false, potong, opPersen, onOpPersen, roundupTarif, onRoundupTarif}: {
  /** Simple CM: tampilan ringkas — pengaturan dilipat, kolom inti saja, grafik */
  ringkas?: boolean; potong?: 'atas' | 'bawah';
  basisTarif?: Partial<BasisTarif>; onBasisTarif?: (b: BasisTarif) => void;
  opPersen?: number; onOpPersen?: (v: number) => void;
  roundupTarif?: boolean; onRoundupTarif?: (v: boolean) => void;
  /** 'harga' = rate card, margin, simulasi & kurs · 'biaya' = porsi & rincian biaya · 'semua' = keduanya */
  bagian?: 'harga' | 'biaya' | 'semua' | 'tarif' | 'kurs' | 'capex' | 'porsi';
  /** Simple CM: buka rincian kategori di dalam wizard (bukan tab baru) */
  onBukaKategori?: (k: string) => void;
  hariTarif?: number; onHariTarif?: (n: number | undefined) => void;
  layananJual?: Partial<Record<Bucket, 'jual' | 'termasuk'>>; onLayananJual?: (x: Partial<Record<Bucket, 'jual' | 'termasuk'>>) => void;
  tambahan?: TarifTambahanInput[]; onTambahan?: (x: TarifTambahanInput[]) => void;
  uomRateCard?: Partial<Record<Bucket, string>>; onUomRateCard?: (u: Partial<Record<Bucket, string>>) => void;
  uomManual?: Partial<Record<Bucket, { uom: string; volume: number }>>; onUomManual?: (u: Partial<Record<Bucket, { uom: string; volume: number }>>) => void;
  h: HasilTender; marginManual: Partial<Record<Bucket, number | null>>; onMargin: (m: Partial<Record<Bucket, number | null>>) => void;
  kurs: Kurs | null | undefined; onKurs: (k: Kurs | null) => void; kontrakBulan: number;
  pajak: Pajak; onPajak: (p: Pajak) => void;
}) {
  const pphPersen = h.pajak?.pphPersen ?? 0.02;
  const tq = (r: HasilTender['rateCard'][number]) => pajak.ppn === 'include' ? (r.tarifInclPpn ?? r.tarifPerUnit) : r.tarifPerUnit;
  const [ambil, setAmbil] = useState<string | null>(null);
  const mt = h.marginTotal;
  const setM = (b: Bucket, v: string) => onMargin({ ...marginManual, [b]: v === '' ? null : Number(v) / 100 });

  async function kursTerkini(kode: string) {
    setAmbil('Mengambil kurs…');
    try {
      const r = await fetch('https://open.er-api.com/v6/latest/IDR');
      const j = await r.json();
      const perIdr = Number(j?.rates?.[kode]);
      if (!perIdr) throw new Error('kurs tidak tersedia');
      onKurs({ kode, rupiahPer: Math.round((1 / perIdr) * 100) / 100, tanggal: (j.time_last_update_utc ?? '').slice(5, 16) });
      setAmbil(null);
    } catch (e) {
      setAmbil(`Gagal mengambil kurs (${e instanceof Error ? e.message : 'jaringan'}) — isi manual.`);
    }
  }
  const x = (idr: number) => kurs && kurs.rupiahPer > 0 ? idr / kurs.rupiahPer : 0;

  const { id: tenderId } = useParams<{ id: string }>();
  const kelompok = Object.entries(h.perKelompok ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const totK = kelompok.reduce((s, [, v]) => s + v, 0) || 1;

  const rk = ringkas && bagian === 'tarif';
  // potong (Cost Model Warehouse, Summary cost): 'atas' = rate card & margin (di bawah donut) · 'bawah' = grafik & simulasi (di bawah tabel kategori)
  const tAtas = !rk || potong !== 'bawah', tBawah = !rk || potong !== 'atas';
  const btR = { ...BASIS_TARIF_DEFAULT, ...(basisTarif ?? {}) };
  const labelSkenario = (x: string) => x === 'Volume komitmen' ? 'Volume komitmen (MGV)' : x === 'Volume min' ? 'Volume min (terendah)' : x === 'Volume rata-rata' ? 'Volume mid (rata-rata)' : x === 'Volume peak' ? 'Volume max (peak)' : x;
  const pengaturan = <>
      <fieldset className="isian">
      <legend>Isian Anda · pajak & layanan yang dijual</legend>
      <div className="pajak-bar">
        <label className="f" htmlFor="pj-pph">PPh 23 ({(pphPersen * 100).toFixed(1)}%)
          <select id="pj-pph" value={pajak.pph} onChange={e => onPajak({ ...pajak, pph: e.target.value as Pajak['pph'] })}>
            <option value="exclude">Exclude PPh — ditanggung customer di luar tarif (pendapatan bersih = tarif)</option>
            <option value="include">Include PPh — ditanggung kita (PPh mengurangi pendapatan)</option>
          </select></label>
        <label className="f" htmlFor="pj-ppn">PPN / VAT
          <select id="pj-ppn" value={pajak.ppn} onChange={e => onPajak({ ...pajak, ppn: e.target.value as Pajak['ppn'] })}>
            <option value="exclude">Exclude PPN — tarif belum termasuk PPN (PPN ditambah di invoice)</option>
            <option value="include">Include PPN — tarif yang ditulis sudah termasuk PPN</option>
          </select></label>
        <label className="f" htmlFor="pj-ppnp">Tarif PPN efektif
          <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><InputDesimal id="pj-ppnp" step="0.1" value={Math.round(pajak.ppnPersen * 1000) / 10}
            onChange={e => onPajak({ ...pajak, ppnPersen: Number(e.target.value) / 100 })} style={{ width: 80 }} />%</span></label>
      </div>
      {(() => { const p = pphPersen, gu = 100000; const pot = pajak.pph === 'exclude' ? 0 : gu * p, ppnV = gu * pajak.ppnPersen;
        return <p className="small pajak-contoh"><b>Contoh tarif Rp100,000:</b> tarif tidak dinaikkan (GP 0% → tarif = biaya) → {pajak.pph === 'exclude' ? `PPh 23 ${(p * 100).toFixed(1)}% ditanggung customer di luar tarif` : `PPh 23 ${rp(pot)} ditanggung kita`} → <b>diterima {rp(gu - pot)}</b>{pajak.pph === 'exclude' ? ' (utuh)' : ` (kurang ${rp(pot)})`}.
          {' '}PPN {rp(ppnV)} {pajak.ppn === 'include' ? 'sudah di dalam tarif yang ditulis' : 'ditambahkan di invoice'} lalu disetor ke negara — tidak memengaruhi GP.</p>; })()}
      <p className="small muted">Margin = <b>GP% atas pendapatan</b> per layanan, diisi sendiri: harga = biaya ÷ (1 − GP%). Kosong = default per kategori risiko. PPN bukan pendapatan: GP dihitung dari tarif sebelum PPN (dikurangi PPh 23 hanya bila PPh ditanggung kita). Tarif = biaya ÷ (1 − GP%), dibulatkan ke rupiah.
        {' '}Default PPN efektif 11% (PPN 12% × DPP 11/12) — sesuaikan bila berbeda.</p>
      {onLayananJual && <LayananDijual h={h} nilai={layananJual ?? {}} onUbah={onLayananJual} />}
      {onBasisTarif && (() => { const bt = { ...BASIS_TARIF_DEFAULT, ...(basisTarif ?? {}) };
        return <div className="umk-box" style={{ alignItems: 'center' }}>
          <b className="small">Dasar volume tarif:</b>
          <label className="row small" style={{ gap: 4, flexWrap: 'nowrap' }}><input type="checkbox" style={{ width: 'auto' }} checked={bt.pakaiMgv}
            onChange={e => onBasisTarif({ ...bt, pakaiMgv: e.target.checked })} />Pakai MGV (volume komitmen)</label>
          {!bt.pakaiMgv && <select aria-label="Basis volume tarif" value={bt.basis} onChange={e => onBasisTarif({ ...bt, basis: e.target.value as BasisTarif['basis'] })} style={{ width: 'auto' }}>
            <option value="mid">Mid — rata-rata/bln</option><option value="min">Min — volume terendah</option><option value="max">Max — volume maksimal (peak)</option></select>}
          <span className="small muted" style={{ flex: 1, minWidth: 240 }}>{bt.pakaiMgv
            ? 'Tarif = harga ÷ volume komitmen (MGV) di tab Volume. Hilangkan centang untuk memakai volume Mid / Min / Max.'
            : bt.basis === 'min' ? 'Min = kolom Min/bln di tab Volume; bila kosong dipakai yang terendah dari rata-rata, komitmen & peak.' : bt.basis === 'mid' ? 'Mid = kolom Rata-rata/bln di tab Volume.' : 'Max = kolom Peak/bln di tab Volume.'}
            {' '}Volume dalam satuan tarif yang dipilih (mis. palet = karton + pail + drum dikonversi ke palet; pilih "unit (campuran)" untuk jumlah unit apa adanya).</span>
        </div>; })()}
      </fieldset>
      <p className="small muted legenda-isian"><span className="contoh-isian" /> kolom berwarna = isian Anda (satuan tarif & GP%); kolom lain = hasil hitung.</p>
  </>;
  return (<>
    {(bagian === 'harga' || bagian === 'semua' || bagian === 'tarif') && <div className="card">
      {tAtas && <>
      {rk ? <>
        <div className="sc-kepala"><h2 style={{ margin: 0 }}>Rate card & margin</h2>
          </div>
        <div className="rk-atur-baris">
          <details className="rk-atur"><summary>Pengaturan pajak, layanan dijual & dasar volume
            <span className="small muted"> · PPh {pajak.pph} · PPN {pajak.ppn} {Math.round(pajak.ppnPersen * 1000) / 10}% · basis {btR.pakaiMgv ? 'MGV' : btR.basis}</span></summary>
            <div className="rk-atur-isi">{pengaturan}</div></details>
          {onRoundupTarif && <label className="small rk-roundup"><input type="checkbox" checked={!!roundupTarif} onChange={e => onRoundupTarif(e.target.checked)} />Roundup tarif</label>}
        </div>
      </> : <><h2>Rate card & margin</h2>{pengaturan}
        {onRoundupTarif && <label className="small rk-roundup"><input type="checkbox" checked={!!roundupTarif} onChange={e => onRoundupTarif(e.target.checked)} />Roundup tarif</label>}</>}
      <div className="tablewrap"><table className={rk ? 'rk-tabel' : undefined}>
        <thead><tr><th>Layanan</th><th className="th-isian">{rk ? 'UoM' : 'Satuan tarif / UoM'}</th><th className="num">{rk ? 'MGV' : `Volume ${h.rateCard[0]?.basisVolume ?? 'komitmen'}`}</th><th className="num k-bln">Biaya/bln</th><th className="num k-unit" title="Biaya per unit sebelum margin (GP) & pajak = Biaya/bln ÷ volume">{rk ? 'Buying' : <>Biaya/unit<br /><span className="small muted">sebelum margin</span></>}</th><th className="num th-isian">{rk ? 'Margin' : 'GP% (isian)'}</th><th className="num k-harga">Harga/bln</th><th className="num k-jual">{rk ? 'Selling' : 'Tarif excl. PPN'}</th><th className="num k-ppn">PPN</th><th className="num k-incl">Tarif incl. PPN</th></tr></thead>
        <tbody>
          {h.rateCard.map(r => {
            const b = r.bucket as Bucket, v = marginManual[b];
            const man = uomManual?.[b];
            const pilihan = uomRateCard?.[b];
            const manAktif = !!man && pilihan === man.uom;
            const sama = (a2: string, c2: string) => a2.toLowerCase() === c2.toLowerCase();
            return <tr key={r.bucket}><td>{BUCKET_LABEL[r.bucket]}</td><td className="td-isian">{onUomRateCard
                ? <><select aria-label={`Satuan tarif ${BUCKET_LABEL[r.bucket]}`} value={manAktif ? (man!.uom || '__ketik__') : r.uom} style={{ minWidth: 170 }}
                    onChange={e => {
                      const v = e.target.value, x = { ...(uomRateCard ?? {}) }, m = { ...(uomManual ?? {}) };
                      const ada = (r.opsiUom ?? []).find(o => sama(o.uom, v) && o.dasar !== 'volume manual per bulan (diisi)');
                      if (v === r.uomArus) delete x[b];
                      else if (ada) x[b] = ada.uom;
                      else { const nama = v === '__ketik__' ? '' : v; m[b] = { uom: nama, volume: man && sama(man.uom, nama) ? man.volume : 0 }; x[b] = nama; onUomManual?.(m); }
                      onUomRateCard(x);
                    }}>
                    {(() => {
                      const ada = (r.opsiUom ?? []).filter(o => o.dasar !== 'volume manual per bulan (diisi)');
                      const daftar = [...ada.map(o => o.uom), ...UOM_TARIF_STANDAR.filter(u => !ada.some(o => sama(o.uom, u)))];
                      if (man?.uom && !daftar.some(u => sama(u, man.uom))) daftar.push(man.uom);
                      return [...daftar.map(u => { const o = ada.find(x2 => sama(x2.uom, u)); const om = man && sama(man.uom, u) ? r.opsiUom?.find(x2 => sama(x2.uom, u)) : undefined;
                        return <option key={u} value={o?.uom ?? u}>per {u}{r.bucket === 'storage' && !/\/hari$/i.test(u) ? '/bulan' : ''}{o ? ` · ${rp(o.tarifExcl)}` : om ? ` · ${rp(om.tarifExcl)} (manual)` : ' — isi volume'}</option>; }),
                        <option key="__ketik__" value="__ketik__">✎ satuan lain (ketik)…</option>];
                    })()}</select>
                  {manAktif && onUomManual && <div className="row small" style={{ gap: 4, marginTop: 4 }}>
                    <input aria-label={`Nama satuan manual ${BUCKET_LABEL[r.bucket]}`} value={man!.uom} placeholder="nama satuan, mis. container" style={{ width: 130, minWidth: 130 }}
                      onChange={e => { onUomManual({ ...(uomManual ?? {}), [b]: { uom: e.target.value, volume: man!.volume } }); onUomRateCard({ ...(uomRateCard ?? {}), [b]: e.target.value }); }} />
                    <InputDesimal aria-label={`Volume manual per bulan ${BUCKET_LABEL[r.bucket]}`} min={0} value={man!.volume || ''} placeholder="volume/bln" style={{ width: 90, minWidth: 90, textAlign: 'right' }}
                      onChange={e => onUomManual({ ...(uomManual ?? {}), [b]: { uom: man!.uom, volume: Number(e.target.value) || 0 } })} />
                    <span className="muted">/bln (komitmen)</span>
                    {!(man!.volume > 0) && <span style={{ color: 'var(--warn)' }}>isi volume — sementara tarif per {r.uom}</span>}</div>}</>
                : (r.bucket === 'storage' && !/\/hari$/i.test(r.uom) ? `${r.uom}/bulan` : r.uom)}
                {r.opsiUom?.find(o => o.uom === r.uom)?.dasar && <div className="small muted">{r.opsiUom.find(o => o.uom === r.uom)!.dasar}</div>}
                {r.bucket === 'storage' && /\/hari$/i.test(r.uom) && <div className="row small" style={{ gap: 4, marginTop: 4, alignItems: 'center' }}>
                  <span className="muted">tarif harian · 1 bulan =</span>
                  {onHariTarif ? <InputDesimal aria-label="Hari per bulan tarif harian" min={1} max={31} value={hariTarif ?? 30} style={{ width: 56, minWidth: 56, textAlign: 'right' }}
                    onChange={e => { const n = Number(e.target.value); onHariTarif(n > 0 ? n : undefined); }} /> : <b>{hariTarif ?? 30}</b>}<span className="muted">hari</span></div>}</td>
              <td className="num">{angka(r.volumeKomitmen)}</td>
              <td className="num k-bln">{rp(r.biayaBulan)}</td><td className="num k-unit">{rp(r.biayaPerUnit)}</td>
              <td className="num td-isian"><InputDesimal aria-label={`Margin ${BUCKET_LABEL[r.bucket]}`} step="0.1" value={v == null ? '' : Math.round(v * 1000) / 10}
                placeholder={(Math.round((r.gpDefault ?? 0) * 1000) / 10).toString()} onChange={e => setM(b, e.target.value)} style={{ width: 80, minWidth: 80, textAlign: 'right' }} /> %
                {v == null && <div className="small muted">default</div>}</td>
              <td className="num k-harga">{rp(r.hargaBulan)}</td>
              <td className={`num${pajak.ppn === 'exclude' ? ' out' : ''}`}>{rp(r.tarifPerUnit)}</td>
              <td className="num k-ppn">{rp(r.ppnPerUnit ?? 0)}</td>
              <td className={`num k-incl${pajak.ppn === 'include' ? ' out' : ''}`}>{rp(r.tarifInclPpn ?? r.tarifPerUnit)}</td></tr>;
          })}
          {onTambahan && <BarisTambahan h={h} nilai={tambahan ?? []} onUbah={onTambahan} ppnInclude={pajak.ppn === 'include'} />}
          {mt && rk && (() => {
            // ringkas: kolom tampil = Layanan · UoM · MGV · Buying · Margin · Selling — total revenue & cost ditulis dengan label
            const op = opPersen ?? 0.08, mg = mt.gpPersen ?? 0, hg = mt.hargaSebelumPph || mt.hargaBulan || 0;
            return <>
              <tr className="pd-sub"><td colSpan={2}><b>{tambahan?.length ? 'Total layanan utama' : 'Total (gabungan semua layanan)'}</b></td>
                <td colSpan={2} className="num"><span className="small muted">Revenue </span><b>{rp(mt.hargaBulan)}</b></td>
                <td className="num"><b>{persen(mg)}</b></td>
                <td className="num"><span className="small muted">Cost </span><b>{rp(mt.biayaBulan)}</b></td></tr>
              <tr className="rk-op"><td colSpan={2}>OP <span className="small muted">(dipotong dari margin)</span></td>
                <td colSpan={2} className="num">−{rp(hg * op || 0)}</td>
                <td className="num">{onOpPersen ? <><InputDesimal aria-label="OP persen" step="0.1" value={Math.round(op * 1000) / 10} onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v)) onOpPersen(v / 100); }} style={{ width: 54, minWidth: 54, textAlign: 'right' }} /> %</> : persen(op)}</td><td></td></tr>
              <tr className="pd-sub rk-gp"><td colSpan={2}><b>Gross profit</b> <span className="small muted">= margin {persen(mg)} − OP {persen(op)}</span></td>
                <td colSpan={2} className="num"><b>{rp(hg * (mg - op) || 0)}</b></td>
                <td className="num"><b className={mg - op < 0 ? 'neg' : undefined}>{persen(mg - op)}</b></td><td className="small muted">per bulan</td></tr>
            </>;
          })()}
          {mt && !rk && <tr className="pd-sub"><td colSpan={3}><b>{tambahan?.length ? 'Total layanan utama' : 'Total (gabungan semua layanan)'}</b></td><td className="num"><b>{rp(mt.biayaBulan)}</b></td><td></td>
            <td className="num"><b>{persen(mt.gpPersen ?? 0)}</b></td><td className="num"><b>{rp(mt.hargaBulan)}</b></td><td colSpan={3} className="small muted">kolom tebal = tarif yang dipakai di quotation ({pajak.ppn === 'include' ? 'incl.' : 'excl.'} PPN)</td></tr>}
        </tbody>
      </table></div>
      {mt && !rk && <p className="small">Total GP {persen(mt.gpPersen ?? 0)} = 1 − Σ biaya {rp(mt.biayaBulan)} ÷ Σ harga sebelum PPh {rp(mt.hargaSebelumPph)} (tertimbang). Setara markup {persen(mt.margin)} atas biaya.
        {' '}{pajak.pph === 'exclude' ? 'PPh exclude (ditanggung customer di luar tarif): tarif = biaya ÷ (1 − GP), jadi GP di simulasi = GP input.' : <b>PPh include (ditanggung kita): potongan PPh {(pphPersen * 100).toFixed(1)}% mengurangi pendapatan, jadi GP di simulasi lebih rendah dari GP input. Pilih PPh Exclude agar GP = input.</b>}</p>}
      {mt && h.simulasi[0] && h.simulasi[0].biayaBulan - mt.biayaBulan > 1000 && <p className="small notice">Ada biaya {rp(h.simulasi[0].biayaBulan - mt.biayaBulan)}/bln yang tidak masuk tarif mana pun (mis. biaya VAS tanpa volume) — GP% jadi lebih rendah dari margin.</p>}
      {h.storageAlternatif.length > 0 && <p className="small">Storage alternatif: {h.storageAlternatif.map(s => `${rp(s.tarif)}/${s.uom}`).join(' · ')}</p>}
      </>}

      {tBawah && <>
      {rk && potong !== 'bawah' && <div className="grid2 rk-grafik">
        <Grafik judul="Biaya vs harga per layanan" keterangan="per bulan" kategori={h.rateCard.map(r => BUCKET_LABEL[r.bucket])}
          seri={[{ nama: 'Biaya/bln', nilai: h.rateCard.map(r => r.biayaBulan) }, { nama: 'Harga/bln', nilai: h.rateCard.map(r => r.hargaBulan) }]}
          jenis="kolom" pilihan={['kolom', 'batang']} fmt={rp} fmtSumbu={ringkasRp} />
        {(() => { const sm = [...h.simulasi].sort((p1, p2) => p1.pendapatanBulan - p2.pendapatanBulan);
          return <Grafik judul="Simulasi volume" keterangan="pendapatan & biaya (kolom) · GP (garis), per bulan" kategori={sm.map(x => labelSkenario(x.skenario).replace(/^Volume /, '').replace(/ \(.*\)$/, ''))}
            seri={[{ nama: 'Pendapatan', nilai: sm.map(x => x.pendapatanBulan) }, { nama: 'Biaya', nilai: sm.map(x => x.biayaBulan) }, { nama: 'GP', nilai: sm.map(x => x.gp), garis: true }]}
            jenis="combo" pilihan={['combo', 'garis', 'kolom']} fmt={rp} fmtSumbu={ringkasRp} />; })()}
      </div>}
      <h3>Simulasi</h3>
      {rk ? <div className="tablewrap"><table>
        <thead><tr><th>Skenario</th><th className="num">Pendapatan/bln</th><th className="num">Biaya/bln</th><th className="num">GP/bln</th><th className="num">GP%</th><th className="num">GP selama kontrak ({kontrakBulan} bln)</th></tr></thead>
        <tbody>{h.simulasi.map(s2 => <tr key={s2.skenario}><td>{labelSkenario(s2.skenario)}</td><td className="num">{rp(s2.pendapatanBulan)}</td><td className="num">{rp(s2.biayaBulan)}</td>
          <td className="num">{rp(s2.gp)}</td><td className="num"><b>{persen(s2.gpPersen)}</b></td><td className="num">{rp(s2.gp * kontrakBulan)}</td></tr>)}</tbody>
      </table></div> : <div className="tablewrap"><table>
        <thead><tr><th>Skenario</th><th className="num">Pendapatan/bln</th><th className="num">Biaya/bln</th><th className="num">GP/bln</th><th className="num">GP%</th><th className="num">PPN/bln</th><th className="num">Invoice incl. PPN/bln</th>
          <th className="num">Pendapatan/thn</th><th className="num">Biaya/thn</th><th className="num">GP/thn</th><th className="num">GP selama kontrak ({kontrakBulan} bln)</th></tr></thead>
        <tbody>{h.simulasi.map(s => <tr key={s.skenario}><td>{s.skenario === 'Volume komitmen' ? 'Volume komitmen (MGV)' : s.skenario === 'Volume min' ? 'Volume min (terendah)' : s.skenario === 'Volume rata-rata' ? 'Volume mid (rata-rata)' : s.skenario === 'Volume peak' ? 'Volume max (peak)' : s.skenario}</td><td className="num">{rp(s.pendapatanBulan)}</td><td className="num">{rp(s.biayaBulan)}</td>
          <td className="num">{rp(s.gp)}</td><td className="num"><b>{persen(s.gpPersen)}</b></td><td className="num">{rp(s.ppnBulan ?? 0)}</td><td className="num">{rp(s.invoiceInclPpn ?? 0)}</td>
          <td className="num">{rp(s.pendapatanBulan * 12)}</td><td className="num">{rp(s.biayaBulan * 12)}</td><td className="num">{rp(s.gp * 12)}</td><td className="num">{rp(s.gp * kontrakBulan)}</td></tr>)}</tbody>
      </table></div>}
      <p className="small muted">Pendapatan = tarif sebelum PPN × volume{pajak.pph === 'exclude' ? ' (PPh 23 ditanggung customer di luar tarif)' : `, dikurangi PPh 23 ${(pphPersen * 100).toFixed(1)}% (ditanggung kita → GP turun)`}. Per tahun = per bulan × 12.</p>
      </>}
    </div>}

    {(bagian === 'harga' || bagian === 'semua' || bagian === 'kurs') && <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'end' }}>
        <h2>Konversi mata uang</h2>
        <div className="row" style={{ alignItems: 'end' }}>
          <label className="f" htmlFor="kurs-kode">Mata uang
            <select id="kurs-kode" value={kurs?.kode ?? ''} onChange={e => { const k = e.target.value; if (!k) { onKurs(null); return; } onKurs({ kode: k, rupiahPer: kurs?.kode === k ? kurs.rupiahPer : 0 }); kursTerkini(k); }}>
              <option value="">— pilih —</option>{MATA_UANG.map(m => <option key={m.kode} value={m.kode}>{m.kode} · {m.nama}</option>)}
            </select></label>
          {kurs && <label className="f" htmlFor="kurs-nilai">Kurs: 1 {kurs.kode} = Rp
            <InputDesimal id="kurs-nilai" step="any" value={kurs.rupiahPer || ''} onChange={e => onKurs({ ...kurs, rupiahPer: Number(e.target.value), tanggal: 'manual' })} style={{ width: 130 }} /></label>}
          {kurs && <button className="ghost" onClick={() => kursTerkini(kurs.kode)}>Kurs terkini</button>}
        </div>
      </div>
      {ambil && <p className="small" role="status">{ambil}</p>}
      {kurs?.tanggal && <p className="small muted">Kurs {kurs.tanggal === 'manual' ? 'diisi manual' : `dari open.er-api.com (${kurs.tanggal})`} — cek kembali sebelum dikirim ke customer.</p>}
      {!kurs && <p className="small muted">Pilih mata uang untuk menampilkan rate card dan simulasi dalam IDR dan mata uang tersebut.</p>}
      {kurs && kurs.rupiahPer > 0 && <div className="grid2">
        <div className="tablewrap"><table>
          <thead><tr><th>Tarif ({pajak.ppn === 'include' ? 'incl.' : 'excl.'} PPN)</th><th className="num">IDR</th><th className="num">{kurs.kode}</th></tr></thead>
          <tbody>{h.rateCard.map(r => <tr key={r.bucket}><td>{BUCKET_LABEL[r.bucket]} / {r.uom}</td><td className="num">{rp(tq(r))}</td><td className="num"><b>{fmtAsing(x(tq(r)), kurs.kode)}</b></td></tr>)}
            {h.storageAlternatif.filter(s => s.uom !== 'palet posisi').map(s => <tr key={s.uom}><td>Storage / {s.uom}</td><td className="num">{rp(s.tarif)}</td><td className="num">{fmtAsing(x(s.tarif), kurs.kode)}</td></tr>)}</tbody>
        </table></div>
        <div className="tablewrap"><table>
          <thead><tr><th>Volume komitmen</th><th className="num">IDR</th><th className="num">{kurs.kode}</th></tr></thead>
          <tbody>{(() => { const s = h.simulasi[0]; return s ? ([['Pendapatan/bln', s.pendapatanBulan], ['Biaya/bln', s.biayaBulan], ['GP/bln', s.gp], ['Pendapatan/thn', s.pendapatanBulan * 12], ['Biaya/thn', s.biayaBulan * 12], ['GP/thn', s.gp * 12], ['Investasi', h.investasi]] as const)
            .map(([l, v]) => <tr key={l}><td>{l}</td><td className="num">{rp(v)}</td><td className="num"><b>{fmtAsing(x(v), kurs.kode)}</b></td></tr>) : null; })()}</tbody>
        </table></div>
      </div>}
    </div>}
    {(bagian === 'biaya' || bagian === 'semua' || bagian === 'porsi') && <div className="card">
      <h2>Porsi biaya per kategori</h2>
      <p className="small muted">Klik kategori untuk membuka rinciannya{onBukaKategori ? '' : ' di tab baru'} — harga tiap baris bisa direvisi & ditambah di sana.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Kategori</th><th className="num">Biaya/bln</th><th className="num">Biaya/thn</th><th className="num">%</th><th style={{ width: '35%' }}></th></tr></thead>
        <tbody>
          {kelompok.map(([k, v]) => <tr key={k} className="kat-link" title={`Buka rincian ${labelKelompok(k)} di tab baru`} onClick={() => onBukaKategori ? onBukaKategori(k) : window.open(`/tender/${tenderId}/kategori/${encodeURIComponent(k)}`, '_blank', 'noopener')}>
            <td>{onBukaKategori ? <button type="button" className="link-kecil" onClick={e => { e.stopPropagation(); onBukaKategori(k); }}>{labelKelompok(k)} →</button>
              : <a href={`/tender/${tenderId}/kategori/${encodeURIComponent(k)}`} target="_blank" rel="noopener" onClick={e => e.stopPropagation()}>{labelKelompok(k)} ↗</a>}</td><td className="num">{rp(v)}</td><td className="num">{rp(v * 12)}</td><td className="num"><b>{persen(v / totK)}</b></td>
            <td><div className="bar-kat"><i style={{ width: `${(v / kelompok[0][1]) * 100}%` }} /></div></td></tr>)}
          <tr className="pd-sub"><td><b>Total</b></td><td className="num"><b>{rp(totK)}</b></td><td className="num"><b>{rp(totK * 12)}</b></td><td className="num"><b>100%</b></td><td></td></tr>
        </tbody>
      </table></div>
    </div>}

    {(bagian === 'biaya' || bagian === 'semua' || bagian === 'capex') && <RincianJenis h={h} ringkas={ringkas} />}
  </>);
}

/** Opex vs capex vs interest cost, tiap jenis bisa dibuka: per kategori → per item (dasar hitung, nilai investasi capex). */
/** Kotak ringkas Opex / Capex / Interest di kolom kiri Summary cost + pop-up isi per kategori & item. */
export function RingkasJenis({ h }: { h: HasilTender }) {
  const [pop, setPop] = useState(false);
  const pj = h.perJenis ?? { opex: 0, capex: 0, interest: 0 };
  const tot = pj.opex + pj.capex + pj.interest || 1;
  const n = (k: string) => h.biaya.filter(b => (b.jenis ?? 'opex') === k && b.biayaBulan).length;
  const rows = [{ k: 'opex', l: 'Opex', v: pj.opex }, { k: 'capex', l: 'Capex', v: pj.capex }, { k: 'interest', l: 'Interest cost', v: pj.interest }];
  useEffect(() => {
    if (!pop) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPop(false); };
    document.addEventListener('keydown', esc); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [pop]);
  return <div className="sc-alokasi sc-jenis">
    <span className="sc-jenis-kepala">Opex vs capex <small>investasi {rp(h.investasi)}</small></span>
    {rows.map(r => <div key={r.k} className="sc-jenis-baris">
      <span>{r.l} <small>({n(r.k)} item)</small></span>
      <b>{persen(r.v / tot)} <small>{rp(r.v)}/bln</small></b>
      <div className="bar-kat"><i style={{ width: `${(r.v / tot) * 100}%` }} /></div></div>)}
    <button type="button" className="ghost sc-revisi" onClick={() => setPop(true)}>Lihat isi capex & opex</button>
    {pop && createPortal(<div className="pv-latar" role="dialog" aria-modal="true" aria-label="Isi capex & opex" onClick={e => { if (e.target === e.currentTarget) setPop(false); }}>
      <div className="pv-kotak jenis-pop">
        <div className="pv-bar"><b>Isi capex & opex</b><span style={{ flex: 1 }} /><button type="button" className="ghost" onClick={() => setPop(false)}>Tutup ✕</button></div>
        <div className="jenis-pop-isi"><RincianJenis h={h} bukaAwal /></div>
      </div></div>, document.body)}
  </div>;
}

function RincianJenis({ h, ringkas = false, bukaAwal = false }: { h: HasilTender; ringkas?: boolean; bukaAwal?: boolean }) {
  const [buka, setBuka] = useState<Record<string, boolean>>(bukaAwal ? { opex: true, capex: true, interest: true } : {});
  const pj = h.perJenis ?? { opex: 0, capex: 0, interest: 0 };
  const tot = pj.opex + pj.capex + pj.interest || 1;
  const rows: { k: 'opex' | 'capex' | 'interest'; l: string; v: number; ket: string }[] = [
    { k: 'opex', l: 'Opex', v: pj.opex, ket: 'biaya operasional: manpower, sewa gudang/MHE, utilitas, consumable, services, overhead, dll.' },
    { k: 'capex', l: 'Capex', v: pj.capex, ket: `depresiasi/amortisasi investasi (total investasi ${rp(h.investasi)})` },
    { k: 'interest', l: 'Interest cost', v: pj.interest, ket: 'bunga pinjaman yang dipilih di tab Loan & Interest Calculator' },
  ];
  const maks = Math.max(...rows.map(r => r.v), 1);
  const semua = rows.every(r => buka[r.k]);
  return <div className="card">
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <h2 style={{ margin: 0 }}>Opex vs capex</h2>
      <button className={ringkas ? 'ghost sc-revisi' : 'ghost'} onClick={() => setBuka(semua ? {} : { opex: true, capex: true, interest: true })}>{semua ? 'Tutup semua rincian' : 'Buka semua rincian'}</button>
    </div>
    <p className="small muted">Klik baris Opex / Capex / Interest cost untuk melihat isinya per kategori dan per item, lengkap dengan dasar hitung.</p>
    {ringkas && <div className="sc-atas">
      <div className="sc-total">
        <div className="utama"><span>Total investasi (capex)</span><b>{rp(h.investasi)}</b></div>
        {rows.map(r => <div key={r.k}><span>{r.l} / bln</span><b>{rp(r.v)} · {persen(r.v / tot)}</b></div>)}
      </div>
      <Grafik judul="Opex vs capex vs interest" keterangan="biaya per bulan" kategori={rows.filter(r => r.v > 0).map(r => r.l)} seri={[{ nama: 'Biaya/bln', nilai: rows.filter(r => r.v > 0).map(r => r.v) }]}
        jenis="donut" pilihan={['donut', 'pie', 'batang', 'kolom']} fmt={rp} fmtSumbu={ringkasRp} warnaPerKategori tinggi={190} />
    </div>}
    <div className="tablewrap fit"><table className="tabel-fit">
      <thead><tr><th>Jenis · kategori · item</th><th className="num">Nilai investasi</th><th className="num">Biaya/bln</th><th className="num">Biaya/thn</th><th className="num">%</th><th style={{ width: '22%' }}></th></tr></thead>
      <tbody>
        {rows.map(r => {
          const item = h.biaya.filter(b => (b.jenis ?? 'opex') === r.k && b.biayaBulan);
          const perKat = new Map<string, typeof item>();
          for (const b of item) perKat.set(b.kelompok, [...(perKat.get(b.kelompok) ?? []), b]);
          const kat = [...perKat.entries()].map(([k, xs]) => ({ k, xs: xs.sort((a, b) => b.biayaBulan - a.biayaBulan), v: xs.reduce((t, x) => t + x.biayaBulan, 0), inv: xs.reduce((t, x) => t + (x.nilaiInvestasi ?? 0), 0) })).sort((a, b) => b.v - a.v);
          return [
            <tr key={r.k} className="kat-link" onClick={() => setBuka(x => ({ ...x, [r.k]: !x[r.k] }))} title="Klik untuk membuka / menutup rincian">
              <td><b>{buka[r.k] ? '▾' : '▸'} {r.l}</b> <span className="small muted">({item.length} item)</span><div className="small muted">{r.ket}</div></td>
              <td className="num">{r.k === 'capex' ? rp(h.investasi) : ''}</td>
              <td className="num"><b>{rp(r.v)}</b></td><td className="num">{rp(r.v * 12)}</td><td className="num"><b>{persen(r.v / tot)}</b></td>
              <td><div className="bar-kat"><i style={{ width: `${(r.v / maks) * 100}%` }} /></div></td></tr>,
            ...(buka[r.k] ? kat.flatMap(c => [
              <tr key={`${r.k}-${c.k}`} className="pd-sub"><td style={{ paddingLeft: 22 }}><b>{c.k}</b> <span className="small muted">· {c.xs.length} item</span></td>
                <td className="num">{r.k === 'capex' ? rp(c.inv) : ''}</td><td className="num"><b>{rp(c.v)}</b></td><td className="num">{rp(c.v * 12)}</td><td className="num">{persen(c.v / tot)}</td><td></td></tr>,
              ...c.xs.map((b, i) => (
                <tr key={`${r.k}-${c.k}-${i}`}><td style={{ paddingLeft: 38 }}>{b.deskripsi}<div className="small muted">{b.dasar}</div></td>
                  <td className="num">{b.nilaiInvestasi ? rp(b.nilaiInvestasi) : ''}</td><td className="num">{rp(b.biayaBulan)}</td><td className="num">{rp(b.biayaBulan * 12)}</td><td className="num small">{persen(b.biayaBulan / tot)}</td><td></td></tr>)),
            ]) : []),
            ...(buka[r.k] && !kat.length ? [<tr key={`${r.k}-kosong`}><td colSpan={6} className="muted small" style={{ paddingLeft: 22 }}>Tidak ada item {r.l.toLowerCase()} di tender ini.</td></tr>] : []),
          ];
        })}
        <tr className="pd-sub"><td><b>Total</b></td><td className="num">{rp(h.investasi)}</td><td className="num"><b>{rp(pj.opex + pj.capex + pj.interest)}</b></td><td className="num"><b>{rp((pj.opex + pj.capex + pj.interest) * 12)}</b></td><td className="num"><b>100%</b></td><td></td></tr>
      </tbody>
    </table></div>
  </div>;
}
