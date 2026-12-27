import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '@/config/env';
import {
  CategorySchema,
  UnitSchema,
  type FavoriteItem,
  type UnitType,
} from '@/shared/types/domain';
import { classifyItemCategory } from '@/shared/utils/classifyCategory';

export interface AuditTargetItem {
  id: string;
  name: string;
  quantity: number;
  unit: UnitType;
  /** Valor total atual do item no app (0 se não informado) */
  price: number;
}

export const PriceDifferenceSchema = z.object({
  itemId: z.string().min(1),
  listName: z.string().min(1),
  receiptName: z.string().min(1),
  listPrice: z.number().min(0),
  receiptPrice: z.number().min(0),
  difference: z.number(),
});

export const MissingFromListSchema = z.object({
  receiptName: z.string().min(1),
  quantity: z.number().positive().default(1),
  unit: UnitSchema.catch('un'),
  category: CategorySchema.catch('outros'),
  receiptPrice: z.number().min(0),
});

export const MissingFromReceiptSchema = z.object({
  itemId: z.string().min(1),
  listName: z.string().min(1),
  listPrice: z.number().min(0),
});

export const ReceiptAuditResultSchema = z.object({
  receiptTotal: z.number().min(0).nullable().default(null),
  priceDifferences: z.array(PriceDifferenceSchema).default([]),
  missingFromList: z.array(MissingFromListSchema).default([]),
  missingFromReceipt: z.array(MissingFromReceiptSchema).default([]),
  matchedOkCount: z.number().int().min(0).default(0),
});

export type PriceDifference = z.infer<typeof PriceDifferenceSchema>;
export type MissingFromListItem = z.infer<typeof MissingFromListSchema>;
export type MissingFromReceiptItem = z.infer<typeof MissingFromReceiptSchema>;
export type ReceiptAuditResult = z.infer<typeof ReceiptAuditResultSchema>;

/**
 * Envia 1 ou mais fotos comprimidas da nota fiscal + itens da compra para o Gemini 3.5 Flash-Lite
 * e retorna a auditoria estruturada e validada com Zod.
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

  const prompt = `Você é um auditor especialista em notas fiscais de supermercado no Brasil (NFC-e / cupom fiscal).
Você recebeu ${params.images.length} foto(s) da MESMA nota fiscal (podem ser partes sequenciais: topo, meio, fim, com linhas repetidas na borda entre fotos).

Lista de itens registrados no app (JSON):
${JSON.stringify(params.items)}

REGRAS OBRIGATÓRIAS:
1. Leia todos os itens da nota fiscal e EVITE DUPLICAR linhas que apareçam repetidas na sobreposição entre duas fotos.
2. AGRUPAMENTO OBRIGATÓRIO DE LINHAS REPETIDAS DA NOTA (ANTES DE COMPARAR):
   - Notas fiscais frequentemente listam o mesmo produto em várias linhas separadas quando o caixa bipa unidade por unidade (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50").
   - ANTES de comparar com a lista de compras, CONSOLIDE/AGRUPE todos os itens idênticos da nota em um único registro, somando as quantidades (quantity: 3) e somando o valor total pago (receiptPrice: 16.50).
   - NUNCA classifique unidades repetidas do mesmo produto como "missingFromList" se o produto já existe na lista de compras.
3. Extraia o valor total final pago na nota em "receiptTotal" (número, ou null se não visível).
4. CRUZAMENTO HÍBRIDO (NOME SEMÂNTICO + PREÇO):
   - Não dependa apenas do nome para dar match entre a nota e a lista de compras.
   - Faça correlação semântica ignorando marcas e abreviações (ex: "LEITE PO ITALAC 1KG" -> "Leite em pó", "DET LIQ YPE 500" -> "Detergente", "BISCOITO RECH" -> "Bolacha").
   - Use o PREÇO como critério forte de desempate: se a abreviação for confusa mas o valor na nota for igual (ou muito próximo) ao preço anotado em um item ainda sem match na lista, correlacione os dois.
5. COMPARAÇÃO INTELIGENTE DE PREÇO (UNITÁRIO VS. TOTAL):
   - Considere que no app o usuário pode ter anotado o valor total daquele item ou o valor unitário.
   - Compare "listPrice" com o valor total consolidado da nota ("receiptPrice") e SÓ reporte em "priceDifferences" quando houver divergência real maior que R$ 0,05 (|receiptPrice - listPrice| > 0.05) APÓS a consolidação das quantidades.
6. Classifique os resultados:
   - "priceDifferences": itens presentes nos dois com divergência real > R$ 0,05 após consolidação. Use "difference": Number((receiptPrice - listPrice).toFixed(2)) e o "itemId" EXATO da lista.
   - "missingFromList": itens presentes na nota que NÃO estavam na lista do app (já consolidados sem duplicar). Sugira "category" entre: hortifruti, acougue, laticinios, mercearia, bebidas, limpeza, higiene, outros.
   - "missingFromReceipt": itens da lista do app que NÃO apareceram na nota fiscal. Use o "itemId" EXATO da lista.
   - "matchedOkCount": quantidade de itens que bateram certinho (diferença <= R$ 0,05).

Retorne ESTRITAMENTE um JSON válido neste formato (sem markdown):
{
  "receiptTotal": 145.90,
  "priceDifferences": [
    {
      "itemId": "id-exato",
      "listName": "Nome na lista",
      "receiptName": "Nome limpo da nota",
      "listPrice": 20.00,
      "receiptPrice": 22.50,
      "difference": 2.50
    }
  ],
  "missingFromList": [
    {
      "receiptName": "Biscoito Cream Cracker",
      "quantity": 1,
      "unit": "pct",
      "category": "mercearia",
      "receiptPrice": 5.49
    }
  ],
  "missingFromReceipt": [
    {
      "itemId": "id-exato",
      "listName": "Nome na lista",
      "listPrice": 8.90
    }
  ],
  "matchedOkCount": 3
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

  const validated = ReceiptAuditResultSchema.parse(parsedJson);
  const validIds = new Set(params.items.map((i) => i.id));

  return {
    receiptTotal: validated.receiptTotal,
    matchedOkCount: validated.matchedOkCount,
    priceDifferences: validated.priceDifferences
      .filter((d) => validIds.has(d.itemId) && Math.abs(d.receiptPrice - d.listPrice) > 0.05)
      .map((d) => ({
        ...d,
        difference: Number((d.receiptPrice - d.listPrice).toFixed(2)),
      })),
    missingFromList: validated.missingFromList.map((m) => ({
      ...m,
      category:
        m.category === 'outros'
          ? classifyItemCategory(m.receiptName, params.favorites)
          : m.category,
    })),
    missingFromReceipt: validated.missingFromReceipt.filter((m) =>
      validIds.has(m.itemId),
    ),
  };
}

/**
 * Simulação pronta para Modo Demo ou sem VITE_GEMINI_API_KEY:
 * 1 divergência de preço, 1 item extra na nota e 1 item faltando na nota.
 */
