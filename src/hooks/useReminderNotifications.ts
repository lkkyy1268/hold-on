import { useCallback, useEffect, useRef, useState } from 'react';
import { HoldOnItem } from '../types';
import { formatReminderLabel } from '../utils/url';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

const LS_NOTIFIED_KEY = 'holdon_notified_reminders_v1';
const CHECK_INTERVAL_MS = 15_000;
const MAX_STORED_KEYS = 500;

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

export function useReminderNotifications(items: HoldOnItem[], enabled: boolean) {
  const [permission, setPermission] = useState<NotificationPermissionState>(() => getPermissionState());
  const [dueQueue, setDueQueue] = useState<HoldOnItem[]>([]);
  const notifiedRef = useRef<Set<string>>(new Set(readNotifiedKeys()));

  // Sync permission state if user changed it in browser settings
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

  // Periodically check for due reminders (and on foreground return)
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
  }, [items, enabled]);

  const requestPermission = useCallback(async (): Promise<NotificationPermissionState> => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setPermission('unsupported');
      return 'unsupported';
    }
    try {
      const next = await Notification.requestPermission();
      setPermission(next);
      return next;
    } catch {
      const current = getPermissionState();
      setPermission(current);
      return current;
    }
  }, []);

  const sendTestNotification = useCallback(async (): Promise<boolean> => {
    if (permission !== 'granted') {
      const next = await requestPermission();
      if (next !== 'granted') return false;
    }
    return showSystemNotification(
      '先放這 · 測試通知',
      `提醒通知已正常運作（${formatReminderLabel(Date.now()).label}）`,
      'holdon-test-notification'
    );
  }, [permission, requestPermission]);

  const dismissDue = useCallback((itemId: string) => {
    setDueQueue((prev) => prev.filter((it) => it.id !== itemId));
  }, []);

  return {
    permission,
    dueQueue,
    requestPermission,
    sendTestNotification,
    dismissDue,
  };
}
