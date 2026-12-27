import { z } from 'zod';

const GeminiProxyResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    text: z.string().min(1),
  }),
  z.object({
    ok: z.literal(false),
    error: z.string().optional().default('Erro ao consultar a IA.'),
  }),
]);

export interface GeminiProxyImage {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface GeminiProxyPayload {
  prompt: string;
  images?: GeminiProxyImage[];
  responseMimeType?: 'application/json' | 'text/plain';
  temperature?: number;
}

/**
 * Chama o endpoint server-side `/api/gemini` na Vercel sem expor nenhuma chave no navegador.
 */
export async function callGeminiProxy(
  payload: GeminiProxyPayload,
): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sem conexão com a internet para consultar a IA.');
  }

  let res: Response;
  try {
    res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: payload.prompt,
        images: payload.images ?? [],
        responseMimeType: payload.responseMimeType ?? 'application/json',
        temperature: payload.temperature ?? 0.1,
      }),
    });
  } catch {
    throw new Error('Falha de conexão com o servidor de IA.');
  }

  if (res.status === 404) {
    throw new Error(
      'Endpoint /api/gemini indisponível em localhost sem `vercel dev`. Use o Modo Demo ou faça deploy na Vercel.',
    );
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error('Resposta inválida do servidor de IA.');
  }

  const parsed = GeminiProxyResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error('Formato de resposta inesperado do servidor de IA.');
  }

  if (!parsed.data.ok) {
    throw new Error(parsed.data.error);
  }

  return parsed.data.text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}
