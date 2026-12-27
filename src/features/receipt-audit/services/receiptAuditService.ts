import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '@/config/env';
import {
  CategorySchema,
  UnitSchema,
  type CategoryId,
  type FavoriteItem,
  type UnitType,
} from '@/shared/types/domain';
import { classifyItemCategory } from '@/shared/utils/classifyCategory';
import { normalizeText } from '@/shared/utils/normalizeText';

export interface AuditTargetItem {
  id: string;
  name: string;
  category: CategoryId;
  quantity: number;
  unit: UnitType;
  /** Valor total atual do item no app (0 se não informado) */
  price: number;
}

const GeminiReceiptLineSchema = z.object({
  receiptName: z.string().min(1),
  quantity: z.number().positive().default(1),
  unit: UnitSchema.catch('un'),
  category: CategorySchema.catch('outros'),
  receiptTotalPrice: z.number().min(0),
  suggestedItemId: z.string().nullable().optional().default(null),
});

const GeminiRawReceiptSchema = z.object({
  receiptTotal: z.number().min(0).nullable().default(null),
  receiptDiscounts: z.number().min(0).default(0),
  receiptItems: z.array(GeminiReceiptLineSchema).default([]),
});

type GeminiReceiptLine = z.infer<typeof GeminiReceiptLineSchema>;
type GeminiRawReceipt = z.infer<typeof GeminiRawReceiptSchema>;

export interface MatchedReceiptItem {
  itemId: string;
  listName: string;
  receiptName: string;
  receiptQuantity: number;
  receiptUnit: UnitType;
  listPrice: number;
  receiptTotalPrice: number;
}

export interface OneToManyReceiptMatch {
  listItemId: string;
  listName: string;
  listPrice: number;
  combinedReceiptPrice: number;
  receiptItems: Array<{
    receiptName: string;
    quantity: number;
    unit: UnitType;
    category: CategoryId;
    receiptTotalPrice: number;
  }>;
}

export interface PriceDifference {
  itemId: string;
  listName: string;
  receiptName: string;
  listPrice: number;
  receiptPrice: number;
  difference: number;
}

export interface MissingFromListItem {
  receiptName: string;
  quantity: number;
  unit: UnitType;
  category: CategoryId;
  receiptPrice: number;
}

export interface MissingFromReceiptItem {
  itemId: string;
  listName: string;
  category: CategoryId;
  quantity: number;
  unit: UnitType;
  listPrice: number;
}

export interface ReceiptAuditResult {
  receiptTotal: number | null;
  receiptDiscounts: number;
  matchedItems: MatchedReceiptItem[];
  oneToManyMatches: OneToManyReceiptMatch[];
  priceDifferences: PriceDifference[];
  missingFromList: MissingFromListItem[];
  missingFromReceipt: MissingFromReceiptItem[];
  matchedOkCount: number;
}

const ABBREVIATIONS_GUIDE = `GUIA DE ABREVIAÇÕES BRASILEIRAS DE SUPERMERCADO (NFC-e):
- REQ / REQ CREM = Requeijão
- LT / LEIT = Leite
- DET = Detergente
- SAB = Sabão ou Sabonete
- CR / CREM = Creme (ex: CR LEITE = Creme de Leite, CR DENT = Creme Dental)
- BISC / BOL = Biscoito ou Bolacha
- LING = Linguiça
- FRG / PEIT = Frango / Peito de Frango
- ACUC = Açúcar
- MAC = Macarrão
- MARG / MANT = Margarina ou Manteiga
- PAP HIG = Papel Higiênico
- DESOD = Desodorante
- AMAC = Amaciante
- REFR = Refrigerante`;

function hasSharedWord(a: string, b: string): boolean {
  const tokensA = new Set(
    normalizeText(a)
      .split(' ')
      .filter((t) => t.length >= 3),
  );
  const tokensB = normalizeText(b)
    .split(' ')
    .filter((t) => t.length >= 3);
  return tokensB.some((t) => tokensA.has(t));
}

/**
 * Busca um subconjunto de 2 a 5 itens da nota cuja soma dos preços bate com `targetPrice` (<= R$ 0,05).
 */
