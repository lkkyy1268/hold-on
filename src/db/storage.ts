import {
  HoldOnBackupCollectionV2,
  HoldOnBackupV2,
  HoldOnCollection,
  HoldOnImageRef,
  HoldOnItem,
  HoldOnTag,
  ThemePalette,
} from '../types';
import { DEFAULT_PALETTE, isValidHex } from '../utils/color';
import { isSafeHttpUrl } from '../utils/image';
import { detectPlatform, extractDomain, normalizeUrl } from '../utils/url';

const DB_NAME = 'HoldOnUserDB';
const DB_VERSION = 2;
const STORE_CACHE = 'cache';
const STORE_IMAGES = 'images';
const STORE_COL_META = 'collectionMeta';
const LS_THEME_KEY = 'holdon_theme_palette_v1';

export interface HoldOnDataset {
  collections: HoldOnCollection[];
  tags: HoldOnTag[];
  items: HoldOnItem[];
}

export function sanitizeDocId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  if (cleaned && /^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  return createId(prefix);
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE);
        }
        if (!db.objectStoreNames.contains(STORE_IMAGES)) {
          db.createObjectStore(STORE_IMAGES);
        }
        if (!db.objectStoreNames.contains(STORE_COL_META)) {
          db.createObjectStore(STORE_COL_META);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function imageKey(uid: string, itemId: string): string {
  return `${uid}::${itemId}`;
}

/**
 * Persists compressed image data URLs in IndexedDB as reference records
 * and returns lightweight image reference IDs so items never embed raw blobs in localStorage/Firestore.
 */
export async function saveLocalImages(uid: string, itemId: string, imgs: string[]): Promise<string[]> {
  const db = await openDB();
  const localOnly = imgs.filter((src) => src.startsWith('data:image/'));
  const refs: HoldOnImageRef[] = localOnly.map((dataUrl, idx) => ({
    id: `img_${itemId}_${idx}_${Date.now().toString(36)}`,
    dataUrl,
    createdAt: Date.now(),
  }));

  if (!db) return [];

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);
    if (refs.length === 0) {
      store.delete(imageKey(uid, itemId));
    } else {
      store.put(refs, imageKey(uid, itemId));
    }
    tx.oncomplete = () => resolve(refs.map((r) => r.id));
    tx.onerror = () => resolve([]);
  });
}

export async function deleteLocalImages(uid: string, itemIds: string[]): Promise<void> {
  if (itemIds.length === 0) return;
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);
    for (const id of itemIds) {
      store.delete(imageKey(uid, id));
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadAllLocalImagesForUser(uid: string): Promise<Record<string, string[]>> {
  const db = await openDB();
  if (!db) return {};
  const prefix = `${uid}::`;
  return new Promise((resolve) => {
    const result: Record<string, string[]> = {};
    const tx = db.transaction(STORE_IMAGES, 'readonly');
    const store = tx.objectStore(STORE_IMAGES);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve(result);
        return;
      }
      const key = String(cursor.key);
      if (key.startsWith(prefix) && Array.isArray(cursor.value)) {
        const itemId = key.slice(prefix.length);
        // Support both v2 HoldOnImageRef[] and legacy string[]
        const urls = (cursor.value as unknown[])
          .map((entry) => {
            if (typeof entry === 'string') return entry;
            if (entry && typeof entry === 'object' && 'dataUrl' in entry) {
              const d = (entry as HoldOnImageRef).dataUrl;
              return typeof d === 'string' ? d : '';
            }
            return '';
          })
          .filter((u) => u.startsWith('data:image/'));
        if (urls.length > 0) {
          result[itemId] = urls;
        }
      }
      cursor.continue();
    };
    req.onerror = () => resolve(result);
  });
}

