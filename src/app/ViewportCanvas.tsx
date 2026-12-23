// Kanvas tampilan: membuat mesin Three.js, menyambungkan tetikus ke alat gambar,
// dan menggambar lapisan bantu (kotak seleksi, angka yang diketik) di atas kanvas.
import { useCallback, useEffect, useRef, useState } from 'react';
import { projectBounds } from '../core/model';
import type { ProjectStore } from '../core/store';
import { Viewport } from '../view/viewport';
import { ToolController } from './toolController';
import { type UiStore, useUi } from './uiStore';
import { useProject } from './useProject';

export interface Engine {
  viewport: Viewport;
  controller: ToolController;
}

interface Props {
  store: ProjectStore;
  ui: UiStore;
  onEngine: (engine: Engine | null) => void;
  /** Meminta kanvas dibuat ulang karena GPU tidak pulih sendiri. */
  onReset: () => void;
}

/** Lama menunggu GPU pulih sendiri sebelum kanvas dibuat ulang. */
const GL_RETRY_MS = 2500;

/** Tombol tetikus tengah atau kanan, atau tombol spasi: selalu menggeser/memutar tampilan. */
type NavMode = 'none' | 'pan' | 'orbit';

export function ViewportCanvas({ store, ui, onEngine, onReset }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const navRef = useRef<{ mode: NavMode; x: number; y: number }>({ mode: 'none', x: 0, y: 0 });
  /** Jari yang sedang menyentuh layar, untuk mengenali gerakan dua jari. */
  const touchRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{ dist: number; mid: { x: number; y: number } } | null>(null);
  const [, forceDraw] = useState(0);
  const [glLost, setGlLost] = useState(false);
  const [glError, setGlError] = useState<string | null>(null);

  const state = useProject(store);
  const view = useUi(ui, (s) => s.view);
  const tool = useUi(ui, (s) => s.tool);
  const showPallets = useUi(ui, (s) => s.showPallets);
  const typed = useUi(ui, (s) => s.typed);

  // Mesin dibuat sekali saat kanvas siap.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let viewport: Viewport;
    try {
      viewport = new Viewport(canvas);
    } catch (err) {
      // Komputer tanpa dukungan WebGL (driver kartu grafis lama atau dimatikan).
      // Lebih baik memberi tahu daripada menampilkan layar kosong.
      setGlError((err as Error).message || 'WebGL tidak tersedia.');
      return;
    }
    const controller = new ToolController(store, ui, viewport);
    controller.onChange = () => forceDraw((n) => n + 1);
    const engine: Engine = { viewport, controller };
    engineRef.current = engine;
    onEngine(engine);

    const wrap = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const r = wrap.getBoundingClientRect();
      viewport.setSize(r.width, r.height, window.devicePixelRatio);
    });
    ro.observe(wrap);
    const r = wrap.getBoundingClientRect();
    viewport.setSize(r.width, r.height, window.devicePixelRatio);
    // Kanvas yang dibuat ulang setelah GPU gagal langsung menampilkan proyek yang terbuka.
    const open = store.getState().project;
    if (open.order.length > 0) viewport.zoomToFit(projectBounds(open));

    // GPU bisa melepas gambar kapan saja (memori habis, aplikasi lama di latar).
    // Biasanya pulih sendiri; kalau tidak, kanvas dibuat ulang. Proyek ada di store, jadi aman.
    let retry: ReturnType<typeof setTimeout> | undefined;
    viewport.onContextChange = (lost) => {
      clearTimeout(retry);
      controller.cancel();
      setGlLost(lost);
      if (lost) retry = setTimeout(onReset, GL_RETRY_MS);
    };

    return () => {
      clearTimeout(retry);
      ro.disconnect();
      onEngine(null);
      engineRef.current = null;
      viewport.dispose();
    };
    // Sengaja hanya sekali: store dan ui tidak pernah diganti selama aplikasi hidup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Isi scene dibangun ulang setiap model, seleksi, atau pilihan tampilan berubah.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const shown = state.preview ?? state.project;
    engine.viewport.setContent(shown, {
      showPallets,
      selection: new Set(state.selection),
    });
  }, [state.project, state.preview, state.selection, showPallets, view]);

  useEffect(() => {
    engineRef.current?.viewport.setMode(view);
    // Material 2D dan 3D berbeda, jadi scene dibangun ulang lewat efek di atas.
  }, [view]);

  const pointerInfo = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current!;
    const rect = e.currentTarget.getBoundingClientRect();
    const screen = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    return { world: engine.viewport.screenToWorld(screen.x, screen.y), screen, shift: e.shiftKey, alt: e.altKey };
  }, []);

  /** Jarak dan titik tengah antara dua jari, untuk cubit dan geser. */
  const twoFingerState = (): { dist: number; mid: { x: number; y: number } } | null => {
    const pts = [...touchRef.current.values()];
    if (pts.length < 2) return null;
    const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const engine = engineRef.current;
    if (!engine) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (e.pointerType === 'touch') {
      touchRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Jari kedua menyentuh: batalkan gambar yang sedang berjalan dan masuk mode navigasi.
      if (touchRef.current.size === 2) {
        engine.controller.cancel();
        gestureRef.current = twoFingerState();
        navRef.current = { mode: 'none', x: 0, y: 0 };
        return;
      }
      if (touchRef.current.size > 2) return;
    }

    const navByButton =
      e.button === 1 ? 'pan' : e.button === 2 ? (view === '3d' ? 'orbit' : 'pan') : tool === 'pan' ? 'pan' : 'none';
    if (navByButton !== 'none') {
      navRef.current = { mode: navByButton, x: e.clientX, y: e.clientY };
      return;
    }
    engine.controller.pointerDown(pointerInfo(e), e.button);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const engine = engineRef.current;
    if (!engine) return;

    if (e.pointerType === 'touch' && touchRef.current.has(e.pointerId)) {
      touchRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Dua jari: cubit untuk zoom, geser untuk menggeser (2D) atau memutar (3D).
    const prev = gestureRef.current;
    if (prev && touchRef.current.size >= 2) {
      const now = twoFingerState();
      if (!now) return;
      gestureRef.current = now;
      if (now.dist > 1 && prev.dist > 1) {
        const rect = e.currentTarget.getBoundingClientRect();
        engine.viewport.zoomAt(now.mid.x - rect.left, now.mid.y - rect.top, prev.dist / now.dist);
      }
      const dx = now.mid.x - prev.mid.x;
      const dy = now.mid.y - prev.mid.y;
      if (view === '3d') engine.viewport.orbit(dx, dy);
      else engine.viewport.pan(dx, dy);
      return;
    }
    if (touchRef.current.size > 1) return;

    const nav = navRef.current;
    if (nav.mode !== 'none') {
      const dx = e.clientX - nav.x;
      const dy = e.clientY - nav.y;
      navRef.current = { ...nav, x: e.clientX, y: e.clientY };
      if (nav.mode === 'pan') engine.viewport.pan(dx, dy);
      else engine.viewport.orbit(dx, dy);
      return;
    }
    engine.controller.pointerMove(pointerInfo(e));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const engine = engineRef.current;
    if (!engine) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);

    if (e.pointerType === 'touch') {
      const wasGesture = touchRef.current.size >= 2;
      touchRef.current.delete(e.pointerId);
      if (touchRef.current.size < 2) gestureRef.current = null;
      // Jari terakhir dari gerakan dua jari: jangan dianggap ketukan memilih objek.
      if (wasGesture) {
        navRef.current = { mode: 'none', x: 0, y: 0 };
        return;
      }
    }

    if (navRef.current.mode !== 'none') {
      navRef.current = { mode: 'none', x: 0, y: 0 };
      return;
    }
    engine.controller.pointerUp(pointerInfo(e), e.button);
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const factor = Math.exp(e.deltaY * 0.0014);
    engine.viewport.zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
  };

  // Tampilan awal diepaskan ke isi proyek saat proyek dimuat dari berkas.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (Object.keys(state.project.objects).length > 0 && state.version <= 1) {
      engine.viewport.zoomToFit(projectBounds(state.project));
    }
  }, [state.project, state.version]);

  const box = engineRef.current?.controller.boxSelectScreen ?? null;

  if (glError) {
    return (
      <div className="viewwrap" ref={wrapRef}>
        <div className="glerror">
          <h3>Tampilan 3D tidak bisa dijalankan di komputer ini</h3>
          <p>
            Aplikasi butuh WebGL, yang disediakan kartu grafis. Biasanya ini terjadi karena driver kartu grafis
            belum diperbarui, atau akselerasi perangkat keras dimatikan.
          </p>
          <p>Yang bisa dicoba: perbarui driver kartu grafis, lalu buka aplikasi ini lagi.</p>
          <code>{glError}</code>
        </div>
      </div>
    );
  }

  return (
    <div className="viewwrap" ref={wrapRef}>
      <canvas
        className="view"
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
      {box && (
        <div
          className={box.mode === 'crossing' ? 'selbox crossing' : 'selbox'}
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        />
      )}
      <div className="viewbadge">
        <span>{view === '2d' ? 'Tampak atas' : 'Tampak 3D'}</span>
        <span>mm · Z ke atas</span>
      </div>
      {glLost && (
        <div className="gllost" role="status">
          Memulihkan tampilan… Pekerjaan Anda aman.
        </div>
      )}
      {typed && <div className="typedbadge">{typed}</div>}
    </div>
  );
}
