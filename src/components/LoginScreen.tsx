import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { UserRound } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

interface LoginScreenProps {
  onGuestSignIn: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onGuestSignIn }) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('瀏覽器封鎖了登入視窗，請允許彈出視窗後再試一次。');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg('目前無法連線至登入服務，請檢查網路後重試。');
      } else {
        setErrorMsg('登入失敗，請稍後再試一次。');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center px-6 pt-safe pb-safe"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="flex w-full max-w-sm flex-col items-center text-center">
        <img
          src="/icon.svg"
          alt="先放這 HoldOn 圖示"
          className="h-20 w-20 rounded-[22px] border shadow-lg"
          style={{ borderColor: 'var(--border-strong)' }}
        />

        <h1 className="mt-6 text-[28px] font-bold tracking-tight">
          先放這
        </h1>
        <p className="mt-1 text-[13px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
          HoldOn
        </p>

        <p
          className="mt-4 max-w-[270px] text-[14px] leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          登入 Google 帳號可跨裝置同步；也可先以訪客身分直接使用，資料會保存在本機。
        </p>

        <div className="mt-8 w-full space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl border px-5 text-[15px] font-semibold transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.24-.92 2.29-1.96 3v2.49h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.41-.04-.81-.1-1.2z"
                opacity="0.92"
              />
              <path
                fill="currentColor"
                d="M12.17 22c2.65 0 4.88-.88 6.51-2.39l-3.17-2.49c-.88.59-2.01.95-3.34.95-2.57 0-4.74-1.73-5.52-4.06H3.38v2.57A9.83 9.83 0 0 0 12.17 22z"
                opacity="0.78"
              />
              <path
                fill="currentColor"
                d="M6.65 14.01a5.9 5.9 0 0 1 0-3.78V7.66H3.38a9.83 9.83 0 0 0 0 8.92l3.27-2.57z"
                opacity="0.65"
              />
              <path
                fill="currentColor"
                d="M12.17 6.17c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 3.22 14.82 2.24 12.17 2.24a9.83 9.83 0 0 0-8.79 5.42l3.27 2.57c.78-2.33 2.95-4.06 5.52-4.06z"
                opacity="0.86"
              />
            </svg>
            <span>{loading ? '正在開啟登入視窗…' : '使用 Google 帳號登入'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onGuestSignIn}
            className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border px-5 text-[15px] font-medium transition-colors hover:bg-white/5 active:scale-[0.98] disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <UserRound className="h-[18px] w-[18px]" style={{ color: 'var(--accent-secondary)' }} aria-hidden="true" />
            <span>以訪客身分登入</span>
          </button>

          {errorMsg && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-300">
              {errorMsg}
            </p>
          )}
        </div>

        <p className="mt-8 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          每位帳號與訪客的資料各自獨立；本機附加的多張照片會隔離儲存於目前裝置。
        </p>
      </div>
    </div>
  );
};
