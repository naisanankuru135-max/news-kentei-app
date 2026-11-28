import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { UserProgress } from '../types/app';
import {
  loginWithEmail,
  loginWithGoogle,
  logoutFromFirebase,
  resetPasswordByEmail,
  signUpWithEmail,
} from '../services/firebaseSync';
import {
  getDefaultProgress,
  loadGeminiApiKey,
  saveGeminiApiKey,
} from '../utils/storage';

interface SettingsViewProps {
  user: User | null;
  syncStatus: string;
  progress: UserProgress;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onUpdateProgress: (next: UserProgress) => void;
  onForceSync: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  syncStatus,
  progress,
  theme,
  onToggleTheme,
  onUpdateProgress,
  onForceSync,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [geminiKey, setGeminiKey] = useState(() => loadGeminiApiKey());
  const [keySavedMsg, setKeySavedMsg] = useState<string | null>(null);
  const [dailyGoalInput, setDailyGoalInput] = useState(String(progress.dailyGoal || 30));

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
        const parsed = JSON.parse(String(reader.result)) as UserProgress;
        if (parsed && typeof parsed === 'object' && parsed.history) {
          onUpdateProgress(parsed);
          setAuthMsg('バックアップデータを復元しました。');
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
        <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
          <h2 className="font-serif-jp text-lg font-bold">クラウド同期（Firebase）</h2>
          <span className="text-xs text-[var(--dim)]">{syncStatus}</span>
        </div>

        {user ? (
          <div className="space-y-3">
            <div className="text-sm">
              ログイン中: <span className="font-medium">{user.email || user.displayName || user.uid}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onForceSync()}
                className="px-3.5 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
              >
                今すぐ手動同期
              </button>
              <button
                type="button"
                onClick={() => logoutFromFirebase()}
                className="px-3.5 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
              >
                ログアウト
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-[var(--dim)] leading-relaxed">
              既存の <code>quiz-master-app</code> / <code>news-kentei-dashboard</code> と共通のアカウントでログインすると、過去の解答履歴・復習状態・模試記録がそのまま引き継がれます。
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
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">選択肢のシャッフル出題</div>
            <div className="text-xs text-[var(--dim)]">出題ごとに選択肢A〜Dの表示順を入れ替えます</div>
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

      {/* 任意の Gemini API キー（ニュース要約機能用・ローカル専用） */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
        <h2 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
          ニュース記事要約用 API キー（任意）
        </h2>
        <p className="text-xs text-[var(--dim)]">
          時事ニュースタブで記事本文の自動要約を使う場合のみ入力してください。ブラウザの localStorage のみに保存され、クラウドには送信されません。
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIza..."
            className="flex-1 px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
          />
          <button
            type="button"
            onClick={() => {
              saveGeminiApiKey(geminiKey);
              setKeySavedMsg(geminiKey.trim() ? 'キーをローカル保存しました。' : 'キーを削除しました。');
            }}
            className="px-3.5 py-2 text-xs border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
          >
            保存
          </button>
        </div>
        {keySavedMsg && <div className="text-xs text-[var(--ok)]">{keySavedMsg}</div>}
      </section>

      {/* バックアップ・初期化 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
        <h2 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
          データ管理
        </h2>
        <div className="flex flex-wrap gap-2">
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
          <button
            type="button"
            onClick={() => {
              if (window.confirm('ローカルの学習記録をすべて初期化しますか？')) {
                onUpdateProgress(getDefaultProgress());
              }
            }}
            className="px-3.5 py-2 text-xs border border-[var(--accent)] text-[var(--accent)] rounded-[4px] cursor-pointer"
          >
            ローカル記録を初期化
          </button>
        </div>
      </section>
    </div>
  );
};