function findSubsetSumIndices(
  candidates: Array<{ idx: number; price: number }>,
  targetPrice: number,
): number[] | null {
  const pool = candidates.slice(0, 12);
  let found: number[] | null = null;

  function dfs(start: number, picked: number[], sum: number) {
    if (found) return;
    if (picked.length >= 2 && Math.abs(sum - targetPrice) <= 0.05) {
      found = [...picked];
      return;
    }
    if (picked.length >= 5 || sum > targetPrice + 0.06) return;

    for (let i = start; i < pool.length; i++) {
      const entry = pool[i]!;
      picked.push(entry.idx);
      dfs(i + 1, picked, Number((sum + entry.price).toFixed(2)));
      picked.pop();
    }
  }

  dfs(0, [], 0);
  return found;
}

/**
 * Motor determinístico de reconciliação (Preço Primeiro, Variações 1-para-N, Nome Depois):
 * Passo 1 — Match por Preço Exato (<= R$ 0,05)
 * Passo 2 — Match por Soma de Variações (1-para-N, ex: 1 Sabonete -> 3 sabores somando igual)
 * Passo 3 — Match por Nome/Semântica (suggestedItemId do Gemini)
 * Passo 4 — Sobra: missingFromList (nota) e missingFromReceipt (lista)
 */
