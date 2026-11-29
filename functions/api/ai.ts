interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  AI_DAILY_LIMIT?: string;
  ALLOWED_ORIGINS?: string;
}

interface EventContext {
  request: Request;
  env: Env;
}

interface AiRequestBody {
  systemPrompt?: string;
  userPrompt?: string;
  expectJson?: boolean;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Worker インスタンス単位の簡易日次レート制限（IP + UTC日付）
const dailyUsageByIp = new Map<string, { day: string; count: number }>();

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function pruneOldUsage(today: string): void {
  if (dailyUsageByIp.size < 500) return;
  for (const [k, v] of dailyUsageByIp.entries()) {
    if (v.day !== today) dailyUsageByIp.delete(k);
  }
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: EventContext): Promise<Response> {
  const allowedRaw = context.env.ALLOWED_ORIGINS?.trim();
  if (allowedRaw) {
    const origin = context.request.headers.get('Origin') || '';
    const allowed = allowedRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (origin && !allowed.includes(origin)) {
      return jsonResponse({ ok: false, error: '許可されていないオリジンからのリクエストです。' }, 403);
    }
  }

  const apiKey = context.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        ok: false,
        code: 'NOT_CONFIGURED',
        error: 'サイト内蔵お試し枠の GEMINI_API_KEY が未設定です。',
      },
      503
    );
  }

  let body: AiRequestBody;
  try {
    body = (await context.request.json()) as AiRequestBody;
  } catch {
    return jsonResponse({ ok: false, error: '不正なリクエスト形式です。' }, 400);
  }

  const userPrompt = typeof body.userPrompt === 'string' ? body.userPrompt.trim() : '';
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt.trim() : '';
  if (!userPrompt) {
    return jsonResponse({ ok: false, error: 'プロンプトが空です。' }, 400);
  }
  if (userPrompt.length > 12000 || systemPrompt.length > 3000) {
    return jsonResponse({ ok: false, error: '入力文字数が上限を超えています。' }, 400);
  }

  const dailyLimit = Math.max(1, Math.min(50, Number(context.env.AI_DAILY_LIMIT) || 5));
  const ip =
    context.request.headers.get('CF-Connecting-IP') ||
    context.request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  const today = getTodayUtc();
  pruneOldUsage(today);

  const current = dailyUsageByIp.get(ip);
  const usedCount = current && current.day === today ? current.count : 0;
  if (usedCount >= dailyLimit) {
    return jsonResponse(
      {
        ok: false,
        code: 'RATE_LIMITED',
        error: `1日の無料お試し回数上限（${dailyLimit}回）に達しました。設定画面から Ecosia / DeepSeek 連携または BYOK をご利用ください。`,
      },
      429
    );
  }

  const model = context.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1600,
          ...(body.expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });

    if (!geminiRes.ok) {
      return jsonResponse(
        { ok: false, error: `AIサーバー応答エラー (HTTP ${geminiRes.status})。` },
        502
      );
    }

    const payload = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';

    if (!text) {
      return jsonResponse({ ok: false, error: 'AIから空の応答が返されました。' }, 502);
    }

    dailyUsageByIp.set(ip, { day: today, count: usedCount + 1 });
    return jsonResponse({ ok: true, text, remaining: Math.max(0, dailyLimit - (usedCount + 1)) }, 200);
  } catch {
    return jsonResponse(
      { ok: false, error: 'AIプロキシ通信中にエラーが発生しました。' },
      502
    );
  }
}
