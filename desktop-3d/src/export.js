// Ekspor ke format OBJ (dapat dibuka di banyak aplikasi 3D), termasuk grup/komponen.
import { Matrix4 } from 'three';

export function exportOBJ(model) {
  const lines = ['# Diekspor dari Rancang'];
  let idx = 1;
  const emit = (name, m, M) => {
    lines.push('o ' + name.replace(/\s+/g, '_'));
    for (const f of m.faces.values()) {
      for (const t of m.triangulate(f)) {
        // OBJ umumnya Y-atas: tukar sumbu (x, z, -y)
        for (const q of t) {
          const p = M ? q.clone().applyMatrix4(M) : q;
          lines.push(`v ${p.x.toFixed(5)} ${p.z.toFixed(5)} ${(-p.y).toFixed(5)}`);
        }
        lines.push(`f ${idx} ${idx + 1} ${idx + 2}`);
        idx += 3;
      }
    }
  };
  emit('model', model, null);
  let n = 1;
  for (const inst of model.instances.values()) {
    const d = model.defs.get(inst.defId);
    if (d) emit(`${d.name}_${n++}`, d.model, new Matrix4().fromArray(inst.m));
  }
  return lines.join('\n') + '\n';
}
