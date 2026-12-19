// Panel layer dan daftar objek. Layer dipakai untuk menyembunyikan kelompok objek,
// daftar objek untuk memilih objek yang tertutup objek lain di gambar.
import { Box, Boxes, Columns3, Eye, EyeOff, PenLine, Square, SquareDashed } from 'lucide-react';
import { setLayerVisible } from '../core/commands';
import { LAYER_IDS, type LayerId, type ObjectType, TYPE_LABEL, allObjects } from '../core/model';
import type { ProjectStore } from '../core/store';
import { Section } from './fields';
import { useProject } from './useProject';

const TYPE_ICON = {
  wall: Square,
  column: Columns3,
  rack: Boxes,
  area: SquareDashed,
  shape: PenLine,
} satisfies Record<ObjectType, typeof Box>;

export function LayersPanel({ store }: { store: ProjectStore }) {
  const state = useProject(store);
  const { project, selection } = state;
  const objects = allObjects(project);

  return (
    <>
      <Section title="Layer">
        {(LAYER_IDS as readonly LayerId[]).map((id) => {
          const layer = project.layers[id];
          const count = objects.filter((o) => o.layer === id).length;
          return (
            <div key={id} className={layer.visible ? 'layerrow' : 'layerrow off'}>
              <button
                type="button"
                className="iconbtn"
                style={{ width: 22, height: 22 }}
                title={layer.visible ? 'Sembunyikan layer' : 'Tampilkan layer'}
                onClick={() => store.dispatch(setLayerVisible(id, !layer.visible))}
              >
                {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
              <span>{layer.name}</span>
              <em style={{ fontFamily: 'var(--mono)', fontStyle: 'normal', fontSize: 11, opacity: 0.7 }}>{count}</em>
            </div>
          );
        })}
      </Section>

      <Section title={`Objek (${objects.length})`}>
        {objects.length === 0 ? (
          <p className="empty">Belum ada objek.</p>
        ) : (
          <div className="objlist">
            {objects.map((o) => {
              const Icon = TYPE_ICON[o.type];
              const hidden = !project.layers[o.layer].visible;
              return (
                <button
                  key={o.id}
                  type="button"
                  className="objrow"
                  aria-selected={selection.includes(o.id)}
                  style={hidden ? { opacity: 0.45 } : undefined}
                  title={hidden ? 'Layer objek ini sedang disembunyikan' : TYPE_LABEL[o.type]}
                  onClick={(e) => (e.shiftKey ? store.toggleSelect(o.id) : store.select([o.id]))}
                >
                  <Icon size={13} />
                  <b>{o.name}</b>
                  <em>{TYPE_LABEL[o.type]}</em>
                </button>
              );
            })}
          </div>
        )}
      </Section>
    </>
  );
}
