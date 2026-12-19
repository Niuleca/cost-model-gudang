import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from '../src/core/model';
import { FILE_FORMAT, ProjectFileError, parseProject, serializeProject } from '../src/core/serialization';
import { buildScene } from './helpers';

function fileWith(project: unknown, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ format: FILE_FORMAT, schemaVersion: SCHEMA_VERSION, project, ...extra });
}

describe('serialisasi proyek', () => {
  it('simpan lalu buka menghasilkan data yang sama persis', () => {
    const p = buildScene();
    const again = parseProject(serializeProject(p));
    expect(again).toEqual(p);
  });

  it('menolak teks yang bukan JSON', () => {
    expect(() => parseProject('bukan json')).toThrow(ProjectFileError);
  });

  it('menolak file yang bukan proyek Gudang3D', () => {
    expect(() => parseProject('{"hello":1}')).toThrow(/bukan file proyek/);
    expect(() => parseProject('[]')).toThrow(/bukan file proyek/);
  });

  it('menolak file dari versi aplikasi yang lebih baru', () => {
    const text = fileWith({}, { schemaVersion: SCHEMA_VERSION + 1 });
    expect(() => parseProject(text)).toThrow(/lebih baru/);
  });

  it('menolak versi skema yang tidak valid', () => {
    expect(() => parseProject(fileWith({}, { schemaVersion: 'x' }))).toThrow(/Versi skema/);
    expect(() => parseProject(fileWith({}, { schemaVersion: 0 }))).toThrow(/Versi skema/);
  });

  it('menolak objek bertipe tidak dikenal dan menyebut id-nya', () => {
    const text = fileWith({ objects: { x1: { type: 'ufo' } }, order: ['x1'] });
    expect(() => parseProject(text)).toThrow(/x1.*tidak dikenal/);
  });

  it('menolak angka rusak pada objek', () => {
    const text = fileWith({
      objects: { c1: { type: 'column', position: { x: 'abc', y: 0 } } },
      order: ['c1'],
    });
    expect(() => parseProject(text)).toThrow(/c1.*angka/);
  });

  it('dinding dengan satu titik ditolak', () => {
    const text = fileWith({ objects: { w: { type: 'wall', points: [{ x: 0, y: 0 }] } }, order: ['w'] });
    expect(() => parseProject(text)).toThrow(/minimal 2 titik/);
  });

  it('field yang hilang memakai nilai bawaan, parameter di luar rentang dibatasi', () => {
    const text = fileWith({
      name: '  Uji  ',
      objects: { r1: { type: 'rack', position: { x: 1, y: 2 }, params: { bays: 9999 } } },
      order: ['r1'],
    });
    const p = parseProject(text);
    expect(p.name).toBe('Uji');
    const r = p.objects['r1']!;
    expect(r.type === 'rack' && r.params.bays).toBe(500);
    expect(r.type === 'rack' && r.params.levels).toBe(5);
    expect(p.layers.storage.visible).toBe(true);
    expect(p.settings.gridSize).toBe(100);
  });

  it('objek yang tidak tercantum di order tetap dibaca', () => {
    const text = fileWith({
      objects: { c1: { type: 'column', position: { x: 0, y: 0 } } },
      order: [],
    });
    expect(parseProject(text).order).toEqual(['c1']);
  });

  it('layer tersembunyi tersimpan', () => {
    const p = buildScene();
    const hidden = { ...p, layers: { ...p.layers, areas: { ...p.layers.areas, visible: false } } };
    expect(parseProject(serializeProject(hidden)).layers.areas.visible).toBe(false);
  });
});
