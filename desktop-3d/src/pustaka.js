// Pustaka komponen (seret & taruh), pengaturan rak per level, harga & link, label, daftar RAB.
// Dicampurkan ke App (lihat app.js).
import * as THREE from 'three';
import { KATALOG, KATEGORI, BARANG, buildBarang } from './katalog.js';
import { JENIS_MUATAN, JENIS_PALET } from './muatan.js';
import { teksIsiPalet } from './gudang.js';
import { BENTUK, RACK_DEFAULTS, buildRack, hitungLevel, angka, daftarBulat, butuhLevel, sesuaikanLevel, ruangBebas } from './rack.js';
import { daftarBarang, totalRab, kebutuhan } from './rab.js';
import { floorArea } from './excel.js';
import { materialInfo } from './materials.js';
import { showDialog } from './dialog.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nf = (v, d = 0) => (+v).toLocaleString('id-ID', { maximumFractionDigits: d });
const rp = (v) => 'Rp ' + nf(v);
const singkatRp = (v) => (v >= 1e9 ? `Rp ${nf(v / 1e9, 2)} M` : v >= 1e6 ? `Rp ${nf(v / 1e6, 2)} jt` : rp(v));
const bersih = (t) => parseFloat(String(t ?? '').replace(/\s/g, '').replace(',', '.'));
// harga: "1.500.000" atau "1500000" (titik = pemisah ribuan)
export const angkaHarga = (t) => {
  const n = parseFloat(String(t ?? '').replace(/rp|\s|\./gi, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const linkSah = (t) => {
  const s = String(t || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : 'https://' + s;
};

const simpanan = () => {
  try { return JSON.parse(localStorage.getItem('esa.harga') || '{}'); } catch { return {}; }
};
// harga & link terakhir per jenis barang diingat untuk pemakaian berikutnya
function ingat(kunci, data) {
  if (!kunci) return;
  const s = simpanan();
  s[kunci] = { ...s[kunci], ...data };
  try { localStorage.setItem('esa.harga', JSON.stringify(s)); } catch {}
}
const teringat = (kunci) => {
  const s = simpanan()[kunci] || {};
  return { ...(s.harga > 0 ? { harga: s.harga } : {}), ...(s.link ? { link: s.link } : {}) };
};
const kunciMeta = (m) => (m?.jenis === 'rak' ? 'rak-selective' : m?.barang || '');

// ---------- gambar kecil pustaka ----------
let thumbRenderer = null;
const thumbs = new Map();
function gambarKecil(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  let url = '';
  try {
    const it = BARANG.get(id);
    const model = it.rak ? buildRack({ bay: 1, level: 3 }).model : buildBarang(id, id === 'palet' ? {} : { pasang: 0 }).model;
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    for (const f of model.faces.values()) {
      c.set(materialInfo(f.mat)?.warna || '#d8d2c4');
      for (const t of model.triangulate(f)) for (const p of t) {
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(2, -3, 4);
    scene.add(sun);
    g.computeBoundingSphere();
    const s = g.boundingSphere;
    const cam = new THREE.PerspectiveCamera(28, 4 / 3, 0.01, 1000);
    cam.up.set(0, 0, 1);
    const kendaraan = it.kat === 'Kendaraan & Kontainer' || it.kat === 'Material Handling';
    const dir = new THREE.Vector3(kendaraan ? 0.65 : 0.55, -0.85, 0.5).normalize();
    cam.position.copy(s.center).addScaledVector(dir, s.radius * 3.7);
    cam.lookAt(s.center);
    if (!thumbRenderer) {
      thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      thumbRenderer.setSize(128, 96);
    }
    thumbRenderer.render(scene, cam);
    url = thumbRenderer.domElement.toDataURL('image/png');
    g.dispose();
  } catch (err) {
    console.warn('gambar kecil gagal', id, err);
  }
  thumbs.set(id, url);
  return url;
}

export const PUSTAKA = {
  // ---------- panel pustaka ----------
  buildLibrary() {
    const box = document.getElementById('library');
    if (!box) return;
    this.labelHarga = localStorage.getItem('esa.label') !== '0';
    const kat = KATEGORI.filter((k) => KATALOG.some((i) => i.kat === k));
    box.innerHTML = `<input type="text" class="lib-cari" placeholder="Cari komponen… (mis. forklift, CCTV)" />
      <select class="lib-kat">${kat.map((k) => `<option>${esc(k)}</option>`).join('')}</select>
      <div class="lib-grid"></div>
      <div class="lib-acts"><button class="mat-btn" data-act="rab">Harga &amp; RAB…</button><button class="mat-btn" data-act="hitung">Hitung kebutuhan…</button></div>
      <label class="lib-check"><input type="checkbox" ${this.labelHarga ? 'checked' : ''}/> Tampilkan label harga</label>`;
    const cari = box.querySelector('.lib-cari');
    const pilih = box.querySelector('.lib-kat');
    const grid = box.querySelector('.lib-grid');
    const isi = () => {
      const q = cari.value.trim().toLowerCase();
      const list = KATALOG.filter((i) => (q ? (i.nama + ' ' + i.kat).toLowerCase().includes(q) : i.kat === pilih.value));
      grid.innerHTML = list.map((i) => `<div class="lib-item" draggable="true" data-id="${i.id}" title="${esc(i.nama)} — seret ke lantai, atau klik lalu klik di lantai"><img draggable="false" src="${gambarKecil(i.id)}" alt=""/><span>${esc(i.nama)}</span></div>`).join('') || '<div class="empty small">Tidak ada yang cocok. Model lain bisa diimpor (Gudang › Impor Model 3D).</div>';
      for (const el of grid.querySelectorAll('.lib-item')) {
        el.addEventListener('click', () => this.taruhBarang(el.dataset.id, true));
        el.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', 'esa:' + el.dataset.id);
          e.dataTransfer.effectAllowed = 'copy';
          this.seret = { id: el.dataset.id, mulai: false };
        });
        el.addEventListener('dragend', () => this.batalSeret());
      }
    };
    cari.addEventListener('input', isi);
    cari.addEventListener('keydown', (e) => e.stopPropagation());
    pilih.addEventListener('change', () => {
      cari.value = '';
      isi();
    });
    box.querySelector('[data-act=rab]').addEventListener('click', () => this.daftarRab());
    box.querySelector('[data-act=hitung]').addEventListener('click', () => this.hitungKebutuhan());
    box.querySelector('.lib-check input').addEventListener('change', (e) => this.setLabelHarga(e.target.checked));
    isi();
    this.bindDrop();
  },

  bindDrop() {
    const vp = document.getElementById('viewport');
    const pt = (e) => {
      const r = this.viewer.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, button: 0, buttons: 0, detail: 1 };
    };
    vp.addEventListener('dragover', (e) => {
      if (!this.seret) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!this.seret.mulai || this.tool.name !== 'place') {
        this.taruhBarang(this.seret.id, false);
        this.seret.mulai = true;
      }
      this.tool.onMove(pt(e));
    });
    vp.addEventListener('drop', (e) => {
      if (!this.seret) return;
      e.preventDefault();
      if (this.tool.name === 'place') {
        this.tool.onMove(pt(e));
        this.tool.onDown(pt(e));
      }
      this.seret = null;
    });
  },

  batalSeret() {
    // dilepas di luar area gambar: batalkan penempatan
    if (this.seret?.mulai && this.tool.name === 'place') this.setTool('select');
    this.seret = null;
  },

  // definisi untuk satu barang pustaka; yang belum diubah dipakai bersama
  defBarang(id) {
    const it = BARANG.get(id);
    for (const d of this.root.defs.values()) {
      const m = d.meta;
      if (!m?.asli) continue;
      if (m.bentuk === BENTUK && (it.rak ? m.jenis === 'rak' : m.barang === id)) return d.id;
    }
    let model, meta, nama;
    if (it.rak) {
      const dasar = { ...RACK_DEFAULTS, ...(this.lastRack || {}), bay: 1, underpass: '' };
      ({ model, meta, nama } = buildRack(dasar));
    } else ({ model, meta, nama } = buildBarang(id));
    Object.assign(meta, teringat(it.rak ? 'rak-selective' : id), { asli: true });
    return this.root.addDefinition(nama, 'component', model, meta);
  },

  taruhBarang(id, berulang) {
    if (this.ctx) this.exitEdit();
    if (this.tool.name === 'place') this.setTool('select');
    const before = this.root.snapshot();
    const defId = this.defBarang(id);
    this.startPlacing(defId, before, berulang ? () => defId : null);
    const it = BARANG.get(id);
    this.flash(`${it.nama}: klik di lantai untuk menaruh. Tab = putar 90°${berulang ? ', Esc = selesai' : ''}. Klik 2x benda untuk pengaturannya.`, 4000);
  },

  // ---------- pengaturan ----------
  bisaDiatur(iid) {
    const m = this.root.defs.get(this.root.instances.get(iid)?.defId)?.meta;
    return !!m && ['rak', 'barang', 'lampu', 'impor', 'tulisan'].includes(m.jenis);
  },

  pengaturan(iid = [...this.sel.instances][0]) {
    const inst = this.root.instances.get(iid);
    if (!inst) return this.flash('Pilih satu benda dulu');
    if (inst.locked) return this.flash('Benda terkunci. Klik kanan › Buka kunci.');
    const d = this.root.defs.get(inst.defId);
    if (d.meta?.jenis === 'rak') return this.pengaturanRak(iid);
    if (d.meta?.jenis === 'tulisan') return this.pengaturanTulisan(iid);
    return this.pengaturanBarang(iid);
  },

  // ganti definisi: untuk semua salinan, atau hanya yang dipilih
  gantiDef(defId, model, meta, nama, ids) {
    const semua = ids.length === this.root.instanceCount(defId);
    const baru = this.root.addDefinition(nama, 'component', model, meta);
    for (const id of ids) this.root.instances.get(id).defId = baru;
    if (semua) this.root.defs.delete(defId);
    return baru;
  },

  sasaran(iid, semua) {
    const defId = this.root.instances.get(iid).defId;
    const sejenis = [...this.root.instances.values()].filter((i) => i.defId === defId).map((i) => i.id);
    if (semua) return sejenis;
    const dipilih = sejenis.filter((id) => this.sel.instances.has(id));
    return dipilih.includes(iid) ? dipilih : [iid];
  },

  async pengaturanBarang(iid) {
    const inst = this.root.instances.get(iid);
    const d = this.root.defs.get(inst.defId);
    const m = d.meta || {};
    const it = BARANG.get(m.barang);
    const ukur = it && !it.orang && !it.lampu;
    const jumlah = this.root.instanceCount(d.id);
    const fields = [];
    if (ukur) {
      fields.push({ type: 'section', label: 'Ukuran (skala 1:1)' },
        { key: 'p', label: 'Panjang (X)', type: 'number', value: m.ukuran[0], satuan: 'm', min: 0.01, max: 200 },
        { key: 'l', label: 'Lebar (Y)', type: 'number', value: m.ukuran[1], satuan: 'm', min: 0.01, max: 200 },
        { key: 't', label: 'Tinggi (Z)', type: 'number', value: m.ukuran[2], satuan: 'm', min: 0.01, max: 50 });
    }
    if (it?.berpalet) fields.push({ key: 'jenisPalet', label: 'Jenis palet', type: 'select', value: m.jenisPalet || 'kayu', options: JENIS_PALET });
    if (it && it.pasang !== undefined) fields.push({ key: 'pasang', label: 'Tinggi pasang dari lantai', type: 'number', value: m.pasang ?? it.pasang, satuan: 'm', min: 0, max: 40 });
    fields.push({ type: 'section', label: 'Harga & pembelian' },
      { key: 'harga', label: 'Harga per unit (Rp)', type: 'text', value: m.harga ? nf(m.harga) : '' },
      { key: 'link', label: 'Link pembelian', type: 'text', value: m.link || '' },
      { key: 'rab', label: 'Masukkan ke RAB', type: 'checkbox', value: m.rab !== false },
      { key: 'label', label: 'Tampilkan label benda ini', type: 'checkbox', value: m.label !== false });
    if (m.jenis === 'barang' || m.jenis === 'lampu') {
      fields.push({ type: 'section', label: 'Listrik' },
        { key: 'watt', label: 'Daya per unit', type: 'number', value: m.watt || 0, satuan: 'watt', min: 0, max: 1000000 },
        { key: 'jam', label: 'Jam menyala per hari', type: 'number', value: m.jam || 0, satuan: 'jam', min: 0, max: 24 });
    }
    if (jumlah > 1 && (ukur || it?.pasang !== undefined)) fields.push({ key: 'semua', label: `Ukuran berlaku untuk semua ${jumlah} benda sejenis`, type: 'checkbox', value: true });
    const r = await showDialog({ title: m.namaBarang || d.name, fields, ok: 'Simpan', note: 'Harga, link, dan label berlaku untuk semua benda sejenis. Harga diingat untuk dipakai lagi.' });
    if (!r || !this.root.instances.has(iid)) return;
    const before = this.root.snapshot();
    const info = { harga: angkaHarga(r.harga), link: linkSah(r.link), rab: r.rab, label: r.label, ...(r.watt !== undefined ? { watt: r.watt, jam: r.jam } : {}) };
    ingat(kunciMeta(m), { harga: info.harga, link: info.link });
    const ukuran = ukur ? [r.p, r.l, r.t] : m.ukuran;
    const berubah = (ukur && ukuran.some((v, i) => Math.abs(v - m.ukuran[i]) > 1e-6)) || (r.pasang !== undefined && Math.abs(r.pasang - (m.pasang ?? it.pasang)) > 1e-6) || (r.jenisPalet !== undefined && r.jenisPalet !== (m.jenisPalet || 'kayu'));
    if (berubah) {
      const hasil = buildBarang(m.barang, { ukuran, pasang: r.pasang, jenisPalet: r.jenisPalet });
      const meta = { ...hasil.meta, ...info, asli: false };
      this.gantiDef(d.id, hasil.model, meta, hasil.nama, this.sasaran(iid, r.semua !== false));
    } else d.meta = { ...m, ...info };
    this.commit(before);
    this.flash('Pengaturan disimpan');
  },

  // clearance, beam, palet & barang dari satu rak dipakai semua rak lain; jumlah bay, level, dan lebar bay masing-masing tetap
  samakanRak(p, kecuali) {
    let n = 0;
    for (const [id, d] of [...this.root.defs]) {
      if (id === kecuali || d.meta?.jenis !== 'rak') continue;
      const ids = [...this.root.instances.values()].filter((i) => i.defId === id).map((i) => i.id);
      if (!ids.length) continue;
      const m = { ...RACK_DEFAULTS, ...d.meta };
      const lv = m.elevasi?.length ? m.elevasi : hitungLevel(m).elevasi;
      const baru = { ...m };
      for (const k of ['tebalPalet', 'tinggiBarang', 'clearance', 'tinggiBalok', 'paletP', 'paletL', 'barangP', 'barangL', 'jenisPalet', 'jenisMuatan', 'tampilkanPalet']) if (p[k] !== undefined) baru[k] = p[k];
      const h = sesuaikanLevel(lv.map((z, i) => +(i ? z - lv[i - 1] : z).toFixed(4)), m.lantaiDasar, butuhLevel(m), butuhLevel(baru));
      const atas = h.reduce((s, x) => s + x, 0);
      if (baru.tinggiTiang > 0 && baru.tinggiTiang < atas) baru.tinggiTiang = Math.ceil((atas + 0.2) * 10 - 1e-6) / 10;
      const r = buildRack({ ...baru, level: h.length, level1: h[0], beamToBeam: h.slice(1).join(';'), tinggiMaks: 0, tinggi: 0 });
      r.meta.asli = false;
      this.gantiDef(id, r.model, r.meta, r.nama, ids);
      n += ids.length;
    }
    return n;
  },

  // dialog rak: tinggi tiap level diisi sendiri-sendiri
  pengaturanRak(iid) {
    const inst = this.root.instances.get(iid);
    const d = this.root.defs.get(inst.defId);
    const m = { ...RACK_DEFAULTS, ...d.meta };
    const lv = m.elevasi?.length ? m.elevasi : hitungLevel(m).elevasi;
    const dasar = lv.map((z, i) => +(i ? z - lv[i - 1] : z).toFixed(3)); // tinggi level sebelum disesuaikan
    const perluAwal = butuhLevel(m);
    let tinggi = [...dasar];
    const rakLain = [...this.root.instances.values()].filter((i) => i.defId !== d.id && this.root.defs.get(i.defId)?.meta?.jenis === 'rak').length;
    const jumlah = this.root.instanceCount(d.id);
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    const t = (v) => String(+(+v).toFixed(3)).replace('.', ',');
    const isian = (key, label, v, satuan = 'm') => `<label class="modal-field"><span>${label}</span><span class="modal-input"><input type="text" data-key="${key}" value="${esc(v)}"/>${satuan ? `<em>${satuan}</em>` : ''}</span></label>`;
    const cek = (key, label, v) => `<label class="modal-check"><input type="checkbox" data-key="${key}" ${v ? 'checked' : ''}/> ${label}</label>`;
    const sek = (s) => `<div class="modal-section">${s}</div>`;
    const bl = m.barangL > 0 ? m.barangL : m.paletL;
    const bp = m.barangP > 0 ? m.barangP : m.paletP;
    back.innerHTML = `<form class="modal wide"><h2>Pengaturan Racking</h2><div class="modal-body">
      ${sek('Rangka')}
      ${isian('panjangBay', 'Panjang beam', t(m.panjangBay))}${isian('kedalaman', 'Lebar frame (kedalaman)', t(m.kedalaman))}
      ${isian('bay', 'Jumlah bay (berderet)', m.bay, '')}${isian('paletPerBay', 'Pallet per beam', m.paletPerBay, '')}
      ${isian('tinggiBalok', 'Tinggi profil beam', t(m.tinggiBalok))}${isian('tinggiTiang', 'Tinggi tiang (0 = otomatis)', t(m.tinggiTiang || 0))}
      ${sek('Level beam')}
      <div class="level-list"></div>
      <button type="button" class="level-tambah">+ Tambah level</button>
      ${cek('lantaiDasar', 'Pallet juga disimpan di lantai', m.lantaiDasar)}
      ${sek('Pallet & barang')}
      ${cek('tampilkanPalet', 'Tampilkan pallet dan barang di rak', m.tampilkanPalet !== false)}
      <label class="modal-field"><span>Bentuk muatan</span><span class="modal-input"><select data-key="jenisMuatan">${JENIS_MUATAN.map((j) => `<option value="${j.value}" ${j.value === (m.jenisMuatan || 'campur') ? 'selected' : ''}>${j.label}</option>`).join('')}</select></span></label>
      <label class="modal-field"><span>Jenis pallet</span><span class="modal-input"><select data-key="jenisPalet">${JENIS_PALET.map((j) => `<option value="${j.value}" ${j.value === (m.jenisPalet || 'kayu') ? 'selected' : ''}>${j.label}</option>`).join('')}</select></span></label>
      ${isian('paletP', 'Pallet: panjang (ke dalam)', t(m.paletP))}${isian('paletL', 'Pallet: lebar (searah beam)', t(m.paletL))}
      ${isian('tebalPalet', 'Pallet: tinggi', t(m.tebalPalet))}${isian('clearance', 'Clearance di atas barang', t(m.clearance))}
      ${isian('barangP', 'Barang: panjang (ke dalam)', t(bp))}${isian('barangL', 'Barang: lebar (searah beam)', t(bl))}
      ${isian('tinggiBarang', 'Barang: tinggi', t(m.tinggiBarang))}
      ${sek('Underpass (opsional)')}
      ${isian('underpass', 'Nomor bay underpass (mis. 2;5)', m.underpass || '', '')}${isian('tinggiUnderpass', 'Tinggi bebas underpass', t(m.tinggiUnderpass))}
      ${sek('Harga & pembelian')}
      ${isian('harga', 'Harga per rak (Rp)', m.harga ? nf(m.harga) : '', '')}${isian('link', 'Link pembelian', m.link || '', '')}
      ${cek('label', 'Tampilkan label harga rak ini', m.label !== false)}
      ${jumlah > 1 ? cek('semua', `Terapkan ukuran ke semua ${jumlah} rak sejenis`, false) : ''}
      ${rakLain ? cek('semuaRak', `Samakan clearance, beam, pallet & barang di semua ${rakLain + jumlah} rak (jumlah bay dan level tetap)`, false) : ''}
      </div><div class="modal-live"></div><div class="modal-error"></div>
      <div class="modal-actions"><button type="button" class="modal-cancel">Batal</button><button type="submit" class="modal-ok">Terapkan</button></div></form>`;
    document.body.appendChild(back);
    const form = back.querySelector('form');
    const list = back.querySelector('.level-list');
    const el = (k) => form.querySelector(`[data-key="${k}"]`);
    const gambarLevel = (fokus) => {
      list.innerHTML = tinggi.map((h, i) => `<div class="level-row"><span>Level ${i + 1}: ${i ? `beam level ${i} → beam level ${i + 1}` : 'lantai → atas beam pertama'}</span><span class="modal-input"><input type="text" data-level="${i}" value="${esc(typeof h === 'number' ? t(h) : h)}"/><em>m</em></span><button type="button" data-hapus="${i}" title="Hapus level ini" ${tinggi.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('');
      if (fokus !== undefined) {
        const x = list.querySelector(`[data-level="${fokus}"]`);
        x.focus();
        x.select();
        x.scrollIntoView({ block: 'nearest' });
      }
    };
    const baca = () => {
      const n = (k) => bersih(el(k).value);
      const v = {};
      for (const k of ['panjangBay', 'kedalaman', 'tinggiBalok', 'tinggiTiang', 'paletP', 'paletL', 'tebalPalet', 'clearance', 'barangP', 'barangL', 'tinggiBarang', 'tinggiUnderpass']) v[k] = n(k);
      v.bay = Math.round(n('bay'));
      v.paletPerBay = Math.round(n('paletPerBay'));
      for (const k of ['lantaiDasar', 'tampilkanPalet', 'label']) v[k] = el(k).checked;
      v.underpass = el('underpass').value.trim();
      v.jenisMuatan = el('jenisMuatan').value;
      v.jenisPalet = el('jenisPalet').value;
      v.harga = angkaHarga(el('harga').value);
      v.link = linkSah(el('link').value);
      v.semua = !!el('semua')?.checked;
      v.semuaRak = !!el('semuaRak')?.checked;
      v.h = tinggi.map((h) => (typeof h === 'number' ? h : bersih(h)));
      return v;
    };
    const salah = (v) => {
      const batas = [['panjangBay', 0.5, 6, 'Panjang beam'], ['kedalaman', 0.3, 3, 'Lebar frame'], ['bay', 1, 100, 'Jumlah bay'], ['paletPerBay', 1, 8, 'Pallet per beam'], ['tinggiBalok', 0.03, 0.4, 'Tinggi profil beam'], ['tinggiTiang', 0, 40, 'Tinggi tiang'], ['paletP', 0.2, 3, 'Panjang pallet'], ['paletL', 0.2, 3, 'Lebar pallet'], ['tebalPalet', 0.02, 0.5, 'Tinggi pallet'], ['clearance', 0, 1, 'Clearance'], ['barangP', 0.05, 3, 'Panjang barang'], ['barangL', 0.05, 3, 'Lebar barang'], ['tinggiBarang', 0.05, 5, 'Tinggi barang'], ['tinggiUnderpass', 1, 15, 'Tinggi underpass']];
      for (const [k, a, b, nama] of batas) if (!(v[k] >= a && v[k] <= b)) return `${nama}: isi angka ${nf(a, 2)}–${nf(b, 2)}`;
      const i = v.h.findIndex((h) => !(h > 0.2 && h < 15));
      if (i >= 0) return `Tinggi level ${i + 1}: isi angka 0,2–15 m`;
      return '';
    };
    const params = (v) => ({
      ...d.meta, ...v,
      level: v.h.length, level1: v.h[0], beamToBeam: v.h.slice(1).join(';'), tinggiMaks: 0, tinggi: 0,
      // barang yang sama dengan palet tetap mengikuti ukuran palet
      barangL: Math.abs(v.barangL - v.paletL) < 1e-6 ? 0 : v.barangL,
      barangP: Math.abs(v.barangP - v.paletP) < 1e-6 ? 0 : v.barangP,
    });
    const info = () => {
      const v = baca();
      const box = back.querySelector('.modal-live');
      const err = salah(v);
      if (err) return (box.textContent = box.dataset.isi = err);
      const p = params(v);
      const lvl = hitungLevel(p).elevasi;
      const tingkat = lvl.length + (v.lantaiDasar ? 1 : 0);
      // ruang di bawah beam ke-(i+1) harus muat palet + barang di lantai / level sebelumnya
      const bebas = ruangBebas(v.h, v);
      const nomor = (f) => bebas.map((x, i) => (x !== null && f(x) ? i + 1 : 0)).filter(Boolean).join(', ');
      const tabrak = nomor((x) => x < -1e-6);
      const kurang = nomor((x) => x >= -1e-6 && x < v.clearance - 1e-6);
      const ada = bebas.filter((x) => x !== null);
      const [bMin, bMaks] = [Math.min(...ada), Math.max(...ada)];
      const pendek = v.tinggiTiang > 0 && v.tinggiTiang < lvl[lvl.length - 1] - 1e-6;
      const masalah = [
        tabrak && `Barang menabrak beam di level ${tabrak}`,
        kurang && `Jarak di atas barang kurang dari ${nf(v.clearance, 2)} m di level ${kurang}`,
        pendek && `Tiang ${nf(v.tinggiTiang, 2)} m lebih rendah dari beam teratas ${nf(lvl[lvl.length - 1], 2)} m`,
      ].filter(Boolean);
      const muatLebar = v.paletPerBay * v.paletL <= v.panjangBay + 1e-6;
      const up = new Set(daftarBulat(v.underpass).filter((x) => x >= 1 && x <= v.bay)).size;
      const atas = lvl.filter((z) => z - v.tinggiBalok >= v.tinggiUnderpass - 1e-6).length;
      const pp = v.bay * v.paletPerBay * tingkat - up * v.paletPerBay * (tingkat - atas);
      const html = `Atas beam: <b>${lvl.map((z) => nf(z, 2)).join(' · ')}</b> m · tinggi tiang ${nf(v.tinggiTiang > 0 ? v.tinggiTiang : lvl[lvl.length - 1] + 0.5, 2)} m<br>Panjang rak ${nf(v.bay * (v.panjangBay + 0.09) + 0.09, 2)} m · <b>${nf(pp)} posisi palet</b>${v.harga ? ` · ${rp(v.harga)} per rak` : ''}
        <br>${teksIsiPalet(p)}
        ${ada.length ? `<br>Jarak barang ke beam di atasnya: <b>${bMaks - bMin < 5e-4 ? nf(bMin, 3) : `${nf(bMin, 3)}–${nf(bMaks, 3)}`} m</b> · puncak barang teratas ${nf(lvl[lvl.length - 1] + v.tebalPalet + v.tinggiBarang, 2)} m` : ''}
        ${masalah.length ? `<br><span class="warn">${masalah.join('. ')}.</span> <button type="button" class="level-pas">Sesuaikan otomatis</button>` : ''}${muatLebar ? '' : `<br><span class="warn">${v.paletPerBay} pallet selebar ${nf(v.paletL, 2)} m tidak muat di beam ${nf(v.panjangBay, 2)} m.</span>`}`;
      // hanya digambar ulang bila isinya berubah, supaya tombol di dalamnya tidak hilang saat sedang diklik
      if (box.dataset.isi !== html) box.innerHTML = box.dataset.isi = html;
    };
    const tutup = () => back.remove();
    // tinggi level mengikuti isian pallet, barang, clearance, dan beam
    const ikutkan = () => {
      const v = baca();
      const perlu = butuhLevel(v);
      if (![v.tebalPalet, v.tinggiBarang, v.clearance, v.tinggiBalok].every((x) => x >= 0) || !(perlu > 0.2 && perlu < 15)) return;
      tinggi = sesuaikanLevel(dasar.map((h) => (typeof h === 'number' ? h : bersih(h))), v.lantaiDasar, perluAwal, perlu);
      gambarLevel();
    };
    for (const k of ['tebalPalet', 'tinggiBarang', 'clearance', 'tinggiBalok']) el(k).addEventListener('input', ikutkan);
    el('lantaiDasar').addEventListener('change', ikutkan);
    back.querySelector('.modal-live').addEventListener('click', (e) => {
      if (!e.target.classList.contains('level-pas')) return;
      ikutkan();
      const v = baca();
      const atas = v.h.reduce((s, h) => s + h, 0);
      if (v.tinggiTiang > 0 && v.tinggiTiang < atas) el('tinggiTiang').value = t(Math.ceil((atas + 0.2) * 10 - 1e-6) / 10);
      info();
    });
    list.addEventListener('input', (e) => {
      if (e.target.dataset.level !== undefined) tinggi[+e.target.dataset.level] = dasar[+e.target.dataset.level] = e.target.value;
    });
    list.addEventListener('click', (e) => {
      const i = e.target.dataset.hapus;
      if (i === undefined) return;
      tinggi.splice(+i, 1);
      dasar.splice(+i, 1);
      gambarLevel();
      info();
    });
    back.querySelector('.level-tambah').addEventListener('click', () => {
      tinggi.push(tinggi[tinggi.length - 1] ?? 1.6);
      dasar.push(dasar[dasar.length - 1] ?? 1.6);
      gambarLevel(tinggi.length - 1); // langsung minta tinggi level baru
      info();
    });
    form.addEventListener('input', info);
    form.addEventListener('change', info);
    back.querySelector('.modal-cancel').addEventListener('click', tutup);
    back.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') tutup();
    });
    back.addEventListener('mousedown', (e) => {
      if (e.target === back) tutup();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = baca();
      const err = salah(v);
      if (err) return (back.querySelector('.modal-error').textContent = err);
      tutup();
      if (!this.root.instances.has(iid)) return;
      const { h, semua, semuaRak, ...rest } = v;
      const p = params(v);
      delete p.h;
      delete p.semua;
      delete p.semuaRak;
      const before = this.root.snapshot();
      const hasil = buildRack(p);
      hasil.meta.asli = false;
      const ids = this.sasaran(iid, semua);
      this.gantiDef(d.id, hasil.model, hasil.meta, hasil.nama, ids);
      const lain = semuaRak ? this.samakanRak(p, this.root.instances.get(iid).defId) : 0;
      this.lastRack = { ...p, harga: undefined, link: undefined };
      ingat('rak-selective', { harga: rest.harga, link: rest.link });
      this.commit(before);
      this.flash(lain ? `${nf(lain + ids.length)} rak diperbarui` : `Rak diperbarui: ${nf(hasil.meta.posisiPalet)} posisi palet`);
    });
    gambarLevel();
    info();
    el('panjangBay').focus();
    el('panjangBay').select();
  },

  // ---------- label harga di gambar ----------
  setLabelHarga(on) {
    this.labelHarga = on;
    try { localStorage.setItem('esa.label', on ? '1' : '0'); } catch {}
    const c = document.querySelector('.lib-check input');
    if (c) c.checked = on;
    this.drawDims();
  },

  labelBarangSVG() {
    if (!this.labelHarga || this.ctx) return '';
    const v = this.viewer;
    this.kotakDef ||= new WeakMap();
    const list = [];
    for (const i of this.root.instances.values()) {
      if (i.hidden) continue;
      const d = this.root.defs.get(i.defId);
      const m = d?.meta;
      if (!m || m.label === false || !(m.harga > 0)) continue;
      let b = this.kotakDef.get(d.model);
      if (!b) this.kotakDef.set(d.model, (b = d.model.bounds()));
      if (!b) continue;
      const p = new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z).applyMatrix4(new THREE.Matrix4().fromArray(i.m));
      const s = v.toScreen(p);
      if (s.behind || s.x < 0 || s.y < 0 || s.x > v.width || s.y > v.height) continue;
      list.push({ s, m, d, jarak: p.distanceToSquared(v.camera.position) });
    }
    list.sort((a, b) => a.jarak - b.jarak);
    const terisi = [];
    let out = '';
    for (const { s, m, d } of list) {
      if (terisi.length >= 120) break;
      const nama = m.namaBarang || (m.jenis === 'rak' ? 'Rak selective' : d.name);
      const teks = `${nama.length > 26 ? nama.slice(0, 25) + '…' : nama} · ${singkatRp(m.harga)}`;
      const w = teks.length * 6.3 + 14;
      const tabrak = (yy) => terisi.some((r) => Math.abs(r.x - s.x) < (r.w + w) / 2 && Math.abs(r.y - yy) < 20);
      let y = s.y - 24;
      for (let naik = 0; naik < 3 && tabrak(y); naik++) y -= 22; // geser ke atas bila bertumpuk
      if (tabrak(y)) continue;
      terisi.push({ x: s.x, y, w });
      out += `<g class="label harga"><line class="leader" x1="${s.x.toFixed(1)}" y1="${s.y.toFixed(1)}" x2="${s.x.toFixed(1)}" y2="${(y + 9).toFixed(1)}"/><rect class="lbl" x="${(s.x - w / 2).toFixed(1)}" y="${(y - 10).toFixed(1)}" width="${w.toFixed(1)}" height="19" rx="4"/><text x="${s.x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${esc(teks)}</text></g>`;
    }
    return out;
  },

  bukaLink(iid = [...this.sel.instances][0]) {
    const m = this.root.defs.get(this.root.instances.get(iid)?.defId)?.meta;
    const url = linkSah(m?.link);
    if (!url) return this.flash('Benda ini belum punya link pembelian');
    if (window.esa?.openLink) window.esa.openLink(url);
    else window.open(url, '_blank', 'noopener');
  },

  // ---------- tabel harga & RAB ----------
  daftarRab() {
    const rows = daftarBarang(this.root);
    if (!rows.length) return this.flash('Belum ada benda di layout. Taruh dari Pustaka dulu.');
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    let kat = '';
    const isi = rows.map((r, i) => {
      const head = r.kategori !== kat ? `<tr class="kat"><td colspan="6">${esc((kat = r.kategori))}</td></tr>` : '';
      return `${head}<tr data-i="${i}"><td>${esc(r.nama)}</td><td class="num">${nf(r.qty)}</td><td><input type="text" data-f="harga" value="${r.harga ? nf(r.harga) : ''}" placeholder="Rp"/></td><td class="num total"></td><td><input type="text" data-f="link" value="${esc(r.link)}" placeholder="https://…"/></td><td class="num"><input type="checkbox" data-f="rab" ${r.rab ? 'checked' : ''}/></td></tr>`;
    }).join('');
    back.innerHTML = `<form class="modal rab"><h2>Harga, Link &amp; RAB</h2><p class="modal-note">Isi harga satuan dan link pembelian; RAB ikut diekspor ke Excel per kategori.</p>
      <div class="modal-body"><table><thead><tr><th>Benda</th><th>Jumlah</th><th>Harga satuan</th><th>Total</th><th>Link pembelian</th><th>RAB</th></tr></thead><tbody>${isi}</tbody></table></div>
      <div class="modal-live"></div><div class="modal-actions"><button type="button" class="modal-cancel">Batal</button><button type="submit" class="modal-ok">Simpan</button></div></form>`;
    document.body.appendChild(back);
    const form = back.querySelector('form');
    const trs = [...form.querySelectorAll('tr[data-i]')];
    const baca = () => trs.map((tr) => ({ ...rows[+tr.dataset.i], harga: angkaHarga(tr.querySelector('[data-f=harga]').value), link: linkSah(tr.querySelector('[data-f=link]').value), rab: tr.querySelector('[data-f=rab]').checked }));
    const hitung = () => {
      const v = baca();
      trs.forEach((tr, i) => (tr.querySelector('.total').textContent = v[i].harga ? nf(v[i].qty * v[i].harga) : '—'));
      const kosong = v.filter((r) => r.rab && !r.harga).length;
      form.querySelector('.modal-live').innerHTML = `<b>Total RAB: ${rp(totalRab(v))}</b>${kosong ? ` · ${kosong} jenis belum berharga` : ''}`;
    };
    form.addEventListener('input', hitung);
    form.addEventListener('change', hitung);
    const tutup = () => back.remove();
    back.querySelector('.modal-cancel').addEventListener('click', tutup);
    back.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') tutup();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = baca();
      tutup();
      const before = this.root.snapshot();
      for (const r of v) {
        const d = this.root.defs.get(r.defId);
        if (!d) continue;
        d.meta = { ...(d.meta || {}), harga: r.harga, link: r.link, rab: r.rab };
        ingat(kunciMeta(d.meta), { harga: r.harga, link: r.link });
      }
      this.commit(before);
      this.flash(`Harga disimpan. Total RAB ${rp(totalRab(v))}`, 4000);
    });
    hitung();
  },

  hitungKebutuhan() {
    let luas = floorArea(this.root);
    let catatan = '';
    if (!(luas > 0)) {
      const b = this.root.bounds();
      luas = b ? (b.max.x - b.min.x) * (b.max.y - b.min.y) : 0;
      catatan = ' (dari kotak batas model; gambar lantai gudang agar tepat)';
    }
    const k = kebutuhan(this.root, luas);
    const note = `Luas lantai ${nf(luas, 1)} m²${catatan}.<br><br><table class="kebutuhan"><tr><th>Perlengkapan</th><th>Perlu</th><th>Ada</th><th>Kurang</th><th>Dasar</th></tr>${k.item.map((x) => `<tr><td>${x.nama}</td><td>${nf(x.perlu)}</td><td>${nf(x.ada)}</td><td><b>${nf(Math.max(0, x.perlu - x.ada))}</b></td><td>${x.dasar}</td></tr>`).join('')}</table>
      <br>Daya terpasang <b>${nf(k.listrik.kwTerpasang, 2)} kW</b> · daya tersambung ±<b>${nf(k.listrik.kva, 1)} kVA</b><br>Pemakaian ±${nf(k.listrik.kwhBulan)} kWh per bulan ≈ <b>${rp(Math.round(k.listrik.biayaBulan))}</b><br><br><small>Perkiraan awal, bukan desain instalasi. Rincian dan asumsinya ikut di Excel.</small>`;
    showDialog({ title: 'Hitung Kebutuhan', note, fields: [], ok: 'Tutup', wide: true });
  },
};
