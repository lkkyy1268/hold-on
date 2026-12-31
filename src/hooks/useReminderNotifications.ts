import { useCallback, useEffect, useRef, useState } from 'react';
import { HoldOnItem } from '../types';
import { formatReminderLabel } from '../utils/url';
import {
  fetchPushConfig,
  getActivePushSubscription,
  isIOSDevice,
  isStandalonePWA,
  isWebPushSupported,
  sendServerTestPush,
  subscribeDeviceToPush,
  syncRemindersToPushServer,
  unsubscribeDeviceFromPush,
} from '../utils/push';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

const LS_NOTIFIED_KEY = 'holdon_notified_reminders_v1';
const CHECK_INTERVAL_MS = 15_000;
const MAX_STORED_KEYS = 500;
const SYNC_DEBOUNCE_MS = 600;

function getPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

function readNotifiedKeys(): string[] {
  try {
    const raw = localStorage.getItem(LS_NOTIFIED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeNotifiedKeys(keys: Set<string>): void {
  try {
    const arr = Array.from(keys);
    const trimmed = arr.length > MAX_STORED_KEYS ? arr.slice(arr.length - MAX_STORED_KEYS) : arr;
    localStorage.setItem(LS_NOTIFIED_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function reminderKey(item: HoldOnItem): string {
  return `${item.id}::${item.reminderAt}`;
}

async function showSystemNotification(title: string, body: string, tag?: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;

  const iconUrl = `${import.meta.env.BASE_URL}pwa-192x192.png`;
  const options: NotificationOptions = {
    body,
    icon: iconUrl,
    badge: iconUrl,
    tag: tag || `holdon-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function useReminderNotifications(
  items: HoldOnItem[],
  enabled: boolean,
  userKey: string | null,
  onOpenReminderItem?: (itemId: string) => void
) {
  const [permission, setPermission] = useState<NotificationPermissionState>(() => getPermissionState());
  const [dueQueue, setDueQueue] = useState<HoldOnItem[]>([]);
  const [pushServerReady, setPushServerReady] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState('');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const isIOS = isIOSDevice();
  const isStandalone = isStandalonePWA();
  const pushSupported = isWebPushSupported();

  const notifiedRef = useRef<Set<string>>(new Set(readNotifiedKeys()));
  const itemsRef = useRef<HoldOnItem[]>(items);
  itemsRef.current = items;
  const openItemRef = useRef(onOpenReminderItem);
  openItemRef.current = onOpenReminderItem;

  // Listen for Service Worker notification clicks -> open target saved item
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleMessage = (event: MessageEvent<{ type?: string; itemId?: string }>) => {
      if (event.data?.type === 'HOLDON_OPEN_ITEM' && typeof event.data.itemId === 'string') {
        openItemRef.current?.(event.data.itemId);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [enabled]);

  // Handle ?openItem=<id> when opened cold from an iOS push notification
  useEffect(() => {
    if (!enabled || items.length === 0 || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const openItemId = params.get('openItem');
    if (!openItemId) return;

    const exists = items.some((it) => it.id === openItemId);
    if (!exists) return;

    openItemRef.current?.(openItemId);
    params.delete('openItem');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [enabled, items]);

  // Check push server availability and existing browser subscription
  useEffect(() => {
    if (!enabled) {
      setPushSubscribed(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const cfg = await fetchPushConfig();
      if (cancelled) return;
      setPushServerReady(cfg.available);
      setVapidPublicKey(cfg.publicKey);

      if (cfg.available && isWebPushSupported()) {
        const existing = await getActivePushSubscription();
        if (cancelled) return;
        const active = Boolean(existing && Notification.permission === 'granted');
        setPushSubscribed(active);
        if (active && cfg.publicKey) {
          // Keep server-side subscription linked to the current signed-in account / guest token
          const ok = await subscribeDeviceToPush(cfg.publicKey);
          if (!cancelled && ok) {
            await syncRemindersToPushServer(itemsRef.current);
          }
        }
      } else {
        setPushSubscribed(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, userKey]);

  // Debounced sync of active reminders to the push server whenever items change
  useEffect(() => {
    if (!enabled || !pushSubscribed || !pushServerReady) return;
    const timer = window.setTimeout(() => {
      void syncRemindersToPushServer(items);
    }, SYNC_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, pushSubscribed, pushServerReady, items, userKey]);

  // Sync permission state if user changed it in browser/iOS Settings
  useEffect(() => {
    const syncPerm = () => setPermission(getPermissionState());
    document.addEventListener('visibilitychange', syncPerm);
    window.addEventListener('focus', syncPerm);
    return () => {
      document.removeEventListener('visibilitychange', syncPerm);
      window.removeEventListener('focus', syncPerm);
    };
  }, []);

  // Remove deleted/archived/rescheduled items from active dueQueue
  useEffect(() => {
    if (!enabled) {
      setDueQueue([]);
      return;
    }
    const itemMap = new Map(items.map((it) => [it.id, it]));
    setDueQueue((prev) =>
      prev.filter((queued) => {
        const fresh = itemMap.get(queued.id);
        return (
          fresh &&
          !fresh.isArchived &&
          typeof fresh.reminderAt === 'number' &&
          fresh.reminderAt === queued.reminderAt
        );
      })
    );
  }, [items, enabled]);

  // Periodically check for due reminders in foreground (and on return from background)
  useEffect(() => {
    if (!enabled) return;

    const checkDue = () => {
      const now = Date.now();
      const newlyDue: HoldOnItem[] = [];
      let changed = false;

      for (const item of items) {
        if (item.isArchived) continue;
        if (typeof item.reminderAt !== 'number' || item.reminderAt > now) continue;

        const key = reminderKey(item);
        if (notifiedRef.current.has(key)) continue;

        notifiedRef.current.add(key);
        changed = true;
        newlyDue.push(item);

        // If background Web Push isn't subscribed, show local foreground notification
        if (!pushSubscribed) {
          const bodyParts = [
            item.title || item.url || '有一則提醒已到期',
            item.note ? item.note.slice(0, 60) : '',
          ].filter(Boolean);

          void showSystemNotification(
            '先放這 · 提醒到期',
            bodyParts.join(' — '),
            `holdon-rem-${item.id}`
          );
        }
      }

      if (changed) {
        writeNotifiedKeys(notifiedRef.current);
      }

      if (newlyDue.length > 0) {
        setDueQueue((prev) => {
          const existingIds = new Set(prev.map((p) => reminderKey(p)));
          const toAdd = newlyDue.filter((n) => !existingIds.has(reminderKey(n)));
          return toAdd.length > 0 ? [...toAdd, ...prev] : prev;
        });
      }
    };

    checkDue();
    const interval = window.setInterval(checkDue, CHECK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkDue();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkDue);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkDue);
    };
  }, [items, enabled, pushSubscribed]);

  const requestPermission = useCallback(async (): Promise<NotificationPermissionState> => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setPermission('unsupported');
      return 'unsupported';
    }
    try {
      const next = await Notification.requestPermission();
      setPermission(next);

      // Immediately subscribe to Web Push when user taps Allow inside supported PWA
      if (next === 'granted' && pushServerReady && vapidPublicKey && isWebPushSupported()) {
        setPushBusy(true);
        try {
          const ok = await subscribeDeviceToPush(vapidPublicKey);
          setPushSubscribed(ok);
          if (ok) {
            await syncRemindersToPushServer(itemsRef.current);
          }
        } catch (err) {
          console.warn('Auto push subscription failed:', err);
        } finally {
          setPushBusy(false);
        }
      }

      return next;
    } catch {
      const current = getPermissionState();
      setPermission(current);
      return current;
    }
  }, [pushServerReady, vapidPublicKey]);

  const enableBackgroundPush = useCallback(async (): Promise<{ ok: boolean; reason?: string }> => {
    if (!isWebPushSupported()) {
      if (isIOS && !isStandalone) {
        return { ok: false, reason: '請先從 Safari 點選「加入主畫面」，再從主畫面圖示打開 App' };
      }
      return { ok: false, reason: '目前瀏覽器不支援背景推播' };
    }
    if (!pushServerReady || !vapidPublicKey) {
      return { ok: false, reason: '目前網站主機沒有推播後端，僅能使用應用內提醒' };
    }

    setPushBusy(true);
    try {
      let nextPerm: NotificationPermissionState = getPermissionState();
      if (nextPerm === 'default') {
        nextPerm = await Notification.requestPermission();
        setPermission(nextPerm);
      }
      if (nextPerm !== 'granted') {
        return { ok: false, reason: '請在系統設定中允許「先放這」發送通知' };
      }

      const ok = await subscribeDeviceToPush(vapidPublicKey);
      setPushSubscribed(ok);
      if (ok) {
        await syncRemindersToPushServer(itemsRef.current);
        return { ok: true };
      }
      return { ok: false, reason: '推播伺服器連線失敗，請稍後再試' };
    } catch (err) {
      console.warn('enableBackgroundPush error:', err);
      return { ok: false, reason: '開啟推播失敗，請確認已從主畫面開啟並允許通知' };
    } finally {
      setPushBusy(false);
    }
  }, [isIOS, isStandalone, pushServerReady, vapidPublicKey]);

  const disableBackgroundPush = useCallback(async (): Promise<void> => {
    setPushBusy(true);
    try {
      await unsubscribeDeviceFromPush();
      setPushSubscribed(false);
    } finally {
      setPushBusy(false);
    }
  }, []);

  const sendTestNotification = useCallback(async (): Promise<'push' | 'local' | 'failed'> => {
    if (permission !== 'granted') {
      const next = await requestPermission();
      if (next !== 'granted') return 'failed';
    }

    if (pushSubscribed && pushServerReady) {
      const pushed = await sendServerTestPush();
      if (pushed) return 'push';
    }

    const shown = await showSystemNotification(
      '先放這 · 測試通知',
      `提醒通知已正常運作（${formatReminderLabel(Date.now()).label}）`,
      'holdon-test-notification'
    );
    return shown ? 'local' : 'failed';
  }, [permission, requestPermission, pushSubscribed, pushServerReady]);

  const dismissDue = useCallback((itemId: string) => {
    setDueQueue((prev) => prev.filter((it) => it.id !== itemId));
  }, []);

  return {
    permission,
    dueQueue,
    pushSupported,
    pushServerReady,
    pushSubscribed,
    pushBusy,
    isIOS,
    isStandalone,
    requestPermission,
    enableBackgroundPush,
    disableBackgroundPush,
    sendTestNotification,
    dismissDue,
  };
}
