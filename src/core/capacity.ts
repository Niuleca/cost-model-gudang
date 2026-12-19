// Perhitungan kapasitas dan pemeriksaan layout. Fungsi murni, ada tes otomatisnya.
import { bbox, convexPolygonsOverlap, pointInPolygon, polygonArea, rectsOverlap } from './geometry';
import {
  type AreaKind,
  AREA_KINDS,
  type Project,
  type RackObject,
  type RackParams,
  type WallObject,
  allObjects,
  objectOutline,
  rackGeometry,
} from './model';

/** Posisi pallet = bay x level x pallet per bay-level x jumlah baris (SPR 1 = 2 baris, 0,5 = 1 baris). */
export function rackPositions(p: RackParams): number {
  return p.bays * p.levels * p.palletsPerBayLevel * rackGeometry(p).rows;
}

export interface RackStat {
  id: string;
  name: string;
  positions: number;
  length: number;
  totalDepth: number;
  footprintMm2: number;
  height: number;
  outside: boolean;
  overlaps: string[];
}

export type WarningKind = 'outside' | 'overlap' | 'height' | 'noBoundary';

export interface StatWarning {
  kind: WarningKind;
  message: string;
  ids: string[];
}

export interface WarehouseStats {
  boundaryAreaMm2: number | null;
  boundaryName: string | null;
  rackCount: number;
  palletPositions: number;
  rackFootprintMm2: number;
  floorUtilization: number | null;
  maxRackHeight: number;
  clearHeight: number;
  heightUtilization: number | null;
  areaCount: number;
  areaMm2: number;
  areaByKind: Record<AreaKind, number>;
  racks: RackStat[];
  warnings: StatWarning[];
}

/** Dinding tertutup terbesar dianggap batas gudang. Luas dihitung dari garis tengah dinding. */
export function findBoundary(project: Project): WallObject | null {
  let best: WallObject | null = null;
  let bestArea = -1;
  for (const o of allObjects(project)) {
    if (o.type !== 'wall' || !o.closed || o.points.length < 3) continue;
    const a = polygonArea(o.points);
    if (a > bestArea) {
      bestArea = a;
      best = o;
    }
  }
  return best;
}

export function computeStats(project: Project): WarehouseStats {
  const boundary = findBoundary(project);
  const racks = allObjects(project).filter((o): o is RackObject => o.type === 'rack');

  const outlines = new Map(racks.map((r) => [r.id, objectOutline(r)]));
  const bounds = new Map(racks.map((r) => [r.id, bbox(outlines.get(r.id)!)!]));
  const overlaps = new Map<string, string[]>(racks.map((r) => [r.id, []]));
  for (let i = 0; i < racks.length; i++) {
    for (let j = i + 1; j < racks.length; j++) {
      const a = racks[i]!;
      const b = racks[j]!;
      if (!rectsOverlap(bounds.get(a.id)!, bounds.get(b.id)!)) continue;
      if (convexPolygonsOverlap(outlines.get(a.id)!, outlines.get(b.id)!)) {
        overlaps.get(a.id)!.push(b.id);
        overlaps.get(b.id)!.push(a.id);
      }
    }
  }

  const rackStats: RackStat[] = racks.map((r) => {
    const g = rackGeometry(r.params);
    const outside = boundary ? outlines.get(r.id)!.some((p) => !pointInPolygon(p, boundary.points)) : false;
    return {
      id: r.id,
      name: r.name,
      positions: rackPositions(r.params),
      length: g.length,
      totalDepth: g.totalDepth,
      footprintMm2: g.length * g.totalDepth,
      height: g.height,
      outside,
      overlaps: overlaps.get(r.id)!,
    };
  });

  const palletPositions = rackStats.reduce((s, r) => s + r.positions, 0);
  const rackFootprintMm2 = rackStats.reduce((s, r) => s + r.footprintMm2, 0);
  const maxRackHeight = rackStats.reduce((m, r) => Math.max(m, r.height), 0);
  const boundaryAreaMm2 = boundary ? polygonArea(boundary.points) : null;
  const clearHeight = project.settings.clearHeight;

  const areaByKind = Object.fromEntries(AREA_KINDS.map((k) => [k, 0])) as Record<AreaKind, number>;
  let areaCount = 0;
  let areaMm2 = 0;
  for (const o of allObjects(project)) {
    if (o.type !== 'area') continue;
    areaCount++;
    areaMm2 += o.width * o.depth;
    areaByKind[o.kind] += o.width * o.depth;
  }

  const warnings: StatWarning[] = [];
  if (racks.length > 0 && !boundary) {
    warnings.push({
      kind: 'noBoundary',
      message: 'Belum ada dinding tertutup, jadi utilisasi lantai dan rack di luar gudang tidak bisa dicek.',
      ids: [],
    });
  }
  const outsideIds = rackStats.filter((r) => r.outside).map((r) => r.id);
  if (outsideIds.length > 0) {
    warnings.push({ kind: 'outside', message: `${outsideIds.length} rack keluar dari batas gudang.`, ids: outsideIds });
  }
  const overlapIds = rackStats.filter((r) => r.overlaps.length > 0).map((r) => r.id);
  if (overlapIds.length > 0) {
    const pairs = rackStats.reduce((s, r) => s + r.overlaps.length, 0) / 2;
    warnings.push({ kind: 'overlap', message: `${pairs} pasang rack saling bertumpuk.`, ids: overlapIds });
  }
  const tooTall = rackStats.filter((r) => r.height > clearHeight).map((r) => r.id);
  if (tooTall.length > 0) {
    warnings.push({
      kind: 'height',
      message: `${tooTall.length} rack lebih tinggi dari tinggi bebas gudang.`,
      ids: tooTall,
    });
  }

  return {
    boundaryAreaMm2,
    boundaryName: boundary?.name ?? null,
    rackCount: racks.length,
    palletPositions,
    rackFootprintMm2,
    floorUtilization: boundaryAreaMm2 ? rackFootprintMm2 / boundaryAreaMm2 : null,
    maxRackHeight,
    clearHeight,
    heightUtilization: racks.length > 0 ? maxRackHeight / clearHeight : null,
    areaCount,
    areaMm2,
    areaByKind,
    racks: rackStats,
    warnings,
  };
}
