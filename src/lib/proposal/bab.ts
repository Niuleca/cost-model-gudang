// Kerangka proposal = sheet "Proposal Content" (skor kepentingan per tahap: Pitch / Round 1 / Final).
// Skor ≥ 3 → slide dicentang otomatis untuk tahap itu.
export type Tahap = 'pitch' | 'round1' | 'final';
export const TAHAP: { v: Tahap; l: string }[] = [{ v: 'pitch', l: 'Pitch / introduction' }, { v: 'round1', l: 'Round 1' }, { v: 'final', l: 'Final round' }];

/** Slide dari template company profile (dicari lewat kata kunci judul, cadangan nomor slide). */
export interface SlideTemplate { jenis: 'template'; kunci: string[]; no: number }
export interface SlideBaru { jenis: 'baru'; id: string }
export interface ItemProposal { id: string; bab: number; babNama: string; nama: string; skor: [number, number, number]; slide: (SlideTemplate | SlideBaru)[]; wajib?: boolean }

const T = (no: number, ...kunci: string[]): SlideTemplate => ({ jenis: 'template', kunci, no });
const B = (id: string): SlideBaru => ({ jenis: 'baru', id });

export const ITEM_PROPOSAL: ItemProposal[] = [
  { id: 'cover', bab: 0, babNama: 'Cover', nama: 'Cover proposal (nama customer & lokasi)', skor: [5, 5, 5], slide: [T(1, 'COMPANY PROFILE', 'WE MOVE')], wajib: true },
  { id: 'exec', bab: 12, babNama: 'Executive Summary', nama: 'Executive summary — kebutuhan, solusi & angka kunci', skor: [5, 5, 5], slide: [B('exec')] },
  { id: 'global', bab: 1, babNama: 'Global/Regional Company Profile', nama: 'Global logistics leader (history, footprint, customer)', skor: [4, 3, 2], slide: [T(11, 'Global Logistics Leader')] },
  { id: 'indo-platform', bab: 2, babNama: 'Indonesia Overview', nama: 'Operating platform & network Indonesia', skor: [5, 5, 2], slide: [T(2, 'Operating Platform'), T(3, 'Nationwide Network')] },
  { id: 'indo-angka', bab: 2, babNama: 'Indonesia Overview', nama: 'Indonesia in numbers & fasilitas (CDC Cibitung/Cikarang)', skor: [5, 5, 2], slide: [T(4, 'in Numbers'), T(5, 'Built for Scale'), T(6, 'Main Distribution Centers')] },
  { id: 'indo-customer', bab: 2, babNama: 'Indonesia Overview', nama: 'Industry verticals, customer list & lokasi', skor: [5, 5, 2], slide: [T(7, 'Industry Verticals'), T(10, 'Customers & Certifications'), T(13, 'Offices & Warehouses')] },
  { id: 'req-umum', bab: 3, babNama: 'Customer Requirement', nama: 'General requirement & specific solution', skor: [4, 5, 2], slide: [B('req-umum')] },
  { id: 'req-vol', bab: 3, babNama: 'Customer Requirement', nama: 'Inventory / storage & handling throughput', skor: [3, 5, 2], slide: [B('req-vol')] },
  { id: 'sol-wh', bab: 4, babNama: 'Solution', nama: 'Warehouse: lokasi & spesifikasi gedung', skor: [4, 4, 3], slide: [B('sol-wh')] },
  { id: 'sol-layout', bab: 4, babNama: 'Solution', nama: 'Layout design & komposisi luas', skor: [2, 4, 3], slide: [B('sol-layout')] },
  { id: 'sol-labor', bab: 4, babNama: 'Solution', nama: 'Labor & working hours + organization chart', skor: [2, 4, 3], slide: [B('sol-labor')] },
  { id: 'sol-mhe', bab: 4, babNama: 'Solution', nama: 'MHE & IT device', skor: [2, 4, 3], slide: [B('sol-mhe')] },
  { id: 'kom', bab: 5, babNama: 'Commercial', nama: 'Term, rate card & charging mechanism', skor: [3, 4, 5], slide: [B('kom')] },
  { id: 'it', bab: 6, babNama: 'IT Capability', nama: 'WMS & TMS', skor: [4, 5, 4], slide: [T(9, 'Integrated IT Systems', 'WMS & TMS')] },
  { id: 'qhse', bab: 7, babNama: 'Quality & HSE Policy', nama: 'QHSE competency', skor: [2, 3, 4], slide: [T(8, 'QHSE')] },
  { id: 'impl', bab: 8, babNama: 'Project Implementation', nama: 'Methodology (Define to Deploy) + timeline go-live', skor: [2, 3, 5], slide: [T(12, 'Define to Deploy'), B('impl')] },
  { id: 'case', bab: 9, babNama: 'Case Study', nama: 'Case study (template untuk diisi)', skor: [2, 2, 5], slide: [B('case')] },
  { id: 'akun', bab: 10, babNama: 'Account Management / Relationship', nama: 'Governance & post-implementation relationship', skor: [2, 2, 5], slide: [B('akun')] },
  { id: 'why', bab: 11, babNama: 'WHY you?', nama: 'Why LX Pantos (6 poin)', skor: [2, 3, 5], slide: [B('why')] },
  { id: 'tutup', bab: 13, babNama: 'Penutup', nama: 'Thank you', skor: [5, 5, 5], slide: [T(14, 'Thank You')], wajib: true },
];

export const idxTahap = (t: Tahap) => (t === 'pitch' ? 0 : t === 'round1' ? 1 : 2);
export const pilihanAwal = (t: Tahap) => Object.fromEntries(ITEM_PROPOSAL.map(i => [i.id, !!i.wajib || i.skor[idxTahap(t)] >= 3])) as Record<string, boolean>;
