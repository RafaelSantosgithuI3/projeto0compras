import { create } from 'zustand';
import {
  getHouseholdRepository,
  type StorageMode,
} from '@/shared/services/householdRepository';
import type {
  ItemForecastRecord,
  PurchaseHistoryEntry,
} from '@/shared/types/domain';

interface ForecastState {
  history: PurchaseHistoryEntry[];
  forecasts: ItemForecastRecord[];
  isLoading: boolean;
  setHistory: (history: PurchaseHistoryEntry[]) => void;
  setForecasts: (forecasts: ItemForecastRecord[]) => void;
  setLoading: (loading: boolean) => void;
  updateCalendarEventId: (params: {
    houseCode: string;
    mode: StorageMode;
    canonicalName: string;
    eventId: string;
  }) => Promise<void>;
}

export const useForecastStore = create<ForecastState>((set, get) => ({
  history: [],
  forecasts: [],
  isLoading: true,

  setHistory: (history) => set({ history }),
  setForecasts: (forecasts) => set({ forecasts, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),

  updateCalendarEventId: async ({ houseCode, mode, canonicalName, eventId }) => {
    const existing = get().forecasts.find((f) => f.canonicalName === canonicalName);
    if (!existing) return;

    const updated: ItemForecastRecord = {
      ...existing,
      calendarEventId: eventId,
      updatedAt: new Date().toISOString(),
    };

    // Atualização otimista
    set({
      forecasts: get().forecasts.map((f) =>
        f.canonicalName === canonicalName ? updated : f,
      ),
    });

    const repo = getHouseholdRepository(mode);
    await repo.upsertForecasts(houseCode, [updated]);
  },
}));
