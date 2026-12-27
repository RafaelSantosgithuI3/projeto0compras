import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GoogleCalendarEntry } from './services/googleCalendarService';

interface CalendarState {
  selectedCalendarId: string;
  selectedCalendarName: string;
  autoScheduleEnabled: boolean;
  /** Token OAuth em memória (não persistido em localStorage por segurança) */
  accessToken: string | null;
  calendars: GoogleCalendarEntry[];
  setAuthSession: (token: string, calendars: GoogleCalendarEntry[]) => void;
  selectCalendar: (id: string, name: string) => void;
  setAutoScheduleEnabled: (enabled: boolean) => void;
  disconnectGoogle: () => void;
}

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => ({
      selectedCalendarId: '',
      selectedCalendarName: '',
      autoScheduleEnabled: false,
      accessToken: null,
      calendars: [],

      setAuthSession: (accessToken, calendars) => {
        const currentId = get().selectedCalendarId;
        const stillExists = calendars.find((c) => c.id === currentId);
        const preferred = stillExists ?? calendars[0];
        set({
          accessToken,
          calendars,
          selectedCalendarId: preferred?.id ?? '',
          selectedCalendarName: preferred?.summary ?? '',
        });
      },

      selectCalendar: (selectedCalendarId, selectedCalendarName) =>
        set({ selectedCalendarId, selectedCalendarName }),

      setAutoScheduleEnabled: (autoScheduleEnabled) =>
        set({ autoScheduleEnabled }),

      disconnectGoogle: () =>
        set({
          accessToken: null,
          calendars: [],
          autoScheduleEnabled: false,
        }),
    }),
    {
      name: 'mercado-a-dois-calendar-prefs-v1',
      partialize: (state) => ({
        selectedCalendarId: state.selectedCalendarId,
        selectedCalendarName: state.selectedCalendarName,
        autoScheduleEnabled: state.autoScheduleEnabled,
      }),
    },
  ),
);
