import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: '/hold-on/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/hold-on/',
          scope: '/hold-on/',
          start_url: '/hold-on/',
          name: '先放這 HoldOn',
          short_name: '先放這',
          description: '離線優先的個人收藏與靈感暫存 PWA，支援多圖附加、提醒時間與 Android 相容備份。',
          lang: 'zh-Hant',
          theme_color: '#0D0F12',
          background_color: '#0D0F12',
          display: 'standalone',
          orientation: 'portrait',
        },
      }),
    ],
  };
});
