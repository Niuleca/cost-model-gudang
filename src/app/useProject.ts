// Jembatan React ke ProjectStore. useSyncExternalStore memastikan komponen ikut
// tergambar ulang setiap kali state dokumen berubah.
import { useSyncExternalStore } from 'react';
import type { ProjectState, ProjectStore } from '../core/store';

export function useProject(store: ProjectStore): ProjectState {
  return useSyncExternalStore(store.subscribe, store.getState);
}