export function createDemoReceiptAudit(
  items: AuditTargetItem[],
  favorites: FavoriteItem[],
): ReceiptAuditResult {
  const first = items[0];
  const second = items[1];
  const restCount = Math.max(0, items.length - 2);

  const priceDifferences: PriceDifference[] = first
    ? [
        {
          itemId: first.id,
          listName: first.name,
          receiptName: `${first.name} (Cupom)`,
          listPrice: first.price,
          receiptPrice: Number((first.price + 2.4).toFixed(2)),
          difference: 2.4,
        },
      ]
    : [];

  const missingFromReceipt: MissingFromReceiptItem[] = second
    ? [
        {
          itemId: second.id,
          listName: second.name,
          listPrice: second.price,
        },
      ]
    : [];

  const extraName = 'Chocolate Meio Amargo 90g';
  const missingFromList: MissingFromListItem[] = [
    {
      receiptName: extraName,
      quantity: 1,
      unit: 'un',
      category: classifyItemCategory(extraName, favorites) === 'outros'
        ? 'mercearia'
        : classifyItemCategory(extraName, favorites),
      receiptPrice: 7.9,
    },
  ];

  const appTotal = items.reduce((sum, i) => sum + i.price, 0);
  const receiptTotal = Number(
    (
      appTotal +
      (first ? 2.4 : 0) -
      (second ? second.price : 0) +
      7.9
    ).toFixed(2),
  );

  return {
    receiptTotal: Math.max(0, receiptTotal),
    priceDifferences,
    missingFromList,
    missingFromReceipt,
    matchedOkCount: restCount,
  };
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

/**
 * Chama a Serverless Function `/api/fetch-nfce` para obter o texto limpo da NFC-e na SEFAZ.
 */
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

  // Em `npm run dev` local sem `vercel dev`, `/api/fetch-nfce` retorna 404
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
 * Audita o texto extraído do portal da SEFAZ (NFC-e) contra a lista da compra
 * usando gemini-3.5-flash-lite e o mesmo schema Zod da conferência por foto.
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

  const prompt = `Você é um auditor especialista em NFC-e (Nota Fiscal de Consumidor Eletrônica) do Brasil.
Abaixo está o texto extraído diretamente do portal da SEFAZ e a lista de itens registrados no app pelo casal.

Lista de itens no app (JSON):
${JSON.stringify(params.items)}

Texto extraído da NFC-e (SEFAZ):
"""
${params.rawText.slice(0, 25000)}
"""

REGRAS OBRIGATÓRIAS:
1. AGRUPAMENTO OBRIGATÓRIO DE LINHAS REPETIDAS DA NOTA (ANTES DE COMPARAR):
   - Notas fiscais frequentemente listam o mesmo produto em várias linhas separadas quando o caixa bipa unidade por unidade (ex: 3 linhas de "1x LEITE INTEGRAL R$ 5,50").
   - ANTES de comparar com a lista de compras, CONSOLIDE/AGRUPE todos os itens idênticos da NFC-e em um único registro, somando as quantidades (quantity: 3) e somando o valor total pago (receiptPrice: 16.50).
   - NUNCA classifique unidades repetidas do mesmo produto como "missingFromList" se o produto já existe na lista de compras.
2. Extraia o valor total final pago na nota em "receiptTotal" (número, ou null se não encontrado).
3. CRUZAMENTO HÍBRIDO (NOME SEMÂNTICO + PREÇO):
   - Não dependa apenas do nome para dar match entre a NFC-e e a lista de compras.
   - Faça correlação semântica ignorando abreviações fiscais da SEFAZ (ex: "LT PO INT ITALAC" -> "Leite em pó", "DET LIQ YPE 500" -> "Detergente", "BISCOITO RECH" -> "Bolacha", "PT FRANGO RESF" -> "Peito de Frango").
   - Use o PREÇO como critério forte de desempate: se a abreviação for confusa mas o valor na nota for igual (ou muito próximo) ao preço anotado em um item ainda sem match na lista, correlacione os dois.
4. COMPARAÇÃO INTELIGENTE DE PREÇO (UNITÁRIO VS. TOTAL):
   - Considere que no app o usuário pode ter anotado o valor total daquele item ou o valor unitário.
   - Compare "listPrice" com o valor total consolidado da nota ("receiptPrice") e SÓ reporte em "priceDifferences" quando houver divergência real maior que R$ 0,05 (|receiptPrice - listPrice| > 0.05) APÓS a consolidação das quantidades.
5. Classifique os resultados:
   - "priceDifferences": itens presentes nos dois com divergência real > R$ 0,05 após consolidação. Use "itemId" EXATO da lista e "difference": Number((receiptPrice - listPrice).toFixed(2)).
   - "missingFromList": itens presentes na NFC-e que NÃO estavam na lista do app (já consolidados sem duplicar). Sugira "category" entre: hortifruti, acougue, laticinios, mercearia, bebidas, limpeza, higiene, outros.
   - "missingFromReceipt": itens da lista do app que NÃO apareceram na NFC-e. Use "itemId" EXATO da lista.
   - "matchedOkCount": quantidade de itens que bateram certinho (diferença <= R$ 0,05).

Retorne ESTRITAMENTE JSON válido neste formato (sem markdown):
{
  "receiptTotal": 145.90,
  "priceDifferences": [
    {
      "itemId": "id-exato",
      "listName": "Nome na lista",
      "receiptName": "Nome limpo do produto",
      "listPrice": 20.00,
      "receiptPrice": 22.50,
      "difference": 2.50
    }
  ],
  "missingFromList": [
    {
      "receiptName": "Biscoito Cream Cracker",
      "quantity": 1,
      "unit": "pct",
      "category": "mercearia",
      "receiptPrice": 5.49
    }
  ],
  "missingFromReceipt": [
    {
      "itemId": "id-exato",
      "listName": "Nome na lista",
      "listPrice": 8.90
    }
  ],
  "matchedOkCount": 3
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

  const validated = ReceiptAuditResultSchema.parse(parsedJson);
  const validIds = new Set(params.items.map((i) => i.id));

  return {
    receiptTotal: validated.receiptTotal,
    matchedOkCount: validated.matchedOkCount,
    priceDifferences: validated.priceDifferences
      .filter(
        (d) =>
          validIds.has(d.itemId) && Math.abs(d.receiptPrice - d.listPrice) > 0.05,
      )
      .map((d) => ({
        ...d,
        difference: Number((d.receiptPrice - d.listPrice).toFixed(2)),
      })),
    missingFromList: validated.missingFromList.map((m) => ({
      ...m,
      category:
        m.category === 'outros'
          ? classifyItemCategory(m.receiptName, params.favorites)
          : m.category,
    })),
    missingFromReceipt: validated.missingFromReceipt.filter((m) =>
      validIds.has(m.itemId),
    ),
  };
}

/**
 * Gera um texto fictício realista de NFC-e para testar o fluxo de QR Code no Modo Demo.
 */
export function createDemoQrNfceText(items: AuditTargetItem[]): string {
  const lines: string[] = [
    'DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica',
    'SUPERMERCADO EXEMPLO LTDA - CNPJ: 12.345.678/0001-99',
    '----------------------------------------',
  ];

  let total = 0;
  items.forEach((item, idx) => {
    // Pula o 2º item para simular item faltando na nota
    if (idx === 1) return;
    const price = idx === 0 ? Number((item.price + 2.4).toFixed(2)) : item.price;
    total += price;
    lines.push(
      `${item.name.toUpperCase()} (Código: ${1000 + idx})`,
      `Qtde.: ${item.quantity} UN: ${item.unit.toUpperCase()} Vl. Total: ${price.toFixed(2).replace('.', ',')}`,
    );
  });

  // Item extra presente na nota mas fora da lista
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
