export type AiMode = 'external' | 'gemini' | 'openai_compatible';
export type ExternalAiProvider = 'ecosia' | 'deepseek';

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
  geminiModel: 'gemini-flash-latest',
  openaiBaseUrl: 'https://api.deepseek.com/v1',
  openaiApiKey: '',
  openaiModel: 'deepseek-chat',
};

export interface ModelPresetOption {
  id: string;
  label: string;
}

export interface OpenAiCompatProviderPreset {
  id: 'deepseek' | 'openai' | 'openrouter';
  label: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

export const GEMINI_MODEL_PRESETS: ModelPresetOption[] = [
  { id: 'gemini-flash-latest', label: 'gemini-flash-latest（最新Flash自動）' },
  { id: 'gemini-pro-latest', label: 'gemini-pro-latest（最新Pro自動）' },
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon' },
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash' },
  { id: 'gemini-3.1-pro-preview', label: 'gemini-3.1-pro-preview' },
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash（安定版）' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro（安定版）' },
];

export const OPENAI_COMPAT_PROVIDER_PRESETS: OpenAiCompatProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-5-mini',
    models: ['gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1', 'gpt-4.1-mini'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'deepseek/deepseek-chat',
    models: ['deepseek/deepseek-chat', 'openai/gpt-5-mini', 'google/gemini-2.5-pro'],
  },
];

export interface RemoteModelOption {
  id: string;
  label: string;
}

export const VALID_AI_MODES = new Set<AiMode>([
  'external',
  'gemini',
  'openai_compatible',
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
    case 'external':
    default:
      return cfg.externalProvider === 'deepseek'
        ? '外部AI連携（DeepSeek）'
        : '外部AI連携（Ecosia AI）';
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
    throw new Error(
      '現在のAI設定は「外部AI連携（Ecosia / DeepSeek）」です。アプリ内実行にはご自身のAPIキー（BYOK）を設定してください。'
    );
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

    const isOpenAiReasoningModel = /^(openai\/)?(o[134]|gpt-5)/i.test(model);
    const isDeepSeekReasoner = /deepseek-reasoner/i.test(model);
    const bodyPayload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };
    if (isOpenAiReasoningModel) {
      bodyPayload.max_completion_tokens = maxTokens;
    } else if (isDeepSeekReasoner) {
      bodyPayload.max_tokens = maxTokens;
    } else {
      bodyPayload.temperature = temperature;
      bodyPayload.max_tokens = maxTokens;
    }

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(bodyPayload),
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

  throw new Error('現在のAI設定ではアプリ内実行を利用できません。設定・同期タブをご確認ください。');
}

function rankGeminiModelId(id: string): number {
  if (id === 'gemini-flash-latest') return 1000;
  if (id === 'gemini-pro-latest') return 990;
  if (id.endsWith('-latest')) return 950;
  if (id.startsWith('gemini-4')) return 900;
  if (id.startsWith('gemini-3.8')) return 840;
  if (id.startsWith('gemini-3.')) return 820;
  if (id.startsWith('gemini-3')) return 800;
  if (id.startsWith('gemini-2.5')) return 700;
  if (id.startsWith('gemini-2.')) return 600;
  return 500;
}

function rankOpenAiCompatModelId(id: string): number {
  const lower = id.toLowerCase();
  if (/^(openai\/)?gpt-5/.test(lower)) return 900;
  if (/^(openai\/)?gpt-4\.1/.test(lower)) return 850;
  if (/^(openai\/)?o[34]/.test(lower)) return 830;
  if (/deepseek-chat|deepseek-reasoner/.test(lower)) return 820;
  if (/gemini-4|gemini-3|gemini-2\.5/.test(lower)) return 800;
  if (/gpt-4o/.test(lower)) return 750;
  return 500;
}

export async function fetchAvailableModels(config: AiConfig): Promise<RemoteModelOption[]> {
  if (config.mode === 'gemini') {
    const key = config.geminiApiKey.trim();
    if (!key) {
      throw new Error('モデル一覧を取得するには、先に Gemini APIキーを入力してください。');
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`;
    const res = await fetch(endpoint);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw mapHttpError(res.status, 'Gemini API', errText);
    }
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const seen = new Set<string>();
    const options: RemoteModelOption[] = [];
    for (const m of data.models || []) {
      const methods = m.supportedGenerationMethods || [];
      if (!methods.includes('generateContent')) continue;
      const rawName = (m.name || '').trim();
      const id = rawName.replace(/^models\//, '');
      if (!id || seen.has(id)) continue;
      if (/embedding|imagen|veo|aqa|bison|tts|robotics|computer-use/i.test(id)) continue;
      seen.add(id);
      const disp = (m.displayName || '').trim();
      options.push({
        id,
        label: disp && disp !== id ? `${id} (${disp})` : id,
      });
    }
    options.sort((a, b) => {
      const diff = rankGeminiModelId(b.id) - rankGeminiModelId(a.id);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
    return options;
  }

  if (config.mode === 'openai_compatible') {
    const key = config.openaiApiKey.trim();
    const base = config.openaiBaseUrl.trim().replace(/\/+$/, '');
    if (!key || !base) {
      throw new Error('モデル一覧を取得するには、ベースURLとAPIキーを入力してください。');
    }
    const res = await fetch(`${base}/models`, {
      headers: {
        Authorization: `Bearer ${key}`,
      },
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw mapHttpError(res.status, 'OpenAI互換API', errText);
    }
    const data = (await res.json()) as {
      data?: Array<{ id?: string; name?: string; created?: number }>;
    };
    const rows = (data.data || [])
      .map((m) => ({
        id: (m.id || '').trim(),
        name: (m.name || '').trim(),
        created: typeof m.created === 'number' ? m.created : 0,
      }))
      .filter(
        (m) =>
          m.id.length > 0 &&
          !/embedding|whisper|tts|dall-e|moderation|audio|realtime|babbage|davinci|omni-moderation|sora|transcribe|image/i.test(
            m.id
          )
      );

    const seen = new Set<string>();
    const uniqueRows = rows.filter((r) => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });

    uniqueRows.sort((a, b) => {
      const rankDiff = rankOpenAiCompatModelId(b.id) - rankOpenAiCompatModelId(a.id);
      if (rankDiff !== 0) return rankDiff;
      if (b.created !== a.created) return b.created - a.created;
      return b.id.localeCompare(a.id);
    });

    return uniqueRows.map((r) => ({
      id: r.id,
      label: r.name && r.name !== r.id ? `${r.id} (${r.name})` : r.id,
    }));
  }

  throw new Error('モデル一覧の取得は BYOK モード選択時に利用できます。');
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
