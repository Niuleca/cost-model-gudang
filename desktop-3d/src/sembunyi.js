// Sembunyikan & Tampilkan: daftar benda tersembunyi yang dikelompokkan menurut nama,
// supaya bisa dimunculkan satu per satu tanpa membuka semuanya.

// awalan nama yang sama dari beberapa benda, mis. "Rangka atap: rafter" + "Rangka atap: gording" -> "Rangka atap"
export function namaBersama(nama) {
  const beda = [...new Set(nama)];
  if (beda.length < 2) return beda[0] || '';
  let n = 0;
  while (n < beda[0].length && beda.every((x) => x[n] === beda[0][n])) n++;
  let awal = beda[0].slice(0, n);
  if (n < beda[0].length && /[\p{L}\p{N}]$/u.test(awal) && beda.some((x) => /^[\p{L}\p{N}]/u.test(x.slice(n)))) awal = awal.replace(/[\p{L}\p{N}]+$/u, ''); // jangan memotong kata
  awal = awal.replace(/[\s:·,(\-–+]+$/u, '');
  return awal.length >= 3 ? awal : `${beda[0]} dan lainnya`;
}

// [{ nama, ids }]: satu baris per grup (anggota kelompok yang sama) atau per jenis benda
export function daftarTersembunyi(root) {
  const peta = new Map();
  for (const i of root.instances.values()) {
    if (!i.hidden) continue;
    const kunci = i.kel ? 'k' + i.kel : 'd' + i.defId;
    if (!peta.has(kunci)) peta.set(kunci, { ids: [], nama: [] });
    const b = peta.get(kunci);
    b.ids.push(i.id);
    b.nama.push(root.defs.get(i.defId)?.name || 'Tanpa nama');
  }
  return [...peta.values()].map((b) => ({ nama: namaBersama(b.nama), ids: b.ids })).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}
