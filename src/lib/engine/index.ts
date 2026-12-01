// Mesin hitung cost model gudang.
// Alur: kalender → volume desain (peak) → space → manpower (per shift × shift)
// → MHE → payroll → biaya (fasilitas, utilitas, CAPEX, startup, finance, overhead)
// → alokasi ke aktivitas → harga per kategori risiko → rate card → red flag.

import { hitungProcessDesign, PD_DEFAULT } from './processDesign';
import { hitungSpaceExcel, lengkapiSpaceExcel } from './space';
import { pengaliEfektif, headcountTetap, isRoleSupervisor, paletEkuivalen, uraiUom, kelasUom, volumeSalahRibuan, gabungPerArus, volumeDasarTarif, type Muatan, type KunciVolume, type RakHarga } from './types';
import { PARAM_BIAYA_MP_DEFAULT, rincianBiayaRole } from './biayaMp';
import type {
  Arus, Bucket, KategoriRisiko, Kelompok, TenderInput, MasterData, RedFlag, BiayaBaris, JobLevel,
} from './types.ts';

export * from './types.ts';

const BUCKETS: Bucket[] = ['storage', 'handling_in', 'handling_out', 'vas', 'manajemen'];
const ARUS_KE_BUCKET: Record<Arus, Bucket> = {
  inbound: 'handling_in', outbound: 'handling_out', storage: 'storage', vas: 'vas',
};
const RISIKO_DEFAULT: Record<Kelompok, KategoriRisiko> = {
  Manpower: 'Sedang', Fasilitas: 'Rendah', Utilitas: 'Rendah', MHE: 'Sedang', Racking: 'Tinggi',
  IT: 'Sedang', Office: 'Rendah', Consumable: 'Rendah', HSE: 'Rendah', Asuransi: 'Rendah',
  Startup: 'Tinggi', Finance: 'Rendah', 'Interest cost': 'Rendah', Overhead: 'Rendah', Lainnya: 'Sedang',
};

const bulat = (x: number, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
const kosongAlokasi = (): Record<Bucket, number> => ({ storage: 0, handling_in: 0, handling_out: 0, vas: 0, manajemen: 0 });

function normalisasi(a: Partial<Record<Bucket, number>> | undefined, fallback: Partial<Record<Bucket, number>>): Record<Bucket, number> {
  const src = a && Object.values(a).some(v => (v ?? 0) > 0) ? a : fallback;
  const out = kosongAlokasi();
  const total = BUCKETS.reduce((s, b) => s + (src[b] ?? 0), 0) || 1;
  for (const b of BUCKETS) out[b] = (src[b] ?? 0) / total;
  return out;
}

/** Pembulatan harga jual: ke rupiah terdekat (tanpa pembulatan ke atas) — GP 0% → tarif = biaya per unit. */
export function roundupHarga(x: number, keAtas = false): number {
  if (!isFinite(x) || x <= 0) return 0;
  if (keAtas) {   // ceklis "Roundup tarif": dibulatkan ke atas — < 100 → 1, < 1.000 → 10, < 100.000 → 100, di atasnya → 1.000
    const step = x < 100 ? 1 : x < 1000 ? 10 : x < 100000 ? 100 : 1000;
    return Math.ceil(x / step - 1e-9) * step;
  }
  return Math.round(x + 1e-9);
}

// ---------------------------------------------------------------------------
// 1. Kalender (UC8)
// ---------------------------------------------------------------------------
export function hitungKalender(tahun: number, hariKerjaPerMinggu: number, holidays: { tanggal: string }[], cuti: number) {
  const libur = new Set(holidays.map(h => h.tanggal));
  // 5 hari = Senin–Jumat, 6 = Senin–Sabtu, 7 = setiap hari
  const hariAktif = new Set(hariKerjaPerMinggu === 7 ? [0, 1, 2, 3, 4, 5, 6] : hariKerjaPerMinggu === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]);
  let hariKalenderKerja = 0, liburDiHariKerja = 0;
  for (let d = new Date(Date.UTC(tahun, 0, 1)); d.getUTCFullYear() === tahun; d.setUTCDate(d.getUTCDate() + 1)) {
    if (!hariAktif.has(d.getUTCDay())) continue;
    hariKalenderKerja++;
    if (libur.has(d.toISOString().slice(0, 10))) liburDiHariKerja++;
  }
  const hariOperasional = hariKalenderKerja - liburDiHariKerja;      // gudang buka
  const hariKerjaOrang = hariOperasional - cuti;                      // satu orang hadir
  return {
    hariKalenderKerja, liburDiHariKerja, cuti,
    hariOperasional, hariKerjaOrang,
    hariOperasionalBulan: hariOperasional / 12,
    faktorPengganti: hariOperasional / hariKerjaOrang,                // relief factor karena cuti
  };
}

