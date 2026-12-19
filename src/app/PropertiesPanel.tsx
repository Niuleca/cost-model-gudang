// Panel properti: mengikuti objek yang sedang dipilih. Kalau tidak ada yang dipilih,
// menampilkan pengaturan proyek dan ukuran bawaan untuk objek berikutnya.
import { Copy, Trash2 } from 'lucide-react';
import { removeObjects, replaceObject, updateSettings } from '../core/commands';
import { polygonArea } from '../core/geometry';
import { rackPositions } from '../core/capacity';
import {
  AREA_KINDS,
  AREA_KIND_LABEL,
  type AreaKind,
  type AreaObject,
  type ColumnObject,
  type RackObject,
  type RackParams,
  type SceneObject,
  type ShapeObject,
  type WallObject,
  TYPE_LABEL,
  rackGeometry,
} from '../core/model';
import type { ProjectStore } from '../core/store';
import { formatAreaM2, formatInt, formatLength, formatMeters, formatVolumeM3 } from '../core/units';
import { IntField, LengthField, Section, SelectField, Stat, TextField } from './fields';
import type { UiStore } from './uiStore';
import { useUi } from './uiStore';
import { useProject } from './useProject';

const AREA_OPTIONS = AREA_KINDS.map((k) => ({ value: k, label: AREA_KIND_LABEL[k] }));

interface Props {
  store: ProjectStore;
  ui: UiStore;
  onDuplicate: () => void;
}

export function PropertiesPanel({ store, ui, onDuplicate }: Props) {
  const state = useProject(store);
  const defaults = useUi(ui, (s) => s.defaults);
  const tool = useUi(ui, (s) => s.tool);
  const { project, selection } = state;

  if (selection.length > 1) {
    return (
      <>
        <Section title={`${selection.length} objek terpilih`}>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: 12 }}>
            Pilih satu objek untuk mengubah ukurannya. Yang banyak bisa dipindah, diputar, digandakan, atau dihapus.
          </p>
          <div className="btnrow">
            <button type="button" className="btn" onClick={onDuplicate}>
              <Copy size={13} /> Gandakan
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => store.dispatch(removeObjects([...selection]))}
            >
              <Trash2 size={13} /> Hapus
            </button>
          </div>
        </Section>
      </>
    );
  }

  const selected = selection.length === 1 ? project.objects[selection[0]!] : undefined;

  if (selected) {
    const update = (next: SceneObject, label?: string): void => {
      store.dispatch(replaceObject(selected.id, next, label));
    };
    return (
      <>
        <Section title={TYPE_LABEL[selected.type]}>
          <TextField label="Nama" value={selected.name} onCommit={(name) => update({ ...selected, name })} />
        </Section>
        {selected.type === 'rack' && <RackFields rack={selected} onChange={update} />}
        {selected.type === 'wall' && <WallFields wall={selected} onChange={update} />}
        {selected.type === 'column' && <ColumnFields column={selected} onChange={update} />}
        {selected.type === 'area' && <AreaFields area={selected} onChange={update} />}
        {selected.type === 'shape' && <ShapeFields shape={selected} onChange={update} />}
        <div className="btnrow">
          <button type="button" className="btn" onClick={onDuplicate}>
            <Copy size={13} /> Gandakan
          </button>
          <button type="button" className="btn danger" onClick={() => store.dispatch(removeObjects([selected.id]))}>
            <Trash2 size={13} /> Hapus
          </button>
        </div>
      </>
    );
  }

  // Tidak ada yang dipilih: pengaturan proyek + ukuran bawaan objek berikutnya.
  const s = project.settings;
  return (
    <>
      <Section title="Pengaturan proyek">
        <LengthField
          label="Grid / kelipatan snap"
          value={s.gridSize}
          min={10}
          max={10000}
          onCommit={(gridSize) => store.dispatch(updateSettings({ gridSize }))}
        />
        <LengthField
          label="Tinggi bebas gudang"
          value={s.clearHeight}
          min={1000}
          max={60000}
          onCommit={(clearHeight) => store.dispatch(updateSettings({ clearHeight }))}
        />
      </Section>

      <Section title="Pallet">
        <LengthField
          label="Panjang"
          value={s.pallet.length}
          min={300}
          max={3000}
          onCommit={(length) => store.dispatch(updateSettings({ pallet: { ...s.pallet, length } }))}
        />
        <LengthField
          label="Lebar"
          value={s.pallet.width}
          min={300}
          max={3000}
          onCommit={(width) => store.dispatch(updateSettings({ pallet: { ...s.pallet, width } }))}
        />
        <LengthField
          label="Tinggi alas"
          value={s.pallet.baseHeight}
          min={20}
          max={500}
          onCommit={(baseHeight) => store.dispatch(updateSettings({ pallet: { ...s.pallet, baseHeight } }))}
        />
        <LengthField
          label="Tinggi muatan"
          value={s.pallet.loadHeight}
          min={50}
          max={4000}
          onCommit={(loadHeight) => store.dispatch(updateSettings({ pallet: { ...s.pallet, loadHeight } }))}
        />
      </Section>

      {tool === 'rack' && (
        <Section title="Ukuran rack berikutnya">
          <RackParamFields
            params={defaults.rack}
            onChange={(rack) => ui.set({ defaults: { ...defaults, rack } })}
          />
        </Section>
      )}
      {tool === 'wall' && (
        <Section title="Dinding berikutnya">
          <LengthField
            label="Tebal"
            value={defaults.wall.thickness}
            min={10}
            max={2000}
            onCommit={(thickness) => ui.set({ defaults: { ...defaults, wall: { ...defaults.wall, thickness } } })}
          />
          <LengthField
            label="Tinggi"
            value={defaults.wall.height}
            min={100}
            max={60000}
            onCommit={(height) => ui.set({ defaults: { ...defaults, wall: { ...defaults.wall, height } } })}
          />
        </Section>
      )}
      {tool === 'column' && (
        <Section title="Kolom berikutnya">
          <LengthField
            label="Sisi"
            value={defaults.column.size}
            min={50}
            max={5000}
            onCommit={(size) => ui.set({ defaults: { ...defaults, column: { ...defaults.column, size } } })}
          />
          <LengthField
            label="Tinggi"
            value={defaults.column.height}
            min={100}
            max={60000}
            onCommit={(height) => ui.set({ defaults: { ...defaults, column: { ...defaults.column, height } } })}
          />
        </Section>
      )}
      {tool === 'area' && (
        <Section title="Area berikutnya">
          <SelectField
            label="Jenis"
            value={defaults.areaKind}
            options={AREA_OPTIONS}
            onCommit={(areaKind) => ui.set({ defaults: { ...defaults, areaKind } })}
          />
        </Section>
      )}

      {selection.length === 0 && tool === 'select' && (
        <p className="empty">Klik objek di gambar untuk melihat dan mengubah ukurannya.</p>
      )}
    </>
  );
}

