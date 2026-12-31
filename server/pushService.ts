import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import * as webpush from 'web-push';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface StoredSubscription {
  id: string;
  ownerKey: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  updatedAt: number;
}

interface StoredReminder {
  key: string;
  ownerKey: string;
  itemId: string;
  title: string;
  body: string;
  reminderAt: number;
  sentAt?: number;
  failCount?: number;
}

interface PushStore {
  subscriptions: StoredSubscription[];
  reminders: StoredReminder[];
}

interface IncomingReminder {
  itemId?: unknown;
  title?: unknown;
  body?: unknown;
  reminderAt?: unknown;
}

const DATA_DIR = path.resolve(process.cwd(), '.push-data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const STORE_FILE = path.join(DATA_DIR, 'push-store.json');
const MAX_REMINDERS_PER_OWNER = 500;
const MAX_SUBS_PER_OWNER = 20;
const OVERDUE_CUTOFF_MS = 24 * 60 * 60 * 1000;
const SENT_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
const SCHEDULER_INTERVAL_MS = 15_000;
const MAX_FAIL_COUNT = 3;

let firebaseApiKey = '';
try {
  const rawCfg = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
  const parsed = JSON.parse(rawCfg) as { apiKey?: string };
  firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
} catch {
  firebaseApiKey = '';
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDataDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function loadOrCreateVapidKeys(): VapidKeys {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const envSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:noreply@holdon.app';

  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject: envSubject };
  }

  try {
    if (fs.existsSync(VAPID_FILE)) {
      const saved = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as Partial<VapidKeys>;
      if (saved.publicKey && saved.privateKey) {
        return {
          publicKey: saved.publicKey,
          privateKey: saved.privateKey,
          subject: saved.subject || envSubject,
        };
      }
    }
  } catch {
    // Regenerate below if corrupted
  }

  const generated = webpush.generateVAPIDKeys();
  const keys: VapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSubject,
  };
  try {
    atomicWriteJson(VAPID_FILE, keys);
  } catch (err) {
    console.warn('Could not persist VAPID keys to disk, using in-memory keys:', err);
  }
  return keys;
}

let vapidKeys: VapidKeys | null = null;
let storeCache: PushStore | null = null;
let schedulerRunning = false;

function getVapidKeys(): VapidKeys {
  if (!vapidKeys) {
    vapidKeys = loadOrCreateVapidKeys();
    webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
  }
  return vapidKeys;
}

function loadStore(): PushStore {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Partial<PushStore>;
      storeCache = {
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      };
      return storeCache;
    }
  } catch {
    // Fall through to empty store
  }
  storeCache = { subscriptions: [], reminders: [] };
  return storeCache;
}

function saveStore(store: PushStore): void {
  storeCache = store;
  try {
    atomicWriteJson(STORE_FILE, store);
  } catch (err) {
    console.warn('Failed to persist push store:', err);
  }
}

function isPrivateHostOrIp(host: string): boolean {
  const clean = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !clean ||
    clean === 'localhost' ||
    clean.endsWith('.localhost') ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean.endsWith('.home.arpa')
  ) {
    return true;
  }
  const ipVer = net.isIP(clean);
  if (ipVer === 4) {
    const [a, b] = clean.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (ipVer === 6) {
    return clean === '::' || clean === '::1' || /^(fc|fd|fe8|fe9|fea|feb|ff)/i.test(clean);
  }
  return false;
}

function validatePushSubscription(raw: unknown): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const sub = raw as { endpoint?: unknown; keys?: unknown };
  if (typeof sub.endpoint !== 'string' || sub.endpoint.length > 2048) return null;

  let parsed: URL;
  try {
    parsed = new URL(sub.endpoint);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
  if (isPrivateHostOrIp(parsed.hostname)) return null;

  if (!sub.keys || typeof sub.keys !== 'object') return null;
  const keys = sub.keys as { p256dh?: unknown; auth?: unknown };
  const keyPattern = /^[A-Za-z0-9+/=_-]{12,512}$/;
  if (typeof keys.p256dh !== 'string' || !keyPattern.test(keys.p256dh)) return null;
  if (typeof keys.auth !== 'string' || !keyPattern.test(keys.auth)) return null;

  return {
    endpoint: parsed.toString(),
    keys: {
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  };
}

function hashValue(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  if (!firebaseApiKey || !idToken || idToken.length > 8192) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    return typeof uid === 'string' && uid.length > 0 ? uid : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveOwnerKey(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const uid = await verifyFirebaseIdToken(token);
    return uid ? `uid:${uid}` : null;
  }

  const deviceHeader = req.headers['x-holdon-device-token'];
  const deviceToken = typeof deviceHeader === 'string' ? deviceHeader.trim() : '';
  if (/^[a-zA-Z0-9_-]{24,128}$/.test(deviceToken)) {
    return `guest:${hashValue(deviceToken)}`;
  }

  return null;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function sendPushToOwner(
  ownerKey: string,
  payload: { title: string; body: string; itemId?: string; tag?: string }
): Promise<{ sent: number; failed: number; pruned: number }> {
  getVapidKeys();
  const store = loadStore();
  const targets = store.subscriptions.filter((s) => s.ownerKey === ownerKey);
  if (targets.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }

  const encoded = JSON.stringify(payload);
  const deadEndpoints = new Set<string>();
  let sent = 0;
  let failed = 0;

  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          encoded,
          { TTL: 60 * 60 * 24, urgency: 'high' }
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          deadEndpoints.add(sub.endpoint);
        } else {
          failed += 1;
          console.warn('Web Push delivery error:', statusCode || (err as Error)?.message);
        }
      }
    })
  );

  if (deadEndpoints.size > 0) {
    store.subscriptions = store.subscriptions.filter(
      (s) => !(s.ownerKey === ownerKey && deadEndpoints.has(s.endpoint))
    );
    saveStore(store);
  }

  return { sent, failed, pruned: deadEndpoints.size };
}