// ---------------------------------------------------------------------------
// Fungsi utama
// ---------------------------------------------------------------------------
export function hitungTender(t0: TenderInput, m: MasterData) {
  const flags: RedFlag[] = [];
  for (const { v } of volumeSalahRibuan(t0.volumes)) flags.push({ level: 'kritis', kode: 'VOLUME_DESIMAL', pesan: `Volume ${v.arus} ${v.uom} tercatat ${String(v.peakBulan)} per bulan (desimal) — kemungkinan maksudnya ${Math.round(v.peakBulan * 1000).toLocaleString('en-US')}. Tarif per unit jadi sangat besar. Perbaiki di tab Volume.` });
  // beberapa baris per arus (karton + pail + drum …) → satu volume arus dalam palet ekuivalen
  const t: TenderInput = { ...t0, volumes: gabungPerArus(t0.volumes) };
  const kal = hitungKalender(t.tahun, t.hariKerjaPerMinggu, m.holidays, t.cutiTahunanHari);

  // ---- 2. Volume desain (peak) ----
  const volume = t.volumes.map(v => {
    if (v.peakBulan < v.rataRataBulan) flags.push({ level: 'kritis', kode: 'PEAK_LT_AVG', pesan: `Peak ${v.arus} (${v.uom}) lebih kecil dari rata-rata.` });
    if (v.komitmenBulan > v.peakBulan) flags.push({ level: 'peringatan', kode: 'MGV_GT_PEAK', pesan: `Volume komitmen ${v.arus} melebihi peak.` });
    const faktorPeak = v.rataRataBulan > 0 ? v.peakBulan / v.rataRataBulan : 1;
    const perHari = v.arus === 'storage' ? v.peakBulan : v.peakBulan / kal.hariOperasionalBulan;
    const perShift = v.arus === 'storage' ? v.peakBulan : perHari / t.jumlahShift;
    return { ...v, faktorPeak: bulat(faktorPeak, 2), desainPerHari: perHari, desainPerShift: perShift };
  });
  const volArus = (arus: Arus) => volume.find(v => v.arus === arus);

  // ---- 3. Space (UC12) ----
  const s = t.space;
  const ppDesain = paletEkuivalen(volArus('storage')).palet;
  for (const ar of ['storage', 'inbound', 'outbound'] as const) {
    const v = volArus(ar);
    if (v && !paletEkuivalen(v).ok && !/^pal(l)?et$/i.test(v.uom.trim())) { const u = uraiUom(v, v.peakBulan); flags.push({ level: 'peringatan', kode: 'KONVERSI_PALET', pesan: `Volume ${ar} dalam ${v.uom}: ${u.palet == null ? 'belum bisa dihitung ke palet' : `dihitung dengan perkiraan (${u.dasar.join('; ')})`} — ${u.kurang[0] ?? 'periksa konversi'} di tab Volume agar space (staging/rak) tepat.` }); }
  }
  // Metode Excel: selective / double deep per bay + staging per sequence + fasilitas → dibulatkan (space rent)
  const sx = hitungSpaceExcel(lengkapiSpaceExcel(s.excel), ppDesain, paletEkuivalen(volArus('inbound')).palet, paletEkuivalen(volArus('outbound')).palet, t.jumlahShift);
  const storageM2 = sx.sd.footprint + sx.dd.footprint + sx.block.footprint + sx.floor.footprint;
  const totalM2 = sx.luasDipakai;   // Space Rent hasil kalkulasi, atau P × L dari CAD (Warehouse Planning)
  const space = {
    ppDesain, m2PerPP: bulat(ppDesain > 0 ? storageM2 / ppDesain : 0, 3), storageM2: bulat(storageM2, 1),
    stagingInM2: bulat(sx.inbound.footprint, 1), stagingOutM2: bulat(sx.outbound.footprint, 1),
    fasilitasM2: bulat(sx.fasilitasM2, 1), allowanceM2: bulat(totalM2 - sx.subtotal, 1), totalM2,
    posisiRak: sx.posisiRak, levelRak: sx.level.level, excel: sx,
  };
  if (!sx.porsiOk) flags.push({ level: 'kritis', kode: 'PORSI_SPACE', pesan: `Porsi SPR + DDR + block stack + pallet floor = ${(sx.totalPorsi * 100).toFixed(1)}% (harus 100%).` });
  if (!sx.level.ok && sx.posisiRak > 0) flags.push({ level: 'kritis', kode: 'RAK_TERLALU_TINGGI', pesan: `Tinggi rak ${sx.level.tinggi} mm melebihi tinggi sisi gudang ${s.excel?.rak.sideMm ?? '-'} mm.` });
  const pembandingCad = sx.dimensi.dasar === 'cad' ? sx.spaceRent : sx.cadTotal;
  if (pembandingCad > 0 && Math.abs(totalM2 - pembandingCad) / pembandingCad > 0.05)
    flags.push({ level: 'peringatan', kode: 'CAD_GAP', pesan: sx.dimensi.dasar === 'cad'
      ? `Luas CAD ${Math.round(totalM2)} m² berbeda >5% dari kebutuhan hasil kalkulasi ${sx.spaceRent} m².`
      : `Luas hitung ${totalM2} m² berbeda >5% dari CAD ${sx.cadTotal} m².` });

  // ---- 4. Manpower direct (UC13) — jam per shift dipool per role ----
  const jobs = new Map<string, JobLevel>(m.jobLevels.map(j => [j.roleName, j]));
  type RoleAgg = { jamPerShift: number; jamPerArus: Record<Arus, number> };
  const perRole = new Map<string, RoleAgg>();
  const perTool = new Map<string, { jamPerShift: number; jamPerArus: Record<Arus, number> }>();
  const aktivitasHasil = t.aktivitas.map(a => {
    const v = volArus(a.arus);
    const volPerShift = (v?.arus === 'storage'
      ? (v.peakBulan / kal.hariOperasionalBulan) / t.jumlahShift   // aktivitas storage (cycle count) dihitung per hari
      : (v?.desainPerShift ?? 0)) * a.persenVolume * pengaliEfektif(a, t.volumes.find(x => x.arus === a.arus));
    const jam = volPerShift / (a.prodPerJam * t.faktorProduktivitas) / t.efisiensi;
    if (!jobs.has(a.roleName)) flags.push({ level: 'kritis', kode: 'ROLE_TIDAK_ADA', pesan: `Role "${a.roleName}" belum ada di master jabatan.` });
    const r = perRole.get(a.roleName) ?? { jamPerShift: 0, jamPerArus: { inbound: 0, outbound: 0, storage: 0, vas: 0 } };
    r.jamPerShift += jam; r.jamPerArus[a.arus] += jam; perRole.set(a.roleName, r);
    if (a.tool && a.tool !== 'Manual') {
      const tl = perTool.get(a.tool) ?? { jamPerShift: 0, jamPerArus: { inbound: 0, outbound: 0, storage: 0, vas: 0 } };
      tl.jamPerShift += jam; tl.jamPerArus[a.arus] += jam; perTool.set(a.tool, tl);
    }
    return { ...a, volumePerShift: bulat(volPerShift, 2), jamPerShift: bulat(jam, 3) };
  });

  type MpBaris = { roleName: string; jenis: 'Direct' | 'Indirect' | 'Tetap'; jamPerShift: number; mpPerShift: number; headcount: number; utilisasi: number; alokasi: Record<Bucket, number> };
  const manpower: MpBaris[] = [];
  const metodeExcel = (t.metodeManpower ?? 'excel') === 'excel';
  const pd = metodeExcel ? hitungProcessDesign(t.aktivitas, t.volumes, t.processDesign ?? PD_DEFAULT, t.faktorProduktivitas, t.efisiensi, t.jumlahShift,
    { spanOfControl: t.spanOfControl, roleSupervisor: t.roleSupervisor, alatSupervisor: t.alatSupervisor, peranTetap: t.peranTetap }) : null;
  let directPerShift = 0;
  if (pd) {
    // ---- 4b. Manpower direct metode Process Design: FTE per bulan → ROUNDUP per shift aktif ----
    const shiftAktif = pd.beban.filter(w => w > 0).length || 1;
    const shiftKosong = pd.beban.map((w, i) => (w > 0 ? 0 : i + 1)).filter(i => i > 0 && i <= t.jumlahShift);
    if (t.jumlahShift > 1 && shiftKosong.length)
      flags.push({ level: 'peringatan', kode: 'SHIFT_TANPA_BEBAN', pesan: `Jumlah shift ${t.jumlahShift}, tetapi shift ${shiftKosong.join(' & ')} bebannya 0% — manpower tidak dihitung untuk shift itu. Atur "Workload per shift" di Process Design (mis. ${Math.round(100 / t.jumlahShift)}% per shift).` });
    for (const r of pd.mp) {
      if (!jobs.has(r.nama)) continue;
      const alok = kosongAlokasi();
      for (const a of Object.keys(r.jamPerArus) as Arus[]) alok[ARUS_KE_BUCKET[a]] = r.manHour > 0 ? r.jamPerArus[a] / r.manHour : 0;
      const mpPerShift = Math.ceil(r.resources / shiftAktif - 1e-9);
      directPerShift += mpPerShift;
      const utilisasi = r.resources > 0 ? r.fte / r.resources : 0;
      manpower.push({ roleName: r.nama, jenis: 'Direct', jamPerShift: bulat(r.manHour / Math.max(1, pd.kalender.mp.hariBulan) / shiftAktif, 2), mpPerShift,
        headcount: r.resources, utilisasi: bulat(utilisasi, 3), alokasi: alok });
      if (r.resources > 0 && utilisasi < 0.5) flags.push({ level: 'info', kode: 'UTILISASI_RENDAH', pesan: `${r.nama}: FTE ${r.fte.toFixed(2)} dibulatkan jadi ${r.resources} orang (terisi ${Math.round(utilisasi * 100)}%) — pertimbangkan multi-skill/pooling.` });
    }
    if (t.spanOfControl > 0 && directPerShift > 0 && !t.peranTetap.some(p => p.roleName === t.roleSupervisor)) {
      const spvPerShift = Math.ceil(directPerShift / t.spanOfControl);
      manpower.push({ roleName: t.roleSupervisor, jenis: 'Indirect', jamPerShift: 0, mpPerShift: spvPerShift, headcount: spvPerShift * shiftAktif, utilisasi: 1,
        alokasi: normalisasi(undefined, { handling_in: 0.4, handling_out: 0.4, storage: 0.2 }) });
    }
    for (const p of t.peranTetap) {
      manpower.push({ roleName: p.roleName, jenis: 'Tetap', jamPerShift: 0, mpPerShift: p.perShift ? Number(p.qty) || 0 : 0, headcount: headcountTetap(p, shiftAktif), utilisasi: 1,
        alokasi: normalisasi(p.alokasi, { manajemen: 1 }) });
    }
  }
  if (!pd) {
  for (const [roleName, r] of perRole) {
    const mpPerShift = Math.ceil(r.jamPerShift / t.jamEfektifPerShift - 1e-9);
    const headcount = Math.ceil(mpPerShift * t.jumlahShift * kal.faktorPengganti - 1e-9);
    directPerShift += mpPerShift;
    const alok = kosongAlokasi();
    for (const a of Object.keys(r.jamPerArus) as Arus[]) alok[ARUS_KE_BUCKET[a]] = r.jamPerShift > 0 ? r.jamPerArus[a] / r.jamPerShift : 0;
    const utilisasi = mpPerShift > 0 ? r.jamPerShift / (mpPerShift * t.jamEfektifPerShift) : 0;
    manpower.push({ roleName, jenis: 'Direct', jamPerShift: bulat(r.jamPerShift, 2), mpPerShift, headcount, utilisasi: bulat(utilisasi, 3), alokasi: alok });
    if (utilisasi < 0.5) flags.push({ level: 'info', kode: 'UTILISASI_RENDAH', pesan: `${roleName} terisi ${Math.round(utilisasi * 100)}% per shift — pertimbangkan multi-skill/pooling.` });
  }
  // Supervisor berdasarkan span of control
  if (t.spanOfControl > 0 && directPerShift > 0 && !t.peranTetap.some(p => p.roleName === t.roleSupervisor)) {
    const spvPerShift = Math.ceil(directPerShift / t.spanOfControl);
    manpower.push({ roleName: t.roleSupervisor, jenis: 'Indirect', jamPerShift: 0, mpPerShift: spvPerShift,
      headcount: Math.ceil(spvPerShift * t.jumlahShift * kal.faktorPengganti - 1e-9), utilisasi: 1,
      alokasi: normalisasi(undefined, { handling_in: 0.4, handling_out: 0.4, storage: 0.2 }) });
  }
  for (const p of t.peranTetap) {
    manpower.push({ roleName: p.roleName, jenis: 'Tetap', jamPerShift: 0, mpPerShift: p.perShift ? Number(p.qty) || 0 : 0, headcount: headcountTetap(p, t.jumlahShift), utilisasi: 1,
      alokasi: normalisasi(p.alokasi, { manajemen: 1 }) });
  }
  }

  if (t.spanOfControl > 0 && !t.peranTetap.some(p => p.roleName === t.roleSupervisor)) {
    if (!isRoleSupervisor(t.roleSupervisor)) flags.push({ level: 'peringatan', kode: 'ROLE_SPV_TIDAK_WAJAR', pesan: `Role supervisor "${t.roleSupervisor}" bukan role supervisi — jumlahnya dihitung dari span of control. Pilih role SPV/Leader, atau masukkan ${t.roleSupervisor} di peran tetap.` });
    if (t.spanOfControl < 5) flags.push({ level: 'peringatan', kode: 'SPAN_KECIL', pesan: `Span of control ${t.spanOfControl} sangat kecil (1 supervisor per ${t.spanOfControl} orang direct). Umumnya 10–20.` });
  }
  // ---- 5. MHE ---- (metode Process Design: unit = ROUNDUP(FTE alat); jam tersedia sudah memperhitungkan hari repair)
  const mhe = t.mhe.map(x => {
    const jam = perTool.get(x.tool)?.jamPerShift ?? 0;
    const unitDasar = pd ? (pd.mhe.find(r => r.nama === x.tool)?.resources ?? 0) : Math.ceil(jam / (t.jamEfektifPerShift * x.ketersediaan) - 1e-9);   // alat dipakai bergantian antar shift
    const spare = unitDasar > 0 ? Math.ceil(unitDasar * x.sparePersen - 1e-9) : 0;
    // Porsi arus: jam per shift (metode lama) → jam process design → merata bila alat hanya dipakai indirect
    const jamLama = perTool.get(x.tool)?.jamPerArus;
    const arusJam = jamLama && Object.values(jamLama).some(v => v > 0) ? jamLama
      : pd?.mhe.find(r => r.nama === x.tool)?.jamPerArus ?? { inbound: 0, outbound: 0, storage: 0, vas: 0 };
    const totArus = Object.values(arusJam).reduce((a2, c) => a2 + c, 0);
    const alok = kosongAlokasi();
    for (const a of Object.keys(arusJam) as Arus[]) alok[ARUS_KE_BUCKET[a]] = totArus > 0 ? arusJam[a] / totArus : 0;
    return { ...x, jamPerShift: bulat(jam, 2), unit: unitDasar + spare, unitDasar, spare, alokasi: totArus > 0 ? alok : normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 }) };
  });
  for (const tool of perTool.keys())
    if (!t.mhe.some(x => x.tool === tool) && !['RF', 'PC', 'HPT', 'Hand Pallet', 'Hand Wrapper'].includes(tool))
      flags.push({ level: 'peringatan', kode: 'MHE_TANPA_HARGA', pesan: `Tool "${tool}" dipakai aktivitas tetapi belum ada harga MHE.` });

  // ---- 6. Payroll (UC1–UC3) ----
  const P = m.payroll;
  // Eskalasi: biaya tahun ke-y = dasar × (1+r)^(y-1); biaya/bln yang dipakai = total kontrak ÷ bulan kontrak
  const esk = hitungEskalasi(t.eskalasiManpower?.persenTahun ?? 0, t.durasiKontrakBulan, t.eskalasiManpower?.mulai);
  // Rincian biaya manpower (format sheet): gaji pokok + lisensi → sub total + BPJS TK/KS/Pensiun + THR + kompensasi + supervisi = total/orang;
  // Σ total × orang = Sub Total-1; × (1 + management fee) = Sub Total-2 → dipakai sebagai biaya manpower.
  const paramMp = { ...PARAM_BIAYA_MP_DEFAULT, batasUpahPensiun: m.payroll.batasUpahJp || PARAM_BIAYA_MP_DEFAULT.batasUpahPensiun, batasUpahKs: m.payroll.batasUpahKes || PARAM_BIAYA_MP_DEFAULT.batasUpahKs, ...(t.paramBiayaMp ?? {}) };
  const hariMp = t.processDesign?.hariKerjaKaryawan ?? 25;
  const payroll = manpower.map(mp => {
    const rc = rincianBiayaRole(mp.roleName, mp.headcount, m, t.rincianBiayaMp?.[mp.roleName], paramMp, hariMp, t.kabKota, { levelGaji: t.levelGaji, levelRole: t.levelRole });
    const perOrang = rc.total * (1 + paramMp.feePersen);
    const dasarBulan = perOrang * mp.headcount * rc.porsi;
    return { ...mp, skema: rc.skema, porsi: rc.porsi, upah: bulat(rc.gajiPokok), lisensi: bulat(rc.lisensi), subTotal: bulat(rc.subTotal), bpjsTk: bulat(rc.bpjsTk), bpjsKes: bulat(rc.bpjsKs),
      bpjsPensiun: bulat(rc.bpjsPensiun), thr: bulat(rc.thr), kompensasi: bulat(rc.kompensasi), supervisi: bulat(rc.supervisi),
      totalSebelumFee: bulat(rc.total), fee: bulat(rc.total * paramMp.feePersen), total: bulat(perOrang), biayaManual: rc.manual,
      biayaBulanDasar: bulat(dasarBulan), biayaBulan: bulat(dasarBulan * esk.faktor) };
  });
  const dasarMp = payroll.reduce((s2, p) => s2 + p.biayaBulanDasar, 0);
  const eskalasiManpower = { ...esk, dasarBulan: bulat(dasarMp),
    tahun: esk.tahun.map(y => ({ ...y, biayaBulan: bulat(dasarMp * y.indeks), total: bulat(dasarMp * y.indeks * y.bulan) })),
    totalKontrak: bulat(dasarMp * esk.faktor * t.durasiKontrakBulan), rataBulan: bulat(dasarMp * esk.faktor) };

  // ---- 7. Baris biaya ----
  const r = m.finance.bungaModalTahun / 12;
  const n = t.durasiKontrakBulan;
  const baris: BiayaBaris[] = [];
  const tambah = (deskripsi: string, kelompok: Kelompok, biayaBulan: number, alokasi: Record<Bucket, number>, dasar: string, risiko?: KategoriRisiko) => {
    const rev = t.revisiBiaya?.[deskripsi];
    const direvisi = rev != null && Number.isFinite(rev) && rev >= 0;
    if (biayaBulan <= 0 && !direvisi) return;
    // pengaman: baris tanpa alokasi tidak boleh hilang dari tarif → sebar merata
    if (!(Object.values(alokasi).reduce((a2, c) => a2 + c, 0) > 1e-9)) alokasi = normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 });
    if (direvisi) {
      baris.push({ deskripsi, kelompok, kategoriRisiko: risiko ?? RISIKO_DEFAULT[kelompok], biayaBulan: bulat(rev), alokasi,
        dasar: `direvisi manual (sistem: Rp${bulat(biayaBulan).toLocaleString('en-US')} · ${dasar})`, biayaSistem: bulat(biayaBulan) });
      return;
    }
    baris.push({ deskripsi, kelompok, kategoriRisiko: risiko ?? RISIKO_DEFAULT[kelompok], biayaBulan: bulat(biayaBulan), alokasi, dasar });
  };
  const umurLebih: string[] = [], umurManualLebih: string[] = [];
  // biaya beli: depresiasi selama min(umur, kontrak) + bunga atas rata-rata nilai buku
  const capex = (deskripsi: string, kelompok: Kelompok, nilai: number, umur: number | undefined, alokasi: Record<Bucket, number>, risiko?: KategoriRisiko, manual?: boolean) => {
    const u = umur && umur > 0 ? umur : n;
    // default: disusutkan penuh selama kontrak (MIN umur, kontrak); diisi manual → periode sesuai isian (boleh > kontrak)
    const periode = manual ? Math.max(1, u) : Math.min(u, n);
    if (u > n) (manual ? umurManualLebih : umurLebih).push(deskripsi);
    tambah(`${deskripsi} — depresiasi`, kelompok, nilai / periode, alokasi, `Rp${bulat(nilai).toLocaleString('en-US')} ÷ ${periode} bln`, risiko);
    nilaiModal.set(`${deskripsi} — depresiasi`, nilai);
    // bunga tidak otomatis — hanya lewat sheet Interest cost (dipilih user)
    return nilai;
  };
  let investasi = 0;
  // Interest cost (simulasi pinjaman bank): baris yang dibiayai bank tidak lagi kena "bunga modal" default
  const ic = t.interestCost;
  const nilaiModal = new Map<string, number>();

  for (const p of payroll) tambah(`Manpower — ${p.roleName} (${p.headcount} org)`, 'Manpower', p.biayaBulan, p.alokasi,
    `${p.headcount} org${p.porsi < 1 ? ` × sharing ${p.porsi.toLocaleString('en-US')}` : ''} × Rp${Math.round(p.totalSebelumFee).toLocaleString('en-US')} + fee ${(paramMp.feePersen * 100).toLocaleString('en-US')}%${p.biayaManual ? ' (diubah)' : ''}${esk.faktor > 1.0000001 ? ` × eskalasi ${esk.faktor.toFixed(4)} (rata-rata kontrak)` : ''}`);

  // Fasilitas
  const alokStorage = normalisasi({ storage: 1 }, { storage: 1 });
  const sewaTetap = t.skenarioAset === 'Rental' && (s.sewaTetapBulan ?? 0) > 0;
  const sewaBulan = t.skenarioAset !== 'Rental' ? 0 : sewaTetap ? s.sewaTetapBulan! : space.totalM2 * s.tarifSewaM2Bulan;
  tambah(s.namaGudang ? `Sewa gudang — ${s.namaGudang}` : 'Sewa gudang', 'Fasilitas', sewaBulan, alokStorage,
    sewaTetap ? `sewa utuh Rp${s.sewaTetapBulan!.toLocaleString('en-US')}/bln (${s.luasTersediaM2 ?? '?'} m²)` : `${space.totalM2} m² × Rp${s.tarifSewaM2Bulan.toLocaleString('en-US')}`);
  if (s.luasTersediaM2 && space.totalM2 > s.luasTersediaM2)
    flags.push({ level: 'kritis', kode: 'GUDANG_KURANG', pesan: `Kebutuhan ${space.totalM2} m² melebihi luas gudang terpilih ${s.luasTersediaM2} m².` });
  else if (s.luasTersediaM2 && sewaTetap && space.totalM2 < s.luasTersediaM2 * 0.7)
    flags.push({ level: 'peringatan', kode: 'GUDANG_LONGGAR', pesan: `Gudang disewa utuh ${s.luasTersediaM2} m² tetapi kebutuhan hanya ${space.totalM2} m² (<70%) — biaya sewa idle dibebankan ke customer.` });
  // Racking: posisi SPR & DDR dari sheet Space × harga per jenis (Price Inquiry Racking). Data lama: satu harga untuk semua posisi.
  const posSpr = Math.ceil(sx.sd.ppReq - 1e-9), posDdr = Math.ceil(sx.dd.ppReq - 1e-9);
  const rakLama: RakHarga = { harga: s.hargaRakPerPosisi ?? 0, umurBulan: s.umurRakBulan ?? 120 };
  const sewaRak = s.rakSkema === 'sewa', tarifSewaRak = Math.max(0, Number(s.sewaRakPerPPBulan) || 0);
  for (const [label, pos, h] of [['SPR', posSpr, s.rak?.spr ?? rakLama], ['DDR', posDdr, s.rak?.ddr ?? rakLama]] as const) {
    if (sewaRak) { if (pos > 0 && tarifSewaRak > 0) tambah(`Sewa racking ${label} (${pos} posisi)`, 'Racking', pos * tarifSewaRak, alokStorage, `${pos} PP × Rp${tarifSewaRak.toLocaleString('en-US')}/PP/bln`); }
    else if (pos > 0 && h.harga > 0) investasi += capex(`Racking ${label} (${pos} posisi)`, 'Racking', pos * h.harga, h.umurBulan, alokStorage, undefined, h.umurManual);
  }

  // Listrik
  const alokListrik = normalisasi(undefined, { storage: 0.6, handling_in: 0.2, handling_out: 0.2 });
  if (t.listrikSimulasi && t.listrikSimulasi.totalBulan > 0)
    tambah(`Listrik — ${t.listrikSimulasi.nama}`, 'Utilitas', t.listrikSimulasi.totalBulan, alokListrik,
      `simulasi Utilities: ${bulat(t.listrikSimulasi.kwhBulan).toLocaleString('en-US')} kWh/bln (energi + kVArh + beban)`);
  else {
    const kwhBulan = t.listrik.reduce((sum, l) => sum + l.watt * l.qty * l.jamPerHari, 0) * kal.hariOperasionalBulan / 1000;
    tambah('Listrik', 'Utilitas', kwhBulan * t.tarifListrikKwh, alokListrik, `${bulat(kwhBulan).toLocaleString('en-US')} kWh × Rp${t.tarifListrikKwh}`);
  }

  // MHE
  for (const x of mhe) {
    if (x.unit === 0) continue;
    if (x.mode === 'sewa') tambah(`${x.nama} — sewa (${x.unit} unit)`, 'MHE', x.unit * x.harga, x.alokasi, `${x.unit} unit × Rp${x.harga.toLocaleString('en-US')}`);
    else investasi += capex(`${x.nama} (${x.unit} unit)`, 'MHE', x.unit * x.harga, x.umurBulan, x.alokasi, undefined, x.umurManual);
  }

  // Baris lain (IT, office, HSE, asuransi, pest control, consumable, startup)
  for (const c of t.costLines) {
    const alok = normalisasi(c.alokasi, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 });
    const nilai = c.qty * c.hargaSatuan;
    if (c.mode === 'bulanan' || c.mode === 'sewa') tambah(c.deskripsi, c.kelompok, nilai, alok, `${c.qty} × Rp${c.hargaSatuan.toLocaleString('en-US')}${c.sumber ? ' · ' + c.sumber : ''}`, c.kategoriRisiko);
    else if (c.mode === 'beli') investasi += capex(c.deskripsi, c.kelompok, nilai, c.umurBulan, alok, c.kategoriRisiko, c.umurManual);
    else { // sekali (startup): amortisasi selama kontrak + bunga
      tambah(`${c.deskripsi} — amortisasi`, c.kelompok, nilai / n, alok, `Rp${nilai.toLocaleString('en-US')} ÷ ${n} bln`, c.kategoriRisiko ?? 'Tinggi');
      nilaiModal.set(`${c.deskripsi} — amortisasi`, nilai);
      investasi += nilai;
    }
  }

  // ---- 7b. Startup & implementation otomatis: biaya sekali = % OPEX bulanan / % biaya manpower bulanan, diamortisasi selama kontrak ----
  const sa = t.startupAuto;
  if (sa?.aktif) {
    const opexDasar = baris.filter(b => b.kelompok !== 'Startup').reduce((sum, b) => sum + b.biayaBulan, 0);
    const manpowerDasar = payroll.reduce((sum, p) => sum + p.biayaBulanDasar, 0);
    const alokOps = normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 });
    for (const [nama, persen, dasar, ket] of [
      ['Startup cost', sa.persenOpex, opexDasar, 'OPEX/bln'], ['Implementation cost', sa.persenManpower, manpowerDasar, 'biaya manpower/bln'],
    ] as const) {
      const nilai = persen * dasar;
      if (nilai <= 0) continue;
      tambah(`${nama} (otomatis) — amortisasi`, 'Startup', nilai / n, alokOps, `${(persen * 100).toFixed(0)}% × ${ket} Rp${bulat(dasar).toLocaleString('en-US')} = Rp${bulat(nilai).toLocaleString('en-US')} ÷ ${n} bln`);
      nilaiModal.set(`${nama} (otomatis) — amortisasi`, nilai);
      investasi += nilai;
    }
  }
  // ---- 7c. Interest cost: sumber pinjaman (semua baris biaya kecuali finance/overhead) + baris manual ----
  // Hanya capex (beli → depresiasi, biaya sekali → amortisasi); opex dibiayai lewat baris manual bila perlu
  const sumberPinjaman = baris.filter(b => nilaiModal.has(b.deskripsi)).map(b => ({
    deskripsi: b.deskripsi, kelompok: b.kelompok, biayaBulan: b.biayaBulan, jenis: 'capex' as const, pokokDefault: bulat(nilaiModal.get(b.deskripsi)!) }));
  const bungaTahun = Math.max(0, ic?.bungaTahun ?? 0.09);
  const interestItems = (ic?.items ?? []).filter(x => x.aktif).map(x => {
    const src = x.sumber ? sumberPinjaman.find(sp => sp.deskripsi === x.sumber) : undefined;
    const pokok = x.pokok != null && x.pokok >= 0 ? x.pokok : (src?.pokokDefault ?? 0);
    const tenor = x.tenorBulan && x.tenorBulan > 0 ? x.tenorBulan : n;
    const rb = bungaTahun / 12;
    const totalBunga = ic?.metode === 'menurun' ? pokok * rb * (tenor + 1) / 2 : pokok * rb * tenor;
    return { ...x, sumberDitemukan: !x.sumber || !!src, pokok: bulat(pokok), tenorBulan: tenor, bungaBulanAwal: bulat(pokok * rb), totalBunga: bulat(totalBunga), biayaBulan: bulat(totalBunga / n),
      alokasi: (src ? baris.find(b => b.deskripsi === src.deskripsi)?.alokasi : undefined) ?? normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 }) };
  });
  for (const it of interestItems) {
    if (!it.sumberDitemukan) { flags.push({ level: 'peringatan', kode: 'INTEREST_SUMBER', pesan: `Interest cost "${it.deskripsi}": baris sumber "${it.sumber}" tidak ada lagi di rincian biaya — pakai pokok manual atau pilih ulang.` }); }
    tambah(`Interest cost — ${it.deskripsi}`, 'Interest cost', it.biayaBulan, it.alokasi,
      `pokok Rp${it.pokok.toLocaleString('en-US')} × ${(bungaTahun * 100).toLocaleString('en-US')}%/thn × ${it.tenorBulan} bln${ic?.metode === 'menurun' ? ' (pokok dicicil, bunga atas sisa)' : ' (flat)'} = Rp${it.totalBunga.toLocaleString('en-US')} ÷ ${n} bln kontrak`);
  }
  const interestCost = { bungaTahun, metode: ic?.metode ?? 'flat', items: interestItems.map(({ alokasi: _a, ...x }) => x),
    totalPokok: bulat(interestItems.reduce((a, x) => a + x.pokok, 0)), totalBunga: bulat(interestItems.reduce((a, x) => a + x.totalBunga, 0)),
    biayaBulan: bulat(interestItems.reduce((a, x) => a + x.biayaBulan, 0)) };

  const subtotalOperasi = baris.reduce((sum, b) => sum + b.biayaBulan, 0);
  const selisihHari = t.paymentTermHari - m.finance.apHari;
  if (selisihHari > 0 && ic?.workingCapital)
    tambah('Interest cost — working capital (payment term)', 'Interest cost', subtotalOperasi * (selisihHari / 30) * r,
      normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 }), `biaya bulanan × (${t.paymentTermHari} − ${m.finance.apHari}) hari ÷ 30 × bunga`);

  if (umurManualLebih.length) flags.push({ level: 'info', kode: 'UMUR_MANUAL_GT_KONTRAK', pesan: `${umurManualLebih.length} aset beli disusutkan lebih lama dari kontrak ${n} bln (diisi manual) — sisa nilai buku di akhir kontrak tidak tertagih ke customer: ${umurManualLebih.slice(0, 6).join(', ')}${umurManualLebih.length > 6 ? ', …' : ''}.` });
  if (umurLebih.length) flags.push({ level: 'info', kode: 'UMUR_GT_KONTRAK', pesan: `${umurLebih.length} aset beli punya umur ekonomis > kontrak ${n} bln — disusutkan penuh selama kontrak (customer menanggung seluruh nilai): ${umurLebih.slice(0, 6).join(', ')}${umurLebih.length > 6 ? ', …' : ''}.` });
  // ---- 9. Overhead ----
  const subtotal = baris.reduce((sum, b) => sum + b.biayaBulan, 0);
  if (m.finance.overheadPersen <= 0) flags.push({ level: 'peringatan', kode: 'OVERHEAD_NOL', pesan: 'Overhead 0% — pastikan memang disengaja.' });
  tambah('Overhead', 'Overhead', subtotal * m.finance.overheadPersen, normalisasi(undefined, { storage: 0.4, handling_in: 0.3, handling_out: 0.3 }), `${(m.finance.overheadPersen * 100).toFixed(1)}% × subtotal`);

  // ---- 9b. Matriks pembagian biaya per kategori (menu Cost Allocation) ----
  // Default = hasil simulasi cost-to-serve (alokasi tiap baris: jam aktivitas, jam MHE, space, dst.) dengan biaya manajemen
  // sudah disebar ke layanan operasional. Kategori yang diisi user memakai porsi tetap (menggantikan alokasi per baris).
  const OPS4: Bucket[] = ['storage', 'handling_in', 'handling_out', 'vas'];
  const matriksEfektif = (rows: BiayaBaris[]) => {
    const tot = Object.fromEntries(BUCKETS.map(k => [k, rows.reduce((a, b) => a + b.biayaBulan * b.alokasi[k], 0)])) as Record<Bucket, number>;
    const tOps = OPS4.reduce((a, k) => a + tot[k], 0);
    const pOps = Object.fromEntries(OPS4.map(k => [k, tOps > 0 ? tot[k] / tOps : 0])) as Record<Bucket, number>;
    const per: Record<string, { total: number; porsi: Record<Bucket, number> }> = {};
    for (const b of rows) {
      const r = per[b.kelompok] ??= { total: 0, porsi: { storage: 0, handling_in: 0, handling_out: 0, vas: 0, manajemen: 0 } };
      r.total += b.biayaBulan;
      for (const k of OPS4) r.porsi[k] += b.biayaBulan * (b.alokasi[k] + b.alokasi.manajemen * pOps[k]);
    }
    for (const r of Object.values(per)) for (const k of OPS4) r.porsi[k] = r.total > 0 ? r.porsi[k] / r.total : 0;
    return per;
  };
  // Handling in & out setara per palet: porsi handling (in + out) tiap baris dibagi menurut volume palet ekuivalen komitmen
  const palArus = (ar: Arus) => { const v = volArus(ar); return v ? (uraiUom(v, v.komitmenBulan).palet ?? 0) : 0; };
  const vIn = palArus('inbound'), vOut = palArus('outbound');
  const setara = t.handlingSetara !== false && vIn > 0 && vOut > 0;
  const setarakan = () => { if (!setara) return; const ri = vIn / (vIn + vOut);
    for (const b of baris) { const hd = (b.alokasi.handling_in ?? 0) + (b.alokasi.handling_out ?? 0); if (hd > 0) b.alokasi = { ...b.alokasi, handling_in: hd * ri, handling_out: hd * (1 - ri) }; } };
  setarakan();
  const matriksDefault = matriksEfektif(baris);
  const ovKat = t.alokasiKategori ?? {};
  const katOverride: string[] = [];
  for (const [kel, o] of Object.entries(ovKat)) {
    if (!o) continue;
    const jml = OPS4.reduce((a, k) => a + Math.max(0, Number(o[k]) || 0), 0);
    if (jml <= 0) continue;
    if (!baris.some(b => b.kelompok === kel)) continue;
    katOverride.push(kel);
    if (Math.abs(jml - 1) > 0.0005) flags.push({ level: 'peringatan', kode: 'ALOKASI_KAT_BUKAN_100', pesan: `Pembagian biaya kategori ${kel} berjumlah ${(jml * 100).toFixed(1)}% — dinormalisasi ke 100%.` });
    const al = { storage: 0, handling_in: 0, handling_out: 0, vas: 0, manajemen: 0 } as Record<Bucket, number>;
    for (const k of OPS4) al[k] = Math.max(0, Number(o[k]) || 0) / jml;
    for (const b of baris) if (b.kelompok === kel) b.alokasi = al;
  }
  if (katOverride.length) setarakan();
  const matriksDipakai = katOverride.length ? matriksEfektif(baris) : matriksDefault;
  const matriksKategori = Object.entries(matriksDipakai).filter(([, r]) => r.total > 0).sort((a, b) => b[1].total - a[1].total).map(([kelompok, r]) => ({
    kelompok, biayaBulan: bulat(r.total), override: katOverride.includes(kelompok),
    porsiDefault: Object.fromEntries(OPS4.map(k => [k, bulat(matriksDefault[kelompok]?.porsi[k] ?? 0, 4)])) as Record<Bucket, number>,
    porsi: Object.fromEntries(OPS4.map(k => [k, bulat(r.porsi[k], 4)])) as Record<Bucket, number>,
    biayaPerLayanan: Object.fromEntries(OPS4.map(k => [k, bulat(r.total * r.porsi[k])])) as Record<Bucket, number>,
  }));

  // ---- 10. Alokasi ke bucket (cost-to-serve) per kategori risiko ----
  const biayaBucket: Record<Bucket, Record<KategoriRisiko, number>> = Object.fromEntries(
    BUCKETS.map(b => [b, { Rendah: 0, Sedang: 0, Tinggi: 0 }])) as never;
  for (const b of baris) for (const k of BUCKETS) biayaBucket[k][b.kategoriRisiko] += b.biayaBulan * b.alokasi[k];
  // Biaya manajemen (tetap) disebar ke bucket operasional sesuai porsi biaya
  const opsBuckets: Bucket[] = ['storage', 'handling_in', 'handling_out', 'vas'];
  const totOps = opsBuckets.reduce((s2, b) => s2 + Object.values(biayaBucket[b]).reduce((a, c) => a + c, 0), 0) || 1;
  // porsi dihitung SEKALI sebelum penyebaran (dulu dihitung ulang tiap kategori risiko → biaya terhitung dobel)
  const porsiOps = Object.fromEntries(opsBuckets.map(b => [b, Object.values(biayaBucket[b]).reduce((a, c) => a + c, 0) / totOps])) as Record<Bucket, number>;
  for (const risk of ['Rendah', 'Sedang', 'Tinggi'] as KategoriRisiko[]) {
    const man = biayaBucket.manajemen[risk];
    for (const b of opsBuckets) biayaBucket[b][risk] += man * porsiOps[b];
    biayaBucket.manajemen[risk] = 0;
  }
  // Biaya per layanan = hasil matriks kategori (tab Cost Allocation); tidak ada penyesuaian total lagi.
  const totB = (b: Bucket) => (['Rendah', 'Sedang', 'Tinggi'] as KategoriRisiko[]).reduce((a, k) => a + biayaBucket[b][k], 0);
  const totSemua = opsBuckets.reduce((a, b) => a + totB(b), 0);
  const porsiLayanan = Object.fromEntries(opsBuckets.map(b => [b, totSemua > 0 ? totB(b) / totSemua : 0])) as Record<Bucket, number>;
  // Dasar pembagian per kelompok biaya (sebelum manajemen disebar)
  const rincianAlokasi = Object.values(baris.reduce((acc, b) => {
    const r = acc[b.kelompok] ??= { kelompok: b.kelompok, total: 0, perBucket: { storage: 0, handling_in: 0, handling_out: 0, vas: 0, manajemen: 0 } as Record<Bucket, number> };
    r.total += b.biayaBulan; for (const k of BUCKETS) r.perBucket[k] += b.biayaBulan * b.alokasi[k];
    return acc;
  }, {} as Record<string, { kelompok: string; total: number; perBucket: Record<Bucket, number> }>)).filter(r => r.total > 0)
    .map(r => ({ kelompok: r.kelompok, total: bulat(r.total), perBucket: Object.fromEntries(BUCKETS.map(k => [k, bulat(r.perBucket[k])])) as Record<Bucket, number> }));
  const alokasiLayanan = { porsiLayanan, porsiManajemen: porsiOps, rincian: rincianAlokasi, matriks: matriksKategori,
    handlingSetara: setara ? { porsiIn: bulat(vIn / (vIn + vOut), 4), paletIn: bulat(vIn), paletOut: bulat(vOut) } : null };

  // ---- 11. Harga & rate card ----
  // Tarif = biaya ÷ (1 − GP) — tidak di-gross-up PPh (GP 0% → tarif = biaya per unit).
  // PPh EXCLUDE = PPh 23 ditanggung customer di luar tarif (pendapatan bersih = tarif);
  // PPh INCLUDE = PPh 23 ditanggung kita → potongan PPh mengurangi pendapatan.
  const pajak = t.pajak ?? { pph: 'exclude', ppn: 'exclude', ppnPersen: 0.11 };
  const pphRate = m.finance.pphGrossUp;
  const bulatTarif = (x: number) => roundupHarga(x, !!t.roundupTarif);   // ceklis Roundup tarif
  const g = 0;   // tarif tidak di-gross-up
  const pphPotong = pajak.pph === 'include' ? pphRate : 0;   // potongan PPh yang mengurangi pendapatan kita
  const ppn = Math.max(0, pajak.ppnPersen ?? 0.11);
  const bucketKeArus: Record<string, Arus> = { storage: 'storage', handling_in: 'inbound', handling_out: 'outbound', vas: 'vas' };
  // Layanan yang tidak dijual terpisah ("termasuk"): biayanya dipindah ke layanan yang dijual, proporsional biaya masing-masing
  const jualMode = t.layananJual ?? {};
  const RK3 = ['Rendah', 'Sedang', 'Tinggi'] as KategoriRisiko[];
  const termasuk = opsBuckets.filter(b => jualMode[b] === 'termasuk' && totB(b) > 0);
  const dijual = opsBuckets.filter(b => jualMode[b] !== 'termasuk' && totB(b) > 0);
  const layananTermasuk = termasuk.map(b => ({ bucket: b, biayaBulan: bulat(totB(b)), ke: dijual }));
  if (termasuk.length && dijual.length) {
    const totD = dijual.reduce((a2, b) => a2 + totB(b), 0);
    const porsiD = Object.fromEntries(dijual.map(b => [b, totB(b) / totD])) as Record<Bucket, number>;
    for (const b of termasuk) for (const k of RK3) { const x = biayaBucket[b][k]; for (const d of dijual) biayaBucket[d][k] += x * porsiD[d]; biayaBucket[b][k] = 0; }
  } else if (termasuk.length) flags.push({ level: 'kritis', kode: 'SEMUA_TERMASUK', pesan: 'Semua layanan ditandai "termasuk" — minimal satu layanan harus dijual agar biaya tertagih.' });
  const rateCard = opsBuckets.map(b => {
    const biaya = Object.values(biayaBucket[b]).reduce((a, c) => a + c, 0);
    const hargaDefault = (['Rendah', 'Sedang', 'Tinggi'] as KategoriRisiko[]).reduce((sum, k) => sum + biayaBucket[b][k] * (1 + m.margin[k]), 0);
    const mm = t.marginManual?.[b];
    const manual = mm != null && Number.isFinite(mm);
    // Input user = GP% atas pendapatan (bukan markup): harga = biaya ÷ (1 − GP)
    const gpIn = manual ? Math.min(0.95, Number(mm)) : 0;
    const hargaSebelumPph = manual ? biaya / (1 - gpIn) : hargaDefault;
    const harga = hargaSebelumPph / (1 - g);
    const v = volArus(bucketKeArus[b]);
    const dasarVol = volumeDasarTarif(v, t.basisTarif);
    const komitmen = dasarVol.nilai;
    if (biaya > 0 && komitmen <= 0) flags.push({ level: 'kritis', kode: 'KOMITMEN_NOL', pesan: `Biaya ${b} ada tetapi volume ${dasarVol.label} ${bucketKeArus[b]} = 0, tarif tidak bisa dihitung.` });
    // Opsi UoM tarif: volume komitmen dikonversi ke palet / case / pcs / CBM / ton (+ m² untuk storage)
    const opsiUom = opsiUomRateCard(b, v, komitmen, space.totalM2, t.konversiPalet, { ton: t.stokTon, cbm: t.stokCbm, liter: t.stokLiter }, t.uomManual?.[b], t.hariTarifHarian, dasarVol)
      .map(o => ({ ...o, tarifExcl: o.volume > 0 ? bulatTarif(harga / o.volume) : 0 }));
    // pilihan tersimpan: cocok persis, atau satuan sejenis (case = karton, ton → kg, cbm = CBM)
    const pil = t.uomRateCard?.[b];
    const kp = (x: string) => { const h = /\/hari$/i.test(x); const kl = kelasUom(x.replace(/\/hari$/i, '')); const k2 = kl; return (['palet', 'case', 'pcs', 'kg', 'ton', 'cbm', 'liter'].includes(k2) ? k2 : x.replace(/\/hari$/i, '').toLowerCase()) + (h ? '/hari' : ''); };
    const dipilih = (pil ? opsiUom.find(o => o.uom === pil) ?? opsiUom.find(o => kp(o.uom) === kp(pil)) : undefined) ?? opsiUom[0];
    const volTarif = dipilih?.volume ?? komitmen;
    const tarif = volTarif > 0 ? harga / volTarif : 0;
    const tarifExcl = bulatTarif(tarif);
    const tarifIncl = bulatTarif(tarifExcl * (1 + ppn));
    return {
      bucket: b, uom: dipilih?.uom ?? v?.uom ?? '-', uomArus: v?.uom ?? '-', opsiUom, volumeTarif: volTarif,
      volumeTetap: !!dipilih?.tetap, rasioUom: komitmen > 0 && !dipilih?.tetap ? volTarif / komitmen : 1, biayaBulan: bulat(biaya), hargaBulan: bulat(harga),
      marginEfektif: biaya > 0 ? bulat(hargaSebelumPph / biaya - 1, 4) : 0,
      marginDefault: biaya > 0 ? bulat(hargaDefault / biaya - 1, 4) : 0, marginManual: manual, hargaSebelumPph: bulat(hargaSebelumPph),
      gpPersen: hargaSebelumPph > 0 ? bulat(1 - biaya / hargaSebelumPph, 4) : 0,                       // GP% atas pendapatan (sebelum PPh)
      gpDefault: hargaDefault > 0 ? bulat(1 - biaya / hargaDefault, 4) : 0,
      volumeKomitmen: volTarif, volumeKomitmenArus: komitmen, basisVolume: dasarVol.label, biayaPerUnit: volTarif > 0 ? bulat(biaya / volTarif, 2) : 0,
      tarifPerUnit: tarifExcl,                       // tarif belum PPN (dasar pendapatan)
      tarifInclPpn: tarifIncl, ppnPerUnit: tarifIncl - tarifExcl,
      tarifQuote: pajak.ppn === 'include' ? tarifIncl : tarifExcl,   // tarif yang ditampilkan di penawaran
    };
  }).filter(rc => rc.biayaBulan > 0);

  // Total margin gabungan (tertimbang biaya) dari semua layanan
  const totBiayaRc = rateCard.reduce((s2, rc) => s2 + rc.biayaBulan, 0), totHargaRc = rateCard.reduce((s2, rc) => s2 + rc.hargaSebelumPph, 0);
  const marginTotal = { biayaBulan: bulat(totBiayaRc), hargaSebelumPph: bulat(totHargaRc), hargaBulan: bulat(rateCard.reduce((s2, rc) => s2 + rc.hargaBulan, 0)),
    margin: totBiayaRc > 0 ? bulat(totHargaRc / totBiayaRc - 1, 4) : 0,                 // markup gabungan
    gpPersen: totHargaRc > 0 ? bulat(1 - totBiayaRc / totHargaRc, 4) : 0 };              // GP% gabungan atas pendapatan

  // ---- 11b. Tarif tambahan (additional charges): tidak mengubah rate card & simulasi utama ----
  const jamOrangBln = pd?.kalender.mp.jamBulan || t.jamEfektifPerShift * 25;
  const jamAlatBln = pd?.kalender.mhe.jamBulan || jamOrangBln;
  const totalHc = manpower.reduce((a2, x) => a2 + x.headcount, 0);
  const biayaMp = baris.filter(b => b.kelompok === 'Manpower').reduce((a2, b) => a2 + b.biayaBulan, 0);
  const biayaMhe = baris.filter(b => b.kelompok === 'MHE').reduce((a2, b) => a2 + b.biayaBulan, 0);
  const unitMhe = mhe.filter(x => x.harga > 0).reduce((a2, x) => a2 + x.unit, 0);
  const tarifJamOrang = totalHc > 0 && jamOrangBln > 0 ? biayaMp / totalHc / jamOrangBln : 0;
  const tarifJamAlat = unitMhe > 0 && jamAlatBln > 0 ? biayaMhe / unitMhe / jamAlatBln : 0;
  const tarifTambahan = {
    tarifJamOrang: bulat(tarifJamOrang, 2), tarifJamAlat: bulat(tarifJamAlat, 2), jamOrangBln: bulat(jamOrangBln, 2), jamAlatBln: bulat(jamAlatBln, 2),
    items: (t.tarifTambahan ?? []).map(x => {
      let biayaPU = 0, gpDef = marginTotal.gpPersen, dasarTeks = '';
      if (x.dasar === 'turunan') {
        const rc = rateCard.find(r2 => r2.bucket === x.bucket);
        const o = rc?.opsiUom.find(o2 => o2.uom === x.uom) ?? rc?.opsiUom[0];
        biayaPU = rc && o && o.volume > 0 ? rc.biayaBulan / o.volume : 0;
        if (rc) gpDef = rc.gpPersen;
        dasarTeks = rc && o ? `biaya ${x.bucket} Rp${bulat(rc.biayaBulan).toLocaleString('en-US')} ÷ ${bulat(o.volume, 2).toLocaleString('en-US')} ${o.uom}` : 'layanan dasar tidak dijual / tidak ada';
      } else if (x.dasar === 'aktivitas') {
        const menit = Math.max(0, Number(x.menit) || 0), orang = Math.max(0, Number(x.orang ?? 1) || 0), peng = Number(x.pengali) > 0 ? Number(x.pengali) : 1;
        biayaPU = (menit / 60) * (orang * tarifJamOrang * peng + (x.alat ? tarifJamAlat : 0)) + Math.max(0, Number(x.material) || 0);
        dasarTeks = `${menit} mnt × (${orang} org × Rp${bulat(tarifJamOrang).toLocaleString('en-US')}/jam${peng !== 1 ? ` × ${peng}` : ''}${x.alat ? ` + alat Rp${bulat(tarifJamAlat).toLocaleString('en-US')}/jam` : ''}) + material Rp${(Number(x.material) || 0).toLocaleString('en-US')}`;
      } else if (x.dasar === 'tarif') { biayaPU = Math.max(0, Number(x.biaya) || 0); dasarTeks = 'tarif diisi manual' + (biayaPU > 0 ? '' : ' (isi biaya/unit bila ingin melihat GP)'); }
      else { biayaPU = Math.max(0, Number(x.biaya) || 0); dasarTeks = 'biaya per unit diisi manual'; }
      // Tarif diisi sendiri (dasar 'tarif', atau tarif override di dasar lain) → GP dihitung dari tarif
      const tarifManual = Math.max(0, Number(x.tarif) || 0);
      const pakaiTarif = x.dasar === 'tarif' || tarifManual > 0;
      const gpHitung = gpDef;
      const gpDefault = x.gp != null && Number.isFinite(Number(x.gp)) ? Math.min(0.95, Number(x.gp)) : gpHitung;
      const tarifDefault = biayaPU > 0 && gpDefault < 1 ? bulatTarif(biayaPU / (1 - gpDefault) / (1 - g)) : 0;
      const gp = pakaiTarif ? (tarifManual > 0 && biayaPU > 0 ? 1 - biayaPU / (tarifManual * (1 - g)) : 0) : gpDefault;
      const hsp = pakaiTarif ? tarifManual * (1 - g) : gp < 1 ? biayaPU / (1 - gp) : 0;
      const tarifX = pakaiTarif ? tarifManual : tarifDefault;
      const tarifI = bulatTarif(tarifX * (1 + ppn));
      const vol = Math.max(0, Number(x.volumeBulan) || 0);
      const pend = tarifX * vol * (1 - pphPotong), bya = biayaPU * vol;
      return { ...x, biayaPerUnit: bulat(biayaPU, 2), gpDipakai: bulat(gp, 4), gpManual: x.gp != null || pakaiTarif, tarifDiubah: pakaiTarif, tarifDefault, dasarTeks, tarifPerUnit: tarifX, tarifInclPpn: tarifI, ppnPerUnit: tarifI - tarifX,
        tarifQuote: pajak.ppn === 'include' ? tarifI : tarifX, pendapatanBulan: bulat(pend), biayaBulan: bulat(bya), gpBulan: bulat(pend - bya) };
    }),
  };

  // Tarif storage alternatif (per m², ton, CBM, liter) dari harga storage yang sama
  const st = rateCard.find(rc => rc.bucket === 'storage');
  const storageAlternatif = st ? [
    { uom: 'palet posisi', tarif: st.tarifPerUnit },
    { uom: 'm²', tarif: bulatTarif(st.hargaBulan / Math.max(1, space.totalM2)) },
    ...(t.stokTon ? [{ uom: 'kg', tarif: bulatTarif(st.hargaBulan / (t.stokTon * 1000)) }] : []),
    ...(t.stokCbm ? [{ uom: 'CBM', tarif: bulatTarif(st.hargaBulan / t.stokCbm) }] : []),
    ...(t.stokLiter ? [{ uom: 'liter', tarif: bulatTarif(st.hargaBulan / t.stokLiter) }] : []),
  ] : [];

  // ---- 12. Ringkasan & simulasi ----
  const totalBiaya = baris.reduce((sum, b) => sum + b.biayaBulan, 0);
  const pendapatan = (skenario: 'komitmenBulan' | 'rataRataBulan' | 'peakBulan' | 'minBulan') => rateCard.reduce((sum, rc) => {
    const v = volArus(bucketKeArus[rc.bucket]);
    // Volume dalam UoM tarif: proporsional terhadap volume arus (palet→case/pcs/CBM/ton), kecuali basis tetap (m², stok rata-rata)
    const q = !v ? 0 : skenario === 'minBulan' ? volumeDasarTarif(v, { pakaiMgv: false, basis: 'min' }).nilai : v[skenario];
    const vol = rc.volumeTetap ? rc.volumeTarif : q * rc.rasioUom;
    return sum + rc.tarifPerUnit * vol;
  }, 0);
  const simulasi = (['komitmenBulan', 'minBulan', 'rataRataBulan', 'peakBulan'] as const).map(sk => {
    const rev = pendapatan(sk) * (1 - pphPotong);       // pendapatan bersih: PPh include → dikurangi PPh 23; exclude → ditanggung customer di luar tarif
    return { skenario: sk === 'komitmenBulan' ? 'Volume komitmen' : sk === 'minBulan' ? 'Volume min' : sk === 'rataRataBulan' ? 'Volume rata-rata' : 'Volume peak',
      pendapatanBulan: bulat(rev), invoiceInclPpn: bulat(pendapatan(sk) * (1 + ppn)), ppnBulan: bulat(pendapatan(sk) * ppn), biayaBulan: bulat(totalBiaya), gp: bulat(rev - totalBiaya), gpPersen: rev > 0 ? bulat((rev - totalBiaya) / rev, 4) : 0 };
  });
  const gpKomitmen = simulasi[0].gpPersen;
  if (gpKomitmen < m.finance.gpMinimum)
    flags.push({ level: 'kritis', kode: 'GP_RENDAH', pesan: `GP pada volume komitmen ${(gpKomitmen * 100).toFixed(1)}% di bawah batas ${(m.finance.gpMinimum * 100).toFixed(1)}%.` });
  if (m.statusUpah.startsWith('Asumsi'))
    flags.push({ level: 'peringatan', kode: 'UMK_ASUMSI', pesan: `UMK ${t.kabKota} masih asumsi = UMP; verifikasi ke SK sebelum quotation final.` });
  for (const item of m.hargaKedaluwarsa ?? [])
    flags.push({ level: 'peringatan', kode: 'HARGA_KEDALUWARSA', pesan: `Harga "${item}" sudah lewat masa berlaku.` });

  // Opex vs capex vs interest cost
  for (const b of baris) {
    b.jenis = b.kelompok === 'Interest cost' || b.kelompok === 'Finance' ? 'interest' : nilaiModal.has(b.deskripsi) ? 'capex' : 'opex';
    if (b.jenis === 'capex') b.nilaiInvestasi = bulat(nilaiModal.get(b.deskripsi)!);
  }
  const perJenis = { opex: 0, capex: 0, interest: 0 };
  for (const b of baris) perJenis[b.jenis!] = bulat(perJenis[b.jenis!] + b.biayaBulan);
  const perKelompok: Record<string, number> = {};
  for (const b of baris) perKelompok[b.kelompok] = bulat((perKelompok[b.kelompok] ?? 0) + b.biayaBulan);

  return {
    kalender: { ...kal, hariOperasionalBulan: bulat(kal.hariOperasionalBulan, 2), faktorPengganti: bulat(kal.faktorPengganti, 4) },
    processDesign: pd,
    volume, space, aktivitas: aktivitasHasil, manpower: payroll, eskalasiManpower, paramBiayaMp: paramMp, mhe,
    totalHeadcount: payroll.reduce((sum, p) => sum + p.headcount, 0),
    sumberPinjaman, interestCost, perJenis,
    biaya: baris, perKelompok, totalBiayaBulan: bulat(totalBiaya), investasi: bulat(investasi),
    biayaPerBucket: biayaBucket, alokasiLayanan, layananTermasuk, rateCard, tarifTambahan, marginTotal, pajak: { ...pajak, pphPersen: pphRate }, roundupTarif: !!t.roundupTarif, storageAlternatif, simulasi,
    redFlags: flags,
  };
}

