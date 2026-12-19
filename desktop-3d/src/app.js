// Aplikasi utama: menghubungkan model, tampilan, alat, dan antarmuka.
import { Model } from './model.js';
import { Viewer } from './viewer.js';
import { drawMarker } from './inference.js';
import { ICONS } from './icons.js';
import { formatLength, formatArea, setUnit, getUnit, UNITS } from './units.js';
import { LIBRARY, materialInfo, materialName, swatchStyle } from './materials.js';
import { buildMenuBar } from './menu.js';
import { buildRack, RACK_DEFAULTS } from './rack.js';
import { showDialog } from './dialog.js';
import * as THREE from 'three';
import { exportOBJ } from './export.js';
import { buildRackWorkbook, rackReport } from './excel.js';
import * as T from './tools.js';

const TOOLBAR = [
  ['select', 'Pilih', 'Spasi', T.SelectTool],
  ['line', 'Garis', 'L', T.LineTool],
  ['rect', 'Persegi panjang', 'R', T.RectTool],
  '-',
  ['pushpull', 'Tarik/Dorong (Push/Pull)', 'P', T.PushPullTool],
  ['move', 'Pindah / Salin', 'M', T.MoveTool],
  ['erase', 'Hapus', 'E', T.EraseTool],
  ['tape', 'Meteran', 'T', T.TapeTool],
  ['dim', 'Ukuran (dimensi)', 'D', T.DimTool],
  ['paint', 'Cat (warna & material)', 'B', T.PaintTool],
  '-',
  ['orbit', 'Orbit', 'O', T.OrbitTool],
  ['pan', 'Geser pandangan', 'H', T.PanTool],
  ['zoom', 'Zoom', 'Z', T.ZoomTool],
];

const KEYMAP = { ' ': 'select', l: 'line', r: 'rect', p: 'pushpull', m: 'move', e: 'erase', t: 'tape', d: 'dim', b: 'paint', o: 'orbit', h: 'pan', z: 'zoom' };

