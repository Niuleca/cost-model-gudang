// Panel kanan dengan tiga tab: properti objek, statistik gudang, dan layer.
import { ChartColumn, Layers, Sliders } from 'lucide-react';
import type { ProjectStore } from '../core/store';
import { LayersPanel } from './LayersPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { StatsPanel } from './StatsPanel';
import { type RightTab, type UiStore, useUi } from './uiStore';

const TABS: { id: RightTab; label: string; icon: typeof Sliders }[] = [
  { id: 'properti', label: 'Properti', icon: Sliders },
  { id: 'statistik', label: 'Statistik', icon: ChartColumn },
  { id: 'layer', label: 'Layer', icon: Layers },
];

interface Props {
  store: ProjectStore;
  ui: UiStore;
  onDuplicate: () => void;
}

export function RightPanel({ store, ui, onDuplicate }: Props) {
  const tab = useUi(ui, (s) => s.rightTab);
  const sheetOpen = useUi(ui, (s) => s.sheetOpen);

  // Di layar lebar panel ini selalu terbuka; di layar kecil jadi lembar bawah,
  // dan data-open yang menentukan tingginya lewat CSS.
  return (
    <aside className="rightpanel" data-open={sheetOpen}>
      <div className="tabs" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              // Ketuk tab yang sedang aktif untuk menutup lembar lagi.
              onClick={() => ui.set({ rightTab: t.id, sheetOpen: !(sheetOpen && tab === t.id) })}
            >
              <Icon size={13} />
              {t.label}
            </button>
          );
        })}
      </div>
      <div className="panelbody">
        {tab === 'properti' && <PropertiesPanel store={store} ui={ui} onDuplicate={onDuplicate} />}
        {tab === 'statistik' && <StatsPanel store={store} />}
        {tab === 'layer' && <LayersPanel store={store} />}
      </div>
    </aside>
  );
}
