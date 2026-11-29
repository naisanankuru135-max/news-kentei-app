import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, RefreshCw, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import {
  AiConfig,
  AiMode,
  GEMINI_MODEL_PRESETS,
  OPENAI_COMPAT_PROVIDER_PRESETS,
  RemoteModelOption,
  clearAiKeys,
  fetchAvailableModels,
  testAiConnection,
} from '../services/aiService';

interface AiSettingsSectionProps {
  aiConfig: AiConfig;
  onChange: (next: AiConfig) => void;
}

const MODE_OPTIONS: Array<{ id: AiMode; label: string; desc: string }> = [
  {
    id: 'external',
    label: 'API不要（Ecosia / DeepSeek）',
    desc: '初期設定のまま1クリックで Ecosia AI または DeepSeek を開いて質問・問題生成できます（完全無料）。',
  },
  {
    id: 'gemini',
    label: 'Google Gemini API（BYOK）',
    desc: 'ご自身の Gemini API キーをブラウザに直接設定して、アプリ内で解説・問題生成・弱点診断を実行します。',
  },
  {
    id: 'openai_compatible',
    label: 'DeepSeek / OpenAI互換 API（BYOK）',
    desc: 'DeepSeek API（api.deepseek.com）や OpenAI 互換エンドポイントをご自身のキーでアプリ内実行します。',
  },
];

