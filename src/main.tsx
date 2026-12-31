import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Only register Service Worker in production builds; in dev mode unregister any stale
// module SW that can cause blank/black screens on iOS Safari.
if (import.meta.env.PROD) {
  try {
    registerSW({
      immediate: true,
      onRegisterError(err) {
        console.warn('Service Worker registration failed:', err);
      },
    });
  } catch (err) {
    console.warn('Service Worker init error:', err);
  }
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      void reg.unregister();
    }
  }).catch(() => {
    // Ignore unsupported SW cleanup errors
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    console.error('Failed to mount app:', err);
    rootEl.textContent = '畫面載入發生錯誤，請重新整理頁面。';
    rootEl.style.cssText =
      'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0D0F12;color:#F2F4F7;text-align:center;font-family:-apple-system,sans-serif;';
  }
}
