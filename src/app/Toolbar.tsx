// Bilah alat di kiri. Isinya mengikuti mode aktif (Layout Gudang / Modeling).
import {
  ArrowUpFromLine,
  Boxes,
  Columns3,
  Eraser,
  Hand,
  MousePointer2,
  PenLine,
  RectangleHorizontal,
  RotateCw,
  Ruler,
  Square,
  SquareDashed,
  type LucideIcon,
} from 'lucide-react';
import { TOOLS_BY_MODE, TOOL_INFO, type ToolId, type UiStore, useUi } from './uiStore';

const ICON: Record<ToolId, LucideIcon> = {
  select: MousePointer2,
  pan: Hand,
  measure: Ruler,
  eraser: Eraser,
  rotate: RotateCw,
  wall: Square,
  column: Columns3,
  rack: Boxes,
  area: SquareDashed,
  line: PenLine,
  rect: RectangleHorizontal,
  pushpull: ArrowUpFromLine,
};

export function Toolbar({ ui }: { ui: UiStore }) {
  const mode = useUi(ui, (s) => s.mode);
  const tool = useUi(ui, (s) => s.tool);
  const tools = TOOLS_BY_MODE[mode];

  return (
    <div className="toolbar" role="toolbar" aria-label="Alat">
      {tools.map((id, i) => {
        const Icon = ICON[id];
        const info = TOOL_INFO[id];
        // Pemisah setelah alat navigasi (Pilih, Geser).
        const sep = i === 2;
        return (
          <div key={id}>
            {sep && <div className="toolsep" />}
            <button
              type="button"
              className="tool"
              aria-pressed={tool === id}
              title={`${info.label} (${info.key}) — ${info.hint}`}
              onClick={() => ui.set({ tool: id, hint: info.hint, typed: '' })}
            >
              <Icon size={17} strokeWidth={1.8} />
              <small>{info.key}</small>
            </button>
          </div>
        );
      })}
    </div>
  );
}
