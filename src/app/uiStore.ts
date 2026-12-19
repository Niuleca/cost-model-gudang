// State antarmuka (alat aktif, tampilan 2D/3D, kursor, notifikasi). Bukan bagian file proyek.
import { useSyncExternalStore } from 'react';
import type { Vec2 } from '../core/geometry';
import {
  DEFAULT_COLUMN,
  DEFAULT_RACK,
  DEFAULT_WALL,
  type AreaKind,
  type RackParams,
} from '../core/model';
import type { SnapKind } from '../core/snap';

export type ToolId =
  // bersama
  | 'select'
  | 'pan'
  | 'measure'
  | 'eraser'
  | 'rotate'
  // Mode 1: layout gudang
  | 'wall'
  | 'column'
  | 'rack'
  | 'area'
  // Mode 2: modeling
  | 'line'
  | 'rect'
  | 'pushpull';

export type ViewMode = '2d' | '3d';
export type AppMode = 'layout' | 'model';
export type RightTab = 'properti' | 'statistik' | 'layer';

/** Alat yang tersedia di tiap mode, berurutan seperti di toolbar. */
export const TOOLS_BY_MODE: Record<AppMode, readonly ToolId[]> = {
  layout: ['select', 'pan', 'wall', 'column', 'rack', 'area', 'measure', 'rotate', 'eraser'],
  model: ['select', 'pan', 'line', 'rect', 'pushpull', 'measure', 'rotate', 'eraser'],
};

/** Label, pintasan satu huruf, dan petunjuk tiap alat. */
export const TOOL_INFO: Record<ToolId, { label: string; key: string; hint: string }> = {
  select: { label: 'Pilih', key: 'V', hint: 'Klik objek. Seret untuk kotak seleksi. Shift+klik menambah.' },
  pan: { label: 'Geser', key: 'H', hint: 'Seret untuk menggeser tampilan.' },
  measure: { label: 'Ukur', key: 'T', hint: 'Klik titik awal lalu titik akhir.' },
  eraser: { label: 'Hapus', key: 'E', hint: 'Klik objek untuk menghapusnya.' },
  rotate: { label: 'Putar', key: 'Q', hint: 'Klik objek untuk memutar 90°. Shift+klik memutar balik.' },
  wall: {
    label: 'Dinding',
    key: 'W',
    hint: 'Klik tiap sudut. Enter menutup dinding, Esc batal. Ketik angka untuk panjang pasti.',
  },
  column: { label: 'Kolom', key: 'K', hint: 'Klik untuk menaruh kolom.' },
  rack: { label: 'Rack', key: 'R', hint: 'Klik untuk menaruh rack sesuai ukuran di panel kanan.' },
  area: { label: 'Area', key: 'A', hint: 'Seret untuk menggambar area staging.' },
  line: { label: 'Garis', key: 'L', hint: 'Klik tiap sudut. Kembali ke titik awal atau Enter untuk menutup bidang.' },
  rect: { label: 'Persegi', key: 'B', hint: 'Seret untuk menggambar bidang persegi.' },
  pushpull: { label: 'Tarik', key: 'P', hint: 'Klik bidang lalu geser ke atas. Ketik angka untuk tinggi pasti.' },
};

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'error';
}

export interface Defaults {
  rack: RackParams;
  wall: { thickness: number; height: number };
  column: { size: number; height: number };
  areaKind: AreaKind;
}

export interface UiState {
  mode: AppMode;
  tool: ToolId;
  view: ViewMode;
  gridSnap: boolean;
  orthoLock: boolean;
  showPallets: boolean;
  cursor: Vec2 | null;
  snapKind: SnapKind;
  hint: string;
  typed: string;
  toast: Toast | null;
  rightTab: RightTab;
  /** Di layar kecil panel kanan jadi lembar bawah yang bisa dibuka-tutup. */
  sheetOpen: boolean;
  defaults: Defaults;
  recovery: { savedAt: string } | null;
  helpOpen: boolean;
}

export class UiStore {
  private state: UiState = {
    mode: 'layout',
    tool: 'select',
    view: '2d',
    gridSnap: true,
    orthoLock: false,
    showPallets: true,
    cursor: null,
    snapKind: 'none',
    hint: '',
    typed: '',
    toast: null,
    rightTab: 'properti',
    sheetOpen: false,
    defaults: {
      rack: { ...DEFAULT_RACK },
      wall: { ...DEFAULT_WALL },
      column: { ...DEFAULT_COLUMN },
      areaKind: 'staging',
    },
    recovery: null,
    helpOpen: false,
  };
  private listeners = new Set<() => void>();
  private toastSeq = 0;

  getState = (): UiState => this.state;

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };

  set(patch: Partial<UiState>): void {
    let changed = false;
    for (const k of Object.keys(patch) as (keyof UiState)[]) {
      if (!Object.is(this.state[k], patch[k])) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  notify(text: string, kind: Toast['kind'] = 'info'): void {
    this.set({ toast: { id: ++this.toastSeq, text, kind } });
  }
}

export function useUi<T>(store: UiStore, selector: (s: UiState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}
