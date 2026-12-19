// Satuan: internal selalu meter. Tampilan & ketikan mengikuti satuan pilihan (bawaan meter).
// Input menerima koma desimal (5,25) dan akhiran mm/cm/m yang mengalahkan satuan pilihan.
export const UNITS = {
  m: { faktor: 1, label: 'm', desimal: 3 },
  cm: { faktor: 0.01, label: 'cm', desimal: 1 },
  mm: { faktor: 0.001, label: 'mm', desimal: 0 },
};

let current = 'm';

export function setUnit(u) {
  if (UNITS[u]) current = u;
}

export function getUnit() {
  return current;
}

export function parseLength(text) {
  if (text === undefined || text === null) return null;
  let s = String(text).trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  let factor = UNITS[current].faktor;
  const m = s.match(/(mm|cm|m)$/);
  if (m) {
    factor = UNITS[m[1]].faktor;
    s = s.slice(0, -m[1].length);
  }
  s = s.replace(',', '.');
  if (!/^[-+]?\d*\.?\d+$/.test(s) && !/^[-+]?\d+\.$/.test(s)) return null;
  const v = parseFloat(s) * factor;
  return Number.isFinite(v) ? v : null;
}

export function formatLength(meters, withUnit = true) {
  const u = UNITS[current];
  const v = meters / u.faktor;
  const s = v.toLocaleString('id-ID', { maximumFractionDigits: u.desimal });
  return withUnit ? `${s} ${u.label}` : s;
}

export function formatArea(m2) {
  return `${(Math.round(m2 * 100) / 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })} m²`;
}
