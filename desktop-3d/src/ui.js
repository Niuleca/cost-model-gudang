// Antarmuka utama: bilah atas, palet alat, panel kanan (info, peringatan, lapisan, adegan, gaya,
// bayangan & kabut, outliner, instruktur), bilah status, serta perintah CAD, simulasi, dan penawaran.
import * as THREE from 'three';
import { ICONS } from './icons.js';
import { showDialog } from './dialog.js';
import { LAPISAN_BAWAAN, lapisanBawaan, lapisanInstance } from './lapisan.js';
import { periksaAturan, ATURAN_AWAL } from './aturan.js';
import { isiPalet, RACK_DEFAULTS } from './rack.js';
import { AXES, ASAL } from './inference.js';
import { eksporCad, bacaCad, modelCad } from './cad.js';
import { jarakLayout, simulasi, SIMULASI_AWAL, hitungPenawaran, lembarPenawaran, TARIF_AWAL } from './penawaran.js';
import { formatLength, getUnit, UNITS } from './units.js';
import * as A from './alatbaru.js';

const BILAH_STANDAR = [
  ['new', 'Baru (Ctrl+N)', 'newFile'], ['open', 'Buka (Ctrl+O)', 'openFile'], ['save', 'Simpan (Ctrl+S)', 'saveFile'], '|',
  ['undo', 'Urungkan (Ctrl+Z)', 'undo'], ['redo', 'Ulangi (Ctrl+Y)', 'redo'], '|',
  ['iso', 'Pandangan iso', (a) => a.setView('iso')], ['top', 'Pandangan atas (denah)', (a) => a.setView('atas')], ['front', 'Pandangan depan', (a) => a.setView('depan')], ['extents', 'Zoom semua (Shift+Z)', 'zoomAll'], '|',
  ['grup', 'Buat grup (Ctrl+G)', (a) => a.makeDefinition('group')], ['component', 'Buat komponen (G)', (a) => a.makeDefinition('component')], ['addcomp', 'Tambah dari pustaka komponen', (a) => a.showPanelSection('library')], '|',
  ['excel', 'Ekspor Rak & Palet ke Excel', 'exportExcel'], ['image', 'Ekspor gambar PNG', 'exportImage'],
];

const BILAH_GUDANG = [
  ['gRak', 'Buat rak palet', 'createRack'], ['gMassal', 'Rak massal di area', (a) => a.rakMassal(false)], ['gBlok', 'Blok tumpuk di area', (a) => a.blokTumpuk(false)], ['gGrid', 'Grid kolom / pilar', 'gridKolom'], '|',
  ['gBangunan', 'Bangunan gudang (lantai, dinding, kolom)', 'buatBangunan'], ['gAtap', 'Atap + rangka', 'buatAtapArea'], ['gLantai', 'Lantai', 'buatLantaiArea'], ['gMezz', 'Mezzanine', 'buatMezzanineArea'], ['gOffice', 'Office', 'buatOfficeArea'], ['gDock', 'Loading dock', 'buatDockGaris'], ['gPintu', 'Pintu', 'buatPintu'], ['gRamp', 'Ramp', 'buatRampGaris'], '|',
  ['gArea', 'Area segregasi', 'buatAreaTanda'], ['gGang', 'Marka gang', 'buatGangGaris'], ['gJalur', 'Jalur pejalan kaki', 'buatJalurGaris'], ['gArsir', 'Area arsir', 'buatArsirArea'], '|',
  ['gForklift', 'Forklift / alat angkut', 'pilihAlatAngkut'], ['gOrang', 'Tambah orang', 'createPeople'], ['gLampu', 'Tambah lampu', 'createLamp'], '|',
  ['gWifi', 'Access point WiFi', (a) => a.taruhBarang('wifi', true)], ['gCctv', 'CCTV', (a) => a.taruhBarang('cctv', true)], ['gListrik', 'Panel & stop kontak listrik', 'pilihListrik'], '|',
  ['gPeringatan', 'Periksa aturan gudang', 'tampilPeringatan'], ['section', 'Bidang potong', (a) => a.setTool('section'), 'section'], '|',
  ['gWizard', 'Wizard layout otomatis', 'wizardLayout'], ['gChart', 'Simulasi alat angkut & dock', 'dialogSimulasi'], ['gQuote', 'Buat penawaran (Excel)', 'dialogPenawaran'], ['gCad', 'Ekspor DWG / DXF / 3D', 'dialogEkspor'], ['walk', 'Jalan di dalam model', (a) => a.mulaiJalan(), 'walk'],
];

