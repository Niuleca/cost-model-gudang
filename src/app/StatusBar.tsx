// Bilah status: koordinat kursor, jenis snap yang aktif, petunjuk alat, dan sakelar cepat.
import { formatLength } from '../core/units';
import type { SnapKind } from '../core/snap';
import { TOOL_INFO, type UiStore, useUi } from './uiStore';

const SNAP_LABEL: Record<SnapKind, string> = {
  endpoint: 'Titik ujung',
  axis: 'Kunci sumbu',
  grid: 'Grid',
  none: '',
};

export function StatusBar({ ui }: { ui: UiStore }) {
  const cursor = useUi(ui, (s) => s.cursor);
  const snapKind = useUi(ui, (s) => s.snapKind);
  const hint = useUi(ui, (s) => s.hint);
  const tool = useUi(ui, (s) => s.tool);
  const gridSnap = useUi(ui, (s) => s.gridSnap);
  const orthoLock = useUi(ui, (s) => s.orthoLock);
  const showPallets = useUi(ui, (s) => s.showPallets);

  return (
    <footer className="statusbar">
      <span className="coord">
        {cursor ? `X ${formatLength(cursor.x)}   Y ${formatLength(cursor.y)}` : 'X —   Y —'}
      </span>
      {snapKind !== 'none' && <span className="snap">{SNAP_LABEL[snapKind]}</span>}
      <span className="hint">{hint || TOOL_INFO[tool].hint}</span>
      <div className="right">
        <button
          type="button"
          className="toggle"
          aria-pressed={gridSnap}
          title="Snap ke grid (Ctrl/Cmd+G)"
          onClick={() => ui.set({ gridSnap: !gridSnap })}
        >
          Snap grid
        </button>
        <button
          type="button"
          className="toggle"
          aria-pressed={orthoLock}
          title="Kunci sumbu X/Y. Bisa juga dengan menahan Shift."
          onClick={() => ui.set({ orthoLock: !orthoLock })}
        >
          Kunci sumbu
        </button>
        <button
          type="button"
          className="toggle"
          aria-pressed={showPallets}
          title="Tampilkan pallet (Ctrl/Cmd+P)"
          onClick={() => ui.set({ showPallets: !showPallets })}
        >
          Pallet
        </button>
      </div>
    </footer>
  );
}
