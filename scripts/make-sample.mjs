// Membuat berkas contoh .gudang3d: gudang 60 x 36 m dengan selective racking.
// JSON ditulis apa adanya sesuai format file, jadi skrip ini sekaligus menguji
// bahwa format yang didokumentasikan memang bisa dibaca aplikasi.
import { writeFileSync } from 'node:fs';

const objects = {};
const order = [];
const add = (id, obj) => {
  objects[id] = obj;
  order.push(id);
};

const W = 60000;
const D = 36000;

add('wall-boundary', {
  type: 'wall',
  name: 'Dinding gudang',
  points: [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: D },
    { x: 0, y: D },
  ],
  closed: true,
  thickness: 200,
  height: 12000,
});

// Kolom di jalur bebas, bukan di dalam rack.
let c = 1;
for (const y of [9000, 33500]) {
  for (const x of [12000, 24000, 36000, 48000]) {
    add(`column-${c}`, { type: 'column', name: `Kolom ${c}`, position: { x, y }, size: 400, height: 12000 });
    c++;
  }
}

// Empat blok rack: 18 bay, 5 level, 2 pallet per bay-level, dua baris (SPR 1).
// Jarak antar blok 5550 mm = kedalaman blok 2350 + lorong 3200.
const rackParams = {
  bays: 18,
  levels: 5,
  beamLength: 2700,
  depth: 1100,
  levelHeight: 1700,
  palletsPerBayLevel: 2,
  spr: 1,
  uprightWidth: 100,
  rowGap: 150,
};
[12000, 17550, 23100, 28650].forEach((y, i) => {
  add(`rack-${i + 1}`, {
    type: 'rack',
    name: `Rack blok ${String.fromCharCode(65 + i)}`,
    position: { x: 30000, y },
    rotation: 0,
    params: rackParams,
  });
});

add('area-in', {
  type: 'area',
  name: 'Staging inbound',
  position: { x: 12000, y: 5000 },
  width: 14000,
  depth: 7000,
  rotation: 0,
  kind: 'receiving',
});
add('area-out', {
  type: 'area',
  name: 'Staging outbound',
  position: { x: 45000, y: 5000 },
  width: 14000,
  depth: 7000,
  rotation: 0,
  kind: 'shipping',
});

const file = {
  format: 'gudang3d',
  schemaVersion: 1,
  app: 'Gudang3D 0.1.0 (contoh)',
  savedAt: new Date().toISOString(),
  project: {
    schemaVersion: 1,
    name: 'Contoh Gudang 60x36',
    units: 'mm',
    settings: {
      gridSize: 100,
      clearHeight: 12000,
      pallet: { length: 1200, width: 1000, baseHeight: 150, loadHeight: 1200 },
    },
    layers: {
      building: { name: 'Bangunan', visible: true },
      storage: { name: 'Rack', visible: true },
      areas: { name: 'Area', visible: true },
      model: { name: 'Bentuk', visible: true },
    },
    objects,
    order,
  },
};

const out = process.argv[2] ?? 'contoh-gudang.gudang3d';
writeFileSync(out, JSON.stringify(file, null, 1));

const pp = rackParams.bays * rackParams.levels * rackParams.palletsPerBayLevel * 2 * 4;
console.log(`${out} dibuat. Harapan: ${pp} posisi pallet, luas ${(W * D) / 1e6} m².`);