// palet dua kolom: [ikon/alat, judul, pintasan]
export const PALET = [
  ['select', 'Pilih', 'Spasi'], ['lasso', 'Lasso', ''],
  ['paint', 'Cat (warna & material)', 'B'], ['erase', 'Hapus', 'E'],
  ['line', 'Garis', 'L'], ['freehand', 'Garis bebas', ''],
  ['rect', 'Persegi panjang', 'R'], ['rrect', 'Persegi panjang miring', ''],
  ['circle', 'Lingkaran', 'C'], ['polygon', 'Poligon', ''],
  ['arcc', 'Busur dari pusat', ''], ['arc', 'Busur 2 titik', 'A'],
  ['arc3', 'Busur 3 titik', ''], ['pie', 'Juring (pie)', ''],
  ['move', 'Pindah / Salin', 'M'], ['pushpull', 'Tarik/Dorong (Push/Pull)', 'P'],
  ['rotate', 'Putar', 'Q'], ['followme', 'Ikuti jalur (Follow Me)', ''],
  ['scale', 'Skala', 'S'], ['offset', 'Offset', 'F'],
  ['tape', 'Meteran & garis bantu', 'T'], ['dim', 'Ukuran (dimensi)', 'D'],
  ['protractor', 'Busur derajat', ''], ['text', 'Teks keterangan', ''],
  ['axes', 'Sumbu gambar', ''], ['tulisan', 'Tulisan 3D', ''],
  ['orbit', 'Orbit', 'O'], ['pan', 'Geser pandangan', 'H'],
  ['zoom', 'Zoom', 'Z'], ['zoomwin', 'Zoom jendela', ''],
  ['extents', 'Zoom semua', 'Shift+Z'], ['section', 'Bidang potong', ''],
  ['posisi', 'Posisi kamera', ''], ['walk', 'Jalan', ''],
  ['look', 'Lihat sekeliling', ''], ['celah', 'Jarak otomatis', 'J'],
];

export const JUDUL_ALAT = { ...Object.fromEntries(PALET.map(([id, j]) => [id, j])), place: 'Menaruh benda', area: 'Gambar area', titik: 'Titik-titik di lantai' };

export const ALAT_BARU = {
  lasso: A.LassoTool, freehand: A.FreehandTool, rrect: A.RotRectTool, arcc: A.CenterArcTool, pie: A.PieTool, arc3: A.Arc3Tool,
  followme: A.FollowMeTool, protractor: A.ProtractorTool, axes: A.AxesTool, section: A.SectionTool, posisi: A.PositionCameraTool,
  walk: A.WalkTool, look: A.LookTool, titik: A.TitikTool,
};

const SEKSI_AWAL = { info: true, warn: true, lapisan: true, material: false, komponen: false, adegan: false, gaya: false, bayangan: false, outliner: false, instruktur: true };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nf = (v, d = 0) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
const lapisanBaru = () => LAPISAN_BAWAAN.map((l) => ({ id: l.id, nama: l.nama, warna: l.warna, tampak: true }));

