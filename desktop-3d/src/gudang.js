// Fitur gudang di aplikasi: rak palet (tunggal & massal), blok tumpuk, grid kolom.
// Dipasang sebagai metode App (lihat akhir app.js).
import * as THREE from 'three';
import { JENIS_MUATAN, JENIS_PALET } from './muatan.js';
import { buildRack, buildBlockLane, buildColumn, hitungLevel, tingkatBlok, isiPalet, daftarAngka, daftarBulat, ruangBebas, RACK_DEFAULTS, BLOK_DEFAULTS } from './rack.js';
import { tataRak, tataBlok, matriksKotak, arahDalam, TATA_DEFAULTS } from './tata.js';
import { showDialog } from './dialog.js';
import { dataMapping, buildMappingWorkbook, daftarRencana, NAMA_BULAN } from './mapping.js';
import { gambarPeta } from './gambarpeta.js';

const f2 = (v) => (Math.round(v * 100) / 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f3 = (v) => (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const lebihkan = (k, t = 0.2) => ({ x0: k.x0 - t, y0: k.y0 - t, x1: k.x1 + t, y1: k.y1 + t });
const bulat2 = (v) => Math.round(v * 100) / 100;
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
    { key: 'lorong', label: blok ? 'Lebar lorong kerja (aisle)' : 'Lebar gangway, rak ke rak (umumnya 3,3 / 3,4 / 3,5)', type: 'number', value: last.lorong, satuan: 'm', min: 0.8, max: 10 },
    { key: 'celah', label: blok ? 'Celah antar blok (belakang)' : 'Row spacer back-to-back (umumnya 0,3 / 0,5)', type: 'number', value: last.celah, satuan: 'm', min: 0, max: 3 },
    { key: 'jarakTepi', label: 'Jarak bebas dari tepi/dinding', type: 'number', value: last.jarakTepi, satuan: 'm', min: 0, max: 10 },
    { key: 'jarakUjung', label: blok ? 'Jarak bebas ujung lorong' : 'Jarak bebas ujung baris', type: 'number', value: last.jarakUjung, satuan: 'm', min: 0, max: 20 },
    { key: 'gangTiap', label: blok ? 'Gang potong tiap … lajur (0 = tidak ada)' : 'Gang potong tiap … bay (0 = tidak ada)', type: 'number', value: last.gangTiap, min: 0, max: 500, integer: true },
    { key: 'lebarGang', label: 'Lebar gang potong', type: 'number', value: last.lebarGang, satuan: 'm', min: 0.5, max: 10 },
    { type: 'section', label: 'Kolom / pilar & benda di area' },
    { key: 'hindari', label: 'Hindari kolom, dinding & benda di area', type: 'checkbox', value: last.hindari },
    { key: 'jarakKolom', label: 'Kelonggaran dari kolom', type: 'number', value: last.jarakKolom, satuan: 'm', min: 0, max: 2 },
    ...(blok ? [] : [{ key: 'modeKolom', label: 'Penyesuaian kolom', type: 'select', value: last.modeKolom, options: [{ value: 'otomatis', label: 'Otomatis (posisi palet terbanyak)' }, { value: 'celah', label: 'Row spacer menyesuaikan pilar' }, { value: 'potong', label: 'Potong baris di sekitar kolom' }] }]),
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
  const bebas = ruangBebas(e.map((z, i) => (i ? z - e[i - 1] : z)), v).filter((x) => x !== null);
  if (bebas.length && Math.min(...bebas) < v.clearance - 1e-6) html += `<br><span class="warn">Jarak barang ke balok di atasnya hanya ${f2(Math.min(...bebas))} m karena beam to beam / balok pertama diisi sendiri. Kosongkan isian itu (atau isi ≥ ${f2(lv.ruangLevel)} m) agar clearance ${f2(v.clearance)} m terpenuhi.</span>`;
  const lebarPerlu = v.paletPerBay * v.paletL + 0.1 * (v.paletPerBay + 1);
  if (lebarPerlu > v.panjangBay + 1e-6) html += `<br><span class="warn">${v.paletPerBay} palet × ${f2(v.paletL)} m butuh balok ≥ ${f2(lebarPerlu)} m (celah 0,1 m).</span>`;
  if (v.tinggiMaks > 0 && v.level > 0 && e.length < v.level) html += `<br><span class="warn">Hanya ${e.length} dari ${v.level} level muat di bawah ${f2(v.tinggiMaks)} m.</span>`;
  return html;
}

export function spekRak(v) {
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
      note: 'Tinggi level dihitung dari palet + barang + clearance + balok (bisa diganti dengan beam to beam). Untuk banyak rak sekaligus pakai Desain Gudang › Rak Massal di Area.',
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
      if (meta?.faceMe || meta?.jenis === 'orang' || meta?.jenis === 'tulisan') continue;
      const b = root.instanceBounds(inst.id);
      if (!b || b.min.z >= 2.0 || b.max.z <= 0.05) continue;
      if ((b.max.x - b.min.x) * (b.max.y - b.min.y) >= luasArea * 0.25 && kena({ x0: b.min.x, y0: b.min.y, x1: b.max.x, y1: b.max.y })) {
        // komponen sebesar bangunan (dinding, rangka): yang menghalangi hanya bagiannya, bukan seluruh kotaknya
        bidangHalangan(root.defs.get(inst.defId).model, new THREE.Matrix4().fromArray(inst.m), kena).forEach((r) => tambah(r));
        continue;
      }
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
        let html = `<b>${nf(nRak)} rak</b> di ${hasil.rows} baris · ${nf(bay)} bay${up ? ` (${up} underpass)` : ''} · <b>${nf(hasil.total)} PP</b> = <b>${nf(hasil.total * bulat2(isiPalet(v).cbm))} CBM</b>`;
        html += `<br>Gangway <b>${teksJarak(hasil.gangway)}</b> · row spacer <b>${teksJarak(hasil.spacer)}</b>`;
        if (halangan.length && v.hindari) html += ` · ${hasil.mode === 'celah' ? 'row spacer menyesuaikan pilar' : 'baris dipotong di sekitar pilar'}`;
        if (hasil.diLorong) html += `<br><span class="warn">${hasil.diLorong} pilar/benda berada di gangway. Coba ubah lebar gangway atau row spacer.</span>`;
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
    this.flash(`${ids.length} rak dibuat (${nf(hasil.total)} posisi palet). Satu grup: klik 2x untuk memilih satu rak. Ulangi dengan pengaturan lain: Ctrl+Z lalu Desain Gudang › Rak Massal di area terakhir.`, 6000);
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

  // ---------- mapping PP & CBM ke Excel ----------
  async eksporMapping() {
    if (this.ctx) this.exitEdit();
    this.tool.cancel();
    const awal = dataMapping(this.root, 'grup');
    if (!awal.area.length) return this.flash('Belum ada rak di model. Buat dulu lewat Desain Gudang › Rak Massal di Area.', 5000);
    const pisahAwal = dataMapping(this.root).cara;
    const pilihan = { grup: awal, satu: awal.bisaPisah ? dataMapping(this.root, 'satu') : awal };
    // kop gambar diingat di komputer ini; rencana & nama area disimpan bersama berkas .esa
    const kop = bacaSetelan('esa.mapping');
    const doc = this.mapping || {};
    const b = this.root.bounds();
    const judul = this.filePath ? this.filePath.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') : 'Tanpa judul';
    const ppSemua = awal.area.reduce((s, a) => s + a.pp, 0);
    const cbmModel = bulat2(awal.area.reduce((s, a) => s + a.pp * a.cbm, 0) / (ppSemua || 1));
    const tinggi = b ? Math.round(b.max.z * 10) / 10 : 0;
    const nA = awal.area.length;
    const fields = [
      { type: 'section', label: 'Isi palet & rencana' },
      { key: 'cbm', label: 'CBM per PP (dari model: ' + f2(cbmModel) + ')', type: 'number', value: doc.cbm && Math.abs(doc.cbmModel - cbmModel) < 1e-6 ? doc.cbm : cbmModel, satuan: 'CBM', min: 0.01, max: 20 },
      { key: 'bulanAwal', label: 'Bulan pertama rencana', type: 'select', value: doc.bulanAwal ?? new Date().getMonth(), options: NAMA_BULAN.map((x, i) => ({ value: i, label: x })) },
      ...(awal.bisaPisah ? [{ key: 'cara', label: 'Lembar Excel', type: 'select', penuh: true, value: doc.cara || pisahAwal, options: [{ value: 'grup', label: `Satu lembar per grup rak (${nA} area)` }, { value: 'satu', label: 'Semua rak di satu lembar' }] }] : []),
      ...awal.area.flatMap((a, i) => {
        const d = doc.area?.[i] || {};
        return [
          { type: 'section', label: nA > 1 ? `Area ${i + 1} dari kiri · ${nf(a.baris)} baris, ${nf(a.pp)} PP` : 'Area' },
          { key: 'nama' + i, label: 'Nama area', type: 'text', value: d.nama || (nA > 1 ? `Area ${i + 1}` : judul) },
          { key: 'target' + i, label: 'Target CBM (0 = tanpa target)', type: 'number', value: d.target || 0, satuan: 'CBM', min: 0, max: 1e7 },
          { key: 'rencana' + i, label: 'Rencana inbound per bulan, CBM (mis. 3000;3000;2000)', type: 'text', penuh: true, value: d.rencana || '' },
        ];
      }),
      { type: 'section', label: 'Ukuran gudang (tabel di Excel)' },
      { key: 'tinggiTepi', label: 'Tinggi gudang di tepi', type: 'number', value: doc.tinggiTepi ?? tinggi, satuan: 'm', min: 0, max: 100 },
      { key: 'tinggiTengah', label: 'Tinggi gudang di tengah', type: 'number', value: doc.tinggiTengah ?? tinggi, satuan: 'm', min: 0, max: 100 },
      { key: 'dock', label: 'Lebar loading dock (0 = tidak ada)', type: 'number', value: doc.dock ?? 0, satuan: 'm', min: 0, max: 100 },
      { type: 'section', label: 'Kop gambar (boleh dikosongkan)' },
      ...[['perusahaan', 'Nama perusahaan'], ['dokumen', 'Nomor dokumen'], ['customer', 'Nama customer'], ['lokasi', 'Lokasi proyek'], ['digambar', 'Digambar oleh'], ['divisi', 'Divisi'], ['pimpinan', 'Leads by'], ['revisi', 'Nomor revisi']].map(([key, label]) => ({ key, label, type: 'text', value: (['dokumen', 'customer', 'lokasi', 'revisi'].includes(key) ? doc.kop?.[key] : doc.kop?.[key] ?? kop[key]) || '' })),
    ];
    const susun = (v) => {
      const cara = awal.bisaPisah ? v.cara : 'satu';
      const data = pilihan[cara] || awal;
      let area = awal.area.map((_, i) => ({ nama: v['nama' + i], target: v['target' + i], rencana: daftarRencana(v['rencana' + i]) }));
      if (cara === 'satu' && awal.bisaPisah) {
        // satu lembar: rencana & target semua area dijumlahkan
        const n = Math.max(0, ...area.map((a) => a.rencana.length));
        const satu = { nama: 'Semua area', target: area.reduce((s, a) => s + a.target, 0), rencana: Array.from({ length: n }, (_, k) => area.reduce((s, a) => s + (a.rencana[k] || 0), 0)) };
        area = data.area.map((_, i) => (i ? { nama: `Semua area ${i + 1}`, target: 0, rencana: [] } : satu));
      }
      return { data, area };
    };
    const r = await showDialog({
      title: 'Ekspor Mapping PP & CBM',
      note: 'Peta rak dari atas (satu sel = satu bay) dengan jumlah PP dan CBM, denah, serta rencana inbound per bulan. Rumusnya tetap hidup di Excel.',
      wide: true,
      fields,
      live: (v) => {
        const { data, area } = susun(v);
        const baris = data.area.map((a, i) => {
          const cbm = a.pp * v.cbm;
          const o = area[i];
          const plan = o.rencana.reduce((s, x) => s + x, 0);
          const beda = (nama, x) => (x > 0 ? ` · ${cbm >= x ? 'lebih' : '<span class="warn">kurang'} <b>${nf(Math.abs(cbm - x))}</b> dari ${nama} ${nf(x)}${cbm >= x ? '' : '</span>'}` : '');
          return `<b>${amanHtml(o.nama || 'Area ' + (i + 1))}</b>: ${nf(a.baris)} baris · ${nf(a.jumlahBay)} bay · <b>${nf(a.pp)} PP</b> × ${f2(v.cbm)} = <b>${nf(cbm)} CBM</b>${beda('target', o.target)}${beda('rencana', plan)}<br><small>Gangway ${teksJarak(a.gangway)} · row spacer ${teksJarak(a.spacer)}</small>`;
        });
        if (awal.blok) baris.push(`<small>Blok tumpuk ${nf(awal.blok)} PP tidak ikut dipetakan.</small>`);
        return baris.join('<br>');
      },
      ok: 'Ekspor ke Excel',
    });
    if (!r) return;
    const { data, area } = susun(r);
    const isiKop = Object.fromEntries(['perusahaan', 'dokumen', 'customer', 'lokasi', 'digambar', 'divisi', 'pimpinan', 'revisi'].map((k) => [k, r[k]]));
    simpanSetelan('esa.mapping', { perusahaan: r.perusahaan, digambar: r.digambar, divisi: r.divisi, pimpinan: r.pimpinan });
    const baru = { cbm: r.cbm, cbmModel, bulanAwal: Number(r.bulanAwal), cara: r.cara, tinggiTepi: r.tinggiTepi, tinggiTengah: r.tinggiTengah, dock: r.dock, kop: isiKop, area: awal.area.map((_, i) => ({ nama: r['nama' + i], target: r['target' + i], rencana: r['rencana' + i] })) };
    if (JSON.stringify(baru) !== JSON.stringify(this.mapping)) {
      this.mapping = baru;
      this.setDirty(true);
    }
    this.flash('Menyiapkan Excel mapping…');
    const gambar = this.denahMapping(data.area);
    const { data: isi, lembar } = await buildMappingWorkbook(data, {
      judul,
      cbm: r.cbm,
      bulanAwal: Number(r.bulanAwal),
      tinggiTepi: r.tinggiTepi,
      tinggiTengah: r.tinggiTengah,
      dock: r.dock,
      kop: isiKop,
      area: area.map((a, i) => ({ ...a, gambar: gambar[i] })),
    });
    const pp = lembar.reduce((s, x) => s + x.pp, 0);
    const pesan = `${nf(pp)} PP · ${nf(pp * r.cbm)} CBM`;
    const nama = `${judul} - mapping PP & CBM.xlsx`;
    if (window.esa) {
      const res = await window.esa.exportFile({ data: isi, ext: 'xlsx', name: 'Excel', defaultName: nama });
      if (res) this.flash(`Mapping tersimpan: ${res.split(/[\\/]/).pop()} (${pesan})`, 5000);
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([isi], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = nama;
      a.click();
      this.flash(`Mapping diunduh (${pesan})`, 5000);
    }
  },

  // jalankan fn sementara atap/rangka (benda yang seluruhnya di atas 3 m), sorotan pilihan, dan label tulisan tidak tampil.
  // Rak yang disembunyikan ikut dihitung di Excel, jadi ikut tampil di gambarnya (tulisan 3D di lantai tidak, supaya tidak menutupi)
  tanpaAtap(fn) {
    const root = this.root;
    const kunci = ['faces', 'edges', 'instances', 'dims', 'guides', 'labels'];
    const pilih = Object.fromEntries(kunci.map((k) => [k, [...this.sel[k]]]));
    const label = root.labels;
    const disembunyikan = [], ditampilkan = [];
    try {
      this.clearSelection(false);
      root.labels = new Map();
      for (const i of root.instances.values()) {
        const jenis = root.defs.get(i.defId)?.meta?.jenis;
        if (jenis === 'rak' && i.hidden) {
          i.hidden = false;
          ditampilkan.push(i);
        }
        if (i.hidden || jenis === 'rak') continue;
        const b = root.instanceBounds(i.id);
        if (jenis === 'tulisan' || (b && b.min.z >= 3)) {
          i.hidden = true;
          disembunyikan.push(i);
        }
      }
      this.refresh();
      return fn();
    } catch (err) {
      console.warn('gambar denah gagal dibuat', err);
      return null;
    } finally {
      disembunyikan.forEach((i) => (i.hidden = false));
      ditampilkan.forEach((i) => (i.hidden = true));
      root.labels = label;
      for (const k of kunci) pilih[k].forEach((id) => this.sel[k].add(id));
      this.refresh();
    }
  },

  // gambar denah per area dengan nomor, angka, dan warna yang sama dengan peta PP
  denahMapping(daftar) {
    return this.tanpaAtap(() => daftar.map((a) => {
      const kotak = lebihkan(a.kotak);
      return gambarPeta(this.viewer.snapshotPlan(this.root, [], 3, kotak), kotak, [a], { putar: a.arah !== 'Y' });
    })) || [];
  },

  // denah bernomor untuk Excel rak & RAB. Bila nomor bulat akan saling menumpuk (rak banyak), denah dipotong
  // ke area rak dan nomor ditulis di dalam raknya, dengan nomor baris yang sama seperti di Excel mapping.
  denahRak(racks) {
    const b = this.root.bounds();
    if (!b) return null;
    const v = this.viewer;
    const skala = 0.9 * Math.min(v.width / Math.max(0.1, b.max.x - b.min.x), v.height / Math.max(0.1, b.max.y - b.min.y));
    const urut = [...racks].sort((p, q) => p.cx - q.cx);
    const padat = urut.some((p, i) => {
      for (let j = i + 1; j < urut.length && (urut[j].cx - p.cx) * skala < 24; j++) if (Math.abs(urut[j].cy - p.cy) * skala < 24) return true;
      return false;
    });
    if (!padat) return v.snapshotPlan(this.root, racks.map((r) => ({ p: new THREE.Vector3(r.cx, r.cy, r.top), text: String(r.no) })));
    return this.tanpaAtap(() => {
      const area = dataMapping(this.root).area;
      const kotak = lebihkan(area.map((a) => a.kotak).reduce((s, k) => ({ x0: Math.min(s.x0, k.x0), y0: Math.min(s.y0, k.y0), x1: Math.max(s.x1, k.x1), y1: Math.max(s.y1, k.y1) })));
      const hasil = gambarPeta(v.snapshotPlan(this.root, [], 3, kotak), kotak, area, { isi: 'rak', rak: racks.map((r) => ({ ...r.kotak, no: r.no })) });
      return { ...hasil, padat: true };
    });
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

const amanHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function bacaSetelan(kunci) {
  try {
    return JSON.parse(localStorage.getItem(kunci) || '{}') || {};
  } catch {
    return {};
  }
}
function simpanSetelan(kunci, isi) {
  try {
    localStorage.setItem(kunci, JSON.stringify(isi));
  } catch {}
}

// persegi denah dari bidang-bidang sebuah komponen besar yang berada setinggi orang/forklift (0,3–2 m)
function bidangHalangan(model, M, kena, out = []) {
  const v = new THREE.Vector3();
  for (const f of model.faces.values()) {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const i of f.loop) {
      v.copy(model.pos(i)).applyMatrix4(M);
      r.x0 = Math.min(r.x0, v.x);
      r.x1 = Math.max(r.x1, v.x);
      r.y0 = Math.min(r.y0, v.y);
      r.y1 = Math.max(r.y1, v.y);
      z0 = Math.min(z0, v.z);
      z1 = Math.max(z1, v.z);
    }
    if (z1 <= 0.3 || z0 >= 2.0 || !kena(r)) continue;
    // bidang-bidang satu tiang digabung menjadi satu persegi
    const t = out.find((o) => r.x0 < o.x1 + 0.02 && r.x1 > o.x0 - 0.02 && r.y0 < o.y1 + 0.02 && r.y1 > o.y0 - 0.02 && Math.max(o.x1, r.x1) - Math.min(o.x0, r.x0) < 2.5 && Math.max(o.y1, r.y1) - Math.min(o.y0, r.y0) < 2.5);
    if (t) Object.assign(t, { x0: Math.min(t.x0, r.x0), y0: Math.min(t.y0, r.y0), x1: Math.max(t.x1, r.x1), y1: Math.max(t.y1, r.y1) });
    else out.push(r);
  }
  for (const i of model.instances.values()) {
    const d = !i.hidden && model.defs.get(i.defId);
    if (d) bidangHalangan(d.model, M.clone().multiply(new THREE.Matrix4().fromArray(i.m)), kena, out);
  }
  return out;
}

// "3,30 m" atau "3,30–3,43 m (terlebar 6,24 m)"
function teksJarak(l) {
  if (!l.length) return '-';
  const a = [...l].sort((x, y) => x - y);
  const lo = a[0];
  const hi = a[a.length - 1];
  const tengah = a[Math.floor(a.length / 2)];
  if (hi - lo < 0.005) return `${f2(lo)} m`;
  const biasa = a.filter((x) => x <= tengah * 1.2);
  const b = biasa[biasa.length - 1];
  const teks = b - lo < 0.005 ? `${f2(lo)} m` : `${f2(lo)}–${f2(b)} m`;
  return hi > b + 0.005 ? `${teks} (terlebar ${f2(hi)} m)` : teks;
}

// jumlah posisi palet satu rak dari isian (untuk kotak info)
function buildRackInfo(v) {
  const lv = hitungLevel(v);
  const tingkat = lv.elevasi.length + (v.lantaiDasar ? 1 : 0);
  const up = new Set(daftarBulat(v.underpass).filter((x) => x >= 1 && x <= v.bay));
  const atas = lv.elevasi.filter((z) => z - v.tinggiBalok >= v.tinggiUnderpass - 1e-6).length;
  return v.bay * v.paletPerBay * tingkat - up.size * v.paletPerBay * (tingkat - atas);
}
