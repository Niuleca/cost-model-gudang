import { describe, expect, it } from 'vitest';
import {
  addObjects,
  moveObjects,
  removeObjects,
  replaceObject,
  rotateObjects,
  setLayerVisible,
  updateSettings,
} from '../src/core/commands';
import { createProject, createRack, createWall } from '../src/core/model';
import { sanitizeRackParams } from '../src/core/sanitize';
import { HISTORY_LIMIT, ProjectStore } from '../src/core/store';

const rack = (id: string, x = 0, y = 0) => createRack({ x, y }, { name: id, id });

describe('command dan riwayat', () => {
  it('tambah lalu undo dan redo', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    expect(Object.keys(s.getState().project.objects)).toEqual(['r1']);
    expect(s.undo()).toBe(true);
    expect(Object.keys(s.getState().project.objects)).toEqual([]);
    expect(s.redo()).toBe(true);
    expect(Object.keys(s.getState().project.objects)).toEqual(['r1']);
  });

  it('100 langkah mundur lalu maju mengembalikan data yang sama persis', () => {
    const s = new ProjectStore();
    const initial = s.getState().project;
    for (let i = 0; i < 100; i++) s.dispatch(addObjects([rack(`r${i}`, i * 100, 0)]));
    const final = s.getState().project;
    expect(Object.keys(final.objects)).toHaveLength(100);
    for (let i = 0; i < 100; i++) expect(s.undo()).toBe(true);
    expect(s.getState().project).toBe(initial);
    expect(s.undo()).toBe(false);
    for (let i = 0; i < 100; i++) expect(s.redo()).toBe(true);
    expect(s.getState().project).toBe(final);
  });

  it('perintah tanpa perubahan tidak masuk riwayat', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    const done = s.dispatch(moveObjects(['r1'], { x: 0, y: 0 }));
    expect(done).toBe(false);
    expect(s.getState().undoLabel).toBe('Tambah rack');
    expect(s.dispatch(removeObjects(['tidak-ada']))).toBe(false);
  });

  it('perintah baru menghapus riwayat redo', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    s.undo();
    expect(s.getState().canRedo).toBe(true);
    s.dispatch(addObjects([rack('r2')]));
    expect(s.getState().canRedo).toBe(false);
  });

  it('riwayat dibatasi', () => {
    const s = new ProjectStore();
    for (let i = 0; i < HISTORY_LIMIT + 50; i++) s.dispatch(addObjects([rack(`r${i}`)]));
    let undone = 0;
    while (s.undo()) undone++;
    expect(undone).toBe(HISTORY_LIMIT);
  });

  it('penanda dirty mengikuti titik tersimpan', () => {
    const s = new ProjectStore();
    expect(s.getState().dirty).toBe(false);
    s.dispatch(addObjects([rack('r1')]));
    expect(s.getState().dirty).toBe(true);
    s.markSaved('/tmp/a.gudang3d');
    expect(s.getState().dirty).toBe(false);
    expect(s.getState().filePath).toBe('/tmp/a.gudang3d');
    s.undo();
    expect(s.getState().dirty).toBe(true);
    s.redo();
    expect(s.getState().dirty).toBe(false);
  });

  it('seleksi dibersihkan ketika objek dihapus', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1'), rack('r2')]));
    s.select(['r1', 'r2']);
    s.dispatch(removeObjects(['r1']));
    expect(s.getState().selection).toEqual(['r2']);
    s.undo();
    expect(s.getState().selection).toEqual(['r2']);
  });

  it('pratinjau tidak masuk riwayat dan dibersihkan saat dispatch', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    const moved = moveObjects(['r1'], { x: 500, y: 0 }).apply(s.getState().project);
    s.setPreview(moved);
    expect(s.display).toBe(moved);
    expect(s.getState().canUndo).toBe(true);
    expect(s.getState().project.objects['r1']).toMatchObject({ position: { x: 0, y: 0 } });
    s.dispatch(moveObjects(['r1'], { x: 500, y: 0 }));
    expect(s.getState().preview).toBeNull();
    expect(s.getState().project.objects['r1']).toMatchObject({ position: { x: 500, y: 0 } });
  });

  it('load mengosongkan riwayat dan menandai tersimpan', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    s.load(createProject('Lain'), '/x.gudang3d');
    expect(s.getState().canUndo).toBe(false);
    expect(s.getState().dirty).toBe(false);
    expect(s.getState().project.name).toBe('Lain');
  });

  it('subscribe dipanggil pada setiap perubahan', () => {
    const s = new ProjectStore();
    let n = 0;
    const off = s.subscribe(() => n++);
    s.dispatch(addObjects([rack('r1')]));
    s.undo();
    off();
    s.redo();
    expect(n).toBe(2);
  });
});