class App {
  constructor() {
    this.root = new Model(); // dokumen: geometri + definisi + instance
    this.ctx = null; // null = model utama, {instanceId, defId} = sedang mengedit di dalam grup/komponen
    this.viewer = new Viewer(document.getElementById('viewport'));
    this.sel = { faces: new Set(), edges: new Set(), instances: new Set(), dims: new Set() };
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
    setUnit((localStorage.getItem('esa.satuan') || localStorage.getItem('rancang.satuan')) || 'm');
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
      this.tools[name] = new Cls(this);
      const b = this.iconButton(name, `${title} (${key})`, () => this.setTool(name), key.length === 1 ? key : '');
      b.dataset.tool = name;
      tb.appendChild(b);
    }
    this.tools.place = new T.PlaceTool(this);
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
      this.iconButton('iso', 'Pandangan iso', () => this.viewer.setView('iso', this.model)),
      this.iconButton('top', 'Pandangan atas (denah)', () => this.viewer.setView('atas', this.model)),
      this.iconButton('front', 'Pandangan depan', () => this.viewer.setView('depan', this.model)),
      this.iconButton('side', 'Pandangan kanan', () => this.viewer.setView('kanan', this.model)),
      this.iconButton('extents', 'Zoom semua (Shift+Z)', () => this.viewer.zoomExtents(this.model)),
      (this.parallelBtn = this.iconButton('parallel', 'Proyeksi paralel / perspektif (V)', () => this.setParallel(!this.viewer.parallel)))
    );
    const sc = [
      ['Spasi', 'Pilih'], ['L', 'Garis'], ['R', 'Persegi'], ['P', 'Push/Pull'], ['M', 'Pindah'], ['Ctrl', 'Salin (saat pindah)'],
      ['E', 'Hapus'], ['T', 'Meteran'], ['D', 'Ukuran (dimensi)'], ['B', 'Cat (Alt = ambil)'], ['O / H / Z', 'Orbit / Geser / Zoom'], ['Tengah mouse', 'Orbit'],
      ['Shift+tengah', 'Geser'], ['Roda', 'Zoom'], ['Shift+Z', 'Zoom semua'], ['V', 'Paralel / perspektif'], ['Shift+T', 'Denah'], ['→ ← ↑', 'Kunci sumbu X/Y/Z'],
      ['Shift', 'Kunci arah'], ['Ketik + Enter', 'Ukuran tepat'], ['x5', 'Larik 5 salinan'], ['Del', 'Hapus pilihan'], ['Esc', 'Batal'],
    ];
    document.getElementById('shortcuts').innerHTML = sc.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('');
    this.buildMaterialPanel();
    this.menu = buildMenuBar(document.getElementById('menubar'), this.menuDefinition());
  }

  // ---------- menu seperti aplikasi desktop ----------
  menuDefinition() {
    const tool = (id, label, key) => ({ label, key, action: () => this.setTool(id), checked: () => this.tool?.name === id });
    const view = (id, label) => ({ label, action: () => this.viewer.setView(id, this.model) });
    const unit = (u, label) => ({ label, action: () => this.setUnitPref(u), checked: () => getUnit() === u });
    return [
      { label: 'Berkas', items: [
        { label: 'Baru', key: 'Ctrl+N', action: () => this.newFile() },
        { label: 'Buka…', key: 'Ctrl+O', action: () => this.openFile() },
        '-',
        { label: 'Simpan', key: 'Ctrl+S', action: () => this.saveFile() },
        { label: 'Simpan Sebagai…', key: 'Ctrl+Shift+S', action: () => this.saveFile(true) },
        '-',
        { label: 'Ekspor Model 3D (OBJ)…', action: () => this.exportFile() },
        { label: 'Ekspor Rak & Palet ke Excel…', action: () => this.exportExcel() },
        '-',
        { label: 'Keluar', action: () => window.close() },
      ] },
      { label: 'Edit', items: [
        { label: 'Urungkan', key: 'Ctrl+Z', action: () => this.undo(), enabled: () => this.undoStack.length > 0 },
        { label: 'Ulangi', key: 'Ctrl+Y', action: () => this.redo(), enabled: () => this.redoStack.length > 0 },
        '-',
        { label: 'Pilih Semua', key: 'Ctrl+A', action: () => this.selectAll() },
        { label: 'Batalkan Pilihan', key: 'Ctrl+T', action: () => this.clearSelection() },
        { label: 'Hapus', key: 'Del', action: () => this.deleteSelection(), enabled: () => this.sel.faces.size + this.sel.edges.size + this.sel.instances.size + this.sel.dims.size > 0 },
        '-',
        { label: 'Buat Grup', key: 'Ctrl+G', action: () => this.makeDefinition('group'), enabled: () => !this.ctx },
        { label: 'Buat Komponen…', key: 'G', action: () => this.makeDefinition('component'), enabled: () => !this.ctx },
        { label: 'Edit Grup/Komponen', action: () => this.enterEdit([...this.sel.instances][0]), enabled: () => this.sel.instances.size === 1 },
        { label: 'Keluar dari Grup/Komponen', key: 'Esc', action: () => this.exitEdit(), enabled: () => !!this.ctx },
        { label: 'Pecah (Explode)', action: () => this.explodeSelection(), enabled: () => this.sel.instances.size > 0 },
        { label: 'Putar 90° ke kiri', action: () => this.rotateSelection(Math.PI / 2), enabled: () => this.sel.instances.size > 0 },
        { label: 'Putar 90° ke kanan', action: () => this.rotateSelection(-Math.PI / 2), enabled: () => this.sel.instances.size > 0 },
      ] },
      { label: 'Tampilan', items: [
        { label: 'Grid lantai', action: () => this.toggleGrid('grid'), checked: () => this.viewer.grid.children[0].visible },
        { label: 'Sumbu', action: () => this.toggleGrid('axes'), checked: () => this.viewer.grid.children[2].visible },
        { label: 'Mode X-ray (tembus pandang)', action: () => this.toggleXray(), checked: () => !!this.viewer.xray },
        { label: 'Panel kanan', action: () => this.togglePanel(), checked: () => !document.body.classList.contains('no-panel') },
        '-',
        { label: 'Satuan', items: [unit('m', 'Meter (m)'), unit('cm', 'Sentimeter (cm)'), unit('mm', 'Milimeter (mm)')] },
      ] },
      { label: 'Kamera', items: [
        { label: 'Proyeksi Paralel', action: () => this.setParallel(true), checked: () => this.viewer.parallel },
        { label: 'Perspektif', action: () => this.setParallel(false), checked: () => !this.viewer.parallel },
        { label: 'Denah (atas + paralel)', key: 'Shift+T', action: () => this.planView() },
        '-',
        view('iso', 'Iso'),
        view('atas', 'Atas (denah)'),
        view('depan', 'Depan'),
        view('kanan', 'Kanan'),
        view('belakang', 'Belakang'),
        view('kiri', 'Kiri'),
        '-',
        tool('orbit', 'Orbit', 'O'),
        tool('pan', 'Geser', 'H'),
        tool('zoom', 'Zoom', 'Z'),
        { label: 'Zoom Semua', key: 'Shift+Z', action: () => this.viewer.zoomExtents(this.model) },
      ] },
      { label: 'Gambar', items: [tool('line', 'Garis', 'L'), tool('rect', 'Persegi Panjang', 'R')] },
      { label: 'Alat', items: [
        tool('select', 'Pilih', 'Spasi'),
        tool('erase', 'Hapus', 'E'),
        tool('paint', 'Cat', 'B'),
        '-',
        tool('move', 'Pindah / Salin', 'M'),
        tool('pushpull', 'Tarik/Dorong', 'P'),
        '-',
        tool('tape', 'Meteran', 'T'),
        tool('dim', 'Ukuran (Dimensi)', 'D'),
      ] },
      { label: 'Gudang', items: [
        { label: 'Buat Rak Palet…', action: () => this.createRack() },
        { label: 'Pilih Semua Rak', action: () => this.selectAllRacks() },
        '-',
        { label: 'Ekspor Rak & Palet ke Excel…', action: () => this.exportExcel() },
      ] },
      { label: 'Bantuan', items: [
        { label: 'Pintasan Keyboard', action: () => this.showPanelSection('shortcuts') },
        { label: 'Tentang Esa', action: () => alert('Esa 0.5\nPemodelan 3D offline untuk layout gudang.') },
      ] },
    ];
  }

  // ---------- grup & komponen ----------
  enterEdit(iid) {
    if (this.ctx) this.exitEdit(false);
    const root = this.root;
    const inst = root.instances.get(iid);
    if (!inst) return;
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
    if (instances.size) return this.flash('Pilihan berisi grup/komponen. Komponen di dalam komponen belum didukung — pilih geometri biasa saja.', 4000);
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

  explodeSelection() {
    const ids = [...this.sel.instances];
    if (!ids.length) return this.flash('Pilih grup/komponen yang akan dipecah');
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

  rotateSelection(angle) {
    const ids = [...this.sel.instances];
    if (!ids.length) return this.flash('Pilih grup/komponen yang akan diputar');
    const before = this.root.snapshot();
    // putar bersama di sekitar pusat seluruh pilihan
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const id of ids) {
      const b = this.root.instanceBounds(id);
      if (b) {
        min.min(b.min);
        max.max(b.max);
      }
    }
    const c = min.add(max).multiplyScalar(0.5);
    for (const id of ids) this.root.rotateInstance(id, angle, c);
    this.commit(before);
  }

  startPlacing(defId, before = null) {
    if (this.ctx) this.exitEdit();
    this.clearSelection(false);
    this.setTool('place');
    this.tool.start(defId, before);
    this.setHint(this.tool.hint);
    this.flash('Arahkan ke posisi lalu klik. Tab = putar 90°.');
  }

  async createRack() {
    const last = this.lastRack || RACK_DEFAULTS;
    const r = await showDialog({
      title: 'Buat Rak Palet Selektif',
      note: 'Rak dibuat sebagai komponen: perbanyak dengan Pindah + Ctrl lalu ketik x10, dan semua salinan ikut berubah bila satu diedit.',
      fields: [
        { key: 'bay', label: 'Jumlah bay', type: 'number', value: last.bay, min: 1, max: 50, integer: true },
        { key: 'panjangBay', label: 'Panjang balok per bay', type: 'number', value: last.panjangBay, satuan: 'm', min: 0.5, max: 6 },
        { key: 'kedalaman', label: 'Kedalaman rangka', type: 'number', value: last.kedalaman, satuan: 'm', min: 0.3, max: 3 },
        { key: 'tinggi', label: 'Tinggi tiang', type: 'number', value: last.tinggi, satuan: 'm', min: 1, max: 40 },
        { key: 'level', label: 'Jumlah level balok', type: 'number', value: last.level, min: 1, max: 20, integer: true },
        { key: 'paletPerBay', label: 'Palet per bay per level', type: 'number', value: last.paletPerBay, min: 1, max: 6, integer: true },
        { key: 'lantaiDasar', label: 'Palet juga di lantai (level dasar)', type: 'checkbox', value: last.lantaiDasar },
        { key: 'tampilkanPalet', label: 'Tampilkan palet & muatan', type: 'checkbox', value: last.tampilkanPalet },
      ],
      ok: 'Buat & Tempatkan',
    });
    if (!r) return;
    this.lastRack = r;
    if (this.ctx) this.exitEdit();
    const { model, meta, nama } = buildRack(r);
    const before = this.root.snapshot();
    const defId = this.root.addDefinition(nama, 'component', model, meta);
    this.startPlacing(defId, before);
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
    let html = '<div class="comp-top"><button class="mat-btn wide" data-act="rack">+ Buat Rak…</button><button class="mat-btn wide" data-act="excel" title="Ekspor jumlah rak & posisi palet ke Excel">Ekspor Excel</button></div>';
    if (!defs.length) html += '<div class="empty small">Belum ada komponen. Pilih geometri lalu tekan G, atau buat rak.</div>';
    for (const d of defs) {
      const n = this.root.instanceCount(d.id);
      const pal = d.meta?.jenis === 'rak' ? ` · ${d.meta.posisiPalet} palet/rak` : '';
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
    const hit = this.tools.select.pickEntity(p);
    const sel = this.sel;
    if (hit) {
      const set = hit.type === 'dim' ? sel.dims : hit.type === 'instance' ? sel.instances : hit.type === 'edge' ? sel.edges : sel.faces;
      if (!set.has(hit.id)) {
        this.clearSelection(false);
        set.add(hit.id);
        this.refresh();
      }
    }
    const hasGeo = sel.faces.size + sel.edges.size > 0;
    const nInst = sel.instances.size;
    const one = nInst === 1 ? this.root.instances.get([...sel.instances][0]) : null;
    const items = [];
    if (one) {
      const d = this.root.defs.get(one.defId);
      items.push({ label: `Edit ${d.type === 'group' ? 'grup' : 'komponen'}`, action: () => this.enterEdit(one.id) });
    }
    if (nInst) {
      items.push({ label: 'Putar 90° ke kiri', action: () => this.rotateSelection(Math.PI / 2) });
      items.push({ label: 'Putar 90° ke kanan', action: () => this.rotateSelection(-Math.PI / 2) });
      items.push({ label: 'Pecah (Explode)', action: () => this.explodeSelection() });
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
    if (hasGeo || nInst || sel.dims.size) {
      if (items.length) items.push('-');
      items.push({ label: 'Hapus', key: 'Del', action: () => this.deleteSelection() });
    }
    if (this.ctx) {
      if (items.length) items.push('-');
      items.push({ label: 'Keluar dari grup/komponen', key: 'Esc', action: () => this.exitEdit() });
    }
    if (!items.length) items.push({ label: 'Buat Rak…', action: () => this.createRack() }, { label: 'Zoom Semua', action: () => this.viewer.zoomExtents(this.model) });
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
    this.setParallel(true, false);
    this.viewer.setView('atas', this.model);
    this.flash('Denah: pandangan atas, proyeksi paralel');
  }

  toggleGrid(which) {
    const kids = this.viewer.grid.children;
    const list = which === 'grid' ? kids.slice(0, 2) : kids.slice(2);
    const vis = !list[0].visible;
    list.forEach((c) => (c.visible = vis));
    this.viewer.render();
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
    let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    const mx = (A2.x + B2.x) / 2;
    const my = (A2.y + B2.y) / 2;
    const text = esc(formatLength(a.distanceTo(b)));
    const w = text.length * 6.6 + 10;
    out += `<g transform="translate(${f(mx)} ${f(my)}) rotate(${ang.toFixed(1)})"><rect class="lbl" x="${f(-w / 2)}" y="-17" width="${f(w)}" height="15" rx="3"/><text x="0" y="-6">${text}</text></g>`;
    return out + '</g>';
  }

  drawDims() {
    if (!this.dimsEl) return;
    const m = this.model;
    let html = '';
    for (const d of m.dims.values()) {
      const { a, b } = m.dimPoints(d);
      html += this.dimSVG(a, b, d.off, this.dimHighlight?.has(d.id) ? 'dim sel' : 'dim');
    }
    if (this.previewDim) html += this.dimSVG(this.previewDim.a, this.previewDim.b, this.previewDim.off, 'dim preview');
    this.dimsEl.innerHTML = html;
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
      const mx = (A2.x + B2.x) / 2;
      const my = (A2.y + B2.y) / 2;
      if (Math.hypot(sx - mx, sy - my) < 24) dist = Math.min(dist, 3);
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
    if (refresh) this.refresh();
  }

  // gambar ulang model + panel info
  refresh(highlight) {
    // buang pilihan yang sudah tidak ada
    for (const id of [...this.sel.faces]) if (!this.model.faces.has(id)) this.sel.faces.delete(id);
    for (const id of [...this.sel.edges]) if (!this.model.edges.has(id)) this.sel.edges.delete(id);
    for (const id of [...this.sel.instances]) if (this.ctx || !this.root.instances.has(id)) this.sel.instances.delete(id);
    for (const id of [...this.sel.dims]) if (!this.model.dims.has(id)) this.sel.dims.delete(id);
    const hl = highlight || this.sel;
    this.dimHighlight = hl.dims || new Set();
    this.viewer.rebuildWorld(this.root, this.ctx, hl);
    this.viewer.rebuild(this.model, hl, this.hoverFace);
    this.updateInfo();
    this.updateComponentPanel();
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
        if (d.meta && d.meta.jenis === 'rak') html += row('Posisi palet', d.meta.posisiPalet);
      } else {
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
    if (!faces.size && !edges.size && !instances.size && !dsel.size) html = '<div class="empty">Belum ada yang dipilih</div>';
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
    if (!this.ctx) mh += row('Grup/komponen', this.root.instances.size);
    mh += row('Luas lantai (z=0)', formatArea(floor));
    if (b) mh += row('Batas (X×Y×Z)', dims(b));
    // ringkasan rak untuk perhitungan kapasitas
    let racks = 0;
    let pallets = 0;
    for (const inst of this.root.instances.values()) {
      const meta = this.root.defs.get(inst.defId)?.meta;
      if (meta && meta.jenis === 'rak') {
        racks++;
        pallets += meta.posisiPalet;
      }
    }
    if (racks) mh += row('Jumlah rak', racks) + row('Total posisi palet', `<b>${pallets.toLocaleString('id-ID')}</b>`);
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
    const { faces, edges, instances, dims } = this.sel;
    if (!faces.size && !edges.size && !instances.size && !dims.size) return;
    const before = this.model.snapshot();
    for (const id of dims) this.model.dims.delete(id);
    for (const id of faces) this.model.removeFace(id);
    for (const id of edges) this.model.removeEdge(id);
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
    this.clearSelection(false);
    this.setDirty(false);
    this.refresh();
    this.viewer.zoomExtents(this.model);
  }

  async saveFile(saveAs = false) {
    if (this.ctx) this.exitEdit(false);
    const data = JSON.stringify({ ...this.root.toJSON(), kamera: this.cameraState(), satuan: getUnit() });
    if (window.esa) {
      const res = await window.esa.save({ data, path: saveAs ? null : this.filePath });
      if (!res) return;
      this.filePath = res;
    } else {
      download('model.esa', data, 'application/json');
    }
    this.setDirty(false);
    this.flash('Tersimpan');
  }

  async openFile() {
    if (this.dirty && !confirm('Perubahan belum disimpan. Buka berkas lain?')) return;
    let res;
    if (window.esa) res = await window.esa.open();
    else res = await pickFile();
    if (!res) return;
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
    } catch (err) {
      alert('Gagal membuka berkas: ' + err.message);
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
    if (!rep.racks.length && !confirm('Belum ada rak di model. Tetap ekspor Excel kosong?')) return;
    this.flash('Menyiapkan Excel…');
    // gambar denah tanpa sorotan pilihan
    const saved = { faces: [...this.sel.faces], edges: [...this.sel.edges], instances: [...this.sel.instances], dims: [...this.sel.dims] };
    this.clearSelection(false);
    this.refresh();
    let planImage = null;
    try {
      const labels = rep.racks.map((r) => ({ p: new THREE.Vector3(r.cx, r.cy, r.top), text: String(r.no) }));
      if (this.root.bounds()) planImage = this.viewer.snapshotPlan(this.root, labels);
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
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.tool.name !== 'select' && this.tool.name !== 'move' && this.tool.name !== 'paint') this.setTool('select');
      this.showContextMenu(pt(e), e.clientX, e.clientY);
    });
    window.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.ctxmenu')) hideContextMenu();
    });
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const now = performance.now();
      const near = Math.hypot(e.clientX - clicks.x, e.clientY - clicks.y) < 5;
      clicks.n = now - clicks.t < 450 && near && e.button === 0 ? clicks.n + 1 : 1;
      Object.assign(clicks, { t: now, x: e.clientX, y: e.clientY });
      const p = pt(e);
      if (e.button === 1) {
        e.preventDefault();
        nav = { mode: e.shiftKey ? 'pan' : 'orbit', x: p.x, y: p.y };
        return;
      }
      this.tool.onDown(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pt(e);
      if (nav) {
        const dx = p.x - nav.x;
        const dy = p.y - nav.y;
        nav.x = p.x;
        nav.y = p.y;
        if (nav.mode === 'pan') this.viewer.pan(dx, dy);
        else this.viewer.orbit(dx, dy);
        this.updateMarkerOnly();
        return;
      }
      this.lastPointer = p;
      this.tool.onMove(p);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (e.button === 1) {
        nav = null;
        return;
      }
      this.tool.onUp(pt(e));
    });
    canvas.addEventListener('dblclick', (e) => this.tool.onDblClick(pt(e)));
    canvas.addEventListener('pointerleave', () => this.showInference(null));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = pt(e);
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
    if (document.querySelector('.modal-backdrop') || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    if (k === 'Tab') e.preventDefault();
    hideContextMenu();
    if (e.ctrlKey || e.metaKey) {
      const lower = k.toLowerCase();
      const map = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), s: () => this.saveFile(e.shiftKey), o: () => this.openFile(), n: () => this.newFile(), a: () => this.selectAll(), t: () => this.clearSelection(), g: () => this.makeDefinition('group') };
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
      if (this.ctx && wasSelect) this.exitEdit();
      return;
    }
    if (k === 'Delete' || k === 'Backspace') {
      this.deleteSelection();
      return;
    }
    if (k === 'Z' && e.shiftKey) {
      this.viewer.zoomExtents(this.model);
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

  selectAllRacks() {
    if (this.ctx) this.exitEdit(false);
    this.clearSelection(false);
    for (const i of this.root.instances.values()) if (this.root.defs.get(i.defId)?.meta?.jenis === 'rak') this.sel.instances.add(i.id);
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
  document.querySelector('.ctxmenu')?.remove();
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
    row.className = 'menu-item';
    row.innerHTML = `<span class="menu-check"></span><span class="menu-label">${it.label}</span><span class="menu-key">${it.key || ''}</span>`;
    row.addEventListener('click', () => {
      hideContextMenu();
      it.action();
    });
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

window.app = new App();
