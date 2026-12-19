// Snapping: titik ujung/sudut objek > kunci sumbu (ortho) > grid > bebas.
import { type Vec2, dist, normalize, sub } from './geometry';
import { type Project, allObjects, objectOutline } from './model';

export type SnapKind = 'endpoint' | 'axis' | 'grid' | 'none';

export interface SnapOptions {
  gridSize: number;
  gridEnabled: boolean;
  /** Titik target (sudut dinding, sudut rack, dst.). */
  targets: readonly Vec2[];
  /** Jarak tangkap dalam mm. */
  toleranceMm: number;
  /** Titik sebelumnya; dipakai untuk kunci sumbu. */
  from?: Vec2 | null;
  orthoLock?: boolean;
}

export interface SnapResult {
  point: Vec2;
  kind: SnapKind;
}

export function snapToGrid(p: Vec2, gridSize: number): Vec2 {
  if (!(gridSize > 0)) return p;
  return { x: Math.round(p.x / gridSize) * gridSize, y: Math.round(p.y / gridSize) * gridSize };
}

export function snapPoint(raw: Vec2, o: SnapOptions): SnapResult {
  let nearest: Vec2 | null = null;
  let best = o.toleranceMm;
  for (const t of o.targets) {
    const d = dist(raw, t);
    if (d <= best) {
      best = d;
      nearest = t;
    }
  }
  if (nearest) return { point: nearest, kind: 'endpoint' };

  if (o.orthoLock && o.from) {
    const dx = Math.abs(raw.x - o.from.x);
    const dy = Math.abs(raw.y - o.from.y);
    const g = o.gridEnabled && o.gridSize > 0 ? o.gridSize : 0;
    const snapAlong = (v: number) => (g > 0 ? Math.round(v / g) * g : v);
    const point = dx >= dy ? { x: snapAlong(raw.x), y: o.from.y } : { x: o.from.x, y: snapAlong(raw.y) };
    return { point, kind: 'axis' };
  }

  if (o.gridEnabled) return { point: snapToGrid(raw, o.gridSize), kind: 'grid' };
  return { point: raw, kind: 'none' };
}

/** Semua titik yang bisa menjadi target snap pada proyek. */
export function collectSnapTargets(project: Project, excludeIds?: ReadonlySet<string>): Vec2[] {
  const out: Vec2[] = [];
  for (const o of allObjects(project)) {
    if (excludeIds?.has(o.id)) continue;
    if (!project.layers[o.layer].visible) continue;
    out.push(...objectOutline(o));
  }
  return out;
}

/**
 * Titik berikutnya setelah mengetik panjang: dari `from` menuju arah kursor sejauh `lengthMm`.
 * Mirip kotak ukuran (VCB) di SketchUp.
 */
export function pointFromTypedLength(from: Vec2, towards: Vec2, lengthMm: number): Vec2 {
  const dir = normalize(sub(towards, from));
  return { x: from.x + dir.x * lengthMm, y: from.y + dir.y * lengthMm };
}
