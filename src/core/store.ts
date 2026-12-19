// Penyimpan state dokumen: proyek, seleksi, undo/redo, penanda "belum disimpan".
// Tidak bergantung pada React/DOM; React membacanya lewat useSyncExternalStore.
import type { Command } from './commands';
import { type Project, createProject } from './model';

export interface ProjectState {
  /** Proyek yang sudah dikomit (basis undo/redo). */
  project: Project;
  /** Proyek sementara saat menyeret objek; tidak masuk riwayat. */
  preview: Project | null;
  selection: readonly string[];
  dirty: boolean;
  filePath: string | null;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  version: number;
}

interface HistoryEntry {
  label: string;
  project: Project;
}

type Patch = {
  project?: Project;
  preview?: Project | null;
  selection?: readonly string[];
  filePath?: string | null;
};

export const HISTORY_LIMIT = 200;

export class ProjectStore {
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  private listeners = new Set<() => void>();
  private saved: Project;
  private state: ProjectState;

  constructor(project: Project = createProject()) {
    this.saved = project;
    this.state = {
      project,
      preview: null,
      selection: [],
      dirty: false,
      filePath: null,
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
      version: 0,
    };
  }

  getState = (): ProjectState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Proyek yang sedang ditampilkan (pratinjau bila ada). */
  get display(): Project {
    return this.state.preview ?? this.state.project;
  }

  private emit(patch: Patch): void {
    const prev = this.state;
    const project = patch.project ?? prev.project;
    const wanted = patch.selection ?? prev.selection;
    const selection = wanted.filter((id) => project.objects[id] !== undefined);
    const top = this.past[this.past.length - 1];
    const next = this.future[this.future.length - 1];
    this.state = {
      project,
      preview: patch.preview !== undefined ? patch.preview : prev.preview,
      selection,
      dirty: project !== this.saved,
      filePath: patch.filePath !== undefined ? patch.filePath : prev.filePath,
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      undoLabel: top?.label ?? null,
      redoLabel: next?.label ?? null,
      version: prev.version + 1,
    };
    for (const l of this.listeners) l();
  }

  /** Menjalankan command. Mengembalikan false bila tidak ada perubahan (tidak masuk riwayat). */
  dispatch(cmd: Command): boolean {
    const cur = this.state.project;
    const next = cmd.apply(cur);
    if (next === cur) {
      if (this.state.preview) this.emit({ preview: null });
      return false;
    }
    this.past.push({ label: cmd.label, project: cur });
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.emit({ project: next, preview: null });
    return true;
  }

  undo(): boolean {
    const entry = this.past.pop();
    if (!entry) return false;
    this.future.push({ label: entry.label, project: this.state.project });
    this.emit({ project: entry.project, preview: null });
    return true;
  }

  redo(): boolean {
    const entry = this.future.pop();
    if (!entry) return false;
    this.past.push({ label: entry.label, project: this.state.project });
    this.emit({ project: entry.project, preview: null });
    return true;
  }

  setPreview(preview: Project | null): void {
    if (preview === null && this.state.preview === null) return;
    this.emit({ preview });
  }

  select(ids: readonly string[]): void {
    this.emit({ selection: [...new Set(ids)] });
  }

  toggleSelect(id: string): void {
    const cur = this.state.selection;
    this.select(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  }

  selectAll(): void {
    const p = this.state.project;
    this.select(p.order.filter((id) => p.layers[p.objects[id]!.layer].visible));
  }

  clearSelection(): void {
    if (this.state.selection.length > 0) this.select([]);
  }

  /** Memuat proyek (baru/dibuka dari file): riwayat dikosongkan, status "tersimpan". */
  load(project: Project, filePath: string | null = null): void {
    this.saved = project;
    this.past = [];
    this.future = [];
    this.emit({ project, preview: null, selection: [], filePath });
  }

  newProject(name?: string): void {
    this.load(createProject(name), null);
  }

  markSaved(filePath?: string | null): void {
    this.saved = this.state.project;
    this.emit({ filePath: filePath !== undefined ? filePath : this.state.filePath });
  }
}
