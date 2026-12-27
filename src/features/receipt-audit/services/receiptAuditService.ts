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

export interface AuditTargetItem {
  id: string;
  name: string;
  category: CategoryId;
  quantity: number;
  unit: UnitType;
  /** Valor total atual do item no app (0 se não informado) */
  price: number;
}

const GeminiMatchedItemSchema = z.object({
  itemId: z.string().min(1),
  receiptName: z.string().min(1),
  receiptQuantity: z.number().positive().default(1),
  receiptUnit: UnitSchema.catch('un'),
  receiptTotalPrice: z.number().min(0),
});

const GeminiMissingFromListSchema = z.object({
  receiptName: z.string().min(1),
  quantity: z.number().positive().default(1),
  unit: UnitSchema.catch('un'),
  category: CategorySchema.catch('outros'),
  receiptTotalPrice: z.number().min(0),
});

const GeminiRawAuditSchema = z.object({
  receiptTotal: z.number().min(0).nullable().default(null),
  receiptDiscounts: z.number().min(0).default(0),
  matchedItems: z.array(GeminiMatchedItemSchema).default([]),
  missingFromList: z.array(GeminiMissingFromListSchema).default([]),
});

type GeminiRawAudit = z.infer<typeof GeminiRawAuditSchema>;

export interface MatchedReceiptItem {
  itemId: string;
  listName: string;
  receiptName: string;
  receiptQuantity: number;
  receiptUnit: UnitType;
  listPrice: number;
  receiptTotalPrice: number;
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
  listPrice: number;
}

