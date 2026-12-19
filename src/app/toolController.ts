// Mesin status alat gambar: mengubah gerakan tetikus dan tombol jadi Command yang bisa di-undo.
// Semua perhitungan geometri memakai fungsi murni di src/core, jadi bagian ini hanya mengatur alur.
import {
  type Vec2,
  dist,
  rectFromPoints,
  sub,
} from '../core/geometry';
import {
  addObjects,
  moveObjects,
  removeObjects,
  replaceObject,
  rotateObjects,
} from '../core/commands';
import {
  type Project,
  type SceneObject,
  type ShapeObject,
  createArea,
  createColumn,
  createRack,
  createShape,
  createWall,
  defaultName,
  objectCenter,
  translateObject,
} from '../core/model';
import { objectsInRect, pickObject } from '../core/picking';
import type { ProjectStore } from '../core/store';
import { collectSnapTargets, pointFromTypedLength, snapPoint } from '../core/snap';
import { formatLength, formatMeters, parseLength } from '../core/units';
import type { UiStore } from './uiStore';
import type { Viewport } from '../view/viewport';

export interface PointerInfo {
  world: Vec2;
  screen: Vec2;
  shift: boolean;
  alt: boolean;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'polyline'; points: Vec2[]; shape: boolean }
  | { kind: 'rect'; start: Vec2; shape: boolean }
  | { kind: 'boxSelect'; start: Vec2; current: Vec2; startScreen: Vec2; currentScreen: Vec2 }
  | { kind: 'move'; start: Vec2; ids: string[] }
  | { kind: 'pushpull'; id: string; startHeight: number; startScreenY: number }
  | { kind: 'measure'; from: Vec2 };

/** Jarak klik dianggap "di tempat yang sama" (piksel). */
const CLICK_SLOP_PX = 4;
/** Toleransi tangkap, dalam piksel, diubah ke mm sesuai zoom. */
const SNAP_TOL_PX = 12;
const PICK_TOL_PX = 6;

export class ToolController {
  private phase: Phase = { kind: 'idle' };
  private downAt: Vec2 | null = null;
  private lastWorld: Vec2 = { x: 0, y: 0 };
  private dragging = false;

  constructor(
    private store: ProjectStore,
    private ui: UiStore,
    private viewport: Viewport,
  ) {}

  // ---- Bantuan ----

  private get project(): Project {
    return this.store.getState().project;
  }

  private mmPerPx(px: number): number {
    return px / Math.max(this.viewport.pixelsPerMm(), 1e-9);
  }

  /** Titik hasil snap. `from` dipakai untuk kunci sumbu saat menggambar. */
  private snap(raw: Vec2, from: Vec2 | null, shift: boolean, exclude?: ReadonlySet<string>): Vec2 {
    const ui = this.ui.getState();
    const p = this.project;
    const res = snapPoint(raw, {
      gridSize: p.settings.gridSize,
      gridEnabled: ui.gridSnap,
      targets: collectSnapTargets(p, exclude),
      toleranceMm: this.mmPerPx(SNAP_TOL_PX),
      from,
      orthoLock: shift || ui.orthoLock,
    });
    this.ui.set({ snapKind: res.kind });
    return res.point;
  }

  private setHint(text: string): void {
    this.ui.set({ hint: text });
  }

  private clearGhost(): void {
    this.viewport.setGhost(null, this.project);
  }

  /** Objek sementara yang digambar mengikuti kursor. */
  private ghostFrom(objs: SceneObject[]): void {
    this.viewport.setGhost(objs, this.project);
  }

  private ghostPolyline(points: Vec2[], cursor: Vec2, asShape: boolean): void {
    const pts = [...points, cursor];
    if (asShape && pts.length >= 3) {
      this.ghostFrom([createShape(pts, { name: 'pratinjau', id: 'ghost' })]);
    } else if (pts.length >= 2) {
      const ui = this.ui.getState();
      this.ghostFrom([
        createWall(pts, false, { name: 'pratinjau', id: 'ghost', ...ui.defaults.wall }),
      ]);
    } else {
      this.clearGhost();
    }
  }

