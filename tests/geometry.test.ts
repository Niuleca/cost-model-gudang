import { describe, expect, it } from 'vitest';
import {
  bbox,
  convexPolygonsOverlap,
  distPointToSegment,
  normalizeAngle,
  pointInPolygon,
  polygonArea,
  polylineDistance,
  rectCorners,
  rotate,
  segmentIntersectsRect,
} from '../src/core/geometry';

const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

describe('geometry', () => {
  it('menghitung luas gudang 50 x 30 m = 1.500 m²', () => {
    expect(polygonArea(rect(0, 0, 50000, 30000)) / 1_000_000).toBe(1500);
  });

  it('luas tidak bergantung arah titik', () => {
    expect(polygonArea([...rect(0, 0, 4, 3)].reverse())).toBe(12);
  });

  it('pointInPolygon', () => {
    const poly = rect(0, 0, 10, 10);
    expect(pointInPolygon({ x: 5, y: 5 }, poly)).toBe(true);
    expect(pointInPolygon({ x: 11, y: 5 }, poly)).toBe(false);
    expect(pointInPolygon({ x: -1, y: -1 }, poly)).toBe(false);
  });

  it('jarak titik ke segmen', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 10, y: 0 };
    expect(distPointToSegment({ x: 5, y: 5 }, a, b)).toBe(5);
    expect(distPointToSegment({ x: 15, y: 0 }, a, b)).toBe(5);
    expect(distPointToSegment({ x: 5, y: 0 }, a, a)).toBe(5);
  });

  it('jarak ke polyline terbuka vs tertutup', () => {
    const pts = rect(0, 0, 10, 10);
    const p = { x: 0, y: 5 }; // di sisi penutup (kiri)
    expect(polylineDistance(p, pts, true)).toBe(0);
    // Tanpa sisi penutup, jarak terdekat ke tiga sisi lain adalah 5.
    expect(polylineDistance(p, pts, false)).toBe(5);
  });

  it('rotate 90 derajat', () => {
    const r = rotate({ x: 1, y: 0 }, 90);
    expect(r.x).toBeCloseTo(0, 9);
    expect(r.y).toBeCloseTo(1, 9);
    const about = rotate({ x: 2, y: 1 }, 180, { x: 1, y: 1 });
    expect(about.x).toBeCloseTo(0, 9);
    expect(about.y).toBeCloseTo(1, 9);
  });

  it('rectCorners dengan rotasi 90 menukar lebar dan tinggi', () => {
    const c = rectCorners({ x: 0, y: 0 }, 4000, 2000, 90);
    const b = bbox(c)!;
    expect(b.max.x - b.min.x).toBeCloseTo(2000, 6);
    expect(b.max.y - b.min.y).toBeCloseTo(4000, 6);
  });

  it('convexPolygonsOverlap: tumpang-tindih, bersentuhan, terpisah, miring', () => {
    expect(convexPolygonsOverlap(rect(0, 0, 10, 10), rect(5, 5, 15, 15))).toBe(true);
    expect(convexPolygonsOverlap(rect(0, 0, 10, 10), rect(10, 0, 20, 10))).toBe(false); // hanya bersentuhan
    expect(convexPolygonsOverlap(rect(0, 0, 10, 10), rect(20, 20, 30, 30))).toBe(false);
    expect(convexPolygonsOverlap(rect(0, 0, 10, 10), rect(2, 2, 4, 4))).toBe(true); // di dalam
    const tilted = rectCorners({ x: 5, y: 5 }, 10, 2, 45);
    expect(convexPolygonsOverlap(rect(0, 0, 10, 10), tilted)).toBe(true);
    expect(convexPolygonsOverlap(rect(20, 20, 30, 30), tilted)).toBe(false);
  });

  it('segmentIntersectsRect', () => {
    const r = { min: { x: 0, y: 0 }, max: { x: 10, y: 10 } };
    expect(segmentIntersectsRect({ x: -5, y: 5 }, { x: 15, y: 5 }, r)).toBe(true); // menembus
    expect(segmentIntersectsRect({ x: 2, y: 2 }, { x: 4, y: 4 }, r)).toBe(true); // di dalam
    expect(segmentIntersectsRect({ x: -5, y: -5 }, { x: -1, y: 20 }, r)).toBe(false);
  });

  it('normalizeAngle', () => {
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(270)).toBe(-90);
    expect(normalizeAngle(-180)).toBe(180);
    expect(normalizeAngle(450)).toBe(90);
  });
});