export interface ReceiptAuditResult {
  receiptTotal: number | null;
  receiptDiscounts: number;
  matchedItems: MatchedReceiptItem[];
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

/**
 * Toda a matemática e o pós-processamento determinístico ficam no TypeScript:
 * 1. Consolida eventuais itemId duplicados em matchedItems.
 * 2. Rede de segurança: cruza missingFromList vs missingFromReceipt por preço idêntico (<= R$ 0,05)
 *    e mesma categoria (ou match único de preço) e promove automaticamente para matchedItems.
 * 3. Calcula priceDifferences (> R$ 0,05), missingFromReceipt e matchedOkCount matematicamente.
 */
function buildDeterministicAuditResult(
  raw: GeminiRawAudit,
  items: AuditTargetItem[],
  favorites: FavoriteItem[],
): ReceiptAuditResult {
  const itemById = new Map<string, AuditTargetItem>();
  for (const item of items) {
    itemById.set(item.id, item);
  }

  // 1. Consolidar matchedItems válidos (somando se o mesmo itemId vier em mais de 1 entrada)
  const matchedMap = new Map<string, MatchedReceiptItem>();
  for (const m of raw.matchedItems) {
    const listItem = itemById.get(m.itemId);
    if (!listItem) continue;

    const existing = matchedMap.get(m.itemId);
    if (existing) {
      existing.receiptQuantity = Number(
        (existing.receiptQuantity + m.receiptQuantity).toFixed(3),
      );
      existing.receiptTotalPrice = Number(
        (existing.receiptTotalPrice + m.receiptTotalPrice).toFixed(2),
      );
    } else {
      matchedMap.set(m.itemId, {
        itemId: listItem.id,
        listName: listItem.name,
        receiptName: m.receiptName,
        receiptQuantity: m.receiptQuantity,
        receiptUnit: m.receiptUnit,
        listPrice: listItem.price,
        receiptTotalPrice: Number(m.receiptTotalPrice.toFixed(2)),
      });
    }
  }

  // 2. Preparar listas provisórias para rede de segurança determinística por preço
  const remainingMissingFromList: MissingFromListItem[] = raw.missingFromList.map(
    (extra) => ({
      receiptName: extra.receiptName,
      quantity: extra.quantity,
      unit: extra.unit,
      category:
        extra.category === 'outros'
          ? classifyItemCategory(extra.receiptName, favorites)
          : extra.category,
      receiptPrice: Number(extra.receiptTotalPrice.toFixed(2)),
    }),
  );

  const unmatchedListItems = items.filter((i) => !matchedMap.has(i.id));
  const finalMissingFromList: MissingFromListItem[] = [];

  for (const extra of remainingMissingFromList) {
    if (extra.receiptPrice > 0) {
      const priceCandidates = unmatchedListItems.filter(
        (listItem) =>
          listItem.price > 0 &&
          Math.abs(extra.receiptPrice - listItem.price) <= 0.05,
      );

      const sameCategoryMatch = priceCandidates.find(
        (c) => c.category === extra.category,
      );
      const autoMatch =
        sameCategoryMatch ??
        (priceCandidates.length === 1 ? priceCandidates[0] : undefined);

      if (autoMatch) {
        matchedMap.set(autoMatch.id, {
          itemId: autoMatch.id,
          listName: autoMatch.name,
          receiptName: extra.receiptName,
          receiptQuantity: extra.quantity,
          receiptUnit: extra.unit,
          listPrice: autoMatch.price,
          receiptTotalPrice: extra.receiptPrice,
        });
        const removeIdx = unmatchedListItems.findIndex((i) => i.id === autoMatch.id);
        if (removeIdx >= 0) {
          unmatchedListItems.splice(removeIdx, 1);
        }
        continue;
      }
    }

    finalMissingFromList.push(extra);
  }

  // 3. Calcular priceDifferences e matchedOkCount no TypeScript
  const matchedItems = Array.from(matchedMap.values());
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

  // 4. Calcular missingFromReceipt no TypeScript
  const missingFromReceipt: MissingFromReceiptItem[] = unmatchedListItems.map(
    (item) => ({
      itemId: item.id,
      listName: item.name,
      listPrice: item.price,
    }),
  );

  return {
    receiptTotal: raw.receiptTotal,
    receiptDiscounts: Number(raw.receiptDiscounts.toFixed(2)),
    matchedItems,
    priceDifferences,
    missingFromList: finalMissingFromList,
    missingFromReceipt,
    matchedOkCount,
  };
}

/**
 * Envia 1 ou mais fotos comprimidas da nota fiscal + itens da compra para o Gemini 3.5 Flash-Lite.
 * A IA apenas lê, consolida linhas repetidas e faz o casamento semântico; o TypeScript faz toda a matemática.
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
Você recebeu ${params.images.length} foto(s) da MESMA nota fiscal (podem ser partes sequenciais com linhas repetidas na borda entre fotos).

Lista de itens registrados no app (JSON):
${JSON.stringify(params.items)}

${ABBREVIATIONS_GUIDE}

REGRAS OBRIGATÓRIAS:
1. Leia TODOS os itens da nota fiscal evitando duplicar linhas que apareçam na sobreposição entre duas fotos.
2. AGRUPAMENTO OBRIGATÓRIO DE LINHAS REPETIDAS:
   - Se o caixa bipou o mesmo produto em várias linhas separadas (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50"), CONSOLIDE em um único item somando "receiptQuantity" (3) e "receiptTotalPrice" (16.50).
   - NUNCA coloque unidades repetidas de um produto já casado em "missingFromList".
3. CASAMENTO SEMÂNTICO + PREÇO:
   - Use o guia de abreviações acima e ignore marcas/tamanhos.
   - Se um item da nota tiver abreviação parcial e o mesmo preço (ou muito próximo) de um item da lista, É O MESMO ITEM — coloque em "matchedItems" com o "itemId" EXATO da lista.
   - Coloque em "matchedItems" TODOS os itens da nota que correspondem a um item da lista (mesmo quando o preço for igual!).
4. Extraia "receiptTotal" (valor líquido final pago na nota, já com descontos) e "receiptDiscounts" (soma total de descontos na nota, 0 se não houver).
5. NÃO calcule diferenças de preço nem itens faltando — retorne APENAS "receiptTotal", "receiptDiscounts", "matchedItems" e "missingFromList".

Retorne ESTRITAMENTE JSON válido neste formato (sem markdown):
{
  "receiptTotal": 145.90,
  "receiptDiscounts": 5.00,
  "matchedItems": [
    {
      "itemId": "id-exato-da-lista",
      "receiptName": "Nome limpo do produto na nota",
      "receiptQuantity": 1,
      "receiptUnit": "un",
      "receiptTotalPrice": 11.98
    }
  ],
  "missingFromList": [
    {
      "receiptName": "Biscoito Cream Cracker",
      "quantity": 1,
      "unit": "pct",
      "category": "mercearia",
      "receiptTotalPrice": 5.49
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

  const validated = GeminiRawAuditSchema.parse(parsedJson);
  return buildDeterministicAuditResult(validated, params.items, params.favorites);
}

/**
 * Simulação pronta para Modo Demo ou sem VITE_GEMINI_API_KEY:
 * 1 divergência de preço, 1 item extra na nota, 1 item faltando na nota e desconto informativo.
 */
export function createDemoReceiptAudit(
  items: AuditTargetItem[],
  favorites: FavoriteItem[],
): ReceiptAuditResult {
  const first = items[0];
  const second = items[1];
  const rest = items.slice(2);

  const matchedRaw: GeminiRawAudit['matchedItems'] = [];

  if (first) {
    matchedRaw.push({
      itemId: first.id,
      receiptName: `${first.name} (Cupom)`,
      receiptQuantity: first.quantity,
      receiptUnit: first.unit,
      receiptTotalPrice: Number((first.price + 2.4).toFixed(2)),
    });
  }

  for (const item of rest) {
    matchedRaw.push({
      itemId: item.id,
      receiptName: item.name,
      receiptQuantity: item.quantity,
      receiptUnit: item.unit,
      receiptTotalPrice: item.price,
    });
  }

  const extraName = 'Chocolate Meio Amargo 90g';
  const extraCat = classifyItemCategory(extraName, favorites);
  const missingRaw: GeminiRawAudit['missingFromList'] = [
    {
      receiptName: extraName,
      quantity: 1,
      unit: 'un',
      category: extraCat === 'outros' ? 'mercearia' : extraCat,
      receiptTotalPrice: 7.9,
    },
  ];

  const appTotal = items.reduce((sum, i) => sum + i.price, 0);
  const receiptTotal = Math.max(
    0,
    Number(
      (appTotal + (first ? 2.4 : 0) - (second ? second.price : 0) + 7.9).toFixed(2),
    ),
  );

  return buildDeterministicAuditResult(
    {
      receiptTotal,
      receiptDiscounts: 0,
      matchedItems: matchedRaw,
      missingFromList: missingRaw,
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
 * Audita o texto extraído da SEFAZ (NFC-e) usando gemini-3.5-flash-lite.
 * A IA apenas lê, consolida linhas repetidas e faz o casamento semântico; o TypeScript faz toda a matemática.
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
1. AGRUPAMENTO OBRIGATÓRIO DE LINHAS REPETIDAS:
   - Se o caixa bipou o mesmo produto em várias linhas separadas (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50"), CONSOLIDE em um único item somando "receiptQuantity" (3) e "receiptTotalPrice" (16.50).
   - NUNCA coloque unidades repetidas de um produto já casado em "missingFromList".
2. CASAMENTO SEMÂNTICO + PREÇO:
   - Use o guia de abreviações acima e ignore marcas/tamanhos (ex: "REQ CREM TIROLEZ 200G TRAD" R$ 11,98 = "Requeijão" R$ 11,98).
   - Se um item da nota tiver abreviação parcial e o mesmo preço (ou muito próximo) de um item da lista, É O MESMO ITEM — coloque em "matchedItems" com o "itemId" EXATO da lista.
   - Coloque em "matchedItems" TODOS os itens da NFC-e que correspondem a um item da lista (mesmo quando o preço bater exatamente!).
3. Extraia "receiptTotal" (valor líquido final pago na nota, já com descontos) e "receiptDiscounts" (soma total de descontos na nota, 0 se não houver).
4. NÃO calcule diferenças de preço nem itens faltando — retorne APENAS "receiptTotal", "receiptDiscounts", "matchedItems" e "missingFromList".

Retorne ESTRITAMENTE JSON válido neste formato (sem markdown):
{
  "receiptTotal": 145.90,
  "receiptDiscounts": 5.00,
  "matchedItems": [
    {
      "itemId": "id-exato-da-lista",
      "receiptName": "Nome limpo do produto na nota",
      "receiptQuantity": 1,
      "receiptUnit": "un",
      "receiptTotalPrice": 11.98
    }
  ],
  "missingFromList": [
    {
      "receiptName": "Biscoito Cream Cracker",
      "quantity": 1,
      "unit": "pct",
      "category": "mercearia",
      "receiptTotalPrice": 5.49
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

  const validated = GeminiRawAuditSchema.parse(parsedJson);
  return buildDeterministicAuditResult(validated, params.items, params.favorites);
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
