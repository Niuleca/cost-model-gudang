// Bentuk alat gambar, benda gudang, aturan, lapisan, CAD, dan penawaran (bagian tanpa antarmuka).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Vector3 } from 'three';
import { Model } from '../src/model.js';
import { busurTigaTitik, persegiMiring, sederhanakan, sapukan, rangkaiJalur } from '../src/lengkung.js';
import { buatDinding, buatAtap, buatDock, buatJalur, buatGang, buatArea, buatMezzanine } from '../src/bangunan.js';
import { periksaAturan } from '../src/aturan.js';
import { lapisanBawaan } from '../src/lapisan.js';
import { eksporCad, bacaCad, modelCad } from '../src/cad.js';
import { hitungPenawaran, simulasi, TARIF_AWAL } from '../src/penawaran.js';
import { buildRack, RACK_DEFAULTS } from '../src/rack.js';

const V = (x, y, z = 0) => new Vector3(x, y, z);
const T = (x, y, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);

function taruh(root, benda, matrix = new THREE.Matrix4()) {
  const d = root.addDefinition(benda.nama, 'component', benda.model, benda.meta);
  return root.addInstance(d, matrix);
}

test('busur tiga titik melewati titik tengah', () => {
  const p = busurTigaTitik(V(-1, 0), V(0, 1), V(1, 0), 24);
  assert.equal(p.length, 25);
  assert.ok(p.every((q) => Math.abs(q.length() - 1) < 1e-9 && q.y > -1e-9));
  assert.equal(busurTigaTitik(V(0, 0), V(1, 0), V(2, 0), 24).length, 2);
});

test('persegi miring dan garis bebas yang disederhanakan', () => {
  const [a, b, c, d] = persegiMiring(V(0, 0), V(3, 4), V(-1, 7), V(0, 0, 1));
  assert.ok(Math.abs(b.distanceTo(c) - d.distanceTo(a)) < 1e-9);
  assert.ok(Math.abs(b.clone().sub(a).dot(c.clone().sub(b))) < 1e-9);
  assert.equal(sederhanakan([V(0, 0), V(1, 0.001), V(2, 0), V(2, 2)], 0.01).length, 3);
});

test('ikuti jalur: sambungan sudut dimiter', () => {
  const profil = [V(0, -0.5, 0), V(0, 0.5, 0), V(0, 0.5, 1), V(0, -0.5, 1)];
  const cincin = sapukan(profil, [V(0, 0), V(8, 0), V(8, 6)]);
  assert.equal(cincin.length, 3);
  assert.ok(cincin[1].every((p) => Math.abs(p.x - 8 + p.y) < 1e-9)); // bidang 45 derajat
  assert.ok(cincin[2].every((p) => Math.abs(p.y - 6) < 1e-9));
  assert.deepEqual(rangkaiJalur([[1, 2], [3, 2]]).ids.length, 3);
  assert.equal(rangkaiJalur([[1, 2], [2, 3], [2, 4]]), null);
});

test('benda gudang membawa ukuran yang benar', () => {
  assert.deepEqual(buatDinding({ panjang: 10, tinggi: 8 }).meta.jenis, 'dinding');
  const atap = buatAtap({ panjang: 24, lebar: 18, talang: 9, kemiringan: 10 });
  assert.ok(Math.abs(atap.meta.bubungan - (9 + 9 * Math.tan((10 * Math.PI) / 180))) < 1e-6);
  assert.ok(atap.model.edges.size > 0 && atap.model.faces.size > 0);
  assert.equal(buatArea({ panjang: 5, lebar: 4, nama: 'STAGING' }).meta.luas, 20);
  assert.equal(buatGang([V(0, 0), V(10, 0)], { lebar: 3.3 }).meta.lebar, 3.3);
  for (const b of [buatDock({}), buatMezzanine({ panjang: 8, lebar: 6 }), buatJalur([V(0, 0), V(4, 0), V(4, 4)])]) assert.ok(b.model.faces.size > 0);
});

