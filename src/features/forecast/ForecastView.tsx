import { useMemo, useState } from 'react';
import {
  Sparkles,
  CalendarPlus,
  Plus,
  Check,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { isGeminiConfigured } from '@/config/env';
import { useSessionStore } from '@/features/auth/sessionStore';
import { QuickReminderSheet } from '@/features/calendar/QuickReminderSheet';
import { useShoppingStore } from '@/features/shopping-list/shoppingStore';
import { Button } from '@/shared/components/Button';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useToastStore } from '@/shared/components/Toast';
import { CATEGORIES, type ItemForecastRecord } from '@/shared/types/domain';
import { cn } from '@/shared/utils/cn';
import {
  daysBetween,
  formatRelativeDays,
  formatShortDate,
} from '@/shared/utils/dateUtils';
import { normalizeText } from '@/shared/utils/normalizeText';
import { useForecastStore } from './historyStore';

interface EnrichedForecast {
  record: ItemForecastRecord;
  daysUntilNext: number;
  status: 'critico' | 'alerta' | 'ok';
  progressPercent: number;
  alreadyInList: boolean;
}

export function ForecastView() {
  const { userName, houseCode, mode } = useSessionStore();
  const { forecasts, updateCalendarEventId } = useForecastStore();
  const { items: shoppingItems, addItem } = useShoppingStore();
  const showToast = useToastStore((s) => s.showToast);

  const [reminderTarget, setReminderTarget] = useState<ItemForecastRecord | null>(null);

  const activeNames = useMemo(
    () => new Set(shoppingItems.filter((i) => !i.checked).map((i) => i.normalizedName)),
    [shoppingItems],
  );

  const enriched = useMemo<EnrichedForecast[]>(() => {
    const nowIso = new Date().toISOString();

    return forecasts
      .map((record) => {
        const daysUntilNext = daysBetween(nowIso, record.nextPredictedDate);
        const daysSinceLast = Math.max(0, daysBetween(record.lastPurchasedAt, nowIso));
        const progressPercent = Math.min(
          100,
          Math.max(8, Math.round((daysSinceLast / record.averageCycleDays) * 100)),
        );

        let status: 'critico' | 'alerta' | 'ok' = 'ok';
        if (daysUntilNext < 0) {
          status = 'critico';
        } else if (daysUntilNext <= 3) {
          status = 'alerta';
        }

        const alreadyInList =
          activeNames.has(normalizeText(record.displayName)) ||
          activeNames.has(record.canonicalName);

        return {
          record,
          daysUntilNext,
          status,
          progressPercent,
          alreadyInList,
        };
      })
      .sort((a, b) => a.daysUntilNext - b.daysUntilNext);
  }, [forecasts, activeNames]);

  const handleAddToList = async (record: ItemForecastRecord) => {
    await addItem({
      houseCode,
      mode,
      userName,
      input: {
        name: record.displayName,
        category: record.category,
        quantity: record.lastQuantity,
        unit: record.unit,
        unitPrice: 0,
      },
    });
    showToast(`"${record.displayName}" adicionado à lista`, 'success');
  };

  return (
    <div className="pb-28 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[#f5f5f5]">
            Previsões de Consumo
          </h2>
          <p className="text-xs text-[#b0b0b0]">
            Ativado automaticamente após 2+ compras em datas distintas
          </p>
        </div>
        <StatusBadge
          variant={isGeminiConfigured ? 'emerald' : 'slate'}
          icon={<Sparkles className="h-3 w-3" />}
        >
          {isGeminiConfigured ? 'Gemini 2.5' : 'Motor Local'}
        </StatusBadge>
      </div>

      {enriched.length === 0 ? (
        <div className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl p-6 text-center space-y-2">
          <Sparkles className="h-8 w-8 text-[#10b981] mx-auto" />
          <p className="text-sm font-bold text-[#f5f5f5]">
            Nenhuma previsão disponível ainda
          </p>
          <p className="text-xs text-[#b0b0b0] max-w-xs mx-auto">
            Finalize suas compras na aba Lista. Assim que um item tiver 2 ou mais
            compras em datas diferentes, ele aparecerá aqui com previsão inteligente.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {enriched.map(({ record, daysUntilNext, status, progressPercent, alreadyInList }) => {
            const cat = CATEGORIES[record.category];
            return (
              <article
                key={record.id}
                className="bg-[#3c3c3c] border border-[#4a4a4a] rounded-2xl p-4 space-y-3"
              >
                {/* Cabeçalho do Card */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-lg leading-none">{cat.emoji}</span>
                      <h3 className="text-base font-bold text-[#f5f5f5] truncate">
                        {record.displayName}
                      </h3>
                    </div>
                    <p className="text-xs text-[#b0b0b0] mt-1">
                      Ciclo ~{record.averageCycleDays}d • {record.cyclesCount} compras •
                      Confiança: <span className="text-[#f5f5f5] font-medium">{record.confidence}</span>
                    </p>
                  </div>

                  <StatusBadge
                    variant={
                      status === 'critico'
                        ? 'rose'
                        : status === 'alerta'
                          ? 'amber'
                          : 'emerald'
                    }
                    icon={
                      status === 'critico' ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : status === 'alerta' ? (
                        <Clock className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )
                    }
                  >
                    {formatRelativeDays(daysUntilNext)}
                  </StatusBadge>
                </div>

                {/* Barra de Progresso do Ciclo */}
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-[#212121] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        status === 'critico' && 'bg-[#ef4444]',
                        status === 'alerta' && 'bg-[#f59e0b]',
                        status === 'ok' && 'bg-[#10b981]',
                      )}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#b0b0b0]">
                    <span>Última: {formatShortDate(record.lastPurchasedAt)}</span>
                    <span>Previsto: {formatShortDate(record.nextPredictedDate)}</span>
                  </div>
                </div>

                {/* Nota da IA */}
                <div className="rounded-xl bg-[#2c2c2c] border border-[#4a4a4a] px-3 py-2.5 flex items-start gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#10b981] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#e5e5e5] leading-relaxed">
                    {record.aiNote}
                  </p>
                </div>

                {/* Ações com alvos mínimos de 48px */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <Button
                    variant={alreadyInList ? 'secondary' : 'primary'}
                    onClick={() => void handleAddToList(record)}
                    className={cn(
                      'min-h-12 text-xs',
                      alreadyInList && 'border-[#10b981]/50 text-[#34d399]',
                    )}
                  >
                    {alreadyInList ? (
                      <>
                        <Check className="h-4 w-4" />
                        Na Lista
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Adicionar à Lista
                      </>
                    )}
                  </Button>

                  <Button
                    variant="secondary"
                    onClick={() => setReminderTarget(record)}
                    className="min-h-12 text-xs"
                  >
                    <CalendarPlus className="h-4 w-4 text-[#10b981]" />
                    Lembrar no Calendário
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <QuickReminderSheet
        forecast={reminderTarget}
        onClose={() => setReminderTarget(null)}
        onCalendarEventSaved={async (canonicalName, eventId) => {
          await updateCalendarEventId({ houseCode, mode, canonicalName, eventId });
        }}
      />
    </div>
  );
}
