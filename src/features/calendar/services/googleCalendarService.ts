import { z } from 'zod';
import { env, isGoogleCalendarConfigured } from '@/config/env';
import type { ItemForecastRecord } from '@/shared/types/domain';
import { computeReminderDate, type CalendarEventInput } from './icsGenerator';

const GOOGLE_GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar';

const GoogleCalendarEntrySchema = z.object({
  id: z.string(),
  summary: z.string(),
  primary: z.boolean().optional(),
  accessRole: z.string().optional(),
  backgroundColor: z.string().optional(),
});

const GoogleCalendarListResponseSchema = z.object({
  items: z.array(GoogleCalendarEntrySchema).default([]),
});

const GoogleEventResponseSchema = z.object({
  id: z.string(),
  htmlLink: z.string().optional(),
});

export type GoogleCalendarEntry = z.infer<typeof GoogleCalendarEntrySchema>;

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (err: { message?: string }) => void;
  }) => {
    requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Ambiente sem browser.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GOOGLE_GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error('Falha ao carregar Google Identity Services.'));
      document.head.appendChild(script);
    });
  }
  return gisScriptPromise;
}

export async function requestGoogleCalendarToken(): Promise<string> {
  if (!isGoogleCalendarConfigured || !env.VITE_GOOGLE_CLIENT_ID) {
    throw new Error(
      'VITE_GOOGLE_CLIENT_ID não configurado no .env. Use o modo rápido sem login.',
    );
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services indisponível.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: env.VITE_GOOGLE_CLIENT_ID!,
      scope: CALENDAR_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description || response.error || 'Autorização cancelada.',
            ),
          );
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || 'Popup do Google fechado ou bloqueado.'));
      },
    });

    client.requestAccessToken({ prompt: 'consent' });
  });
}

export async function listWritableGoogleCalendars(
  accessToken: string,
): Promise<GoogleCalendarEntry[]> {
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!res.ok) {
    throw new Error(`Erro ao listar calendários (${res.status}).`);
  }

  const json: unknown = await res.json();
  const parsed = GoogleCalendarListResponseSchema.parse(json);

  // Prioriza calendário "Família" / "Family"
  return parsed.items.sort((a, b) => {
    const aFamily = /famil/i.test(a.summary) ? 1 : 0;
    const bFamily = /famil/i.test(b.summary) ? 1 : 0;
    if (aFamily !== bFamily) return bFamily - aFamily;
    if (a.primary && !b.primary) return -1;
    if (!a.primary && b.primary) return 1;
    return a.summary.localeCompare(b.summary, 'pt-BR');
  });
}

/**
 * Cria ou atualiza (usando calendarEventId para evitar duplicatas) um evento
 * 2 dias antes de nextPredictedDate com título "🛒 Repor: [Item]" e lembrete push.
 */
export async function upsertForecastCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  forecast: ItemForecastRecord;
}): Promise<{ eventId: string; htmlLink?: string }> {
  const { accessToken, calendarId, forecast } = params;
  const startDate = computeReminderDate(forecast.nextPredictedDate);

  const event: CalendarEventInput = {
    title: `🛒 Repor: ${forecast.displayName}`,
    description: `${forecast.aiNote}\n\nCiclo médio: ~${forecast.averageCycleDays} dias.\nQuantidade habitual: ${forecast.lastQuantity} ${forecast.unit}.`,
    location: 'Supermercado',
    startDate,
    durationMinutes: 30,
    reminderMinutesBefore: 30,
  };

  const endDate = new Date(
    event.startDate.getTime() + event.durationMinutes * 60_000,
  );
  const timeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';

  const body = {
    summary: event.title,
    location: event.location,
    description: event.description,
    start: { dateTime: event.startDate.toISOString(), timeZone },
    end: { dateTime: endDate.toISOString(), timeZone },
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 30 }],
    },
  };

  const baseUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

  // Se já existe calendarEventId, tenta atualizar via PATCH (evita duplicatas)
  if (forecast.calendarEventId) {
    const patchRes = await fetch(
      `${baseUrl}/${encodeURIComponent(forecast.calendarEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    );

    if (patchRes.ok) {
      const data = GoogleEventResponseSchema.parse(await patchRes.json());
      return { eventId: data.id, htmlLink: data.htmlLink };
    }
  }

  // Caso contrário, cria novo evento
  const postRes = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!postRes.ok) {
    throw new Error(`Falha ao agendar no Google Calendar (${postRes.status}).`);
  }

  const data = GoogleEventResponseSchema.parse(await postRes.json());
  return { eventId: data.id, htmlLink: data.htmlLink };
}