test('aturan: gang sempit, rak menumpuk, dan atap terlalu rendah', () => {
  const rak = buildRack({ ...RACK_DEFAULTS, bay: 4, level: 3 });
  const tinggi = (root) => periksaAturan(root).map((w) => w.jenis);
  const lebar = rak.meta.lebar ?? 1.1;
  const baik = new Model();
  taruh(baik, rak, T(0, 0));
  taruh(baik, rak, T(0, lebar + 3.4));
  assert.deepEqual(tinggi(baik), []);
  const sempit = new Model();
  taruh(sempit, rak, T(0, 0));
  taruh(sempit, rak, T(0, lebar + 2.5));
  assert.ok(periksaAturan(sempit).some((w) => /gang/i.test(w.teks)));
  // celah pilar 1 m di antara dua baris punggung-ke-punggung bukan gang
  const pilar = new Model();
  taruh(pilar, rak, T(0, 0));
  taruh(pilar, rak, T(0, lebar + 1));
  assert.deepEqual(tinggi(pilar), []);
  // tetapi baris yang tertutup di dua sisi tidak bisa dijangkau
  const jepit = new Model();
  for (const y of [0, lebar + 1, 2 * (lebar + 1)]) taruh(jepit, rak, T(0, y));
  const w = periksaAturan(jepit).filter((x) => x.jenis === 'jepit');
  assert.equal(w.length, 1);
  assert.equal(w[0].ids.length, 1);
  // lorong pintu darurat (sempit dan rendah) tidak dianggap underpass forklift
  const darurat = new Model();
  taruh(darurat, buildRack({ ...RACK_DEFAULTS, bay: 1, level: 5, underpass: '1', tinggiUnderpass: 2.55 }));
  assert.ok(!tinggi(darurat).includes('under'));
  const rendahLorong = new Model();
  taruh(rendahLorong, buildRack({ ...RACK_DEFAULTS, bay: 1, level: 5, panjangBay: 3.5, paletPerBay: 3, underpass: '1', tinggiUnderpass: 2.55 }));
  assert.ok(tinggi(rendahLorong).includes('under'));
  const tumpuk = new Model();
  taruh(tumpuk, rak, T(0, 0));
  taruh(tumpuk, rak, T(1, 0.2));
  assert.ok(periksaAturan(tumpuk).length > 0);
  const rendah = new Model();
  taruh(rendah, rak, T(1, 1));
  taruh(rendah, buatAtap({ panjang: 30, lebar: 12, talang: 6, kemiringan: 5 }));
  assert.ok(periksaAturan(rendah).some((w) => /atap/i.test(w.teks)));
});

test('lapisan bawaan mengikuti jenis benda dan ikut tersimpan', () => {
  assert.equal(lapisanBawaan({ jenis: 'rak' }), 'rak');
  assert.equal(lapisanBawaan({ jenis: 'atap' }), 'bangunan');
  assert.equal(lapisanBawaan({ jenis: 'gang' }), 'area');
  assert.equal(lapisanBawaan(undefined), 'umum');
  const root = new Model();
  const id = taruh(root, buatDinding({ panjang: 3, tinggi: 2 }));
  root.instances.get(id).lapis = 'l1';
  const lagi = new Model();
  lagi.fromJSON(JSON.parse(JSON.stringify(root.toJSON())));
  assert.equal(lagi.instances.get(id).lapis, 'l1');
});

test('DWG dan DXF: ekspor lalu impor menghasilkan ukuran yang sama', () => {
  const root = new Model();
  taruh(root, buatDinding({ panjang: 12, tinggi: 4, tebal: 0.2 }), T(2, 3));
  taruh(root, buatDinding({ panjang: 6, tinggi: 4, tebal: 0.2 }), T(2, 3).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)));
  for (const f of ['dwg', 'dxf']) {
    const { data, jumlah } = eksporCad(root, f);
    assert.ok(jumlah > 0);
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
    const h = bacaCad(`uji.${f}`, bytes);
    assert.equal(h.skala, 1);
    const k = h.kotak;
    assert.ok(Math.abs(k.x1 - k.x0 - 12.1) < 0.01, `${f} lebar ${k.x1 - k.x0}`);
    assert.ok(Math.abs(k.y1 - k.y0 - 6.1) < 0.01, `${f} dalam ${k.y1 - k.y0}`);
    const m = modelCad(h, h.skala, true);
    assert.ok(m.edges.size >= 8);
    assert.ok([...m.verts.values()].every((v) => v.p.z === 0));
  }
  const kosong = eksporCad(root, 'dwg', { tampak: () => false });
  assert.equal(bacaCad('a.dwg', new Uint8Array(kosong.data)).ruas.length, 0);
});

test('penawaran dan simulasi', () => {
  const h = hitungPenawaran({ ...TARIF_AWAL, pp: 100, simpan: 1000, masuk: 10, volMasuk: 500, ppn: 11, bulan: 12 });
  assert.equal(Math.round(h.total), Math.round((100 * 1000 + 500 * 10) * 1.11));
  assert.equal(Math.round(h.kontrak), Math.round(h.total * 12));
  const s = simulasi({ jarak: 40, tinggi: 3 }, { masuk: 200, keluar: 200 });
  assert.ok(s.ppJam > 5 && s.ppJam < 60);
  assert.equal(s.reach, Math.ceil(s.palet / (s.ppJam * 8 * 1)));
});
