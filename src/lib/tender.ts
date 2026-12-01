import type { VsmInput } from '@/lib/vsmSop';
import { airKeCostLines, type AirInput } from './air';
import { aktivitasDenganOrderAdmin, stokDariPalet } from '@/lib/profilVolume';
import { volumeEfektif, gabungPerArus, MUATAN_DEFAULT } from '@/lib/engine/types';
import { VSM_DEFAULT } from '@/lib/vsmDefault';
import { sesuaikanAlatRak } from '@/lib/alatRak';
import { terapkanPorsiMuat, type PorsiMuat } from '@/lib/porsiMuat';
import { PD_DEFAULT, type ProcessDesignInput } from '@/lib/engine/processDesign';
// Penghubung antara database (Supabase) dan mesin hitung.
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  TenderInput, MasterData, KategoriRisiko, VolumeInput, AktivitasInput, PeranTetap, SpaceInput, MheInput, CostLineInput, ListrikInput,
} from './engine/index.ts';
import { itKeCostLines, IT_SHEET_DEFAULT, type ItSheet } from './it.ts';

export interface TenderRow {
  id: string; kode: string | null; customer: string; industri: string | null; provinsi: string; kab_kota: string;
  alamat_lokasi: string | null; tipe_gudang: string; skema: 'Dedicated' | 'Shared';
  skenario_aset: 'Rental' | 'Own Asset' | 'Built-to-Suit'; durasi_kontrak_bulan: number; tanggal_go_live: string | null;
  jumlah_shift: number; jam_kerja_per_shift: number; jam_efektif_per_shift: number; hari_kerja_per_minggu: 5 | 6 | 7;
  payment_term_hari: number; asumsi: Asumsi; hasil: unknown; status: string; versi: number; updated_at: string;
  warehouse_id: string | null; pic: string | null; alasan_hasil: string | null; tanggal_keputusan: string | null; created_at?: string; created_by?: string | null; contoh_publik?: boolean;
}

/** Snapshot gudang terpilih (disalin dari master gudang saat dipilih, supaya tender tetap utuh walau master berubah). */
export interface GudangTerpilih {
  id: string; nama: string; alamat: string | null; kab_kota: string; provinsi: string; gmaps_url: string | null;
  luas_m2: number; harga_sewa_m2_bulan: number | null; harga_per_bulan: number | null; tinggi_bersih_m: number | null;
  jumlah_dock: number | null; jumlah_gate?: number | null; tipe: string; foto: string[]; sewaUtuh: boolean;
  daya_lantai_ton_m2?: number | null;   // daya dukung lantai gudang (ton/m²) → default cek kekuatan lantai
}

