// Pembuat rak palet selektif sebagai komponen. Satuan meter; X = panjang rak, Y = kedalaman, Z = tinggi.
import { Vector3 } from 'three';
import { Model } from './model.js';

export const RACK_DEFAULTS = {
  bay: 1, // jumlah bay (ruang antar tiang) dalam satu rak
  panjangBay: 2.7, // panjang balok bersih (m)
  kedalaman: 1.1, // kedalaman rangka (m)
  tinggi: 6, // tinggi tiang (m)
  level: 4, // jumlah level balok
  paletPerBay: 2,
  lantaiDasar: true, // palet juga disimpan di lantai
  tampilkanPalet: true,
};

const TIANG = { x: 0.09, y: 0.07 }; // penampang tiang
const BALOK = { y: 0.05, z: 0.12 }; // penampang balok
const PALET = { tebal: 0.15, kedalaman: 1.2 };

export function buildRack(params) {
  const p = { ...RACK_DEFAULTS, ...params };
  const m = new Model();
  const v = (x, y, z) => new Vector3(x, y, z);
  const pitch = p.panjangBay + TIANG.x; // jarak antar rangka
  const panjang = p.bay * pitch + TIANG.x;
  const tinggiLevel = p.tinggi / (p.level + 1);
  const levels = []; // ketinggian permukaan tempat palet
  if (p.lantaiDasar) levels.push(0);
  for (let i = 1; i <= p.level; i++) levels.push(i * tinggiLevel);

  // rangka: tiang depan & belakang di setiap ujung bay
  for (let j = 0; j <= p.bay; j++) {
    const x = j * pitch;
    m.addBox(v(x, 0, 0), v(x + TIANG.x, TIANG.y, p.tinggi), 'rak-biru');
    m.addBox(v(x, p.kedalaman - TIANG.y, 0), v(x + TIANG.x, p.kedalaman, p.tinggi), 'rak-biru');
    // pengaku horizontal bawah & atas rangka
    for (const z of [0.15, p.tinggi - 0.1]) {
      m.addBox(v(x + 0.02, TIANG.y, z), v(x + TIANG.x - 0.02, p.kedalaman - TIANG.y, z + 0.05), 'rak-biru');
    }
  }
  // balok depan & belakang di setiap level
  for (let j = 0; j < p.bay; j++) {
    const x0 = j * pitch + TIANG.x;
    const x1 = x0 + p.panjangBay;
    for (let i = 1; i <= p.level; i++) {
      const z = i * tinggiLevel - BALOK.z;
      m.addBox(v(x0, 0, z), v(x1, BALOK.y, z + BALOK.z), 'rak-oranye');
      m.addBox(v(x0, p.kedalaman - BALOK.y, z), v(x1, p.kedalaman, z + BALOK.z), 'rak-oranye');
    }
    // palet & muatan
    if (p.tampilkanPalet) {
      const celah = 0.1;
      const lebar = Math.min(1.2, (p.panjangBay - celah * (p.paletPerBay + 1)) / p.paletPerBay);
      const yOff = (p.kedalaman - PALET.kedalaman) / 2;
      for (const z of levels) {
        const ruang = (z === 0 ? tinggiLevel : tinggiLevel) - BALOK.z - 0.15;
        const tinggiMuatan = Math.max(0.3, Math.min(1.5, ruang - PALET.tebal));
        for (let k = 0; k < p.paletPerBay; k++) {
          const sisa = p.panjangBay - lebar * p.paletPerBay;
          const gap = sisa / (p.paletPerBay + 1);
          const px = x0 + gap + k * (lebar + gap);
          const z0 = z === 0 ? 0.001 : z + 0.001;
          m.addBox(v(px, yOff, z0), v(px + lebar, yOff + PALET.kedalaman, z0 + PALET.tebal), 'palet-kayu');
          m.addBox(v(px + 0.03, yOff + 0.03, z0 + PALET.tebal), v(px + lebar - 0.03, yOff + PALET.kedalaman - 0.03, z0 + PALET.tebal + tinggiMuatan), 'muatan');
        }
      }
    }
  }
  const posisiPalet = p.bay * p.paletPerBay * levels.length;
  const meta = {
    jenis: 'rak',
    ...p,
    panjangTotal: +panjang.toFixed(3),
    posisiPalet,
  };
  const nama = `Rak ${fmt(panjang)}×${fmt(p.kedalaman)}×${fmt(p.tinggi)} m (${p.bay} bay, ${levels.length} tingkat)`;
  return { model: m, meta, nama };
}

function fmt(v) {
  return (Math.round(v * 100) / 100).toLocaleString('id-ID');
}
