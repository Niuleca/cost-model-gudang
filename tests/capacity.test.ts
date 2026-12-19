import { describe, expect, it } from 'vitest';
import { computeStats, findBoundary, rackPositions } from '../src/core/capacity';
import { createArea, createRack, rackGeometry } from '../src/core/model';
import { rackParams, rectWall, withObjects } from './helpers';

describe('rackPositions', () => {
  it('10 bay x 5 level x 2 pallet, satu baris (SPR 0,5) = 100 posisi', () => {
    expect(rackPositions(rackParams(10, { levels: 5, palletsPerBayLevel: 2, spr: 0.5 }))).toBe(100);
  });
  it('SPR 1 (sepasang back-to-back) menggandakan posisi', () => {
    expect(rackPositions(rackParams(10, { levels: 5, palletsPerBayLevel: 2, spr: 1 }))).toBe(200);
  });
});

describe('rackGeometry', () => {
  it('satu baris', () => {
    const g = rackGeometry(rackParams(10, { spr: 0.5 }));
    expect(g.rows).toBe(1);
    expect(g.length).toBe(10 * 2700 + 100);
    expect(g.totalDepth).toBe(1100);
    expect(g.height).toBe(5 * 1700);
    expect(g.rowCenters).toEqual([0]);
  });
  it('sepasang baris punya celah di tengah', () => {
    const g = rackGeometry(rackParams(10, { spr: 1 }));
    expect(g.rows).toBe(2);
    expect(g.totalDepth).toBe(2 * 1100 + 150);
    expect(g.rowCenters[0]).toBeCloseTo(-(1100 + 150) / 2, 9);
    expect(g.rowCenters[1]).toBeCloseTo((1100 + 150) / 2, 9);
  });
});

describe('computeStats', () => {
  const center = { x: 25000, y: 15000 };

  it('gudang 50 x 30 m dengan satu rack', () => {
    const p = withObjects(
      rectWall(50000, 30000),
      createRack(center, { name: 'R1', id: 'r1', params: rackParams(10) }),
    );
    const s = computeStats(p);
    expect(s.boundaryAreaMm2).toBe(1.5e9);
    expect(s.rackCount).toBe(1);
    expect(s.palletPositions).toBe(200);
    expect(s.rackFootprintMm2).toBe(27100 * 2350);
    expect(s.floorUtilization).toBeCloseTo((27100 * 2350) / 1.5e9, 9);
    expect(s.maxRackHeight).toBe(8500);
    expect(s.heightUtilization).toBeCloseTo(0.85, 9);
    expect(s.warnings).toEqual([]);
  });

  it('mendeteksi rack di luar batas gudang', () => {
    const p = withObjects(
      rectWall(50000, 30000),
      createRack({ x: -5000, y: 0 }, { name: 'R1', id: 'r1', params: rackParams(2) }),
    );
    const w = computeStats(p).warnings;
    expect(w.map((x) => x.kind)).toEqual(['outside']);
    expect(w[0]!.ids).toEqual(['r1']);
  });

  it('mendeteksi rack bertumpuk, tetapi rack yang hanya bersentuhan aman', () => {
    const params = rackParams(10, { spr: 0.5 });
    const width = rackGeometry(params).length;
    const a = createRack({ x: 0, y: 0 }, { name: 'A', id: 'a', params });
    const touching = createRack({ x: width, y: 0 }, { name: 'B', id: 'b', params });
    const overlapping = createRack({ x: width - 500, y: 0 }, { name: 'C', id: 'c', params });

    expect(computeStats(withObjects(a, touching)).warnings.map((x) => x.kind)).toEqual(['noBoundary']);
    const s = computeStats(withObjects(a, overlapping));
    const overlap = s.warnings.find((x) => x.kind === 'overlap');
    expect(overlap?.ids.sort()).toEqual(['a', 'c']);
    expect(overlap?.message).toContain('1 pasang');
  });

  it('rack yang diputar 90 derajat dihitung dengan bentuk miringnya', () => {
    const params = rackParams(10, { spr: 0.5 }); // 27.100 x 1.100
    const a = createRack({ x: 0, y: 0 }, { name: 'A', id: 'a', params, rotation: 90 });
    // Rack B berjarak 5 m di sumbu x dari A: tidak bertumpuk kalau A tegak (lebar 1.100), bertumpuk kalau datar.
    const flat = createRack({ x: 5000, y: 0 }, { name: 'B', id: 'b', params });
    const s = computeStats(withObjects(a, flat));
    expect(s.warnings.some((x) => x.kind === 'overlap')).toBe(true);
    const far = createRack({ x: 5000, y: 20000 }, { name: 'B', id: 'b', params });
    expect(computeStats(withObjects(a, far)).warnings.some((x) => x.kind === 'overlap')).toBe(false);
  });

  it('peringatan tinggi rack melebihi tinggi bebas', () => {
    const p = withObjects(
      rectWall(50000, 30000),
      createRack(center, { name: 'R1', id: 'r1', params: rackParams(2, { levels: 7 }) }),
    );
    const w = computeStats(p).warnings;
    expect(w.map((x) => x.kind)).toEqual(['height']);
  });

  it('rack tanpa dinding tertutup memberi peringatan noBoundary', () => {
    const p = withObjects(createRack(center, { name: 'R1', id: 'r1', params: rackParams(2) }));
    const s = computeStats(p);
    expect(s.floorUtilization).toBeNull();
    expect(s.warnings.map((x) => x.kind)).toEqual(['noBoundary']);
  });

  it('proyek kosong tidak menghasilkan peringatan', () => {
    const s = computeStats(withObjects());
    expect(s.rackCount).toBe(0);
    expect(s.palletPositions).toBe(0);
    expect(s.heightUtilization).toBeNull();
    expect(s.warnings).toEqual([]);
  });

  it('luas area per jenis', () => {
    const p = withObjects(
      createArea({ x: 0, y: 0 }, 4000, 3000, { name: 'In', kind: 'receiving', id: 'a1' }),
      createArea({ x: 9000, y: 0 }, 2000, 2000, { name: 'Out', kind: 'shipping', id: 'a2' }),
    );
    const s = computeStats(p);
    expect(s.areaCount).toBe(2);
    expect(s.areaMm2).toBe(16_000_000);
    expect(s.areaByKind.receiving).toBe(12_000_000);
    expect(s.areaByKind.shipping).toBe(4_000_000);
    expect(s.areaByKind.staging).toBe(0);
  });

  it('findBoundary memilih dinding tertutup terbesar', () => {
    const p = withObjects(rectWall(1000, 1000, 'kecil'), rectWall(50000, 30000, 'besar'));
    expect(findBoundary(p)?.id).toBe('besar');
  });
});
