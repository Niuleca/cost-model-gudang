// Satuan: internal meter. Input menerima koma desimal (5,25) dan akhiran mm/cm/m.
export function parseLength(text) {
  if (text === undefined || text === null) return null;
  let s = String(text).trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  let factor = 1;
  const m = s.match(/(mm|cm|m)$/);
  if (m) {
    factor = { mm: 0.001, cm: 0.01, m: 1 }[m[1]];
    s = s.slice(0, -m[1].length);
  }
  s = s.replace(',', '.');
  if (!/^[-+]?\d*\.?\d+$/.test(s) && !/^[-+]?\d+\.$/.test(s)) return null;
  const v = parseFloat(s) * factor;
  return Number.isFinite(v) ? v : null;
}

export function formatLength(m, withUnit = true) {
  const v = Math.round(m * 1000) / 1000;
  const s = v.toLocaleString('id-ID', { maximumFractionDigits: 3 });
  return withUnit ? `${s} m` : s;
}

export function formatArea(m2) {
  return `${(Math.round(m2 * 100) / 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })} m²`;
}
