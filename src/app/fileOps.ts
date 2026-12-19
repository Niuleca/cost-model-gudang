// Operasi berkas: proyek baru, buka, simpan, simpan sebagai, ekspor PNG, dan autosave.
// Semua lewat jembatan desktop supaya logikanya sama di Electron maupun browser.
import { ProjectFileError, parseProject, serializeProject } from '../core/serialization';
import type { ProjectStore } from '../core/store';
import type { Viewport } from '../view/viewport';
import { desktop } from './desktop';
import type { UiStore } from './uiStore';

/** Jeda autosave. Cukup sering untuk aman, cukup jarang untuk tidak mengganggu. */
export const AUTOSAVE_INTERVAL_MS = 20_000;

export class FileOps {
  constructor(
    private store: ProjectStore,
    private ui: UiStore,
    private getViewport: () => Viewport | null,
  ) {}

  /** Nama berkas usulan, diambil dari nama proyek. */
  private suggestedName(): string {
    return this.store
      .getState()
      .project.name.replace(/[^\p{L}\p{N} ._-]/gu, '')
      .trim()
      .slice(0, 60) || 'Proyek';
  }

  private async confirmLoseChanges(): Promise<boolean> {
    if (!this.store.getState().dirty) return true;
    return desktop.confirmDiscard('Ada perubahan yang belum disimpan. Lanjutkan tanpa menyimpan?');
  }

  async newProject(): Promise<void> {
    if (!(await this.confirmLoseChanges())) return;
    this.store.newProject();
    await desktop.autosaveClear();
    this.getViewport()?.zoomToFit(null);
    this.ui.notify('Proyek baru dibuat.', 'ok');
  }

  async open(): Promise<void> {
    if (!(await this.confirmLoseChanges())) return;
    const res = await desktop.openDialog();
    if (!res) return;
    this.loadText(res.text, res.path);
  }

  /** Dipakai juga saat berkas dibuka lewat klik dua kali di Finder / Explorer. */
  async openPath(filePath: string): Promise<void> {
    if (!(await this.confirmLoseChanges())) return;
    try {
      const res = await desktop.readFile(filePath);
      if (!res) {
        this.ui.notify('Berkas tidak bisa dibaca.', 'error');
        return;
      }
      this.loadText(res.text, res.path);
    } catch (err) {
      this.ui.notify(`Gagal membuka berkas: ${(err as Error).message}`, 'error');
    }
  }

  private loadText(text: string, filePath: string | null): void {
    try {
      const project = parseProject(text);
      this.store.load(project, filePath);
      this.ui.notify(`Proyek "${project.name}" dibuka.`, 'ok');
    } catch (err) {
      const message = err instanceof ProjectFileError ? err.message : 'Berkas tidak bisa dibaca.';
      this.ui.notify(message, 'error');
      void desktop.showMessage('Gagal membuka proyek', message);
    }
  }

  /** Menyimpan ke berkas yang sedang dibuka; kalau belum ada, minta lokasi dulu. */
  async save(): Promise<boolean> {
    const { filePath } = this.store.getState();
    if (!filePath) return this.saveAs();
    return this.writeTo(filePath);
  }

  async saveAs(): Promise<boolean> {
    const target = await desktop.saveDialog(this.suggestedName());
    if (!target) return false;
    return this.writeTo(target);
  }

  private async writeTo(filePath: string): Promise<boolean> {
    try {
      const text = serializeProject(this.store.getState().project);
      const ok = await desktop.writeFile(filePath, text);
      if (!ok) throw new Error('penulisan ditolak');
      this.store.markSaved(filePath);
      await desktop.autosaveClear();
      this.ui.notify('Tersimpan.', 'ok');
      return true;
    } catch (err) {
      const message = (err as Error).message;
      this.ui.notify(`Gagal menyimpan: ${message}`, 'error');
      void desktop.showMessage('Gagal menyimpan proyek', message);
      return false;
    }
  }

  async exportPng(): Promise<void> {
    const viewport = this.getViewport();
    if (!viewport) return;
    try {
      const dataUrl = viewport.captureDataUrl();
      const saved = await desktop.exportPng(dataUrl, this.suggestedName());
      if (saved) this.ui.notify('Gambar diekspor.', 'ok');
    } catch (err) {
      this.ui.notify(`Gagal mengekspor gambar: ${(err as Error).message}`, 'error');
    }
  }

  /** Menulis autosave bila ada perubahan. Dipanggil berkala oleh App. */
  async autosave(): Promise<void> {
    const state = this.store.getState();
    if (!state.dirty) return;
    try {
      await desktop.autosaveWrite({
        savedAt: new Date().toISOString(),
        text: serializeProject(state.project),
        filePath: state.filePath,
      });
    } catch {
      // Autosave bukan hal wajib: kegagalan tidak boleh mengganggu pekerjaan.
    }
  }

  /** Mengecek apakah ada autosave dari sesi sebelumnya yang bisa dipulihkan. */
  async checkRecovery(): Promise<void> {
    try {
      const saved = await desktop.autosaveRead();
      if (saved) this.ui.set({ recovery: { savedAt: saved.savedAt } });
    } catch {
      /* diabaikan */
    }
  }

  async restoreRecovery(): Promise<void> {
    const saved = await desktop.autosaveRead();
    this.ui.set({ recovery: null });
    if (!saved) return;
    try {
      const project = parseProject(saved.text);
      this.store.load(project, saved.filePath);
      this.getViewport()?.zoomToFit(null);
      this.ui.notify('Pekerjaan terakhir dipulihkan.', 'ok');
    } catch {
      this.ui.notify('Data pemulihan rusak, tidak bisa dipakai.', 'error');
      await desktop.autosaveClear();
    }
  }

  async discardRecovery(): Promise<void> {
    this.ui.set({ recovery: null });
    await desktop.autosaveClear();
  }
}
