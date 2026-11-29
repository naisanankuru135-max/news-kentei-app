import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { StudyCourseId, SyncStatusInfo, UserProgress } from '../types/app';
import {
  loginWithEmail,
  loginWithGoogle,
  logoutFromFirebase,
  resetPasswordByEmail,
  signUpWithEmail,
} from '../services/firebaseSync';
import { AiConfig } from '../services/aiService';
import { normalizeProgress } from '../utils/storage';
import { DEFAULT_STUDY_COURSE, STUDY_COURSES } from '../utils/studyCourses';
import { AiSettingsSection } from './AiSettingsSection';

interface SettingsViewProps {
  user: User | null;
  syncInfo: SyncStatusInfo;
  progress: UserProgress;
  theme: 'light' | 'dark';
  aiConfig: AiConfig;
  onChangeAiConfig: (next: AiConfig) => void;
  onChangeStudyCourse: (course: StudyCourseId) => void;
  onToggleTheme: () => void;
  onUpdateProgress: (next: UserProgress) => void;
  onForceSync: () => Promise<void>;
  onResetProgress: () => Promise<void>;
}

function formatSyncLabel(user: User | null, info: SyncStatusInfo): string {
  if (!user) return 'ローカル保存（未ログイン）';
  if (info.state === 'syncing') return '同期中...';
  if (info.state === 'pending') return `同期待ち（未送信 ${info.pendingCount} 件）`;
  if (info.state === 'error') return `同期エラー（再試行待ち）`;
  if (info.state === 'synced') return '同期済み';
  return '接続待機中';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  syncInfo,
  progress,
  theme,
  aiConfig,
  onChangeAiConfig,
  onChangeStudyCourse,
  onToggleTheme,
  onUpdateProgress,
  onForceSync,
  onResetProgress,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [dailyGoalInput, setDailyGoalInput] = useState(String(progress.dailyGoal || 30));
  const [confirmReset, setConfirmReset] = useState(false);
  const [swStatus, setSwStatus] = useState<string>(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return '非対応ブラウザ';
    if (!import.meta.env.PROD) return '開発モード（本番ビルドで有効化）';
    return navigator.serviceWorker.controller ? '有効（オフライン利用可）' : '登録準備中';
  });
  const [cacheMsg, setCacheMsg] = useState<string | null>(null);

  const handleRefreshOfflineCache = async () => {
    setCacheMsg(null);
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        setSwStatus('有効（最新版を確認済み）');
        setCacheMsg('オフラインキャッシュの更新チェックを実行しました。');
      } else {
        setCacheMsg('現在アクティブな Service Worker は登録されていません。');
      }
    } catch {
      setCacheMsg('キャッシュの確認に失敗しました。');
    }
  };

  const handleGoogleLogin = async () => {
    setAuthMsg(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : 'Google ログインに失敗しました');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    try {
      await loginWithEmail(email, password);
      setPassword('');
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : 'メールログインに失敗しました');
    }
  };

  const handleSignUp = async () => {
    setAuthMsg(null);
    try {
      await signUpWithEmail(email, password);
      setPassword('');
      setAuthMsg('アカウントを作成してログインしました。');
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : 'アカウント作成に失敗しました');
    }
  };

  const handleResetPassword = async () => {
    setAuthMsg(null);
    if (!email.trim()) {
      setAuthMsg('パスワード再設定メールを送るメールアドレスを入力してください。');
      return;
    }
    try {
      await resetPasswordByEmail(email);
      setAuthMsg('パスワード再設定メールを送信しました。');
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : '送信に失敗しました');
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `news-kentei-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed === 'object' && parsed.history) {
          onUpdateProgress(normalizeProgress(parsed));
          setAuthMsg('バックアップデータを復元しました。');
        } else {
          setAuthMsg('無効なバックアップ形式です。');
        }
      } catch {
        setAuthMsg('JSON ファイルの読み込みに失敗しました。');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-2xl space-y-6">
      {/* Firebase 同期 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
          <h2 className="font-serif-jp text-lg font-bold">クラウド同期（Firebase）</h2>
          <span className="text-xs text-[var(--dim)]">{formatSyncLabel(user, syncInfo)}</span>
        </div>

        {user ? (
          <div className="space-y-3">
            <div className="text-sm">
              ログイン中: <span className="font-medium">{user.email || user.displayName || user.uid}</span>
            </div>
            {syncInfo.lastError && (
              <div className="text-xs text-[var(--accent)]">{syncInfo.lastError}</div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onForceSync()}
                className="px-3.5 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
              >
                {syncInfo.pendingCount > 0 ? '未送信データを今すぐ再送' : '今すぐ手動同期'}
              </button>
              <button
                type="button"
                onClick={() => void logoutFromFirebase()}
                className="px-3.5 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
              >
                ログアウト
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-[var(--dim)] leading-relaxed">
              ログインは任意です。ログインすると複数の端末間で解答履歴・忘却曲線・模試記録を同期できます（既存の <code>quiz-master-app</code> データをそのまま引き継げます）。
            </p>
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="px-4 py-2 text-sm font-medium border border-[var(--border-strong)] rounded-[4px] bg-[var(--bg)] hover:bg-[var(--surface-alt)] cursor-pointer"
            >
              Google アカウントでログイン
            </button>

            <form onSubmit={handleEmailLogin} className="pt-3 border-t border-[var(--border)] space-y-2.5">
              <div className="text-xs font-medium text-[var(--dim)]">メール・パスワードでログイン</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="メールアドレス"
                  required
                  className="px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="パスワード"
                  required
                  className="px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
                >
                  ログイン
                </button>
                <button
                  type="button"
                  onClick={handleSignUp}
                  className="px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
                >
                  新規登録
                </button>
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="px-3 py-1.5 text-xs text-[var(--dim)] hover:underline cursor-pointer"
                >
                  パスワード再設定
                </button>
              </div>
            </form>
          </div>
        )}
        {authMsg && <div className="text-xs text-[var(--info)]">{authMsg}</div>}
      </section>

      {/* 学習・表示設定 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
        <h2 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
          学習・表示設定
        </h2>
        <div className="space-y-2">
          <div>
            <div className="text-sm font-medium">目標コース（難易度・試験別）</div>
            <div className="text-xs text-[var(--dim)]">
              選択した級（3級→1級）または公務員・教員採用試験に合わせて出題範囲MAXが切り替わります
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {STUDY_COURSES.map((c) => {
              const active = (progress.studyCourse || DEFAULT_STUDY_COURSE) === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeStudyCourse(c.id)}
                  className={`px-3 py-1.5 border rounded-[4px] cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                      : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                  }`}
                >
                  {c.shortLabel}（MAX {c.fallbackTotal}問）
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">選択肢のシャッフル出題</div>
            <div className="text-xs text-[var(--dim)]">出題ごとに選択肢1〜4の並び順を入れ替えます</div>
          </div>
          <input
            type="checkbox"
            checked={progress.shuffleOptions !== false}
            onChange={(e) =>
              onUpdateProgress({ ...progress, shuffleOptions: e.target.checked })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">本番模試の合格基準ライン</div>
            <div className="text-xs text-[var(--dim)]">受験する級に合わせて判定基準を切り替えられます</div>
          </div>
          <div className="flex gap-1.5 text-xs">
            {([70, 80] as const).map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => onUpdateProgress({ ...progress, mockPassThreshold: th })}
                className={`px-3 py-1.5 border rounded-[4px] cursor-pointer tabular-nums ${
                  (progress.mockPassThreshold || 70) === th
                    ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                    : 'border-[var(--border)] text-[var(--dim)]'
                }`}
              >
                {th}%
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">配色テーマ</div>
            <div className="text-xs text-[var(--dim)]">現在: {theme === 'dark' ? 'ダーク' : 'ライト（紙面調）'}</div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
          >
            {theme === 'dark' ? 'ライトへ切替' : 'ダークへ切替'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">1日の目標問題数</div>
            <div className="text-xs text-[var(--dim)]">「今日の演習」の出題数にも反映されます</div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={5}
              max={100}
              value={dailyGoalInput}
              onChange={(e) => setDailyGoalInput(e.target.value)}
              className="w-20 px-2.5 py-1.5 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)] text-right"
            />
            <button
              type="button"
              onClick={() => {
                const n = Math.max(5, Math.min(100, Number(dailyGoalInput) || 30));
                onUpdateProgress({ ...progress, dailyGoal: n });
                setDailyGoalInput(String(n));
              }}
              className="px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
            >
              反映
            </button>
          </div>
        </div>
      </section>

      {/* バックアップ・初期化 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
        <h2 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
          データ管理
        </h2>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={handleExport}
            className="px-3.5 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
          >
            JSON バックアップ書出
          </button>
          <label className="px-3.5 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer">
            JSON から復元
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 text-xs border border-[var(--accent)] text-[var(--accent)] rounded-[4px] cursor-pointer"
            >
              学習記録を初期化
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onResetProgress();
                }}
                className="px-3 py-2 text-xs bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
              >
                初期化を実行
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
              >
                取消
              </button>
            </span>
          )}
        </div>
        <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium">PWA オフライン対応</div>
            <div className="text-xs text-[var(--dim)]">状態: {swStatus}</div>
            {cacheMsg && <div className="text-xs text-[var(--info)] mt-0.5">{cacheMsg}</div>}
          </div>
          <button
            type="button"
            onClick={() => void handleRefreshOfflineCache()}
            className="px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
          >
            オフラインキャッシュ更新
          </button>
        </div>
      </section>

      {/* AI 学習アシスト設定 */}
      <AiSettingsSection aiConfig={aiConfig} onChange={onChangeAiConfig} />
    </div>
  );
};