export type HasilTender = ReturnType<typeof hitungTender>;

/** Biaya 1 orang per bulan dari UMK × faktor jabatan + BPJS + THR + pesangon + tunjangan (+ contingency & fee bila outsourcing). */
export function biayaPerOrangDari(m: MasterData, j: JobLevel | undefined) {
  const P = m.payroll;
  const upah = m.upahMinimum * (j?.faktorUmk ?? 1);
  const bpjsTk = upah * (P.bpjsJht + P.bpjsJkk + P.bpjsJkm) + Math.min(upah, P.batasUpahJp) * P.bpjsJp;
  const bpjsKes = Math.min(upah, P.batasUpahKes) * P.bpjsKes;
  const thr = upah * P.thr;
  const pesangon = upah * P.pesangon;
  const dasar = upah + bpjsTk + bpjsKes + thr + pesangon + (j?.tunjanganBulan ?? 0);
  const contingency = j?.isOutsourcing ? dasar * P.contingencyOs : 0;
  const fee = j?.isOutsourcing ? (dasar + contingency) * P.feeOs : 0;
  return { upah, bpjsTk, bpjsKes, thr, pesangon, tunjangan: j?.tunjanganBulan ?? 0, contingency, fee, total: dasar + contingency + fee };
}

/** Opsi UoM untuk tarif layanan — volume per bulan dalam tiap UoM. */
export function opsiUomRateCard(b: string, v: { uom: string; konversi?: { uom1: string; per1: number; uom2: string; per2: number; paletIsi?: number }; muatan?: Partial<Muatan>; rincian?: string; rincianPer?: Record<KunciVolume, string>; unitAsli?: Record<KunciVolume, number> } | undefined, komitmen: number,
  luasM2: number, kp?: Partial<Muatan>, stok?: { ton?: number; cbm?: number; liter?: number }, manual?: { uom: string; volume: number }, hariTarif?: number,
  dasarVol?: { label: string; kunci: KunciVolume }) {
  const out: { uom: string; volume: number; dasar: string; tetap?: boolean }[] = [];
  const u = v?.uom ?? 'unit';
  const lb = dasarVol?.label ?? 'MGV (komitmen)', rinci = dasarVol && v?.rincianPer ? v.rincianPer[dasarVol.kunci] : v?.rincian;
  out.push({ uom: u, volume: komitmen, dasar: rinci ? `${lb}: ${rinci} = ${komitmen.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${u}` : `volume ${lb} ${komitmen.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${u}` });
  // baris gabungan: tarif per unit asli (karton / pail / drum dijumlah apa adanya)
  if (v?.unitAsli && dasarVol) { const nu = v.unitAsli[dasarVol.kunci]; if (nu > 0) out.push({ uom: 'unit (campuran)', volume: nu, dasar: `${lb}: ${rinci} = ${nu.toLocaleString('en-US')} unit` }); }
  const k = v?.konversi;
  if (k && k.per1 > 0 && k.uom1) out.push({ uom: k.uom1, volume: komitmen * k.per1, dasar: `${u} × ${k.per1} ${k.uom1}` });
  if (k && k.per1 > 0 && k.per2 > 0 && k.uom2 && kelasUom(u) === 'palet') out.push({ uom: k.uom2, volume: komitmen * k.per1 * k.per2, dasar: `${u} × ${k.per1} × ${k.per2} ${k.uom2}` });
  // konversi terpadu: palet ⇄ case ⇄ pcs ⇄ CBM ⇄ kg ⇄ liter (parameter muatan & isi per palet di tab Volume)
  const ur = v ? uraiUom(v, komitmen, kp ?? v.muatan) : null;
  const f = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const tambah = (uom: string, vol: number | null | undefined, dasar: string) => { if (vol != null && vol > 0) out.push({ uom, volume: vol, dasar }); };
  if (b === 'storage') {
    if (luasM2 > 0) out.push({ uom: 'm²', volume: luasM2, dasar: 'luas gudang (m²)', tetap: true });
    if (stok?.cbm) out.push({ uom: 'CBM', volume: stok.cbm, dasar: 'stok rata-rata (CBM)', tetap: true });
    if (stok?.ton) out.push({ uom: 'kg', volume: stok.ton * 1000, dasar: 'stok rata-rata (kg)', tetap: true });
    if (stok?.liter) out.push({ uom: 'liter', volume: stok.liter, dasar: 'stok rata-rata (liter)', tetap: true });
  }
  if (ur) {
    const ket = ur.dasar.length ? ` (${ur.dasar.join('; ')})` : '';
    tambah('palet', ur.palet, `${f(komitmen)} ${u} → palet${ket}`);
    tambah('case', ur.case, `${f(komitmen)} ${u} → case${ket}`);
    tambah('pcs', ur.pcs, `${f(komitmen)} ${u} → pcs${ket}`);
    tambah('CBM', ur.cbm, `${f(komitmen)} ${u} → CBM${ket}`);
    tambah('kg', ur.kg, `${f(komitmen)} ${u} → kg${ket}`);
    tambah('liter', ur.liter, `${f(komitmen)} ${u} → liter${ket}`);
  }
  // Satuan manual (container, event, dll.): volume komitmen per bulan diisi sendiri; ikut naik-turun dengan volume skenario
  if (manual?.uom?.trim() && Number(manual.volume) > 0) out.push({ uom: manual.uom.trim(), volume: Number(manual.volume), dasar: 'volume manual per bulan (diisi)' });
  // Berat: tarif bisa per kg atau per ton
  { const kg = out.find(o => kelasUom(o.uom) === 'kg'); if (kg && !out.some(o => kelasUom(o.uom) === 'ton')) out.push({ uom: 'ton', volume: kg.volume / 1000, dasar: kg.dasar.replace(/kg/g, 'ton'), tetap: kg.tetap }); }
  const seen = new Set<string>();
  const kunci = (uom: string) => { const kl = kelasUom(uom); return ['palet', 'case', 'pcs', 'kg', 'ton', 'cbm', 'liter'].includes(kl) ? `k:${kl}` : uom.toLowerCase(); };
  const hasil = out.filter(o => { const key = kunci(o.uom); if (seen.has(key) || !(o.volume > 0)) return false; seen.add(key); return true; });
  // Storage: opsi tarif per hari (mis. per palet/hari) = volume per bulan × hari per bulan (default 30)
  if (b === 'storage') {
    const hari = hariTarifHarian(hariTarif);
    for (const o of hasil.filter(x => x.dasar !== 'volume manual per bulan (diisi)')) {
      const key = `${o.uom}/hari`.toLowerCase();
      if (!seen.has(key)) { seen.add(key); hasil.push({ uom: `${o.uom}/hari`, volume: o.volume * hari, dasar: `${o.dasar} × ${hari} hari`, tetap: o.tetap }); }
    }
  }
  return hasil;
}
/** Hari per bulan untuk tarif harian (default 30 hari kalender). */
export const hariTarifHarian = (x?: number) => (Number(x) > 0 ? Number(x) : 30);

