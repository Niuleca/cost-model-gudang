import { describe, expect, it } from 'vitest';
import { formatAreaM2, formatLength, parseLength } from '../src/core/units';

describe('parseLength', () => {
  it('angka tanpa satuan = milimeter', () => {
    expect(parseLength('1200')).toBe(1200);
    expect(parseLength(' 850 ')).toBe(850);
  });
  it('satuan m, cm, mm; koma dan titik sama-sama desimal', () => {
    expect(parseLength('5m')).toBe(5000);
    expect(parseLength('1,2m')).toBe(1200);
    expect(parseLength('1.2 m')).toBe(1200);
    expect(parseLength('120 cm')).toBe(1200);
    expect(parseLength('75mm')).toBe(75);
    expect(parseLength('2.7M')).toBe(2700);
  });
  it('menolak masukan tidak valid', () => {
    expect(parseLength('')).toBeNull();
    expect(parseLength('abc')).toBeNull();
    expect(parseLength('5 km')).toBeNull();
    expect(parseLength('1,2,3')).toBeNull();
  });
  it('bisa negatif (pemanggil yang membatasi)', () => {
    expect(parseLength('-3m')).toBe(-3000);
  });
});

describe('format', () => {
  it('formatLength', () => {
    expect(formatLength(850)).toBe('850 mm');
    expect(formatLength(12500)).toBe('12,5 m');
    expect(formatLength(1000)).toBe('1 m');
  });
  it('formatAreaM2', () => {
    expect(formatAreaM2(1_500_000_000)).toMatch(/^1\.500 m²$/);
  });
});
