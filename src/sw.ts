import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

interface SWWindowClient {
  url: string;
  focus(): Promise<SWWindowClient>;
  postMessage(message: unknown): void;
  navigate?(url: string): Promise<SWWindowClient | null>;
}

interface SWPushData {
  json(): unknown;
  text(): string;
}

interface SWNotificationData {
  itemId?: string;
  targetUrl?: string;
}

interface SWScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  registration: ServiceWorkerRegistration;
  skipWaiting(): Promise<void>;
  clients: {
    matchAll(options?: { type?: string; includeUncontrolled?: boolean }): Promise<SWWindowClient[]>;
    openWindow(url: string): Promise<SWWindowClient | null>;
  };
  addEventListener(type: 'message', listener: (event: { data?: { type?: string } }) => void): void;
  addEventListener(
    type: 'push',
    listener: (event: { data?: SWPushData | null; waitUntil(promise: Promise<unknown>): void }) => void
  ): void;
  addEventListener(
    type: 'notificationclick',
    listener: (event: {
      notification: Notification & { data?: SWNotificationData };
      waitUntil(promise: Promise<unknown>): void;
    }) => void
  ): void;
}

const sw = self as unknown as SWScope;

cleanupOutdatedCaches();
precacheAndRoute((self as unknown as SWScope).__WB_MANIFEST);
void sw.skipWaiting();
clientsClaim();

// Runtime cache for Google Fonts (matches previous generateSW configuration)
registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

sw.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void sw.skipWaiting();
  }
});

interface PushPayload {
  title?: string;
  body?: string;
  itemId?: string;
  tag?: string;
  url?: string;
}

sw.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = parsed as PushPayload;
      }
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim().slice(0, 120)
    : '先放這 · 提醒到期';
  const body = typeof payload.body === 'string' && payload.body.trim()
    ? payload.body.trim().slice(0, 240)
    : '你有一則收藏提醒到期了，點擊立即查看。';
  const itemId = typeof payload.itemId === 'string' ? payload.itemId.slice(0, 128) : undefined;
  const tag = typeof payload.tag === 'string' && payload.tag.trim()
    ? payload.tag.trim().slice(0, 120)
    : itemId
      ? `holdon-rem-${itemId}`
      : `holdon-push-${Date.now()}`;

  const iconUrl = new URL('pwa-192x192.png', sw.registration.scope).href;
  const targetUrl = itemId
    ? `${sw.registration.scope}?openItem=${encodeURIComponent(itemId)}`
    : sw.registration.scope;

  const notificationOptions: NotificationOptions & { renotify?: boolean } = {
    body,
    icon: iconUrl,
    badge: iconUrl,
    tag,
    renotify: true,
    data: {
      itemId,
      targetUrl,
    },
  };

  event.waitUntil(sw.registration.showNotification(title, notificationOptions));
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const itemId = typeof data.itemId === 'string' ? data.itemId : undefined;
  const scopeUrl = sw.registration.scope;
  const fallbackTarget = itemId
    ? `${scopeUrl}?openItem=${encodeURIComponent(itemId)}`
    : scopeUrl;

  event.waitUntil(
    (async () => {
      const clientList = await sw.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const scopedClient = clientList.find((client) => client.url.startsWith(scopeUrl));
      if (scopedClient) {
        await scopedClient.focus();
        if (itemId) {
          scopedClient.postMessage({ type: 'HOLDON_OPEN_ITEM', itemId });
        }
        return;
      }

      if (clientList.length > 0) {
        const first = clientList[0];
        await first.focus();
        if (itemId) {
          first.postMessage({ type: 'HOLDON_OPEN_ITEM', itemId });
        }
        return;
      }

      await sw.clients.openWindow(fallbackTarget);
    })()
  );
});
