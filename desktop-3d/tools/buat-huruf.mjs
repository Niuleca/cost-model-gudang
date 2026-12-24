// Membuat src/data/huruf.js dari huruf Droid Sans Bold (Apache 2.0) milik paket three.
// Jalankan: node tools/buat-huruf.mjs
import fs from 'node:fs';
const f = JSON.parse(fs.readFileSync(new URL('../node_modules/three/examples/fonts/droid/droid_sans_bold.typeface.json', import.meta.url)));
const pakai = (c) => (c >= ' ' && c <= '~') || (c >= '\u00a1' && c <= '\u00ff') || '–—‘’“”•…≤≥≈−€™'.includes(c);
const glyphs = Object.fromEntries(Object.entries(f.glyphs).filter(([c]) => c.length === 1 && pakai(c)).map(([c, g]) => [c, { ha: g.ha, o: g.o || '' }]));
const isi = { glyphs, resolution: f.resolution, boundingBox: f.boundingBox, underlineThickness: f.underlineThickness, familyName: f.familyName };
fs.writeFileSync(new URL('../src/data/huruf.js', import.meta.url), `// Dibuat oleh tools/buat-huruf.mjs dari Droid Sans Bold (c) 2008 The Android Open Source Project, Apache License 2.0\nexport default ${JSON.stringify(isi)};\n`);
console.log(Object.keys(glyphs).length, 'huruf');
