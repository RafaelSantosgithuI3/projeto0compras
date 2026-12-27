import { create } from 'zustand';

interface SyncState {
  syncVersion: number;
  isSyncing: boolean;
  triggerResync: () => void;
  setSyncing: (syncing: boolean) => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  syncVersion: 0,
  isSyncing: false,
  triggerResync: () =>
    set((state) => ({
      syncVersion: state.syncVersion + 1,
      isSyncing: true,
    })),
  setSyncing: (isSyncing) => set({ isSyncing }),
}));
