import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isFirebaseConfigured } from '@/config/env';
import type { StorageMode } from '@/shared/services/householdRepository';
import { normalizeHouseCode } from '@/shared/utils/normalizeText';

export interface SessionState {
  userName: string;
  houseCode: string;
  mode: StorageMode;
  isAuthenticated: boolean;
  login: (params: { userName: string; houseCode: string; mode?: StorageMode }) => void;
  updateProfile: (params: { userName: string; houseCode: string }) => void;
  enterDemoQuick: () => void;
  logout: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      userName: '',
      houseCode: '',
      mode: isFirebaseConfigured ? 'firebase' : 'demo',
      isAuthenticated: false,
      login: ({ userName, houseCode, mode }) => {
        const resolvedMode: StorageMode =
          mode ?? (isFirebaseConfigured ? 'firebase' : 'demo');
        set({
          userName: userName.trim(),
          houseCode: normalizeHouseCode(houseCode),
          mode: isFirebaseConfigured ? resolvedMode : 'demo',
          isAuthenticated: true,
        });
      },
      updateProfile: ({ userName, houseCode }) => {
        set({
          userName: userName.trim(),
          houseCode: normalizeHouseCode(houseCode),
        });
      },
      enterDemoQuick: () => {
        set({
          userName: 'Rafael',
          houseCode: 'CASA-2026',
          mode: 'demo',
          isAuthenticated: true,
        });
      },
      logout: () => {
        set({ isAuthenticated: false });
      },
    }),
    {
      name: 'mercado-a-dois-session-v2',
    },
  ),
);
