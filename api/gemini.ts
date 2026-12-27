import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';

const InlineImageSchema = z.object({
  base64: z.string().min(1),
  mimeType: z
    .enum(['image/jpeg', 'image/png', 'image/webp'])
    .optional()
    .default('image/jpeg'),
});

const GeminiProxyRequestSchema = z.object({
  prompt: z.string().min(1).max(60_000),
  images: z.array(InlineImageSchema).max(6).optional().default([]),
  responseMimeType: z
    .enum(['application/json', 'text/plain'])
    .optional()
    .default('application/json'),
  temperature: z.number().min(0).max(2).optional().default(0.1),
});

const MODEL_NAME = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 28_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Serviço de IA não configurado no servidor (defina GEMINI_API_KEY nas variáveis da Vercel).',
      },
      503,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Corpo JSON inválido.' }, 400);
  }

  const parsed = GeminiProxyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos.',
      },
      400,
    );
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: MODEL_NAME,
      generationConfig: {
        responseMimeType: parsed.data.responseMimeType,
        temperature: parsed.data.temperature,
      },
    });

    const parts: Array<
      string | { inlineData: { data: string; mimeType: string } }
    > = [
      parsed.data.prompt,
      ...parsed.data.images.map((img) => ({
        inlineData: {
          data: img.base64,
          mimeType: img.mimeType,
        },
      })),
    ];

    const generationPromise = model.generateContent(parts);
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error('TIMEOUT'));
      }, TIMEOUT_MS);
    });

    const response = await Promise.race([generationPromise, timeoutPromise]);
    const text = response.response.text().trim();

    if (!text) {
      return jsonResponse(
        { ok: false, error: 'A IA retornou uma resposta vazia. Tente novamente.' },
        502,
      );
    }

    return jsonResponse({ ok: true, text }, 200);
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === 'TIMEOUT';
    return jsonResponse(
      {
        ok: false,
        error: isTimeout
          ? 'Tempo esgotado ao consultar a IA. Tente novamente.'
          : 'Não foi possível processar a requisição de IA no momento.',
      },
      isTimeout ? 504 : 502,
    );
  }
}
