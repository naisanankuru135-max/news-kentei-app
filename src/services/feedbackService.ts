export type FeedbackType = 'content_error' | 'bug' | 'feature' | 'inquiry';

export interface FeedbackContextRef {
  type: 'quiz' | 'news';
  id: string;
  label?: string;
}

export interface FeedbackPayload {
  type: FeedbackType;
  title: string;
  content: string;
  email?: string;
  contextRef?: FeedbackContextRef | null;
  includeDeviceInfo?: boolean;
  website?: string;
}

export interface FeedbackResult {
  ok: boolean;
  error?: string;
  code?: string;
}

const COOLDOWN_KEY = 'news_kentei_feedback_last_sent';
const COOLDOWN_MS = 30_000;

export function getFeedbackCooldownRemainingMs(): number {
  try {
    const raw = localStorage.getItem(COOLDOWN_KEY);
    if (!raw) return 0;
    const elapsed = Date.now() - Number(raw);
    return elapsed >= 0 && elapsed < COOLDOWN_MS ? COOLDOWN_MS - elapsed : 0;
  } catch {
    return 0;
  }
}

export async function sendFeedback(payload: FeedbackPayload): Promise<FeedbackResult> {
  const remaining = getFeedbackCooldownRemainingMs();
  if (remaining > 0) {
    return {
      ok: false,
      code: 'COOLDOWN',
      error: `連続送信を防ぐため、あと ${Math.ceil(remaining / 1000)} 秒ほどお待ちください。`,
    };
  }

  const endpoint =
    (import.meta.env.VITE_FEEDBACK_ENDPOINT as string | undefined)?.trim() || './api/feedback';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...payload,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        pageUrl: typeof window !== 'undefined' ? window.location.href : '',
      }),
    });

    if (res.status === 204 || res.ok) {
      try {
        localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
      } catch {
        // ignore storage quota errors
      }
      return { ok: true };
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { error?: string; code?: string };
      return {
        ok: false,
        code: data.code || `HTTP_${res.status}`,
        error: data.error || `送信に失敗しました (HTTP ${res.status})。`,
      };
    }

    return {
      ok: false,
      code: 'ENDPOINT_UNAVAILABLE',
      error:
        '現在この環境では自動送信APIに接続できません（Cloudflare Pages 本番環境でのみ有効です）。下記の GitHub Issues または内容コピーをご利用ください。',
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: '通信エラーが発生しました。接続状態を確認するか、GitHub Issues よりご連絡ください。',
    };
  }
}