function reconcileReceiptDeterministically(
  raw: GeminiRawReceipt,
  listItems: AuditTargetItem[],
  favorites: FavoriteItem[],
): ReceiptAuditResult {
  const listById = new Map<string, AuditTargetItem>();
  for (const item of listItems) {
    listById.set(item.id, item);
  }

  // Normaliza categorias e valida suggestedItemId
  interface IndexedReceiptLine extends GeminiReceiptLine {
    _idx: number;
    resolvedCategory: CategoryId;
    validSuggestedId: string | null;
  }

  const receiptPool: IndexedReceiptLine[] = raw.receiptItems.map((r, _idx) => ({
    ...r,
    _idx,
    receiptTotalPrice: Number(r.receiptTotalPrice.toFixed(2)),
    resolvedCategory:
      r.category === 'outros'
        ? classifyItemCategory(r.receiptName, favorites)
        : r.category,
    validSuggestedId:
      r.suggestedItemId && listById.has(r.suggestedItemId)
        ? r.suggestedItemId
        : null,
  }));

  const usedReceiptIdx = new Set<number>();
  const usedListId = new Set<string>();

  const matchedItems: MatchedReceiptItem[] = [];
  const oneToManyMatches: OneToManyReceiptMatch[] = [];

  // =========================================================================
  // PASSO 1 — Match 1-para-1 por Preço Exato (prioridade máxima, <= R$ 0,05)
  // =========================================================================
  for (const r of receiptPool) {
    if (usedReceiptIdx.has(r._idx) || r.receiptTotalPrice <= 0) continue;

    const exactPriceCandidates = listItems.filter(
      (l) =>
        !usedListId.has(l.id) &&
        l.price > 0 &&
        Math.abs(r.receiptTotalPrice - l.price) <= 0.05,
    );

    if (exactPriceCandidates.length === 0) continue;

    let chosen: AuditTargetItem | undefined;
    if (exactPriceCandidates.length === 1) {
      chosen = exactPriceCandidates[0];
    } else {
      // Desempate: suggestedItemId -> mesma categoria + palavra -> mesma categoria -> palavra parecida
      chosen =
        exactPriceCandidates.find((c) => c.id === r.validSuggestedId) ??
        exactPriceCandidates.find(
          (c) =>
            c.category === r.resolvedCategory &&
            hasSharedWord(c.name, r.receiptName),
        ) ??
        exactPriceCandidates.find((c) => c.category === r.resolvedCategory) ??
        exactPriceCandidates.find((c) => hasSharedWord(c.name, r.receiptName));
    }

    if (chosen) {
      usedReceiptIdx.add(r._idx);
      usedListId.add(chosen.id);
      matchedItems.push({
        itemId: chosen.id,
        listName: chosen.name,
        receiptName: r.receiptName,
        receiptQuantity: r.quantity,
        receiptUnit: r.unit,
        listPrice: chosen.price,
        receiptTotalPrice: r.receiptTotalPrice,
      });
    }
  }

  // =========================================================================
  // PASSO 2 — Match por Soma de Variações (1-para-N)
  // =========================================================================
  for (const listItem of listItems) {
    if (usedListId.has(listItem.id)) continue;

    const remainingReceipt = receiptPool.filter((r) => !usedReceiptIdx.has(r._idx));

    // 2a. Se o Gemini apontou 2+ linhas da nota para este mesmo listItem (variações/sabores)
    const suggestedGroup = remainingReceipt.filter(
      (r) => r.validSuggestedId === listItem.id,
    );
    if (suggestedGroup.length >= 2) {
      const combinedPrice = Number(
        suggestedGroup
          .reduce((sum, r) => sum + r.receiptTotalPrice, 0)
          .toFixed(2),
      );
      usedListId.add(listItem.id);
      suggestedGroup.forEach((r) => usedReceiptIdx.add(r._idx));
      oneToManyMatches.push({
        listItemId: listItem.id,
        listName: listItem.name,
        listPrice: listItem.price,
        combinedReceiptPrice: combinedPrice,
        receiptItems: suggestedGroup.map((r) => ({
          receiptName: r.receiptName,
          quantity: r.quantity,
          unit: r.unit,
          category: r.resolvedCategory,
          receiptTotalPrice: r.receiptTotalPrice,
        })),
      });
      continue;
    }

    // 2b. Busca determinística por soma de preços na mesma categoria ou com palavra em comum
    if (listItem.price > 0) {
      const sameGroupCandidates = remainingReceipt
        .filter(
          (r) =>
            r.receiptTotalPrice > 0 &&
            r.receiptTotalPrice < listItem.price &&
            (r.resolvedCategory === listItem.category ||
              hasSharedWord(r.receiptName, listItem.name)),
        )
        .map((r) => ({ idx: r._idx, price: r.receiptTotalPrice }));

      if (sameGroupCandidates.length >= 2) {
        const subsetIndices = findSubsetSumIndices(
          sameGroupCandidates,
          listItem.price,
        );
        if (subsetIndices && subsetIndices.length >= 2) {
          const pickedLines = subsetIndices
            .map((idx) => receiptPool[idx]!)
            .filter(Boolean);
          const combinedPrice = Number(
            pickedLines
              .reduce((sum, r) => sum + r.receiptTotalPrice, 0)
              .toFixed(2),
          );
          usedListId.add(listItem.id);
          pickedLines.forEach((r) => usedReceiptIdx.add(r._idx));
          oneToManyMatches.push({
            listItemId: listItem.id,
            listName: listItem.name,
            listPrice: listItem.price,
            combinedReceiptPrice: combinedPrice,
            receiptItems: pickedLines.map((r) => ({
              receiptName: r.receiptName,
              quantity: r.quantity,
              unit: r.unit,
              category: r.resolvedCategory,
              receiptTotalPrice: r.receiptTotalPrice,
            })),
          });
        }
      }
    }
  }

  // =========================================================================
  // PASSO 3 — Match 1-para-1 por Nome/Semântica (suggestedItemId do Gemini)
  // =========================================================================
  for (const r of receiptPool) {
    if (usedReceiptIdx.has(r._idx) || !r.validSuggestedId) continue;
    if (usedListId.has(r.validSuggestedId)) continue;

    const listItem = listById.get(r.validSuggestedId);
    if (!listItem) continue;

    usedReceiptIdx.add(r._idx);
    usedListId.add(listItem.id);
    matchedItems.push({
      itemId: listItem.id,
      listName: listItem.name,
      receiptName: r.receiptName,
      receiptQuantity: r.quantity,
      receiptUnit: r.unit,
      listPrice: listItem.price,
      receiptTotalPrice: r.receiptTotalPrice,
    });
  }

  // =========================================================================
  // PASSO 4 — Sobras e Cálculo Matemático de Divergências
  // =========================================================================
  const priceDifferences: PriceDifference[] = [];
  let matchedOkCount = 0;

  for (const m of matchedItems) {
    const diff = Number((m.receiptTotalPrice - m.listPrice).toFixed(2));
    if (Math.abs(diff) > 0.05) {
      priceDifferences.push({
        itemId: m.itemId,
        listName: m.listName,
        receiptName: m.receiptName,
        listPrice: m.listPrice,
        receiptPrice: m.receiptTotalPrice,
        difference: diff,
      });
    } else {
      matchedOkCount += 1;
    }
  }

  for (const group of oneToManyMatches) {
    const diff = Number((group.combinedReceiptPrice - group.listPrice).toFixed(2));
    if (Math.abs(diff) > 0.05) {
      priceDifferences.push({
        itemId: group.listItemId,
        listName: group.listName,
        receiptName: `${group.receiptItems.length} itens na nota`,
        listPrice: group.listPrice,
        receiptPrice: group.combinedReceiptPrice,
        difference: diff,
      });
    } else {
      matchedOkCount += 1;
    }
  }

  const missingFromList: MissingFromListItem[] = receiptPool
    .filter((r) => !usedReceiptIdx.has(r._idx))
    .map((r) => ({
      receiptName: r.receiptName,
      quantity: r.quantity,
      unit: r.unit,
      category: r.resolvedCategory,
      receiptPrice: r.receiptTotalPrice,
    }));

  const missingFromReceipt: MissingFromReceiptItem[] = listItems
    .filter((l) => !usedListId.has(l.id))
    .map((l) => ({
      itemId: l.id,
      listName: l.name,
      category: l.category,
      quantity: l.quantity,
      unit: l.unit,
      listPrice: l.price,
    }));

  return {
    receiptTotal: raw.receiptTotal,
    receiptDiscounts: Number(raw.receiptDiscounts.toFixed(2)),
    matchedItems,
    oneToManyMatches,
    priceDifferences,
    missingFromList,
    missingFromReceipt,
    matchedOkCount,
  };
}

