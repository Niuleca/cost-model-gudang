// Ekspor ke format OBJ (dapat dibuka di banyak aplikasi 3D), termasuk grup/komponen.
import { Matrix4, Vector3 } from 'three';

export function exportOBJ(model) {
  const lines = ['# Diekspor dari Esa'];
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

// STL ASCII dalam milimeter (umum dipakai aplikasi cetak 3D & CAD)
export function exportSTL(model) {
  const out = ['solid esa'];
  const a = new Vector3();
  const b = new Vector3();
  const emit = (m, M) => {
    for (const f of m.faces.values()) {
      for (const t of m.triangulate(f)) {
        const p = t.map((q) => (M ? q.clone().applyMatrix4(M) : q.clone()).multiplyScalar(1000));
        const n = a.subVectors(p[1], p[0]).cross(b.subVectors(p[2], p[0]));
        if (n.lengthSq() < 1e-12) continue;
        n.normalize();
        out.push(`facet normal ${n.x.toFixed(6)} ${n.y.toFixed(6)} ${n.z.toFixed(6)}`, 'outer loop');
        for (const q of p) out.push(`vertex ${q.x.toFixed(3)} ${q.y.toFixed(3)} ${q.z.toFixed(3)}`);
        out.push('endloop', 'endfacet');
      }
    }
  };
  emit(model, null);
  for (const inst of model.instances.values()) {
    const d = model.defs.get(inst.defId);
    if (d) emit(d.model, new Matrix4().fromArray(inst.m));
  }
  out.push('endsolid esa');
  return out.join('\n') + '\n';
}
