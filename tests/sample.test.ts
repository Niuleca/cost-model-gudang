// Berkas contoh harus bisa dibaca dan angkanya harus cocok dengan hitungan manual.
// Ini sekaligus menjaga format file tetap seperti yang didokumentasikan.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats } from '../src/core/capacity';
import { parseProject, serializeProject } from '../src/core/serialization';

const text = readFileSync(new URL('../samples/contoh-gudang.gudang3d', import.meta.url), 'utf8');

describe('berkas contoh gudang', () => {
  const project = parseProject(text);

  it('terbaca dengan nama dan jumlah objek yang benar', () => {
    expect(project.name).toBe('Contoh Gudang 60x36');
    // 1 dinding + 8 kolom + 4 rack + 2 area
    expect(Object.keys(project.objects)).toHaveLength(15);
  });

  it('menghitung posisi pallet sama dengan hitungan manual', () => {
    const stats = computeStats(project);
    // 18 bay x 5 level x 2 pallet x 2 baris = 360 per blok, 4 blok = 1440
    expect(stats.palletPositions).toBe(1440);
    expect(stats.rackCount).toBe(4);
  });

  it('menghitung luas gudang 60 x 36 = 2160 m²', () => {
    const stats = computeStats(project);
    expect(stats.boundaryAreaMm2).toBe(60000 * 36000);
    expect(stats.boundaryName).toBe('Dinding gudang');
  });

  it('tidak menemukan rack yang bertumpuk atau keluar batas', () => {
    const stats = computeStats(project);
    expect(stats.warnings).toEqual([]);
  });

  it('utilisasi lantai dan tinggi masuk akal', () => {
    const stats = computeStats(project);
    // 4 blok x (18x2700+100) x 2350 mm² dibagi luas gudang.
    const perBlock = (18 * 2700 + 100) * (2 * 1100 + 150);
    expect(stats.rackFootprintMm2).toBeCloseTo(4 * perBlock, 6);
    expect(stats.floorUtilization).toBeCloseTo((4 * perBlock) / (60000 * 36000), 9);
    // 5 level x 1700 = 8500 mm dari tinggi bebas 12000 mm
    expect(stats.heightUtilization).toBeCloseTo(8500 / 12000, 9);
  });

  it('tetap sama setelah disimpan dan dibaca ulang', () => {
    const again = parseProject(serializeProject(project));
    expect(again).toEqual(project);
  });
});