/**
 * Auditoria por 1 ou mais fotos da nota fiscal usando gemini-3.5-flash-lite.
 */
export async function auditReceiptWithGemini(params: {
  images: Array<{ base64: string; mimeType: 'image/jpeg' }>;
  items: AuditTargetItem[];
  favorites: FavoriteItem[];
}): Promise<ReceiptAuditResult> {
  if (!isGeminiConfigured || !env.VITE_GEMINI_API_KEY) {
    throw new Error('VITE_GEMINI_API_KEY não configurada.');
  }
  if (params.images.length === 0) {
    throw new Error('Adicione ao menos uma foto da nota fiscal.');
  }

  const genAI = new GoogleGenerativeAI(env.VITE_GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  const prompt = `Você é um leitor especialista em notas fiscais de supermercado no Brasil (NFC-e / cupom fiscal).
Você recebeu ${params.images.length} foto(s) da MESMA nota fiscal (evite duplicar linhas repetidas na borda entre fotos).

Lista de itens registrados no app (JSON):
${JSON.stringify(params.items)}

${ABBREVIATIONS_GUIDE}

REGRAS OBRIGATÓRIAS:
1. Extraia TODOS os itens da nota fiscal em "receiptItems" com nome limpo em português, quantidade, unidade, categoria e valor TOTAL pago no item ("receiptTotalPrice").
2. CONSOLIDE linhas idênticas bipadas separadamente (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50" viram 1 item com quantity: 3 e receiptTotalPrice: 16.50).
3. Para cada item em "receiptItems", preencha "suggestedItemId" com o "id" EXATO do item correspondente da lista (ou null se não existir na lista):
   - Use o guia de abreviações e o PREÇO como pista forte (ex: "REQ CREM TIROLEZ" R$ 11,98 -> "Requeijão" R$ 11,98).
   - Se múltiplos sabores/variações da nota pertencem a UM único item genérico da lista (ex: 3 sabores de "Sabonete Palmolive" somando R$ 19,95 -> item "Sabonete" da lista), coloque o MESMO "suggestedItemId" nesses sabores.
4. Extraia "receiptTotal" (valor líquido final pago na nota, já com descontos) e "receiptDiscounts" (soma de descontos na nota, 0 se não houver).

Retorne ESTRITAMENTE JSON válido neste formato (sem markdown):
{
  "receiptTotal": 311.71,
  "receiptDiscounts": 0,
  "receiptItems": [
    {
      "receiptName": "Requeijão Cremoso Tirolez 200g",
      "quantity": 1,
      "unit": "un",
      "category": "laticinios",
      "receiptTotalPrice": 11.98,
      "suggestedItemId": "id-exato-ou-null"
    }
  ]
}`;

  const imageParts = params.images.map((img) => ({
    inlineData: {
      data: img.base64,
      mimeType: img.mimeType,
    },
  }));

  const response = await model.generateContent([prompt, ...imageParts]);
  const rawText = response.response
    .text()
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error(
      'Não foi possível interpretar a nota fiscal. Tente fotografar com mais nitidez.',
    );
  }

  const validated = GeminiRawReceiptSchema.parse(parsedJson);
  return reconcileReceiptDeterministically(validated, params.items, params.favorites);
}

