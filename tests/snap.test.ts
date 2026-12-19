import { describe, expect, it } from 'vitest';
import { setLayerVisible } from '../src/core/commands';
import { collectSnapTargets, pointFromTypedLength, snapPoint, snapToGrid } from '../src/core/snap';
import { buildScene } from './helpers';

const base = { gridSize: 100, gridEnabled: true, targets: [], toleranceMm: 50 } as const;

describe('snapPoint', () => {
  it('ke grid', () => {
    expect(snapToGrid({ x: 1234, y: 5678 }, 100)).toEqual({ x: 1200, y: 5700 });
    expect(snapPoint({ x: 1234, y: 5678 }, base)).toEqual({ point: { x: 1200, y: 5700 }, kind: 'grid' });
  });

  it('titik ujung lebih diutamakan daripada grid', () => {
    const r = snapPoint({ x: 1030, y: 990 }, { ...base, targets: [{ x: 1010, y: 1010 }] });
    expect(r.kind).toBe('endpoint');
    expect(r.point).toEqual({ x: 1010, y: 1010 });
  });

  it('di luar jarak tangkap kembali ke grid', () => {
    const r = snapPoint({ x: 1300, y: 1000 }, { ...base, targets: [{ x: 1010, y: 1010 }] });
    expect(r.kind).toBe('grid');
  });

  it('memilih target terdekat', () => {
    const r = snapPoint(
      { x: 100, y: 0 },
      { ...base, toleranceMm: 500, targets: [{ x: 400, y: 0 }, { x: 150, y: 0 }] },
    );
    expect(r.point).toEqual({ x: 150, y: 0 });
  });

  it('kunci sumbu (ortho) dari titik sebelumnya', () => {
    const from = { x: 0, y: 0 };
    expect(snapPoint({ x: 5040, y: 300 }, { ...base, from, orthoLock: true })).toEqual({
      point: { x: 5000, y: 0 },
      kind: 'axis',
    });
    expect(snapPoint({ x: 200, y: 4010 }, { ...base, from, orthoLock: true })).toEqual({
      point: { x: 0, y: 4000 },
      kind: 'axis',
    });
  });

  it('tanpa grid dan target, titik apa adanya', () => {
    const raw = { x: 12.5, y: 7.25 };
    expect(snapPoint(raw, { ...base, gridEnabled: false })).toEqual({ point: raw, kind: 'none' });
  });

  it('collectSnapTargets mengabaikan layer tersembunyi', () => {
    const p = buildScene();
    const all = collectSnapTargets(p);
    expect(all.length).toBe(4 + 4 + 4 + 4); // dinding, area, rack, kolom
    const hidden = setLayerVisible('storage', false).apply(p);
    expect(collectSnapTargets(hidden).length).toBe(all.length - 4);
    expect(collectSnapTargets(p, new Set(['wall-main'])).length).toBe(all.length - 4);
  });
});

describe('pointFromTypedLength', () => {
  it('mengikuti arah kursor sejauh panjang yang diketik', () => {
    const a = pointFromTypedLength({ x: 0, y: 0 }, { x: 10, y: 0 }, 5000);
    expect(a.x).toBeCloseTo(5000, 6);
    expect(a.y).toBeCloseTo(0, 6);
    const b = pointFromTypedLength({ x: 100, y: 100 }, { x: 100, y: -3 }, 2000);
    expect(b.x).toBeCloseTo(100, 6);
    expect(b.y).toBeCloseTo(-1900, 6);
  });
  it('kursor tepat di titik awal tidak menghasilkan NaN', () => {
    const p = pointFromTypedLength({ x: 0, y: 0 }, { x: 0, y: 0 }, 1000);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  });
});
