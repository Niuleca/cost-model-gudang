// Semua perubahan model lewat Command (fungsi murni Project -> Project) supaya bisa di-undo/redo.
import type { Vec2 } from './geometry';
import {
  type LayerId,
  type Project,
  type ProjectSettings,
  type SceneObject,
  TYPE_LABEL,
  rotateObject,
  translateObject,
} from './model';
import { cleanName, sanitizeObject, sanitizeSettings } from './sanitize';

export interface Command {
  label: string;
  apply(project: Project): Project;
}

function nameFor(objs: readonly SceneObject[], verb: string): string {
  if (objs.length === 1) return `${verb} ${TYPE_LABEL[objs[0]!.type].toLowerCase()}`;
  return `${verb} ${objs.length} objek`;
}

export function addObjects(objs: readonly SceneObject[], label?: string): Command {
  return {
    label: label ?? nameFor(objs, 'Tambah'),
    apply(p) {
      const fresh = objs.filter((o) => !p.objects[o.id]);
      if (fresh.length === 0) return p;
      const objects = { ...p.objects };
      for (const o of fresh) objects[o.id] = sanitizeObject(o);
      return { ...p, objects, order: [...p.order, ...fresh.map((o) => o.id)] };
    },
  };
}

export function removeObjects(ids: readonly string[]): Command {
  return {
    label: ids.length === 1 ? 'Hapus objek' : `Hapus ${ids.length} objek`,
    apply(p) {
      const gone = new Set(ids.filter((id) => p.objects[id]));
      if (gone.size === 0) return p;
      const objects: Record<string, SceneObject> = {};
      for (const [id, o] of Object.entries(p.objects)) if (!gone.has(id)) objects[id] = o;
      return { ...p, objects, order: p.order.filter((id) => !gone.has(id)) };
    },
  };
}

/** Mengganti satu objek dengan versi barunya (id dan tipe harus sama). */
export function replaceObject(id: string, next: SceneObject, label = 'Ubah properti'): Command {
  return {
    label,
    apply(p) {
      const cur = p.objects[id];
      if (!cur || cur.type !== next.type || next.id !== id) return p;
      return { ...p, objects: { ...p.objects, [id]: sanitizeObject(next) } };
    },
  };
}

function mapObjects(p: Project, ids: readonly string[], fn: (o: SceneObject) => SceneObject): Project {
  let objects: Record<string, SceneObject> | null = null;
  for (const id of ids) {
    const cur = p.objects[id];
    if (!cur) continue;
    const next = fn(cur);
    if (next === cur) continue;
    objects ??= { ...p.objects };
    objects[id] = next;
  }
  return objects ? { ...p, objects } : p;
}

export function moveObjects(ids: readonly string[], delta: Vec2): Command {
  return {
    label: 'Pindahkan',
    apply: (p) => (delta.x === 0 && delta.y === 0 ? p : mapObjects(p, ids, (o) => translateObject(o, delta))),
  };
}

export function rotateObjects(ids: readonly string[], deg: number): Command {
  return {
    label: 'Putar',
    apply: (p) => (deg === 0 ? p : mapObjects(p, ids, (o) => sanitizeObject(rotateObject(o, deg)))),
  };
}

export function updateSettings(patch: Partial<ProjectSettings>, label = 'Ubah pengaturan proyek'): Command {
  return {
    label,
    apply(p) {
      const next = sanitizeSettings({ ...p.settings, ...patch });
      return JSON.stringify(next) === JSON.stringify(p.settings) ? p : { ...p, settings: next };
    },
  };
}

export function setLayerVisible(layer: LayerId, visible: boolean): Command {
  return {
    label: visible ? 'Tampilkan layer' : 'Sembunyikan layer',
    apply(p) {
      if (p.layers[layer].visible === visible) return p;
      return { ...p, layers: { ...p.layers, [layer]: { ...p.layers[layer], visible } } };
    },
  };
}

export function renameProject(name: string): Command {
  return {
    label: 'Ganti nama proyek',
    apply(p) {
      const next = cleanName(name, p.name);
      return next === p.name ? p : { ...p, name: next };
    },
  };
}
