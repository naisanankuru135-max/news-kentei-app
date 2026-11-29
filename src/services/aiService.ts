export type AiMode = 'external' | 'gemini' | 'openai_compatible' | 'builtin' | 'proxy';
export type ExternalAiProvider = 'ecosia' | 'deepseek';
export type BuiltinAiAvailability = 'available' | 'downloadable' | 'unavailable';

export interface AiConfig {
  mode: AiMode;
  externalProvider: ExternalAiProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
}

const AI_CONFIG_KEY = 'news_kentei_ai_config_v1';

export const DEFAULT_AI_CONFIG: AiConfig = {
  mode: 'external',
  externalProvider: 'ecosia',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiBaseUrl: 'https://api.deepseek.com/v1',
  openaiApiKey: '',
  openaiModel: 'deepseek-chat',
};

export const VALID_AI_MODES = new Set<AiMode>([
  'external',
  'gemini',
  'openai_compatible',
  'builtin',
  'proxy',
]);

export function loadAiConfig(): AiConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_AI_CONFIG };
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    return {
      mode: parsed.mode && VALID_AI_MODES.has(parsed.mode) ? parsed.mode : DEFAULT_AI_CONFIG.mode,
      externalProvider:
        parsed.externalProvider === 'deepseek' || parsed.externalProvider === 'ecosia'
          ? parsed.externalProvider
          : DEFAULT_AI_CONFIG.externalProvider,
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
      geminiModel:
        typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
          ? parsed.geminiModel.trim()
          : DEFAULT_AI_CONFIG.geminiModel,
      openaiBaseUrl:
        typeof parsed.openaiBaseUrl === 'string' && parsed.openaiBaseUrl.trim()
          ? parsed.openaiBaseUrl.trim()
          : DEFAULT_AI_CONFIG.openaiBaseUrl,
      openaiApiKey: typeof parsed.openaiApiKey === 'string' ? parsed.openaiApiKey : '',
      openaiModel:
        typeof parsed.openaiModel === 'string' && parsed.openaiModel.trim()
          ? parsed.openaiModel.trim()
          : DEFAULT_AI_CONFIG.openaiModel,
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(cfg: AiConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota errors
  }
}

export function clearAiKeys(cfg: AiConfig): AiConfig {
  const next: AiConfig = {
    ...cfg,
    geminiApiKey: '',
    openaiApiKey: '',
    mode: cfg.mode === 'gemini' || cfg.mode === 'openai_compatible' ? 'external' : cfg.mode,
  };
  saveAiConfig(next);
  return next;
}

export function canRunInAppAi(cfg: AiConfig): boolean {
  if (cfg.mode === 'gemini') return cfg.geminiApiKey.trim().length > 0;
  if (cfg.mode === 'openai_compatible') {
    return cfg.openaiApiKey.trim().length > 0 && cfg.openaiBaseUrl.trim().length > 0;
  }
  if (cfg.mode === 'builtin' || cfg.mode === 'proxy') return true;
  return false;
}

export function getAiModeLabel(cfg: AiConfig): string {
  switch (cfg.mode) {
    case 'gemini':
      return cfg.geminiApiKey.trim()
        ? `Gemini API（${cfg.geminiModel}）`
        : 'Gemini API（キー未設定）';
    case 'openai_compatible':
      return cfg.openaiApiKey.trim()
        ? `OpenAI互換 API（${cfg.openaiModel}）`
        : 'OpenAI互換 API（キー未設定）';
    case 'builtin':
      return 'ブラウザ内蔵AI';
    case 'proxy':
      return 'サイト内蔵お試し枠';
    case 'external':
    default:
      return cfg.externalProvider === 'deepseek'
        ? '外部AI連携（DeepSeek）'
        : '外部AI連携（Ecosia AI）';
  }
}

interface ChromeLanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelFactory {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
  create?: (opts?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
}

function getBuiltinFactory(): ChromeLanguageModelFactory | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    LanguageModel?: ChromeLanguageModelFactory;
    ai?: { languageModel?: ChromeLanguageModelFactory };
  };
  return g.LanguageModel || g.ai?.languageModel || null;
}

export async function detectBrowserBuiltinAi(): Promise<BuiltinAiAvailability> {
  try {
    const factory = getBuiltinFactory();
    if (!factory) return 'unavailable';
    if (typeof factory.availability === 'function') {
      const status = await factory.availability();
      if (status === 'available' || status === 'readily') return 'available';
      if (status === 'downloadable' || status === 'after-download' || status === 'downloading') {
        return 'downloadable';
      }
      return 'unavailable';
    }
    if (typeof factory.capabilities === 'function') {
      const cap = await factory.capabilities();
      if (cap?.available === 'readily') return 'available';
      if (cap?.available === 'after-download') return 'downloadable';
    }
    return typeof factory.create === 'function' ? 'available' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export function buildExternalAiUrl(
  provider: ExternalAiProvider,
  prompt: string
): { url: string; prefilledInUrl: boolean } {
  const baseUrl =
    provider === 'deepseek' ? 'https://chat.deepseek.com/' : 'https://www.ecosia.org/chat';
  const encoded = encodeURIComponent(prompt);
  if (encoded.length <= 1600) {
    return {
      url: `${baseUrl}?q=${encoded}`,
      prefilledInUrl: true,
    };
  }
  return {
    url: baseUrl,
    prefilledInUrl: false,
  };
}

export async function launchExternalAi(
  provider: ExternalAiProvider,
  prompt: string
): Promise<{
  ok: boolean;
  copied: boolean;
  url: string;
  prefilledInUrl: boolean;
  providerLabel: string;
}> {
  const providerLabel = provider === 'deepseek' ? 'DeepSeek' : 'Ecosia AI';
  let copied = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch {
      copied = false;
    }
  }
  const { url, prefilledInUrl } = buildExternalAiUrl(provider, prompt);
  let opened = false;
  if (typeof window !== 'undefined') {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    opened = win !== null;
  }
  return {
    ok: opened || copied,
    copied,
    url,
    prefilledInUrl,
    providerLabel,
  };
}

export function extractJsonFromAiText<T>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Try extracting outermost {...} or [...]
  }

  const firstObj = trimmed.indexOf('{');
  const firstArr = trimmed.indexOf('[');
  const start =
    firstObj === -1
      ? firstArr
      : firstArr === -1
        ? firstObj
        : Math.min(firstObj, firstArr);
  if (start === -1) return null;

  const isArray = trimmed[start] === '[';
  const end = trimmed.lastIndexOf(isArray ? ']' : '}');
  if (end <= start) return null;

  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export interface RunAiCompletionParams {
  config: AiConfig;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
}