// Bagian input yang disimpan di tenders.asumsi
export interface Asumsi {
  /** Overhead (% × subtotal biaya) khusus tender ini; kosong = master Finance */
  overheadPersen?: number | null;
  air?: AirInput;                    // Utilities Management → Water
  nilaiStokRp?: number;              // nilai stok rata-rata (dasar premi asuransi)
  biayaDefaultDiisi?: boolean;       // daftar default biaya lain sudah pernah diisi otomatis
  /** Simple CM: security & cleaning sudah dipindah ke VSM (peran tetap) — jasa outsourcing di Lainnya dihapus */
  securityCleaningVsm?: boolean;
  biayaDefaultDibuang?: string[];    // kunci rekomendasi yang dihapus user (tidak ditambahkan otomatis lagi)
  /** Satuan utama Ringkasan order (tab Volume) */
  satuanUtamaOrder?: 'input' | 'palet' | 'case' | 'pcs' | 'cbm' | 'ton';
  /** Tinggi angkat maksimal forklift counterbalance (mm) — di atas ini aktivitas rak memakai reach truck */
  batasAngkatCbtMm?: number;
  porsiMuat?: Partial<PorsiMuat>;   // porsi palletize vs loose per proses
  cutiTahunanHari: number;
  faktorProduktivitas: number;
  efisiensi: number;
  spanOfControl: number;
  roleSupervisor: string;
  volumes: VolumeInput[];
  aktivitas: (AktivitasInput & { productivityId?: number })[];
  peranTetap: PeranTetap[];
  alatSupervisor?: string[];
  space: SpaceInput;
  mhe: (MheInput & { priceItemId?: number })[];
  costLines: (CostLineInput & { priceItemId?: number; seksi?: string })[];
  listrik: ListrikInput[];
  golonganListrik: string;
  tarifListrikKwh: number;
  listrikSimulasi?: TenderInput['listrikSimulasi'];
  startupAuto?: TenderInput['startupAuto'];
  marginManual?: TenderInput['marginManual'];
  alokasiKategori?: TenderInput['alokasiKategori'];
  handlingSetara?: boolean;            // tarif handling in & out setara per palet (default aktif)
  simpleCm?: boolean;                  // dibuat dari menu Simple CM Warehouse (tampilan 2 tab)
  basisTarif?: TenderInput['basisTarif'];
  opPersen?: number;
  roundupTarif?: boolean;                    // ceklis: tarif dibulatkan ke atas                         // OP (dipotong dari margin) — margin − OP = gross profit; default 8%   // dasar volume tarif: MGV atau mid / min / max
  uomManual?: TenderInput['uomManual'];
  hariTarifHarian?: number;
  layananJual?: TenderInput['layananJual'];
  tarifTambahan?: TenderInput['tarifTambahan'];
  pajak?: TenderInput['pajak'];
  kurs?: { kode: string; rupiahPer: number; tanggal?: string } | null;
  advanceSewaBulan: number;
  depositBulan: number;
  stokTon?: number; stokCbm?: number; stokLiter?: number;
  it: ItSheet;
  gudang?: GudangTerpilih | null;
  historis?: ProjectHistoris;
  metodeManpower?: 'excel' | 'shift';
  processDesign?: ProcessDesignInput;
  profilVolume?: import('@/lib/profilVolume').ProfilVolume;
  /** Master produk / SKU (tab Produk). undefined = belum pernah diisi → 1 baris otomatis dari key assumption. */
  produk?: import('@/lib/produk').ProdukTender[];
  aturanBerat?: import('@/lib/produk').AturanBerat;
  /** false = data produk tidak mengubah Volume / Parameter muatan / Space (default: ikut) */
  produkSinkron?: boolean;
  vsm?: VsmInput;                    // Landmark VSM: SOP per proses (tahap), lead time per lane, prefix WI
  biayaOrangManual?: Record<string, number>;
  rincianBiayaMp?: Record<string, import('@/lib/engine/biayaMp').InputBiayaRole>;
  paramBiayaMp?: Partial<import('@/lib/engine/biayaMp').ParamBiayaMp>;
  levelGaji?: Partial<Record<import('@/lib/engine/biayaMp').LevelJabatan, number>>;
  levelRole?: Record<string, import('@/lib/engine/biayaMp').LevelJabatan>;
  uomRateCard?: Partial<Record<import('@/lib/engine/types').Bucket, string>>;
  revisiBiaya?: Record<string, number>;
  interestCost?: import('@/lib/engine/types').InterestCost;
  eskalasiManpower?: { persenTahun: number; mulai?: string | null };
}

/** Project berjalan yang diimpor dari cost model Excel lama (tidak dihitung ulang oleh mesin hitung). */
export interface ProjectHistoris {
  sumber: { file: string; sheet: string; diimpor: string };
  ringkasan: {
    pendapatanBulan: number; biayaBulan: number; gpPersen: number; basisMargin: string;
    grandTotalCM: number; totalCostCM: number; gpGrandTotal: number;
    headcount: number | null; luasM2: number | null; posisiPalet: number | null; tipeGudang?: string;
  };
  rateCard: { bucket: string; layanan: string; uom: string; tarif: number; volumeMinimum: number | null }[];
  biayaKelompok: { kelompok: string; biayaBulan: number;
    items: { deskripsi: string; qty: number | null; uom: string | null; hargaSatuan: number | null; biayaBulan: number; catatan: string | null }[] }[];
  catatan: string;
}

