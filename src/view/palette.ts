// Satu sumber warna untuk tampilan 2D/3D dan antarmuka, supaya gambar dan panel sewarna.
// Panel antarmuka gelap; area gambar terang (langit di atas, tanah abu-abu di bawah)
// supaya terasa seperti berdiri di halaman gudang.

export const COLOR = {
  // Antarmuka
  bg: '#11161d',
  panel: '#161c25',
  panelAlt: '#1b222d',
  border: '#263040',
  borderStrong: '#36425a',
  text: '#e6ebf2',
  muted: '#8b97a8',
  accent: '#4da3ff',
  accentDim: '#2b5f96',
  ok: '#4cc38a',
  warn: '#e3b341',
  error: '#f0756a',

  // Area gambar
  skyTop: '#5f9fd8',
  skyHorizon: '#dbe8f3',
  ground: '#b3b8bc',
  bgView: '#b3b8bc',
  grid: '#8e969d',
  gridMajor: '#6f7880',
  axisX: '#a8463c',
  axisY: '#3f7d55',

  // Objek
  floor: '#c9ccce',
  wall: '#eef1f4',
  wall2d: '#6b7682',
  column: '#7d8795',
  rackFrame: '#2f5f96',
  rackBeam: '#4178ad',
  pallet: '#bd8747',
  selection: '#ff3b1f',
  ghost: '#1f6fd0',
} as const;

export const AREA_COLOR = {
  receiving: '#2e8a5f',
  shipping: '#c07c1e',
  staging: '#3a74ad',
  general: '#6b7682',
} as const;

/** Mengubah '#rrggbb' jadi angka 0xrrggbb untuk Three.js. */
export const hex = (c: string): number => Number.parseInt(c.slice(1), 16);