export const UI = {
  // ---------- keadaan awal (dipanggil sebelum refresh pertama) ----------
  siapkanDokumen() {
    this.lapisan = lapisanBaru();
    this.lapisanAktif = 'umum';
    this.adegan = [];
    this.aturan = { ...ATURAN_AWAL };
    this.peringatan = [];
    this.viewer.tampak = (inst, def) => this.lapisanTampak(inst.lapis || lapisanBawaan(def.meta));
  },

  dataTambahan() {
    const ubahLapisan = this.lapisan.some((l) => !l.tampak) || this.lapisan.length > LAPISAN_BAWAAN.length;
    const beda = Object.keys(ATURAN_AWAL).some((k) => this.aturan[k] !== ATURAN_AWAL[k]);
    return {
      ...(ubahLapisan ? { lapisan: this.lapisan } : {}),
      ...(this.lapisanAktif !== 'umum' ? { lapisanAktif: this.lapisanAktif } : {}),
      ...(this.adegan.length ? { adegan: this.adegan } : {}),
      ...(beda ? { aturan: this.aturan } : {}),
    };
  },

  muatTambahan(j) {
    this.siapkanDokumen();
    for (const l of j.lapisan || []) {
      const ada = this.lapisan.find((x) => x.id === l.id);
      if (ada) ada.tampak = l.tampak !== false;
      else this.lapisan.push({ id: String(l.id), nama: String(l.nama), warna: /^#[0-9a-f]{6}$/i.test(l.warna) ? l.warna : '#6b7078', tampak: l.tampak !== false });
    }
    if (this.lapisan.some((l) => l.id === j.lapisanAktif)) this.lapisanAktif = j.lapisanAktif;
    this.adegan = Array.isArray(j.adegan) ? j.adegan : [];
    this.aturan = { ...ATURAN_AWAL, ...(j.aturan || {}) };
    this.viewer.sembunyiLepas = !this.lapisanTampak('umum');
  },

  // sumbu & potongan kembali normal saat dokumen diganti
  resetPandangan() {
    this.aturSumbu(new THREE.Vector3(), 0);
    this.viewer.setPotongan(null);
  },

  // ---------- bilah atas & palet ----------
  buatBilah() {
    const isi = (el, daftar) => {
      for (const it of daftar) {
        if (it === '|') {
          el.insertAdjacentHTML('beforeend', '<div class="tsep"></div>');
          continue;
        }
        const [ikon, judul, aksi, alat] = it;
        const b = this.iconButton(ikon, judul, () => (typeof aksi === 'string' ? this[aksi]() : aksi(this)));
        if (alat) b.dataset.tool = alat;
        el.appendChild(b);
      }
    };
    isi($('bar-std'), BILAH_STANDAR);
    isi($('bar-gudang'), BILAH_GUDANG);
    const tb = $('toolbar');
    for (const [id, judul, pintas] of PALET) {
      const label = pintas ? `${judul} (${pintas})` : judul;
      const perintah = id === 'extents' ? () => this.zoomAll() : id === 'tulisan' ? () => this.buatTulisan() : id === 'walk' ? () => this.mulaiJalan() : null;
      const b = this.iconButton(id, label, perintah || (() => this.setTool(id)));
      if (id !== 'extents' && id !== 'tulisan') b.dataset.tool = id;
      tb.appendChild(b);
    }
  },

  // ---------- panel kanan ----------
  siapkanPanel() {
    let buka = {};
    try {
      buka = JSON.parse(localStorage.getItem('esa.panel') || '{}');
    } catch {}
    this.seksi = { ...SEKSI_AWAL, ...buka };
    document.querySelectorAll('#panel .sec').forEach((el) => {
      const id = el.dataset.sec;
      el.classList.toggle('open', !!this.seksi[id]);
      el.querySelector('h3').addEventListener('click', () => this.bukaSeksi(id, !this.seksi[id]));
    });
    $('status-warn').addEventListener('click', () => this.tampilPeringatan());
    this.siapkanGaya();
    this.siapkanSuasana();
  },

  bukaSeksi(id, ya = true) {
    this.seksi[id] = ya;
    document.querySelector(`#panel .sec[data-sec="${id}"]`)?.classList.toggle('open', ya);
    try {
      localStorage.setItem('esa.panel', JSON.stringify(this.seksi));
    } catch {}
    if (ya && id === 'outliner') this.gambarOutliner();
    if (ya && id === 'gaya') this.segarkanGaya();
  },

  showPanelSection(id) {
    if (document.body.classList.contains('no-panel')) this.togglePanel();
    const el = $(id) || document.querySelector(`#panel .sec[data-sec="${id}"]`);
    const sec = el?.closest('.sec');
    if (!sec) return;
    this.bukaSeksi(sec.dataset.sec, true);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  // dipanggil di akhir setiap refresh
  segarkanPanel() {
    this.gambarKapasitas();
    this.gambarLapisan();
    this.gambarAdegan();
    if (this.seksi?.outliner) this.gambarOutliner();
  },

  refreshPanel() {
    this.segarkanPanel();
    if (this.seksi?.gaya) this.segarkanGaya();
  },

  // posisi palet & CBM dari sebuah daftar instance
  kapasitas(ids = this.root.instances.keys()) {
    let pp = 0;
    let cbm = 0;
    const perDef = new Map();
    for (const id of ids) {
      const inst = this.root.instances.get(id);
      const meta = inst && this.root.defs.get(inst.defId)?.meta;
      if (!meta || (meta.jenis !== 'rak' && meta.jenis !== 'blok')) continue;
      let c = perDef.get(inst.defId);
      if (c === undefined) perDef.set(inst.defId, (c = this.mapping?.cbm > 0 ? this.mapping.cbm : Math.round(isiPalet({ ...RACK_DEFAULTS, ...meta }).cbm * 100) / 100));
      pp += meta.posisiPalet || 0;
      cbm += (meta.posisiPalet || 0) * c;
    }
    return { pp, cbm };
  },

  gambarKapasitas() {
    const dipilih = this.sel.instances.size;
    const k = this.kapasitas(dipilih ? this.sel.instances : undefined);
    let html = row('Posisi palet', nf(k.pp)) + row('Kapasitas', nf(k.cbm, 1) + ' CBM');
    if (dipilih && !this.ctx) {
      const lapis = new Set([...this.sel.instances].map((id) => lapisanInstance(this.root, this.root.instances.get(id))));
      const satu = lapis.size === 1 ? [...lapis][0] : '';
      html += row('Lapisan', `<select id="info-lapis">${satu ? '' : '<option value="" selected>(campur)</option>'}${this.lapisan.map((l) => `<option value="${esc(l.id)}"${l.id === satu ? ' selected' : ''}>${esc(l.nama)}</option>`).join('')}</select>`);
    }
    $('info-kapasitas').innerHTML = html;
    $('info-lapis')?.addEventListener('change', (e) => this.pindahLapisan(e.target.value));
    const semua = dipilih ? this.kapasitas() : k;
    $('status-pp').textContent = `${nf(semua.pp)} posisi palet · ${nf(semua.cbm, 1)} CBM`;
  },

  pindahLapisan(id) {
    if (!id || !this.sel.instances.size) return;
    const before = this.root.snapshot();
    for (const iid of this.sel.instances) this.root.instances.get(iid).lapis = id;
    this.commit(before);
  },

  // ---------- lapisan ----------
  lapisanTampak(id) {
    const l = this.lapisan?.find((x) => x.id === id);
    return l ? l.tampak : true;
  },

  terlihat(iid) {
    const inst = this.root.instances.get(iid);
    return !!inst && !inst.hidden && this.lapisanTampak(lapisanInstance(this.root, inst));
  },

  gambarLapisan() {
    const box = $('lapisan');
    if (!box) return;
    const n = new Map();
    for (const i of this.root.instances.values()) {
      const id = lapisanInstance(this.root, i);
      n.set(id, (n.get(id) || 0) + 1);
    }
    box.innerHTML = this.lapisan
      .map((l) => `<div class="baris${l.id === this.lapisanAktif ? ' pilih' : ''}" data-l="${esc(l.id)}"><button data-mata title="Tampilkan / sembunyikan">${ICONS[l.tampak ? 'mata' : 'mataTutup']}</button><span class="kotak-warna" style="background:${l.warna}"></span><span class="nama">${esc(l.nama)}${l.id === this.lapisanAktif ? ' ●' : ''}</span><small>${n.get(l.id) || ''}</small></div>`)
      .join('') + '<div class="baris-tombol"><button class="tombol" data-tambah>+ Lapisan</button><button class="tombol" data-hapus>Hapus aktif</button></div>';
    box.querySelectorAll('[data-l]').forEach((el) => {
      const id = el.dataset.l;
      el.querySelector('[data-mata]').addEventListener('click', (e) => {
        e.stopPropagation();
        this.ubahLapisanTampak(id);
      });
      el.addEventListener('click', () => {
        this.lapisanAktif = id;
        this.gambarLapisan();
      });
      el.addEventListener('dblclick', () => this.pilihLapisan(id));
    });
    box.querySelector('[data-tambah]').addEventListener('click', () => this.tambahLapisan());
    box.querySelector('[data-hapus]').addEventListener('click', () => this.hapusLapisan());
  },

  ubahLapisanTampak(id) {
    const l = this.lapisan.find((x) => x.id === id);
    if (!l) return;
    l.tampak = !l.tampak;
    this.viewer.sembunyiLepas = !this.lapisanTampak('umum');
    this.setDirty(true);
    this.refresh();
  },

  pilihLapisan(id) {
    if (this.ctx) this.exitEdit(false);
    this.clearSelection(false);
    for (const i of this.root.instances.values()) if (this.terlihat(i.id) && lapisanInstance(this.root, i) === id) this.sel.instances.add(i.id);
    this.setTool('select');
    this.refresh();
  },

  async tambahLapisan() {
    const r = await showDialog({ title: 'Lapisan Baru', fields: [{ key: 'nama', label: 'Nama lapisan', type: 'text', value: `Lapisan ${this.lapisan.length + 1}` }, { key: 'warna', label: 'Warna', type: 'warna', value: '#1d7874' }], ok: 'Buat' });
    if (!r || !String(r.nama).trim()) return;
    const id = 'l' + Date.now().toString(36);
    this.lapisan.push({ id, nama: String(r.nama).trim(), warna: r.warna, tampak: true });
    this.lapisanAktif = id;
    this.setDirty(true);
    this.gambarLapisan();
    this.flash('Lapisan aktif: benda baru masuk ke sini');
  },

  hapusLapisan() {
    const id = this.lapisanAktif;
    if (LAPISAN_BAWAAN.some((l) => l.id === id)) return this.flash('Lapisan bawaan tidak bisa dihapus');
    const before = this.root.snapshot();
    for (const i of this.root.instances.values()) if (i.lapis === id) delete i.lapis;
    this.lapisan = this.lapisan.filter((l) => l.id !== id);
    this.lapisanAktif = 'umum';
    this.commit(before);
    this.flash('Lapisan dihapus; bendanya kembali ke lapisan asal');
  },

  // benda yang baru dibuat masuk ke lapisan aktif (kecuali "Umum": mengikuti jenisnya)
  tandaiLapisanBaru(before) {
    if (this.ctx || this.lapisanAktif === 'umum' || typeof before !== 'string') return;
    const n = before.match(/"n":(\d+)/);
    if (!n) return;
    for (const i of this.root.instances.values()) if (i.id >= +n[1] && !i.lapis) i.lapis = this.lapisanAktif;
  },

  // ---------- peringatan ----------
  jadwalPeriksa(jeda = 500) {
    clearTimeout(this.periksaTimer);
    this.periksaTimer = setTimeout(() => this.jalankanPeriksa(), jeda);
  },

  jalankanPeriksa() {
    try {
      this.peringatan = periksaAturan(this.root, this.aturan);
    } catch (err) {
      console.warn('pemeriksaan aturan gagal', err);
      this.peringatan = [];
    }
    this.gambarPeringatan();
    return this.peringatan;
  },

  gambarPeringatan() {
    const p = this.peringatan;
    $('judul-warn').textContent = `Peringatan (${p.length})`;
    const s = $('status-warn');
    s.textContent = p.length ? `⚠ ${p.length} peringatan` : '✓ Tidak ada peringatan';
    s.className = p.length ? 'warn-text' : 'ok-text';
    const box = $('peringatan');
    box.innerHTML = (p.length ? p.map((w, i) => `<div class="baris" data-w="${i}"><span class="warn-text">⚠</span><span style="flex:1">${esc(w.teks)} <small>(${w.ids.length} benda)</small></span></div>`).join('') : '<div class="ok-text">✓ Semua aturan gudang terpenuhi.</div>') + '<div class="baris-tombol"><button class="tombol" data-batas>Batas aturan…</button></div>';
    box.querySelectorAll('[data-w]').forEach((el) => el.addEventListener('click', () => this.pilihPeringatan(+el.dataset.w)));
    box.querySelector('[data-batas]').addEventListener('click', () => this.dialogAturan());
  },

  pilihPeringatan(i) {
    const w = this.peringatan[i];
    if (!w) return;
    if (this.ctx) this.exitEdit(false);
    this.clearSelection(false);
    w.ids.forEach((id) => this.root.instances.has(id) && this.sel.instances.add(id));
    this.setTool('select');
    this.refresh();
    const b = this.selectionBounds();
    if (b) this.zoomKeArea({ x0: b.min.x, y0: b.min.y, x1: b.max.x, y1: b.max.y });
  },

  tampilPeringatan() {
    this.jalankanPeriksa();
    this.showPanelSection('peringatan');
    this.flash(this.peringatan.length ? `${this.peringatan.length} peringatan, klik di panel kanan untuk melihat bendanya` : 'Semua aturan gudang terpenuhi');
  },

  async dialogAturan() {
    const u = (key, label) => ({ key, label, type: 'number', value: this.aturan[key], satuan: 'm', min: 0, max: 50 });
    const r = await showDialog({ title: 'Batas Aturan Gudang', fields: [u('maksReach', 'Reach truck: lantai ke permukaan palet teratas'), u('minAtap', 'Jarak barang teratas ke atap / lampu'), u('minBalok', 'Ruang di atas barang ke balok'), u('minGang', 'Lebar gang minimum'), u('minUnderpass', 'Tinggi bebas underpass'), u('batasSpacer', 'Celah di bawah ini dianggap row spacer')], ok: 'Simpan' });
    if (!r) return;
    this.aturan = { ...this.aturan, ...r };
    this.setDirty(true);
    this.jalankanPeriksa();
  },

  // ---------- adegan (tampilan tersimpan) ----------
  gambarAdegan() {
    const box = $('adegan');
    box.innerHTML = (this.adegan.length ? this.adegan.map((a, i) => `<div class="baris" data-a="${i}"><span class="nama">${esc(a.nama)}</span><button data-timpa title="Perbarui dengan tampilan sekarang">⟳</button><button data-buang title="Hapus adegan">✕</button></div>`).join('') : '<div class="info"><span class="empty">Belum ada adegan. Atur pandangan lalu simpan.</span></div>') + '<div class="baris-tombol"><button class="tombol" data-baru>+ Adegan</button></div>';
    box.querySelectorAll('[data-a]').forEach((el) => {
      const i = +el.dataset.a;
      el.addEventListener('click', () => this.bukaAdegan(i));
      el.querySelector('[data-timpa]').addEventListener('click', (e) => {
        e.stopPropagation();
        Object.assign(this.adegan[i], this.potretAdegan());
        this.setDirty(true);
        this.flash('Adegan diperbarui');
      });
      el.querySelector('[data-buang]').addEventListener('click', (e) => {
        e.stopPropagation();
        this.adegan.splice(i, 1);
        this.setDirty(true);
        this.gambarAdegan();
      });
    });
    box.querySelector('[data-baru]').addEventListener('click', () => this.tambahAdegan());
  },

  potretAdegan() {
    return { kamera: this.cameraState(), sembunyi: this.lapisan.filter((l) => !l.tampak).map((l) => l.id) };
  },

  tambahAdegan() {
    this.adegan.push({ nama: `Adegan ${this.adegan.length + 1}`, ...this.potretAdegan() });
    this.setDirty(true);
    this.gambarAdegan();
    this.flash('Adegan disimpan');
  },

  bukaAdegan(i) {
    const a = this.adegan[i];
    if (!a) return;
    this.pushCamera();
    for (const l of this.lapisan) l.tampak = !(a.sembunyi || []).includes(l.id);
    this.viewer.sembunyiLepas = !this.lapisanTampak('umum');
    this.setCameraState(a.kamera);
    this.refresh();
  },

  // ---------- gaya ----------
  siapkanGaya() {
    const pilih = (id, opsi) => `<select id="${id}">${opsi.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
    const cek = (id) => `<input type="checkbox" id="${id}" />`;
    $('gaya').innerHTML = `<div class="atur">
      <span>Gaya bidang</span>${pilih('g-gaya', [['tekstur', 'Tekstur'], ['warna', 'Warna'], ['garis', 'Garis tersembunyi'], ['monokrom', 'Monokrom'], ['rangka', 'Rangka'], ['orientasi', 'Orientasi bidang']])}
      <span>Latar</span>${pilih('g-latar', [['abu', 'Abu terang'], ['langit-putih', 'Langit + putih'], ['langit-hitam', 'Langit + hitam'], ['putih', 'Putih'], ['hitam', 'Hitam'], ['krem', 'Krem']])}
      <span>Grid lantai</span>${cek('g-grid')}<span>Sumbu</span>${cek('g-sumbu')}<span>X-ray</span>${cek('g-xray')}<span>Garis bantu</span>${cek('g-bantu')}<span>Garis halus</span>${cek('g-halus')}
    </div><div class="baris-tombol"><button class="tombol" id="g-potong">Hapus bidang potong</button></div>`;
    $('g-gaya').addEventListener('change', (e) => this.setFaceStyle(e.target.value));
    $('g-latar').addEventListener('change', (e) => this.setBackdrop(e.target.value));
    $('g-grid').addEventListener('change', () => this.toggleGrid('grid'));
    $('g-sumbu').addEventListener('change', () => this.toggleGrid('axes'));
    $('g-xray').addEventListener('change', () => this.toggleXray());
    $('g-bantu').addEventListener('change', () => this.toggleGuides());
    $('g-halus').addEventListener('change', () => this.toggleSoft());
    $('g-potong').addEventListener('click', () => this.hapusPotongan());
  },

  segarkanGaya() {
    const v = this.viewer;
    $('g-gaya').value = v.faceStyle;
    $('g-latar').value = v.latar;
    $('g-grid').checked = v.grid.children[0].visible;
    $('g-sumbu').checked = v.grid.children[2].visible;
    $('g-xray').checked = !!v.xray;
    $('g-bantu').checked = v.guidesVisible;
    $('g-halus').checked = !!v.showSoft;
    $('g-potong').disabled = !v.potongan;
  },

  // ---------- bayangan & kabut ----------
  siapkanSuasana() {
    this.suasana = { bayangan: false, jam: 10, kabut: false, jauh: 200 };
    $('bayangan').innerHTML = `<div class="atur">
      <span>Bayangan matahari</span><input type="checkbox" id="s-bayang" />
      <span>Jam <b id="s-jam-teks">10.00</b></span><input type="range" id="s-jam" min="6" max="18" step="0.5" value="10" />
      <span>Kabut</span><input type="checkbox" id="s-kabut" />
      <span>Jarak kabut <b id="s-jauh-teks">200 m</b></span><input type="range" id="s-jauh" min="30" max="800" step="10" value="200" />
    </div>`;
    const ubah = () => this.aturSuasana({ bayangan: $('s-bayang').checked, jam: +$('s-jam').value, kabut: $('s-kabut').checked, jauh: +$('s-jauh').value });
    for (const id of ['s-bayang', 's-kabut']) $(id).addEventListener('change', ubah);
    for (const id of ['s-jam', 's-jauh']) $(id).addEventListener('input', ubah);
  },

  aturSuasana(baru) {
    const s = Object.assign(this.suasana, baru);
    $('s-bayang').checked = s.bayangan;
    $('s-kabut').checked = s.kabut;
    $('s-jam').value = s.jam;
    $('s-jauh').value = s.jauh;
    $('s-jam-teks').textContent = `${String(Math.floor(s.jam)).padStart(2, '0')}.${s.jam % 1 ? '30' : '00'}`;
    $('s-jauh-teks').textContent = `${s.jauh} m`;
    this.viewer.setBayangan({ aktif: s.bayangan, jam: s.jam });
    this.viewer.setKabut({ aktif: s.kabut, jauh: s.jauh });
  },

  // ---------- outliner ----------
  gambarOutliner() {
    const box = $('outliner');
    const baris = [];
    const kel = new Map();
    for (const i of this.root.instances.values()) {
      if (!i.kel) baris.push({ ids: [i.id], i });
      else if (kel.has(i.kel)) kel.get(i.kel).ids.push(i.id);
      else {
        const b = { ids: [i.id], i, grup: true };
        kel.set(i.kel, b);
        baris.push(b);
      }
    }
    const MAKS = 300;
    this.barisOutliner = baris.slice(0, MAKS);
    box.innerHTML = baris.length
      ? '<div class="pohon">' + this.barisOutliner.map((b, n) => {
          const d = this.root.defs.get(b.i.defId);
          const pilih = b.ids.some((id) => this.sel.instances.has(id));
          const tampak = b.ids.some((id) => !this.root.instances.get(id).hidden);
          const nama = b.grup ? `▸ Grup: ${d.name} (${b.ids.length})` : d.name;
          return `<div class="baris${pilih ? ' pilih' : ''}" data-o="${n}"><button data-mata>${ICONS[tampak ? 'mata' : 'mataTutup']}</button><span class="nama" title="${esc(nama)}">${esc(nama)}</span>${b.i.locked ? '🔒' : ''}</div>`;
        }).join('') + '</div>' + (baris.length > MAKS ? `<div class="info"><span class="empty">… ${baris.length - MAKS} baris lagi</span></div>` : '')
      : '<div class="info"><span class="empty">Belum ada grup atau komponen</span></div>';
    box.querySelectorAll('[data-o]').forEach((el) => {
      const b = this.barisOutliner[+el.dataset.o];
      el.querySelector('[data-mata]').addEventListener('click', (e) => {
        e.stopPropagation();
        const sembunyi = b.ids.some((id) => !this.root.instances.get(id).hidden);
        const before = this.root.snapshot();
        b.ids.forEach((id) => (this.root.instances.get(id).hidden = sembunyi));
        this.commit(before);
      });
      el.addEventListener('click', (e) => {
        if (this.ctx) this.exitEdit(false);
        if (!e.shiftKey) this.clearSelection(false);
        b.ids.forEach((id) => this.sel.instances.add(id));
        this.setTool('select');
        this.refresh();
      });
    });
  },

  // ---------- sumbu, potongan, jalan ----------
  aturSumbu(asal, sudut) {
    ASAL.copy(asal);
    AXES.x.dir.set(Math.cos(sudut), Math.sin(sudut), 0);
    AXES.y.dir.set(-Math.sin(sudut), Math.cos(sudut), 0);
    this.viewer.setSumbu(ASAL, sudut);
  },

  potong(n, p) {
    this.viewer.setPotongan(new THREE.Plane(n.clone().negate(), n.dot(p) + 0.003));
    this.flash('Potongan aktif. Ketik jarak untuk menggeser, Ctrl = balik. Matikan: panel Gaya atau Tampilan.', 4500);
    this.refreshPanel();
  },

  hapusPotongan() {
    this.viewer.setPotongan(null);
    this.refreshPanel();
  },

  mulaiJalan() {
    this.pushCamera();
    const v = this.viewer;
    if (v.parallel) this.setParallel(false, false);
    if (v.persp.position.z > 2.5) this.eyeLevel();
    this.setTool('walk');
  },

  // ---------- pilihan cepat bilah GUDANG ----------
  async pilihAlatAngkut() {
    const r = await this.isian('angkut', 'Alat Angkut', [{ key: 'id', label: 'Jenis', type: 'select', value: 'reach-truck', options: [['reach-truck', 'Reach truck'], ['forklift-cb', 'Forklift counter balance'], ['pallet-mover', 'Pallet mover elektrik'], ['hand-pallet', 'Hand pallet'], ['trolley', 'Trolley'], ['wingbox', 'Truk wingbox'], ['kontainer-40', 'Kontainer 40 ft']].map(([value, label]) => ({ value, label })) }]);
    if (r) this.taruhBarang(r.id, true);
  },

  async pilihListrik() {
    const r = await this.isian('listrik', 'Listrik', [{ key: 'id', label: 'Jenis', type: 'select', value: 'panel-box', options: [['panel-box', 'Panel listrik'], ['stop-kontak', 'Stop kontak industri'], ['charger-forklift', 'Charger forklift'], ['genset', 'Genset']].map(([value, label]) => ({ value, label })) }]);
    if (r) this.taruhBarang(r.id, true);
  },

  // ---------- CAD ----------
  async eksporCadBerkas(format) {
    if (this.ctx) this.exitEdit();
    this.flash(`Menyiapkan ${format.toUpperCase()}…`);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const { data } = eksporCad(this.root, format, { tampak: (inst, def) => this.viewer.tampak(inst, def) });
      await this.saveBinary(data, format, `${this.docTitle()}.${format}`, `Gambar ${format.toUpperCase()}`);
    } catch (err) {
      alert(`Ekspor ${format.toUpperCase()} gagal: ${err.message}`);
    }
  },

  async dialogEkspor() {
    const r = await showDialog({ title: 'Ekspor', fields: [{ key: 'f', label: 'Format', type: 'select', value: 'dwg', options: [['dwg', 'DWG (AutoCAD)'], ['dxf', 'DXF (CAD)'], ['obj', 'OBJ (3D)'], ['stl', 'STL (3D, mm)']].map(([value, label]) => ({ value, label })) }], note: 'DWG/DXF berisi garis 3D per lapisan, ukuran dalam meter. Lapisan yang disembunyikan tidak ikut.', ok: 'Ekspor' });
    if (!r) return;
    if (r.f === 'obj') return this.exportFile();
    if (r.f === 'stl') return this.exportSTLFile();
    return this.eksporCadBerkas(r.f);
  },

  async imporCad() {
    const f = await this.pickAsset(['dwg', 'dxf'], 'Gambar CAD');
    if (!f) return;
    let hasil;
    try {
      this.flash('Membaca ' + f.name + '…', 8000);
      await new Promise((r) => setTimeout(r, 30));
      hasil = bacaCad(f.name, f.data);
    } catch (err) {
      return alert('Gambar CAD tidak bisa dibaca: ' + err.message);
    }
    if (!hasil.ruas.length) return alert('Tidak ada garis yang bisa dibaca dari berkas ini.');
    const { x0, y0, x1, y1 } = hasil.kotak;
    const r = await showDialog({
      title: 'Impor Gambar CAD',
      note: `${nf(hasil.ruas.length)} garis terbaca${hasil.penuh ? ' (dipotong, gambarnya terlalu besar)' : ''}.`,
      fields: [
        { key: 'skala', label: 'Satuan gambar CAD', type: 'select', value: String(hasil.skala), options: [['1', 'Meter'], ['0.01', 'Sentimeter'], ['0.001', 'Milimeter'], ['0.0254', 'Inci'], ['0.3048', 'Kaki']].map(([value, label]) => ({ value, label })) },
        { key: 'keAsal', label: 'Geser ke titik asal', type: 'checkbox', value: true },
      ],
      live: (v) => `Ukuran gambar: <b>${nf((x1 - x0) * +v.skala, 2)} × ${nf((y1 - y0) * +v.skala, 2)} m</b>`,
      ok: 'Impor',
    });
    if (!r) return;
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    const model = modelCad(hasil, +r.skala, r.keAsal);
    const defId = this.root.addDefinition(`CAD ${f.name}`, 'component', model, { jenis: 'cad', berkas: f.name });
    const iid = this.root.addInstance(defId, new THREE.Matrix4());
    this.root.instances.get(iid).locked = true;
    this.commit(before);
    this.setView('atas');
    this.zoomAll();
    this.flash('Gambar CAD masuk ke lapisan Impor CAD (terkunci, bisa dipakai menjiplak). Klik kanan › Buka kunci untuk mengubah.', 7000);
  },

  // ---------- simulasi & penawaran ----------
  async dialogSimulasi() {
    const layout = jarakLayout(this.root);
    const alat = { reach: 0, dock: layout.dock };
    for (const i of this.root.instances.values()) {
      const m = this.root.defs.get(i.defId)?.meta;
      if (m?.barang === 'reach-truck') alat.reach++;
    }
    const n = (key, label, satuan, min, max) => ({ key, label, type: 'number', value: this.lastSimulasi?.[key] ?? SIMULASI_AWAL[key], satuan, min, max });
    const r = await showDialog({
      title: 'Simulasi Alat Angkut & Dock',
      note: layout.pp ? `Jarak rata-rata dock ke posisi palet dihitung dari layout: ${nf(layout.jarak, 1)} m${layout.perkiraan ? ' (belum ada loading dock, dianggap di sisi depan)' : ''}.` : 'Belum ada rak di model: dipakai jarak perkiraan 40 m.',
      fields: [n('masuk', 'Palet masuk per hari', '', 0, 100000), n('keluar', 'Palet keluar per hari', '', 0, 100000), n('puncak', 'Faktor puncak', '', 1, 3), n('jam', 'Jam kerja per shift', '', 1, 12), n('shift', 'Jumlah shift', '', 1, 3), n('efisiensi', 'Efisiensi operator (0–1)', '', 0.3, 1), n('kecepatan', 'Kecepatan reach truck', 'm/s', 0.5, 5), n('angkat', 'Kecepatan angkat garpu', 'm/s', 0.1, 1), n('tangani', 'Ambil + taruh per siklus', 'detik', 10, 600), n('paletPerTruk', 'Palet per truk', '', 1, 60), n('menitPerTruk', 'Waktu truk di dock', 'menit', 5, 240)],
      wide: true,
      live: (v) => {
        const s = simulasi(layout, v);
        const kurang = (perlu, ada) => (ada < perlu ? ` <span class="warn">(di layout hanya ${ada})</span>` : ` (di layout ${ada})`);
        return `Siklus ${nf(s.siklus)} detik = <b>${nf(s.ppJam, 1)} palet/jam</b> per reach truck<br>Palet puncak ${nf(s.palet)} per hari → <b>${s.reach} reach truck</b>${kurang(s.reach, alat.reach)}<br>${nf(s.truk, 1)} truk per hari → <b>${s.dockPerlu} pintu dock</b>${kurang(s.dockPerlu, alat.dock)}<br><small>Perkiraan kasar, bukan simulasi antrean.</small>`;
      },
      ok: 'Tutup',
    });
    if (r) this.lastSimulasi = r;
  },

  async dialogPenawaran() {
    const k = this.kapasitas();
    const lama = { ...TARIF_AWAL, pp: k.pp, ...(this.lastTarif || {}) };
    const n = (key, label, satuan) => ({ key, label, type: 'number', value: lama[key], satuan, min: 0, max: 1e12 });
    const r = await showDialog({
      title: 'Buat Penawaran (Excel)',
      note: `Layout saat ini: ${nf(k.pp)} posisi palet, ${nf(k.cbm, 1)} CBM. Isi tarif sendiri.`,
      fields: [{ key: 'pelanggan', label: 'Kepada (pelanggan)', type: 'text', value: lama.pelanggan }, n('bulan', 'Masa kontrak', 'bulan'), n('pp', 'Posisi palet yang disewa', ''), n('simpan', 'Tarif simpan per posisi palet per bulan', 'Rp'), n('volMasuk', 'Volume masuk per bulan', 'palet'), n('masuk', 'Tarif handling masuk per palet', 'Rp'), n('volKeluar', 'Volume keluar per bulan', 'palet'), n('keluar', 'Tarif handling keluar per palet', 'Rp'), n('tetap', 'Biaya tetap lain per bulan', 'Rp'), n('ppn', 'PPN', '%')],
      wide: true,
      live: (v) => {
        const h = hitungPenawaran(v);
        return `Per bulan <b>Rp ${nf(h.total)}</b> (termasuk PPN) · selama kontrak <b>Rp ${nf(h.kontrak)}</b>`;
      },
      ok: 'Simpan Excel',
    });
    if (!r) return;
    this.lastTarif = r;
    const data = await lembarPenawaran(r, { judul: this.docTitle(), cbmPerPP: k.pp ? Math.round((k.cbm / k.pp) * 100) / 100 : 0 });
    await this.saveBinary(data, 'xlsx', `${this.docTitle()} - penawaran.xlsx`, 'Excel');
  },

  statusOtomatis() {
    const t = new Date();
    $('status-kiri').textContent = `Simpan otomatis ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  },
};