/** Daftar standar satuan tarif untuk dropdown rate card. */
export const UOM_TARIF_STANDAR = ['palet', 'case', 'karton', 'pcs', 'm²', 'CBM', 'kg', 'ton', 'liter', 'bag', 'pack', 'roll', 'drum', 'pail', 'ibc', 'order', 'line', 'unit',
  'container', 'container 20ft', 'container 40ft', 'truk', 'trip', 'shipment', 'event'];

const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
/** Skema kenaikan mengikuti kebijakan upah: naik setiap JANUARI (UMK baru) sebesar r, bertingkat tiap tahun.
 *  Mulai kontrak 'YYYY-MM' (default Januari tahun berjalan). Indeks tahun kalender ke-k sejak mulai = (1+r)^k.
 *  Faktor = Σ (bulan × indeks) ÷ total bulan kontrak → biaya/bln rata-rata selama kontrak. */
export function hitungEskalasi(persenTahun: number, kontrakBulan: number, mulai?: string | null) {
  const r = Math.max(0, Number(persenTahun) || 0);
  const n = Math.max(1, Math.round(kontrakBulan || 1));
  const cocok = /^(\d{4})-(\d{2})/.exec(mulai ?? '');
  const y0 = cocok ? Number(cocok[1]) : new Date().getFullYear();
  const m0 = cocok ? Math.min(12, Math.max(1, Number(cocok[2]))) : 1;
  const tahun: { tahun: number; ke: number; bulan: number; indeks: number; dari: string; sampai: string }[] = [];
  for (let k = 0; k < n; k++) {
    const idx = m0 - 1 + k, th = y0 + Math.floor(idx / 12), bl = idx % 12;
    let e = tahun[tahun.length - 1];
    if (!e || e.tahun !== th) { e = { tahun: th, ke: th - y0, bulan: 0, indeks: Math.pow(1 + r, th - y0), dari: `${BLN[bl]} ${th}`, sampai: '' }; tahun.push(e); }
    e.bulan++; e.sampai = `${BLN[bl]} ${th}`;
  }
  const faktor = tahun.reduce((s, y) => s + y.bulan * y.indeks, 0) / n;
  return { persenTahun: r, kontrakBulan: n, mulai: `${y0}-${String(m0).padStart(2, '0')}`, tahun, faktor };
}
