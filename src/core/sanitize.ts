// Membatasi nilai ke rentang wajar supaya geometri tidak rusak (nol, negatif, NaN).
import { normalizeAngle } from './geometry';
import {
  AREA_KINDS,
  DEFAULT_COLUMN,
  DEFAULT_RACK,
  DEFAULT_SETTINGS,
  DEFAULT_SHAPE,
  DEFAULT_WALL,
  LAYER_OF,
  type AreaKind,
  type ProjectSettings,
  type RackParams,
  type SceneObject,
} from './model';

export function clamp(v: number, lo: number, hi: number, fallback: number): number {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

export function clampInt(v: number, lo: number, hi: number, fallback: number): number {
  return Math.round(clamp(v, lo, hi, fallback));
}

export function cleanName(name: unknown, fallback: string): string {
  if (typeof name !== 'string') return fallback;
  const t = name.trim().slice(0, 80);
  return t.length > 0 ? t : fallback;
}

export function sanitizeRackParams(p: Partial<RackParams> | undefined, base: RackParams = DEFAULT_RACK): RackParams {
  const s = p ?? {};
  const spr = typeof s.spr === 'number' && Number.isFinite(s.spr) ? s.spr : base.spr;
  return {
    bays: clampInt(s.bays ?? base.bays, 1, 500, base.bays),
    levels: clampInt(s.levels ?? base.levels, 1, 20, base.levels),
    beamLength: clamp(s.beamLength ?? base.beamLength, 500, 20000, base.beamLength),
    depth: clamp(s.depth ?? base.depth, 300, 3000, base.depth),
    levelHeight: clamp(s.levelHeight ?? base.levelHeight, 300, 6000, base.levelHeight),
    palletsPerBayLevel: clampInt(s.palletsPerBayLevel ?? base.palletsPerBayLevel, 1, 8, base.palletsPerBayLevel),
    spr: spr >= 0.75 ? 1 : 0.5,
    uprightWidth: clamp(s.uprightWidth ?? base.uprightWidth, 20, 400, base.uprightWidth),
    rowGap: clamp(s.rowGap ?? base.rowGap, 0, 1000, base.rowGap),
  };
}

export function sanitizeSettings(s: Partial<ProjectSettings> | undefined): ProjectSettings {
  const b = DEFAULT_SETTINGS;
  const pallet = s?.pallet ?? b.pallet;
  return {
    gridSize: clamp(s?.gridSize ?? b.gridSize, 10, 10000, b.gridSize),
    clearHeight: clamp(s?.clearHeight ?? b.clearHeight, 1000, 60000, b.clearHeight),
    pallet: {
      length: clamp(pallet.length, 300, 3000, b.pallet.length),
      width: clamp(pallet.width, 300, 3000, b.pallet.width),
      baseHeight: clamp(pallet.baseHeight, 20, 500, b.pallet.baseHeight),
      loadHeight: clamp(pallet.loadHeight, 50, 4000, b.pallet.loadHeight),
    },
  };
}

function finitePoint(p: { x: number; y: number }): { x: number; y: number } {
  return { x: Number.isFinite(p.x) ? p.x : 0, y: Number.isFinite(p.y) ? p.y : 0 };
}

export function sanitizeObject<T extends SceneObject>(o: T): T {
  const base = { id: o.id, layer: LAYER_OF[o.type], name: cleanName(o.name, o.id) };
  switch (o.type) {
    case 'wall': {
      const points = o.points.map(finitePoint);
      return {
        ...o,
        ...base,
        points,
        closed: o.closed && points.length >= 3,
        thickness: clamp(o.thickness, 10, 2000, DEFAULT_WALL.thickness),
        height: clamp(o.height, 100, 60000, DEFAULT_WALL.height),
      } as T;
    }
    case 'column':
      return {
        ...o,
        ...base,
        position: finitePoint(o.position),
        size: clamp(o.size, 50, 5000, DEFAULT_COLUMN.size),
        height: clamp(o.height, 100, 60000, DEFAULT_COLUMN.height),
      } as T;
    case 'rack':
      return {
        ...o,
        ...base,
        position: finitePoint(o.position),
        rotation: normalizeAngle(Number.isFinite(o.rotation) ? o.rotation : 0),
        params: sanitizeRackParams(o.params),
      } as T;
    case 'area': {
      const kind: AreaKind = (AREA_KINDS as readonly string[]).includes(o.kind) ? o.kind : 'general';
      return {
        ...o,
        ...base,
        position: finitePoint(o.position),
        width: clamp(o.width, 100, 1_000_000, 1000),
        depth: clamp(o.depth, 100, 1_000_000, 1000),
        rotation: normalizeAngle(Number.isFinite(o.rotation) ? o.rotation : 0),
        kind,
      } as T;
    }
    case 'shape':
      return {
        ...o,
        ...base,
        points: o.points.map(finitePoint),
        baseZ: clamp(o.baseZ, 0, 60000, 0),
        height: clamp(o.height, 0, 60000, 0),
        color: cleanColor(o.color, DEFAULT_SHAPE.color),
      } as T;
  }
}

/** Hanya menerima warna heksadesimal #rrggbb; selain itu pakai warna bawaan. */
export function cleanColor(c: unknown, fallback: string): string {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
}
