import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '@/config/env';
import { useCalendarStore } from '@/features/calendar/calendarStore';
import { upsertForecastCalendarEvent } from '@/features/calendar/services/googleCalendarService';
import {
  getHouseholdRepository,
  type StorageMode,
} from '@/shared/services/householdRepository';
import type {
  ForecastConfidence,
  ItemForecastRecord,
  PurchaseHistoryEntry,
  ShoppingItem,
} from '@/shared/types/domain';
import { addDaysIso, daysBetween } from '@/shared/utils/dateUtils';
import { normalizeText } from '@/shared/utils/normalizeText';

const GeminiItemResultSchema = z.object({
  rawName: z.string().min(1),
  canonicalName: z.string().min(1),
  estimatedDaysUntilEmpty: z.number().positive(),
  nextBuyDate: z.string().min(8),
  aiNote: z.string().min(1),
});

const GeminiBatchResponseSchema = z.object({
  items: z.array(GeminiItemResultSchema),
});

type GeminiItemResult = z.infer<typeof GeminiItemResultSchema>;

/**
 * Normalização local de fallback: tenta casar com um canonicalName já existente
 * (ex: "Leite Integral 1L" -> "leite") ou usa o primeiro termo significativo normalizado.
 */
function resolveLocalCanonicalName(
  rawName: string,
  existingCanonicals: string[],
): string {
  const norm = normalizeText(rawName);
  for (const existing of existingCanonicals) {
    if (norm === existing || norm.startsWith(`${existing} `) || norm.includes(` ${existing} `)) {
      return existing;
    }
  }
  const firstWord = norm.split(' ')[0];
  return firstWord && firstWord.length >= 3 ? firstWord : norm;
}

/**
 * Calcula média ponderada dos intervalos entre compras em datas distintas,
 * dando maior peso aos ciclos mais recentes e ajustando pela quantidade da última compra.
 */