  private ghostRect(start: Vec2, cursor: Vec2, asShape: boolean): void {
    const r = rectFromPoints(start, cursor);
    const w = r.max.x - r.min.x;
    const d = r.max.y - r.min.y;
    if (w < 1 || d < 1) return this.clearGhost();
    const center = { x: (r.min.x + r.max.x) / 2, y: (r.min.y + r.max.y) / 2 };
    if (asShape) {
      this.ghostFrom([
        createShape(
          [
            { x: r.min.x, y: r.min.y },
            { x: r.max.x, y: r.min.y },
            { x: r.max.x, y: r.max.y },
            { x: r.min.x, y: r.max.y },
          ],
          { name: 'pratinjau', id: 'ghost' },
        ),
      ]);
    } else {
      this.ghostFrom([
        createArea(center, w, d, { name: 'pratinjau', id: 'ghost', kind: this.ui.getState().defaults.areaKind }),
      ]);
    }
    this.setHint(`${formatMeters(w)} m × ${formatMeters(d)} m`);
  }

  /** Dipanggil saat kotak seleksi berubah supaya overlay HTML ikut digambar ulang. */
  onChange: (() => void) | null = null;

  /**
   * Kotak seleksi dalam koordinat layar, untuk digambar sebagai overlay HTML.
   * mode 'crossing' (seret ke kiri) cukup bersinggungan; 'window' harus masuk seluruhnya.
   */
  get boxSelectScreen(): { left: number; top: number; width: number; height: number; mode: 'window' | 'crossing' } | null {
    if (this.phase.kind !== 'boxSelect') return null;
    const a = this.phase.startScreen;
    const b = this.phase.currentScreen;
    if (Math.abs(a.x - b.x) < CLICK_SLOP_PX && Math.abs(a.y - b.y) < CLICK_SLOP_PX) return null;
    return {
      left: Math.min(a.x, b.x),
      top: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x),
      height: Math.abs(a.y - b.y),
      mode: this.phase.current.x < this.phase.start.x ? 'crossing' : 'window',
    };
  }

  get busy(): boolean {
    return this.phase.kind !== 'idle';
  }

  // ---- Peristiwa ----

  pointerDown(e: PointerInfo, button: number): void {
    if (button !== 0) return;
    const tool = this.ui.getState().tool;
    this.downAt = e.screen;
    this.dragging = false;

    // Alat yang masih menunggu titik berikutnya menangani klik di pointerUp.
    if (this.phase.kind === 'polyline' || this.phase.kind === 'measure') return;

    if (tool === 'select') {
      const world = e.world;
      const hit = pickObject(this.project, world, this.mmPerPx(PICK_TOL_PX));
      const selection = this.store.getState().selection;
      if (hit && selection.includes(hit)) {
        // Menyeret objek yang sudah terpilih = memindahkannya.
        this.phase = { kind: 'move', start: this.snap(world, null, e.shift), ids: [...selection] };
        return;
      }
      if (hit) {
        if (e.shift) this.store.toggleSelect(hit);
        else this.store.select([hit]);
        this.phase = { kind: 'move', start: this.snap(world, null, e.shift), ids: [hit] };
        return;
      }
      if (!e.shift) this.store.clearSelection();
      this.phase = {
        kind: 'boxSelect',
        start: world,
        current: world,
        startScreen: e.screen,
        currentScreen: e.screen,
      };
      return;
    }

    if (tool === 'area' || tool === 'rect') {
      const start = this.snap(e.world, null, e.shift);
      this.phase = { kind: 'rect', start, shape: tool === 'rect' };
      return;
    }

    if (tool === 'pushpull') {
      const hit = pickObject(this.project, e.world, this.mmPerPx(PICK_TOL_PX));
      const obj = hit ? this.project.objects[hit] : undefined;
      if (!obj || obj.type !== 'shape') {
        this.ui.notify('Alat Tarik hanya bekerja pada bentuk hasil Garis atau Persegi.', 'info');
        return;
      }
      this.store.select([obj.id]);
      this.phase = { kind: 'pushpull', id: obj.id, startHeight: obj.height, startScreenY: e.screen.y };
      this.setHint('Geser ke atas untuk menambah tinggi. Ketik angka lalu Enter untuk tinggi pasti.');
    }
  }

  pointerMove(e: PointerInfo): void {
    this.lastWorld = e.world;
    const tool = this.ui.getState().tool;
    if (this.downAt && dist(this.downAt, e.screen) > CLICK_SLOP_PX) this.dragging = true;

    switch (this.phase.kind) {
      case 'polyline': {
        const from = this.phase.points[this.phase.points.length - 1] ?? null;
        const cursor = this.snap(e.world, from, e.shift);
        this.ui.set({ cursor });
        this.ghostPolyline(this.phase.points, cursor, this.phase.shape);
        if (from) {
          const d = dist(from, cursor);
          const typed = this.ui.getState().typed;
          this.setHint(typed ? `Panjang: ${typed}` : `Panjang segmen: ${formatLength(d)}`);
        }
        return;
      }
      case 'rect': {
        const cursor = this.snap(e.world, this.phase.start, e.shift);
        this.ui.set({ cursor });
        this.ghostRect(this.phase.start, cursor, this.phase.shape);
        return;
      }
      case 'boxSelect':
        this.phase = { ...this.phase, current: e.world, currentScreen: e.screen };
        this.ui.set({ cursor: e.world });
        this.onChange?.();
        return;
      case 'move': {
        const cursor = this.snap(e.world, this.phase.start, e.shift, new Set(this.phase.ids));
        const delta = sub(cursor, this.phase.start);
        this.ui.set({ cursor });
        this.setHint(`Geser: ${formatLength(delta.x)} , ${formatLength(delta.y)}`);
        const ids = new Set(this.phase.ids);
        const p = this.project;
        const objects: Record<string, SceneObject> = { ...p.objects };
        for (const id of ids) {
          const o = p.objects[id];
          if (o) objects[id] = translateObject(o, delta);
        }
        this.store.setPreview({ ...p, objects });
        return;
      }
      case 'pushpull': {
        const obj = this.project.objects[this.phase.id];
        if (!obj || obj.type !== 'shape') return;
        // Geser ke atas layar = tambah tinggi.
        const dyPx = this.phase.startScreenY - e.screen.y;
        const raw = this.phase.startHeight + this.mmPerPx(dyPx);
        const grid = this.project.settings.gridSize;
        const height = Math.max(0, this.ui.getState().gridSnap ? Math.round(raw / grid) * grid : raw);
        this.setHint(`Tinggi: ${formatLength(height)}`);
        this.store.setPreview({
          ...this.project,
          objects: { ...this.project.objects, [obj.id]: { ...obj, height } satisfies ShapeObject },
        });
        return;
      }
      case 'measure': {
        const cursor = this.snap(e.world, this.phase.from, e.shift);
        this.ui.set({ cursor });
        const d = dist(this.phase.from, cursor);
        this.setHint(`Jarak: ${formatLength(d)} (${formatMeters(d)} m)`);
        return;
      }
      case 'idle': {
        const cursor = this.snap(e.world, null, e.shift);
        this.ui.set({ cursor });
        if (tool === 'column' || tool === 'rack') this.previewPlacement(tool, cursor);
        return;
      }
    }
  }

  private previewPlacement(tool: 'column' | 'rack', at: Vec2): void {
    const d = this.ui.getState().defaults;
    const obj =
      tool === 'column'
        ? createColumn(at, { name: 'pratinjau', id: 'ghost', ...d.column })
        : createRack(at, { name: 'pratinjau', id: 'ghost', params: d.rack });
    this.ghostFrom([obj]);
  }

  pointerUp(e: PointerInfo, button: number): void {
    if (button !== 0) return;
    const clicked = !this.dragging;
    const tool = this.ui.getState().tool;
    this.downAt = null;

    switch (this.phase.kind) {
      case 'rect': {
        const end = this.snap(e.world, this.phase.start, e.shift);
        const r = rectFromPoints(this.phase.start, end);
        const w = r.max.x - r.min.x;
        const d = r.max.y - r.min.y;
        this.phase = { kind: 'idle' };
        this.clearGhost();
        if (w < 100 || d < 100) {
          this.ui.notify('Terlalu kecil. Seret lebih lebar.', 'info');
          return;
        }
        const p = this.project;
        if (tool === 'rect') {
          const obj = createShape(
            [
              { x: r.min.x, y: r.min.y },
              { x: r.max.x, y: r.min.y },
              { x: r.max.x, y: r.max.y },
              { x: r.min.x, y: r.max.y },
            ],
            { name: defaultName(p, 'shape') },
          );
          this.store.dispatch(addObjects([obj]));
          this.store.select([obj.id]);
        } else {
          const center = { x: (r.min.x + r.max.x) / 2, y: (r.min.y + r.max.y) / 2 };
          const obj = createArea(center, w, d, {
            name: defaultName(p, 'area'),
            kind: this.ui.getState().defaults.areaKind,
          });
          this.store.dispatch(addObjects([obj]));
          this.store.select([obj.id]);
        }
        this.setHint('');
        return;
      }
      case 'boxSelect': {
        const rect = rectFromPoints(this.phase.start, e.world);
        const mode = e.world.x < this.phase.start.x ? 'crossing' : 'window';
        this.phase = { kind: 'idle' };
        this.onChange?.();
        if (!clicked) {
          const ids = objectsInRect(this.project, rect, mode);
          const base = e.shift ? this.store.getState().selection : [];
          this.store.select([...base, ...ids]);
        }
        return;
      }
      case 'move': {
        const cursor = this.snap(e.world, this.phase.start, e.shift, new Set(this.phase.ids));
        const delta = sub(cursor, this.phase.start);
        const ids = this.phase.ids;
        this.phase = { kind: 'idle' };
        this.store.setPreview(null);
        if (!clicked && (delta.x !== 0 || delta.y !== 0)) this.store.dispatch(moveObjects(ids, delta));
        this.setHint('');
        return;
      }
      case 'pushpull': {
        const preview = this.store.getState().preview;
        const next = preview?.objects[this.phase.id];
        const id = this.phase.id;
        this.phase = { kind: 'idle' };
        this.store.setPreview(null);
        if (next && next.type === 'shape' && !clicked) {
          this.store.dispatch(replaceObject(id, next, 'Tarik bentuk'));
        }
        this.setHint('');
        return;
      }
      case 'polyline': {
        const from = this.phase.points[this.phase.points.length - 1] ?? null;
        const point = this.snap(e.world, from, e.shift);
        // Klik kembali ke titik awal menutup bidang (seperti Garis di SketchUp).
        const first = this.phase.points[0];
        if (first && this.phase.points.length >= 2 && dist(point, first) <= this.mmPerPx(SNAP_TOL_PX)) {
          this.finishPolyline(true);
          return;
        }
        this.phase = { ...this.phase, points: [...this.phase.points, point] };
        this.ui.set({ typed: '' });
        return;
      }
      case 'measure': {
        const point = this.snap(e.world, this.phase.from, e.shift);
        const d = dist(this.phase.from, point);
        this.phase = { kind: 'idle' };
        this.ui.notify(`Jarak: ${formatLength(d)} = ${formatMeters(d)} m`, 'ok');
        this.setHint('');
        return;
      }
      case 'idle': {
        if (!clicked) return;
        this.handleClick(tool, e);
        return;
      }
    }
  }

  private handleClick(tool: string, e: PointerInfo): void {
    const p = this.project;
    const point = this.snap(e.world, null, e.shift);
    switch (tool) {
      case 'wall':
      case 'line': {
        this.phase = { kind: 'polyline', points: [point], shape: tool === 'line' };
        this.setHint(
          tool === 'wall'
            ? 'Klik sudut berikutnya. Enter menutup dinding, Esc batal.'
            : 'Klik sudut berikutnya. Kembali ke titik awal atau Enter untuk menutup bidang.',
        );
        return;
      }
      case 'column': {
        const obj = createColumn(point, { name: defaultName(p, 'column'), ...this.ui.getState().defaults.column });
        this.store.dispatch(addObjects([obj]));
        this.store.select([obj.id]);
        return;
      }
      case 'rack': {
        const obj = createRack(point, {
          name: defaultName(p, 'rack'),
          params: this.ui.getState().defaults.rack,
        });
        this.store.dispatch(addObjects([obj]));
        this.store.select([obj.id]);
        return;
      }
      case 'measure': {
        this.phase = { kind: 'measure', from: point };
        this.setHint('Klik titik kedua.');
        return;
      }
      case 'eraser': {
        const hit = pickObject(p, e.world, this.mmPerPx(PICK_TOL_PX));
        if (hit) this.store.dispatch(removeObjects([hit]));
        return;
      }
      case 'rotate': {
        const hit = pickObject(p, e.world, this.mmPerPx(PICK_TOL_PX));
        if (hit) {
          this.store.select([hit]);
          this.store.dispatch(rotateObjects([hit], e.shift ? -90 : 90));
        }
        return;
      }
    }
  }

  /** Menutup atau mengakhiri polyline yang sedang digambar. */
  finishPolyline(closed: boolean): void {
    if (this.phase.kind !== 'polyline') return;
    const { points, shape } = this.phase;
    this.phase = { kind: 'idle' };
    this.clearGhost();
    this.setHint('');
    this.ui.set({ typed: '' });
    const p = this.project;
    if (shape) {
      if (points.length < 3) {
        this.ui.notify('Bidang butuh minimal 3 titik.', 'info');
        return;
      }
      const obj = createShape(points, { name: defaultName(p, 'shape') });
      this.store.dispatch(addObjects([obj]));
      this.store.select([obj.id]);
      return;
    }
    if (points.length < 2) {
      this.ui.notify('Dinding butuh minimal 2 titik.', 'info');
      return;
    }
    const obj = createWall(points, closed && points.length >= 3, {
      name: defaultName(p, 'wall'),
      ...this.ui.getState().defaults.wall,
    });
    this.store.dispatch(addObjects([obj]));
    this.store.select([obj.id]);
  }

  cancel(): void {
    if (this.phase.kind === 'move' || this.phase.kind === 'pushpull') this.store.setPreview(null);
    this.phase = { kind: 'idle' };
    this.clearGhost();
    this.setHint('');
    this.ui.set({ typed: '' });
  }

  /** Menerapkan angka yang diketik: panjang segmen, atau tinggi untuk alat Tarik. */
  applyTyped(): boolean {
    const typed = this.ui.getState().typed.trim();
    if (!typed) return false;
    const value = parseLength(typed);
    this.ui.set({ typed: '' });
    if (value === null || value <= 0) {
      this.ui.notify('Angka tidak terbaca. Contoh: 12000, 12 m, 1,5m', 'error');
      return true;
    }
    if (this.phase.kind === 'polyline') {
      const from = this.phase.points[this.phase.points.length - 1];
      if (!from) return true;
      const point = pointFromTypedLength(from, this.lastWorld, value);
      this.phase = { ...this.phase, points: [...this.phase.points, point] };
      this.ghostPolyline(this.phase.points, point, this.phase.shape);
      return true;
    }
    if (this.phase.kind === 'pushpull') {
      const obj = this.project.objects[this.phase.id];
      const id = this.phase.id;
      this.phase = { kind: 'idle' };
      this.store.setPreview(null);
      if (obj && obj.type === 'shape') {
        this.store.dispatch(replaceObject(id, { ...obj, height: value }, 'Tarik bentuk'));
      }
      return true;
    }
    // Di luar menggambar: angka dipakai untuk memutar objek terpilih sejauh derajat tertentu.
    return true;
  }

  /** Menggandakan objek terpilih dengan geseran kecil. */
  duplicateSelection(stepMm = 1000): void {
    const sel = this.store.getState().selection;
    if (sel.length === 0) return;
    const p = this.project;
    const copies: SceneObject[] = [];
    for (const id of sel) {
      const o = p.objects[id];
      if (!o) continue;
      const moved = translateObject(o, { x: stepMm, y: -stepMm });
      const clone = { ...moved, id: `${o.type}-${Math.random().toString(36).slice(2, 12)}`, name: `${o.name} (salinan)` };
      copies.push(clone as SceneObject);
    }
    if (copies.length === 0) return;
    this.store.dispatch(addObjects(copies, copies.length === 1 ? 'Gandakan objek' : `Gandakan ${copies.length} objek`));
    this.store.select(copies.map((c) => c.id));
  }

  /** Titik pusat objek terpilih; dipakai menu "tampilkan semua" pada seleksi. */
  selectionCenter(): Vec2 | null {
    const sel = this.store.getState().selection;
    const objs = sel.map((id) => this.project.objects[id]).filter((o): o is SceneObject => o !== undefined);
    if (objs.length === 0) return null;
    const pts = objs.map(objectCenter);
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
    };
  }
}