export async function clearAllLocalImagesForUser(uid: string): Promise<void> {
  const db = await openDB();
  if (!db) return;
  const prefix = `${uid}::`;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    const store = tx.objectStore(STORE_IMAGES);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (String(cursor.key).startsWith(prefix)) {
        cursor.delete();
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function saveCollectionEmojiMap(
  uid: string,
  map: Record<string, string>
): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_COL_META, 'readwrite');
    tx.objectStore(STORE_COL_META).put(map, uid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadCollectionEmojiMap(uid: string): Promise<Record<string, string>> {
  const db = await openDB();
  if (!db) return {};
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_COL_META, 'readonly');
    const req = tx.objectStore(STORE_COL_META).get(uid);
    req.onsuccess = () => {
      const val = req.result;
      resolve(val && typeof val === 'object' ? (val as Record<string, string>) : {});
    };
    req.onerror = () => resolve({});
  });
}

export async function saveUserCache(uid: string, dataset: HoldOnDataset): Promise<void> {
  const db = await openDB();
  if (!db) return;
  // Strip large base64 data URLs from metadata cache — blobs live strictly in STORE_IMAGES
  const lightweightItems = dataset.items.map((item) => ({
    ...item,
    imageUrl: isSafeHttpUrl(item.imageUrl) ? item.imageUrl : '',
    imageUrls: undefined,
  }));
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).put(
      { collections: dataset.collections, tags: dataset.tags, items: lightweightItems },
      uid
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadUserCache(uid: string): Promise<HoldOnDataset | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const req = tx.objectStore(STORE_CACHE).get(uid);
    req.onsuccess = () => {
      const val = req.result as HoldOnDataset | undefined;
      if (val && Array.isArray(val.items)) {
        resolve(val);
      } else {
        resolve(null);
      }
    };
    req.onerror = () => resolve(null);
  });
}

