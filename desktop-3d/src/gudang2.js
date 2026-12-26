// Perintah bilah GUDANG: bangunan, atap, lantai, dinding, mezzanine, office, dock, ramp,
// penanda lantai, dan wizard layout.
import * as THREE from 'three';
import { showDialog } from './dialog.js';
import { buatLantai, buatDinding, buatAtap, buatMezzanine, buatOffice, posisiMeja, buatDock, buatRamp, buatArea, buatGang, buatJalur, buatArsir, fmt } from './bangunan.js';
import { buildBarang } from './katalog.js';
import { buildRack, RACK_DEFAULTS, hitungLevel, isiPalet } from './rack.js';
import { tataRak, TATA_DEFAULTS, matriksKotak } from './tata.js';
import { spekRak } from './gudang.js';
import { buildTulisan, ukuranTulisan } from './tulisan.js';

const T = (x, y, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
const Rz = (a) => new THREE.Matrix4().makeRotationZ(a);
const di = (x, y, a = 0, z = 0) => T(x, y, z).multiply(Rz(a));
const ukuran = (key, label, value, min, max) => ({ key, label, type: 'number', value, satuan: 'm', min, max });
const centang = (key, label, value = true) => ({ key, label, type: 'checkbox', value });
const pilih = (key, label, value, opsi) => ({ key, label, type: 'select', value, options: opsi.map(([v, l]) => ({ value: v, label: l })) });
const WARNA_AREA = [['biru', 'Biru'], ['merah', 'Merah'], ['oranye', 'Oranye'], ['kuning', 'Kuning'], ['hijau', 'Hijau'], ['putih', 'Putih']];
const DINDING = [['dinding-panel', 'Panel metal'], ['beton', 'Beton'], ['bata', 'Bata'], ['putih', 'Putih (gipsum)']];

export const GUDANG2 = {
  // dialog yang mengingat isian terakhir
  async isian(kunci, title, fields, note, live) {
    this.ingatan ||= {};
    const lama = this.ingatan[kunci] || {};
    const r = await showDialog({ title, note, live, ok: 'Buat', fields: fields.map((f) => (f.key && lama[f.key] !== undefined ? { ...f, value: lama[f.key] } : f)) });
    if (r) this.ingatan[kunci] = r;
    return r;
  },

  // pasang beberapa benda sekaligus sebagai satu langkah urungkan. items: {model, meta, nama, matrix, kunci}
  pasangBenda(items, { pesan, before, kelompok = true } = {}) {
    if (this.ctx) this.exitEdit(false);
    before ||= this.root.snapshot();
    const cache = new Map();
    const kel = kelompok && items.length > 1 ? this.root.newId() : null;
    const ids = [];
    for (const it of items) {
      let defId = it.kunci ? cache.get(it.kunci) : null;
      if (!defId) {
        defId = this.root.addDefinition(it.nama, 'component', it.model, it.meta);
        if (it.kunci) cache.set(it.kunci, defId);
      }
      const id = this.root.addInstance(defId, it.matrix || new THREE.Matrix4());
      if (kel) this.root.instances.get(id).kel = kel;
      ids.push(id);
    }
    this.setTool('select');
    this.clearSelection(false);
    ids.forEach((id) => this.sel.instances.add(id));
    this.commit(before);
    if (pesan) this.flash(pesan, 5000);
    return ids;
  },

  titikGudang(judul, jumlah, selesai) {
    if (this.ctx) this.exitEdit();
    this.clearSelection(false);
    this.setTool('titik');
    this.tool.start({ judul, jumlah, selesai });
  },

  // ---------- bangunan ----------
  buatBangunan() {
    this.pilihArea('Bangunan gudang', (a) => this.bangunanDi(a));
  },
  async bangunanDi(area) {
    const P = area.x1 - area.x0;
    const L = area.y1 - area.y0;
    const r = await this.isian('bangunan', 'Bangunan Gudang', [
      ukuran('tinggi', 'Tinggi dinding', 9, 2, 30),
      ukuran('tebal', 'Tebal dinding', 0.2, 0.05, 1),
      centang('dinding', 'Buat dinding'),
      centang('lantai', 'Buat lantai epoksi'),
      ukuran('jarakKolom', 'Jarak kolom sepanjang dinding (0 = tanpa kolom)', 6, 0, 30),
      ukuran('kolom', 'Ukuran kolom', 0.3, 0.1, 1.5),
    ], `Area ${fmt(P)} × ${fmt(L)} m (ukuran sisi luar).`);
    if (!r) return;
    this.pasangBenda(this.isiBangunan(area, r), { pesan: `Bangunan ${fmt(P)} × ${fmt(L)} m dibuat. Satu grup: klik 2x untuk memilih satu dinding.` });
  },
  isiBangunan(area, r) {
    const P = area.x1 - area.x0;
    const L = area.y1 - area.y0;
    const t = r.tebal;
    const items = [];
    if (r.lantai) items.push({ ...buatLantai({ panjang: P, lebar: L }), matrix: T(area.x0, area.y0) });
    if (r.dinding) {
      const sisi = [
        [P, di(area.x0, area.y0 + t / 2)],
        [P, di(area.x0, area.y1 - t / 2)],
        [L - 2 * t, di(area.x0 + t / 2, area.y0 + t, Math.PI / 2)],
        [L - 2 * t, di(area.x1 - t / 2, area.y0 + t, Math.PI / 2)],
      ];
      for (const [panjang, matrix] of sisi) items.push({ ...buatDinding({ panjang, tinggi: r.tinggi, tebal: t }), matrix });
    }
    if (r.jarakKolom > 0) {
      const k = r.kolom;
      const kolom = buildBarang('pilar-hbeam', { ukuran: [k, k, r.tinggi] });
      const masuk = (r.dinding ? t : 0) + k / 2;
      const titik = new Map();
      const tambah = (x, y) => titik.set(`${x.toFixed(2)}|${y.toFixed(2)}`, [x, y]);
      const bagi = (a, b) => {
        const n = Math.max(1, Math.round((b - a) / r.jarakKolom));
        return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
      };
      for (const x of bagi(area.x0 + masuk, area.x1 - masuk)) {
        tambah(x, area.y0 + masuk);
        tambah(x, area.y1 - masuk);
      }
      for (const y of bagi(area.y0 + masuk, area.y1 - masuk)) {
        tambah(area.x0 + masuk, y);
        tambah(area.x1 - masuk, y);
      }
      for (const [x, y] of titik.values()) items.push({ ...kolom, kunci: 'kolom', matrix: T(x, y) });
    }
    return items;
  },

  buatAtapArea() {
    this.pilihArea('Atap gudang', async (a) => {
      const r = await this.isian('atap', 'Atap Pelana + Rangka', [
        ukuran('talang', 'Tinggi talang (bawah rangka)', 9, 2, 40),
        { key: 'kemiringan', label: 'Kemiringan atap (derajat)', type: 'number', value: 10, min: 1, max: 45 },
        ukuran('jarakKuda', 'Jarak antar kuda-kuda', 6, 2, 15),
        pilih('arah', 'Arah bubungan', 'X', [['X', 'Sejajar sumbu X (merah)'], ['Y', 'Sejajar sumbu Y (hijau)']]),
        centang('penutup', 'Penutup atap tembus pandang (rangka tetap terlihat)'),
      ]);
      if (!r) return;
      this.pasangBenda([this.isiAtap(a, r)], { pesan: 'Atap dibuat. Sembunyikan lewat panel Lapisan atau Ctrl+H.' });
    });
  },
  isiAtap(a, r) {
    const P = a.x1 - a.x0;
    const L = a.y1 - a.y0;
    const X = r.arah !== 'Y';
    return { ...buatAtap({ ...r, panjang: X ? P : L, lebar: X ? L : P }), matrix: X ? T(a.x0, a.y0) : di(a.x1, a.y0, Math.PI / 2) };
  },

  buatLantaiArea() {
    this.pilihArea('Lantai', async (a) => {
      const r = await this.isian('lantai', 'Lantai', [
        pilih('mat', 'Material', 'lantai-epoksi-abu', [['lantai-epoksi-abu', 'Epoksi abu'], ['lantai-epoksi', 'Epoksi hijau'], ['beton', 'Beton'], ['keramik', 'Keramik'], ['aspal', 'Aspal (halaman)']]),
        ukuran('tebal', 'Tebal', 0.15, 0.01, 2),
      ]);
      if (!r) return;
      this.pasangBenda([{ ...buatLantai({ panjang: a.x1 - a.x0, lebar: a.y1 - a.y0, ...r }), matrix: T(a.x0, a.y0) }], { pesan: 'Lantai dibuat' });
    });
  },

  buatDindingGaris() {
    this.titikGudang('Dinding', 0, async (pts) => {
      const r = await this.isian('dinding', 'Dinding', [ukuran('tinggi', 'Tinggi', 8, 0.5, 30), ukuran('tebal', 'Tebal', 0.2, 0.05, 1), pilih('mat', 'Material', 'dinding-panel', DINDING)]);
      if (!r) return;
      const items = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i];
        const d = pts[i + 1].clone().sub(a);
        items.push({ ...buatDinding({ ...r, panjang: d.length() }), matrix: di(a.x, a.y, Math.atan2(d.y, d.x)) });
      }
      this.pasangBenda(items, { pesan: `${items.length} dinding dibuat` });
    });
  },

  buatMezzanineArea() {
    this.pilihArea('Mezzanine', async (a) => {
      const r = await this.isian('mezzanine', 'Mezzanine', [
        ukuran('tinggi', 'Tinggi lantai mezzanine', 4, 2, 15),
        ukuran('jarakKolom', 'Jarak kolom maksimum', 4, 1.5, 12),
        centang('pagar', 'Pagar pengaman 1,1 m'),
        centang('tangga', 'Tangga (di luar sisi depan area, naik searah sumbu merah)'),
      ]);
      if (!r) return;
      this.pasangBenda([{ ...buatMezzanine({ ...r, panjang: a.x1 - a.x0, lebar: a.y1 - a.y0 }), matrix: T(a.x0, a.y0) }], { pesan: 'Mezzanine dibuat' });
    });
  },

  buatOfficeArea() {
    this.pilihArea('Office', async (a) => {
      const r = await this.isian('office', 'Office / Kantor Gudang', [
        ukuran('tinggi', 'Tinggi dinding', 2.7, 2, 5),
        { key: 'meja', label: 'Jumlah meja kerja', type: 'number', value: 3, min: 0, max: 60, integer: true },
        pilih('hadap', 'Pintu menghadap', 'S', [['S', 'Depan (−Y)'], ['U', 'Belakang (+Y)'], ['T', 'Kanan (+X)'], ['B', 'Kiri (−X)']]),
      ]);
      if (!r) return;
      this.pasangBenda(this.isiOffice(a, r), { pesan: 'Office dibuat. Satu grup.' });
    });
  },
  isiOffice(a, r) {
    const P = a.x1 - a.x0;
    const L = a.y1 - a.y0;
    const sudut = { S: 0, T: Math.PI / 2, U: Math.PI, B: -Math.PI / 2 }[r.hadap] || 0;
    const putar = r.hadap === 'T' || r.hadap === 'B';
    const [p, l] = putar ? [L, P] : [P, L];
    const M = T((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2).multiply(Rz(sudut)).multiply(T(-p / 2, -l / 2));
    const items = [{ ...buatOffice({ panjang: p, lebar: l, tinggi: r.tinggi }), matrix: M }];
    const posisi = posisiMeja(p, l, r.meja);
    if (posisi.length) {
      const ws = buildBarang('workstation');
      for (const [x, y] of posisi) items.push({ ...ws, kunci: 'meja', matrix: M.clone().multiply(T(x, y, 0.02)) });
    }
    if (posisi.length < r.meja) this.flash(`Hanya ${posisi.length} meja yang muat`);
    return items;
  },

  buatDockGaris() {
    this.titikGudang('Loading dock: tarik garis sepanjang dinding dock', 2, async ([a, b]) => {
      const L = a.distanceTo(b);
      const r = await this.isian('dock', 'Loading Dock', [
        { key: 'jumlah', label: 'Jumlah pintu', type: 'number', value: Math.max(1, Math.floor(L / 4.5 + 0.02)), min: 1, max: 60, integer: true },
        ukuran('lebar', 'Lebar pintu', 3, 1.5, 6),
        ukuran('tinggi', 'Tinggi pintu', 3.5, 2, 6),
        centang('leveler', 'Dock leveler'),
        centang('bumper', 'Bumper karet'),
        centang('kanopi', 'Kanopi'),
        pilih('luar', 'Sisi luar gedung (dilihat dari titik awal ke akhir)', 'kanan', [['kanan', 'Kanan garis'], ['kiri', 'Kiri garis']]),
      ], `Garis dock ${fmt(L)} m. Pintu dibagi rata; dinding di garis itu otomatis dilubangi.`);
      if (!r) return;
      this.pasangDock(a, b, r);
    });
  },
  pasangDock(a, b, r) {
    const L = a.distanceTo(b);
    const d = b.clone().sub(a).normalize();
    const sudut = Math.atan2(d.y, d.x) + (r.luar === 'kiri' ? 0 : Math.PI);
    const pintu = buatDock(r);
    const tengah = Array.from({ length: r.jumlah }, (_, i) => a.clone().addScaledVector(d, ((i + 0.5) / r.jumlah) * L));
    const before = this.root.snapshot();
    const dilubangi = this.lubangiDinding(tengah, r);
    this.pasangBenda(tengah.map((c) => ({ ...pintu, kunci: 'dock', matrix: di(c.x, c.y, sudut) })), { before, pesan: `${r.jumlah} loading dock dibuat${dilubangi ? `, ${dilubangi} dinding dilubangi` : ''}${L / r.jumlah < r.lebar + 0.5 ? '. Perhatian: jarak antar pintu sangat rapat' : ''}` });
  },
  // lubangi dinding (komponen dinding) yang dilewati titik-titik pintu
  lubangiDinding(titik, r) {
    let n = 0;
    for (const inst of this.root.instances.values()) {
      const meta = this.root.defs.get(inst.defId)?.meta;
      if (meta?.jenis !== 'dinding') continue;
      const inv = new THREE.Matrix4().fromArray(inst.m).invert();
      const baru = [];
      for (const c of titik) {
        const q = c.clone().applyMatrix4(inv);
        if (Math.abs(q.y) > 0.45 || q.x < 0 || q.x > meta.panjang) continue;
        baru.push({ dari: q.x - r.lebar / 2, lebar: r.lebar, tinggi: r.tinggi, ambang: 0 });
      }
      if (!baru.length) continue;
      const d = buatDinding({ ...meta, bukaan: [...(meta.bukaan || []), ...baru] });
      const lama = inst.defId;
      inst.defId = this.root.addDefinition(d.nama, 'component', d.model, d.meta);
      if (!this.root.instanceCount(lama)) this.root.defs.delete(lama);
      n++;
    }
    return n;
  },

  async buatPintu() {
    const r = await this.isian('pintu', 'Pintu', [pilih('jenis', 'Jenis pintu', 'pintu', [['pintu', 'Pintu biasa'], ['pintu-darurat', 'Pintu darurat'], ['gate-gudang', 'Gate gudang (pintu besar)'], ['jendela', 'Jendela']])], 'Klik di dinding / lantai untuk menaruh. Tab = putar 90°. Ukurannya bisa diubah lewat klik 2x.');
    if (r) this.taruhBarang(r.jenis, true);
  },

  buatRampGaris() {
    this.titikGudang('Ramp: klik kaki ramp lalu puncaknya', 2, async ([a, b]) => {
      const L = a.distanceTo(b);
      const r = await this.isian('ramp', 'Ramp', [ukuran('lebar', 'Lebar', 2, 0.5, 20), ukuran('naik', 'Beda tinggi', 1, 0.05, 6)], `Panjang mendatar ${fmt(L)} m. Kemiringan yang nyaman untuk forklift paling curam 1:8.`, (v) => `Kemiringan <b>1:${fmt(L / v.naik)}</b>${v.naik / L > 0.125 + 1e-9 ? ' <span class="warn">lebih curam dari 1:8</span>' : ''}`);
      if (!r) return;
      const d = b.clone().sub(a);
      this.pasangBenda([{ ...buatRamp({ ...r, panjang: L }), matrix: di(a.x, a.y, Math.atan2(d.y, d.x)) }], { pesan: r.naik / L > 0.125 + 1e-9 ? `Ramp dibuat, tetapi kemiringan 1:${fmt(L / r.naik)} lebih curam dari 1:8` : 'Ramp dibuat' });
    });
  },

  // ---------- penanda lantai ----------
  buatAreaTanda() {
    this.pilihArea('Area', async (a) => {
      const r = await this.isian('area', 'Area Segregasi', [
        { key: 'nama', label: 'Nama area', type: 'text', value: 'STAGING' },
        pilih('warna', 'Warna garis', 'biru', WARNA_AREA),
        centang('tulisan', 'Tulisan nama + luas di lantai'),
      ]);
      if (!r) return;
      this.pasangBenda(this.isiAreaTanda(a, r), { pesan: `Area ${r.nama}: ${fmt((a.x1 - a.x0) * (a.y1 - a.y0))} m²` });
    });
  },
  isiAreaTanda(a, r) {
    const P = a.x1 - a.x0;
    const L = a.y1 - a.y0;
    const nama = String(r.nama || 'Area').trim() || 'Area';
    const items = [{ ...buatArea({ panjang: P, lebar: L, nama, warna: r.warna }), matrix: T(a.x0, a.y0) }];
    if (r.tulisan !== false) {
      const teks = `${nama}\n${fmt(P * L)} m²`;
      const lebar1 = ukuranTulisan({ teks, tinggi: 1 }).lebar;
      const tinggi = Math.max(0.15, Math.min(1.2, (P * 0.8) / lebar1, L / 4));
      const t = buildTulisan({ teks, tinggi: +tinggi.toFixed(2), tebal: 0, posisi: 'lantai', rata: 'tengah', warna: '#2b3036' });
      items.push({ ...t, matrix: T((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2) });
    }
    return items;
  },

  buatGangGaris() {
    this.titikGudang('Marka gang: klik awal dan akhir sumbu tengah gang', 2, async (pts) => {
      const r = await this.isian('gang', 'Marka Gang', [ukuran('lebar', 'Lebar gang', 3.3, 0.8, 10)], 'Gang forklift / reach truck tidak boleh kurang dari 3,3 m.');
      if (!r) return;
      this.pasangBenda([buatGang(pts, r)], { pesan: r.lebar < 3.3 - 1e-6 ? `Perhatian: gang ${fmt(r.lebar)} m, kurang dari 3,3 m` : `Marka gang ${fmt(r.lebar)} m dibuat` });
    });
  },

  buatJalurGaris() {
    this.titikGudang('Jalur pejalan kaki', 0, async (pts) => {
      const r = await this.isian('jalur', 'Jalur Pejalan Kaki', [ukuran('lebar', 'Lebar jalur', 1.2, 0.6, 5)]);
      if (!r) return;
      this.pasangBenda([buatJalur(pts, r)], { pesan: 'Jalur pejalan kaki dibuat' });
    });
  },

  buatArsirArea() {
    this.pilihArea('Area arsir', async (a) => {
      const r = await this.isian('arsir', 'Area Arsir (dilarang menaruh barang)', [ukuran('jarak', 'Jarak antar arsir', 0.6, 0.2, 5), ukuran('garis', 'Lebar arsir', 0.15, 0.03, 1), pilih('warna', 'Warna', 'kuning', WARNA_AREA)]);
      if (!r) return;
      this.pasangBenda([{ ...buatArsir({ ...r, warna: r.warna === 'kuning' ? 'marka-kuning' : r.warna, panjang: a.x1 - a.x0, lebar: a.y1 - a.y0 }), matrix: T(a.x0, a.y0) }], { pesan: 'Area arsir dibuat' });
    });
  },

  // ---------- wizard: satu gudang lengkap dari beberapa angka ----------
  async wizardLayout() {
    if (this.ctx) this.exitEdit();
    this.tool.cancel();
    const r = await this.isian('wizard', 'Wizard Layout Gudang', [
      { type: 'section', label: 'Gedung' },
      ukuran('panjang', 'Panjang (sumbu merah)', 60, 10, 500),
      ukuran('lebar', 'Lebar (sumbu hijau), sisi dock di depan', 40, 10, 500),
      ukuran('talang', 'Tinggi talang / bawah rangka atap', 12, 4, 40),
      { key: 'dock', label: 'Jumlah loading dock', type: 'number', value: 4, min: 0, max: 40, integer: true },
      ukuran('staging', 'Kedalaman area staging di depan dock', 12, 3, 60),
      centang('atap', 'Pasang atap + rangka'),
      centang('office', 'Office 6 × 4 m di pojok depan kanan'),
      { type: 'section', label: 'Rak' },
      ukuran('gang', 'Lebar gang', 3.3, 3.3, 10),
      ukuran('celah', 'Row spacer', 0.3, 0.1, 3),
      ukuran('tinggiBarang', 'Tinggi barang di atas palet', RACK_DEFAULTS.tinggiBarang, 0.2, 3),
      ukuran('tebalPalet', 'Tebal palet', RACK_DEFAULTS.tebalPalet, 0.05, 0.4),
      ukuran('maksReach', 'Jangkauan reach truck (lantai ke palet teratas)', 11, 3, 16),
    ], 'Hasilnya bisa diubah lagi satu per satu. Model yang ada tidak dihapus.', (v) => {
      const k = this.rakWizard(v);
      return `Rak: <b>${k.level}</b> level balok + lantai · palet teratas ${fmt(k.permukaan)} m · barang teratas ${fmt(k.puncak)} m (atap ${fmt(v.talang)} m)`;
    });
    if (!r) return;
    const hasil = this.isiWizard(r);
    this.pasangBenda(hasil.items, { kelompok: false, pesan: `Layout dibuat: ${hasil.rak} rak, ${hasil.pp.toLocaleString('id-ID')} posisi palet = ${hasil.cbm.toLocaleString('id-ID', { maximumFractionDigits: 0 })} CBM` });
    this.clearSelection();
    this.setView('iso');
    this.zoomAll();
  },
  // jumlah level yang masih memenuhi reach truck dan jarak 1,2 m ke atap
  rakWizard(v) {
    const dasar = { ...RACK_DEFAULTS, tinggiBarang: v.tinggiBarang, tebalPalet: v.tebalPalet, level: 0, tinggiMaks: Math.max(0.5, v.talang - 0.1 - 1.2), paletPerBay: 2 };
    const semua = hitungLevel(dasar).elevasi.filter((z) => z + dasar.tebalPalet <= v.maksReach + 1e-6);
    const level = semua.length;
    const atas = level ? semua[level - 1] : 0;
    return { spek: { ...dasar, level: Math.max(1, level), tinggiMaks: 0 }, level, permukaan: atas + dasar.tebalPalet, puncak: atas + dasar.tebalPalet + dasar.tinggiBarang };
  },
  isiWizard(r) {
    const area = { x0: 0, y0: 0, x1: r.panjang, y1: r.lebar };
    const t = 0.2;
    const items = this.isiBangunan(area, { tinggi: r.talang, tebal: t, dinding: true, lantai: true, jarakKolom: 6, kolom: 0.3 });
    if (r.atap) items.push(this.isiAtap(area, { talang: r.talang, kemiringan: 8, jarakKuda: 6, arah: 'X', penutup: true }));
    if (r.dock) {
      const dock = { lebar: 3, tinggi: 3.5, leveler: true, kanopi: true, bumper: true };
      const lebarDock = r.office ? r.panjang - 8 : r.panjang;
      const pintu = buatDock(dock);
      const titik = [];
      for (let i = 0; i < r.dock; i++) {
        const x = ((i + 0.5) / r.dock) * lebarDock;
        titik.push(x);
        items.push({ ...pintu, kunci: 'dock', matrix: di(x, t / 2, Math.PI) });
      }
      const depan = items.find((it) => it.meta.jenis === 'dinding');
      Object.assign(depan, buatDinding({ ...depan.meta, bukaan: titik.map((x) => ({ dari: x - dock.lebar / 2, lebar: dock.lebar, tinggi: dock.tinggi, ambang: 0 })) }));
    }
    if (r.office) items.push(...this.isiOffice({ x0: r.panjang - 6.6, y0: 0.6, x1: r.panjang - 0.6, y1: 4.6 }, { tinggi: 2.7, meja: 3, hadap: 'B' }));
    const staging = { x0: 1, y0: t + 2.2, x1: r.office ? r.panjang - 7.5 : r.panjang - 1, y1: r.staging - 0.5 };
    if (staging.y1 - staging.y0 > 2 && staging.x1 - staging.x0 > 4) items.push(...this.isiAreaTanda(staging, { nama: 'STAGING', warna: 'biru' }));
    const k = this.rakWizard(r);
    const halangan = items.filter((it) => it.meta.jenis === 'barang' && it.kunci === 'kolom').map((it) => {
      const e = it.matrix.elements;
      return { x0: e[12] - 0.15, y0: e[13] - 0.15, x1: e[12] + 0.15, y1: e[13] + 0.15, kecil: true };
    });
    const areaRak = { x0: t + 0.1, y0: r.staging, x1: r.panjang - t - 0.1, y1: r.lebar - t - 0.1 };
    const opsi = { ...TATA_DEFAULTS, arah: 'Y', lorong: r.gang, celah: r.celah, jarakUjung: 0.3, jarakTepi: 0.5 };
    const tata = areaRak.y1 - areaRak.y0 > 4 && k.level ? tataRak(areaRak, spekRak(k.spek), opsi, halangan) : { rak: [], total: 0 };
    const cache = new Map();
    const ey = { x: 1, y: 0 }; // baris sejajar sumbu Y
    for (const x of tata.rak) {
      const key = `rak:${x.bay}`;
      if (!cache.has(key)) cache.set(key, buildRack({ ...k.spek, bay: x.bay }));
      items.push({ ...cache.get(key), kunci: key, matrix: new THREE.Matrix4().fromArray(matriksKotak(x, ey)) });
    }
    return { items, rak: tata.rak.length, pp: tata.total, cbm: tata.total * Math.round(isiPalet(k.spek).cbm * 100) / 100 };
  },
};
