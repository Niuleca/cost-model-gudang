// Menggambar peta rak di atas potongan denah, supaya gambar di Excel sama persis dengan peta angkanya:
// tiap bay berwarna dan bernomor sama, nomor baris & bay sama, underpass ditandai, dan sisi depan/belakang tertulis.
// Koordinat: Y ke atas = belakang. putar = denah diputar 90° (atas = X besar, kiri = Y besar), sama dengan peta baris sejajar X.
export const WARNA_UP = '#B45309';
const NAVY = '#0E2841';
const HURUF = '"Segoe UI", Arial, sans-serif';

// garis underpass yang dipakai bersama: [{c, pitch}] untuk bay underpass yang segaris di sedikitnya separuh baris
export function garisUnderpass(a) {
  const grup = [];
  for (const p of a.posisi) {
    for (const b of p.bay) {
      if (!b.up) continue;
      const g = grup.find((x) => Math.abs(x.c - b.c) < b.pitch * 0.4);
      if (g) g.n++;
      else grup.push({ c: b.c, pitch: b.pitch, n: 1 });
    }
  }
  return grup.filter((g) => g.n >= a.posisi.length / 2);
}

// foto: { canvas } hasil viewer.snapshotPlan; kotak: daerah denah yang difoto (m); area: hasil dataMapping().area
// isi 'pp' = jumlah PP per bay, 'rak' = nomor rak (rak: [{x0,y0,x1,y1,no}])
export function gambarPeta(foto, kotak, area, { isi = 'pp', rak = [], putar = false } = {}) {
  const lx = kotak.x1 - kotak.x0;
  const ly = kotak.y1 - kotak.y0;
  const W = putar ? ly : lx;
  const H = putar ? lx : ly;
  const u = Math.max(W, H) / 100;
  const S = Math.min(3200 / Math.max(W, H), Math.max(24, foto.canvas.width / lx));
  const tepi = { atas: 5.6 * u, kiri: isi === 'pp' ? 4 * u : 3.2 * u, kanan: 4 * u, bawah: 3.4 * u };
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.round((W + tepi.kiri + tepi.kanan) * S);
  kanvas.height = Math.round((H + tepi.atas + tepi.bawah) * S);
  const g = kanvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, kanvas.width, kanvas.height);
  const ox = tepi.kiri * S;
  const oy = tepi.atas * S;
  const px = (x, y) => (putar ? [ox + (kotak.y1 - y) * S, oy + (kotak.x1 - x) * S] : [ox + (x - kotak.x0) * S, oy + (kotak.y1 - y) * S]);
  g.save();
  g.imageSmoothingQuality = 'high';
  if (putar) {
    g.translate(ox, oy + H * S);
    g.rotate(-Math.PI / 2);
    g.drawImage(foto.canvas, 0, 0, lx * S, ly * S);
  } else g.drawImage(foto.canvas, ox, oy, lx * S, ly * S);
  g.restore();

  const persegi = (x0, y0, x1, y1) => {
    const a = px(x0, y0);
    const b = px(x1, y1);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const pas = (t, lebar, tinggi, tebal = 700) => {
    let s = Math.max(4, tinggi);
    g.font = `${tebal} ${s}px ${HURUF}`;
    const w = g.measureText(t).width;
    if (w > lebar) {
      s *= lebar / w;
      g.font = `${tebal} ${s}px ${HURUF}`;
    }
    return s;
  };
  const tulis = (t, x, y, miring = 0) => {
    g.save();
    g.translate(x, y);
    if (miring) g.rotate(miring);
    g.fillText(t, 0, 0);
    g.restore();
  };

  // --- bay
  for (const a of area) {
    const Y = a.arah === 'Y';
    const tipe = new Map(a.tipe.map((t) => [t.key, t]));
    for (const p of a.posisi) {
      for (const b of p.bay) {
        const t = tipe.get(b.key);
        const [x, y, w, h] = Y ? persegi(p.t0, b.c - b.pitch / 2, p.t1, b.c + b.pitch / 2) : persegi(b.c - b.pitch / 2, p.t0, b.c + b.pitch / 2, p.t1);
        g.fillStyle = '#' + t.warna.slice(2);
        g.fillRect(x, y, w, h);
        g.strokeStyle = isi === 'pp' ? NAVY : 'rgba(14,40,65,0.35)';
        g.lineWidth = Math.max(1, S * 0.05);
        g.strokeRect(x, y, w, h);
        if (isi !== 'pp') continue;
        const teks = String(t.palet * t.level);
        g.fillStyle = b.up ? WARNA_UP : NAVY;
        pas(teks, w * 0.86, Math.min(h * 0.6, S * 1.1));
        tulis(teks, x + w / 2, y + h / 2);
      }
    }
  }
  for (const r of rak) {
    const [x, y, w, h] = persegi(r.x0, r.y0, r.x1, r.y1);
    g.strokeStyle = NAVY;
    g.lineWidth = Math.max(1.5, S * 0.09);
    g.strokeRect(x, y, w, h);
    const tegak = h > w;
    g.fillStyle = NAVY;
    pas(String(r.no), Math.max(w, h) * 0.86, Math.min(w, h) * 0.86);
    tulis(String(r.no), x + w / 2, y + h / 2, tegak ? -Math.PI / 2 : 0);
  }

  // --- nomor baris, nomor bay, underpass
  const sudah = [];
  for (const a of area) {
    const Y = a.arah === 'Y';
    const datar = Y || putar; // baris rak berjejer ke samping di gambar
    const tengah = a.posisi.map((p) => (p.t0 + p.t1) / 2);
    const jarak = Math.min(...tengah.slice(1).map((t, i) => Math.abs(t - tengah[i])), 3 * u);
    g.fillStyle = NAVY;
    a.posisi.forEach((p, i) => {
      const [x, y] = Y ? px(tengah[i], kotak.y1) : px(kotak.x0, tengah[i]);
      if (datar) {
        pas(String(a.posisi.length), jarak * S * 0.94, 1.7 * u * S);
        tulis(String(i + 1), x, oy - 1.3 * u * S);
      } else {
        pas(String(a.posisi.length), 2.4 * u * S, Math.min(1.7 * u, jarak * 0.94) * S);
        tulis(String(i + 1), ox - 1.6 * u * S, y);
      }
    });
    if (isi === 'pp') {
      const n = a.garisC.filter((c) => c !== null).length;
      let j = n;
      g.fillStyle = '#6B7280';
      for (const c of a.garisC) {
        if (c === null) continue;
        const [, y] = Y ? px(0, c) : px(c, 0);
        pas(String(n), 2 * u * S, Math.min(1.5 * u, a.pitch * 0.8) * S, 600);
        tulis(String(j--), ox - 1.4 * u * S, y);
      }
    }
    for (const up of garisUnderpass(a)) {
      const t0 = Math.min(...a.posisi.map((p) => p.t0));
      const t1 = Math.max(...a.posisi.map((p) => p.t1));
      const [x, y, w, h] = Y ? persegi(t0, up.c - up.pitch / 2, t1, up.c + up.pitch / 2) : persegi(up.c - up.pitch / 2, t0, up.c + up.pitch / 2, t1);
      g.strokeStyle = WARNA_UP;
      g.lineWidth = Math.max(2, 0.22 * u * S);
      g.strokeRect(x, y, w, h);
      if (!datar || sudah.some((c) => Math.abs(c - up.c) < up.pitch / 2)) continue;
      sudah.push(up.c);
      g.fillStyle = WARNA_UP;
      pas('UNDERPASS', 15 * u * S, 2 * u * S);
      tulis('UNDERPASS', ox + W * S + 2 * u * S, y + h / 2, -Math.PI / 2);
    }
  }
  g.fillStyle = NAVY;
  g.font = `700 ${2.2 * u * S}px ${HURUF}`;
  tulis(putar ? 'KANAN' : 'BELAKANG', ox + (W * S) / 2, oy - 4 * u * S);
  tulis(putar ? 'KIRI' : 'DEPAN', ox + (W * S) / 2, oy + (H + 1.8 * u) * S);
  return { dataUrl: kanvas.toDataURL('image/png'), width: kanvas.width, height: kanvas.height };
}
