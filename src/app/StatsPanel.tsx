// Panel statistik gudang: angka yang dipakai untuk cost model (posisi pallet, utilisasi),
// plus peringatan layout. Semua angka berasal dari computeStats di src/core/capacity.ts.
import { TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { computeStats } from '../core/capacity';
import { AREA_KIND_LABEL, type AreaKind } from '../core/model';
import type { ProjectStore } from '../core/store';
import { formatAreaM2, formatInt, formatMeters, formatPercent } from '../core/units';
import { Section, Stat } from './fields';
import { useProject } from './useProject';

export function StatsPanel({ store }: { store: ProjectStore }) {
  const state = useProject(store);
  const stats = useMemo(() => computeStats(state.project), [state.project]);

  const empty = stats.rackCount === 0 && stats.areaCount === 0 && stats.boundaryAreaMm2 === null;
  if (empty) {
    return (
      <p className="empty">
        Belum ada apa-apa untuk dihitung.
        <br />
        Gambar dinding gudang dulu, lalu taruh rack di dalamnya.
      </p>
    );
  }

  return (
    <>
      <Section title="Kapasitas">
        <dl style={{ margin: 0 }}>
          <Stat label="Posisi pallet" value={formatInt(stats.palletPositions)} big />
          <Stat label="Jumlah rack" value={formatInt(stats.rackCount)} />
          <Stat label="Luas lantai rack" value={formatAreaM2(stats.rackFootprintMm2)} />
        </dl>
      </Section>

      <Section title="Gudang">
        <dl style={{ margin: 0 }}>
          <Stat
            label={stats.boundaryName ? `Luas dalam (${stats.boundaryName})` : 'Luas dalam gudang'}
            value={stats.boundaryAreaMm2 === null ? '—' : formatAreaM2(stats.boundaryAreaMm2)}
          />
          <Stat label="Tinggi bebas" value={formatMeters(stats.clearHeight)} />
          <Stat label="Rack tertinggi" value={stats.maxRackHeight > 0 ? formatMeters(stats.maxRackHeight) : '—'} />
        </dl>
        {stats.floorUtilization !== null && (
          <>
            <div className="stat">
              <dt>Utilisasi lantai</dt>
              <dd>{formatPercent(stats.floorUtilization)}</dd>
            </div>
            <div className="bar">
              <i style={{ width: `${Math.min(100, stats.floorUtilization * 100)}%` }} />
            </div>
          </>
        )}
        {stats.heightUtilization !== null && (
          <>
            <div className="stat" style={{ marginTop: 10 }}>
              <dt>Utilisasi tinggi</dt>
              <dd>{formatPercent(stats.heightUtilization)}</dd>
            </div>
            <div className="bar">
              <i
                style={{
                  width: `${Math.min(100, stats.heightUtilization * 100)}%`,
                  background: stats.heightUtilization > 1 ? 'var(--error)' : undefined,
                }}
              />
            </div>
          </>
        )}
      </Section>

      {stats.areaCount > 0 && (
        <Section title="Area">
          <dl style={{ margin: 0 }}>
            <Stat label="Total luas area" value={formatAreaM2(stats.areaMm2)} />
            {(Object.entries(stats.areaByKind) as [AreaKind, number][])
              .filter(([, v]) => v > 0)
              .map(([kind, v]) => (
                <Stat key={kind} label={AREA_KIND_LABEL[kind]} value={formatAreaM2(v)} />
              ))}
          </dl>
        </Section>
      )}

      {stats.warnings.length > 0 && (
        <Section title="Perlu dicek">
          <div className="warnlist">
            {stats.warnings.map((w) => (
              <button
                key={w.kind}
                type="button"
                className="warnitem"
                title={w.ids.length > 0 ? 'Klik untuk memilih objeknya' : undefined}
                onClick={() => w.ids.length > 0 && store.select(w.ids)}
              >
                <TriangleAlert size={14} />
                <span>{w.message}</span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {stats.racks.length > 0 && (
        <Section title={`Rincian rack (${stats.racks.length})`}>
          <div className="objlist">
            {stats.racks.map((r) => (
              <button
                key={r.id}
                type="button"
                className="objrow"
                aria-selected={state.selection.includes(r.id)}
                onClick={() => store.select([r.id])}
              >
                <b>{r.name}</b>
                <em>{formatInt(r.positions)} PP</em>
              </button>
            ))}
          </div>
          <p style={{ color: 'var(--muted)', fontSize: 11, marginTop: 8 }}>
            PP = posisi pallet. Klik untuk memilih rack-nya di gambar.
          </p>
        </Section>
      )}
    </>
  );
}
