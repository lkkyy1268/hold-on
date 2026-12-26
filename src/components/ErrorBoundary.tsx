import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let display = error?.message || '發生未預期的錯誤';
    try {
      const parsed = JSON.parse(display);
      if (parsed && parsed.error) {
        if (String(parsed.error).includes('Quota exceeded')) {
          display = '今日資料庫存取配額已達上限，請稍後（太平洋時間午夜重置）再試。';
        } else if (String(parsed.error).includes('Missing or insufficient permissions')) {
          display = '權限不足或登入狀態已過期，請重新登入後再試。';
        } else {
          display = String(parsed.error);
        }
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex min-h-dvh flex-col items-center justify-center px-6 text-center"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl border p-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h1 className="text-[18px] font-semibold">畫面暫時無法載入</h1>
            <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[46px] w-full rounded-2xl text-[14px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              重新整理
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
