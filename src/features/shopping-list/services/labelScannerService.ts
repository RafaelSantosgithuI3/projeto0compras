import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '@/config/env';
import {
  CategorySchema,
  UnitSchema,
  type FavoriteItem,
  type ShoppingItem,
} from '@/shared/types/domain';
import { classifyItemCategory } from '@/shared/utils/classifyCategory';

export const labelScanResultSchema = z.object({
  labelType: z.enum(['weighed', 'shelf']),
  productName: z.string().trim().min(1),
  rawLabelText: z.string().optional().default(''),
  matchedItemId: z.string().nullable().default(null),
  quantity: z.number().positive().default(1),
  unit: UnitSchema.catch('un'),
  price: z.number().min(0),
  pricePerKg: z.number().min(0).nullable().optional().default(null),
  wholesalePrice: z.number().min(0).nullable().optional().default(null),
  category: CategorySchema.catch('outros'),
});

export type LabelScanResult = z.infer<typeof labelScanResultSchema>;

/**
 * Envia foto comprimida da etiqueta + lista de itens pendentes para o Gemini 3.5 Flash-Lite
 * e retorna resultado estruturado e validado com Zod.
 */
export async function scanSupermarketLabel(params: {
  base64: string;
  mimeType: 'image/jpeg';
  pendingItems: ShoppingItem[];
  favorites: FavoriteItem[];
}): Promise<LabelScanResult> {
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

  const compactPending = params.pendingItems.map((i) => ({
    id: i.id,
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    category: i.category,
  }));

  const prompt = `Você é um leitor especialista de etiquetas de supermercado no Brasil (gôndola e balança de açougue/frios/hortifrúti).
Analise a foto da etiqueta e compare com os itens pendentes da lista de compras abaixo.

Lista de itens pendentes (JSON):
${JSON.stringify(compactPending)}

REGRAS OBRIGATÓRIAS:
1. CORRELAÇÃO SEMÂNTICA COM A LISTA:
   - Compare o produto da etiqueta com os itens pendentes por equivalência real de produto, ignorando marcas, abreviações e tamanho de embalagem.
   - Exemplos: "LEITE PO INT ITALAC 1KG" -> dá match com "Leite em pó"; "PATINHO BOVINO MOIDO" ou "ACEM CUBOS" -> dá match com "Carne moída" ou "Picadinho".
   - Se houver correspondência confiável, preencha "matchedItemId" com o "id" EXATO do item da lista. Caso contrário, retorne null.

2. DETECÇÃO DE TIPO DE ETIQUETA ("labelType"):
   - "weighed" (Etiqueta de Balança — carnes, açougue, frios, hortifrúti pesados):
     * Extraia o PESO EXATO em kg em "quantity" (ex: 1.345 para 1,345 kg) e defina "unit": "kg".
     * Extraia o VALOR TOTAL A PAGAR (ex: 53.80) em "price". NUNCA coloque o preço por quilo em "price".
     * Coloque o preço por quilo (se visível) em "pricePerKg" (ou null).
   - "shelf" (Etiqueta de Gôndola):
     * Extraia o nome limpo e legível em português em "productName".
     * Extraia o preço unitário principal de varejo em "price".
     * Se houver preço de atacado ou clube/app na etiqueta, extraia em "wholesalePrice" (ou null).
     * Sugira "category" entre: hortifruti, acougue, laticinios, mercearia, bebidas, limpeza, higiene, outros.
     * Sugira "unit" entre: un, kg, g, L, ml, pct, cx, dz.

3. Retorne ESTRITAMENTE um JSON válido neste formato (sem markdown):
{
  "labelType": "weighed" | "shelf",
  "productName": "Nome limpo do produto",
  "rawLabelText": "Texto principal lido na etiqueta",
  "matchedItemId": "id-exato-da-lista-ou-null",
  "quantity": 1,
  "unit": "un",
  "price": 12.90,
  "pricePerKg": null,
  "wholesalePrice": null,
  "category": "mercearia"
}`;

  const response = await model.generateContent([
    prompt,
    {
      inlineData: {
        data: params.base64,
        mimeType: params.mimeType,
      },
    },
  ]);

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
    throw new Error('Etiqueta ilegível. Tente aproximar a câmera e fotografar novamente.');
  }

  const validated = labelScanResultSchema.parse(parsedJson);

  // Garante que matchedItemId realmente existe nos itens pendentes
  const validIds = new Set(params.pendingItems.map((i) => i.id));
  const safeMatchedId =
    validated.matchedItemId && validIds.has(validated.matchedItemId)
      ? validated.matchedItemId
      : null;

  // Fallback para classificador local caso a IA devolva 'outros'
  const resolvedCategory =
    validated.category === 'outros'
      ? classifyItemCategory(validated.productName, params.favorites)
      : validated.category;

  return {
    ...validated,
    matchedItemId: safeMatchedId,
    category: resolvedCategory,
    unit: validated.labelType === 'weighed' ? 'kg' : validated.unit,
  };
}

/**
 * Simulador realista para Modo Demo ou quando VITE_GEMINI_API_KEY não estiver definida.
 */
export function createDemoScanSimulation(
  kind: 'shelf' | 'weighed',
  pendingItems: ShoppingItem[],
  favorites: FavoriteItem[],
): LabelScanResult {
  if (kind === 'weighed') {
    const meatMatch = pendingItems.find((i) => i.category === 'acougue');
    return {
      labelType: 'weighed',
      productName: meatMatch ? meatMatch.name : 'Patinho Bovino Moído',
      rawLabelText: meatMatch
        ? `${meatMatch.name.toUpperCase()} RESF • PESO 1,345 KG • R$/KG 22,90 • TOTAL R$ 30,80`
        : 'PATINHO BOVINO MOIDO • PESO 1,345 KG • R$/KG 39,90 • TOTAL R$ 53,67',
      matchedItemId: meatMatch?.id ?? null,
      quantity: 1.345,
      unit: 'kg',
      price: meatMatch ? 30.8 : 53.67,
      pricePerKg: meatMatch ? 22.9 : 39.9,
      wholesalePrice: null,
      category: 'acougue',
    };
  }

  const shelfMatch =
    pendingItems.find((i) => i.category !== 'acougue') ?? pendingItems[0];

  const productName = shelfMatch ? shelfMatch.name : 'Leite em Pó Integral 400g';
  const basePrice = shelfMatch && shelfMatch.unitPrice > 0 ? shelfMatch.unitPrice : 18.9;
  const wholesalePrice = Number((basePrice * 0.9).toFixed(2));

  return {
    labelType: 'shelf',
    productName,
    rawLabelText: `${productName.toUpperCase()} • VAREJO R$ ${basePrice.toFixed(2).replace('.', ',')} • ATACADO R$ ${wholesalePrice.toFixed(2).replace('.', ',')}`,
    matchedItemId: shelfMatch?.id ?? null,
    quantity: shelfMatch?.quantity ?? 1,
    unit: shelfMatch?.unit ?? 'un',
    price: basePrice,
    pricePerKg: null,
    wholesalePrice,
    category:
      shelfMatch?.category ?? classifyItemCategory(productName, favorites),
  };
}
