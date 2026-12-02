// Ganti nama range (mis. =LuasM2) di rumus sel menjadi alamat sel sebenarnya (mis. ='Warehouse Planning'!$B$45)
// supaya pengguna Excel bisa menelusuri asal angka langsung dari rumus. Nama tetap terdaftar (Name Manager),
// droplist (Data Validation) tetap memakai nama.
import type ExcelJS from 'exceljs';

type Peta = Map<string, { sheet: string; ref: string }>;

function petaNama(wb: ExcelJS.Workbook): Peta {
  const peta: Peta = new Map();
  const model = (wb.definedNames as unknown as { model: { name: string; ranges: string[] }[] }).model ?? [];
  for (const { name, ranges } of model) {
    if (!name || !ranges || ranges.length !== 1) continue;
    const m = /^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(ranges[0]);
    if (!m) continue;
    const sheet = (m[1] ?? m[2]).replace(/''/g, "'");
    peta.set(name.toLowerCase(), { sheet, ref: m[3] });
  }
  return peta;
}

const kutip = (s: string) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : `'${s.replace(/'/g, "''")}'`);

/** Ganti token nama di satu rumus. Melewati teks dalam "…" dan nama sheet dalam '…'. */
export function gantiNamaDiRumus(f: string, peta: Peta, sheetIni: string): string {
  let out = '', i = 0;
  while (i < f.length) {
    const c = f[i];
    if (c === '"' || c === "'") {               // literal teks / nama sheet berkutip
      let j = i + 1;
      while (j < f.length) { if (f[j] === c) { if (f[j + 1] === c) { j += 2; continue; } break; } j++; }
      out += f.slice(i, j + 1); i = j + 1; continue;
    }
    if (/[A-Za-z_\\]/.test(c)) {
      let j = i + 1;
      while (j < f.length && /[A-Za-z0-9_.\\]/.test(f[j])) j++;
      const tok = f.slice(i, j);
      const sebelum = out[out.length - 1] ?? '';
      let k = j; while (f[k] === ' ') k++;
      const fungsi = f[k] === '(';
      const bagianRef = sebelum === '!' || /[A-Za-z0-9_$]/.test(sebelum);
      const p = !fungsi && !bagianRef && f[j] !== '!' ? peta.get(tok.toLowerCase()) : undefined;
      out += p ? (p.sheet === sheetIni ? p.ref : `${kutip(p.sheet)}!${p.ref}`) : tok;
      i = j; continue;
    }
    out += c; i++;
  }
  return out;
}

export function gantiNamaKeAlamat(wb: ExcelJS.Workbook) {
  const peta = petaNama(wb);
  if (!peta.size) return;
  for (const ws of wb.worksheets) {
    ws.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, cell => {
      const v = cell.value as { formula?: string; sharedFormula?: string; result?: unknown } | null;
      if (!v || typeof v !== 'object' || typeof v.formula !== 'string') return;
      const baru = gantiNamaDiRumus(v.formula, peta, ws.name);
      if (baru !== v.formula && baru.length <= 8000) cell.value = { ...v, formula: baru } as ExcelJS.CellValue;
    }));
  }
}
