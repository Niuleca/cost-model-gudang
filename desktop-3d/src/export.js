// Ekspor ke format OBJ (dapat dibuka di banyak aplikasi 3D).
export function exportOBJ(model) {
  const lines = ['# Diekspor dari Rancang', 'o model'];
  let idx = 1;
  for (const f of model.faces.values()) {
    for (const t of model.triangulate(f)) {
      // OBJ umumnya Y-atas: tukar sumbu (x, z, -y)
      for (const p of t) lines.push(`v ${p.x.toFixed(5)} ${p.z.toFixed(5)} ${(-p.y).toFixed(5)}`);
      lines.push(`f ${idx} ${idx + 1} ${idx + 2}`);
      idx += 3;
    }
  }
  return lines.join('\n') + '\n';
}