/**
 * Simulação pronta para Modo Demo / sem chave Gemini.
 */
export function createDemoReceiptAudit(
  items: AuditTargetItem[],
  favorites: FavoriteItem[],
): ReceiptAuditResult {
  const first = items[0];
  const second = items[1];
  const rest = items.slice(2);

  const receiptItems: GeminiReceiptLine[] = [];

  if (first) {
    receiptItems.push({
      receiptName: `${first.name} (Cupom)`,
      quantity: first.quantity,
      unit: first.unit,
      category: first.category,
      receiptTotalPrice: Number((first.price + 2.4).toFixed(2)),
      suggestedItemId: first.id,
    });
  }

  for (const item of rest) {
    receiptItems.push({
      receiptName: item.name,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category,
      receiptTotalPrice: item.price,
      suggestedItemId: item.id,
    });
  }

  const extraName = 'Chocolate Meio Amargo 90g';
  const extraCat = classifyItemCategory(extraName, favorites);
  receiptItems.push({
    receiptName: extraName,
    quantity: 1,
    unit: 'un',
    category: extraCat === 'outros' ? 'mercearia' : extraCat,
    receiptTotalPrice: 7.9,
    suggestedItemId: null,
  });

  const appTotal = items.reduce((sum, i) => sum + i.price, 0);
  const receiptTotal = Math.max(
    0,
    Number(
      (appTotal + (first ? 2.4 : 0) - (second ? second.price : 0) + 7.9).toFixed(2),
    ),
  );

  return reconcileReceiptDeterministically(
    {
      receiptTotal,
      receiptDiscounts: 0,
      receiptItems,
    },
    items,
    favorites,
  );
}

const FetchNfceResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    rawText: z.string().min(1),
    sourceUrl: z.string().min(1),
  }),
  z.object({
    ok: z.literal(false),
    reason: z.string().optional().default('unknown'),
    message: z.string().optional(),
  }),
]);

export type FetchNfceResult = z.infer<typeof FetchNfceResponseSchema>;

export async function fetchNfceText(url: string): Promise<FetchNfceResult> {
  const trimmed = url.trim();
  let res: Response;
  try {
    res = await fetch('/api/fetch-nfce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trimmed }),
    });
  } catch {
    return {
      ok: false,
      reason: 'network_error',
      message: 'Sem conexão com o servidor para consultar a SEFAZ.',
    };
  }

  if (res.status === 404) {
    return {
      ok: false,
      reason: 'local_dev_no_api',
      message:
        'A função /api/fetch-nfce só roda na Vercel (ou via `vercel dev`). Em localhost, use a aba "Foto da Nota" ou "Simular leitura de QR Code".',
    };
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return {
      ok: false,
      reason: 'captcha_or_blocked',
      message: 'Resposta inesperada da SEFAZ.',
    };
  }

  const parsed = FetchNfceResponseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      reason: 'invalid_response',
      message: 'Não foi possível ler o retorno da SEFAZ.',
    };
  }

  return parsed.data;
}

/**
 * Auditoria pelo texto da NFC-e (QR Code / SEFAZ) usando gemini-3.5-flash-lite.
 */