export const PAJAK_DEFAULT = { pph: 'exclude' as const, ppn: 'exclude' as const, ppnPersen: 0.11 };
export const ESKALASI_DEFAULT = { persenTahun: 0.05 };
export const STARTUP_DEFAULT = { aktif: true, persenOpex: 0.5, persenManpower: 0.5 };
export const ASUMSI_DEFAULT: Asumsi = {
  cutiTahunanHari: 12, faktorProduktivitas: 0.95, efisiensi: 0.9, spanOfControl: 15, roleSupervisor: 'Operational SPV',
  volumes: [
    { arus: 'storage', uom: 'palet', rataRataBulan: 0, peakBulan: 0, komitmenBulan: 0 },
    { arus: 'inbound', uom: 'palet', rataRataBulan: 0, peakBulan: 0, komitmenBulan: 0 },
    { arus: 'outbound', uom: 'palet', rataRataBulan: 0, peakBulan: 0, komitmenBulan: 0 },
  ],
  aktivitas: VSM_DEFAULT.map(x => ({ ...x })),
  peranTetap: [],
  space: { metodeSimpan: 'spr', palletPanjangM: 1.2, palletLebarM: 1.0, levelSimpan: 4, faktorAisle: 1.0, stagingM2PerPalet: 1.8,
    sequencePerShift: 2, fasilitasM2: 60, allowancePersen: 0.1, tarifSewaM2Bulan: 0, hargaRakPerPosisi: 0, umurRakBulan: 120 },
  mhe: [], costLines: [], listrik: [],
  golonganListrik: 'B-2/TR', tarifListrikKwh: 1444.70, advanceSewaBulan: 0, depositBulan: 0,
  it: IT_SHEET_DEFAULT, gudang: null, metodeManpower: 'excel', processDesign: PD_DEFAULT,
};

/** Aktivitas yang aktif (tidak dimatikan di VSM Map) — hanya ini yang masuk perhitungan biaya. */
export const aktivitasAktif = <T extends { nonaktif?: boolean }>(xs: T[] | undefined): T[] => (xs ?? []).filter(x => !x.nonaktif);

export function keInput(t: TenderRow): TenderInput {
  const a = { ...ASUMSI_DEFAULT, ...(t.asumsi ?? {}) };
  const tahun = t.tanggal_go_live ? new Date(t.tanggal_go_live).getFullYear() : new Date().getFullYear();
  return {
    customer: t.customer, provinsi: t.provinsi, kabKota: t.kab_kota, tahun,
    durasiKontrakBulan: t.durasi_kontrak_bulan, jumlahShift: t.jumlah_shift, jamEfektifPerShift: Number(t.jam_efektif_per_shift),
    hariKerjaPerMinggu: t.hari_kerja_per_minggu, cutiTahunanHari: a.cutiTahunanHari, skenarioAset: t.skenario_aset,
    paymentTermHari: t.payment_term_hari, volumes: volumeEfektif(a.volumes, a.profilVolume?.param), aktivitas: aktivitasDenganOrderAdmin(terapkanPorsiMuat(aktivitasAktif(sesuaikanAlatRak(a.aktivitas, a.space?.excel, a.batasAngkatCbtMm) ?? a.aktivitas), a.porsiMuat), gabungPerArus(volumeEfektif(a.volumes, a.profilVolume?.param)), a.profilVolume, a.processDesign?.hariKerjaBulan ?? 25), peranTetap: a.peranTetap, alatSupervisor: a.alatSupervisor ?? [],
    spanOfControl: a.spanOfControl, roleSupervisor: a.roleSupervisor, faktorProduktivitas: a.faktorProduktivitas,
    efisiensi: a.efisiensi, mhe: a.mhe, listrik: a.listrik,
    space: a.gudang ? { ...a.space, luasTersediaM2: Number(a.gudang.luas_m2), namaGudang: a.gudang.nama,
      // tarif sewa mengikuti database gudang kecuali diubah manual
      tarifSewaM2Bulan: a.space.tarifManual ? a.space.tarifSewaM2Bulan
        : Math.round(Number(a.gudang.harga_sewa_m2_bulan ?? (a.gudang.harga_per_bulan ?? 0) / Math.max(1, Number(a.gudang.luas_m2)))),
      sewaTetapBulan: a.gudang.sewaUtuh ? Number(a.gudang.harga_per_bulan ?? (a.gudang.harga_sewa_m2_bulan ?? 0) * a.gudang.luas_m2) : undefined } : a.space,
    costLines: [...a.costLines, ...itKeCostLines(a.it ?? IT_SHEET_DEFAULT), ...airKeCostLines(a.air)],
    tarifListrikKwh: a.tarifListrikKwh, advanceSewaBulan: 0, depositBulan: 0,   // biaya modal sewa dihapus dari input
    listrikSimulasi: a.listrikSimulasi ?? null, marginManual: a.marginManual ?? {}, alokasiKategori: a.alokasiKategori, handlingSetara: a.handlingSetara, basisTarif: a.basisTarif, roundupTarif: a.roundupTarif, layananJual: a.layananJual, hariTarifHarian: a.hariTarifHarian, tarifTambahan: a.tarifTambahan, pajak: a.pajak ?? PAJAK_DEFAULT, startupAuto: a.startupAuto ?? STARTUP_DEFAULT, rincianBiayaMp: a.rincianBiayaMp ?? {}, paramBiayaMp: a.paramBiayaMp ?? {}, levelGaji: a.levelGaji ?? {}, levelRole: a.levelRole ?? {}, uomRateCard: a.uomRateCard ?? {}, uomManual: a.uomManual ?? {}, revisiBiaya: a.revisiBiaya ?? {}, interestCost: a.interestCost,
    konversiPalet: { ...MUATAN_DEFAULT, ...(a.profilVolume?.param ?? {}) }, eskalasiManpower: { ...ESKALASI_DEFAULT, ...(a.eskalasiManpower ?? {}), mulai: a.eskalasiManpower?.mulai || t.tanggal_go_live?.slice(0, 7) || null },
    ...(() => { const sp = stokDariPalet(volumeEfektif(a.volumes, a.profilVolume?.param), a.profilVolume); return sp.palet > 0
      ? { stokTon: sp.ton || undefined, stokCbm: sp.cbm || undefined, stokLiter: sp.liter || undefined }
      : { stokTon: a.stokTon, stokCbm: a.stokCbm, stokLiter: a.stokLiter }; })(),
    metodeManpower: 'excel', processDesign:   // hanya metode FTE (process design) yang dipakai
    { ...PD_DEFAULT, ...(a.processDesign ?? {}) },
  };
}

