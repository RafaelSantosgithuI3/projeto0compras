import { useState } from 'react';
import { Calendar, Download, ExternalLink, CheckCircle2 } from 'lucide-react';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { useToastStore } from '@/shared/components/Toast';
import type { ItemForecastRecord } from '@/shared/types/domain';
import { formatShortDate } from '@/shared/utils/dateUtils';
import { useCalendarStore } from './calendarStore';
import { upsertForecastCalendarEvent } from './services/googleCalendarService';
import {
  buildGoogleCalendarTemplateUrl,
  computeReminderDate,
  downloadIcsFile,
} from './services/icsGenerator';

interface QuickReminderSheetProps {
  forecast: ItemForecastRecord | null;
  onClose: () => void;
  onCalendarEventSaved?: (canonicalName: string, eventId: string) => Promise<void>;
}

export function QuickReminderSheet({
  forecast,
  onClose,
  onCalendarEventSaved,
}: QuickReminderSheetProps) {
  const { accessToken, selectedCalendarId, selectedCalendarName } = useCalendarStore();
  const showToast = useToastStore((s) => s.showToast);
  const [savingOAuth, setSavingOAuth] = useState(false);

  if (!forecast) return null;

  const reminderDate = computeReminderDate(forecast.nextPredictedDate);
  const eventInput = {
    title: `🛒 Repor: ${forecast.displayName}`,
    description: `${forecast.aiNote}\n\nCiclo médio: ~${forecast.averageCycleDays} dias.\nQuantidade sugerida: ${forecast.lastQuantity} ${forecast.unit}.`,
    location: 'Supermercado',
    startDate: reminderDate,
    durationMinutes: 30,
    reminderMinutesBefore: 30,
  };

  const googleTemplateUrl = buildGoogleCalendarTemplateUrl(eventInput);

  const handleSaveDirectGoogle = async () => {
    if (!accessToken || !selectedCalendarId) return;
    setSavingOAuth(true);
    try {
      const res = await upsertForecastCalendarEvent({
        accessToken,
        calendarId: selectedCalendarId,
        forecast,
      });
      if (onCalendarEventSaved) {
        await onCalendarEventSaved(forecast.canonicalName, res.eventId);
      }
      showToast(
        `Lembrete salvo em "${selectedCalendarName || 'Google Calendar'}"!`,
        'success',
      );
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao salvar no Google Calendar.',
        'error',
      );
    } finally {
      setSavingOAuth(false);
    }
  };

  const handleDownloadIcs = () => {
    downloadIcsFile(eventInput, `repor-${forecast.canonicalName}.ics`);
    showToast('Arquivo .ics baixado (compatível com Calendário Samsung)!', 'success');
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(forecast)}
      onClose={onClose}
      title="Lembrar no Calendário"
      subtitle={`🛒 Repor: ${forecast.displayName} • Lembrete em ${formatShortDate(reminderDate.toISOString())} às 09:00`}
    >
      <div className="space-y-3">
        <div className="rounded-2xl bg-[#3c3c3c] border border-[#4a4a4a] p-3.5 text-xs text-[#b0b0b0] leading-relaxed">
          <p className="text-[#f5f5f5] font-semibold mb-1">{eventInput.title}</p>
          <p>{forecast.aiNote}</p>
        </div>

        {accessToken && selectedCalendarId ? (
          <Button
            fullWidth
            onClick={() => void handleSaveDirectGoogle()}
            isLoading={savingOAuth}
          >
            <CheckCircle2 className="h-4 w-4" />
            Salvar em &ldquo;{selectedCalendarName || 'Família'}&rdquo; (OAuth)
          </Button>
        ) : null}

        <a
          href={googleTemplateUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="w-full min-h-12 px-4 rounded-xl bg-[#3c3c3c] hover:bg-[#454545] border border-[#4a4a4a] text-[#f5f5f5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Calendar className="h-4 w-4 text-[#10b981]" />
          Abrir no Google Calendar (sem login)
          <ExternalLink className="h-3.5 w-3.5 text-[#b0b0b0]" />
        </a>

        <Button variant="secondary" fullWidth onClick={handleDownloadIcs}>
          <Download className="h-4 w-4 text-[#10b981]" />
          Baixar .ics (Calendário da Samsung)
        </Button>
      </div>
    </BottomSheet>
  );
}