export async function auditReceiptFromText(params: {
  rawText: string;
  items: AuditTargetItem[];
  favorites: FavoriteItem[];
}): Promise<ReceiptAuditResult> {
  if (!isGeminiConfigured || !env.VITE_GEMINI_API_KEY) {
    throw new Error('VITE_GEMINI_API_KEY não configurada.');
  }

  const genAI = new GoogleGenerativeAI(env.VITE_GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: 'gemini-3.5-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  const prompt = `Você é um leitor especialista em NFC-e (Nota Fiscal de Consumidor Eletrônica) do Brasil.
Abaixo está o texto extraído do portal da SEFAZ e a lista de itens registrados no app.

Lista de itens no app (JSON):
${JSON.stringify(params.items)}

Texto extraído da NFC-e (SEFAZ):
"""
${params.rawText.slice(0, 25000)}
"""

${ABBREVIATIONS_GUIDE}

REGRAS OBRIGATÓRIAS:
1. Extraia TODOS os itens da NFC-e em "receiptItems" com nome limpo em português, quantidade, unidade, categoria e valor TOTAL pago no item ("receiptTotalPrice").
2. CONSOLIDE linhas idênticas bipadas separadamente (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50" viram 1 item com quantity: 3 e receiptTotalPrice: 16.50).
3. Para cada item em "receiptItems", preencha "suggestedItemId" com o "id" EXATO do item correspondente da lista (ou null se não existir na lista):
   - Use o guia de abreviações e o PREÇO como pista forte (ex: "REQ CREM TIROLEZ 200G TRAD" R$ 11,98 -> "Requeijão" R$ 11,98; "COXAO MOLE" R$ 31,67 -> "Bife" R$ 31,67).
   - Se múltiplos sabores/variações da nota pertencem a UM único item genérico da lista (ex: 3 sabores de "Sabonete Palmolive" somando R$ 19,95 -> item "Sabonete" da lista), coloque o MESMO "suggestedItemId" nesses sabores.
4. Extraia "receiptTotal" (valor líquido final pago na nota, já com descontos) e "receiptDiscounts" (soma de descontos na nota, 0 se não houver).

Retorne ESTRITAMENTE JSON válido neste formato (sem markdown):
{
  "receiptTotal": 311.71,
  "receiptDiscounts": 0,
  "receiptItems": [
    {
      "receiptName": "Requeijão Cremoso Tirolez 200g",
      "quantity": 1,
      "unit": "un",
      "category": "laticinios",
      "receiptTotalPrice": 11.98,
      "suggestedItemId": "id-exato-ou-null"
    }
  ]
}`;

  const response = await model.generateContent(prompt);
  const rawResponse = response.response
    .text()
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawResponse);
  } catch {
    throw new Error('Não foi possível interpretar os itens da NFC-e.');
  }

  const validated = GeminiRawReceiptSchema.parse(parsedJson);
  return reconcileReceiptDeterministically(validated, params.items, params.favorites);
}

export function createDemoQrNfceText(items: AuditTargetItem[]): string {
  const lines: string[] = [
    'DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica',
    'SUPERMERCADO EXEMPLO LTDA - CNPJ: 12.345.678/0001-99',
    '----------------------------------------',
  ];

  let total = 0;
  items.forEach((item, idx) => {
    if (idx === 1) return;
    const price = idx === 0 ? Number((item.price + 2.4).toFixed(2)) : item.price;
    total += price;
    lines.push(
      `${item.name.toUpperCase()} (Código: ${1000 + idx})`,
      `Qtde.: ${item.quantity} UN: ${item.unit.toUpperCase()} Vl. Total: ${price.toFixed(2).replace('.', ',')}`,
    );
  });

  const extraPrice = 7.9;
  total += extraPrice;
  lines.push(
    'CHOC MEIO AMARGO LACTA 90G (Código: 9901)',
    `Qtde.: 1 UN: UN Vl. Total: ${extraPrice.toFixed(2).replace('.', ',')}`,
    '----------------------------------------',
    `Valor a pagar R$: ${total.toFixed(2).replace('.', ',')}`,
  );

  return lines.join('\n');
}
