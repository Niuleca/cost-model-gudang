// Format file proyek .gudang3d (JSON). Setiap perubahan struktur wajib menaikkan SCHEMA_VERSION
// dan menambahkan langkah migrasi supaya file versi lama tetap bisa dibuka.
import { APP_NAME, APP_VERSION } from './meta';
import {
  AREA_KINDS,
  DEFAULT_RACK,
  DEFAULT_SHAPE,
  LAYER_IDS,
  LAYER_LABEL,
  OBJECT_TYPES,
  SCHEMA_VERSION,
  type AreaKind,
  type LayerId,
  type ObjectType,
  type Project,
  type SceneObject,
  LAYER_OF,
} from './model';
import { cleanColor, cleanName, sanitizeObject, sanitizeRackParams, sanitizeSettings } from './sanitize';

export const FILE_FORMAT = 'gudang3d';

export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFileError';
  }
}

export interface ProjectFile {
  format: typeof FILE_FORMAT;
  schemaVersion: number;
  app: string;
  savedAt: string;
  project: Project;
}

export function serializeProject(project: Project, now: Date = new Date()): string {
  const file: ProjectFile = {
    format: FILE_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    app: `${APP_NAME} ${APP_VERSION}`,
    savedAt: now.toISOString(),
    project,
  };
  return JSON.stringify(file, null, 1);
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

function num(o: Rec, key: string, id: string, fallback?: number): number {
  const v = o[key];
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ProjectFileError(`Objek "${id}" rusak: "${key}" harus berupa angka.`);
  return v;
}

function point(v: unknown, id: string, label: string): { x: number; y: number } {
  if (!isRec(v)) throw new ProjectFileError(`Objek "${id}" rusak: ${label} tidak valid.`);
  return { x: num(v, 'x', id), y: num(v, 'y', id) };
}

function readObject(id: string, raw: unknown): SceneObject {
  if (!isRec(raw)) throw new ProjectFileError(`Objek "${id}" rusak.`);
  const type = raw.type;
  if (typeof type !== 'string' || !(OBJECT_TYPES as readonly string[]).includes(type)) {
    throw new ProjectFileError(`Objek "${id}" bertipe tidak dikenal: ${String(type)}.`);
  }
  const t = type as ObjectType;
  const base = { id, layer: LAYER_OF[t], name: cleanName(raw.name, id) };
  switch (t) {
    case 'wall': {
      const pts = raw.points;
      if (!Array.isArray(pts) || pts.length < 2) throw new ProjectFileError(`Dinding "${id}" butuh minimal 2 titik.`);
      return sanitizeObject({
        ...base,
        type: 'wall',
        points: pts.map((p, i) => point(p, id, `titik ${i + 1}`)),
        closed: raw.closed === true,
        thickness: num(raw, 'thickness', id, 200),
        height: num(raw, 'height', id, 10000),
      });
    }
    case 'column':
      return sanitizeObject({
        ...base,
        type: 'column',
        position: point(raw.position, id, 'posisi'),
        size: num(raw, 'size', id, 400),
        height: num(raw, 'height', id, 10000),
      });
    case 'rack': {
      const p = isRec(raw.params) ? raw.params : {};
      const params = sanitizeRackParams(
        {
          bays: num(p, 'bays', id, DEFAULT_RACK.bays),
          levels: num(p, 'levels', id, DEFAULT_RACK.levels),
          beamLength: num(p, 'beamLength', id, DEFAULT_RACK.beamLength),
          depth: num(p, 'depth', id, DEFAULT_RACK.depth),
          levelHeight: num(p, 'levelHeight', id, DEFAULT_RACK.levelHeight),
          palletsPerBayLevel: num(p, 'palletsPerBayLevel', id, DEFAULT_RACK.palletsPerBayLevel),
          spr: num(p, 'spr', id, DEFAULT_RACK.spr) >= 0.75 ? 1 : 0.5,
          uprightWidth: num(p, 'uprightWidth', id, DEFAULT_RACK.uprightWidth),
          rowGap: num(p, 'rowGap', id, DEFAULT_RACK.rowGap),
        },
        DEFAULT_RACK,
      );
      return sanitizeObject({
        ...base,
        type: 'rack',
        position: point(raw.position, id, 'posisi'),
        rotation: num(raw, 'rotation', id, 0),
        params,
      });
    }
    case 'area': {
      const kind = (AREA_KINDS as readonly string[]).includes(String(raw.kind)) ? (raw.kind as AreaKind) : 'general';
      return sanitizeObject({
        ...base,
        type: 'area',
        position: point(raw.position, id, 'posisi'),
        width: num(raw, 'width', id),
        depth: num(raw, 'depth', id),
        rotation: num(raw, 'rotation', id, 0),
        kind,
      });
    }
    case 'shape': {
      const pts = raw.points;
      if (!Array.isArray(pts) || pts.length < 3) throw new ProjectFileError(`Bentuk "${id}" butuh minimal 3 titik.`);
      return sanitizeObject({
        ...base,
        type: 'shape',
        points: pts.map((p, i) => point(p, id, `titik ${i + 1}`)),
        baseZ: num(raw, 'baseZ', id, 0),
        height: num(raw, 'height', id, 0),
        color: cleanColor(raw.color, DEFAULT_SHAPE.color),
      });
    }
  }
}

/** Langkah migrasi dari versi lama ke SCHEMA_VERSION. Saat ini hanya ada versi 1. */
function migrate(project: Rec, _fromVersion: number): Rec {
  return project;
}

export function parseProject(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError('Isi file bukan JSON yang valid.');
  }
  if (!isRec(raw) || raw.format !== FILE_FORMAT) throw new ProjectFileError('Ini bukan file proyek Gudang3D.');
  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ProjectFileError('Versi skema file tidak valid.');
  }
  if (version > SCHEMA_VERSION) {
    throw new ProjectFileError(`File dibuat oleh Gudang3D versi lebih baru (skema ${version}). Perbarui aplikasi dulu.`);
  }
  if (!isRec(raw.project)) throw new ProjectFileError('Data proyek tidak ditemukan di dalam file.');

  const pr = migrate(raw.project, version);
  const rawObjects = isRec(pr.objects) ? pr.objects : {};
  const rawOrder = Array.isArray(pr.order) ? pr.order.filter((x): x is string => typeof x === 'string') : [];

  // Objek yang tidak tercantum di `order` tetap dibaca supaya tidak ada data hilang.
  const ids = [...new Set([...rawOrder, ...Object.keys(rawObjects)])].filter((id) => id in rawObjects);
  const objects: Record<string, SceneObject> = {};
  for (const id of ids) objects[id] = readObject(id, rawObjects[id]);

  const layers = {} as Project['layers'];
  const rawLayers = isRec(pr.layers) ? pr.layers : {};
  for (const l of LAYER_IDS as readonly LayerId[]) {
    const entry = rawLayers[l];
    layers[l] = { name: LAYER_LABEL[l], visible: isRec(entry) ? entry.visible !== false : true };
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    name: cleanName(pr.name, 'Proyek tanpa nama'),
    units: 'mm',
    settings: sanitizeSettings(isRec(pr.settings) ? (pr.settings as never) : undefined),
    layers,
    objects,
    order: ids,
  };
}
