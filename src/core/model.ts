// Model data proyek. Semua objek disimpan sebagai PARAMETER (bukan mesh); tampilan 3D dibuat
// ulang dari parameter. Semua ukuran dalam milimeter. Data bersifat immutable.
import { type Rect, type Vec2, add, bbox, rectCorners, rotate } from './geometry';

export const SCHEMA_VERSION = 1;

export type LayerId = 'building' | 'storage' | 'areas' | 'model';
export type ObjectType = 'wall' | 'column' | 'rack' | 'area' | 'shape';
export type AreaKind = 'receiving' | 'shipping' | 'staging' | 'general';

export const LAYER_IDS: readonly LayerId[] = ['building', 'storage', 'areas', 'model'];
export const OBJECT_TYPES: readonly ObjectType[] = ['wall', 'column', 'rack', 'area', 'shape'];
export const AREA_KINDS: readonly AreaKind[] = ['receiving', 'shipping', 'staging', 'general'];

export const LAYER_OF: Record<ObjectType, LayerId> = {
  wall: 'building',
  column: 'building',
  rack: 'storage',
  area: 'areas',
  shape: 'model',
};

export const TYPE_LABEL: Record<ObjectType, string> = {
  wall: 'Dinding',
  column: 'Kolom',
  rack: 'Rack',
  area: 'Area',
  shape: 'Bentuk',
};

export const LAYER_LABEL: Record<LayerId, string> = {
  building: 'Bangunan (dinding, kolom)',
  storage: 'Rack penyimpanan',
  areas: 'Area (staging, dll.)',
  model: 'Bentuk (mode modeling)',
};

export const AREA_KIND_LABEL: Record<AreaKind, string> = {
  receiving: 'Penerimaan (inbound)',
  shipping: 'Pengiriman (outbound)',
  staging: 'Staging / marshalling',
  general: 'Umum',
};

/**
 * Parameter satu unit rack.
 * - spr: konvensi SPR. 1 = sepasang baris punggung-bertemu-punggung (back-to-back), 0,5 = satu baris saja.
 * - levels: jumlah level simpan, termasuk level lantai.
 * - beamLength: jarak antar upright (panjang satu bay).
 * - depth: kedalaman satu baris rack; rowGap: celah antar dua baris pada SPR 1.
 */
export interface RackParams {
  bays: number;
  levels: number;
  beamLength: number;
  depth: number;
  levelHeight: number;
  palletsPerBayLevel: number;
  spr: 0.5 | 1;
  uprightWidth: number;
  rowGap: number;
}

interface BaseObject {
  id: string;
  type: ObjectType;
  layer: LayerId;
  name: string;
}

export interface WallObject extends BaseObject {
  type: 'wall';
  /** Garis tengah dinding. */
  points: Vec2[];
  closed: boolean;
  thickness: number;
  height: number;
}

export interface ColumnObject extends BaseObject {
  type: 'column';
  position: Vec2;
  size: number;
  height: number;
}

export interface RackObject extends BaseObject {
  type: 'rack';
  /** Titik pusat rack. */
  position: Vec2;
  rotation: number;
  params: RackParams;
}

export interface AreaObject extends BaseObject {
  type: 'area';
  /** Titik pusat area. */
  position: Vec2;
  width: number;
  depth: number;
  rotation: number;
  kind: AreaKind;
}

/**
 * Bentuk hasil Mode Modeling: profil tertutup di lantai yang bisa ditarik (push/pull) jadi volume.
 * height 0 berarti masih bidang datar. Titik disimpan dalam koordinat dunia.
 */
export interface ShapeObject extends BaseObject {
  type: 'shape';
  points: Vec2[];
  baseZ: number;
  height: number;
  color: string;
}

export type SceneObject = WallObject | ColumnObject | RackObject | AreaObject | ShapeObject;

export interface PalletSpec {
  length: number;
  width: number;
  baseHeight: number;
  loadHeight: number;
}

export interface ProjectSettings {
  gridSize: number;
  clearHeight: number;
  pallet: PalletSpec;
}

