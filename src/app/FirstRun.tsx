// Kartu yang muncul saat proyek masih kosong. Tanpa ini, aplikasi terbuka dengan
// layar berisi grid saja dan tidak jelas harus mulai dari mana.
import { Boxes, Square, X } from 'lucide-react';
import sampleText from '../../samples/contoh-gudang.gudang3d?raw';
import { parseProject } from '../core/serialization';
import type { ProjectStore } from '../core/store';
import type { UiStore } from './uiStore';

interface Props {
  store: ProjectStore;
  ui: UiStore;
  onLoaded: () => void;
  onDismiss: () => void;
}

export function FirstRun({ store, ui, onLoaded, onDismiss }: Props) {
  const bukaContoh = (): void => {
    try {
      store.load(parseProject(sampleText), null);
      onLoaded();
      ui.notify('Contoh gudang 60 × 36 m dibuka.', 'ok');
    } catch {
      ui.notify('Contoh gagal dibuka.', 'error');
    }
  };

  const mulaiGambar = (): void => {
    ui.set({ tool: 'wall', hint: 'Ketuk tiap sudut gudang. Enter atau ketuk titik awal untuk menutup.' });
    onDismiss();
  };

  return (
    <div className="firstrun" role="dialog" aria-label="Mulai">
      <button type="button" className="iconbtn firstrun-close" onClick={onDismiss} aria-label="Tutup">
        <X size={15} />
      </button>
      <h3>Mulai dari mana?</h3>
      <p>Satuan milimeter. Boleh ketik “12 m” di kotak isian mana pun.</p>
      <div className="firstrun-actions">
        <button type="button" className="btn" onClick={bukaContoh}>
          <Boxes size={14} /> Buka contoh gudang
        </button>
        <button type="button" className="btn" onClick={mulaiGambar}>
          <Square size={14} /> Gambar dinding sendiri
        </button>
      </div>
      <p className="firstrun-tip">
        Satu jari memakai alat yang aktif. Dua jari untuk zoom, menggeser, dan memutar pandangan 3D.
      </p>
    </div>
  );
}
