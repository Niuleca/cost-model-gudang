// Aplikasi utama: menghubungkan model, tampilan, alat, dan antarmuka.
import { Model } from './model.js';
import { Viewer } from './viewer.js';
import { drawMarker } from './inference.js';
import { ICONS } from './icons.js';
import { formatLength, formatArea } from './units.js';
import { exportOBJ } from './export.js';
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
  '-',
  ['orbit', 'Orbit', 'O', T.OrbitTool],
  ['pan', 'Geser pandangan', 'H', T.PanTool],
  ['zoom', 'Zoom', 'Z', T.ZoomTool],
];

const KEYMAP = { ' ': 'select', l: 'line', r: 'rect', p: 'pushpull', m: 'move', e: 'erase', t: 'tape', o: 'orbit', h: 'pan', z: 'zoom' };

class App {
  constructor() {
    this.model = new Model();
    this.viewer = new Viewer(document.getElementById('viewport'));
    this.sel = { faces: new Set(), edges: new Set() };
    this.hoverFace = null;
    this.undoStack = [];
    this.redoStack = [];
    this.vcbBuffer = '';
    this.filePath = null;
    this.dirty = false;
    this.tools = {};
    this.markerEl = document.getElementById('marker');
    this.lastInf = null;
    this.buildUI();
    this.bindEvents();
    this.setTool('select');
    this.refresh();
    this.viewer.zoomExtents(this.model);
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
      this.iconButton('extents', 'Zoom semua (Shift+Z)', () => this.viewer.zoomExtents(this.model))
    );
    const sc = [
      ['Spasi', 'Pilih'], ['L', 'Garis'], ['R', 'Persegi'], ['P', 'Push/Pull'], ['M', 'Pindah'], ['Ctrl', 'Salin (saat pindah)'],
      ['E', 'Hapus'], ['T', 'Meteran'], ['O / H / Z', 'Orbit / Geser / Zoom'], ['Tengah mouse', 'Orbit'],
      ['Shift+tengah', 'Geser'], ['Roda', 'Zoom'], ['Shift+Z', 'Zoom semua'], ['→ ← ↑', 'Kunci sumbu X/Y/Z'],
      ['Shift', 'Kunci arah'], ['Ketik + Enter', 'Ukuran tepat'], ['x5', 'Larik 5 salinan'], ['Del', 'Hapus pilihan'], ['Esc', 'Batal'],
    ];
    document.getElementById('shortcuts').innerHTML = sc.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('');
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
    if (refresh) this.refresh();
  }

  // gambar ulang model + panel info
  refresh(highlight) {
    // buang pilihan yang sudah tidak ada
    for (const id of [...this.sel.faces]) if (!this.model.faces.has(id)) this.sel.faces.delete(id);
    for (const id of [...this.sel.edges]) if (!this.model.edges.has(id)) this.sel.edges.delete(id);
    this.viewer.rebuild(this.model, highlight || this.sel, this.hoverFace);
    this.updateInfo();
  }

  updateInfo() {
    const m = this.model;
    const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
    const { faces, edges } = this.sel;
    let html = '';
    if (!faces.size && !edges.size) html = '<div class="empty">Belum ada yang dipilih</div>';
    else {
      if (faces.size) {
        let area = 0;
        for (const id of faces) area += m.faceArea(id);
        html += row('Bidang', faces.size) + row('Luas', formatArea(area));
      }
      if (edges.size) {
        let len = 0;
        for (const id of edges) len += m.edgeLength(id);
        html += row('Garis', edges.size) + row(edges.size === 1 ? 'Panjang' : 'Total panjang', formatLength(len));
      }
      if (faces.size) {
        const vs = m.verticesOf([...faces], [...edges]);
        const b = boundsOf(m, vs);
        if (b) html += row('Ukuran (X×Y×Z)', `${fmt(b.max.x - b.min.x)} × ${fmt(b.max.y - b.min.y)} × ${fmt(b.max.z - b.min.z)} m`);
      }
    }
    document.getElementById('info-sel').innerHTML = html;

    let floor = 0;
    for (const f of m.faces.values()) {
      const n = m.faceNormal(f);
      if (Math.abs(Math.abs(n.z) - 1) < 1e-6 && Math.abs(m.pos(f.loop[0]).z) < 1e-6) floor += m.faceArea(f);
    }
    const b = m.bounds();
    let mh = row('Titik', m.verts.size) + row('Garis', m.edges.size) + row('Bidang', m.faces.size);
    mh += row('Luas lantai (z=0)', formatArea(floor));
    if (b) mh += row('Batas (X×Y×Z)', `${fmt(b.max.x - b.min.x)} × ${fmt(b.max.y - b.min.y)} × ${fmt(b.max.z - b.min.z)} m`);
    document.getElementById('info-model').innerHTML = mh;
  }

  // ---------- urungkan / ulangi ----------
  commit(before) {
    this.undoStack.push(before);
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    this.setDirty(true);
    this.refresh();
  }

  undo() {
    if (!this.undoStack.length) return this.flash('Tidak ada yang bisa diurungkan');
    this.tool.cancel();
    this.redoStack.push(this.model.snapshot());
    this.model.restore(this.undoStack.pop());
    this.clearSelection(false);
    this.resetToolMemory();
    this.setDirty(true);
    this.refresh();
  }

  redo() {
    if (!this.redoStack.length) return this.flash('Tidak ada yang bisa diulangi');
    this.tool.cancel();
    this.undoStack.push(this.model.snapshot());
    this.model.restore(this.redoStack.pop());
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
    const { faces, edges } = this.sel;
    if (!faces.size && !edges.size) return;
    const before = this.model.snapshot();
    for (const id of faces) this.model.removeFace(id);
    for (const id of edges) this.model.removeEdge(id);
    this.model.removeOrphanVerts();
    this.clearSelection(false);
    this.commit(before);
  }

  setDirty(d) {
    this.dirty = d;
    const name = this.filePath ? this.filePath.split(/[\\/]/).pop() : 'Tanpa judul';
    document.getElementById('docname').textContent = name + (d ? ' •' : '');
    document.title = `${name}${d ? ' •' : ''} — Rancang`;
  }

  // ---------- berkas ----------
  async newFile() {
    if (this.dirty && !confirm('Perubahan belum disimpan. Buat model baru?')) return;
    this.model.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.filePath = null;
    this.clearSelection(false);
    this.setDirty(false);
    this.refresh();
    this.viewer.zoomExtents(this.model);
  }

  async saveFile() {
    const data = JSON.stringify({ ...this.model.toJSON(), kamera: this.cameraState() });
    if (window.rancang) {
      const res = await window.rancang.save({ data, path: this.filePath });
      if (!res) return;
      this.filePath = res;
    } else {
      download('model.rancang', data, 'application/json');
    }
    this.setDirty(false);
    this.flash('Tersimpan');
  }

  async openFile() {
    if (this.dirty && !confirm('Perubahan belum disimpan. Buka berkas lain?')) return;
    let res;
    if (window.rancang) res = await window.rancang.open();
    else res = await pickFile();
    if (!res) return;
    try {
      const j = JSON.parse(res.data);
      if (j.format !== 'rancang-model') throw new Error('bukan berkas Rancang');
      this.model.fromJSON(j);
      this.filePath = res.path || null;
      this.undoStack = [];
      this.redoStack = [];
      this.clearSelection(false);
      this.setDirty(false);
      this.refresh();
      if (j.kamera) this.setCameraState(j.kamera);
      else this.viewer.zoomExtents(this.model);
    } catch (err) {
      alert('Gagal membuka berkas: ' + err.message);
    }
  }

  async exportFile() {
    const obj = exportOBJ(this.model);
    if (window.rancang) {
      const res = await window.rancang.exportFile({ data: obj, ext: 'obj', name: 'OBJ 3D' });
      if (res) this.flash('Diekspor ke ' + res.split(/[\\/]/).pop());
    } else download('model.obj', obj, 'text/plain');
  }

  cameraState() {
    const c = this.viewer.camera.position;
    const t = this.viewer.target;
    return { pos: [c.x, c.y, c.z], target: [t.x, t.y, t.z] };
  }

  setCameraState(s) {
    this.viewer.camera.position.set(...s.pos);
    this.viewer.target.set(...s.target);
    this.viewer.camera.lookAt(this.viewer.target);
    this.viewer.render();
  }

  // ---------- event ----------
  bindEvents() {
    const canvas = this.viewer.canvas;
    const pt = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, shift: e.shiftKey, ctrl: e.ctrlKey, button: e.button, buttons: e.buttons, detail: e.detail };
    };
    let nav = null;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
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
    window.rancang?.onMenu?.((cmd) => this.command(cmd));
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
    if (e.ctrlKey || e.metaKey) {
      const lower = k.toLowerCase();
      const map = { z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(), s: () => this.saveFile(), o: () => this.openFile(), n: () => this.newFile(), a: () => this.selectAll() };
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
      this.tool.cancel();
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
    if (this.tool.onKey(e, true)) {
      if (this.lastPointer) this.tool.onMove(this.lastPointer);
      return;
    }
    const t = KEYMAP[k.toLowerCase()];
    if (t) {
      e.preventDefault();
      this.setTool(t);
    }
  }

  selectAll() {
    for (const f of this.model.faces.keys()) this.sel.faces.add(f);
    for (const ed of this.model.edges.keys()) this.sel.edges.add(ed);
    this.refresh();
  }
}

function fmt(v) {
  return (Math.round(v * 1000) / 1000).toLocaleString('id-ID', { maximumFractionDigits: 3 });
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