function computeWeightedCycleAndDate(
  entries: PurchaseHistoryEntry[],
): {
  distinctDatesCount: number;
  averageCycleDays: number;
  lastPurchasedAt: string;
  nextPredictedDate: string;
  confidence: ForecastConfidence;
  lastQuantity: number;
} | null {
  // Agrupar compras por data distinta (YYYY-MM-DD)
  const byDate = new Map<string, { dateIso: string; totalQty: number }>();
  for (const entry of entries) {
    const dayKey = entry.purchasedAt.slice(0, 10);
    const existing = byDate.get(dayKey);
    if (existing) {
      existing.totalQty += entry.quantity;
    } else {
      byDate.set(dayKey, { dateIso: entry.purchasedAt, totalQty: entry.quantity });
    }
  }

  const ordered = Array.from(byDate.values()).sort(
    (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime(),
  );

  // Regra de ativação: somente gerar previsão com 2+ compras em datas distintas
  if (ordered.length < 2) {
    return null;
  }

  const intervals: number[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const diff = Math.max(1, daysBetween(ordered[i - 1]!.dateIso, ordered[i]!.dateIso));
    intervals.push(diff);
  }

  // Média ponderada (ciclos mais recentes têm peso maior: 1, 2, 3...)
  let weightedSum = 0;
  let weightTotal = 0;
  intervals.forEach((days, idx) => {
    const weight = idx + 1;
    weightedSum += days * weight;
    weightTotal += weight;
  });

  const baseCycleDays = Math.max(2, Math.round(weightedSum / weightTotal));

  // Ajuste proporcional à quantidade comprada na última vez vs média anterior
  const lastPoint = ordered[ordered.length - 1]!;
  const prevPoints = ordered.slice(0, -1);
  const avgPrevQty =
    prevPoints.reduce((acc, p) => acc + p.totalQty, 0) / prevPoints.length;
  const qtyRatio =
    avgPrevQty > 0 ? Math.min(2.5, Math.max(0.5, lastPoint.totalQty / avgPrevQty)) : 1;

  const adjustedCycleDays = Math.max(2, Math.round(baseCycleDays * qtyRatio));
  const nextPredictedDate = addDaysIso(lastPoint.dateIso, adjustedCycleDays);

  const confidence: ForecastConfidence =
    ordered.length >= 4 ? 'alta' : ordered.length === 3 ? 'média' : 'baixa';

  return {
    distinctDatesCount: ordered.length,
    averageCycleDays: baseCycleDays,
    lastPurchasedAt: lastPoint.dateIso,
    nextPredictedDate,
    confidence,
    lastQuantity: lastPoint.totalQty,
  };
}

async function askGeminiNormalizationAndForecast(params: {
  purchasedItems: ShoppingItem[];
  existingCanonicals: string[];
  history: PurchaseHistoryEntry[];
}): Promise<Map<string, GeminiItemResult> | null> {
  if (!isGeminiConfigured || !env.VITE_GEMINI_API_KEY) {
    return null;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  try {
    const genAI = new GoogleGenerativeAI(env.VITE_GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: 'gemini-3.5-flash-lite',
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const compactHistory = params.history.slice(0, 60).map((h) => ({
      rawName: h.rawName,
      canonicalName: h.canonicalName,
      quantity: h.quantity,
      unit: h.unit,
      date: h.purchasedAt.slice(0, 10),
    }));

    const newlyPurchased = params.purchasedItems.map((i) => ({
      rawName: i.name,
      quantity: i.quantity,
      unit: i.unit,
    }));

    const today = new Date().toISOString().slice(0, 10);

    const prompt = `Você é um motor de previsão de consumo doméstico para um casal no Brasil.
Data de hoje: ${today}.

Receba os itens recém-comprados, a lista de canonicalName existentes e o histórico recente.
Tarefas:
1. Normalize variações de marca/tamanho para um canonicalName curto, minúsculo e sem acento (ex: "Leite Integral 1L" e "Leite Piracanjuba" -> "leite"). Reaproveite um canonicalName existente sempre que corresponder ao mesmo produto base.
2. Estime em quantos dias o item vai acabar ajustando proporcionalmente à quantidade comprada agora.
3. Calcule nextBuyDate no formato ISO YYYY-MM-DD.
4. Escreva aiNote: uma frase curta e prática em português (máx 110 caracteres).

Retorne ESTRITAMENTE JSON válido:
{
  "items": [
    {
      "rawName": "string exata recebida",
      "canonicalName": "slug-curto-sem-acento",
      "estimatedDaysUntilEmpty": 10,
      "nextBuyDate": "YYYY-MM-DD",
      "aiNote": "Frase curta e prática"
    }
  ]
}

canonicalName existentes: ${JSON.stringify(params.existingCanonicals)}
Itens recém-comprados: ${JSON.stringify(newlyPurchased)}
Histórico recente: ${JSON.stringify(compactHistory)}`;

    const response = await model.generateContent(prompt);
    const text = response.response
      .text()
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    const parsed = GeminiBatchResponseSchema.parse(JSON.parse(text));
    const map = new Map<string, GeminiItemResult>();
    for (const item of parsed.items) {
      map.set(normalizeText(item.rawName), {
        ...item,
        canonicalName: normalizeText(item.canonicalName).replace(/\s+/g, '-'),
      });
    }
    return map;
  } catch {
    // Fallback matemático local transparente
    return null;
  }
}

/**
 * Executa todo o pipeline após "Finalizar Compra":
 * 1. Normaliza itens (via Gemini 3.5 Flash-Lite ou fallback local)
 * 2. Salva no purchaseHistory
 * 3. Recalcula itemForecasts para itens com 2+ compras em datas distintas
 * 4. Se Agendamento Automático estiver ativo, cria/atualiza evento no Google Calendar
 */
export async function processCompletedPurchaseForecasts(params: {
  houseCode: string;
  mode: StorageMode;
  purchasedItems: ShoppingItem[];
  purchasedBy: string;
  existingHistory: PurchaseHistoryEntry[];
  existingForecasts: ItemForecastRecord[];
}): Promise<{ updatedCount: number; usedAi: boolean }> {
  const {
    houseCode,
    mode,
    purchasedItems,
    purchasedBy,
    existingHistory,
    existingForecasts,
  } = params;

  const repo = getHouseholdRepository(mode);
  const nowIso = new Date().toISOString();

  const existingCanonicals = Array.from(
    new Set([
      ...existingForecasts.map((f) => f.canonicalName),
      ...existingHistory.map((h) => h.canonicalName),
    ]),
  );

  // Tenta normalização & previsão com Gemini (fallback silencioso se offline/sem chave)
  const geminiMap = await askGeminiNormalizationAndForecast({
    purchasedItems,
    existingCanonicals,
    history: existingHistory,
  });

  // 1. Monta e salva novas entradas em purchaseHistory (com tripId, price e category)
  const tripId = `trip_${Date.now()}`;
  const newEntries: PurchaseHistoryEntry[] = purchasedItems.map((item, idx) => {
    const aiMatch = geminiMap?.get(item.normalizedName);
    const canonicalName =
      aiMatch?.canonicalName ??
      resolveLocalCanonicalName(item.name, existingCanonicals);
    const quantity = item.quantity || 1;
    const itemTotalPrice =
      item.unitPrice > 0 ? Number((quantity * item.unitPrice).toFixed(2)) : null;

    const itemPurchasedBy = item.checkedBy || item.addedBy || purchasedBy;

    return {
      id: `ph-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      tripId,
      rawName: item.name,
      canonicalName,
      category: item.category,
      quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      price: itemTotalPrice,
      purchasedAt: nowIso,
      purchasedBy: itemPurchasedBy,
      addedBy: item.addedBy || null,
      checkedBy: item.checkedBy ?? null,
    };
  });

  await repo.addPurchaseHistoryEntries(houseCode, newEntries);

  // 2. Recalcula previsões para cada canonicalName afetado
  const fullHistory = [...newEntries, ...existingHistory];
  const affectedCanonicals = new Set(newEntries.map((e) => e.canonicalName));
  const forecastByCanonical = new Map(
    existingForecasts.map((f) => [f.canonicalName, f]),
  );

  const updatedForecasts: ItemForecastRecord[] = [];

  for (const canonical of affectedCanonicals) {
    const itemEntries = fullHistory.filter((h) => h.canonicalName === canonical);
    const math = computeWeightedCycleAndDate(itemEntries);

    // Regra de ativação: só gera previsão com 2+ compras em datas distintas
    if (!math) continue;

    const latestEntry = newEntries.find((e) => e.canonicalName === canonical);
    const aiMatch = latestEntry
      ? geminiMap?.get(normalizeText(latestEntry.rawName))
      : undefined;
    const prevForecast = forecastByCanonical.get(canonical);

    const parsedAiDate = aiMatch?.nextBuyDate
      ? new Date(`${aiMatch.nextBuyDate}T12:00:00.000Z`)
      : null;
    const validAiDate =
      parsedAiDate && !Number.isNaN(parsedAiDate.getTime())
        ? parsedAiDate.toISOString()
        : null;

    let record: ItemForecastRecord = {
      id: canonical,
      canonicalName: canonical,
      displayName: latestEntry?.rawName ?? prevForecast?.displayName ?? canonical,
      category: latestEntry?.category ?? prevForecast?.category ?? 'mercearia',
      unit: latestEntry?.unit ?? prevForecast?.unit ?? 'un',
      lastQuantity: math.lastQuantity,
      averageCycleDays: aiMatch
        ? Math.max(2, Math.round(aiMatch.estimatedDaysUntilEmpty))
        : math.averageCycleDays,
      lastPurchasedAt: math.lastPurchasedAt,
      nextPredictedDate: validAiDate ?? math.nextPredictedDate,
      cyclesCount: math.distinctDatesCount,
      confidence: math.confidence,
      aiNote:
        aiMatch?.aiNote ??
        `Média ponderada de ~${math.averageCycleDays} dias (${math.distinctDatesCount} compras registradas).`,
      calendarEventId: prevForecast?.calendarEventId,
      updatedAt: nowIso,
    };

    // 3. Agendamento Automático no Google Calendar (se ativo nas Configurações)
    const calState = useCalendarStore.getState();
    if (
      calState.autoScheduleEnabled &&
      calState.accessToken &&
      calState.selectedCalendarId &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      try {
        const res = await upsertForecastCalendarEvent({
          accessToken: calState.accessToken,
          calendarId: calState.selectedCalendarId,
          forecast: record,
        });
        record = { ...record, calendarEventId: res.eventId };
      } catch {
        // Não interrompe fluxo offline-first se falhar o calendário
      }
    }

    updatedForecasts.push(record);
  }

  if (updatedForecasts.length > 0) {
    await repo.upsertForecasts(houseCode, updatedForecasts);
  }

  return {
    updatedCount: updatedForecasts.length,
    usedAi: Boolean(geminiMap),
  };
}