export interface LayerState {
  name: string;
  visible: boolean;
}

export interface Project {
  schemaVersion: number;
  name: string;
  units: 'mm';
  settings: ProjectSettings;
  layers: Record<LayerId, LayerState>;
  objects: Record<string, SceneObject>;
  order: string[];
}

// Nilai bawaan. Angka ini hanya titik awal yang bisa diubah pengguna; sesuaikan dengan
// spesifikasi pemasok rack dan alat angkut (MHE) pada proyek nyata.
export const DEFAULT_RACK: RackParams = {
  bays: 10,
  levels: 5,
  beamLength: 2700,
  depth: 1100,
  levelHeight: 1700,
  palletsPerBayLevel: 2,
  spr: 1,
  uprightWidth: 100,
  rowGap: 150,
};

export const DEFAULT_WALL = { thickness: 200, height: 10000 };
export const DEFAULT_COLUMN = { size: 400, height: 10000 };
export const DEFAULT_SHAPE = { baseZ: 0, height: 0, color: '#8fa7c4' };
export const DEFAULT_SETTINGS: ProjectSettings = {
  gridSize: 100,
  clearHeight: 10000,
  pallet: { length: 1200, width: 1000, baseHeight: 150, loadHeight: 1200 },
};

export function makeId(type: ObjectType): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${type}-${rand}`;
}

export function createProject(name = 'Proyek baru'): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    name,
    units: 'mm',
    settings: { ...DEFAULT_SETTINGS, pallet: { ...DEFAULT_SETTINGS.pallet } },
    layers: {
      building: { name: LAYER_LABEL.building, visible: true },
      storage: { name: LAYER_LABEL.storage, visible: true },
      areas: { name: LAYER_LABEL.areas, visible: true },
      model: { name: LAYER_LABEL.model, visible: true },
    },
    objects: {},
    order: [],
  };
}

export function defaultName(project: Project, type: ObjectType): string {
  const used = new Set(Object.values(project.objects).map((o) => o.name));
  let n = Object.values(project.objects).filter((o) => o.type === type).length + 1;
  while (used.has(`${TYPE_LABEL[type]} ${n}`)) n++;
  return `${TYPE_LABEL[type]} ${n}`;
}

export function createWall(
  points: Vec2[],
  closed: boolean,
  opts: { name: string; thickness?: number; height?: number; id?: string },
): WallObject {
  return {
    id: opts.id ?? makeId('wall'),
    type: 'wall',
    layer: LAYER_OF.wall,
    name: opts.name,
    points,
    closed,
    thickness: opts.thickness ?? DEFAULT_WALL.thickness,
    height: opts.height ?? DEFAULT_WALL.height,
  };
}

export function createColumn(
  position: Vec2,
  opts: { name: string; size?: number; height?: number; id?: string },
): ColumnObject {
  return {
    id: opts.id ?? makeId('column'),
    type: 'column',
    layer: LAYER_OF.column,
    name: opts.name,
    position,
    size: opts.size ?? DEFAULT_COLUMN.size,
    height: opts.height ?? DEFAULT_COLUMN.height,
  };
}

export function createRack(
  position: Vec2,
  opts: { name: string; params?: RackParams; rotation?: number; id?: string },
): RackObject {
  return {
    id: opts.id ?? makeId('rack'),
    type: 'rack',
    layer: LAYER_OF.rack,
    name: opts.name,
    position,
    rotation: opts.rotation ?? 0,
    params: { ...(opts.params ?? DEFAULT_RACK) },
  };
}

export function createArea(
  position: Vec2,
  width: number,
  depth: number,
  opts: { name: string; kind?: AreaKind; rotation?: number; id?: string },
): AreaObject {
  return {
    id: opts.id ?? makeId('area'),
    type: 'area',
    layer: LAYER_OF.area,
    name: opts.name,
    position,
    width,
    depth,
    rotation: opts.rotation ?? 0,
    kind: opts.kind ?? 'general',
  };
}

export function createShape(
  points: Vec2[],
  opts: { name: string; height?: number; baseZ?: number; color?: string; id?: string },
): ShapeObject {
  return {
    id: opts.id ?? makeId('shape'),
    type: 'shape',
    layer: LAYER_OF.shape,
    name: opts.name,
    points,
    baseZ: opts.baseZ ?? DEFAULT_SHAPE.baseZ,
    height: opts.height ?? DEFAULT_SHAPE.height,
    color: opts.color ?? DEFAULT_SHAPE.color,
  };
}

export interface RackGeometry {
  rows: number;
  /** Panjang total sepanjang arah rack (x lokal). */
  length: number;
  /** Kedalaman total semua baris termasuk celah (y lokal). */
  totalDepth: number;
  /** Tinggi rack = jumlah level x tinggi level. */
  height: number;
  /** Posisi y lokal pusat tiap baris terhadap pusat rack. */
  rowCenters: number[];
}

export function rackGeometry(p: RackParams): RackGeometry {
  const rows = p.spr >= 1 ? 2 : 1;
  const length = p.bays * p.beamLength + p.uprightWidth;
  const totalDepth = rows * p.depth + (rows - 1) * p.rowGap;
  const rowCenters: number[] = [];
  for (let j = 0; j < rows; j++) {
    rowCenters.push(-totalDepth / 2 + p.depth / 2 + j * (p.depth + p.rowGap));
  }
  return { rows, length, totalDepth, height: p.levels * p.levelHeight, rowCenters };
}

/** Poligon luar objek di bidang lantai (garis tengah untuk dinding). */
export function objectOutline(o: SceneObject): Vec2[] {
  switch (o.type) {
    case 'wall':
      return o.points;
    case 'column':
      return rectCorners(o.position, o.size, o.size, 0);
    case 'rack': {
      const g = rackGeometry(o.params);
      return rectCorners(o.position, g.length, g.totalDepth, o.rotation);
    }
    case 'area':
      return rectCorners(o.position, o.width, o.depth, o.rotation);
    case 'shape':
      return o.points;
  }
}

export function objectBounds(o: SceneObject): Rect {
  const b = bbox(objectOutline(o)) ?? { min: { x: 0, y: 0 }, max: { x: 0, y: 0 } };
  if (o.type === 'wall') {
    const m = o.thickness / 2;
    return { min: { x: b.min.x - m, y: b.min.y - m }, max: { x: b.max.x + m, y: b.max.y + m } };
  }
  return b;
}

export function objectHeight(o: SceneObject): number {
  switch (o.type) {
    case 'wall':
    case 'column':
      return o.height;
    case 'rack':
      return rackGeometry(o.params).height;
    case 'area':
      return 0;
    case 'shape':
      return o.baseZ + o.height;
  }
}

export function objectCenter(o: SceneObject): Vec2 {
  if (o.type === 'wall' || o.type === 'shape') {
    const b = bbox(o.points);
    return b ? { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2 } : { x: 0, y: 0 };
  }
  return o.position;
}

export function translateObject<T extends SceneObject>(o: T, d: Vec2): T {
  if (o.type === 'wall' || o.type === 'shape') return { ...o, points: o.points.map((p) => add(p, d)) };
  return { ...o, position: add(o.position, d) };
}

/** Memutar objek mengelilingi pusatnya sendiri. Kolom persegi tidak berubah. */
export function rotateObject<T extends SceneObject>(o: T, deg: number): T {
  switch (o.type) {
    case 'wall':
    case 'shape': {
      const c = objectCenter(o);
      return { ...o, points: o.points.map((p) => rotate(p, deg, c)) };
    }
    case 'column':
      return o;
    case 'rack':
    case 'area':
      return { ...o, rotation: o.rotation + deg };
  }
}

export function allObjects(project: Project): SceneObject[] {
  const out: SceneObject[] = [];
  for (const id of project.order) {
    const o = project.objects[id];
    if (o) out.push(o);
  }
  return out;
}

export function projectBounds(project: Project): Rect | null {
  const pts: Vec2[] = [];
  for (const o of allObjects(project)) {
    const b = objectBounds(o);
    pts.push(b.min, b.max);
  }
  return bbox(pts);
}