export const AiSettingsSection: React.FC<AiSettingsSectionProps> = ({ aiConfig, onChange }) => {
  const [showKey, setShowKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [remoteModels, setRemoteModels] = useState<RemoteModelOption[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const activeOpenAiProvider = useMemo(() => {
    const normalizedBase = aiConfig.openaiBaseUrl.trim().replace(/\/+$/, '').toLowerCase();
    return (
      OPENAI_COMPAT_PROVIDER_PRESETS.find((p) => p.baseUrl.toLowerCase() === normalizedBase) || null
    );
  }, [aiConfig.openaiBaseUrl]);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testAiConnection(aiConfig);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setModelsError(null);
    try {
      const list = await fetchAvailableModels(aiConfig);
      setRemoteModels(list);
      if (list.length === 0) {
        setModelsError('利用可能なチャット用モデルが見つかりませんでした。');
      }
    } catch (err) {
      setRemoteModels([]);
      setModelsError(err instanceof Error ? err.message : 'モデル一覧の取得に失敗しました。');
    } finally {
      setFetchingModels(false);
    }
  };

  const handleClearKeys = () => {
    const next = clearAiKeys(aiConfig);
    onChange(next);
    setRemoteModels([]);
    setModelsError(null);
    setTestResult({ ok: true, message: '保存されていた APIキーを端末から削除しました。' });
  };

  return (
    <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--info)]" />
          <h2 className="font-serif-jp text-lg font-bold">AI 学習アシスト設定</h2>
        </div>
        <span className="text-xs text-[var(--dim)]">任意・端末ローカル保存のみ</span>
      </div>

      {/* 安全性通知 */}
      <div className="p-3 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[4px] flex items-start gap-2.5 text-xs text-[var(--dim)] leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />
        <div>
          登録した APIキーはこの端末のブラウザ内（<code>localStorage</code>）のみに保存され、
          <strong className="text-[var(--text)]">Firebase クラウド同期や JSON バックアップファイルには一切含まれません。</strong>
          キー未設定でも「Ecosia AI / DeepSeek 連携」はそのまま全機能で利用できます。
        </div>
      </div>

      {/* 動作モード選択 */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-[var(--dim)]">利用方式の選択</div>
        <div className="space-y-2">
          {MODE_OPTIONS.map((opt) => {
            const active = aiConfig.mode === opt.id;
            return (
              <label
                key={opt.id}
                className={`block p-3 border rounded-[4px] cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--info)] bg-[var(--info-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="ai-mode"
                    checked={active}
                    onChange={() => {
                      setTestResult(null);
                      setRemoteModels([]);
                      setModelsError(null);
                      onChange({ ...aiConfig, mode: opt.id });
                    }}
                  />
                  <span className="text-sm font-medium">{opt.label}</span>
                </div>
                <div className="text-xs text-[var(--dim)] mt-1 pl-6">{opt.desc}</div>
              </label>
            );
          })}
        </div>
      </div>

      {/* 外部AIの優先先（全モード共通でワンクリック遷移ボタンに出るため設定可能） */}
      <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">優先する外部AI（API不要ボタン）</div>
          <div className="text-xs text-[var(--dim)]">問題画面や日刊時事で最初に強調表示する外部AI</div>
        </div>
        <div className="flex gap-1.5 text-xs">
          {(
            [
              { id: 'ecosia', label: 'Ecosia AI' },
              { id: 'deepseek', label: 'DeepSeek' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...aiConfig, externalProvider: p.id })}
              className={`px-3 py-1.5 border rounded-[4px] cursor-pointer ${
                aiConfig.externalProvider === p.id
                  ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                  : 'border-[var(--border)] text-[var(--dim)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Gemini API 設定 */}
      {aiConfig.mode === 'gemini' && (
        <div className="pt-3 border-t border-[var(--border)] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Gemini APIキー</label>
              <div className="flex gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={aiConfig.geminiApiKey}
                  onChange={(e) => onChange({ ...aiConfig, geminiApiKey: e.target.value })}
                  placeholder="AIza..."
                  autoComplete="off"
                  className="flex-1 px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label="APIキー表示切替"
                  className="px-2.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium">モデル名（自由入力または選択）</label>
                <button
                  type="button"
                  disabled={!aiConfig.geminiApiKey.trim() || fetchingModels}
                  onClick={() => void handleFetchModels()}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--info)] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingModels ? 'animate-spin' : ''}`} />
                  {fetchingModels ? '取得中...' : 'APIから最新モデル一覧を取得'}
                </button>
              </div>
              <input
                type="text"
                value={aiConfig.geminiModel}
                onChange={(e) => onChange({ ...aiConfig, geminiModel: e.target.value })}
                placeholder="gemini-flash-latest"
                className="w-full px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
              />
              {remoteModels.length > 0 && (
                <div className="mt-1.5">
                  <select
                    aria-label="取得済みGeminiモデル一覧"
                    value={remoteModels.some((m) => m.id === aiConfig.geminiModel) ? aiConfig.geminiModel : ''}
                    onChange={(e) => {
                      if (e.target.value) onChange({ ...aiConfig, geminiModel: e.target.value });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--info)]/60 rounded-[4px] bg-[var(--bg)]"
                  >
                    <option value="">取得済み一覧から選択（{remoteModels.length}件）...</option>
                    {remoteModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {modelsError && (
                <div className="mt-1 text-[11px] text-[var(--accent)]">{modelsError}</div>
              )}
              <div className="flex flex-wrap gap-1 mt-1.5 text-[11px]">
                {GEMINI_MODEL_PRESETS.map((m) => {
                  const selected = aiConfig.geminiModel.trim() === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChange({ ...aiConfig, geminiModel: m.id })}
                      className={`px-1.5 py-0.5 border rounded-[3px] cursor-pointer ${
                        selected
                          ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                          : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OpenAI互換 API 設定 */}
      {aiConfig.mode === 'openai_compatible' && (
        <div className="pt-3 border-t border-[var(--border)] space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">ベース URL</label>
            <input
              type="url"
              value={aiConfig.openaiBaseUrl}
              onChange={(e) => {
                setRemoteModels([]);
                setModelsError(null);
                onChange({ ...aiConfig, openaiBaseUrl: e.target.value });
              }}
              placeholder="https://api.deepseek.com/v1"
              className="w-full px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px]">
              {OPENAI_COMPAT_PROVIDER_PRESETS.map((p) => {
                const isActiveProvider = activeOpenAiProvider?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setRemoteModels([]);
                      setModelsError(null);
                      onChange({
                        ...aiConfig,
                        openaiBaseUrl: p.baseUrl,
                        openaiModel: p.defaultModel,
                      });
                    }}
                    className={`px-2 py-0.5 border rounded-[3px] cursor-pointer ${
                      isActiveProvider
                        ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                        : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {p.label}（既定: {p.defaultModel}）
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">APIキー</label>
              <div className="flex gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={aiConfig.openaiApiKey}
                  onChange={(e) => onChange({ ...aiConfig, openaiApiKey: e.target.value })}
                  placeholder="sk-..."
                  autoComplete="off"
                  className="flex-1 px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label="APIキー表示切替"
                  className="px-2.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium">モデル名（自由入力または選択）</label>
                <button
                  type="button"
                  disabled={
                    !aiConfig.openaiApiKey.trim() ||
                    !aiConfig.openaiBaseUrl.trim() ||
                    fetchingModels
                  }
                  onClick={() => void handleFetchModels()}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--info)] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingModels ? 'animate-spin' : ''}`} />
                  {fetchingModels ? '取得中...' : 'APIから最新モデル一覧を取得'}
                </button>
              </div>
              <input
                type="text"
                value={aiConfig.openaiModel}
                onChange={(e) => onChange({ ...aiConfig, openaiModel: e.target.value })}
                placeholder="deepseek-chat"
                className="w-full px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
              />
              {remoteModels.length > 0 && (
                <div className="mt-1.5">
                  <select
                    aria-label="取得済みOpenAI互換モデル一覧"
                    value={remoteModels.some((m) => m.id === aiConfig.openaiModel) ? aiConfig.openaiModel : ''}
                    onChange={(e) => {
                      if (e.target.value) onChange({ ...aiConfig, openaiModel: e.target.value });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--info)]/60 rounded-[4px] bg-[var(--bg)]"
                  >
                    <option value="">取得済み一覧から選択（{remoteModels.length}件）...</option>
                    {remoteModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {modelsError && (
                <div className="mt-1 text-[11px] text-[var(--accent)]">{modelsError}</div>
              )}
              <div className="flex flex-wrap gap-1 mt-1.5 text-[11px]">
                {(
                  activeOpenAiProvider?.models ||
                  OPENAI_COMPAT_PROVIDER_PRESETS.flatMap((p) => p.models)
                ).map((m) => {
                  const selected = aiConfig.openaiModel.trim() === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChange({ ...aiConfig, openaiModel: m })}
                      className={`px-1.5 py-0.5 border rounded-[3px] cursor-pointer ${
                        selected
                          ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                          : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 疎通確認＆キー削除 */}
      <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {aiConfig.mode !== 'external' && (
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="px-3.5 py-1.5 text-xs font-medium bg-[var(--info)] text-white rounded-[4px] disabled:opacity-40 cursor-pointer"
            >
              {testing ? '接続確認中...' : '接続テストを実行'}
            </button>
          )}
          {(aiConfig.geminiApiKey || aiConfig.openaiApiKey) && (
            <button
              type="button"
              onClick={handleClearKeys}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-[var(--accent)] text-[var(--accent)] rounded-[4px] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              APIキーを端末から削除
            </button>
          )}
        </div>
        {testResult && (
          <div className={`text-xs ${testResult.ok ? 'text-[var(--ok)]' : 'text-[var(--accent)]'}`}>
            {testResult.message}
          </div>
        )}
      </div>
    </section>
  );
};