// ---- Rack ----

function RackParamFields({
  params,
  onChange,
}: {
  params: RackParams;
  onChange: (p: RackParams) => void;
}) {
  const set = (patch: Partial<RackParams>): void => onChange({ ...params, ...patch });
  return (
    <>
      <IntField label="Jumlah bay" value={params.bays} min={1} max={500} onCommit={(bays) => set({ bays })} />
      <IntField label="Jumlah level" value={params.levels} min={1} max={20} onCommit={(levels) => set({ levels })} />
      <IntField
        label="Pallet per bay-level"
        value={params.palletsPerBayLevel}
        min={1}
        max={8}
        onCommit={(palletsPerBayLevel) => set({ palletsPerBayLevel })}
      />
      <SelectField
        label="Konfigurasi baris"
        value={params.spr === 1 ? 'double' : 'single'}
        options={[
          { value: 'double', label: 'SPR 1 — dua baris (back to back)' },
          { value: 'single', label: 'SPR 0,5 — satu baris' },
        ]}
        onCommit={(v) => set({ spr: v === 'double' ? 1 : 0.5 })}
      />
      <LengthField
        label="Panjang beam (1 bay)"
        value={params.beamLength}
        min={500}
        max={20000}
        onCommit={(beamLength) => set({ beamLength })}
      />
      <LengthField label="Kedalaman baris" value={params.depth} min={300} max={3000} onCommit={(depth) => set({ depth })} />
      <LengthField
        label="Tinggi antar level"
        value={params.levelHeight}
        min={300}
        max={6000}
        onCommit={(levelHeight) => set({ levelHeight })}
      />
      <LengthField
        label="Lebar upright"
        value={params.uprightWidth}
        min={20}
        max={400}
        onCommit={(uprightWidth) => set({ uprightWidth })}
      />
      <LengthField
        label="Celah antar baris"
        value={params.rowGap}
        min={0}
        max={1000}
        onCommit={(rowGap) => set({ rowGap })}
      />
    </>
  );
}

function RackFields({ rack, onChange }: { rack: RackObject; onChange: (o: SceneObject, label?: string) => void }) {
  const g = rackGeometry(rack.params);
  return (
    <>
      <Section title="Ukuran rack">
        <RackParamFields params={rack.params} onChange={(params) => onChange({ ...rack, params }, 'Ubah ukuran rack')} />
        <LengthField
          label="Posisi X"
          value={rack.position.x}
          min={-1e8}
          max={1e8}
          onCommit={(x) => onChange({ ...rack, position: { ...rack.position, x } }, 'Pindahkan rack')}
        />
        <LengthField
          label="Posisi Y"
          value={rack.position.y}
          min={-1e8}
          max={1e8}
          onCommit={(y) => onChange({ ...rack, position: { ...rack.position, y } }, 'Pindahkan rack')}
        />
        <IntField
          label="Rotasi (derajat)"
          value={Math.round(rack.rotation)}
          min={-360}
          max={360}
          onCommit={(rotation) => onChange({ ...rack, rotation }, 'Putar rack')}
        />
      </Section>
      <Section title="Hasil hitungan">
        <dl style={{ margin: 0 }}>
          <Stat label="Posisi pallet" value={formatInt(rackPositions(rack.params))} big />
          <Stat label="Panjang total" value={formatMeters(g.length)} />
          <Stat label="Kedalaman total" value={formatMeters(g.totalDepth)} />
          <Stat label="Tinggi rack" value={formatMeters(g.height)} />
          <Stat label="Luas lantai" value={formatAreaM2(g.length * g.totalDepth)} />
        </dl>
      </Section>
    </>
  );
}

