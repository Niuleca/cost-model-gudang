import { addObjects } from '../src/core/commands';
import {
  DEFAULT_RACK,
  type Project,
  type RackParams,
  type SceneObject,
  createArea,
  createColumn,
  createProject,
  createRack,
  createWall,
} from '../src/core/model';

export function rackParams(bays: number, extra: Partial<RackParams> = {}): RackParams {
  return { ...DEFAULT_RACK, bays, ...extra };
}

export function rectWall(w: number, l: number, id = 'wall-main'): SceneObject {
  return createWall(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: l },
      { x: 0, y: l },
    ],
    true,
    { name: 'Dinding utama', id },
  );
}

export function withObjects(...objs: SceneObject[]): Project {
  return addObjects(objs).apply(createProject('Tes'));
}

/**
 * Gudang 10 x 6 m: satu area 2 x 2 m di (2000, 2000) (x 1000..3000, y 1000..3000), satu rack kecil
 * (2 bay, satu baris, 5.500 x 1.100) di (3500, 2000) (x 750..6250, y 1450..2550) yang menutupi
 * sebagian area, dan satu kolom di (9000, 5000).
 */
export function buildScene(): Project {
  return withObjects(
    rectWall(10000, 6000),
    createArea({ x: 2000, y: 2000 }, 2000, 2000, { name: 'Area 1', kind: 'staging', id: 'area-1' }),
    createRack({ x: 3500, y: 2000 }, { name: 'Rack 1', id: 'rack-1', params: rackParams(2, { spr: 0.5 }) }),
    createColumn({ x: 9000, y: 5000 }, { name: 'Kolom 1', id: 'col-1' }),
  );
}
