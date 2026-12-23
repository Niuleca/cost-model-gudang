// Fitur gudang di aplikasi: rak palet (tunggal & massal), blok tumpuk, grid kolom.
// Dipasang sebagai metode App (lihat akhir app.js).
import * as THREE from 'three';
import { JENIS_MUATAN, JENIS_PALET } from './muatan.js';
import { buildRack, buildBlockLane, buildColumn, hitungLevel, tingkatBlok, isiPalet, daftarAngka, daftarBulat, RACK_DEFAULTS, BLOK_DEFAULTS } from './rack.js';
import { tataRak, tataBlok, matriksKotak, arahDalam, TATA_DEFAULTS } from './tata.js';
import { showDialog } from './dialog.js';

const f2 = (v) => (Math.round(v * 100) / 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f3 = (v) => (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const nf = (v) => Math.round(v).toLocaleString('id-ID');

// ---------- isian ----------
function isianRak(last, { tunggal }) {
  const F = [
    { type: 'section', label: 'Ukuran rak' },
    ...(tunggal ? [{ key: 'bay', label: 'Jumlah bay', type: 'number', value: last.bay, min: 1, max: 200, integer: true }] : []),
    { key: 'panjangBay', label: 'Panjang balok per bay', type: 'number', value: last.panjangBay, satuan: 'm', min: 0.5, max: 6 },
    { key: 'kedalaman', label: 'Kedalaman rangka', type: 'number', value: last.kedalaman, satuan: 'm', min: 0.3, max: 3 },
    { key: 'paletPerBay', label: 'Palet per bay per level', type: 'number', value: last.paletPerBay, min: 1, max: 6, integer: true },
    { type: 'section', label: 'Palet & barang' },
    { key: 'paletL', label: 'Lebar palet (sepanjang balok)', type: 'number', value: last.paletL, satuan: 'm', min: 0.3, max: 3 },
    { key: 'paletP', label: 'Panjang palet (ke dalam)', type: 'number', value: last.paletP, satuan: 'm', min: 0.3, max: 3 },
    { key: 'tebalPalet', label: 'Tebal palet', type: 'number', value: last.tebalPalet, satuan: 'm', min: 0.05, max: 0.5 },
    { key: 'tinggiBarang', label: 'Tinggi barang di atas palet', type: 'number', value: last.tinggiBarang, satuan: 'm', min: 0.1, max: 5 },
    { key: 'clearance', label: 'Clearance (barang → bawah balok)', type: 'number', value: last.clearance, satuan: 'm', min: 0, max: 1 },
    { key: 'tinggiBalok', label: 'Tinggi profil balok', type: 'number', value: last.tinggiBalok, satuan: 'm', min: 0.05, max: 0.3 },
    { type: 'section', label: 'Level & tinggi' },
    { key: 'lantaiDasar', label: 'Palet juga di lantai (level dasar)', type: 'checkbox', value: last.lantaiDasar },
    { key: 'level', label: 'Jumlah level balok (0 = sebanyak muat)', type: 'number', value: last.level, min: 0, max: 30, integer: true },
    { key: 'tinggiMaks', label: 'Tinggi maks. barang teratas (0 = bebas)', type: 'number', value: last.tinggiMaks, satuan: 'm', min: 0, max: 60 },
    { key: 'level1', label: 'Atas balok pertama dari lantai (0 = otomatis)', type: 'number', value: last.level1, satuan: 'm', min: 0, max: 10 },
    { key: 'beamToBeam', label: 'Beam to beam (kosong = otomatis; "1,7;1,6" per level)', type: 'text', value: last.beamToBeam },
    { key: 'tinggiTiang', label: 'Tinggi tiang (0 = otomatis)', type: 'number', value: last.tinggiTiang, satuan: 'm', min: 0, max: 60 },
    { type: 'section', label: 'Underpass (terowongan lewat di bawah rak)' },
    ...(tunggal ? [{ key: 'underpass', label: 'Bay underpass (mis. 3 atau 3;8)', type: 'text', value: last.underpass }] : [{ key: 'underpassTiap', label: 'Satu bay underpass tiap … bay (0 = tidak ada)', type: 'number', value: last.underpassTiap, min: 0, max: 100, integer: true }]),
    { key: 'tinggiUnderpass', label: 'Tinggi bebas underpass', type: 'number', value: last.tinggiUnderpass, satuan: 'm', min: 1.8, max: 12 },
    { key: 'tampilkanPalet', label: 'Tampilkan palet & barang', type: 'checkbox', value: last.tampilkanPalet },
    { key: 'jenisMuatan', label: 'Bentuk muatan', type: 'select', value: last.jenisMuatan, options: JENIS_MUATAN },
    { key: 'jenisPalet', label: 'Jenis palet', type: 'select', value: last.jenisPalet, options: JENIS_PALET },
  ];
  return F;
}

function isianTata(last, { blok }) {
  return [
    { type: 'section', label: 'Susunan di area' },
    { key: 'arah', label: blok ? 'Lorong sejajar sumbu' : 'Baris rak sejajar sumbu', type: 'select', value: last.arah, options: [{ value: 'X', label: 'X (merah)' }, { value: 'Y', label: 'Y (hijau)' }] },
    { key: 'konfig', label: 'Konfigurasi', type: 'select', value: last.konfig, options: blok ? [{ value: 'b2b', label: 'Dua blok saling membelakangi' }, { value: 'tunggal', label: 'Satu blok per lorong' }] : [{ value: 'b2b', label: 'Back-to-back (dua baris)' }, { value: 'tunggal', label: 'Baris tunggal' }] },
    { key: 'tepiTunggal', label: blok ? 'Blok tunggal menempel di kedua tepi area' : 'Baris tunggal menempel di kedua tepi (dinding)', type: 'checkbox', value: last.tepiTunggal },
    { key: 'lorong', label: 'Lebar lorong kerja (aisle)', type: 'number', value: last.lorong, satuan: 'm', min: 0.8, max: 10 },
    { key: 'celah', label: blok ? 'Celah antar blok (belakang)' : 'Celah back-to-back (flue)', type: 'number', value: last.celah, satuan: 'm', min: 0, max: 3 },
    { key: 'jarakTepi', label: 'Jarak bebas dari tepi/dinding', type: 'number', value: last.jarakTepi, satuan: 'm', min: 0, max: 10 },
    { key: 'jarakUjung', label: blok ? 'Jarak bebas ujung lorong' : 'Jarak bebas ujung baris', type: 'number', value: last.jarakUjung, satuan: 'm', min: 0, max: 20 },
    { key: 'gangTiap', label: blok ? 'Gang potong tiap … lajur (0 = tidak ada)' : 'Gang potong tiap … bay (0 = tidak ada)', type: 'number', value: last.gangTiap, min: 0, max: 500, integer: true },
    { key: 'lebarGang', label: 'Lebar gang potong', type: 'number', value: last.lebarGang, satuan: 'm', min: 0.5, max: 10 },
    { type: 'section', label: 'Kolom / pilar & benda di area' },
    { key: 'hindari', label: 'Hindari kolom, dinding & benda di area', type: 'checkbox', value: last.hindari },
    { key: 'jarakKolom', label: 'Kelonggaran dari kolom', type: 'number', value: last.jarakKolom, satuan: 'm', min: 0, max: 2 },
    ...(blok ? [] : [{ key: 'modeKolom', label: 'Penyesuaian kolom', type: 'select', value: last.modeKolom, options: [{ value: 'otomatis', label: 'Otomatis (posisi palet terbanyak)' }, { value: 'celah', label: 'Kolom di celah back-to-back' }, { value: 'potong', label: 'Potong baris di sekitar kolom' }] }]),
  ];
}

// "1 palet = 1,30 CBM (barang 1,00 × 1,20 × 1,09 m), tinggi total 1,25 m"
export function teksIsiPalet(v) {
  const i = isiPalet(v);
  return `1 palet: <b>${f2(i.cbm)} CBM</b> (barang ${f2(i.l)} × ${f2(i.d)} × ${f3(i.t)} m) · tinggi total dengan palet <b>${f3(i.total)} m</b>`;
}

// ringkasan level rak untuk kotak info
function infoLevel(v) {
  const lv = hitungLevel(v);
  const e = lv.elevasi;
  if (!e.length) return '<span class="warn">Tidak ada level yang muat. Periksa tinggi maksimum / beam to beam.</span>';
  const tingkat = e.length + (v.lantaiDasar ? 1 : 0);
  const b2b = lv.b2b.length ? [...new Set(lv.b2b.map(f2))].join(' / ') : f2(lv.ruangLevel);
  const top = e[e.length - 1];
  let html = `Beam to beam: <b>${b2b} m</b> (otomatis = palet ${f2(v.tebalPalet)} + barang ${f2(v.tinggiBarang)} + clearance ${f2(v.clearance)} + balok ${f2(v.tinggiBalok)} = ${f2(lv.ruangLevel)} m)<br>`;
  html += `Atas balok tiap level: <b>${e.map(f2).join(' · ')}</b> m · ${tingkat} tingkat palet${v.lantaiDasar ? ' (termasuk lantai)' : ''}<br>`;
  html += `Puncak barang level teratas: <b>${f2(top + lv.muatan)} m</b><br>${teksIsiPalet(v)}`;
  const lebarPerlu = v.paletPerBay * v.paletL + 0.1 * (v.paletPerBay + 1);
  if (lebarPerlu > v.panjangBay + 1e-6) html += `<br><span class="warn">${v.paletPerBay} palet × ${f2(v.paletL)} m butuh balok ≥ ${f2(lebarPerlu)} m (celah 0,1 m).</span>`;
  if (v.tinggiMaks > 0 && v.level > 0 && e.length < v.level) html += `<br><span class="warn">Hanya ${e.length} dari ${v.level} level muat di bawah ${f2(v.tinggiMaks)} m.</span>`;
  return html;
}

function spekRak(v) {
  const lv = hitungLevel(v);
  const tingkat = lv.elevasi.length + (v.lantaiDasar ? 1 : 0);
  const bebas = v.tinggiUnderpass;
  const atas = lv.elevasi.filter((z) => z - v.tinggiBalok >= bebas - 1e-6).length;
  return { pitch: v.panjangBay + 0.09, kedalaman: v.kedalaman, posBay: v.paletPerBay * tingkat, posBayUp: v.paletPerBay * atas };
}

export const GUDANG = {
  // ---------- rak tunggal ----------
  async createRack() {
    const last = { ...RACK_DEFAULTS, ...(this.lastRack || {}) };
    const r = await showDialog({
      title: 'Buat Rak Palet Selektif',
      note: 'Tinggi level dihitung dari palet + barang + clearance + balok (bisa diganti dengan beam to beam). Untuk banyak rak sekaligus pakai Gudang › Rak Massal di Area.',
      fields: isianRak(last, { tunggal: true }),
      live: (v) => infoLevel(v) + `<br>Posisi palet: <b>${nf(buildRackInfo(v))}</b>`,
      wide: true,
      ok: 'Buat & Tempatkan',
    });
    if (!r) return;
    this.lastRack = { ...this.lastRack, ...r };
    if (this.ctx) this.exitEdit();
    const { model, meta, nama } = buildRack(r);
    if (!meta.elevasi.length) return this.flash('Tidak ada level yang muat: periksa tinggi maksimum / beam to beam');
    const before = this.root.snapshot();
    const defId = this.root.addDefinition(nama, 'component', model, meta);
    this.startPlacing(defId, before);
  },

  // ---------- halangan di area ----------
  halanganArea(area) {
    const out = [];
    const root = this.root;
    const luasArea = (area.x1 - area.x0) * (area.y1 - area.y0);
    const kena = (b) => b.x0 < area.x1 && b.x1 > area.x0 && b.y0 < area.y1 && b.y1 > area.y0;
    const tambah = (b, kecil) => {
      if (kena(b)) out.push({ ...b, kecil: kecil ?? (b.x1 - b.x0 < 2.5 && b.y1 - b.y0 < 2.5) });
    };
    // geometri lepas: dikelompokkan per benda tersambung
    const adj = new Map();
    for (const e of root.edges.values()) {
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    const seen = new Set();
    const compOf = new Map();
    const comps = [];
    for (const v0 of adj.keys()) {
      if (seen.has(v0)) continue;
      const c = { vs: [], b: { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity } };
      const st = [v0];
      seen.add(v0);
      while (st.length) {
        const v = st.pop();
        c.vs.push(v);
        compOf.set(v, c);
        const p = root.pos(v);
        c.b.x0 = Math.min(c.b.x0, p.x);
        c.b.y0 = Math.min(c.b.y0, p.y);
        c.b.z0 = Math.min(c.b.z0, p.z);
        c.b.x1 = Math.max(c.b.x1, p.x);
        c.b.y1 = Math.max(c.b.y1, p.y);
        c.b.z1 = Math.max(c.b.z1, p.z);
        for (const w of adj.get(v)) if (!seen.has(w)) {
          seen.add(w);
          st.push(w);
        }
      }
      comps.push(c);
    }
    for (const c of comps) {
      const b = c.b;
      if (b.z1 <= 0.3 || b.z0 >= 2.0) continue; // lantai, marka, atau benda menggantung
      if ((b.x1 - b.x0) * (b.y1 - b.y0) < luasArea * 0.25) {
        tambah(b);
        continue;
      }
      // cangkang bangunan: yang menghalangi hanya bidang tegaknya (dinding)
      for (const f of root.faces.values()) {
        if (compOf.get(f.loop[0]) !== c) continue;
        const n = root.faceNormal(f);
        if (Math.abs(n.z) > 0.2) continue;
        const ps = f.loop.map((i) => root.pos(i));
        const z0 = Math.min(...ps.map((p) => p.z));
        if (z0 >= 2.0) continue;
        tambah({ x0: Math.min(...ps.map((p) => p.x)) - 0.01, x1: Math.max(...ps.map((p) => p.x)) + 0.01, y0: Math.min(...ps.map((p) => p.y)) - 0.01, y1: Math.max(...ps.map((p) => p.y)) + 0.01 }, false);
      }
    }
    for (const inst of root.instances.values()) {
      if (inst.hidden) continue;
      const meta = root.defs.get(inst.defId)?.meta;
      if (meta?.faceMe || meta?.jenis === 'orang') continue;
      const b = root.instanceBounds(inst.id);
      if (!b || b.min.z >= 2.0 || b.max.z <= 0.05) continue;
      tambah({ x0: b.min.x, y0: b.min.y, x1: b.max.x, y1: b.max.y }, meta?.jenis === 'kolom' ? true : undefined);
    }
    return out;
  },

  // area dari bidang lantai terpilih, atau minta pengguna menggambar area
  pilihArea(judul, lanjut) {
    if (this.ctx) this.exitEdit();
    const fs = [...this.sel.faces].map((id) => this.root.faces.get(id)).filter(Boolean);
    if (fs.length) {
      const ps = fs.flatMap((f) => f.loop.map((i) => this.root.pos(i)));
      if (ps.every((p) => Math.abs(p.z) < 1e-3)) {
        const a = { x0: Math.min(...ps.map((p) => p.x)), x1: Math.max(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), y1: Math.max(...ps.map((p) => p.y)) };
        this.clearSelection(false);
        return lanjut(a);
      }
    }
    this.clearSelection(false);
    this.setTool('area');
    this.tool.start(lanjut, judul);
    this.flash(`${judul}: klik dua pojok area di lantai (atau pilih bidang lantai dulu lalu jalankan menu ini)`, 4000);
  },

  pratinjau(rects, warna = 0x2f6fc0) {
    const v = this.viewer;
    v.clearOverlay();
    if (this.areaAktif) {
      const a = this.areaAktif;
      const z = 0.03;
      v.addLine([[a.x0, a.y0], [a.x1, a.y0], [a.x1, a.y1], [a.x0, a.y1], [a.x0, a.y0]].map(([x, y]) => new THREE.Vector3(x, y, z)), 0xe8743b, true);
    }
    v.addRects(rects, warna);
    v.render();
  },

  // ---------- rak massal ----------
  rakMassal(ulang = false) {
    if (ulang && this.lastAreaRak) return this.rakMassalDi(this.lastAreaRak);
    this.pilihArea('Rak massal', (a) => this.rakMassalDi(a));
  },

  async rakMassalDi(area) {
    this.lastAreaRak = area;
    this.areaAktif = area;
    const last = { ...RACK_DEFAULTS, ...TATA_DEFAULTS, ...(this.lastRack || {}), ...(this.lastTataRak || {}) };
    const halangan = this.halanganArea(area);
    this.zoomKeArea(area);
    let hasil = null;
    const r = await showDialog({
      title: 'Rak Massal di Area',
      note: `Area ${f2(area.x1 - area.x0)} × ${f2(area.y1 - area.y0)} m · ${halangan.length} kolom/benda terdeteksi di area. Pratinjau tampil di belakang dialog dan berubah saat isian diubah.`,
      fields: [...isianTata(last, { blok: false }), ...isianRak(last, { tunggal: false })],
      wide: true,
      live: (v) => {
        hasil = tataRak(area, spekRak(v), v, halangan);
        this.pratinjau(hasil.rak.map((x) => x));
        const nRak = hasil.rak.length;
        const bay = hasil.rak.reduce((s, x) => s + x.bay, 0);
        const up = hasil.rak.reduce((s, x) => s + x.underpass.length, 0);
        let html = `<b>${nf(nRak)} rak</b> di ${hasil.rows} baris · ${nf(bay)} bay${up ? ` (${up} underpass)` : ''} · <b>${nf(hasil.total)} posisi palet</b>`;
        if (halangan.length && v.hindari) html += ` · cara kolom: ${hasil.mode === 'celah' ? 'kolom di celah back-to-back' : 'baris dipotong di sekitar kolom'}`;
        return html + '<br>' + infoLevel(v);
      },
      ok: 'Buat Rak',
    });
    this.areaAktif = null;
    this.viewer.clearOverlay();
    this.viewer.render();
    if (!r) return;
    this.lastRack = { ...this.lastRack, ...r };
    this.lastTataRak = r;
    hasil = tataRak(area, spekRak(r), r, halangan);
    if (!hasil.rak.length) return this.flash('Tidak ada rak yang muat di area ini');
    const before = this.root.snapshot();
    const cache = new Map();
    const kel = this.root.newId();
    const ids = [];
    const ey = r.arah === 'Y' ? { x: 1, y: 0 } : { x: 0, y: 1 };
    for (const x of hasil.rak) {
      const key = x.bay + '|' + x.underpass.join(';');
      if (!cache.has(key)) {
        const { model, meta, nama } = buildRack({ ...r, bay: x.bay, underpass: x.underpass.join(';') });
        cache.set(key, this.root.addDefinition(nama, 'component', model, meta));
      }
      const id = this.root.addInstance(cache.get(key), new THREE.Matrix4().fromArray(matriksKotak(x, ey)));
      this.root.instances.get(id).kel = kel;
      ids.push(id);
    }
    this.clearSelection(false);
    ids.forEach((id) => this.sel.instances.add(id));
    this.setTool('select');
    this.commit(before);
    this.flash(`${ids.length} rak dibuat (${nf(hasil.total)} posisi palet). Satu grup: klik 2x untuk memilih satu rak. Ulangi dengan pengaturan lain: Ctrl+Z lalu Gudang › Rak Massal di area terakhir.`, 6000);
  },

  // ---------- blok tumpuk ----------
  blokTumpuk(ulang = false) {
    if (ulang && this.lastAreaBlok) return this.blokTumpukDi(this.lastAreaBlok);
    this.pilihArea('Blok tumpuk', (a) => this.blokTumpukDi(a));
  },

  async blokTumpukDi(area) {
    this.lastAreaBlok = area;
    this.areaAktif = area;
    const last = { ...TATA_DEFAULTS, lorong: 3.5, celah: 0.2, ...BLOK_DEFAULTS, ...(this.lastBlok || {}) };
    const halangan = this.halanganArea(area);
    this.zoomKeArea(area);
    const spek = (v) => ({ ...v, tingkat: tingkatBlok(v) });
    const r = await showDialog({
      title: 'Blok Tumpuk (Block Stack) di Area',
      note: `Area ${f2(area.x1 - area.x0)} × ${f2(area.y1 - area.y0)} m · ${halangan.length} kolom/benda terdeteksi. Lajur diisi dari sisi lorong; lajur yang terhalang kolom dipendekkan.`,
      wide: true,
      fields: [
        { type: 'section', label: 'Palet & tumpukan' },
        { key: 'paletL', label: 'Lebar palet (menghadap lorong)', type: 'number', value: last.paletL, satuan: 'm', min: 0.3, max: 3 },
        { key: 'paletP', label: 'Panjang palet (ke dalam)', type: 'number', value: last.paletP, satuan: 'm', min: 0.3, max: 3 },
        { key: 'tebalPalet', label: 'Tebal palet', type: 'number', value: last.tebalPalet, satuan: 'm', min: 0.05, max: 0.5 },
        { key: 'tinggiBarang', label: 'Tinggi barang di atas palet', type: 'number', value: last.tinggiBarang, satuan: 'm', min: 0.1, max: 5 },
        { key: 'jenisMuatan', label: 'Bentuk muatan', type: 'select', value: last.jenisMuatan, options: JENIS_MUATAN },
        { key: 'jenisPalet', label: 'Jenis palet', type: 'select', value: last.jenisPalet, options: JENIS_PALET },
        { key: 'tingkat', label: 'Jumlah tumpukan (tingkat)', type: 'number', value: last.tingkat, min: 1, max: 10, integer: true },
        { key: 'tinggiMaks', label: 'Tinggi maks. tumpukan (0 = bebas)', type: 'number', value: last.tinggiMaks, satuan: 'm', min: 0, max: 30 },
        { key: 'dalam', label: 'Palet ke dalam per lajur', type: 'number', value: last.dalam, min: 1, max: 60, integer: true },
        { key: 'celahSamping', label: 'Celah antar lajur', type: 'number', value: last.celahSamping, satuan: 'm', min: 0, max: 1 },
        { key: 'celahDepan', label: 'Celah antar palet dalam lajur', type: 'number', value: last.celahDepan, satuan: 'm', min: 0, max: 1 },
        ...isianTata(last, { blok: true }),
      ],
      live: (v) => {
        const s = spek(v);
        const h = tataBlok(area, s, v, halangan);
        this.pratinjau(h.lajur, 0xa16207);
        const penuh = h.lajur.filter((x) => x.dalam === s.dalam).length;
        let html = `<b>${nf(h.lajur.length)} lajur</b> (${nf(penuh)} penuh, ${nf(h.lajur.length - penuh)} dipendekkan) · ${s.tingkat} tingkat · <b>${nf(h.total)} posisi palet</b>`;
        html += `<br>Tinggi tumpukan: <b>${f2(s.tingkat * (v.tebalPalet + v.tinggiBarang))} m</b>`;
        if (s.tingkat < v.tingkat) html += ` <span class="warn">(dibatasi tinggi maks.: ${s.tingkat} dari ${v.tingkat} tingkat)</span>`;
        html += `<br>${teksIsiPalet(v)}`;
        return html;
      },
      ok: 'Buat Blok Tumpuk',
    });
    this.areaAktif = null;
    this.viewer.clearOverlay();
    this.viewer.render();
    if (!r) return;
    this.lastBlok = r;
    const s = spek(r);
    const h = tataBlok(area, s, r, halangan);
    if (!h.lajur.length) return this.flash('Tidak ada lajur yang muat di area ini');
    const before = this.root.snapshot();
    const cache = new Map();
    const kel = this.root.newId();
    const ids = [];
    for (const x of h.lajur) {
      if (!cache.has(x.dalam)) {
        const { model, meta, nama } = buildBlockLane({ ...r, dalam: x.dalam });
        cache.set(x.dalam, this.root.addDefinition(nama, 'component', model, meta));
      }
      const id = this.root.addInstance(cache.get(x.dalam), new THREE.Matrix4().fromArray(matriksKotak(x, arahDalam(r.arah, x.hadap))));
      this.root.instances.get(id).kel = kel;
      ids.push(id);
    }
    this.clearSelection(false);
    ids.forEach((id) => this.sel.instances.add(id));
    this.setTool('select');
    this.commit(before);
    this.flash(`${ids.length} lajur blok tumpuk dibuat (${nf(h.total)} posisi palet).`, 5000);
  },

  // ---------- grid kolom ----------
  async gridKolom() {
    if (this.ctx) this.exitEdit();
    const a = this.lastAreaRak || this.lastAreaBlok;
    const last = { x0: a ? a.x0 : 0, y0: a ? a.y0 : 0, nx: 6, bentangX: '12', ny: 4, bentangY: '12', lebar: 0.5, tebal: 0.5, tinggi: 10, ...(this.lastKolom || {}) };
    const bentang = (t, n) => {
      const l = daftarAngka(t).filter((x) => x > 0);
      if (!l.length) return [];
      const out = [];
      for (let i = 0; i < n - 1; i++) out.push(l[Math.min(i, l.length - 1)]);
      return out;
    };
    const r = await showDialog({
      title: 'Grid Kolom / Pilar',
      note: 'Kolom dibuat sebagai komponen beton. Rak massal & blok tumpuk otomatis menghindarinya. Bentang bisa satu angka (sama semua) atau daftar per bentang, mis. 12;12;10.',
      fields: [
        { key: 'x0', label: 'Tengah kolom pertama X', type: 'number', value: last.x0, satuan: 'm', min: -10000, max: 10000 },
        { key: 'y0', label: 'Tengah kolom pertama Y', type: 'number', value: last.y0, satuan: 'm', min: -10000, max: 10000 },
        { key: 'nx', label: 'Jumlah kolom arah X', type: 'number', value: last.nx, min: 1, max: 200, integer: true },
        { key: 'bentangX', label: 'Bentang arah X (m)', type: 'text', value: last.bentangX },
        { key: 'ny', label: 'Jumlah kolom arah Y', type: 'number', value: last.ny, min: 1, max: 200, integer: true },
        { key: 'bentangY', label: 'Bentang arah Y (m)', type: 'text', value: last.bentangY },
        { key: 'lebar', label: 'Lebar kolom (X)', type: 'number', value: last.lebar, satuan: 'm', min: 0.1, max: 5 },
        { key: 'tebal', label: 'Tebal kolom (Y)', type: 'number', value: last.tebal, satuan: 'm', min: 0.1, max: 5 },
        { key: 'tinggi', label: 'Tinggi kolom', type: 'number', value: last.tinggi, satuan: 'm', min: 0.5, max: 80 },
      ],
      live: (v) => {
        const bx = bentang(v.bentangX, v.nx);
        const by = bentang(v.bentangY, v.ny);
        const sx = bx.reduce((s, x) => s + x, 0);
        const sy = by.reduce((s, x) => s + x, 0);
        const px = [v.x0];
        bx.forEach((d) => px.push(px[px.length - 1] + d));
        const py = [v.y0];
        by.forEach((d) => py.push(py[py.length - 1] + d));
        this.viewer.clearOverlay();
        this.viewer.addRects(px.flatMap((x) => py.map((y) => ({ x0: x - v.lebar / 2, x1: x + v.lebar / 2, y0: y - v.tebal / 2, y1: y + v.tebal / 2 }))), 0x475569, 0.9);
        this.viewer.render();
        return `<b>${v.nx * v.ny} kolom</b> · grid ${f2(sx)} × ${f2(sy)} m (dari tengah ke tengah)`;
      },
      ok: 'Buat Kolom',
    });
    this.viewer.clearOverlay();
    this.viewer.render();
    if (!r) return;
    this.lastKolom = r;
    const bx = bentang(r.bentangX, r.nx);
    const by = bentang(r.bentangY, r.ny);
    if ((r.nx > 1 && !bx.length) || (r.ny > 1 && !by.length)) return this.flash('Isi bentang dengan angka, mis. 12 atau 12;12;10');
    const before = this.root.snapshot();
    const { model, meta, nama } = buildColumn(r);
    const defId = this.root.addDefinition(nama, 'component', model, meta);
    const kel = this.root.newId();
    let x = r.x0;
    const ids = [];
    for (let i = 0; i < r.nx; i++) {
      let y = r.y0;
      for (let j = 0; j < r.ny; j++) {
        const id = this.root.addInstance(defId, new THREE.Matrix4().makeTranslation(x, y, 0));
        this.root.instances.get(id).kel = kel;
        ids.push(id);
        if (j < r.ny - 1) y += by[j];
      }
      if (i < r.nx - 1) x += bx[i];
    }
    this.clearSelection(false);
    ids.forEach((id) => this.sel.instances.add(id));
    this.setTool('select');
    this.commit(before);
    this.flash(`${ids.length} kolom dibuat. Rak massal / blok tumpuk akan menyesuaikan kolom ini.`, 4000);
  },

  zoomKeArea(a) {
    const v = this.viewer;
    if (!v.parallel) {
      const c = new THREE.Vector3((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2, 0);
      const r = Math.max(a.x1 - a.x0, a.y1 - a.y0);
      v.target.copy(c);
      v.persp.position.set(c.x, c.y - r * 0.55, r * 0.95);
      v.persp.lookAt(v.target);
      v.render();
    }
  },
};

// jumlah posisi palet satu rak dari isian (untuk kotak info)
function buildRackInfo(v) {
  const lv = hitungLevel(v);
  const tingkat = lv.elevasi.length + (v.lantaiDasar ? 1 : 0);
  const up = new Set(daftarBulat(v.underpass).filter((x) => x >= 1 && x <= v.bay));
  const atas = lv.elevasi.filter((z) => z - v.tinggiBalok >= v.tinggiUnderpass - 1e-6).length;
  return v.bay * v.paletPerBay * tingkat - up.size * v.paletPerBay * (tingkat - atas);
}
