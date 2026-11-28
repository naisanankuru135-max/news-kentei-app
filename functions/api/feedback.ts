interface Env {
  DISCORD_WEBHOOK_URL?: string;
}

interface EventContext {
  request: Request;
  env: Env;
}

type FeedbackType = 'content_error' | 'bug' | 'feature' | 'inquiry';

interface RequestBody {
  type?: FeedbackType;
  title?: string;
  content?: string;
  email?: string;
  contextRef?: {
    type?: 'quiz' | 'news';
    id?: string;
    label?: string;
  } | null;
  includeDeviceInfo?: boolean;
  userAgent?: string;
  pageUrl?: string;
  website?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const TYPE_META: Record<FeedbackType, { label: string; color: number }> = {
  content_error: { label: '誤字・内容の誤り報告', color: 0xd97706 },
  bug: { label: 'バグ・不具合報告', color: 0xb8331b },
  feature: { label: '機能要望・改善案', color: 0x1f5c43 },
  inquiry: { label: 'その他・お問い合わせ', color: 0x1e3a5f },
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: EventContext): Promise<Response> {
  let body: RequestBody;
  try {
    body = (await context.request.json()) as RequestBody;
  } catch {
    return jsonResponse({ ok: false, error: '不正なリクエスト形式です。' }, 400);
  }

  // ハニーポット（自動ボット入力のサイレント破棄）
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content) {
    return jsonResponse({ ok: false, error: 'お問い合わせ内容を入力してください。' }, 400);
  }
  if (content.length > 2000) {
    return jsonResponse({ ok: false, error: 'お問い合わせ内容は2000文字以内で入力してください。' }, 400);
  }

  const webhookUrl = context.env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return jsonResponse(
      {
        ok: false,
        code: 'NOT_CONFIGURED',
        error: '送信先 Webhook が設定されていません。環境変数 DISCORD_WEBHOOK_URL を設定してください。',
      },
      503
    );
  }

  const typeKey: FeedbackType =
    body.type && body.type in TYPE_META ? body.type : 'inquiry';
  const meta = TYPE_META[typeKey];
  const title = (typeof body.title === 'string' ? body.title.trim() : '').slice(0, 120);
  const email = (typeof body.email === 'string' ? body.email.trim() : '').slice(0, 160);

  const nowJst = new Date().toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    {
      name: '内容・詳細',
      value: content.slice(0, 1024),
      inline: false,
    },
  ];

  if (body.contextRef && (body.contextRef.id || body.contextRef.label)) {
    const kind = body.contextRef.type === 'quiz' ? '収録問題' : '日刊時事';
    const refText = [kind, body.contextRef.label, body.contextRef.id ? `ID: ${body.contextRef.id}` : '']
      .filter(Boolean)
      .join(' / ');
    fields.push({
      name: '対象箇所',
      value: refText.slice(0, 512),
      inline: false,
    });
  }

  fields.push({
    name: '返信用メールアドレス',
    value: email ? `\`${email}\`` : '未記入（返信不要）',
    inline: true,
  });

  if (body.includeDeviceInfo !== false) {
    const ua = (typeof body.userAgent === 'string' ? body.userAgent.trim() : 'unknown').slice(0, 180);
    const pageUrl = (typeof body.pageUrl === 'string' ? body.pageUrl.trim() : '').slice(0, 200);
    fields.push({
      name: '環境・送信日時',
      value: `送信日時: ${nowJst}\n${pageUrl ? `URL: ${pageUrl}\n` : ''}UA: ${ua}`.slice(0, 512),
      inline: true,
    });
  }

  const embedTitle = `[${meta.label}] ${title || '（件名なし）'}`.slice(0, 250);

  const discordPayload = {
    username: 'ニュース検定 総合学習帳 お問い合わせBot',
    embeds: [
      {
        title: embedTitle,
        color: meta.color,
        fields,
        footer: {
          text: 'ニュース検定 総合学習帳 Feedback System',
        },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  try {
    const discordRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordPayload),
    });

    if (discordRes.ok || discordRes.status === 204) {
      return jsonResponse({ ok: true }, 200);
    }

    return jsonResponse(
      { ok: false, error: `通知サーバーへの送信に失敗しました (HTTP ${discordRes.status})。` },
      502
    );
  } catch {
    return jsonResponse(
      { ok: false, error: '通信エラーが発生しました。時間をおいて再度お試しください。' },
      502
    );
  }
}
