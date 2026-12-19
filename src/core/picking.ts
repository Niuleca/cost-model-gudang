// Memilih objek di bidang lantai (tampak atas) tanpa renderer, sehingga bisa dites.
import {
  type Rect,
  type Vec2,
  convexPolygonsOverlap,
  pointInPolygon,
  pointInRect,
  polylineDistance,
  rectToPolygon,
  segmentIntersectsRect,
} from './geometry';
import { type ObjectType, type Project, type SceneObject, allObjects, objectOutline } from './model';

// Objek kecil/di atas didahulukan; area (alas besar) paling akhir.
const PRIORITY: Record<ObjectType, number> = { column: 5, shape: 4, rack: 3, wall: 2, area: 1 };

function isVisible(project: Project, o: SceneObject): boolean {
  return project.layers[o.layer].visible;
}

function hits(o: SceneObject, p: Vec2, tolMm: number): boolean {
  if (o.type === 'wall') return polylineDistance(p, o.points, o.closed) <= Math.max(o.thickness / 2, tolMm);
  const poly = objectOutline(o);
  return pointInPolygon(p, poly) || polylineDistance(p, poly, true) <= tolMm;
}

export function pickObject(project: Project, p: Vec2, tolMm: number): string | null {
  let bestId: string | null = null;
  let bestPrio = -1;
  for (const o of allObjects(project)) {
    if (!isVisible(project, o) || !hits(o, p, tolMm)) continue;
    const prio = PRIORITY[o.type];
    // `>=`: pada prioritas sama, objek yang ditambahkan belakangan menang.
    if (prio >= bestPrio) {
      bestPrio = prio;
      bestId = o.id;
    }
  }
  return bestId;
}

/**
 * Seleksi kotak. 'window' (seret kiri ke kanan): objek harus berada seluruhnya di dalam kotak.
 * 'crossing' (kanan ke kiri): cukup bersinggungan dengan kotak.
 */
export function objectsInRect(project: Project, rect: Rect, mode: 'window' | 'crossing'): string[] {
  const rectPoly = rectToPolygon(rect);
  const out: string[] = [];
  for (const o of allObjects(project)) {
    if (!isVisible(project, o)) continue;
    const outline = objectOutline(o);
    if (mode === 'window') {
      if (outline.length > 0 && outline.every((p) => pointInRect(p, rect))) out.push(o.id);
      continue;
    }
    if (o.type === 'wall') {
      const n = o.closed ? o.points.length : o.points.length - 1;
      let hit = o.points.length === 1 && pointInRect(o.points[0]!, rect);
      for (let i = 0; i < n && !hit; i++) {
        hit = segmentIntersectsRect(o.points[i]!, o.points[(i + 1) % o.points.length]!, rect);
      }
      if (hit) out.push(o.id);
    } else if (o.type === 'shape') {
      // Bentuk bisa cekung, jadi SAT tidak bisa dipakai: cek tepi dan titik satu per satu.
      let hit = outline.some((p) => pointInRect(p, rect)) || rectPoly.some((c) => pointInPolygon(c, outline));
      for (let i = 0; i < outline.length && !hit; i++) {
        hit = segmentIntersectsRect(outline[i]!, outline[(i + 1) % outline.length]!, rect);
      }
      if (hit) out.push(o.id);
    } else if (convexPolygonsOverlap(outline, rectPoly)) {
      out.push(o.id);
    }
  }
  return out;
}