function mapHttpError(status: number, providerName: string, bodyText: string): Error {
  if (status === 400) {
    return new Error(`${providerName} のリクエスト形式またはモデル名を確認してください (${status})。`);
  }
  if (status === 401 || status === 403) {
    return new Error(
      `${providerName} の API キーが無効、または権限がありません。設定・同期タブでキーを確認してください (${status})。`
    );
  }
  if (status === 429) {
    return new Error(
      `${providerName} の利用上限（レート制限）に達しました。少し時間をおいて再試行してください (${status})。`
    );
  }
  const snippet = bodyText.slice(0, 120).replace(/\s+/g, ' ');
  return new Error(`${providerName} でエラーが発生しました (HTTP ${status}${snippet ? `: ${snippet}` : ''})。`);
}

export async function runAiCompletion({
  config,
  systemPrompt,
  userPrompt,
  temperature = 0.4,
  maxTokens = 1600,
  expectJson = false,
}: RunAiCompletionParams): Promise<string> {
  if (config.mode === 'external') {
    throw new Error('現在のAI設定は「外部AI連携（Ecosia / DeepSeek）」です。アプリ内実行にはAPI設定またはお試し枠をご利用ください。');
  }

  if (config.mode === 'gemini') {
    const key = config.geminiApiKey.trim();
    if (!key) throw new Error('Gemini APIキーが未設定です。設定・同期タブから設定してください。');
    const model = config.geminiModel.trim() || DEFAULT_AI_CONFIG.geminiModel;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw mapHttpError(res.status, 'Gemini API', errText);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
    if (!text) throw new Error('Gemini API から空の応答が返されました。');
    return text;
  }

  if (config.mode === 'openai_compatible') {
    const key = config.openaiApiKey.trim();
    const base = config.openaiBaseUrl.trim().replace(/\/+$/, '');
    const model = config.openaiModel.trim() || DEFAULT_AI_CONFIG.openaiModel;
    if (!key || !base) {
      throw new Error('OpenAI互換APIのベースURLまたはAPIキーが未設定です。設定・同期タブを確認してください。');
    }

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw mapHttpError(res.status, 'OpenAI互換API', errText);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('OpenAI互換API から空の応答が返されました。');
    return text;
  }

  if (config.mode === 'builtin') {
    const factory = getBuiltinFactory();
    const availability = await detectBrowserBuiltinAi();
    if (!factory || typeof factory.create !== 'function' || availability === 'unavailable') {
      throw new Error('お使いのブラウザは組み込みAI（Chrome Prompt API）に対応していないか、無効になっています。');
    }
    const session = await factory.create({ systemPrompt });
    try {
      const text = (await session.prompt(userPrompt)).trim();
      if (!text) throw new Error('ブラウザ内蔵AIから空の応答が返されました。');
      return text;
    } finally {
      session.destroy?.();
    }
  }

  // 'proxy'
  const endpoint =
    (import.meta.env.VITE_AI_PROXY_ENDPOINT as string | undefined)?.trim() || './api/ai';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemPrompt,
      userPrompt,
      expectJson,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    text?: string;
    code?: string;
    error?: string;
  };

  if (!res.ok || !payload.ok || !payload.text) {
    if (res.status === 503 && payload.code === 'NOT_CONFIGURED') {
      throw new Error(
        '現在サイト内蔵お試し枠は未設定のため利用できません。設定・同期タブから「Ecosia AI / DeepSeek 連携」または「ご自身のAPIキー（BYOK）」をご利用ください。'
      );
    }
    if (res.status === 429) {
      throw new Error(
        payload.error || '本日のお試し利用上限に達しました。Ecosia / DeepSeek連携またはBYOKをご利用ください。'
      );
    }
    throw new Error(payload.error || `お試しAIプロキシでエラーが発生しました (HTTP ${res.status})。`);
  }

  return payload.text.trim();
}

export async function testAiConnection(
  config: AiConfig
): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const started = Date.now();
  try {
    const reply = await runAiCompletion({
      config,
      systemPrompt: '簡潔に日本語1文で疎通確認に応答してください。',
      userPrompt: '接続確認です。「接続OK」を含めて短く返信してください。',
      temperature: 0,
      maxTokens: 120,
      expectJson: false,
    });
    const latencyMs = Date.now() - started;
    return {
      ok: true,
      message: `接続成功 (${latencyMs}ms): ${reply.slice(0, 60)}`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    return {
      ok: false,
      message: err instanceof Error ? err.message : '接続テストに失敗しました。',
      latencyMs,
    };
  }
}
