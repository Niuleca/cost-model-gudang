// Aplikasi utama: menghubungkan model, tampilan, alat, dan antarmuka.
import { Model } from './model.js';
import { Viewer } from './viewer.js';
import { drawMarker } from './inference.js';
import { ICONS } from './icons.js';
import { AWAL } from './awal.js';
import { kursorAlat } from './kursor.js';
import { formatLength, formatArea, setUnit, getUnit, UNITS } from './units.js';
import { LIBRARY, materialInfo, materialName, swatchStyle } from './materials.js';
import { buildMenuBar } from './menu.js';
import { GUDANG } from './gudang.js';
import { daftarTersembunyi } from './sembunyi.js';
import { RACK_DEFAULTS, isiPalet } from './rack.js';
import { PUSTAKA } from './pustaka.js';
import { showDialog } from './dialog.js';
import * as THREE from 'three';
import { exportOBJ, exportSTL } from './export.js';
import { buildRackWorkbook, rackReport } from './excel.js';
import { daftarBarang } from './rab.js';
import { TulisanMixin } from './tulisan.js';
import * as T from './tools.js';
import * as T2 from './tools2.js';
import { buildPerson, buildLamp, PERAN, POSE, LAMPU, rng, randomPose } from './people.js';
import { parseAsset, inspectAsset, guessUnit, assetToModel, IMPORT_EXT, MAX_TRIANGLES } from './importer.js';
import { RenderEngine } from './render.js';
import { Studio, renderSettings } from './studio.js';

const TOOLBAR = [
  ['select', 'Pilih', 'Spasi', T.SelectTool],
  ['erase', 'Hapus', 'E', T.EraseTool],
  ['paint', 'Cat (warna & material)', 'B', T.PaintTool],
  ['component', 'Buat komponen', 'G', null],
  '-',
  ['line', 'Garis', 'L', T.LineTool],
  ['arc', 'Busur 2 titik', 'A', T2.ArcTool],
  ['rect', 'Persegi panjang', 'R', T.RectTool],
  ['circle', 'Lingkaran', 'C', T2.CircleTool],
  ['polygon', 'Poligon', '', T2.PolygonTool],
  '-',
  ['move', 'Pindah / Salin', 'M', T.MoveTool],
  ['pushpull', 'Tarik/Dorong (Push/Pull)', 'P', T.PushPullTool],
  ['rotate', 'Putar', 'Q', T2.RotateTool],
  ['scale', 'Skala', 'S', T2.ScaleTool],
  ['offset', 'Offset', 'F', T2.OffsetTool],
  '-',
  ['tape', 'Meteran & garis bantu', 'T', T.TapeTool],
  ['dim', 'Ukuran (dimensi)', 'D', T.DimTool],
  ['celah', 'Jarak otomatis (tunjuk satu permukaan)', 'J', T.CelahTool],
  ['text', 'Teks keterangan (label kecil)', '', T2.TextTool],
  ['tulisan', 'Tulisan 3D (ukuran huruf bisa diatur)', '', 'buatTulisan'],
  '-',
  ['orbit', 'Orbit', 'O', T.OrbitTool],
  ['pan', 'Geser pandangan', 'H', T.PanTool],
  ['zoom', 'Zoom', 'Z', T.ZoomTool],
  ['zoomwin', 'Zoom jendela', '', T2.ZoomWindowTool],
];

const KEYMAP = { ' ': 'select', l: 'line', r: 'rect', p: 'pushpull', m: 'move', e: 'erase', t: 'tape', d: 'dim', j: 'celah', b: 'paint', o: 'orbit', h: 'pan', z: 'zoom', a: 'arc', c: 'circle', q: 'rotate', s: 'scale', f: 'offset' };

