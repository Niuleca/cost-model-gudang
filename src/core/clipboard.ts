// Papan klip internal aplikasi untuk salin/tempel/gandakan objek.
import type { Vec2 } from './geometry';
import { type SceneObject, makeId, translateObject } from './model';

let buffer: SceneObject[] = [];
let pasteCount = 0;

export function cloneWithNewIds(objs: readonly SceneObject[], offset: Vec2): SceneObject[] {
  return objs.map((o) => translateObject({ ...structuredClone(o), id: makeId(o.type) }, offset));
}

export function copyObjects(objs: readonly SceneObject[]): void {
  buffer = objs.map((o) => structuredClone(o));
  pasteCount = 0;
}

export function hasClipboard(): boolean {
  return buffer.length > 0;
}

/** Salinan baru dari isi papan klip; tiap tempel bergeser lagi supaya tidak menumpuk. */
export function pasteObjects(stepMm = 1000): SceneObject[] {
  if (buffer.length === 0) return [];
  pasteCount++;
  return cloneWithNewIds(buffer, { x: stepMm * pasteCount, y: -stepMm * pasteCount });
}