/** Ambil master data yang dibutuhkan mesin hitung untuk satu tender. */
export async function muatMaster(sb: SupabaseClient, t: TenderRow): Promise<{ master: MasterData; catatan: string[] }> {
  const tahun = t.tanggal_go_live ? new Date(t.tanggal_go_live).getFullYear() : new Date().getFullYear();
  const [upah, jab, libur, pay, fin, mar, harga, itc] = await Promise.all([
    sb.from('upah_minimum_berlaku').select('upah_berlaku, status_verifikasi, tahun').eq('provinsi', t.provinsi).eq('kab_kota', t.kab_kota).order('tahun', { ascending: false }).limit(1),
    sb.from('job_levels').select('role_name, klasifikasi, faktor_umk, tunjangan_bulan, is_outsourcing, status'),
    sb.from('holidays').select('tanggal, nama').gte('tanggal', `${tahun}-01-01`).lte('tanggal', `${tahun}-12-31`),
    sb.from('payroll_params').select('key, nilai, status'),
    sb.from('finance_params').select('key, nilai'),
    sb.from('margin_policy').select('kategori_risiko, margin'),
    sb.from('price_items_status').select('id, item, status_efektif'),
    sb.from('it_catalog').select('id, item, status, berlaku_sampai'),
  ]);
  const catatan: string[] = [];
  const u = upah.data?.[0];
  if (!u) catatan.push(`UMK ${t.kab_kota} belum ada di master data.`);
  else if (u.tahun !== tahun) catatan.push(`UMK yang dipakai tahun ${u.tahun}, go-live tahun ${tahun} — perbarui UMK.`);
  const p = Object.fromEntries((pay.data ?? []).map(r => [r.key, Number(r.nilai)]));
  const f = Object.fromEntries((fin.data ?? []).map(r => [r.key, Number(r.nilai)]));
  const draftPay = (pay.data ?? []).filter(r => r.status !== 'approved').map(r => r.key);
  if (draftPay.length) catatan.push(`Komponen OS belum di-approve: ${draftPay.join(', ')}.`);
  const roleDipakai = new Set([...(t.asumsi?.aktivitas ?? []).map(a => a.roleName), ...(t.asumsi?.peranTetap ?? []).map(r => r.roleName), t.asumsi?.roleSupervisor]);
  const jabDraft = (jab.data ?? []).filter(j => roleDipakai.has(j.role_name) && j.status !== 'approved').map(j => j.role_name);
  if (jabDraft.length) catatan.push(`Jabatan belum di-approve: ${jabDraft.join(', ')}.`);
  const itemDipakai = new Set([...(t.asumsi?.costLines ?? []).map(c => c.priceItemId), ...(t.asumsi?.mhe ?? []).map(m => m.priceItemId)].filter(Boolean));
  const hargaBermasalah = (harga.data ?? []).filter(h => itemDipakai.has(h.id) && h.status_efektif !== 'approved');
  const kedaluwarsa = hargaBermasalah.filter(h => h.status_efektif === 'expired').map(h => h.item);
  const hargaDraft = hargaBermasalah.filter(h => h.status_efektif !== 'expired').map(h => h.item);
  if (hargaDraft.length) catatan.push(`Harga belum di-approve: ${hargaDraft.join(', ')}.`);
  const itDipakai = new Set((t.asumsi?.it?.lines ?? []).map(l => l.catalogId).filter(Boolean));
  const hariIni = new Date().toISOString().slice(0, 10);
  for (const c of itc.data ?? []) {
    if (!itDipakai.has(c.id)) continue;
    if (c.berlaku_sampai && c.berlaku_sampai < hariIni) kedaluwarsa.push(`IT ${c.item}`);
    else if (c.status !== 'approved') catatan.push(`Harga IT belum di-approve: ${c.item}.`);
  }
  if (t.asumsi?.gudang && t.warehouse_id == null) catatan.push('Gudang terpilih tidak tertaut ke master gudang.');

  const margin = Object.fromEntries((mar.data ?? []).map(r => [r.kategori_risiko, Number(r.margin)])) as Record<KategoriRisiko, number>;
  return {
    catatan,
    master: {
      upahMinimum: Number(u?.upah_berlaku ?? 0),
      statusUpah: u?.status_verifikasi ?? 'Asumsi',
      jobLevels: (jab.data ?? []).map(j => ({ roleName: j.role_name, klasifikasi: j.klasifikasi, faktorUmk: Number(j.faktor_umk), tunjanganBulan: Number(j.tunjangan_bulan), isOutsourcing: j.is_outsourcing })),
      holidays: (libur.data ?? []).map(h => ({ tanggal: h.tanggal, nama: h.nama })),
      payroll: {
        bpjsJht: p.bpjs_jht ?? 0.037, bpjsJkk: p.bpjs_jkk ?? 0.0089, bpjsJkm: p.bpjs_jkm ?? 0.003, bpjsJp: p.bpjs_jp ?? 0.02, bpjsKes: p.bpjs_kes ?? 0.04,
        batasUpahJp: p.batas_upah_jp ?? 10547400, batasUpahKes: p.batas_upah_kes ?? 12000000,
        thr: p.thr ?? 1 / 12, pesangon: p.pesangon ?? 0.08, contingencyOs: p.contingency_os ?? 0.07, feeOs: p.fee_os ?? 0.05,
      },
      finance: {
        bungaModalTahun: f.bunga_modal_tahun ?? 0.1, apHari: f.ap_hari ?? 30, overheadPersen: t.asumsi?.overheadPersen != null && t.asumsi.overheadPersen >= 0 ? t.asumsi.overheadPersen : f.overhead_persen ?? 0.03,
        pphGrossUp: f.pph_grossup ?? 0.02, gpMinimum: f.gp_minimum ?? 0.08,
      },
      margin: { Rendah: margin.Rendah ?? 0.08, Sedang: margin.Sedang ?? 0.12, Tinggi: margin.Tinggi ?? 0.18 },
      hargaKedaluwarsa: kedaluwarsa,
    },
  };
}