// ---- Objek lain ----

function WallFields({ wall, onChange }: { wall: WallObject; onChange: (o: SceneObject, label?: string) => void }) {
  const perimeter = wall.points.reduce((sum, p, i, arr) => {
    const next = arr[(i + 1) % arr.length];
    if (!next || (!wall.closed && i === arr.length - 1)) return sum;
    return sum + Math.hypot(next.x - p.x, next.y - p.y);
  }, 0);
  return (
    <>
      <Section title="Ukuran dinding">
        <LengthField
          label="Tebal"
          value={wall.thickness}
          min={10}
          max={2000}
          onCommit={(thickness) => onChange({ ...wall, thickness })}
        />
        <LengthField
          label="Tinggi"
          value={wall.height}
          min={100}
          max={60000}
          onCommit={(height) => onChange({ ...wall, height })}
        />
      </Section>
      <Section title="Hasil hitungan">
        <dl style={{ margin: 0 }}>
          <Stat label="Jumlah titik" value={formatInt(wall.points.length)} />
          <Stat label="Tertutup" value={wall.closed ? 'Ya' : 'Tidak'} />
          <Stat label="Panjang keliling" value={formatMeters(perimeter)} />
          {wall.closed && <Stat label="Luas di dalam" value={formatAreaM2(polygonArea(wall.points))} big />}
        </dl>
      </Section>
    </>
  );
}

function ColumnFields({ column, onChange }: { column: ColumnObject; onChange: (o: SceneObject, label?: string) => void }) {
  return (
    <Section title="Ukuran kolom">
      <LengthField label="Sisi" value={column.size} min={50} max={5000} onCommit={(size) => onChange({ ...column, size })} />
      <LengthField
        label="Tinggi"
        value={column.height}
        min={100}
        max={60000}
        onCommit={(height) => onChange({ ...column, height })}
      />
      <LengthField
        label="Posisi X"
        value={column.position.x}
        min={-1e8}
        max={1e8}
        onCommit={(x) => onChange({ ...column, position: { ...column.position, x } })}
      />
      <LengthField
        label="Posisi Y"
        value={column.position.y}
        min={-1e8}
        max={1e8}
        onCommit={(y) => onChange({ ...column, position: { ...column.position, y } })}
      />
    </Section>
  );
}

function AreaFields({ area, onChange }: { area: AreaObject; onChange: (o: SceneObject, label?: string) => void }) {
  return (
    <>
      <Section title="Ukuran area">
        <SelectField
          label="Jenis"
          value={area.kind}
          options={AREA_OPTIONS}
          onCommit={(kind: AreaKind) => onChange({ ...area, kind })}
        />
        <LengthField label="Lebar" value={area.width} min={100} max={1e6} onCommit={(width) => onChange({ ...area, width })} />
        <LengthField label="Kedalaman" value={area.depth} min={100} max={1e6} onCommit={(depth) => onChange({ ...area, depth })} />
        <IntField
          label="Rotasi (derajat)"
          value={Math.round(area.rotation)}
          min={-360}
          max={360}
          onCommit={(rotation) => onChange({ ...area, rotation })}
        />
      </Section>
      <Section title="Hasil hitungan">
        <dl style={{ margin: 0 }}>
          <Stat label="Luas" value={formatAreaM2(area.width * area.depth)} big />
        </dl>
      </Section>
    </>
  );
}

function ShapeFields({ shape, onChange }: { shape: ShapeObject; onChange: (o: SceneObject, label?: string) => void }) {
  return (
    <>
      <Section title="Bentuk">
        <LengthField
          label="Tinggi (tarik)"
          value={shape.height}
          min={0}
          max={60000}
          onCommit={(height) => onChange({ ...shape, height }, 'Ubah tinggi bentuk')}
        />
        <LengthField
          label="Elevasi dasar"
          value={shape.baseZ}
          min={0}
          max={60000}
          onCommit={(baseZ) => onChange({ ...shape, baseZ })}
        />
        <div className="field">
          <label>Warna</label>
          <input
            type="color"
            value={shape.color}
            style={{ padding: 2, height: 26 }}
            onChange={(e) => onChange({ ...shape, color: e.target.value }, 'Ubah warna bentuk')}
          />
        </div>
      </Section>
      <Section title="Hasil hitungan">
        <dl style={{ margin: 0 }}>
          <Stat label="Jumlah titik" value={formatInt(shape.points.length)} />
          <Stat label="Luas alas" value={formatAreaM2(polygonArea(shape.points))} />
          <Stat
            label="Volume"
            value={shape.height > 0 ? formatVolumeM3(polygonArea(shape.points), shape.height) : '—'}
          />
          <Stat label="Tinggi puncak" value={formatLength(shape.baseZ + shape.height)} />
        </dl>
      </Section>
    </>
  );
}
