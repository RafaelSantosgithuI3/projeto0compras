import { z } from 'zod';

const RequestBodySchema = z.object({
  url: z
    .string()
    .trim()
    .url('URL inválida.')
    .refine(
      (val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Apenas URLs http ou https são permitidas.' },
    ),
});

const ALLOWED_FISCAL_HOST_PATTERN =
  /(sefaz|fazenda|nfce|sat|sefa|sef|sefin|\.gov\.br)/i;

const PRIVATE_HOST_PATTERN =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?)/i;

const BLOCK_OR_CAPTCHA_PATTERN =
  /(g-recaptcha|recaptcha|hcaptcha|cf-turnstile|cloudflare|acesso negado|access denied|attention required|verify you are human)/i;

const MAX_TEXT_LENGTH = 25_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : ' ';
    });
}

function cleanHtmlToStructuredText(html: string): string {
  const withoutBlocks = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ');

  const withLayout = withoutBlocks
    .replace(/<\/(tr|p|div|li|h[1-6]|section|article|header|footer|table)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th|span)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  const decoded = decodeHtmlEntities(withLayout);

  const lines = decoded
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0);

  return lines.join('\n').slice(0, MAX_TEXT_LENGTH);
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { ok: false, reason: 'invalid_json', message: 'Corpo JSON inválido.' },
      400,
    );
  }

  const parsed = RequestBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        ok: false,
        reason: 'invalid_url',
        message: parsed.error.issues[0]?.message ?? 'URL inválida.',
      },
      400,
    );
  }

  const targetUrl = parsed.data.url;
  const parsedUrl = new URL(targetUrl);

  // Proteção Anti-SSRF: bloqueia hosts privados e exige domínio fiscal brasileiro
  if (
    PRIVATE_HOST_PATTERN.test(parsedUrl.hostname) ||
    !ALLOWED_FISCAL_HOST_PATTERN.test(parsedUrl.hostname)
  ) {
    return jsonResponse(
      {
        ok: false,
        reason: 'invalid_domain',
        message:
          'Domínio não permitido. Informe um link oficial de NFC-e (SEFAZ / .gov.br).',
      },
      400,
    );
  }

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });

    if (res.status === 403 || res.status === 429 || res.status === 503) {
      return jsonResponse({ ok: false, reason: 'captcha_or_blocked' }, 200);
    }

    if (!res.ok) {
      return jsonResponse(
        {
          ok: false,
          reason: 'fetch_error',
          message: `Portal da SEFAZ retornou status ${res.status}.`,
        },
        200,
      );
    }

    const html = await res.text();
    const cleanedText = cleanHtmlToStructuredText(html);

    if (
      BLOCK_OR_CAPTCHA_PATTERN.test(html) ||
      BLOCK_OR_CAPTCHA_PATTERN.test(cleanedText) ||
      cleanedText.length < 120
    ) {
      return jsonResponse({ ok: false, reason: 'captcha_or_blocked' }, 200);
    }

    return jsonResponse(
      {
        ok: true,
        rawText: cleanedText,
        sourceUrl: res.url || targetUrl,
      },
      200,
    );
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    return jsonResponse(
      {
        ok: false,
        reason: isTimeout ? 'timeout' : 'network_error',
        message: isTimeout
          ? 'Tempo esgotado ao consultar a SEFAZ.'
          : 'Erro de conexão ao consultar a SEFAZ.',
      },
      200,
    );
  }
}