/** Role yang dipakai tender: direct (Aktivitas), peran tetap, dan supervisor otomatis (span of control > 0). */
export function roleDipakaiTender(a: Pick<Asumsi, 'aktivitas' | 'peranTetap' | 'spanOfControl' | 'roleSupervisor'>) {
  return new Set([...(a.aktivitas ?? []).map(r => r.roleName), ...(a.peranTetap ?? []).map(r => r.roleName), ...(a.spanOfControl > 0 && a.roleSupervisor ? [a.roleSupervisor] : [])]);
}

/** Role yang dihapus dari tender (ada di `lama`, tidak ada di `baru`) ikut dibuang dari rincian biaya manpower & level jabatan,
 *  supaya tidak muncul lagi / terbawa saat role itu nanti ditambahkan kembali. */
export function bersihkanRoleTerhapus(lama: Asumsi, baru: Asumsi): Asumsi {
  const sebelum = roleDipakaiTender(lama), sesudah = roleDipakaiTender(baru);
  const hilang = [...sebelum].filter(r => !sesudah.has(r));
  if (!hilang.length) return baru;
  const buang = <V,>(o: Record<string, V> | undefined) => { if (!o || !hilang.some(r => r in o)) return o; const x = { ...o }; for (const r of hilang) delete x[r]; return x; };
  return { ...baru, rincianBiayaMp: buang(baru.rincianBiayaMp), levelRole: buang(baru.levelRole) };
}
