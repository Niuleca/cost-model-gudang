import { describe, expect, it } from 'vitest';
import { setLayerVisible } from '../src/core/commands';
import { objectsInRect, pickObject } from '../src/core/picking';
import { buildScene } from './helpers';

// Isi adegan: lihat buildScene() di helpers.ts.
describe('pickObject', () => {
  const p = buildScene();

  it('rack menang atas area di bawahnya', () => {
    expect(pickObject(p, { x: 2000, y: 2000 }, 50)).toBe('rack-1');
  });

  it('area terpilih bila tidak ada rack di titik itu', () => {
    expect(pickObject(p, { x: 2000, y: 2900 }, 50)).toBe('area-1');
  });

  it('dinding terpilih di garis tengahnya, bukan di lantai kosong', () => {
    expect(pickObject(p, { x: 0, y: 3000 }, 50)).toBe('wall-main');
    expect(pickObject(p, { x: 6000, y: 3000 }, 50)).toBeNull();
  });

  it('kolom terpilih', () => {
    expect(pickObject(p, { x: 9000, y: 5000 }, 50)).toBe('col-1');
  });

  it('toleransi membantu memilih tepi objek', () => {
    // Rack 5.500 x 1.100 di pusat (3500, 2000): tepi kanan di x = 6250.
    expect(pickObject(p, { x: 6300, y: 2000 }, 20)).not.toBe('rack-1');
    expect(pickObject(p, { x: 6300, y: 2000 }, 100)).toBe('rack-1');
  });

  it('layer tersembunyi tidak bisa dipilih', () => {
    const hidden = setLayerVisible('storage', false).apply(p);
    expect(pickObject(hidden, { x: 2000, y: 2000 }, 50)).toBe('area-1');
  });
});

describe('objectsInRect', () => {
  const p = buildScene();

  it('window: harus berada seluruhnya di dalam kotak', () => {
    const inside = { min: { x: 0, y: 0 }, max: { x: 7000, y: 4000 } };
    expect(objectsInRect(p, inside, 'window').sort()).toEqual(['area-1', 'rack-1']);
    const partial = { min: { x: 0, y: 0 }, max: { x: 3200, y: 4000 } }; // rack menjulur sampai x = 6250
    expect(objectsInRect(p, partial, 'window')).toEqual(['area-1']);
  });

  it('crossing: cukup bersinggungan; dinding hanya bila garisnya tersentuh', () => {
    const middle = { min: { x: 7000, y: 2000 }, max: { x: 8000, y: 3000 } };
    expect(objectsInRect(p, middle, 'crossing')).toEqual([]); // lantai kosong, tidak memilih dinding
    const touchWall = { min: { x: -500, y: 2000 }, max: { x: 500, y: 3000 } };
    expect(objectsInRect(p, touchWall, 'crossing')).toEqual(['wall-main']);
    const overRack = { min: { x: 6000, y: 1900 }, max: { x: 7000, y: 2100 } };
    expect(objectsInRect(p, overRack, 'crossing')).toContain('rack-1');
  });

  it('layer tersembunyi dilewati', () => {
    const hidden = setLayerVisible('areas', false).apply(p);
    const box = { min: { x: 0, y: 0 }, max: { x: 7000, y: 4000 } };
    expect(objectsInRect(hidden, box, 'window')).toEqual(['rack-1']);
  });
});
