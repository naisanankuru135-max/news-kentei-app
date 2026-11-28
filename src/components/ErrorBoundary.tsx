import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '画面の描画中に予期しないエラーが発生しました。',
    };
  }

  handleDownloadBackup = () => {
    try {
      const raw = localStorage.getItem('quiz_master_progress_v1') || '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `news-kentei-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-4">
          <h1 className="font-serif-jp text-xl font-bold text-[var(--accent)]">
            表示エラーが発生しました
          </h1>
          <p className="text-sm text-[var(--dim)] leading-relaxed">
            再読み込みをお試しください。改善しない場合は、学習データのバックアップをダウンロードしてからブラウザの履歴・キャッシュをご確認ください。
          </p>
          <div className="p-3 bg-[var(--surface-alt)] border border-[var(--border)] rounded-[4px] text-xs font-mono break-all">
            {this.state.message}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
            >
              再読み込み
            </button>
            <button
              type="button"
              onClick={this.handleDownloadBackup}
              className="px-4 py-2 text-sm border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
            >
              学習データをJSON保存
            </button>
          </div>
        </div>
      </div>
    );
  }
}
