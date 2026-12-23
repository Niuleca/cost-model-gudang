// Penyambung semua bagian: menu, papan ketik, autosave, dan tata letak layar.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { removeObjects } from '../core/commands';
import { cloneWithNewIds, copyObjects, hasClipboard, pasteObjects } from '../core/clipboard';
import { addObjects } from '../core/commands';
import { projectBounds } from '../core/model';
import { ProjectStore } from '../core/store';
import { ErrorBoundary } from './ErrorBoundary';
import { FirstRun } from './FirstRun';
import { HelpDialog } from './HelpDialog';
import { RightPanel } from './RightPanel';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';
import { TopBar } from './TopBar';
import { type Engine, ViewportCanvas } from './ViewportCanvas';
import { AUTOSAVE_INTERVAL_MS, FileOps } from './fileOps';
import { desktop, type MenuAction } from './desktop';
import { TOOLS_BY_MODE, TOOL_INFO, UiStore, type ToolId, useUi } from './uiStore';
import { useProject } from './useProject';

/** Karakter yang boleh masuk kotak angka saat menggambar. */
const TYPED_CHARS = /^[0-9.,]$/;

export function App() {
  const store = useMemo(() => new ProjectStore(), []);
  const ui = useMemo(() => new UiStore(), []);
  const engineRef = useRef<Engine | null>(null);
  const [, setEngineReady] = useState(0);
  /** Diganti untuk membuang kanvas lama dan membuat yang baru; proyek tetap di store. */
  const [canvasKey, setCanvasKey] = useState(0);
  const resetCanvas = useCallback(() => setCanvasKey((n) => n + 1), []);
  const fileOps = useMemo(
    () => new FileOps(store, ui, () => engineRef.current?.viewport ?? null),
    [store, ui],
  );

  const state = useProject(store);
  const [firstRunDone, setFirstRunDone] = useState(false);
  const mode = useUi(ui, (s) => s.mode);
  const toast = useUi(ui, (s) => s.toast);
  const helpOpen = useUi(ui, (s) => s.helpOpen);
  const recovery = useUi(ui, (s) => s.recovery);

  // Kartu pembuka hanya selama proyek masih kosong, dan tidak menutupi tawaran pemulihan.
  const showFirstRun =
    !firstRunDone && !recovery && !helpOpen && state.project.order.length === 0;

  const onEngine = useCallback((engine: Engine | null) => {
    engineRef.current = engine;
    setEngineReady((n) => n + 1);
  }, []);

  const duplicate = useCallback(() => engineRef.current?.controller.duplicateSelection(), []);

  // ---- Aksi menu ----
  const run = useCallback(
    (action: MenuAction): void => {
      const engine = engineRef.current;
      const controller = engine?.controller;
      switch (action) {
        case 'new':
          void fileOps.newProject();
          return;
        case 'open':
          void fileOps.open();
          return;
        case 'save':
          void fileOps.save();
          return;
        case 'saveAs':
          void fileOps.saveAs();
          return;
        case 'exportPng':
          void fileOps.exportPng();
          return;
        case 'undo':
          controller?.cancel();
          store.undo();
          return;
        case 'redo':
          store.redo();
          return;
        case 'delete': {
          const sel = store.getState().selection;
          if (sel.length > 0) store.dispatch(removeObjects([...sel]));
          return;
        }
        case 'copy': {
          const sel = store.getState().selection;
          const objs = sel.map((id) => store.getState().project.objects[id]).filter((o) => o !== undefined);
          if (objs.length > 0) {
            copyObjects(objs);
            ui.notify(`${objs.length} objek disalin.`, 'ok');
          }
          return;
        }
        case 'paste': {
          if (!hasClipboard()) return;
          const objs = pasteObjects();
          if (objs.length === 0) return;
          store.dispatch(addObjects(objs, objs.length === 1 ? 'Tempel objek' : `Tempel ${objs.length} objek`));
          store.select(objs.map((o) => o.id));
          return;
        }
        case 'duplicate':
          duplicate();
          return;
        case 'selectAll':
          store.selectAll();
          return;
        case 'view2d':
          ui.set({ view: '2d' });
          return;
        case 'view3d':
          ui.set({ view: '3d' });
          return;
        case 'zoomExtents':
          engine?.viewport.zoomToFit(projectBounds(store.getState().project));
          return;
        case 'toggleGridSnap':
          ui.set({ gridSnap: !ui.getState().gridSnap });
          return;
        case 'togglePallets':
          ui.set({ showPallets: !ui.getState().showPallets });
          return;
        case 'modeLayout':
        case 'modeModel': {
          const next = action === 'modeLayout' ? 'layout' : 'model';
          controller?.cancel();
          // Alat yang tidak ada di mode tujuan diganti alat Pilih.
          const tool = TOOLS_BY_MODE[next].includes(ui.getState().tool) ? ui.getState().tool : 'select';
          ui.set({ mode: next, tool, hint: TOOL_INFO[tool].hint });
          return;
        }
        case 'help':
          ui.set({ helpOpen: !ui.getState().helpOpen });
          return;
      }
    },
    [fileOps, store, ui, duplicate],
  );

  // ---- Menu dari proses utama ----
  useEffect(() => desktop.onMenu(run), [run]);
  useEffect(() => desktop.onOpenPath((p) => void fileOps.openPath(p)), [fileOps]);
  useEffect(
    () =>
      desktop.onCloseRequest(() => {
        void fileOps.save().then((ok) => {
          if (ok) desktop.allowClose();
        });
      }),
    [fileOps],
  );

  // ---- Status "belum disimpan" dikirim ke jendela ----
  useEffect(() => {
    desktop.setDirty(state.dirty);
  }, [state.dirty]);

  // ---- Autosave berkala ----
  useEffect(() => {
    const t = setInterval(() => void fileOps.autosave(), AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(t);
  }, [fileOps]);

  // ---- Cek pemulihan sekali saat mulai ----
  useEffect(() => {
    void fileOps.checkRecovery();
  }, [fileOps]);

  // ---- Toast hilang sendiri ----
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => ui.set({ toast: null }), 2600);
    return () => clearTimeout(t);
  }, [toast, ui]);

  // ---- Papan ketik ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      // Jangan rebut tombol saat pengguna mengetik di isian.
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
      const controller = engineRef.current?.controller;
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        if (ui.getState().helpOpen) ui.set({ helpOpen: false });
        else controller?.cancel();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (controller?.applyTyped()) return;
        controller?.finishPolyline(true);
        return;
      }
      if (e.key === 'Backspace' && ui.getState().typed) {
        e.preventDefault();
        ui.set({ typed: ui.getState().typed.slice(0, -1) });
        return;
      }
      if (!mod && TYPED_CHARS.test(e.key)) {
        ui.set({ typed: ui.getState().typed + e.key });
        return;
      }
      if (!mod && (e.key === 'm' || e.key === 'c') && ui.getState().typed) {
        ui.set({ typed: ui.getState().typed + e.key });
        return;
      }

      // Pintasan berkas/edit juga aktif di browser (di Electron menu yang menangani).
      if (mod) {
        const map: Record<string, MenuAction> = {
          n: 'new',
          o: 'open',
          s: e.shiftKey ? 'saveAs' : 'save',
          e: 'exportPng',
          z: e.shiftKey ? 'redo' : 'undo',
          y: 'redo',
          c: 'copy',
          v: 'paste',
          d: 'duplicate',
          a: 'selectAll',
          g: 'toggleGridSnap',
          p: 'togglePallets',
          '1': 'view2d',
          '2': 'view3d',
        };
        const action = map[e.key.toLowerCase()];
        if (action) {
          e.preventDefault();
          run(action);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        run('delete');
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        run('help');
        return;
      }
      if (e.key === 'Z' && e.shiftKey) {
        run('zoomExtents');
        return;
      }

      // Pintasan satu huruf untuk alat, hanya yang ada di mode aktif.
      const current = ui.getState().mode;
      const found = TOOLS_BY_MODE[current].find((t: ToolId) => TOOL_INFO[t].key.toLowerCase() === e.key.toLowerCase());
      if (found) {
        controller?.cancel();
        ui.set({ tool: found, hint: TOOL_INFO[found].hint });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, ui]);

  return (
    <div className="app">
      <TopBar store={store} ui={ui} run={run} />
      <Toolbar ui={ui} />
      <ErrorBoundary
        key={canvasKey}
        message="Pekerjaan Anda masih ada. Tekan Coba lagi untuk menampilkannya kembali."
        onRetry={resetCanvas}
      >
        <ViewportCanvas store={store} ui={ui} onEngine={onEngine} onReset={resetCanvas} />
      </ErrorBoundary>
      <RightPanel store={store} ui={ui} onDuplicate={duplicate} />
      <StatusBar ui={ui} />

      {toast && (
        <div className={`toast ${toast.kind}`} key={toast.id} role="status">
          {toast.text}
        </div>
      )}

      {recovery && (
        <div className="recovery" role="alertdialog">
          <span>
            Ada pekerjaan yang belum disimpan dari{' '}
            {new Date(recovery.savedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.
          </span>
          <button type="button" className="btn" onClick={() => void fileOps.restoreRecovery()}>
            Pulihkan
          </button>
          <button type="button" className="btn" onClick={() => void fileOps.discardRecovery()}>
            Abaikan
          </button>
        </div>
      )}

      {showFirstRun && (
        <FirstRun
          store={store}
          ui={ui}
          onLoaded={() => {
            setFirstRunDone(true);
            engineRef.current?.viewport.zoomToFit(projectBounds(store.getState().project));
          }}
          onDismiss={() => setFirstRunDone(true)}
        />
      )}

      {helpOpen && <HelpDialog mode={mode} onClose={() => ui.set({ helpOpen: false })} />}
    </div>
  );
}

export { cloneWithNewIds };