describe('command objek', () => {
  it('memindahkan dinding menggeser semua titiknya', () => {
    const s = new ProjectStore();
    const w = createWall(
      [
        { x: 0, y: 0 },
        { x: 1000, y: 0 },
      ],
      false,
      { name: 'W', id: 'w1' },
    );
    s.dispatch(addObjects([w]));
    s.dispatch(moveObjects(['w1'], { x: 100, y: -50 }));
    const moved = s.getState().project.objects['w1'];
    expect(moved?.type === 'wall' && moved.points).toEqual([
      { x: 100, y: -50 },
      { x: 1100, y: -50 },
    ]);
  });

  it('memutar rack 90 derajat dan sudut dinormalkan', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    s.dispatch(rotateObjects(['r1'], 90));
    expect(s.getState().project.objects['r1']).toMatchObject({ rotation: 90 });
    s.dispatch(rotateObjects(['r1'], 90));
    s.dispatch(rotateObjects(['r1'], 90));
    s.dispatch(rotateObjects(['r1'], 90));
    expect(s.getState().project.objects['r1']).toMatchObject({ rotation: 0 });
  });

  it('replaceObject menolak perubahan tipe atau id', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    const other = createWall(
      [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      false,
      { name: 'W', id: 'r1' },
    );
    expect(s.dispatch(replaceObject('r1', other))).toBe(false);
  });

  it('parameter rack dibatasi ke rentang wajar', () => {
    const s = new ProjectStore();
    const r = rack('r1');
    s.dispatch(addObjects([r]));
    s.dispatch(replaceObject('r1', { ...r, params: { ...r.params, bays: 0, levels: 99, depth: -5 } }));
    const p = (s.getState().project.objects['r1'] as typeof r).params;
    expect(p.bays).toBe(1);
    expect(p.levels).toBe(20);
    expect(p.depth).toBe(300);
  });

  it('sanitizeRackParams: NaN pakai bawaan, spr dibulatkan ke 0,5 atau 1', () => {
    expect(sanitizeRackParams({ bays: Number.NaN }).bays).toBe(10);
    expect(sanitizeRackParams({ spr: 0.3 as 0.5 }).spr).toBe(0.5);
    expect(sanitizeRackParams({ spr: 0.9 as 1 }).spr).toBe(1);
    expect(sanitizeRackParams({ bays: 3.6 }).bays).toBe(4);
  });

  it('layer dan pengaturan', () => {
    const s = new ProjectStore();
    s.dispatch(setLayerVisible('storage', false));
    expect(s.getState().project.layers.storage.visible).toBe(false);
    expect(s.dispatch(setLayerVisible('storage', false))).toBe(false);
    s.dispatch(updateSettings({ gridSize: 5 }));
    expect(s.getState().project.settings.gridSize).toBe(10); // batas minimum
    expect(s.dispatch(updateSettings({ gridSize: 10 }))).toBe(false);
  });

  it('menambah objek dengan id yang sudah ada diabaikan', () => {
    const s = new ProjectStore();
    s.dispatch(addObjects([rack('r1')]));
    expect(s.dispatch(addObjects([rack('r1', 5, 5)]))).toBe(false);
  });
});