class App {
  constructor() {
    this.root = new Model(); // dokumen: geometri + definisi + instance
    this.ctx = null; // null = model utama, {instanceId, defId} = sedang mengedit di dalam grup/komponen
    this.viewer = new Viewer(document.getElementById('viewport'));
    this.sel = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set(), guides: new Set(), labels: new Set() };
    this.previewLabel = null;
    this.clipboard = null;
    this.camHist = [];
    this.camIdx = -1;
    this.previewDim = null;
    this.dimsEl = document.getElementById('dims');
    this.viewer.onAfterRender = () => this.drawDims();
    this.hoverFace = null;
    this.undoStack = [];
    this.redoStack = [];
    this.vcbBuffer = '';
    this.filePath = null;
    this.dirty = false;
    this.tools = {};
    this.markerEl = document.getElementById('marker');
    this.lastInf = null;
    this.currentMaterial = 'rak-biru';
    this.renderSettings = renderSettings();
    this.renderEngine = new RenderEngine(this);
    this.studio = new Studio(this, this.renderEngine);
    setUnit((localStorage.getItem('esa.satuan') || localStorage.getItem('rancang.satuan')) || 'm');
    this.viewer.balikOrbit = localStorage.getItem('esa.balikOrbit') === '1';
    this.viewer.setBackdrop(localStorage.getItem('esa.latar') || 'langit-putih');
    this.tampilGrid(localStorage.getItem('esa.grid') === '1'); // lantai polos kecuali pengguna menyalakan grid
    this.buildUI();
    this.bindEvents();
    this.setTool('select');
    this.refresh();
    this.viewer.zoomExtents(this.model);
  }

  // model yang sedang diedit (utama atau isi komponen)
  get model() {
    if (this.ctx) {
      const d = this.root.defs.get(this.ctx.defId);
      if (d) return d.model;
    }
    return this.root;
  }

  // ---------- UI ----------
  buildUI() {
    const tb = document.getElementById('toolbar');
    for (const t of TOOLBAR) {
      if (t === '-') {
        tb.insertAdjacentHTML('beforeend', '<div class="tsep"></div>');
        continue;
      }
      const [name, title, key, Cls] = t;
      const label = key ? `${title} (${key})` : title;
      if (!Cls || typeof Cls === 'string') { // tombol perintah, bukan alat
        tb.appendChild(this.iconButton(name, label, () => (Cls ? this[Cls]() : this.makeDefinition('component')), key));
        continue;
      }
      this.tools[name] = new Cls(this);
      const b = this.iconButton(name, label, () => this.setTool(name), key.length === 1 ? key : '');
      b.dataset.tool = name;
      tb.appendChild(b);
    }
    this.tools.place = new T.PlaceTool(this);
    this.tools.area = new T.AreaTool(this);
    const fa = document.getElementById('file-actions');
    fa.append(
      this.iconButton('new', 'Baru (Ctrl+N)', () => this.newFile()),
      this.iconButton('open', 'Buka (Ctrl+O)', () => this.openFile()),
      this.iconButton('save', 'Simpan (Ctrl+S)', () => this.saveFile()),
      this.iconButton('export', 'Ekspor OBJ', () => this.exportFile())
    );
    const ea = document.getElementById('edit-actions');
    ea.append(this.iconButton('undo', 'Urungkan (Ctrl+Z)', () => this.undo()), this.iconButton('redo', 'Ulangi (Ctrl+Y)', () => this.redo()));
    const va = document.getElementById('view-actions');
    va.append(
      this.iconButton('iso', 'Pandangan iso', () => this.setView('iso')),
      this.iconButton('top', 'Pandangan atas (denah)', () => this.setView('atas')),
      this.iconButton('front', 'Pandangan depan', () => this.setView('depan')),
      this.iconButton('side', 'Pandangan kanan', () => this.setView('kanan')),
      this.iconButton('extents', 'Zoom semua (Shift+Z)', () => this.zoomAll()),
      (this.parallelBtn = this.iconButton('parallel', 'Proyeksi paralel / perspektif (V)', () => this.setParallel(!this.viewer.parallel)))
    );
    const sc = [
      ['Spasi', 'Pilih'], ['L', 'Garis'], ['R', 'Persegi'], ['P', 'Push/Pull'], ['Ctrl / Alt (Push/Pull)', 'Bidang asal tetap / Stretch'], ['Klik 2x (Push/Pull)', 'Ulangi jarak'], ['M', 'Pindah'], ['Ctrl', 'Salin (saat pindah)'],
      ['E', 'Hapus'], ['T', 'Meteran'], ['D', 'Ukuran (dimensi)'], ['J', 'Jarak otomatis'], ['B', 'Cat (Alt = ambil)'], ['O / H / Z', 'Orbit / Geser / Zoom'], ['Tengah / kanan + seret', 'Orbit (di titik kursor)'],
      ['Shift + tengah/kanan', 'Geser'], ['Roda', 'Zoom'], ['Shift+Z', 'Zoom semua'], ['V', 'Paralel / perspektif'], ['Shift+T', 'Denah'], ['→ ← ↑', 'Kunci sumbu X/Y/Z'],
      ['Shift', 'Kunci arah'], ['Ketik + Enter', 'Ukuran tepat'], ['x5', 'Larik 5 salinan'], ['Del', 'Hapus pilihan'], ['Esc', 'Batal'], ['Esc 2x', 'Kembali ke Pilih'], ['Ctrl+G', 'Grup (juga rak)'], ['Ctrl+H', 'Sembunyikan pilihan'], ['Ctrl+Shift+H', 'Tampilkan semua'],
    ];
    document.getElementById('shortcuts').innerHTML = sc.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('');
    this.buildMaterialPanel();
    this.buildLibrary();
    this.menu = buildMenuBar(document.getElementById('menubar'), this.menuDefinition());
  }

  // ---------- menu seperti aplikasi desktop ----------
  menuDefinition() {
    const tool = (id, label, key) => ({ label, key, action: () => this.setTool(id), checked: () => this.tool?.name === id });
    const view = (id, label) => ({ label, action: () => this.setView(id) });
    const unit = (u, label) => ({ label, action: () => this.setUnitPref(u), checked: () => getUnit() === u });
    const style = (id, label) => ({ label, action: () => this.setFaceStyle(id), checked: () => this.viewer.faceStyle === id });
    const anySel = () => Object.values(this.sel).some((x) => x.size);
    const instSel = () => this.sel.instances.size > 0;
    const adaPilihan = () => this.sel.instances.size > 0 || this.sel.faces.size > 0 || this.sel.edges.size > 0;
    return [
      { label: 'Berkas', items: [
        { label: 'Baru', key: 'Ctrl+N', action: () => this.newFile() },
        { label: 'Buka…', key: 'Ctrl+O', action: () => this.openFile() },
        '-',
        { label: 'Simpan', key: 'Ctrl+S', action: () => this.saveFile() },
        { label: 'Simpan Sebagai…', key: 'Ctrl+Shift+S', action: () => this.saveFile(true) },
        { label: 'Kembalikan ke Versi Tersimpan', action: () => this.revertFile(), enabled: () => !!this.filePath && !!window.esa },
        { label: 'Impor Model 3D…', action: () => this.importModel() },
        '-',
        { label: 'Ekspor', items: [
          { label: 'Model 3D (OBJ)…', action: () => this.exportFile() },
          { label: 'Model 3D (STL, mm)…', action: () => this.exportSTLFile() },
          { label: 'Gambar Pandangan (PNG)…', action: () => this.exportImage() },
          '-',
          { label: 'Rak & Palet ke Excel…', action: () => this.exportExcel() },
          { label: 'Mapping PP & CBM ke Excel…', action: () => this.eksporMapping() },
        ] },
        { label: 'Cetak…', key: 'Ctrl+P', action: () => this.printView() },
        '-',
        { label: 'Keluar', action: () => window.close() },
      ] },
      { label: 'Edit', items: [
        { label: 'Urungkan', key: 'Ctrl+Z', action: () => this.undo(), enabled: () => this.undoStack.length > 0 },
        { label: 'Ulangi', key: 'Ctrl+Y', action: () => this.redo(), enabled: () => this.redoStack.length > 0 },
        '-',
        { label: 'Potong', key: 'Ctrl+X', action: () => this.cutSelection(), enabled: anySel },
        { label: 'Salin', key: 'Ctrl+C', action: () => this.copySelection(), enabled: anySel },
        { label: 'Tempel', key: 'Ctrl+V', action: () => this.paste(false), enabled: () => !!this.clipboard },
        { label: 'Tempel di Tempat', key: 'Ctrl+Shift+V', action: () => this.paste(true), enabled: () => !!this.clipboard },
        { label: 'Hapus', key: 'Del', action: () => this.deleteSelection(), enabled: anySel },
        '-',
        { label: 'Pilih Semua', key: 'Ctrl+A', action: () => this.selectAll() },
        { label: 'Batalkan Pilihan', key: 'Ctrl+T', action: () => this.clearSelection() },
        '-',
        { label: 'Sembunyikan', key: 'Ctrl+H', action: () => this.setHidden(true), enabled: instSel },
        { label: 'Tampilkan', items: () => this.menuTampilkan(), enabled: () => this.adaTersembunyi() },
        { label: 'Tampilkan Semua', key: 'Ctrl+Shift+H', action: () => this.unhideAll(), enabled: () => this.adaTersembunyi() },
        { label: 'Kunci', action: () => this.setLocked(true), enabled: instSel },
        { label: 'Buka Kunci', action: () => this.setLocked(false), enabled: instSel },
        '-',
        { label: 'Buat Grup', key: 'Ctrl+G', action: () => this.makeDefinition('group'), enabled: () => !this.ctx },
        { label: 'Buat Komponen…', key: 'G', action: () => this.makeDefinition('component'), enabled: () => !this.ctx },
        { label: 'Edit Grup/Komponen', action: () => this.enterEdit([...this.sel.instances][0]), enabled: () => this.sel.instances.size === 1 },
        { label: 'Tutup Grup/Komponen', key: 'Esc', action: () => this.exitEdit(), enabled: () => !!this.ctx },
        { label: 'Pecah (Explode)', action: () => this.explodeSelection(), enabled: instSel },
        { label: 'Putar & Balik Arah', items: this.menuPutarBalik().map((it) => (it === '-' ? it : { ...it, enabled: adaPilihan })) },
        '-',
        { label: 'Hapus Semua Garis Bantu', action: () => this.clearGuides(), enabled: () => this.model.guides.size > 0 },
        '-',
        { label: 'Potong Bidang (Intersect Faces)', items: [
          { label: 'Dengan model', action: () => this.intersectSelection(false) },
          { label: 'Dengan pilihan', action: () => this.intersectSelection(true), enabled: () => this.sel.faces.size > 1 },
        ] },
        { label: 'Balik Bidang', action: () => this.reverseSelectedFaces(), enabled: () => this.sel.faces.size > 0 },
        { label: 'Haluskan Garis', action: () => this.softenSelected(true), enabled: () => this.sel.edges.size > 0 },
        { label: 'Tegaskan Garis', action: () => this.softenSelected(false), enabled: () => this.sel.edges.size > 0 },
      ] },
      { label: 'Tampilan', items: [
        { label: 'Grid lantai (kotak-kotak)', action: () => this.toggleGrid('grid'), checked: () => this.viewer.grid.children[0].visible },
        { label: 'Sumbu', action: () => this.toggleGrid('axes'), checked: () => this.viewer.grid.children[2].visible },
        { label: 'Garis bantu', action: () => this.toggleGuides(), checked: () => this.viewer.guidesVisible },
        { label: 'Garis halus (tersembunyi)', action: () => this.toggleSoft(), checked: () => this.viewer.showSoft },
        { label: 'Latar', items: [
          ...[['langit-putih', 'Langit + lantai putih'], ['langit-hitam', 'Langit + lantai hitam'], ['putih', 'Putih polos'], ['hitam', 'Hitam polos'], ['krem', 'Krem (lama)']].map(([id, label]) => ({ label, action: () => this.setBackdrop(id), checked: () => this.viewer.latar === id })),
        ] },
        { label: 'Balik arah orbit atas/bawah', action: () => this.toggleOrbitFlip(), checked: () => !!this.viewer.balikOrbit },
        { label: 'Panel kanan', action: () => this.togglePanel(), checked: () => !document.body.classList.contains('no-panel') },
        '-',
        { label: 'Gaya Bidang', items: [
          { label: 'X-ray (tembus pandang)', action: () => this.toggleXray(), checked: () => !!this.viewer.xray },
          '-',
          style('rangka', 'Rangka (wireframe)'),
          style('garis', 'Garis tersembunyi'),
          style('warna', 'Berwarna'),
          style('tekstur', 'Berwarna dengan tekstur'),
          style('monokrom', 'Monokrom'),
          '-',
          style('orientasi', 'Orientasi bidang (depan/belakang)'),
        ] },
        '-',
        { label: 'Satuan', items: [unit('m', 'Meter (m)'), unit('cm', 'Sentimeter (cm)'), unit('mm', 'Milimeter (mm)')] },
      ] },
      { label: 'Kamera', items: [
        { label: 'Sebelumnya', action: () => this.prevCamera(), enabled: () => this.camIdx > 0 },
        { label: 'Berikutnya', action: () => this.nextCamera(), enabled: () => this.camIdx < this.camHist.length - 1 },
        '-',
        { label: 'Proyeksi Paralel', key: 'V', action: () => this.setParallel(true), checked: () => this.viewer.parallel },
        { label: 'Perspektif', action: () => this.setParallel(false), checked: () => !this.viewer.parallel },
        { label: 'Denah (atas + paralel)', key: 'Shift+T', action: () => this.planView() },
        '-',
        { label: 'Pandangan Standar', items: [
          view('iso', 'Iso'),
          view('atas', 'Atas'),
          view('depan', 'Depan'),
          view('kanan', 'Kanan'),
          view('belakang', 'Belakang'),
          view('kiri', 'Kiri'),
        ] },
        '-',
        tool('orbit', 'Orbit', 'O'),
        tool('pan', 'Geser', 'H'),
        tool('zoom', 'Zoom', 'Z'),
        tool('zoomwin', 'Zoom Jendela'),
        { label: 'Zoom Semua', key: 'Shift+Z', action: () => this.zoomAll() },
      ] },
      { label: 'Gambar', items: [
        tool('line', 'Garis', 'L'),
        tool('arc', 'Busur 2 Titik', 'A'),
        '-',
        tool('rect', 'Persegi Panjang', 'R'),
        tool('circle', 'Lingkaran', 'C'),
        tool('polygon', 'Poligon'),
      ] },
      { label: 'Alat', items: [
        tool('select', 'Pilih', 'Spasi'),
        tool('erase', 'Hapus', 'E'),
        tool('paint', 'Cat', 'B'),
        '-',
        tool('move', 'Pindah / Salin', 'M'),
        tool('rotate', 'Putar', 'Q'),
        tool('scale', 'Skala', 'S'),
        tool('pushpull', 'Tarik/Dorong', 'P'),
        tool('offset', 'Offset', 'F'),
        '-',
        tool('tape', 'Meteran & Garis Bantu', 'T'),
        tool('dim', 'Ukuran (Dimensi)', 'D'),
        tool('celah', 'Jarak Otomatis', 'J'),
        tool('text', 'Teks Keterangan (label)'),
        { label: 'Tulisan 3D…', action: () => this.buatTulisan() },
      ] },
      { label: 'Gudang', items: [
        { label: 'Buat Rak Palet…', action: () => this.createRack() },
        { label: 'Rak Massal di Area…', action: () => this.rakMassal(false) },
        { label: 'Rak Massal di area terakhir…', action: () => this.rakMassal(true), enabled: () => !!this.lastAreaRak },
        { label: 'Blok Tumpuk (Block Stack) di Area…', action: () => this.blokTumpuk(false) },
        { label: 'Blok Tumpuk di area terakhir…', action: () => this.blokTumpuk(true), enabled: () => !!this.lastAreaBlok },
        { label: 'Grid Kolom / Pilar…', action: () => this.gridKolom() },
        '-',
        { label: 'Pilih Semua Rak', action: () => this.selectAllRacks() },
        { label: 'Pilih Semua Blok Tumpuk', action: () => this.selectAllRacks('blok') },
        '-',
        { label: 'Tambah Orang…', action: () => this.createPeople() },
        { label: 'Variasikan Orang Terpilih', items: [
          { label: 'Ganti warna pakaian', action: () => this.varyPeople(false), enabled: () => this.selectedPeople().length > 0 },
          { label: 'Ganti warna & pose', action: () => this.varyPeople(true), enabled: () => this.selectedPeople().length > 0 },
        ] },
        { label: 'Tambah Lampu…', action: () => this.createLamp() },
        '-',
        { label: 'Impor Model 3D (OBJ, FBX, GLB)…', action: () => this.importModel() },
        '-',
        { label: 'Harga, Link & RAB…', action: () => this.daftarRab() },
        { label: 'Hitung Kebutuhan (WiFi, CCTV, Listrik)…', action: () => this.hitungKebutuhan() },
        { label: 'Tampilkan Label Harga', action: () => this.setLabelHarga(!this.labelHarga), checked: () => !!this.labelHarga },
        '-',
        { label: 'Ekspor Mapping PP & CBM ke Excel…', action: () => this.eksporMapping() },
        { label: 'Ekspor Rak, RAB & Utilitas ke Excel…', action: () => this.exportExcel() },
      ] },
      { label: 'Render', items: [
        { label: 'Studio Render…', key: 'F9', action: () => this.studio.open() },
        { label: 'Render Uji Cepat', action: () => this.quickRender() },
        '-',
        { label: 'Persiapan Scene…', action: () => this.studio.open('persiapan') },
        { label: 'Pencahayaan & Kamera…', action: () => this.studio.open('cahaya') },
        { label: 'Pengaturan Kualitas…', action: () => this.studio.open('kualitas') },
        { label: 'Render Elements / Pass…', action: () => this.studio.open('pass') },
        '-',
        { label: 'Periksa Orientasi Bidang', action: () => this.setFaceStyle(this.viewer.faceStyle === 'orientasi' ? 'tekstur' : 'orientasi'), checked: () => this.viewer.faceStyle === 'orientasi' },
        { label: 'Hapus Objek Tersembunyi', action: () => this.deleteHidden(), enabled: () => [...this.root.instances.values()].some((i) => i.hidden) },
        { label: 'Bersihkan Komponen Tak Terpakai', action: () => this.purgeUnused() },
        '-',
        { label: 'Kamera Setinggi Mata (1,6 m)', action: () => this.eyeLevel() },
      ] },
      { label: 'Bantuan', items: [
        { label: 'Pintasan Keyboard', action: () => this.showPanelSection('shortcuts') },
        { label: 'Tentang Esa', action: () => { const g = this.viewer.gpuInfo(); alert(`Esa 0.17.0\nPemodelan 3D offline untuk layout gudang.\n\nKartu grafis: ${g.name}${g.software ? '\n(Peringatan: 3D digambar oleh prosesor, bukan kartu grafis, sehingga orbit/geser bisa lambat. Coba perbarui driver kartu grafis.)' : ''}`); } },
      ] },
    ];
  }

  setBackdrop(id) {
    this.viewer.setBackdrop(id);
    try { localStorage.setItem('esa.latar', id); } catch {}
    this.refresh();
  }

  toggleOrbitFlip() {
    this.viewer.balikOrbit = !this.viewer.balikOrbit;
    try { localStorage.setItem('esa.balikOrbit', this.viewer.balikOrbit ? '1' : ''); } catch {}
    this.flash(this.viewer.balikOrbit ? 'Arah orbit atas/bawah dibalik' : 'Arah orbit atas/bawah normal');
  }

  // ---------- grup & komponen ----------
  enterEdit(iid) {
    if (this.ctx) this.exitEdit(false);
    const root = this.root;
    const inst = root.instances.get(iid);
    if (!inst) return;
    if (inst.locked) return this.flash('Grup/komponen terkunci. Klik kanan › Buka kunci untuk mengedit.');
    this.tool.cancel();
    const d0 = root.defs.get(inst.defId);
    if (d0.type === 'group' && root.instanceCount(d0.id) > 1) {
      // salinan grup bersifat mandiri: buat definisi sendiri sebelum diedit
      const before = root.snapshot();
      root.uniquify(iid);
      this.commit(before);
    }
    const M = root.instanceMatrix(iid);
    const Minv = M.clone().invert();
    const v = this.viewer;
    v.persp.position.applyMatrix4(Minv);
    v.target.applyMatrix4(Minv);
    v.persp.lookAt(v.target);
    v.setFrame(Minv);
    this.ctx = { instanceId: iid, defId: inst.defId };
    this.clearSelection(false);
    this.setDirty(this.dirty);
    this.refresh();
    const d = root.defs.get(inst.defId);
    const shared = d.type === 'component' && root.instanceCount(d.id) > 1 ? ` (perubahan berlaku untuk ${root.instanceCount(d.id)} salinan)` : '';
    this.flash(`Mengedit ${d.type === 'group' ? 'grup' : 'komponen'} "${d.name}"${shared}. Esc atau klik di luar untuk keluar.`, 4000);
  }

  exitEdit(refresh = true) {
    if (!this.ctx) return;
    const { instanceId, defId } = this.ctx;
    const inst = this.root.instances.get(instanceId);
    const M = inst ? this.root.instanceMatrix(instanceId) : new THREE.Matrix4();
    const v = this.viewer;
    v.persp.position.applyMatrix4(M);
    v.target.applyMatrix4(M);
    v.persp.lookAt(v.target);
    v.setFrame(null);
    const d = this.root.defs.get(defId);
    if (d) v.forgetDef(d.model);
    this.ctx = null;
    this.clearSelection(false);
    if (inst) this.sel.instances.add(instanceId);
    this.setDirty(this.dirty);
    if (refresh) {
      this.tool.cancel();
      this.refresh();
    }
  }

  async makeDefinition(type) {
    if (this.ctx) return this.flash('Grup/komponen di dalam komponen belum didukung. Keluar dulu (Esc).');
    const { faces, edges, instances } = this.sel;
    if (instances.size && type === 'group') return this.makeKelompok();
    if (instances.size) return this.flash('Pilihan berisi rak/komponen. Untuk menyatukannya pakai Buat Grup (Ctrl+G).', 4000);
    if (!faces.size && !edges.size) return this.flash('Pilih geometri dulu, lalu buat grup/komponen');
    const count = [...this.root.defs.values()].filter((d) => d.type === type).length + 1;
    let name = `Grup ${count}`;
    if (type === 'component') {
      const r = await showDialog({
        title: 'Buat Komponen',
        note: 'Komponen bisa diperbanyak; mengedit satu salinan akan mengubah semua salinannya.',
        fields: [{ key: 'nama', label: 'Nama komponen', value: `Komponen ${count}` }],
        ok: 'Buat',
      });
      if (!r) return;
      name = r.nama || `Komponen ${count}`;
    }
    this.tool.cancel();
    const before = this.root.snapshot();
    const iid = this.root.makeDefinition([...faces], [...edges], [...instances], type, name);
    if (!iid) return;
    this.clearSelection(false);
    this.sel.instances.add(iid);
    this.commit(before);
    this.flash(type === 'group' ? 'Grup dibuat' : `Komponen "${name}" dibuat`);
  }

  // Grup dari pilihan yang berisi rak/komponen/grup: semuanya jadi satu kelompok.
  // Garis & bidang biasa di dalam pilihan dijadikan grup dulu lalu ikut masuk kelompok.
  makeKelompok() {
    this.tool.cancel();
    const root = this.root;
    const before = root.snapshot();
    const ids = [...this.sel.instances];
    if (this.sel.faces.size || this.sel.edges.size) {
      const n = [...root.defs.values()].filter((d) => d.type === 'group').length + 1;
      const gid = root.makeDefinition([...this.sel.faces], [...this.sel.edges], [], 'group', `Grup ${n}`);
      if (gid) ids.push(gid);
    }
    const kel = root.newId();
    for (const id of ids) {
      const i = root.instances.get(id);
      if (i) i.kel = kel;
    }
    this.openKel = null;
    this.clearSelection(false);
    ids.forEach((id) => this.sel.instances.add(id));
    this.commit(before);
    this.flash(`Grup dibuat (${ids.length} objek). Klik satu = pilih semua; klik 2x = masuk grup untuk memilih satu objek.`, 4000);
  }

  // id semua anggota kelompok dari instance iid (atau [iid] bila tidak berkelompok / kelompok sedang dibuka)
  kelOf(iid) {
    const i = this.root.instances.get(iid);
    if (!i || !i.kel || this.ctx || this.openKel === i.kel) return [iid];
    return this.root.kelompok(i.kel);
  }

  // lengkapi pilihan: anggota kelompok selalu terpilih bersama
  expandKelompok() {
    if (this.ctx) return;
    for (const id of [...this.sel.instances]) for (const k of this.kelOf(id)) this.sel.instances.add(k);
  }

  openKelompok(iid) {
    const i = this.root.instances.get(iid);
    if (!i || !i.kel) return false;
    this.openKel = i.kel;
    this.kelOpenedAt = performance.now();
    this.clearSelection(false);
    this.sel.instances.add(iid);
    this.refresh();
    this.flash('Di dalam grup: klik untuk memilih satu objek, klik 2x untuk mengeditnya. Esc atau klik di luar = keluar.', 4000);
    return true;
  }

  closeKelompok() {
    if (!this.openKel) return false;
    const kel = this.openKel;
    this.openKel = null;
    this.clearSelection(false);
    this.root.kelompok(kel).forEach((id) => this.sel.instances.add(id));
    this.refresh();
    return true;
  }

  explodeSelection() {
    if (this.blockedByLock()) return;
    const ids = [...this.sel.instances];
    if (!ids.length) return this.flash('Pilih grup/komponen yang akan dipecah');
    // grup berisi rak/komponen: lepas kelompoknya saja, isinya tetap utuh
    const berkel = ids.filter((id) => this.root.instances.get(id)?.kel);
    if (berkel.length) {
      const before = this.root.snapshot();
      for (const id of berkel) delete this.root.instances.get(id).kel;
      this.openKel = null;
      this.commit(before);
      return this.flash(`Grup dipecah: ${berkel.length} objek kembali berdiri sendiri`);
    }
    const before = this.root.snapshot();
    this.clearSelection(false);
    for (const id of ids) {
      const r = this.root.explode(id);
      if (!r) continue;
      r.faces.forEach((f) => this.sel.faces.add(f));
      r.edges.forEach((e) => this.sel.edges.add(e));
    }
    this.commit(before);
  }

  // Putar / balik pilihan (grup, komponen, rak, maupun geometri biasa) di sekitar pusat kotak batasnya.
  // sumbu: 'x' (merah), 'y' (hijau), 'z' (biru). Benda yang diputar tegak tetap berdiri di lantai yang sama.
  rotateSelection(angle, sumbu = 'z') {
    this.ubahPilihan('putar', sumbu, angle);
  }

  flipSelection(sumbu) {
    this.ubahPilihan('balik', sumbu);
  }

  ubahPilihan(jenis, sumbu, angle = 0) {
    if (this.blockedByLock()) return;
    const m = this.model;
    const ids = [...this.sel.instances].filter((id) => m.instances.has(id));
    const verts = [...m.verticesOf([...this.sel.faces], [...this.sel.edges])];
    if (!ids.length && !verts.length) return this.flash('Pilih benda (grup, komponen, rak, atau geometri) dulu');
    const kotak = () => {
      const b = new THREE.Box3();
      for (const id of ids) {
        const x = m.instanceBounds(id);
        if (x) b.union(new THREE.Box3(x.min, x.max));
      }
      for (const v of verts) b.expandByPoint(m.pos(v));
      return b;
    };
    const b0 = kotak();
    if (b0.isEmpty()) return;
    const c = b0.getCenter(new THREE.Vector3());
    const ax = new THREE.Vector3(sumbu === 'x' ? 1 : 0, sumbu === 'y' ? 1 : 0, sumbu === 'z' ? 1 : 0);
    const inti =
      jenis === 'balik'
        ? new THREE.Matrix4().makeScale(sumbu === 'x' ? -1 : 1, sumbu === 'y' ? -1 : 1, sumbu === 'z' ? -1 : 1)
        : new THREE.Matrix4().makeRotationAxis(ax, angle);
    const M = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(inti).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    const before = m.snapshot();
    m.transformVerts(verts, M);
    for (const id of ids) m.transformInstance(id, M);
    // bidang yang dicerminkan dibalik lagi supaya sisi depannya tetap di luar
    if (jenis === 'balik' && this.sel.faces.size) m.reverseFaces([...this.sel.faces]);
    // tetap di lantai yang sama (alas tidak tenggelam/melayang setelah diputar tegak)
    const b1 = kotak();
    const dz = b0.min.z - b1.min.z;
    if (Math.abs(dz) > 1e-9) {
      const T = new THREE.Matrix4().makeTranslation(0, 0, dz);
      m.transformVerts(verts, T);
      for (const id of ids) m.transformInstance(id, T);
    }
    this.commit(before);
    const nama = { x: 'merah', y: 'hijau', z: 'biru' }[sumbu];
    this.flash(jenis === 'balik' ? `Dibalik arah sumbu ${nama}` : `Diputar ${Math.round(THREE.MathUtils.radToDeg(angle))}° pada sumbu ${nama}`);
  }

  // submenu putar & balik (dipakai di menu Edit dan klik kanan)
  menuPutarBalik() {
    return [
      { label: 'Putar 90° ke kiri', action: () => this.rotateSelection(Math.PI / 2) },
      { label: 'Putar 90° ke kanan', action: () => this.rotateSelection(-Math.PI / 2) },
      { label: 'Putar 180° (balik atas–bawah)', action: () => this.rotateSelection(Math.PI, 'x') },
      '-',
      { label: 'Putar 90° tegak, sumbu merah', action: () => this.rotateSelection(Math.PI / 2, 'x') },
      { label: 'Putar 90° tegak, sumbu hijau', action: () => this.rotateSelection(Math.PI / 2, 'y') },
      '-',
      { label: 'Balik Arah: merah (kiri–kanan)', action: () => this.flipSelection('x') },
      { label: 'Balik Arah: hijau (depan–belakang)', action: () => this.flipSelection('y') },
      { label: 'Balik Arah: biru (atas–bawah)', action: () => this.flipSelection('z') },
    ];
  }

  startPlacing(defId, before = null, next = null) {
    if (this.ctx) this.exitEdit();
    this.clearSelection(false);
    this.setTool('place');
    this.tool.start(defId, before, next);
    this.setHint(next ? 'Klik untuk menempatkan (berulang). Tab = putar 90°, Shift+Tab = 45°, Esc = selesai.' : this.tool.hint);
    this.flash('Arahkan ke posisi lalu klik. Tab = putar 90°.');
  }

  // ---------- orang ----------
  async createPeople() {
    const last = this.lastPeople || { peran: 'pekerja', gender: 'acak', pose: 'acak', tinggiPria: 1.7, tinggiWanita: 1.6, gaya: '3d', variasi: 'acak', beberapa: true };
    const r = await showDialog({
      title: 'Tambah Orang',
      note: 'Orang dibuat sebagai komponen low-poly bergaya Esa (tinggi nyata, menghadap ke depan). Tab = putar 90°, Shift+Tab = 45°. Dengan "tempatkan beberapa", setiap klik memberi variasi baru; Esc untuk selesai.',
      fields: [
        { key: 'peran', label: 'Peran', type: 'select', value: last.peran, options: PERAN.map((p) => ({ value: p.id, label: p.nama })) },
        { key: 'gender', label: 'Jenis kelamin', type: 'select', value: last.gender, options: [{ value: 'acak', label: 'Acak (pria & wanita)' }, { value: 'pria', label: 'Pria' }, { value: 'wanita', label: 'Wanita' }] },
        { key: 'pose', label: 'Pose', type: 'select', value: last.pose, options: [{ value: 'acak', label: 'Acak sesuai peran' }, ...Object.entries(POSE).map(([v, l]) => ({ value: v, label: l }))] },
        { key: 'tinggiPria', label: 'Tinggi badan pria', type: 'number', value: last.tinggiPria, satuan: 'm', min: 1.3, max: 2.1 },
        { key: 'tinggiWanita', label: 'Tinggi badan wanita', type: 'number', value: last.tinggiWanita, satuan: 'm', min: 1.3, max: 2.1 },
        { key: 'gaya', label: 'Gaya', type: 'select', value: last.gaya, options: [{ value: '3d', label: '3D low-poly' }, { value: 'siluet', label: 'Siluet 2D untuk diagram (selalu menghadap kamera)' }] },
        { key: 'variasi', label: 'Warna seragam', type: 'select', value: last.variasi, options: [{ value: 'acak', label: 'Acak (tidak terlihat kembar)' }, { value: 'bawaan', label: 'Seragam bawaan' }] },
        { key: 'beberapa', label: 'Tempatkan beberapa (klik berkali-kali)', type: 'checkbox', value: last.beberapa },
      ],
      ok: 'Buat & Tempatkan',
    });
    if (!r) return;
    this.lastPeople = r;
    if (this.ctx) this.exitEdit();
    const before = this.root.snapshot();
    const make = () => this.personDef(r);
    this.startPlacing(make(), before, r.beberapa ? make : null);
    this.flash(r.beberapa ? 'Klik untuk menempatkan, setiap klik variasi baru. Tab = putar, Esc = selesai.' : 'Arahkan lalu klik. Tab = putar 90°, Shift+Tab = 45°.', 5000);
  }

  // satu definisi orang sesuai pilihan; seragam bawaan dipakai ulang sebagai komponen yang sama
  personDef(o, keep = null) {
    // variasi acak dibatasi agar definisi bisa dipakai bersama (berkas & memori tetap ringan)
    const seed = keep?.seed ?? 1 + Math.floor(Math.random() * 6);
    const r = rng(seed);
    const gender = keep?.gender || (o.gender === 'acak' ? (r() < 0.5 ? 'pria' : 'wanita') : o.gender);
    const pose = keep?.pose || (o.pose === 'acak' ? randomPose(o.peran, r) : o.pose);
    const tinggi = keep?.tinggi || (gender === 'wanita' ? o.tinggiWanita : o.tinggiPria);
    const polos = o.variasi === 'bawaan';
    for (const d of this.root.defs.values()) {
      const m = d.meta;
      if (m?.jenis === 'orang' && !m.barang && !!m.halus === (o.gaya !== 'siluet') && !!m.polos === polos && (polos || m.seed === seed) && m.peran === o.peran && m.gender === gender && m.pose === pose && m.tinggi === +tinggi.toFixed(3) && m.gaya === o.gaya) return d.id;
    }
    const { model, meta, nama } = buildPerson({ peran: o.peran, gender, pose, tinggi, gaya: o.gaya, seed, polos });
    return this.root.addDefinition(nama, 'component', model, meta);
  }

  selectedPeople() {
    return [...this.sel.instances].filter((id) => this.root.defs.get(this.root.instances.get(id)?.defId)?.meta?.jenis === 'orang');
  }

  varyPeople(withPose) {
    const ids = this.selectedPeople();
    if (!ids.length) return this.flash('Pilih orang dulu (komponen orang).');
    if (this.blockedByLock()) return;
    const before = this.root.snapshot();
    for (const id of ids) {
      const inst = this.root.instances.get(id);
      const m = this.root.defs.get(inst.defId).meta;
      const seed = 1 + Math.floor(Math.random() * 6);
      const pose = withPose ? randomPose(m.peran, rng(seed + 7)) : m.pose;
      inst.defId = this.personDef({ peran: m.peran, gaya: m.gaya, variasi: 'acak' }, { seed, gender: m.gender, pose, tinggi: m.tinggi });
    }
    for (const d of [...this.root.defs.values()]) if (d.meta?.jenis === 'orang' && this.root.instanceCount(d.id) === 0) this.root.defs.delete(d.id);
    this.commit(before);
    this.flash(`${ids.length} orang divariasikan`);
  }

  // ---------- lampu ----------
  async createLamp() {
    const last = this.lastLamp || { jenis: 'highbay', tinggi: 9, lumen: 20000, suhu: 5000, beberapa: true };
    const r = await showDialog({
      title: 'Tambah Lampu',
      note: 'Lampu menyala saat render (Render › Studio Render). Klik lantai untuk menempatkan; lampu otomatis berada di tinggi pasang.',
      fields: [
        { key: 'jenis', label: 'Jenis', type: 'select', value: last.jenis, options: LAMPU.map((l) => ({ value: l.id, label: l.nama })) },
        { key: 'tinggi', label: 'Tinggi pasang (dari lantai)', type: 'number', value: last.tinggi, satuan: 'm', min: 1.8, max: 40 },
        { key: 'lumen', label: 'Lumen', type: 'number', value: last.lumen, satuan: 'lm', min: 100, max: 200000, integer: true },
        { key: 'suhu', label: 'Suhu warna', type: 'number', value: last.suhu, satuan: 'K', min: 2200, max: 8000, integer: true },
        { key: 'beberapa', label: 'Tempatkan beberapa (klik berkali-kali)', type: 'checkbox', value: last.beberapa },
      ],
      ok: 'Buat & Tempatkan',
    });
    if (!r) return;
    this.lastLamp = r;
    if (this.ctx) this.exitEdit();
    const before = this.root.snapshot();
    const { model, meta, nama } = buildLamp(r);
    const defId = this.root.addDefinition(nama, 'component', model, meta);
    this.startPlacing(defId, before, r.beberapa ? () => defId : null);
  }

  // ---------- impor model 3D luar ----------
  async importModel() {
    const f = await this.pickAsset(IMPORT_EXT, 'Model 3D');
    if (!f) return;
    let obj;
    try {
      this.flash('Membaca ' + f.name + '…');
      obj = await parseAsset(f.name, f.data);
    } catch (err) {
      return alert('Berkas tidak bisa dibaca: ' + err.message);
    }
    const info = inspectAsset(obj);
    if (!info.tris) return alert('Berkas ini tidak berisi bidang/mesh.');
    if (info.tris > MAX_TRIANGLES) return alert(`Model terlalu berat (${info.tris.toLocaleString('id-ID')} segitiga). Batas ${MAX_TRIANGLES.toLocaleString('id-ID')}; sederhanakan dulu di aplikasi asalnya.`);
    const yUpGuess = !/\.(obj)$/i.test(f.name) || info.size.y >= info.size.z;
    const unit = guessUnit(info.size, yUpGuess);
    const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('id-ID');
    const r = await showDialog({
      title: 'Impor Model 3D',
      note: `${esc(f.name)} · ${info.tris.toLocaleString('id-ID')} segitiga · ukuran asli ${fmt(info.size.x)} × ${fmt(info.size.y)} × ${fmt(info.size.z)} (satuan berkas). Warna material ikut; tekstur gambar tidak dibawa.`,
      fields: [
        { key: 'nama', label: 'Nama komponen', value: f.name.replace(/\.[^.]+$/, '') },
        { key: 'satuan', label: 'Satuan di berkas', type: 'select', value: unit, options: [{ value: 'm', label: 'Meter' }, { value: 'cm', label: 'Sentimeter' }, { value: 'mm', label: 'Milimeter' }, { value: 'inci', label: 'Inci' }] },
        { key: 'atas', label: 'Sumbu atas di berkas', type: 'select', value: yUpGuess ? 'y' : 'z', options: [{ value: 'y', label: 'Y (umum: FBX, GLB, OBJ)' }, { value: 'z', label: 'Z' }] },
      ],
      ok: 'Impor & Tempatkan',
    });
    if (!r) return;
    let res;
    try {
      res = assetToModel(obj, { satuan: r.satuan, yUp: r.atas === 'y' });
    } catch (err) {
      return alert('Impor gagal: ' + err.message);
    }
    if (this.ctx) this.exitEdit();
    const before = this.root.snapshot();
    const meta = { jenis: 'impor', berkas: f.name, segitiga: res.tris, pegangan: 'tengah', snap: 'kotak' };
    const defId = this.root.addDefinition(r.nama || f.name, 'component', res.model, meta);
    this.startPlacing(defId, before);
    this.flash(`Ukuran: ${formatLength(res.size.x)} × ${formatLength(res.size.y)} × ${formatLength(res.size.z)}. Klik untuk menempatkan.`, 6000);
  }

  // berkas biner dari dialog (Electron) atau pemilih berkas (peramban)
  pickAsset(exts, name) {
    if (window.esa?.openAsset) return window.esa.openAsset({ name, extensions: exts });
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = exts.map((e) => '.' + e).join(',');
      inp.onchange = async () => {
        const file = inp.files[0];
        resolve(file ? { name: file.name, data: new Uint8Array(await file.arrayBuffer()) } : null);
      };
      inp.click();
    });
  }

  async saveBinary(data, ext, defaultName, name) {
    if (window.esa) {
      const res = await window.esa.exportFile({ data, ext, name, defaultName });
      if (res) this.flash('Tersimpan: ' + res.split(/[\\/]/).pop());
    } else download(defaultName, data, 'application/octet-stream');
  }

  async saveMany(files, defaultName) {
    if (window.esa?.exportMany) {
      const res = await window.esa.exportMany({ files, defaultName });
      if (res) this.flash(`${res.length} berkas pass tersimpan`);
    } else for (const f of files) download(defaultName.replace(/\.png$/, `_${f.suffix}.png`), f.data, 'image/png');
  }

  // ---------- render ----------
  prepareRender() {
    if (this.ctx) this.exitEdit(false);
    this.tool.cancel?.();
    this.renderSaved = { sel: this.sel, style: this.viewer.faceStyle, xray: this.viewer.xray };
    this.sel = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set(), guides: new Set(), labels: new Set() };
    this.viewer.faceStyle = 'tekstur';
    this.viewer.xray = false;
    this.refresh();
  }

  endRender() {
    const s = this.renderSaved;
    if (!s) return;
    this.renderSaved = null;
    this.sel = s.sel;
    if (this.viewer.faceStyle === 'tekstur') this.viewer.faceStyle = s.style;
    this.viewer.xray = s.xray;
    this.refresh();
  }

  async quickRender() {
    this.studio.open('akhir');
    await this.studio.run(true);
  }

  eyeLevel() {
    this.pushCamera();
    const v = this.viewer;
    const pos = v.persp.position;
    const dir = v.target.clone().sub(pos);
    dir.z = 0;
    if (dir.length() < 1) dir.setLength(5);
    pos.z = 1.6;
    v.target.copy(pos).add(dir);
    v.target.z = 1.6;
    if (v.parallel) this.setParallel(false);
    v.persp.up.set(0, 0, 1);
    v.persp.lookAt(v.target);
    v.render();
    this.updateMarkerOnly();
  }

  setFov(fov) {
    this.viewer.persp.fov = fov;
    this.viewer.persp.updateProjectionMatrix();
    this.viewer.render();
  }

  deleteHidden() {
    const hid = [...this.root.instances.values()].filter((i) => i.hidden && !i.locked);
    if (!hid.length) return this.flash('Tidak ada objek tersembunyi yang bisa dihapus');
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    hid.forEach((i) => this.root.instances.delete(i.id));
    this.root.pruneDefs();
    this.commit(before);
    this.flash(`${hid.length} objek tersembunyi dihapus`);
  }

  purgeUnused() {
    const used = new Set([...this.root.instances.values()].map((i) => i.defId));
    const unused = [...this.root.defs.values()].filter((d) => !used.has(d.id));
    if (!unused.length) return this.flash('Tidak ada komponen yang tak terpakai');
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    unused.forEach((d) => this.root.defs.delete(d.id));
    this.commit(before);
    this.flash(`${unused.length} komponen tak terpakai dibersihkan`);
  }

  // Potong Bidang (Intersect Faces): buat garis di tempat bidang saling menembus,
  // sehingga potongan bidangnya bisa dipilih / di-Push/Pull sendiri-sendiri
  intersectSelection(denganPilihan) {
    const fs = [...this.sel.faces];
    if (denganPilihan && fs.length < 2) return this.flash('Pilih minimal 2 bidang untuk "Dengan pilihan"');
    const before = this.model.snapshot();
    const A = fs.length ? fs : [...this.model.faces.keys()];
    const n = this.model.intersectFaces(A, denganPilihan ? fs : null);
    if (!n) {
      this.flash('Tidak ada perpotongan bidang');
      return;
    }
    if (this.ctx) this.viewer.forgetDef(this.root.defs.get(this.ctx.defId)?.model);
    this.clearSelection(false);
    this.commit(before);
    this.flash(`Potong Bidang: ${n} garis potong baru — potongannya sekarang bisa di-Push/Pull`);
  }

  reverseSelectedFaces() {
    const n = this.sel.faces.size;
    if (!n) return this.flash('Pilih bidang dulu');
    const before = this.model.snapshot();
    this.model.reverseFaces([...this.sel.faces]);
    this.commit(before);
    this.flash(`${n} bidang dibalik`);
  }

  softenSelected(soft) {
    if (!this.sel.edges.size) return;
    const before = this.model.snapshot();
    const n = this.model.setSoft([...this.sel.edges], soft);
    if (this.ctx) this.viewer.forgetDef(this.root.defs.get(this.ctx.defId)?.model);
    this.commit(before);
    this.flash(soft ? `${n} garis dihaluskan (Tampilan › Garis halus untuk melihatnya)` : `${n} garis ditegaskan`);
  }

  toggleSoft() {
    this.viewer.showSoft = !this.viewer.showSoft;
    this.viewer.lupakanSemuaDef();
    this.refresh();
  }

  async renameDefinition(defId) {
    const d = this.root.defs.get(defId);
    if (!d) return;
    const r = await showDialog({ title: 'Ganti Nama', fields: [{ key: 'nama', label: 'Nama', value: d.name }], ok: 'Simpan' });
    if (!r || !r.nama) return;
    const before = this.root.snapshot();
    this.root.defs.get(defId).name = r.nama;
    this.commit(before);
  }

  deleteDefinition(defId) {
    const d = this.root.defs.get(defId);
    if (!d) return;
    const n = this.root.instanceCount(defId);
    if (n && !confirm(`Hapus komponen "${d.name}" beserta ${n} salinannya?`)) return;
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    for (const i of [...this.root.instances.values()]) if (i.defId === defId) this.root.instances.delete(i.id);
    this.root.defs.delete(defId);
    this.commit(before);
  }

  selectInstancesOf(defId) {
    if (this.ctx) this.exitEdit(false);
    this.clearSelection(false);
    for (const i of this.root.instances.values()) if (i.defId === defId) this.sel.instances.add(i.id);
    this.setTool('select');
    this.refresh();
  }

  updateComponentPanel() {
    const box = document.getElementById('components');
    if (!box) return;
    const defs = [...this.root.defs.values()].filter((d) => d.type === 'component');
    const sig = JSON.stringify(defs.map((d) => [d.id, d.name, this.root.instanceCount(d.id)])) + (this.ctx?.defId || '');
    if (sig === this.compSig) return;
    this.compSig = sig;
    let html = '<div class="comp-top"><button class="mat-btn wide" data-act="rack">+ Buat Rak…</button><button class="mat-btn wide" data-act="excel" title="Ekspor jumlah rak & posisi palet ke Excel">Ekspor Excel</button><button class="mat-btn wide" data-act="mapping" title="Peta rak per bay, jumlah PP dan CBM, dan rencana inbound per bulan">Mapping PP &amp; CBM</button></div>';
    if (!defs.length) html += '<div class="empty small">Belum ada komponen. Pilih geometri lalu tekan G, atau buat rak.</div>';
    for (const d of defs) {
      const n = this.root.instanceCount(d.id);
      const pal = d.meta?.jenis === 'rak' ? ` · ${d.meta.posisiPalet} palet/rak` : d.meta?.jenis === 'blok' ? ` · ${d.meta.posisiPalet} palet/lajur` : '';
      html += `<div class="comp-row${this.ctx?.defId === d.id ? ' editing' : ''}"><div class="comp-name" title="${esc(d.name)}">${esc(d.name)}<small>${n}× di model${pal}</small></div>
        <div class="comp-acts">
          <button title="Tempatkan salinan baru" data-act="place" data-id="${d.id}">＋</button>
          <button title="Pilih semua salinan" data-act="select" data-id="${d.id}">◎</button>
          <button title="Ganti nama" data-act="rename" data-id="${d.id}">✎</button>
          <button title="Hapus komponen" data-act="delete" data-id="${d.id}">✕</button>
        </div></div>`;
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = Number(b.dataset.id);
        ({
          rack: () => this.createRack(),
          excel: () => this.exportExcel(),
          mapping: () => this.eksporMapping(),
          place: () => this.startPlacing(id),
          select: () => this.selectInstancesOf(id),
          rename: () => this.renameDefinition(id),
          delete: () => this.deleteDefinition(id),
        })[b.dataset.act]();
      })
    );
  }

  // ---------- menu klik kanan ----------
  showContextMenu(p, clientX, clientY) {
    const sel = this.sel;
    const nSel = sel.faces.size + sel.edges.size + sel.instances.size + sel.dims.size + sel.guides.size + sel.labels.size;
    // pilihan yang sudah ada (mis. hasil blok) tetap dipakai; benda di bawah kursor hanya dipilih bila belum ada pilihan
    const hit = nSel ? null : this.tools.select.pickEntity(p);
    if (hit) {
      const set = { dim: sel.dims, guide: sel.guides, label: sel.labels, instance: sel.instances, edge: sel.edges }[hit.type] || sel.faces;
      if (!set.has(hit.id)) {
        this.clearSelection(false);
        set.add(hit.id);
        if (hit.type === 'instance') this.expandKelompok();
        this.refresh();
      }
    }
    const hasGeo = sel.faces.size + sel.edges.size > 0;
    const nInst = sel.instances.size;
    const one = nInst === 1 ? this.root.instances.get([...sel.instances][0]) : null;
    const items = [];
    const kels = new Set([...sel.instances].map((id) => this.root.instances.get(id)?.kel || 0));
    const satuKel = !this.ctx && nInst > 1 && kels.size === 1 && !kels.has(0) ? [...kels][0] : null;
    if (satuKel) {
      items.push({ label: 'Masuk grup (pilih satu objek)', action: () => this.openKelompok([...sel.instances][0]) });
      items.push({ label: 'Pecah grup', action: () => this.explodeSelection() });
      items.push('-');
    }
    if (one && this.bisaDiatur(one.id)) {
      items.push({ label: this.root.defs.get(one.defId).meta.jenis === 'tulisan' ? 'Ubah Tulisan…' : 'Pengaturan… (ukuran, harga, link)', key: 'klik 2x', action: () => this.pengaturan(one.id) });
      if (this.root.defs.get(one.defId).meta.link) items.push({ label: 'Buka link pembelian', action: () => this.bukaLink(one.id) });
    }
    if (one) {
      const d = this.root.defs.get(one.defId);
      items.push({ label: `Edit ${d.type === 'group' ? 'grup' : 'komponen'}`, action: () => this.enterEdit(one.id) });
    }
    if (nInst || hasGeo) items.push({ label: 'Putar & Balik Arah', items: this.menuPutarBalik() });
    if (nInst) {
      if (!satuKel) items.push({ label: 'Pecah (Explode)', action: () => this.explodeSelection() });
    }
    if (one && this.root.defs.get(one.defId).type === 'component') {
      items.push('-');
      items.push({ label: 'Pilih semua salinan', action: () => this.selectInstancesOf(one.defId) });
      items.push({ label: 'Ganti nama komponen…', action: () => this.renameDefinition(one.defId) });
    }
    if ((hasGeo || nInst) && !this.ctx) {
      if (items.length) items.push('-');
      items.push({ label: 'Buat Grup', key: 'Ctrl+G', action: () => this.makeDefinition('group') });
      items.push({ label: 'Buat Komponen…', key: 'G', action: () => this.makeDefinition('component') });
    }
    // berlaku untuk satu benda, satu grup, maupun hasil blok banyak benda
    if (nInst) {
      if (items.length) items.push('-');
      const terkunci = [...sel.instances].every((id) => this.root.instances.get(id)?.locked);
      const jml = nInst > 1 ? ` (${nInst} objek)` : '';
      items.push({ label: 'Sembunyikan' + jml, key: 'Ctrl+H', action: () => this.setHidden(true) });
      items.push({ label: (terkunci ? 'Buka kunci' : 'Kunci') + jml, action: () => this.setLocked(!terkunci) });
    }
    if (!this.ctx && this.adaTersembunyi()) {
      if (items.length && !nInst) items.push('-');
      items.push({ label: 'Tampilkan', items: this.menuTampilkan() });
    }
    if (sel.faces.size) {
      if (items.length) items.push('-');
      items.push({ label: 'Potong Bidang: dengan model', action: () => this.intersectSelection(false) });
      if (sel.faces.size > 1) items.push({ label: 'Potong Bidang: dengan pilihan', action: () => this.intersectSelection(true) });
      items.push({ label: 'Balik Bidang', action: () => this.reverseSelectedFaces() });
    }
    if (sel.labels.size === 1) items.push({ label: 'Ubah teks…', action: () => this.editLabel([...sel.labels][0]) });
    if (hasGeo || nInst) {
      if (items.length) items.push('-');
      items.push({ label: 'Potong', key: 'Ctrl+X', action: () => this.cutSelection() });
      items.push({ label: 'Salin', key: 'Ctrl+C', action: () => this.copySelection() });
    }
    if (this.clipboard) items.push({ label: 'Tempel', key: 'Ctrl+V', action: () => this.paste(false) });
    if (hasGeo || nInst || sel.dims.size || sel.guides.size || sel.labels.size) {
      if (items.length) items.push('-');
      items.push({ label: 'Hapus', key: 'Del', action: () => this.deleteSelection() });
    }
    if (this.ctx) {
      if (items.length) items.push('-');
      items.push({ label: 'Keluar dari grup/komponen', key: 'Esc', action: () => this.exitEdit() });
    }
    if (!items.length || (items.length === 1 && items[0].items)) items.push({ label: 'Buat Rak…', action: () => this.createRack() }, { label: 'Zoom Semua', action: () => this.zoomAll() }); // klik di tempat kosong
    showContextMenuAt(items, clientX, clientY);
  }

  // ---------- proyeksi ----------
  setParallel(on, notify = true) {
    this.viewer.setParallel(on);
    this.parallelBtn?.classList.toggle('active', this.viewer.parallel);
    this.updateMarkerOnly?.();
    if (notify) this.flash(this.viewer.parallel ? 'Proyeksi paralel (tanpa perspektif)' : 'Perspektif');
  }

  // denah: pandangan atas tanpa perspektif, cocok untuk layout gudang
  planView() {
    this.pushCamera();
    this.setParallel(true, false);
    this.viewer.setView('atas', this.model);
    this.flash('Denah: pandangan atas, proyeksi paralel');
  }

  // grid kotak-kotak di lantai; awalnya mati, pilihan pengguna diingat
  tampilGrid(on) {
    this.viewer.grid.children.slice(0, 2).forEach((c) => (c.visible = on));
    this.viewer.render();
  }

  toggleGrid(which) {
    const kids = this.viewer.grid.children;
    const list = which === 'grid' ? kids.slice(0, 2) : kids.slice(2);
    const vis = !list[0].visible;
    list.forEach((c) => (c.visible = vis));
    if (which === 'grid') { try { localStorage.setItem('esa.grid', vis ? '1' : '0'); } catch {} }
    this.viewer.render();
  }

  // ---------- kamera: riwayat, pandangan ----------
  pushCamera() {
    const s = this.cameraState();
    this.camHist = this.camHist.slice(0, this.camIdx + 1);
    const last = this.camHist[this.camHist.length - 1];
    if (!last || JSON.stringify(last) !== JSON.stringify(s)) this.camHist.push(s);
    if (this.camHist.length > 60) this.camHist.shift();
    this.camIdx = this.camHist.length - 1;
  }

  prevCamera() {
    if (this.camIdx === this.camHist.length - 1) {
      const n = this.camHist.length;
      this.pushCamera();
      if (this.camHist.length === n) this.camIdx = n - 1;
    }
    if (this.camIdx <= 0) return this.flash('Tidak ada pandangan sebelumnya');
    this.camIdx--;
    this.setCameraState(this.camHist[this.camIdx]);
  }

  nextCamera() {
    if (this.camIdx >= this.camHist.length - 1) return this.flash('Tidak ada pandangan berikutnya');
    this.camIdx++;
    this.setCameraState(this.camHist[this.camIdx]);
  }

  setView(name) {
    this.pushCamera();
    this.viewer.setView(name, this.model);
    this.updateMarkerOnly();
  }

  zoomAll() {
    this.pushCamera();
    this.viewer.zoomExtents(this.model);
  }

  // ---------- gaya tampilan & garis bantu ----------
  setFaceStyle(id) {
    this.viewer.faceStyle = id;
    this.refresh();
    const names = { rangka: 'Rangka', garis: 'Garis tersembunyi', warna: 'Berwarna', tekstur: 'Berwarna dengan tekstur', monokrom: 'Monokrom', orientasi: 'Orientasi bidang (putih = depan, biru = belakang)' };
    this.flash('Gaya bidang: ' + names[id]);
  }

  toggleGuides() {
    this.viewer.guidesVisible = !this.viewer.guidesVisible;
    this.refresh();
  }

  clearGuides() {
    if (!this.model.guides.size) return;
    const before = this.model.snapshot();
    this.model.guides.clear();
    this.commit(before);
    this.flash('Semua garis bantu dihapus');
  }

  // ---------- sembunyikan & kunci (grup/komponen) ----------
  blockedByLock() {
    const locked = [...this.sel.instances].some((id) => this.root.instances.get(id)?.locked);
    if (locked) this.flash('Ada grup/komponen terkunci. Klik kanan › Buka kunci dulu.', 4000);
    return locked;
  }

  setHidden(hidden) {
    const ids = [...this.sel.instances];
    if (!ids.length) return this.flash('Sembunyikan berlaku untuk grup/komponen. Jadikan grup dulu (Ctrl+G).');
    const before = this.root.snapshot();
    for (const id of ids) this.root.instances.get(id).hidden = hidden;
    if (hidden) this.terakhirSembunyi = ids;
    this.openKel = null;
    this.clearSelection(false);
    this.commit(before);
    this.flash(`${ids.length} objek disembunyikan. Klik kanan › Tampilkan untuk memunculkannya lagi.`, 4000);
  }

  adaTersembunyi() {
    for (const i of this.root.instances.values()) if (i.hidden) return true;
    return false;
  }

  // isi submenu "Tampilkan": semua, yang terakhir, lalu satu baris per grup / jenis benda
  menuTampilkan() {
    const list = daftarTersembunyi(this.root);
    const total = list.reduce((s, x) => s + x.ids.length, 0);
    const items = [{ label: `Tampilkan semua (${total} objek)`, key: 'Ctrl+Shift+H', action: () => this.unhideAll() }];
    const akhir = (this.terakhirSembunyi || []).filter((id) => this.root.instances.get(id)?.hidden);
    if (akhir.length && akhir.length < total) items.push({ label: `Yang terakhir disembunyikan (${akhir.length})`, action: () => this.tampilkan(akhir) });
    if (list.length > 1) {
      items.push('-');
      for (const x of list.slice(0, 14)) items.push({ label: esc(x.nama) + (x.ids.length > 1 ? ` (${x.ids.length})` : ''), action: () => this.tampilkan(x.ids) });
      if (list.length > 14) items.push({ label: `… dan ${list.length - 14} jenis lagi: pakai Tampilkan semua`, action: () => this.unhideAll() });
    }
    return items;
  }

  // munculkan objek tertentu, lalu pilih supaya mudah dikenali
  tampilkan(ids) {
    ids = ids.filter((id) => this.root.instances.get(id)?.hidden);
    if (!ids.length) return;
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    for (const id of ids) this.root.instances.get(id).hidden = false;
    this.openKel = null;
    this.clearSelection(false);
    for (const id of ids) this.sel.instances.add(id);
    this.expandKelompok();
    this.commit(before);
    this.flash(`${ids.length} objek ditampilkan lagi`);
  }

  unhideAll() {
    const hid = [...this.root.instances.values()].filter((i) => i.hidden);
    if (!hid.length) return this.flash('Tidak ada objek yang tersembunyi');
    if (this.ctx) this.exitEdit(false);
    const before = this.root.snapshot();
    hid.forEach((i) => (i.hidden = false));
    this.commit(before);
    this.flash(`${hid.length} objek ditampilkan lagi`);
  }

  setLocked(locked) {
    const ids = [...this.sel.instances];
    if (!ids.length) return;
    const before = this.root.snapshot();
    for (const id of ids) this.root.instances.get(id).locked = locked;
    this.commit(before);
    this.flash(locked ? `${ids.length} dikunci: tidak bisa dipindah, diubah, atau dihapus` : `${ids.length} dibuka kuncinya`);
  }

  selectionBounds() {
    const m = this.model;
    const vs = m.verticesOf([...this.sel.faces], [...this.sel.edges]);
    const b = new THREE.Box3();
    for (const v of vs) b.expandByPoint(m.pos(v));
    for (const id of this.sel.instances) {
      const ib = m.instanceBounds(id);
      if (ib) b.union(new THREE.Box3(ib.min, ib.max));
    }
    return b.isEmpty() ? null : { min: b.min, max: b.max };
  }

  // ---------- papan klip ----------
  copySelection(silent = false) {
    const sel = this.sel;
    if (!sel.faces.size && !sel.edges.size && !sel.instances.size) return false;
    const m = this.model;
    const M = this.ctx ? this.root.instanceMatrix(this.ctx.instanceId) : new THREE.Matrix4();
    const geo = new Model();
    geo.mergeFrom(m.extract([...sel.faces], [...sel.edges]), M);
    const instances = [];
    if (!this.ctx) {
      for (const id of sel.instances) {
        const i = this.root.instances.get(id);
        const d = this.root.defs.get(i.defId);
        instances.push({ defId: i.defId, m: [...i.m], mat: i.mat || null, kel: i.kel || null, hidden: !!i.hidden, def: { name: d.name, type: d.type, meta: d.meta, geo: d.model.toJSON() } });
      }
    }
    const b = new THREE.Box3();
    for (const v of geo.verts.values()) b.expandByPoint(v.p);
    for (const id of this.ctx ? [] : sel.instances) {
      const ib = this.root.instanceBounds(id);
      if (ib) b.union(new THREE.Box3(ib.min, ib.max));
    }
    this.clipboard = { geo, instances, base: b.isEmpty() ? new THREE.Vector3() : b.min.clone() };
    if (!silent) this.flash('Disalin ke papan klip');
    return true;
  }

  cutSelection() {
    if (this.blockedByLock()) return;
    if (!this.copySelection(true)) return;
    this.deleteSelection();
    this.flash('Dipotong ke papan klip');
  }

  // inPlace = di posisi semula; selain itu menempel di kursor lalu bisa dipindah dan diklik
  paste(inPlace) {
    const clip = this.clipboard;
    if (!clip) return this.flash('Papan klip kosong');
    this.tool.cancel();
    const m = this.model;
    const Minv = this.ctx ? this.root.instanceMatrix(this.ctx.instanceId).invert() : new THREE.Matrix4();
    let delta = new THREE.Vector3();
    if (!inPlace) {
      const p = this.lastPointer;
      const g = p && this.viewer.ray(p.x, p.y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -clip.base.z), new THREE.Vector3());
      const base = clip.base.clone().applyMatrix4(Minv);
      delta = g ? g.sub(base) : new THREE.Vector3(1, 1, 0);
    }
    const before = m.snapshot();
    const T = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z).multiply(Minv);
    const r = m.mergeFrom(clip.geo, T);
    this.clearSelection(false);
    r.faces.forEach((id) => id && this.sel.faces.add(id));
    r.edges.forEach((id) => id && this.sel.edges.add(id));
    if (clip.instances.length && this.ctx) this.flash('Grup/komponen tidak ditempel di dalam komponen (hanya garis & bidang).', 4000);
    if (!this.ctx) {
      const kelBaru = new Map();
      for (const ci of clip.instances) {
        let defId = ci.defId;
        if (!this.root.defs.has(defId)) {
          const dm = new Model();
          dm.fromJSON(ci.def.geo);
          defId = this.root.addDefinition(ci.def.name, ci.def.type, dm, ci.def.meta);
          ci.defId = defId;
        }
        const M = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z).multiply(new THREE.Matrix4().fromArray(ci.m));
        const nid = this.root.addInstance(defId, M, ci.mat);
        if (ci.hidden) this.root.instances.get(nid).hidden = true;
        if (ci.kel) {
          if (!kelBaru.has(ci.kel)) kelBaru.set(ci.kel, this.root.newId());
          this.root.instances.get(nid).kel = kelBaru.get(ci.kel);
        }
        this.sel.instances.add(nid);
      }
    }
    if (!this.sel.faces.size && !this.sel.edges.size && !this.sel.instances.size) {
      m.restore(before);
      this.refresh();
      return this.flash('Tidak ada yang baru ditempel (sudah ada di tempat yang sama)');
    }
    if (inPlace) {
      this.commit(before);
      return this.flash('Ditempel di tempat');
    }
    this.refresh();
    this.setTool('move');
    this.tools.move.startPasted(before, clip.base.clone().applyMatrix4(Minv).add(delta));
  }

  // ---------- ekspor gambar, STL, cetak ----------
  async viewImage(scale = 2) {
    const canvas = this.viewer.renderToCanvas(scale);
    this.drawDims();
    if (this.dimsEl && this.dimsEl.childElementCount) {
      // salin gaya terhitung ke tiap elemen (lembar gaya file:// tidak bisa dibaca dari skrip)
      const clone = this.dimsEl.cloneNode(true);
      const live = [...this.dimsEl.querySelectorAll('*')];
      const copies = [...clone.querySelectorAll('*')];
      const props = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor'];
      live.forEach((el, i) => {
        const cs = getComputedStyle(el);
        copies[i].setAttribute('style', props.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(';'));
      });
      const svgInner = clone.innerHTML;
      const w = this.viewer.width;
      const h = this.viewer.height;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svgInner}</svg>`;
      const img = new Image();
      await new Promise((ok, fail) => {
        img.onload = ok;
        img.onerror = fail;
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      }).catch(() => null);
      if (img.complete && img.naturalWidth) canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    return canvas;
  }

  docTitle() {
    return this.filePath ? this.filePath.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') : 'Tanpa judul';
  }

  async exportImage() {
    const canvas = await this.viewImage(2);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const data = new Uint8Array(await blob.arrayBuffer());
    const name = `${this.docTitle()}.png`;
    if (window.esa) {
      const res = await window.esa.exportFile({ data, ext: 'png', name: 'Gambar PNG', defaultName: name });
      if (res) this.flash('Gambar tersimpan: ' + res.split(/[\\/]/).pop());
    } else download(name, data, 'image/png');
  }

  async exportSTLFile() {
    const stl = exportSTL(this.root);
    const name = `${this.docTitle()}.stl`;
    if (window.esa) {
      const res = await window.esa.exportFile({ data: stl, ext: 'stl', name: 'STL 3D', defaultName: name });
      if (res) this.flash('STL tersimpan (satuan mm): ' + res.split(/[\\/]/).pop());
    } else download(name, stl, 'model/stl');
  }

  async printView() {
    const canvas = await this.viewImage(2);
    let area = document.getElementById('print-area');
    if (!area) {
      area = document.createElement('div');
      area.id = 'print-area';
      document.body.appendChild(area);
    }
    area.innerHTML = `<h1>${esc(this.docTitle())}</h1><img src="${canvas.toDataURL('image/png')}" alt=""/><p>Esa · ${new Date().toLocaleString('id-ID')}</p>`;
    await new Promise((r) => setTimeout(r, 50));
    window.print();
  }

  toggleXray() {
    this.viewer.xray = !this.viewer.xray;
    this.refresh();
    this.flash(this.viewer.xray ? 'Mode X-ray aktif' : 'Mode X-ray mati');
  }

  togglePanel() {
    document.body.classList.toggle('no-panel');
    setTimeout(() => this.viewer.resize(), 0);
  }

  showPanelSection(id) {
    if (document.body.classList.contains('no-panel')) this.togglePanel();
    document.getElementById(id).scrollIntoView({ behavior: 'smooth' });
  }

  setUnitPref(u) {
    setUnit(u);
    localStorage.setItem('esa.satuan', u);
    this.refresh();
    this.flash('Satuan: ' + UNITS[u].label);
  }

  // ---------- panel material ----------
  buildMaterialPanel() {
    const box = document.getElementById('materials');
    let html = '<div class="mat-current"><span class="mat-swatch big" id="mat-cur-sw"></span><div><div id="mat-cur-name"></div><small>Klik bidang dengan alat Cat (B)</small></div></div>';
    for (const g of LIBRARY) {
      html += `<div class="mat-group">${g.grup}</div><div class="mat-grid">`;
      for (const m of g.items) html += `<button class="mat-swatch" data-mat="${m.id}" title="${m.nama}" style="${swatchStyle(m)}"></button>`;
      html += '</div>';
    }
    html += '<div class="mat-group">Lainnya</div><div class="mat-actions">';
    html += '<label class="mat-btn">Warna bebas… <input type="color" id="mat-color" value="#2f6fc0" /></label>';
    html += '<button class="mat-btn" id="mat-default">Bawaan</button></div>';
    box.innerHTML = html;
    box.querySelectorAll('[data-mat]').forEach((b) => b.addEventListener('click', () => this.setMaterial(b.dataset.mat, true)));
    document.getElementById('mat-color').addEventListener('input', (e) => this.setMaterial(e.target.value.toLowerCase(), true));
    document.getElementById('mat-default').addEventListener('click', () => this.setMaterial(null, true));
    this.updateMaterialPanel();
  }

  setMaterial(id, activate = true) {
    this.currentMaterial = id;
    this.updateMaterialPanel();
    if (activate && this.tool?.name !== 'paint') this.setTool('paint');
  }

  updateMaterialPanel() {
    const info = materialInfo(this.currentMaterial);
    document.getElementById('mat-cur-sw').setAttribute('style', info ? swatchStyle(info) : 'background:#fbf7ee');
    document.getElementById('mat-cur-name').textContent = info ? info.nama : 'Bawaan (tanpa material)';
    document.querySelectorAll('#materials [data-mat]').forEach((b) => b.classList.toggle('active', b.dataset.mat === this.currentMaterial));
  }

  iconButton(icon, title, onClick, key = '') {
    const b = document.createElement('button');
    b.className = 'icon';
    b.title = title;
    b.innerHTML = ICONS[icon] + (key ? `<span class="key">${key}</span>` : '');
    b.addEventListener('click', () => {
      onClick();
      b.blur();
    });
    return b;
  }

  setTool(name) {
    if (this.tool) this.tool.deactivate();
    this.tool = this.tools[name];
    document.getElementById('viewport').style.setProperty('--kursor', kursorAlat(name));
    this.clearVCB();
    this.tool.activate();
    document.querySelectorAll('#toolbar button').forEach((b) => b.classList.toggle('active', b.dataset.tool === name));
    document.getElementById('viewport').className = 'tool-' + name;
  }

  setHint(text) {
    document.getElementById('hint').textContent = text || '';
  }

  setVCB(label, value) {
    document.getElementById('vcb-label').textContent = label || 'Ukuran';
    if (!this.vcbBuffer) document.getElementById('vcb-value').textContent = value || '';
  }

  clearVCB() {
    this.vcbBuffer = '';
    const el = document.getElementById('vcb-value');
    el.classList.remove('typing');
    el.textContent = '';
  }

  flash(msg, ms = 2500) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  showInference(inf) {
    this.lastInf = inf;
    drawMarker(this.markerEl, this.viewer, inf);
  }

  updateMarkerOnly() {
    drawMarker(this.markerEl, this.viewer, this.lastInf);
  }

  // ---------- ukuran (dimensi) di layar ----------
  // garis ukur digambar sebagai SVG di atas kanvas agar tulisannya selalu tajam dan mudah dibaca
  dimScreen(a, b, off) {
    const v = this.viewer;
    const A = v.toScreen(a);
    const B = v.toScreen(b);
    const A2 = v.toScreen(a.clone().add(off));
    const B2 = v.toScreen(b.clone().add(off));
    if (A.behind || B.behind || A2.behind || B2.behind) return null;
    return { A, B, A2, B2 };
  }

  // letak tulisan ukuran: di atas garisnya; bila garisnya lebih pendek dari tulisan, mendatar di sampingnya agar terbaca
  dimTeks(A2, B2, text) {
    const ux = B2.x - A2.x;
    const uy = B2.y - A2.y;
    const w = text.length * 6.6 + 10;
    const mx = (A2.x + B2.x) / 2;
    const my = (A2.y + B2.y) / 2;
    if (Math.hypot(ux, uy) < w + 6) {
      const tegak = Math.abs(uy) > Math.abs(ux);
      return { x: tegak ? mx + w / 2 + 11 : mx, y: tegak ? my : my - 18, sudut: 0, w };
    }
    let sudut = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (sudut > 90) sudut -= 180;
    if (sudut < -90) sudut += 180;
    const r = (sudut * Math.PI) / 180;
    return { x: mx + Math.sin(r) * 9.5, y: my - Math.cos(r) * 9.5, sudut, w };
  }

  dimSVG(a, b, off, cls) {
    const s = this.dimScreen(a, b, off);
    if (!s) return '';
    const { A, B, A2, B2 } = s;
    const f = (n) => n.toFixed(1);
    let out = `<g class="${cls}">`;
    // garis bantu dari benda ke garis ukur, sedikit melewatinya
    for (const [P, Q] of [[A, A2], [B, B2]]) {
      const dx = Q.x - P.x;
      const dy = Q.y - P.y;
      const L = Math.hypot(dx, dy);
      if (L < 2) continue;
      const gap = Math.min(4, L / 3);
      out += `<line class="ext" x1="${f(P.x + (dx / L) * gap)}" y1="${f(P.y + (dy / L) * gap)}" x2="${f(Q.x + (dx / L) * 7)}" y2="${f(Q.y + (dy / L) * 7)}"/>`;
    }
    out += `<line class="dl" x1="${f(A2.x)}" y1="${f(A2.y)}" x2="${f(B2.x)}" y2="${f(B2.y)}"/>`;
    // tanda miring (gaya gambar arsitek) di kedua ujung
    const ux = B2.x - A2.x;
    const uy = B2.y - A2.y;
    const ul = Math.hypot(ux, uy) || 1;
    const tx = ((ux - uy) / ul) * 5;
    const ty = ((uy + ux) / ul) * 5;
    for (const P of [A2, B2]) out += `<line class="tick" x1="${f(P.x - tx)}" y1="${f(P.y - ty)}" x2="${f(P.x + tx)}" y2="${f(P.y + ty)}"/><circle class="dot" cx="${f(P.x)}" cy="${f(P.y)}" r="1.8"/>`;
    const text = formatLength(a.distanceTo(b));
    const t = this.dimTeks(A2, B2, text);
    out += `<g transform="translate(${f(t.x)} ${f(t.y)}) rotate(${t.sudut.toFixed(1)})"><rect class="lbl" x="${f(-t.w / 2)}" y="-7.5" width="${f(t.w)}" height="15" rx="3"/><text x="0" y="3.5">${esc(text)}</text></g>`;
    return out + '</g>';
  }

  drawDims() {
    if (!this.dimsEl) return;
    this.dimsEl.innerHTML = this.annotationsSVG();
  }

  // label teks: garis penunjuk dari titik acuan ke kotak tulisan
  labelSVG(l, cls) {
    const v = this.viewer;
    const P = v.toScreen(l.p);
    const Q = v.toScreen(l.q);
    if (P.behind || Q.behind) return '';
    const f = (n) => n.toFixed(1);
    const text = esc(l.text);
    const w = l.text.length * 6.6 + 14;
    let out = `<g class="${cls}">`;
    if (Math.hypot(Q.x - P.x, Q.y - P.y) > 3) out += `<line class="leader" x1="${f(P.x)}" y1="${f(P.y)}" x2="${f(Q.x)}" y2="${f(Q.y)}"/>`;
    out += `<circle class="dot" cx="${f(P.x)}" cy="${f(P.y)}" r="2.2"/>`;
    out += `<rect class="lbl" x="${f(Q.x - w / 2)}" y="${f(Q.y - 10)}" width="${f(w)}" height="19" rx="4"/><text x="${f(Q.x)}" y="${f(Q.y + 4)}">${text}</text>`;
    return out + '</g>';
  }

  pickLabel(sx, sy) {
    for (const l of this.model.labels.values()) {
      const Q = this.viewer.toScreen(l.q);
      if (Q.behind) continue;
      const w = l.text.length * 6.6 + 14;
      if (Math.abs(sx - Q.x) < w / 2 && Math.abs(sy - Q.y) < 11) return l.id;
    }
    return null;
  }

  async editLabel(id) {
    const l = this.model.labels.get(id);
    if (!l) return;
    const res = await showDialog({ title: 'Ubah teks', fields: [{ key: 'text', label: 'Tulisan', type: 'text', value: l.text }], ok: 'Simpan' });
    if (!res || res.text === l.text) return;
    const before = this.model.snapshot();
    if (res.text) this.model.labels.get(id).text = res.text;
    else this.model.labels.delete(id);
    this.commit(before);
  }

  annotationsSVG() {
    const m = this.model;
    let html = this.labelBarangSVG();
    for (const l of m.labels.values()) html += this.labelSVG(l, this.labelHighlight?.has(l.id) ? 'label sel' : 'label');
    if (this.previewLabel) html += this.labelSVG(this.previewLabel, 'label preview');
    for (const d of m.dims.values()) {
      const { a, b } = m.dimPoints(d);
      html += this.dimSVG(a, b, d.off, this.dimHighlight?.has(d.id) ? 'dim sel' : 'dim');
    }
    if (this.previewDim) html += this.dimSVG(this.previewDim.a, this.previewDim.b, this.previewDim.off, 'dim preview');
    return html;
  }

  // ukuran di bawah kursor (dekat garis ukur atau tulisannya)
  pickDim(sx, sy) {
    const m = this.model;
    let best = null;
    for (const d of m.dims.values()) {
      const { a, b } = m.dimPoints(d);
      const s = this.dimScreen(a, b, d.off);
      if (!s) continue;
      const { A2, B2 } = s;
      const dx = B2.x - A2.x;
      const dy = B2.y - A2.y;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, ((sx - A2.x) * dx + (sy - A2.y) * dy) / l2));
      let dist = Math.hypot(A2.x + dx * t - sx, A2.y + dy * t - sy);
      // tulisan berada sedikit di atas garis
      const L = this.dimTeks(A2, B2, formatLength(a.distanceTo(b)));
      const r = (L.sudut * Math.PI) / 180;
      const px = (sx - L.x) * Math.cos(r) + (sy - L.y) * Math.sin(r);
      const py = (sy - L.y) * Math.cos(r) - (sx - L.x) * Math.sin(r);
      if (Math.abs(px) < L.w / 2 + 2 && Math.abs(py) < 10) dist = Math.min(dist, 3);
      if (dist < 6 && (!best || dist < best.dist)) best = { id: d.id, dist };
    }
    return best ? best.id : null;
  }

  showSelectBox(a, b) {
    const el = document.getElementById('selbox');
    if (!a) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = Math.min(a.x, b.x) + 'px';
    el.style.top = Math.min(a.y, b.y) + 'px';
    el.style.width = Math.abs(b.x - a.x) + 'px';
    el.style.height = Math.abs(b.y - a.y) + 'px';
    el.classList.toggle('crossing', b.x < a.x);
  }

  clearSelection(refresh = true) {
    this.sel.faces.clear();
    this.sel.edges.clear();
    this.sel.instances.clear();
    this.sel.dims.clear();
    this.sel.guides.clear();
    this.sel.labels.clear();
    if (refresh) this.refresh();
  }

  // gambar ulang model + panel info
  refresh(highlight) {
    // buang pilihan yang sudah tidak ada
    for (const id of [...this.sel.faces]) if (!this.model.faces.has(id)) this.sel.faces.delete(id);
    for (const id of [...this.sel.edges]) if (!this.model.edges.has(id)) this.sel.edges.delete(id);
    for (const id of [...this.sel.instances]) if (this.ctx || !this.root.instances.has(id)) this.sel.instances.delete(id);
    for (const id of [...this.sel.dims]) if (!this.model.dims.has(id)) this.sel.dims.delete(id);
    for (const id of [...this.sel.guides]) if (!this.model.guides.has(id)) this.sel.guides.delete(id);
    for (const id of [...this.sel.labels]) if (!this.model.labels.has(id)) this.sel.labels.delete(id);
    // yang tersembunyi tidak ikut terpilih, kecuali anggota grup yang bagian lainnya terlihat: ikut pindah/terhapus bersama grupnya
    const kelTampak = new Set();
    for (const id of this.sel.instances) {
      const i = this.root.instances.get(id);
      if (i.kel && !i.hidden && i.kel !== this.openKel) kelTampak.add(i.kel);
    }
    for (const id of [...this.sel.instances]) {
      const i = this.root.instances.get(id);
      if (i.hidden && !kelTampak.has(i.kel)) this.sel.instances.delete(id);
    }
    const hl = highlight || this.sel;
    this.dimHighlight = hl.dims || new Set();
    this.labelHighlight = hl.labels || new Set();
    this.viewer.rebuildGuides(this.model, hl.guides || new Set());
    this.viewer.rebuildWorld(this.root, this.ctx, hl);
    this.viewer.rebuild(this.model, hl, this.hoverFace);
    this.updateInfo();
    this.updateComponentPanel();
  }

  barisIsiPalet(meta) {
    const i = isiPalet({ ...RACK_DEFAULTS, ...meta });
    const a = (v, d) => v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: d });
    return `<div class="row"><span>Isi 1 palet</span><span>${a(i.cbm, 2)} CBM · tinggi total ${a(i.total, 3)} m</span></div>`;
  }

  updateInfo() {
    const m = this.model;
    const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
    const { faces, edges, instances } = this.sel;
    let html = '';
    if (instances.size) {
      const defs = new Set([...instances].map((id) => this.root.instances.get(id).defId));
      if (instances.size === 1) {
        const inst = this.root.instances.get([...instances][0]);
        const d = this.root.defs.get(inst.defId);
        html += row(d.type === 'group' ? 'Grup' : 'Komponen', esc(d.name));
        if (d.type === 'component') html += row('Jumlah di model', this.root.instanceCount(d.id) + '×');
        const b = this.root.instanceBounds(inst.id);
        if (b) html += row('Posisi', `${formatLength(b.min.x, false)}; ${formatLength(b.min.y, false)}; ${formatLength(b.min.z, false)}`) + row('Ukuran (X×Y×Z)', dims(b));
        if (inst.mat) html += row('Warna', materialName(inst.mat));
        if (d.meta && d.meta.jenis === 'rak') {
          html += row('Posisi palet', d.meta.posisiPalet) + this.barisIsiPalet(d.meta);
          if (d.meta.elevasi?.length) html += row('Atas balok', d.meta.elevasi.map((z) => formatLength(z, false)).join(' · '));
          if (d.meta.beamToBeamHitung?.length) html += row('Beam to beam', [...new Set(d.meta.beamToBeamHitung.map((z) => formatLength(z, false)))].join(' / '));
          if (d.meta.tinggiBarang) html += row('Tinggi barang', formatLength(d.meta.tinggiBarang));
          if (d.meta.bayUnderpass?.length) html += row('Bay underpass', d.meta.bayUnderpass.join(', '));
        }
        if (d.meta?.jenis === 'blok') html += row('Posisi palet', d.meta.posisiPalet) + row('Susunan', `${d.meta.dalam} dalam × ${d.meta.tingkat} tingkat`) + this.barisIsiPalet(d.meta);
        if (d.meta?.jenis === 'tulisan') html += row('Tinggi huruf', formatLength(d.meta.tinggi)) + row('Tebal huruf', d.meta.tebal > 0 ? formatLength(d.meta.tebal) : 'datar');
        if (d.meta?.jenis === 'orang') html += row('Tinggi badan', formatLength(d.meta.tinggi)) + row('Tinggi mata', formatLength(d.meta.tinggiMata)) + row('Pose', POSE[d.meta.pose] || d.meta.pose);
        if (d.meta?.jenis === 'lampu') html += row('Cahaya', `${d.meta.lumen.toLocaleString('id-ID')} lm · ${d.meta.suhu} K`) + row('Tinggi pasang', formatLength(d.meta.tinggi));
        if (d.meta?.jenis === 'barang') html += row('Kategori', esc(d.meta.kategori)) + row('Ukuran P×L×T', d.meta.ukuran.map((x) => formatLength(x)).join(' × ')) + (d.meta.watt ? row('Daya', `${d.meta.watt.toLocaleString('id-ID')} W`) : '');
        if (d.meta?.harga > 0) html += row('Harga satuan', 'Rp ' + d.meta.harga.toLocaleString('id-ID'));
        if (d.meta?.jenis === 'impor') html += row('Berkas asal', esc(d.meta.berkas)) + row('Segitiga', d.meta.segitiga.toLocaleString('id-ID'));
        if (inst.locked) html += row('Status', '🔒 Terkunci');
      } else {
        const kels = new Set([...instances].map((id) => this.root.instances.get(id).kel || 0));
        if (kels.size === 1 && !kels.has(0)) html += row('Grup', `berisi ${this.root.kelompok([...kels][0]).length} objek`);
        html += row('Grup/komponen', instances.size) + row('Jenis', defs.size);
        let pp = 0;
        for (const id of instances) pp += this.root.defs.get(this.root.instances.get(id).defId).meta?.posisiPalet || 0;
        if (pp) html += row('Posisi palet', pp);
      }
    }
    const dsel = this.sel.dims;
    if (dsel.size) {
      const lens = [...dsel].map((id) => m.dimPoints(m.dims.get(id)).len);
      html += row('Ukuran (dimensi)', dsel.size) + row(dsel.size === 1 ? 'Panjang' : 'Total', formatLength(lens.reduce((x, y) => x + y, 0)));
    }
    if (this.sel.guides.size) html += row('Garis bantu', this.sel.guides.size);
    if (this.sel.labels.size) html += row('Teks', this.sel.labels.size);
    if (!faces.size && !edges.size && !instances.size && !dsel.size && !this.sel.guides.size && !this.sel.labels.size) html = '<div class="empty">Belum ada yang dipilih</div>';
    else if (faces.size || edges.size) {
      if (faces.size) {
        let area = 0;
        for (const id of faces) area += m.faceArea(id);
        html += row('Bidang', faces.size) + row('Luas', formatArea(area));
        const mats = new Set([...faces].map((id) => m.faces.get(id).mat || null));
        html += row('Material', mats.size === 1 ? materialName([...mats][0]) : `${mats.size} jenis`);
      }
      if (edges.size) {
        let len = 0;
        for (const id of edges) len += m.edgeLength(id);
        html += row('Garis', edges.size) + row(edges.size === 1 ? 'Panjang' : 'Total panjang', formatLength(len));
      }
      if (faces.size) {
        const vs = m.verticesOf([...faces], [...edges]);
        const b = boundsOf(m, vs);
        if (b) html += row('Ukuran (X×Y×Z)', dims(b));
      }
    }
    document.getElementById('info-sel').innerHTML = html;

    let floor = 0;
    for (const f of m.faces.values()) {
      const n = m.faceNormal(f);
      if (Math.abs(Math.abs(n.z) - 1) < 1e-6 && Math.abs(m.pos(f.loop[0]).z) < 1e-6) floor += m.faceArea(f);
    }
    const b = m.bounds();
    let mh = '';
    if (this.ctx) mh += row('Sedang mengedit', esc(this.root.defs.get(this.ctx.defId)?.name || ''));
    mh += row('Titik', m.verts.size) + row('Garis', m.edges.size) + row('Bidang', m.faces.size);
    if (!this.ctx) {
      mh += row('Grup/komponen', this.root.instances.size);
      const hid = [...this.root.instances.values()].filter((i) => i.hidden).length;
      if (hid) mh += row('Tersembunyi', hid);
    }
    mh += row('Luas lantai (z=0)', formatArea(floor));
    if (b) mh += row('Batas (X×Y×Z)', dims(b));
    // ringkasan rak untuk perhitungan kapasitas
    let racks = 0;
    let pallets = 0;
    let lajur = 0;
    let palBlok = 0;
    for (const inst of this.root.instances.values()) {
      const meta = this.root.defs.get(inst.defId)?.meta;
      if (meta && meta.jenis === 'rak') {
        racks++;
        pallets += meta.posisiPalet;
      } else if (meta && meta.jenis === 'blok') {
        lajur++;
        palBlok += meta.posisiPalet;
      }
    }
    if (racks) mh += row('Jumlah rak', racks) + row('Posisi palet rak', `<b>${pallets.toLocaleString('id-ID')}</b>`);
    if (lajur) mh += row('Lajur blok tumpuk', lajur) + row('Posisi palet blok', `<b>${palBlok.toLocaleString('id-ID')}</b>`);
    if (racks && lajur) mh += row('Total posisi palet', `<b>${(pallets + palBlok).toLocaleString('id-ID')}</b>`);
    let orang = 0;
    let lampu = 0;
    for (const inst of this.root.instances.values()) {
      const j = this.root.defs.get(inst.defId)?.meta?.jenis;
      if (j === 'orang') orang++;
      if (j === 'lampu') lampu++;
    }
    if (orang) mh += row('Orang', orang);
    if (lampu) mh += row('Lampu', lampu);
    document.getElementById('info-model').innerHTML = mh;
  }

  // ---------- urungkan / ulangi ----------
  // catat langkah urungkan untuk model yang sedang diedit
  commit(before) {
    this.undoStack.push({ key: this.ctx ? this.ctx.defId : 'root', data: before });
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this.setDirty(true);
    this.refresh();
  }

  // model sasaran sebuah langkah urungkan; keluar dari mode edit bila langkahnya milik model utama
  undoTarget(entry) {
    if (entry.key === 'root') {
      if (this.ctx) this.exitEdit(false);
      return this.root;
    }
    const d = this.root.defs.get(entry.key);
    if (!d) return null;
    this.viewer.forgetDef(d.model);
    return d.model;
  }

  undo() {
    if (!this.undoStack.length) return this.flash('Tidak ada yang bisa diurungkan');
    this.tool.cancel();
    const entry = this.undoStack.pop();
    const target = this.undoTarget(entry);
    if (!target) return this.undo();
    this.redoStack.push({ key: entry.key, data: target.snapshot() });
    target.restore(entry.data);
    this.clearSelection(false);
    this.resetToolMemory();
    this.setDirty(true);
    this.refresh();
  }

  redo() {
    if (!this.redoStack.length) return this.flash('Tidak ada yang bisa diulangi');
    this.tool.cancel();
    const entry = this.redoStack.pop();
    const target = this.undoTarget(entry);
    if (!target) return this.redo();
    this.undoStack.push({ key: entry.key, data: target.snapshot() });
    target.restore(entry.data);
    this.clearSelection(false);
    this.resetToolMemory();
    this.setDirty(true);
    this.refresh();
  }

  // setelah urungkan, alat tidak boleh lagi mengubah operasi terakhir lewat ketikan ukuran
  resetToolMemory() {
    for (const t of Object.values(this.tools)) {
      t.last = null;
      t.lastRect = null;
    }
  }

  deleteSelection() {
    const { faces, edges, instances, dims, guides, labels } = this.sel;
    if (!Object.values(this.sel).some((x) => x.size)) return;
    if (this.blockedByLock()) return;
    const before = this.model.snapshot();
    for (const id of dims) this.model.dims.delete(id);
    for (const id of guides) this.model.guides.delete(id);
    for (const id of labels) this.model.labels.delete(id);
    for (const id of faces) this.model.removeFace(id);
    for (const id of edges) this.model.eraseEdge(id);
    for (const id of instances) this.model.instances.delete(id);
    this.model.pruneDefs();
    this.model.removeOrphanVerts();
    this.clearSelection(false);
    this.commit(before);
  }

  setDirty(d) {
    this.dirty = d;
    const name = this.filePath ? this.filePath.split(/[\\/]/).pop() : 'Tanpa judul';
    const inside = this.ctx ? ' › ' + (this.root.defs.get(this.ctx.defId)?.name || '') : '';
    document.getElementById('docname').textContent = name + (d ? ' •' : '') + inside;
    document.title = `${name}${d ? ' •' : ''} — Esa`;
  }

  // ---------- berkas ----------
  async newFile() {
    if (this.dirty && !confirm('Perubahan belum disimpan. Buat model baru?')) return;
    if (this.ctx) this.exitEdit(false);
    this.root.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.filePath = null;
    this.mapping = null;
    this.clearSelection(false);
    this.setDirty(false);
    this.refresh();
    this.viewer.zoomExtents(this.model);
    this.buangOtomatis();
    this.layarAwal();
  }

  async saveFile(saveAs = false) {
    if (this.ctx) this.exitEdit(false);
    const data = this.dataDokumen();
    if (window.esa) {
      const res = await window.esa.save({ data, path: saveAs ? null : this.filePath });
      if (!res) return;
      this.filePath = res;
    } else {
      download('model.esa', data, 'application/json');
    }
    this.setDirty(false);
    this.buangOtomatis();
    this.flash('Tersimpan');
  }

  async openFile() {
    if (this.dirty && !confirm('Perubahan belum disimpan. Buka berkas lain?')) return;
    let res;
    if (window.esa) res = await window.esa.open();
    else res = await pickFile();
    if (!res) return;
    if (!this.loadDocument(res)) return false;
    this.buangOtomatis();
    return true;
  }

  async revertFile() {
    if (!this.filePath || !window.esa) return;
    if (!confirm('Buang semua perubahan dan muat ulang berkas yang tersimpan?')) return;
    const res = await window.esa.read(this.filePath);
    if (!res) return alert('Berkas tidak bisa dibaca lagi.');
    if (!this.loadDocument(res)) return;
    this.buangOtomatis();
    this.flash('Dikembalikan ke versi tersimpan');
  }

  loadDocument(res) {
    try {
      const j = JSON.parse(res.data);
      if (j.format !== 'esa-model' && j.format !== 'rancang-model') throw new Error('bukan berkas Esa');
      if (this.ctx) this.exitEdit(false);
      this.root.fromJSON(j);
      this.filePath = res.path || null;
      this.undoStack = [];
      this.redoStack = [];
      this.clearSelection(false);
      this.setDirty(false);
      this.refresh();
      if (j.satuan) this.setUnitPref(j.satuan);
      if (j.kamera) this.setCameraState(j.kamera);
      else this.viewer.zoomExtents(this.model);
      this.renderSettings = renderSettings(j.render);
      this.mapping = j.mapping || null;
      this.studio.result = null;
      this.viewer.grid.scale.setScalar(1);
      return true;
    } catch (err) {
      alert('Gagal membuka berkas: ' + err.message);
      return false;
    }
  }

  async exportFile() {
    const obj = exportOBJ(this.root);
    if (window.esa) {
      const res = await window.esa.exportFile({ data: obj, ext: 'obj', name: 'OBJ 3D' });
      if (res) this.flash('Diekspor ke ' + res.split(/[\\/]/).pop());
    } else download('model.obj', obj, 'text/plain');
  }

  // jumlah rak & posisi palet -> .xlsx (Ringkasan, Daftar Rak, Per Jenis, Denah bernomor)
  async exportExcel() {
    if (this.ctx) this.exitEdit();
    this.tool.cancel();
    const rep = rackReport(this.root);
    if (!rep.racks.length && !rep.totals.posisiBlok && !daftarBarang(this.root).length && !confirm('Belum ada rak atau barang di model. Tetap ekspor Excel kosong?')) return;
    this.flash('Menyiapkan Excel…');
    // gambar denah tanpa sorotan pilihan
    const saved = { faces: [...this.sel.faces], edges: [...this.sel.edges], instances: [...this.sel.instances], dims: [...this.sel.dims] };
    this.clearSelection(false);
    this.refresh();
    let planImage = null;
    try {
      planImage = this.denahRak(rep.racks);
    } catch (err) {
      console.warn('denah gagal dibuat', err);
    }
    for (const k of Object.keys(saved)) saved[k].forEach((id) => this.sel[k].add(id));
    this.refresh();
    const judul = this.filePath ? this.filePath.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') : 'Tanpa judul';
    const { data } = await buildRackWorkbook(this.root, { judul, planImage });
    const name = `${judul} - rak & palet.xlsx`;
    if (window.esa) {
      const res = await window.esa.exportFile({ data, ext: 'xlsx', name: 'Excel', defaultName: name });
      if (res) this.flash(`Excel tersimpan: ${res.split(/[\\/]/).pop()} (${rep.totals.rak} rak, ${rep.totals.posisiPalet.toLocaleString('id-ID')} posisi palet)`, 5000);
    } else {
      download(name, data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      this.flash(`Excel diunduh (${rep.totals.rak} rak, ${rep.totals.posisiPalet.toLocaleString('id-ID')} posisi palet)`, 5000);
    }
  }

  cameraState() {
    const c = this.viewer.persp.position;
    const t = this.viewer.target;
    return { pos: [c.x, c.y, c.z], target: [t.x, t.y, t.z], paralel: this.viewer.parallel };
  }

  setCameraState(s) {
    this.viewer.persp.position.set(...s.pos);
    this.viewer.target.set(...s.target);
    this.viewer.persp.lookAt(this.viewer.target);
    this.setParallel(!!s.paralel, false);
  }

  // ---------- event ----------
  bindEvents() {
    const canvas = this.viewer.canvas;
    const pt = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, button: e.button, buttons: e.buttons, detail: clicks.n };
    };
    // hitung klik ganda/tiga kali sendiri: event pointer selalu memberi detail = 0
    const clicks = { n: 1, t: 0, x: 0, y: 0 };
    let nav = null;
    // klik kanan: menu konteks saat dilepas tanpa digeser; klik kanan + seret = orbit (Shift = geser)
    let rdown = null;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.ctxmenu')) hideContextMenu();
    });
    const startNav = (p, shift) => {
      nav = { mode: shift ? 'pan' : 'orbit', x: p.x, y: p.y, pivot: this.viewer.orbitPivot(p.x, p.y) };
      document.getElementById('viewport').classList.add('grabbing');
      this.pushCamera();
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const now = performance.now();
      const near = Math.hypot(e.clientX - clicks.x, e.clientY - clicks.y) < 5;
      clicks.n = now - clicks.t < 450 && near && e.button === 0 ? clicks.n + 1 : 1;
      Object.assign(clicks, { t: now, x: e.clientX, y: e.clientY });
      const p = pt(e);
      this.escArmed = false;
      if (e.button === 1) {
        e.preventDefault();
        startNav(p, e.shiftKey);
        return;
      }
      if (e.button === 2) {
        rdown = { x: p.x, y: p.y, shift: e.shiftKey };
        return;
      }
      // tombol selain kiri tidak diteruskan ke alat (agar pilihan tidak batal)
      if (e.button !== 0 || nav) return;
      if (['orbit', 'pan', 'zoom'].includes(this.tool.name)) this.pushCamera();
      this.tool.onDown(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pt(e);
      if (rdown && !nav && e.buttons & 2 && Math.hypot(p.x - rdown.x, p.y - rdown.y) > 4) {
        startNav(rdown, rdown.shift || e.shiftKey);
        rdown.dragged = true;
      }
      if (nav) {
        const dx = p.x - nav.x;
        const dy = p.y - nav.y;
        nav.x = p.x;
        nav.y = p.y;
        if (nav.mode === 'pan') this.viewer.pan(dx, dy, nav.pivot);
        else this.viewer.orbit(dx, dy, nav.pivot);
        this.updateMarkerOnly();
        return;
      }
      this.lastPointer = p;
      this.tool.onMove(p);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (e.button === 1 || (e.button === 2 && nav)) {
        nav = null;
        rdown = null;
        document.getElementById('viewport').classList.remove('grabbing');
        return;
      }
      if (e.button === 2) {
        const r = rdown;
        rdown = null;
        if (r && !r.dragged) {
          if (this.tool.name !== 'select' && this.tool.name !== 'move' && this.tool.name !== 'paint') this.setTool('select');
          this.showContextMenu(pt(e), e.clientX, e.clientY);
        }
        return;
      }
      if (e.button !== 0) return;
      this.tool.onUp(pt(e));
    });
    // seretan yang dibatalkan sistem (layar sentuh/pena/touchpad) tidak boleh membuat navigasi "nyangkut"
    canvas.addEventListener('pointercancel', (e) => {
      nav = null;
      rdown = null;
      document.getElementById('viewport').classList.remove('grabbing');
      if (['orbit', 'pan', 'zoom'].includes(this.tool.name)) this.tool.onUp(pt(e));
    });
    canvas.addEventListener('dblclick', (e) => this.tool.onDblClick(pt(e)));
    canvas.addEventListener('pointerleave', () => this.showInference(null));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = pt(e);
        // satu gulungan beruntun = satu langkah riwayat kamera
        if (performance.now() - (this.lastWheel || 0) > 700) this.pushCamera();
        this.lastWheel = performance.now();
        this.viewer.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
        this.updateMarkerOnly();
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => {
      if (this.tool.onKey(e, false) && this.lastPointer) this.tool.onMove(this.lastPointer);
    });
    window.addEventListener('beforeunload', (e) => {
      if (this.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.esa?.onMenu?.((cmd) => this.command(cmd));
  }

  command(cmd) {
    const map = {
      new: () => this.newFile(),
      open: () => this.openFile(),
      save: () => this.saveFile(),
      export: () => this.exportFile(),
      undo: () => this.undo(),
      redo: () => this.redo(),
    };
    map[cmd]?.();
  }

  onKeyDown(e) {
    const k = e.key;
    // Studio Render terbuka: pintasan alat tidak berlaku di belakangnya
    if (this.studio.el) {
      if (k === 'Escape') this.studio.close();
      return;
    }
    if (document.querySelector('.modal-backdrop') || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    if (k === 'Alt') e.preventDefault();
    // tombol yang ditahan tidak mengulang toggle (Ctrl salin / Alt stretch)
    if (e.repeat && (k === 'Control' || k === 'Alt')) return;
    // Ctrl/Alt yang ditekan sendirian (tanpa tombol lain, mis. bukan Ctrl+Z) = "ketukan" untuk alat
    this.modTap = k === 'Control' || k === 'Alt' ? k : null;
    if (k === 'Tab') e.preventDefault();
    hideContextMenu();
    if (e.ctrlKey || e.metaKey) {
      const lower = k.toLowerCase();
      const map = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), s: () => this.saveFile(e.shiftKey), o: () => this.openFile(), n: () => this.newFile(), a: () => this.selectAll(), t: () => this.clearSelection(), g: () => this.makeDefinition('group'), c: () => this.copySelection(), x: () => this.cutSelection(), v: () => this.paste(e.shiftKey), p: () => this.printView(), h: () => (e.shiftKey ? this.unhideAll() : this.setHidden(true)) };
      if (map[lower]) {
        e.preventDefault();
        map[lower]();
        return;
      }
      if (k === 'Control' && this.tool.onKey(e, true)) return;
      return;
    }
    // ketikan ukuran (VCB)
    const vcbChar = /^[0-9.,;\-/*x×]$/i.test(k) || (this.vcbBuffer && /^[a-z ]$/i.test(k));
    if (vcbChar && !(k === ' ' && !this.vcbBuffer) && !(this.vcbBuffer === '' && /^[a-wyz]$/i.test(k))) {
      e.preventDefault();
      this.vcbBuffer += k;
      const el = document.getElementById('vcb-value');
      el.textContent = this.vcbBuffer;
      el.classList.add('typing');
      return;
    }
    if (k === 'Backspace' && this.vcbBuffer) {
      this.vcbBuffer = this.vcbBuffer.slice(0, -1);
      document.getElementById('vcb-value').textContent = this.vcbBuffer;
      if (!this.vcbBuffer) this.clearVCB();
      return;
    }
    if (k === 'Enter' && this.vcbBuffer) {
      e.preventDefault(); // agar Enter ini tidak ikut menekan OK pada dialog yang baru terbuka
      const text = this.vcbBuffer;
      this.clearVCB();
      this.tool.onVCB(text);
      return;
    }
    if (k === 'Escape') {
      this.clearVCB();
      const wasSelect = this.tool.name === 'select';
      this.tool.cancel();
      if (this.tool.name === 'place') this.setTool('select');
      // Esc kedua (tanpa klik di antaranya) = kembali ke alat Pilih
      else if (!wasSelect && this.escArmed) this.setTool('select');
      this.escArmed = !wasSelect && this.tool.name !== 'select';
      if (wasSelect && this.openKel) this.closeKelompok();
      else if (this.ctx && wasSelect) this.exitEdit();
      return;
    }
    if (k === 'Delete' || k === 'Backspace') {
      this.deleteSelection();
      return;
    }
    if (k === 'F9') {
      e.preventDefault();
      this.studio.open();
      return;
    }
    if (k === 'Z' && e.shiftKey) {
      this.zoomAll();
      return;
    }
    if (k === 'T' && e.shiftKey) {
      this.planView();
      return;
    }
    if ((k === 'v' || k === 'V') && !e.shiftKey) {
      this.setParallel(!this.viewer.parallel);
      return;
    }
    if (this.tool.onKey(e, true)) {
      if (this.lastPointer) this.tool.onMove(this.lastPointer);
      return;
    }
    if (k === 'g' || k === 'G') {
      e.preventDefault();
      this.makeDefinition('component');
      return;
    }
    const t = KEYMAP[k.toLowerCase()];
    if (t) {
      e.preventDefault();
      this.setTool(t);
    }
  }

  selectAllRacks(jenis = 'rak') {
    if (this.ctx) this.exitEdit(false);
    this.clearSelection(false);
    for (const i of this.root.instances.values()) if (this.root.defs.get(i.defId)?.meta?.jenis === jenis) this.sel.instances.add(i.id);
    this.setTool('select');
    this.refresh();
  }

  selectAll() {
    if (!this.ctx) for (const i of this.root.instances.keys()) this.sel.instances.add(i);
    for (const f of this.model.faces.keys()) this.sel.faces.add(f);
    for (const ed of this.model.edges.keys()) this.sel.edges.add(ed);
    this.refresh();
  }
}

function dims(b) {
  const f = (v) => formatLength(v, false);
  return `${f(b.max.x - b.min.x)} × ${f(b.max.y - b.min.y)} × ${f(b.max.z - b.min.z)} ${UNITS[getUnit()].label}`;
}

function boundsOf(m, vids) {
  if (!vids.size) return null;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const v of vids) {
    const p = m.pos(v);
    for (const k of ['x', 'y', 'z']) {
      min[k] = Math.min(min[k], p[k]);
      max[k] = Math.max(max[k], p[k]);
    }
  }
  return { min, max };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function hideContextMenu() {
  document.querySelectorAll('.ctxmenu').forEach((x) => x.remove());
}

function showContextMenuAt(items, x, y) {
  hideContextMenu();
  const el = document.createElement('div');
  el.className = 'menu-list ctxmenu';
  for (const it of items) {
    if (it === '-') {
      el.insertAdjacentHTML('beforeend', '<div class="menu-sep"></div>');
      continue;
    }
    const row = document.createElement('div');
    row.className = 'menu-item' + (it.items ? ' has-sub' : '');
    row.innerHTML = `<span class="menu-check"></span><span class="menu-label">${it.label}</span><span class="menu-key">${it.items ? '▸' : it.key || ''}</span>`;
    if (it.items) {
      // submenu: muncul di samping saat kursor di atas baris ini
      row.addEventListener('mouseenter', () => {
        document.querySelectorAll('.ctxmenu.sub').forEach((x) => x.remove());
        const sub = document.createElement('div');
        sub.className = 'menu-list ctxmenu sub';
        for (const c of it.items) {
          if (c === '-') {
            sub.insertAdjacentHTML('beforeend', '<div class="menu-sep"></div>');
            continue;
          }
          const r2 = document.createElement('div');
          r2.className = 'menu-item';
          r2.innerHTML = `<span class="menu-check"></span><span class="menu-label">${c.label}</span><span class="menu-key">${c.key || ''}</span>`;
          r2.addEventListener('click', () => {
            hideContextMenu();
            c.action();
          });
          sub.appendChild(r2);
        }
        document.body.appendChild(sub);
        const rr = row.getBoundingClientRect();
        const sr = sub.getBoundingClientRect();
        const kanan = rr.right + sr.width + 4 < window.innerWidth;
        sub.style.left = (kanan ? rr.right + 2 : rr.left - sr.width - 2) + 'px';
        sub.style.top = Math.min(rr.top - 4, window.innerHeight - sr.height - 6) + 'px';
      });
    } else {
      row.addEventListener('mouseenter', () => document.querySelectorAll('.ctxmenu.sub').forEach((x) => x.remove()));
      row.addEventListener('click', () => {
        hideContextMenu();
        it.action();
      });
    }
    el.appendChild(row);
  }
  document.body.appendChild(el);
  const r = el.getBoundingClientRect();
  el.style.left = Math.min(x, window.innerWidth - r.width - 6) + 'px';
  el.style.top = Math.min(y, window.innerHeight - r.height - 6) + 'px';
}

function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function pickFile() {
  return new Promise((resolve) => {
    const input = document.getElementById('file-input');
    input.value = '';
    input.onchange = async () => {
      const f = input.files[0];
      resolve(f ? { data: await f.text(), path: f.name } : null);
    };
    input.click();
  });
}

Object.assign(App.prototype, GUDANG, PUSTAKA, AWAL, TulisanMixin);
window.app = new App();
window.app.mulaiAwal();