export async function processDueReminders(): Promise<{
  checked: number;
  delivered: number;
  skippedExpired: number;
}> {
  if (schedulerRunning) {
    return { checked: 0, delivered: 0, skippedExpired: 0 };
  }
  schedulerRunning = true;
  try {
    const store = loadStore();
    const now = Date.now();
    let changed = false;
    let checked = 0;
    let delivered = 0;
    let skippedExpired = 0;

    // Clean up very old sent reminders
    const beforeLen = store.reminders.length;
    store.reminders = store.reminders.filter(
      (r) => !r.sentAt || now - r.sentAt < SENT_RETENTION_MS
    );
    if (store.reminders.length !== beforeLen) {
      changed = true;
    }

    for (const rem of store.reminders) {
      if (rem.sentAt || rem.reminderAt > now) continue;
      checked += 1;

      if (now - rem.reminderAt > OVERDUE_CUTOFF_MS) {
        rem.sentAt = now;
        skippedExpired += 1;
        changed = true;
        continue;
      }

      const hasSub = store.subscriptions.some((s) => s.ownerKey === rem.ownerKey);
      if (!hasSub) continue;

      const result = await sendPushToOwner(rem.ownerKey, {
        title: '先放這 · 提醒到期',
        body: rem.body ? `${rem.title} — ${rem.body}` : rem.title,
        itemId: rem.itemId,
        tag: `holdon-rem-${rem.itemId}`,
      });

      if (result.sent > 0) {
        rem.sentAt = now;
        delivered += 1;
        changed = true;
      } else {
        rem.failCount = (rem.failCount || 0) + 1;
        if (rem.failCount >= MAX_FAIL_COUNT) {
          rem.sentAt = now;
        }
        changed = true;
      }
    }

    if (changed) {
      saveStore(store);
    }

    return { checked, delivered, skippedExpired };
  } finally {
    schedulerRunning = false;
  }
}

