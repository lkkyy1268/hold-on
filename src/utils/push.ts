import { auth } from '../firebase';
import { HoldOnItem } from '../types';

const LS_DEVICE_TOKEN_KEY = 'holdon_push_device_token_v1';

export function getPushApiBase(): string {
  const configured = (import.meta.env.VITE_PUSH_API_BASE as string | undefined)?.trim() || '';
  return configured.replace(/\/+$/, '');
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIPadOS;
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return Boolean(mediaStandalone || iosStandalone);
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function getOrCreateDeviceToken(): string {
  try {
    const existing = localStorage.getItem(LS_DEVICE_TOKEN_KEY);
    if (existing && /^[a-zA-Z0-9_-]{24,128}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(LS_DEVICE_TOKEN_KEY, token);
    return token;
  } catch {
    return '';
  }
}

async function buildPushHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
        return headers;
      }
    } catch {
      // Fall through to device token only if token retrieval fails transiently
    }
  }
  const deviceToken = getOrCreateDeviceToken();
  if (deviceToken) {
    headers['X-HoldOn-Device-Token'] = deviceToken;
  }
  return headers;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchPushConfig(): Promise<{ available: boolean; publicKey: string }> {
  const url = `${getPushApiBase()}/api/push/config`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    if (!res.ok) return { available: false, publicKey: '' };
    const data = (await res.json()) as { available?: boolean; publicKey?: string };
    if (data.available && typeof data.publicKey === 'string' && data.publicKey.length > 20) {
      return { available: true, publicKey: data.publicKey };
    }
    return { available: false, publicKey: '' };
  } catch {
    return { available: false, publicKey: '' };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDeviceToPush(publicKey: string): Promise<boolean> {
  if (!isWebPushSupported() || !publicKey) return false;

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const headers = await buildPushHeaders();
  const res = await fetch(`${getPushApiBase()}/api/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });

  return res.ok;
}

export async function unsubscribeDeviceFromPush(): Promise<boolean> {
  const sub = await getActivePushSubscription();
  if (!sub) return true;

  const endpoint = sub.endpoint;
  try {
    const headers = await buildPushHeaders();
    await fetch(`${getPushApiBase()}/api/push/unsubscribe`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ endpoint }),
    });
  } catch {
    // Still unsubscribe locally
  }

  try {
    await sub.unsubscribe();
  } catch {
    return false;
  }
  return true;
}

export async function syncRemindersToPushServer(items: HoldOnItem[]): Promise<boolean> {
  const reminders = items
    .filter((it) => !it.isArchived && typeof it.reminderAt === 'number' && it.reminderAt > 0)
    .map((it) => ({
      itemId: it.id,
      title: it.title || it.url || '有一則提醒已到期',
      body: it.note ? it.note.slice(0, 80) : '',
      reminderAt: it.reminderAt,
    }))
    .slice(0, 500);

  try {
    const headers = await buildPushHeaders();
    const res = await fetch(`${getPushApiBase()}/api/push/sync-reminders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reminders }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendServerTestPush(): Promise<boolean> {
  try {
    const headers = await buildPushHeaders();
    const res = await fetch(`${getPushApiBase()}/api/push/test`, {
      method: 'POST',
      headers,
      body: '{}',
    });
    return res.ok;
  } catch {
    return false;
  }
}
