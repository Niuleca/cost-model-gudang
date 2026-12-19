// Bilah atas: nama proyek, pemilih mode, pemilih tampilan, dan tombol berkas.
import {
  CircleQuestionMark,
  FilePlus,
  FolderOpen,
  Image,
  Maximize,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { renameProject } from '../core/commands';
import { APP_VERSION } from '../core/meta';
import type { ProjectStore } from '../core/store';
import type { MenuAction } from './desktop';
import { type UiStore, useUi } from './uiStore';
import { useProject } from './useProject';

interface Props {
  store: ProjectStore;
  ui: UiStore;
  run: (action: MenuAction) => void;
}

export function TopBar({ store, ui, run }: Props) {
  const state = useProject(store);
  const mode = useUi(ui, (s) => s.mode);
  const view = useUi(ui, (s) => s.view);
  const [name, setName] = useState(state.project.name);
  const [editing, setEditing] = useState(false);

  // Saat tidak sedang diketik, nama mengikuti model (misalnya setelah undo atau buka berkas).
  if (!editing && name !== state.project.name) setName(state.project.name);

  return (
    <header className="topbar">
      <div className="brand">
        Gudang3D <span>v{APP_VERSION}</span>
      </div>

      <div className="projectname">
        {state.dirty && <i className="dot" title="Ada perubahan yang belum disimpan" />}
        <input
          value={name}
          aria-label="Nama proyek"
          onFocus={() => setEditing(true)}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            setEditing(false);
            if (name.trim() && name !== state.project.name) store.dispatch(renameProject(name));
            else setName(state.project.name);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') {
              setName(state.project.name);
              (e.target as HTMLInputElement).blur();
            }
            e.stopPropagation();
          }}
        />
      </div>

      <div className="segmented" role="group" aria-label="Mode">
        <button type="button" aria-pressed={mode === 'layout'} onClick={() => run('modeLayout')}>
          Layout Gudang
        </button>
        <button type="button" aria-pressed={mode === 'model'} onClick={() => run('modeModel')}>
          Modeling
        </button>
      </div>

      <div className="segmented" role="group" aria-label="Tampilan">
        <button type="button" aria-pressed={view === '2d'} onClick={() => run('view2d')}>
          2D
        </button>
        <button type="button" aria-pressed={view === '3d'} onClick={() => run('view3d')}>
          3D
        </button>
      </div>

      <div className="divider" />

      <button type="button" className="iconbtn" title="Proyek baru (Ctrl/Cmd+N)" onClick={() => run('new')}>
        <FilePlus size={16} />
      </button>
      <button type="button" className="iconbtn" title="Buka (Ctrl/Cmd+O)" onClick={() => run('open')}>
        <FolderOpen size={16} />
      </button>
      <button type="button" className="iconbtn" title="Simpan (Ctrl/Cmd+S)" onClick={() => run('save')}>
        <Save size={16} />
      </button>
      <button type="button" className="iconbtn" title="Ekspor PNG (Ctrl/Cmd+E)" onClick={() => run('exportPng')}>
        <Image size={16} />
      </button>

      <div className="divider" />

      <button
        type="button"
        className="iconbtn"
        disabled={!state.canUndo}
        title={state.undoLabel ? `Urungkan: ${state.undoLabel}` : 'Urungkan'}
        onClick={() => run('undo')}
      >
        <Undo2 size={16} />
      </button>
      <button
        type="button"
        className="iconbtn"
        disabled={!state.canRedo}
        title={state.redoLabel ? `Ulangi: ${state.redoLabel}` : 'Ulangi'}
        onClick={() => run('redo')}
      >
        <Redo2 size={16} />
      </button>
      <button type="button" className="iconbtn" title="Tampilkan semua (Shift+Z)" onClick={() => run('zoomExtents')}>
        <Maximize size={16} />
      </button>
      <button type="button" className="iconbtn" title="Panduan singkat (F1)" onClick={() => run('help')}>
        <CircleQuestionMark size={16} />
      </button>
    </header>
  );
}