function getAllowedCorsOrigins(): Set<string> {
  const raw = process.env.PUSH_ALLOWED_ORIGINS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function registerPushRoutes(app: Express): () => void {
  // Initialize VAPID keys lazily on first route call or startup
  getVapidKeys();

  const allowedOrigins = getAllowedCorsOrigins();
  app.use('/api/push', (req: Request, res: Response, next: NextFunction) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-HoldOn-Device-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.get('/api/push/config', (_req: Request, res: Response) => {
    try {
      const keys = getVapidKeys();
      res.json({
        ok: true,
        available: true,
        publicKey: keys.publicKey,
      });
    } catch {
      res.status(500).json({ ok: false, available: false, error: '無法取得推播設定' });
    }
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    const ownerKey = await resolveOwnerKey(req);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: '請先登入帳號或提供有效的裝置憑證' });
      return;
    }

    const validated = validatePushSubscription(req.body?.subscription);
    if (!validated) {
      res.status(400).json({ ok: false, error: '無效的推播訂閱資料' });
      return;
    }

    const store = loadStore();
    const now = Date.now();
    const id = hashValue(`${ownerKey}::${validated.endpoint}`).slice(0, 24);
    const userAgent = sanitizeText(req.headers['user-agent'], 200);

    // Replace same endpoint if previously attached to another owner or same owner
    store.subscriptions = store.subscriptions.filter(
      (s) => s.endpoint !== validated.endpoint
    );

    // Keep per-owner subscription count bounded
    const ownerSubs = store.subscriptions
      .filter((s) => s.ownerKey === ownerKey)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    if (ownerSubs.length >= MAX_SUBS_PER_OWNER) {
      const dropIds = new Set(ownerSubs.slice(MAX_SUBS_PER_OWNER - 1).map((s) => s.id));
      store.subscriptions = store.subscriptions.filter((s) => !dropIds.has(s.id));
    }

    store.subscriptions.push({
      id,
      ownerKey,
      endpoint: validated.endpoint,
      keys: validated.keys,
      userAgent,
      updatedAt: now,
    });
    saveStore(store);

    res.json({ ok: true, id });
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    const ownerKey = await resolveOwnerKey(req);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: '未授權的請求' });
      return;
    }

    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      res.status(400).json({ ok: false, error: '缺少 endpoint 參數' });
      return;
    }

    const store = loadStore();
    const before = store.subscriptions.length;
    store.subscriptions = store.subscriptions.filter(
      (s) => !(s.ownerKey === ownerKey && s.endpoint === endpoint)
    );
    if (store.subscriptions.length !== before) {
      saveStore(store);
    }

    res.json({ ok: true });
  });

  app.post('/api/push/sync-reminders', async (req: Request, res: Response) => {
    const ownerKey = await resolveOwnerKey(req);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: '未授權的請求' });
      return;
    }

    const rawList = req.body?.reminders;
    if (!Array.isArray(rawList)) {
      res.status(400).json({ ok: false, error: '提醒清單格式錯誤' });
      return;
    }

    const store = loadStore();
    const now = Date.now();
    const existingSentMap = new Map<string, number>();
    for (const r of store.reminders) {
      if (r.ownerKey === ownerKey && r.sentAt) {
        existingSentMap.set(r.key, r.sentAt);
      }
    }

    const seenKeys = new Set<string>();
    const nextOwnerReminders: StoredReminder[] = [];

    for (const entry of rawList.slice(0, MAX_REMINDERS_PER_OWNER) as IncomingReminder[]) {
      if (!entry || typeof entry !== 'object') continue;
      const itemId = sanitizeText(entry.itemId, 128);
      const reminderAt = typeof entry.reminderAt === 'number' ? entry.reminderAt : Number(entry.reminderAt);
      if (!itemId || !Number.isFinite(reminderAt) || reminderAt <= 0) continue;

      const key = `${ownerKey}::${itemId}::${reminderAt}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const title = sanitizeText(entry.title, 140) || '有一則提醒已到期';
      const body = sanitizeText(entry.body, 140);
      const previouslySent = existingSentMap.get(key);
      // Do not retroactively fire reminders older than 24 hours on first sync
      const sentAt = previouslySent || (now - reminderAt > OVERDUE_CUTOFF_MS ? now : undefined);

      nextOwnerReminders.push({
        key,
        ownerKey,
        itemId,
        title,
        body,
        reminderAt,
        ...(sentAt ? { sentAt } : {}),
      });
    }

    // Preserve sent records for owner briefly so deduplication survives edits
    const keptSent = store.reminders.filter(
      (r) => r.ownerKey === ownerKey && r.sentAt && !seenKeys.has(r.key) && now - r.sentAt < SENT_RETENTION_MS
    );
    const otherOwners = store.reminders.filter((r) => r.ownerKey !== ownerKey);
    store.reminders = [...otherOwners, ...nextOwnerReminders, ...keptSent];
    saveStore(store);

    res.json({
      ok: true,
      synced: nextOwnerReminders.length,
    });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const ownerKey = await resolveOwnerKey(req);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: '未授權的請求' });
      return;
    }

    const result = await sendPushToOwner(ownerKey, {
      title: '先放這 · 測試推播',
      body: '背景推播已成功連線，關閉 App 也能準時收到提醒！',
      tag: 'holdon-test-push',
    });

    if (result.sent === 0) {
      res.status(404).json({
        ok: false,
        error: '找不到可用的裝置推播訂閱，請重新開啟推播通知。',
        ...result,
      });
      return;
    }

    res.json({ ok: true, ...result });
  });

  app.post('/api/push/cron', async (req: Request, res: Response) => {
    const cronSecret = process.env.PUSH_CRON_SECRET?.trim() || '';
    if (!cronSecret) {
      res.status(503).json({ ok: false, error: '未設定 PUSH_CRON_SECRET，外部排程端點未啟用' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerSecret = typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '';
    const provided = bearer || headerSecret;

    if (!provided || !safeCompareSecret(provided, cronSecret)) {
      res.status(401).json({ ok: false, error: '排程密鑰驗證失敗' });
      return;
    }

    const summary = await processDueReminders();
    res.json({ ok: true, ...summary });
  });

  const timer = setInterval(() => {
    void processDueReminders().catch((err) => {
      console.warn('Reminder scheduler error:', err);
    });
  }, SCHEDULER_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return () => clearInterval(timer);
}