export async function clearUserCache(uid: string): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).delete(uid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function loadThemePalette(): ThemePalette {
  try {
    const raw = localStorage.getItem(LS_THEME_KEY);
    if (!raw) return DEFAULT_PALETTE;
    const parsed = JSON.parse(raw);
    return {
      primary: isValidHex(parsed.primary) ? parsed.primary.toUpperCase() : DEFAULT_PALETTE.primary,
      secondary: isValidHex(parsed.secondary) ? parsed.secondary.toUpperCase() : DEFAULT_PALETTE.secondary,
      background: isValidHex(parsed.background) ? parsed.background.toUpperCase() : DEFAULT_PALETTE.background,
    };
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function saveThemePalette(palette: ThemePalette): void {
  try {
    localStorage.setItem(LS_THEME_KEY, JSON.stringify(palette));
  } catch {
    // Ignore storage error
  }
}

/**
 * Android HoldOn v2 compatible JSON export payload:
 * { app: "HoldOn", version: 2, exportedAt, collections: [{ id, name, emoji, colorHex, createdAt }], tags: [{ id, name, createdAt }], items: [...] }
 */
export function buildBackupPayload(data: HoldOnDataset): HoldOnBackupV2 {
  const collections: HoldOnBackupCollectionV2[] = data.collections.map((c) => {
    const hex = (c.colorHex && isValidHex(c.colorHex))
      ? c.colorHex.toUpperCase()
      : isValidHex(c.color)
        ? c.color.toUpperCase()
        : '#E6A95C';
    return {
      id: c.id,
      name: c.name,
      emoji: c.emoji && c.emoji.trim() ? c.emoji : '📁',
      colorHex: hex,
      createdAt: c.createdAt || Date.now(),
    };
  });

  const tags: HoldOnTag[] = data.tags.map((t) => ({
    id: t.id,
    name: t.name,
    createdAt: t.createdAt || Date.now(),
  }));

  const normalizedItems: HoldOnItem[] = data.items.map((item) => {
    const imgs =
      Array.isArray(item.imageUrls) && item.imageUrls.length > 0
        ? item.imageUrls
        : item.imageUrl
          ? [item.imageUrl]
          : [];
    return {
      id: item.id,
      url: item.url || '',
      title: item.title || '',
      description: item.description || '',
      imageUrl: imgs[0] || '',
      ...(imgs.length > 1 ? { imageUrls: imgs } : {}),
      platform: item.platform || detectPlatform(item.url || ''),
      domain: item.domain || extractDomain(item.url || ''),
      collectionId: item.collectionId ?? null,
      note: item.note || '',
      isRead: Boolean(item.isRead),
      isArchived: Boolean(item.isArchived),
      createdAt: item.createdAt || Date.now(),
      updatedAt: item.updatedAt || item.createdAt || Date.now(),
      reminderAt: item.reminderAt ?? null,
      ocrText: item.ocrText || '',
      normalizedUrl: item.normalizedUrl || normalizeUrl(item.url || ''),
      tagIds: Array.isArray(item.tagIds) ? item.tagIds : [],
    };
  });

  return {
    app: 'HoldOn',
    version: 2,
    exportedAt: Date.now(),
    collections,
    tags,
    items: normalizedItems,
  };
}

export function triggerBackupDownload(data: HoldOnDataset): string {
  const payload = buildBackupPayload(data);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const filename = `HoldOn_Backup_${stamp}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function parseBackupFile(
  rawText: string
): { ok: true; data: HoldOnDataset } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '檔案內容不是有效的 JSON 物件。' };
    }
    if (parsed.app && parsed.app !== 'HoldOn') {
      return { ok: false, error: `不支援的備份來源（${String(parsed.app)}），請選擇 HoldOn 備份檔。` };
    }
    if (!Array.isArray(parsed.items)) {
      return { ok: false, error: '備份檔缺少 items[] 陣列，請確認檔案格式。' };
    }

    const now = Date.now();
    const colIdMap = new Map<string, string>();
    const collections: HoldOnCollection[] = Array.isArray(parsed.collections)
      ? parsed.collections
          .filter((c: unknown): c is Record<string, unknown> => !!c && typeof c === 'object')
          .map((c: Record<string, unknown>) => {
            const rawId = typeof c.id === 'string' && c.id ? c.id : createId('col');
            const safeId = sanitizeDocId(rawId, 'col');
            colIdMap.set(rawId, safeId);
            const rawColor =
              typeof c.colorHex === 'string' && isValidHex(c.colorHex)
                ? c.colorHex
                : typeof c.color === 'string' && isValidHex(c.color)
                  ? c.color
                  : '#E6A95C';
            const hex = rawColor.toUpperCase();
            return {
              id: safeId,
              name: (typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '未命名收藏夾').slice(0, 80),
              emoji: typeof c.emoji === 'string' && c.emoji.trim() ? c.emoji.trim() : '📁',
              color: hex,
              colorHex: hex,
              createdAt: typeof c.createdAt === 'number' ? c.createdAt : now,
              updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : (typeof c.createdAt === 'number' ? c.createdAt : now),
            };
          })
      : [];

    const tagIdMap = new Map<string, string>();
    const tags: HoldOnTag[] = Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t: unknown): t is Record<string, unknown> => !!t && typeof t === 'object')
          .map((t: Record<string, unknown>) => {
            const rawId = typeof t.id === 'string' && t.id ? t.id : createId('tag');
            const safeId = sanitizeDocId(rawId, 'tag');
            tagIdMap.set(rawId, safeId);
            return {
              id: safeId,
              name: (typeof t.name === 'string' && t.name.trim() ? t.name.trim() : '未命名標籤').slice(0, 60),
              createdAt: typeof t.createdAt === 'number' ? t.createdAt : now,
            };
          })
      : [];

    const validColIds = new Set(collections.map((c) => c.id));
    const items: HoldOnItem[] = parsed.items
      .filter((it: unknown): it is Record<string, unknown> => !!it && typeof it === 'object')
      .map((it: Record<string, unknown>) => {
        const rawId = typeof it.id === 'string' && it.id ? it.id : createId('item');
        const safeId = sanitizeDocId(rawId, 'item');
        const url = typeof it.url === 'string' ? it.url.slice(0, 2048) : '';

        // Gracefully keep only valid data:image/ or http(s) images; missing local paths never throw
        const rawImageUrl = typeof it.imageUrl === 'string' ? it.imageUrl.trim() : '';
        const rawImageUrls = Array.isArray(it.imageUrls)
          ? it.imageUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
          : [];
        const allCandidates = rawImageUrls.length > 0 ? rawImageUrls : rawImageUrl ? [rawImageUrl] : [];
        const safeImgs = allCandidates.filter(
          (src) => src.startsWith('data:image/') || isSafeHttpUrl(src)
        );

        const createdAt = typeof it.createdAt === 'number' ? it.createdAt : now;
        const updatedAt = typeof it.updatedAt === 'number' ? it.updatedAt : createdAt;
        const rawColId = typeof it.collectionId === 'string' && it.collectionId ? it.collectionId : null;
        const mappedColId = rawColId ? colIdMap.get(rawColId) || sanitizeDocId(rawColId, 'col') : null;
        const finalColId = mappedColId && validColIds.has(mappedColId) ? mappedColId : null;
        const rawTagIds = Array.isArray(it.tagIds)
          ? it.tagIds.filter((id): id is string => typeof id === 'string')
          : [];
        const finalTagIds = Array.from(
          new Set(rawTagIds.map((tid) => tagIdMap.get(tid) || sanitizeDocId(tid, 'tag')))
        ).slice(0, 50);

        return {
          id: safeId,
          url,
          title: (typeof it.title === 'string' ? it.title : '').slice(0, 300),
          description: (typeof it.description === 'string' ? it.description : '').slice(0, 4000),
          imageUrl: safeImgs[0] || '',
          imageUrls: safeImgs,
          platform: (typeof it.platform === 'string' && it.platform ? it.platform : detectPlatform(url)).slice(0, 60),
          domain: (typeof it.domain === 'string' ? it.domain : extractDomain(url)).slice(0, 255),
          collectionId: finalColId,
          note: (typeof it.note === 'string' ? it.note : '').slice(0, 4000),
          isRead: Boolean(it.isRead),
          isArchived: Boolean(it.isArchived),
          createdAt,
          updatedAt,
          reminderAt: typeof it.reminderAt === 'number' ? it.reminderAt : null,
          ocrText: (typeof it.ocrText === 'string' ? it.ocrText : '').slice(0, 6000),
          normalizedUrl: (
            typeof it.normalizedUrl === 'string' && it.normalizedUrl
              ? it.normalizedUrl
              : normalizeUrl(url)
          ).slice(0, 2048),
          tagIds: finalTagIds,
        };
      });

    return { ok: true, data: { collections, tags, items } };
  } catch {
    return { ok: false, error: '無法解析 JSON 檔案，請確認檔案未損毀。' };
  }
}

export function mergeDatasets(existing: HoldOnDataset, incoming: HoldOnDataset): HoldOnDataset {
  const colMap = new Map(existing.collections.map((c) => [c.id, c]));
  for (const col of incoming.collections) {
    colMap.set(col.id, col);
  }

  const tagMap = new Map(existing.tags.map((t) => [t.id, t]));
  const tagNameMap = new Map(existing.tags.map((t) => [t.name.toLowerCase(), t]));
  const incomingTagRemap = new Map<string, string>();

  for (const tag of incoming.tags) {
    const byId = tagMap.get(tag.id);
    if (byId) {
      incomingTagRemap.set(tag.id, byId.id);
      continue;
    }
    const byName = tagNameMap.get(tag.name.toLowerCase());
    if (byName) {
      incomingTagRemap.set(tag.id, byName.id);
      continue;
    }
    tagMap.set(tag.id, tag);
    tagNameMap.set(tag.name.toLowerCase(), tag);
    incomingTagRemap.set(tag.id, tag.id);
  }

  const itemMap = new Map(existing.items.map((it) => [it.id, it]));
  for (const item of incoming.items) {
    const remappedTagIds = Array.from(
      new Set(
        item.tagIds
          .map((id) => incomingTagRemap.get(id) || id)
          .filter((id) => tagMap.has(id))
      )
    ).slice(0, 50);
    const validColId = item.collectionId && colMap.has(item.collectionId) ? item.collectionId : null;
    const prev = itemMap.get(item.id);
    if (!prev || item.updatedAt >= prev.updatedAt) {
      itemMap.set(item.id, { ...item, collectionId: validColId, tagIds: remappedTagIds });
    }
  }

  return {
    collections: Array.from(colMap.values()),
    tags: Array.from(tagMap.values()),
    items: Array.from(itemMap.values()),
  };
}
