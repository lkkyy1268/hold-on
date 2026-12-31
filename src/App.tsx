import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Bell, Bookmark, Folder, Settings, WifiOff, X } from 'lucide-react';
import { auth, mapAuthErrorMessage, signInWithGoogleSmart } from './firebase';
import {
  ActiveTab,
  FilterState,
  HoldOnCollection,
  HoldOnItem,
  HoldOnTag,
  ThemePalette,
  ToastMessage,
} from './types';
import {
  clearAllLocalImagesForUser,
  clearUserCache,
  createId,
  deleteLocalImages,
  HoldOnDataset,
  loadAllLocalImagesForUser,
  loadCollectionEmojiMap,
  loadThemePalette,
  loadUserCache,
  mergeDatasets,
  sanitizeDocId,
  saveCollectionEmojiMap,
  saveLocalImages,
  saveThemePalette,
  saveUserCache,
  triggerBackupDownload,
} from './db/storage';
import {
  batchDeleteItems,
  batchPatchArchive,
  batchPatchCollection,
  batchPatchTags,
  clearUserCloudData,
  createCloudCollection,
  createCloudTag,
  deleteCloudCollection,
  importDatasetToCloud,
  saveCloudItem,
  subscribeUserDataset,
  syncUserProfile,
  updateCloudCollection,
} from './db/cloudSync';
import { applyThemePalette } from './utils/color';
import { getItemImages } from './utils/image';
import { getFilterPlatformBucket } from './utils/url';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useReminderNotifications } from './hooks/useReminderNotifications';
import { LoginScreen } from './components/LoginScreen';
import { HomeView } from './components/HomeView';
import { CollectionsView } from './components/CollectionsView';
import { SettingsView } from './components/SettingsView';
import { PaletteSettingsPage } from './components/PaletteSettingsPage';
import { WrappedModal } from './components/WrappedModal';
import { ItemFormModal } from './components/ItemFormModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { PhotoLightbox } from './components/PhotoLightbox';
import { BatchMoveModal, BatchTagsModal, ConfirmDialog } from './components/BatchModals';

const INITIAL_FILTERS: FilterState = {
  query: '',
  status: 'all',
  sort: 'newest',
  platform: null,
  collectionId: null,
  tagIds: [],
};

const EMPTY_DATASET: HoldOnDataset = {
  collections: [],
  tags: [],
  items: [],
};

const GUEST_UID = 'local_guest';
const LS_GUEST_KEY = 'holdon_guest_mode_v1';

function readGuestFlag(): boolean {
  try {
    return localStorage.getItem(LS_GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestFlag(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(LS_GUEST_KEY, '1');
    else localStorage.removeItem(LS_GUEST_KEY);
  } catch {
    // Ignore storage error
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(() => readGuestFlag());
  const [dataLoading, setDataLoading] = useState(false);
  const [cloudError, setCloudError] = useState<Error | null>(null);

  const [rawCollections, setRawCollections] = useState<HoldOnCollection[]>([]);
  const [collectionEmojiMap, setCollectionEmojiMap] = useState<Record<string, string>>({});
  const [tags, setTags] = useState<HoldOnTag[]>([]);
  const [rawItems, setRawItems] = useState<HoldOnItem[]>([]);
  const [localImagesMap, setLocalImagesMap] = useState<Record<string, string[]>>({});

  const [palette, setPalette] = useState<ThemePalette>(() => loadThemePalette());
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [showPalettePage, setShowPalettePage] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);

  // Item modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HoldOnItem | null>(null);
  const [detailItem, setDetailItem] = useState<{ item: HoldOnItem; label?: string } | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number; title?: string } | null>(null);

  // Batch / Confirm modals
  const [batchMoveIds, setBatchMoveIds] = useState<string[] | null>(null);
  const [batchTagIds, setBatchTagIds] = useState<string[] | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ ids: string[]; label: string } | null>(null);
  const [batchResetKey, setBatchResetKey] = useState(0);

  // Toast
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Propagate async Firestore listener errors into ErrorBoundary
  if (cloudError) {
    throw cloudError;
  }

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  // Apply custom color palette live
  useEffect(() => {
    applyThemePalette(palette);
    saveThemePalette(palette);
  }, [palette]);

  // Auth Readiness Gate (with timeout fallback so iOS Safari/PWA never stalls on a dark screen)
  useEffect(() => {
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthReady(true);
      }
    }, 3000);

    // Complete pending redirect sign-in on iOS Safari / standalone PWA
    void getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          setIsGuest(false);
          writeGuestFlag(false);
          notify('已登入 Google 帳號', 'accent');
        }
      })
      .catch((err: unknown) => {
        const msg = mapAuthErrorMessage(err);
        if (msg) notify(msg, 'danger');
      });

    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          setIsGuest(false);
          writeGuestFlag(false);
          return;
        }
        if (!readGuestFlag()) {
          setRawCollections([]);
          setCollectionEmojiMap({});
          setTags([]);
          setRawItems([]);
          setLocalImagesMap({});
          setFilters(INITIAL_FILTERS);
          setActiveTab('home');
          setShowPalettePage(false);
          setWrappedOpen(false);
          setFormOpen(false);
          setEditingItem(null);
          setDetailItem(null);
          setLightbox(null);
          setBatchMoveIds(null);
          setBatchTagIds(null);
          setDeleteConfirm(null);
          setDataLoading(false);
        }
      },
      (err) => {
        console.warn('Auth state check error:', err);
        settled = true;
        window.clearTimeout(fallbackTimer);
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  const uid = user?.uid || (isGuest ? GUEST_UID : null);

  // Per-user Firestore subscription (or isolated local-only IndexedDB hydration for guest mode)
  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    setDataLoading(true);

    // Hydrate cached metadata, collection emojis & local multi-images immediately for offline speed
    void (async () => {
      const [cached, imgMap, emojiMap] = await Promise.all([
        loadUserCache(uid),
        loadAllLocalImagesForUser(uid),
        loadCollectionEmojiMap(uid),
      ]);
      if (!active) return;
      if (cached) {
        setRawCollections(cached.collections);
        setTags(cached.tags);
        setRawItems(cached.items);
      }
      setCollectionEmojiMap(emojiMap);
      setLocalImagesMap(imgMap);
      setDataLoading(false);
    })();

    // Guest mode stays strictly local in IndexedDB without touching Firestore
    if (isGuest || !user) {
      return () => {
        active = false;
      };
    }

    // Ensure profile & private PII docs exist/stay updated
    void syncUserProfile(user).catch((err: unknown) => {
      if (active) setCloudError(err as Error);
    });

    const unsub = subscribeUserDataset(uid, {
      onCollections: (cols) => {
        if (!active) return;
        setRawCollections(cols);
      },
      onTags: (nextTags) => {
        if (!active) return;
        setTags(nextTags);
      },
      onItems: (nextItems) => {
        if (!active) return;
        setRawItems(nextItems);
        setDataLoading(false);
      },
      onError: (err) => {
        if (!active) return;
        setCloudError(err);
      },
    });

    return () => {
      active = false;
      unsub();
    };
  }, [authReady, uid, user, isGuest]);

  // Merge local emoji & colorHex metadata onto collections for UI and Android v2 backup export
  const collections = useMemo<HoldOnCollection[]>(() => {
    return rawCollections.map((col) => ({
      ...col,
      emoji: collectionEmojiMap[col.id] || col.emoji || '📁',
      colorHex: (col.colorHex || col.color || '#E6A95C').toUpperCase(),
    }));
  }, [rawCollections, collectionEmojiMap]);

  // Persist user-scoped metadata cache whenever Firestore data updates
  useEffect(() => {
    if (!uid || !authReady) return;
    void saveUserCache(uid, { collections, tags, items: rawItems });
  }, [uid, authReady, collections, tags, rawItems]);

  // Merge remote metadata with user-scoped local IndexedDB photos
  const items = useMemo<HoldOnItem[]>(() => {
    return rawItems.map((it) => {
      const localImgs = localImagesMap[it.id] || [];
      if (localImgs.length === 0) return it;
      const merged = Array.from(new Set([...localImgs, ...(it.imageUrl ? [it.imageUrl] : [])]));
      return {
        ...it,
        imageUrl: merged[0] || '',
        imageUrls: merged,
      };
    });
  }, [rawItems, localImagesMap]);

  const dataset = useMemo<HoldOnDataset>(
    () => ({ collections, tags, items }),
    [collections, tags, items]
  );

  const itemsLookupRef = useRef<HoldOnItem[]>([]);
  itemsLookupRef.current = items;

  const handleOpenReminderItem = useCallback((itemId: string) => {
    const found = itemsLookupRef.current.find((it) => it.id === itemId);
    if (found) {
      setActiveTab('home');
      setShowPalettePage(false);
      setDetailItem({ item: found, label: '提醒到期' });
    }
  }, []);

  const {
    permission: notificationPermission,
    dueQueue,
    pushSupported,
    pushServerReady,
    pushSubscribed,
    pushBusy,
    requestPermission: requestNotificationPermission,
    enableBackgroundPush,
    disableBackgroundPush,
    sendTestNotification,
    dismissDue,
  } = useReminderNotifications(items, Boolean(user || isGuest), uid, handleOpenReminderItem);

  // Keep open detail modal synced with updated item
  useEffect(() => {
    setDetailItem((curr) => {
      if (!curr) return null;
      const fresh = items.find((i) => i.id === curr.item.id);
      return fresh ? { ...curr, item: fresh } : curr;
    });
  }, [items]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );
  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  // Filtered & sorted items (full-text across title, url, description, note, ocrText, tags)
  const filteredItems = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (filters.status === 'archived' && !item.isArchived) return false;
      if (filters.platform && getFilterPlatformBucket(item) !== filters.platform) return false;

      if (filters.collectionId === 'uncategorized') {
        if (item.collectionId && collectionMap.has(item.collectionId)) return false;
      } else if (filters.collectionId) {
        if (item.collectionId !== filters.collectionId) return false;
      }

      // Tags AND intersection
      if (filters.tagIds.length > 0) {
        const hasAll = filters.tagIds.every((tid) => item.tagIds.includes(tid));
        if (!hasAll) return false;
      }

      if (q) {
        const tagNames = item.tagIds
          .map((tid) => tagMap.get(tid)?.name || '')
          .join(' ');
        const colName = item.collectionId
          ? collectionMap.get(item.collectionId)?.name || '未分類暫存'
          : '未分類暫存';
        const haystack = [
          item.title,
          item.url,
          item.domain,
          item.description,
          item.note,
          item.ocrText,
          colName,
          tagNames,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) =>
      filters.sort === 'newest' ? b.createdAt - a.createdAt : a.createdAt - b.createdAt
    );
    return list;
  }, [items, filters, collectionMap, tagMap]);

  // Tag creation helper (reuses existing tag by case-insensitive name)
  const handleCreateTag = useCallback(
    (rawName: string): HoldOnTag => {
      const clean = rawName.trim().replace(/^#/, '').slice(0, 60);
      const existing = tags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;
      const newTag: HoldOnTag = {
        id: createId('tag'),
        name: clean,
        createdAt: Date.now(),
      };
      setTags((prev) => [...prev, newTag]);
      if (uid && !isGuest) {
        void createCloudTag(uid, newTag).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      return newTag;
    },
    [tags, uid, isGuest]
  );

  // Item CRUD
  const handleSaveItem = useCallback(
    (item: HoldOnItem, isEdit: boolean) => {
      if (!uid) return;
      const safeId = sanitizeDocId(item.id, 'item');
      const normalizedItem: HoldOnItem = { ...item, id: safeId };
      const allImgs = getItemImages(normalizedItem);
      const localImgs = allImgs.filter((src) => src.startsWith('data:'));

      setLocalImagesMap((prev) => {
        const next = { ...prev };
        if (localImgs.length > 0) next[safeId] = localImgs;
        else delete next[safeId];
        return next;
      });

      setRawItems((prev) =>
        isEdit
          ? prev.map((it) => (it.id === safeId ? normalizedItem : it))
          : [normalizedItem, ...prev]
      );

      if (isGuest) {
        void saveLocalImages(uid, safeId, allImgs);
      } else {
        void saveCloudItem(uid, normalizedItem, isEdit).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }

      notify(isEdit ? '已更新收藏內容' : '已先放這', 'accent');
    },
    [uid, isGuest, notify]
  );

  const handleCopyItem = useCallback(
    async (item: HoldOnItem) => {
      const content = item.url || [item.title, item.note, item.description].filter(Boolean).join('\n');
      if (!content) {
        notify('沒有可複製的內容');
        return;
      }
      try {
        await navigator.clipboard.writeText(content);
        notify(item.url ? '已複製連結' : '已複製內容', 'accent');
      } catch {
        notify('複製失敗，請手動選取', 'danger');
      }
    },
    [notify]
  );

  const handleShareItem = useCallback(
    async (item: HoldOnItem) => {
      const text = [item.title, item.note].filter(Boolean).join('\n');
      if (typeof navigator !== 'undefined' && navigator.share) {
        try {
          await navigator.share({
            title: item.title || '先放這分享',
            text: text || undefined,
            url: item.url || undefined,
          });
          return;
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
        }
      }
      const fallback = [item.title, item.note, item.url].filter(Boolean).join('\n');
      try {
        await navigator.clipboard.writeText(fallback);
        notify('已複製分享內容', 'accent');
      } catch {
        notify('分享失敗，請手動複製', 'danger');
      }
    },
    [notify]
  );

  const handleToggleArchiveSingle = useCallback(
    (item: HoldOnItem) => {
      if (!uid) return;
      const nextArchived = !item.isArchived;
      const updated: HoldOnItem = {
        ...item,
        isArchived: nextArchived,
        updatedAt: Date.now(),
      };
      setRawItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
      setDetailItem({ item: updated });
      if (!isGuest) {
        void batchPatchArchive(uid, [item.id], nextArchived).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      notify(nextArchived ? '已歸檔' : '已取消歸檔');
    },
    [uid, isGuest, notify]
  );

  const handleConfirmDeleteItems = useCallback(() => {
    if (!deleteConfirm || !uid) return;
    const ids = deleteConfirm.ids;
    const idSet = new Set(ids);

    setRawItems((prev) => prev.filter((it) => !idSet.has(it.id)));
    setLocalImagesMap((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    setDetailItem((curr) => (curr && idSet.has(curr.item.id) ? null : curr));

    if (isGuest) {
      void deleteLocalImages(uid, ids);
    } else {
      void batchDeleteItems(uid, ids).catch((err: unknown) => {
        setCloudError(err as Error);
      });
    }

    notify(`已刪除 ${idSet.size} 則收藏`);
    setDeleteConfirm(null);
    setBatchResetKey((k) => k + 1);
  }, [deleteConfirm, uid, isGuest, notify]);

  // Batch actions
  const handleBatchMoveConfirm = useCallback(
    (collectionId: string | null) => {
      if (!batchMoveIds || !uid) return;
      const ids = batchMoveIds;
      const idSet = new Set(ids);
      const now = Date.now();
      setRawItems((prev) =>
        prev.map((it) => (idSet.has(it.id) ? { ...it, collectionId, updatedAt: now } : it))
      );
      if (!isGuest) {
        void batchPatchCollection(uid, ids, collectionId).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      const colName = collectionId ? collectionMap.get(collectionId)?.name || '收藏夾' : '未分類暫存';
      notify(`已將 ${idSet.size} 則移至「${colName}」`);
      setBatchMoveIds(null);
      setBatchResetKey((k) => k + 1);
    },
    [batchMoveIds, uid, isGuest, collectionMap, notify]
  );

  const handleBatchArchive = useCallback(
    (ids: string[], archive: boolean) => {
      if (!uid) return;
      const idSet = new Set(ids);
      const now = Date.now();
      setRawItems((prev) =>
        prev.map((it) => (idSet.has(it.id) ? { ...it, isArchived: archive, updatedAt: now } : it))
      );
      if (!isGuest) {
        void batchPatchArchive(uid, ids, archive).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      notify(archive ? `已歸檔 ${idSet.size} 則收藏` : `已取消歸檔 ${idSet.size} 則收藏`);
    },
    [uid, isGuest, notify]
  );

  const handleBatchTagsConfirm = useCallback(
    (pickedTagIds: string[], mode: 'add' | 'remove') => {
      if (!batchTagIds || pickedTagIds.length === 0 || !uid) return;
      const itemIdSet = new Set(batchTagIds);
      const tagIdSet = new Set(pickedTagIds);
      const now = Date.now();
      const updates: { id: string; tagIds: string[] }[] = [];

      setRawItems((prev) =>
        prev.map((it) => {
          if (!itemIdSet.has(it.id)) return it;
          const nextTags =
            mode === 'add'
              ? Array.from(new Set([...it.tagIds, ...pickedTagIds])).slice(0, 50)
              : it.tagIds.filter((tid) => !tagIdSet.has(tid));
          updates.push({ id: it.id, tagIds: nextTags });
          return { ...it, tagIds: nextTags, updatedAt: now };
        })
      );

      if (!isGuest) {
        void batchPatchTags(uid, updates).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }

      notify(
        mode === 'add'
          ? `已為 ${itemIdSet.size} 則加上標籤`
          : `已從 ${itemIdSet.size} 則移除標籤`
      );
      setBatchTagIds(null);
      setBatchResetKey((k) => k + 1);
    },
    [batchTagIds, uid, isGuest, notify]
  );

  // Random pick
  const handleRandomPick = useCallback(() => {
    const pool = filteredItems.length > 0 ? filteredItems : items;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setDetailItem({ item: picked, label: '隨機抽一則' });
  }, [filteredItems, items]);

  // Collections CRUD
  const handleCreateCollection = useCallback(
    (col: HoldOnCollection) => {
      if (!uid) return;
      setRawCollections((prev) => [...prev, col]);
      if (col.emoji) {
        setCollectionEmojiMap((prev) => {
          const next = { ...prev, [col.id]: col.emoji! };
          void saveCollectionEmojiMap(uid, next);
          return next;
        });
      }
      if (!isGuest) {
        void createCloudCollection(uid, col).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      notify(`已建立收藏夾「${col.name}」`);
    },
    [uid, isGuest, notify]
  );

  const handleUpdateCollection = useCallback(
    (col: HoldOnCollection) => {
      if (!uid) return;
      setRawCollections((prev) => prev.map((c) => (c.id === col.id ? col : c)));
      if (col.emoji) {
        setCollectionEmojiMap((prev) => {
          const next = { ...prev, [col.id]: col.emoji! };
          void saveCollectionEmojiMap(uid, next);
          return next;
        });
      }
      if (!isGuest) {
        void updateCloudCollection(uid, col).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }
      notify(`已更新「${col.name}」`);
    },
    [uid, isGuest, notify]
  );

  const handleDeleteCollection = useCallback(
    (collectionId: string) => {
      if (!uid) return;
      const target = collections.find((c) => c.id === collectionId);
      const affectedIds = rawItems.filter((it) => it.collectionId === collectionId).map((it) => it.id);

      setRawCollections((prev) => prev.filter((c) => c.id !== collectionId));
      setCollectionEmojiMap((prev) => {
        if (!(collectionId in prev)) return prev;
        const next = { ...prev };
        delete next[collectionId];
        void saveCollectionEmojiMap(uid, next);
        return next;
      });
      setRawItems((prev) =>
        prev.map((it) => (it.collectionId === collectionId ? { ...it, collectionId: null } : it))
      );
      setFilters((prev) =>
        prev.collectionId === collectionId ? { ...prev, collectionId: null } : prev
      );

      if (!isGuest) {
        void deleteCloudCollection(uid, collectionId, affectedIds).catch((err: unknown) => {
          setCloudError(err as Error);
        });
      }

      notify(`已刪除「${target?.name || '收藏夾'}」，內容已移至未分類暫存`);
    },
    [uid, isGuest, collections, rawItems, notify]
  );

  // Backup Export / Import / Clear
  const handleExportBackup = useCallback(() => {
    const filename = triggerBackupDownload(dataset);
    notify(`已匯出 ${filename}`, 'accent');
  }, [dataset, notify]);

  const handleImportBackup = useCallback(
    async (incoming: HoldOnDataset, mode: 'merge' | 'replace') => {
      if (!uid) return;
      const existingSnap = { collections, tags, items: rawItems };
      const targetDataset = mode === 'replace' ? incoming : mergeDatasets(dataset, incoming);

      // Update local images map immediately
      setLocalImagesMap((prev) => {
        const next = mode === 'replace' ? {} : { ...prev };
        for (const it of targetDataset.items) {
          const localImgs = getItemImages(it).filter((src) => src.startsWith('data:'));
          if (localImgs.length > 0) next[it.id] = localImgs;
        }
        return next;
      });
      // Persist imported collection emojis in IndexedDB
      setCollectionEmojiMap((prev) => {
        const next = mode === 'replace' ? {} : { ...prev };
        for (const col of targetDataset.collections) {
          if (col.emoji) next[col.id] = col.emoji;
        }
        void saveCollectionEmojiMap(uid, next);
        return next;
      });
      setRawCollections(targetDataset.collections);
      setTags(targetDataset.tags);
      setRawItems(targetDataset.items);
      if (mode === 'replace') setFilters(INITIAL_FILTERS);

      try {
        if (isGuest) {
          if (mode === 'replace') {
            await clearAllLocalImagesForUser(uid);
          }
          for (const it of targetDataset.items) {
            const imgs = getItemImages(it);
            if (imgs.some((src) => src.startsWith('data:'))) {
              await saveLocalImages(uid, it.id, imgs);
            }
          }
        } else {
          await importDatasetToCloud(uid, existingSnap, targetDataset, mode);
        }
        notify(
          mode === 'replace'
            ? `已覆蓋匯入 ${incoming.items.length} 則收藏`
            : `已合併匯入 ${incoming.items.length} 則備份資料`,
          'accent'
        );
      } catch (err) {
        setCloudError(err as Error);
      }
    },
    [uid, isGuest, collections, tags, rawItems, dataset, notify]
  );

  const handleClearAll = useCallback(async () => {
    if (!uid) return;
    const existingSnap = { collections, tags, items: rawItems };
    setRawCollections(EMPTY_DATASET.collections);
    setCollectionEmojiMap({});
    void saveCollectionEmojiMap(uid, {});
    setTags(EMPTY_DATASET.tags);
    setRawItems(EMPTY_DATASET.items);
    setLocalImagesMap({});
    setFilters(INITIAL_FILTERS);

    try {
      if (isGuest) {
        await clearAllLocalImagesForUser(uid);
        await clearUserCache(uid);
      } else {
        await clearUserCloudData(uid, existingSnap);
      }
      notify('已清空所有資料');
    } catch (err) {
      setCloudError(err as Error);
    }
  }, [uid, isGuest, collections, tags, rawItems, notify]);

  const handleGuestSignIn = useCallback(() => {
    writeGuestFlag(true);
    setIsGuest(true);
    notify('已以訪客身分進入（資料僅存於本機）', 'accent');
  }, [notify]);

  const handleGoogleSignInFromSettings = useCallback(async () => {
    try {
      const mode = await signInWithGoogleSmart();
      if (mode === 'popup') {
        notify('已登入 Google 帳號', 'accent');
      }
    } catch (err: unknown) {
      const msg = mapAuthErrorMessage(err);
      if (msg) notify(msg, 'danger');
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    if (isGuest && !user) {
      writeGuestFlag(false);
      setIsGuest(false);
      setRawCollections([]);
      setCollectionEmojiMap({});
      setTags([]);
      setRawItems([]);
      setLocalImagesMap({});
      setFilters(INITIAL_FILTERS);
      setActiveTab('home');
      setShowPalettePage(false);
      notify('已離開訪客模式');
      return;
    }
    try {
      writeGuestFlag(false);
      setIsGuest(false);
      await signOut(auth);
      notify('已登出帳號');
    } catch {
      notify('登出失敗，請重試', 'danger');
    }
  }, [isGuest, user, notify]);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    setShowPalettePage(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (!authReady && !isGuest) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <img
          src={`${import.meta.env.BASE_URL}icon.svg`}
          alt="先放這 HoldOn"
          className="h-14 w-14 rounded-2xl border opacity-90"
          style={{ borderColor: 'var(--border-strong)' }}
        />
        <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
          正在載入「先放這」…
        </p>
      </div>
    );
  }

  if (!user && !isGuest) {
    return <LoginScreen onGuestSignIn={handleGuestSignIn} />;
  }

  if (dataLoading && items.length === 0 && collections.length === 0) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
      >
        <p className="text-[14px]">同步收藏庫…</p>
      </div>
    );
  }

  const navItems: { key: ActiveTab; label: string; icon: typeof Bookmark }[] = [
    { key: 'home', label: '首頁', icon: Bookmark },
    { key: 'collections', label: '收藏夾', icon: Folder },
    { key: 'settings', label: '設定', icon: Settings },
  ];

  return (
    <div
      className="min-h-dvh pt-safe"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Subtle Offline Indicator */}
      {!isOnline && (
        <div
          className="mx-auto flex max-w-6xl items-center justify-center gap-2 border-b px-4 py-1.5 text-[12px] font-medium"
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent-primary)',
          }}
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>離線模式 — 已切換至本機快取</span>
        </div>
      )}

      {/* In-app Due Reminder Banner */}
      {dueQueue.length > 0 && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed left-3 right-3 z-[85] mx-auto max-w-lg rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl animate-sheet-up"
          style={{
            top: 'calc(var(--safe-top) + 0.75rem)',
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--accent-primary)',
          }}
        >
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                提醒已到期{dueQueue.length > 1 ? `（共 ${dueQueue.length} 則）` : ''}
              </p>
              <p className="mt-0.5 truncate text-[14px] font-medium" style={{ color: 'var(--text-primary)' }}>
                {dueQueue[0].title || dueQueue[0].url || '未命名收藏'}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = dueQueue[0];
                    dismissDue(target.id);
                    setDetailItem({ item: target, label: '提醒到期' });
                  }}
                  className="min-h-[34px] rounded-xl px-3.5 text-[12px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  查看收藏
                </button>
                <button
                  type="button"
                  onClick={() => dismissDue(dueQueue[0].id)}
                  className="min-h-[34px] rounded-xl border px-3 text-[12px] font-medium"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  知道了
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissDue(dueQueue[0].id)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ color: 'var(--text-muted)' }}
              aria-label="關閉提醒"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main View */}
      <main>
        {activeTab === 'home' && (
          <HomeView
            items={items}
            filteredItems={filteredItems}
            collections={collections}
            tags={tags}
            filters={filters}
            onFiltersChange={setFilters}
            onOpenAdd={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            onRandomPick={handleRandomPick}
            onOpenDetail={(item) => setDetailItem({ item })}
            onOpenPhoto={(item, index) => {
              const imgs = getItemImages(item);
              if (imgs.length > 0) {
                setLightbox({ images: imgs, index, title: item.title });
              }
            }}
            onCopyItem={(item) => void handleCopyItem(item)}
            onShareItem={(item) => void handleShareItem(item)}
            onToggleArchiveItem={handleToggleArchiveSingle}
            onDeleteItem={(item) =>
              setDeleteConfirm({
                ids: [item.id],
                label: `確定要刪除「${item.title || '這則收藏'}」嗎？`,
              })
            }
            onEditItem={(item) => {
              setEditingItem(item);
              setFormOpen(true);
            }}
            onBatchMove={(ids) => setBatchMoveIds(ids)}
            onBatchTags={(ids) => setBatchTagIds(ids)}
            onBatchArchive={handleBatchArchive}
            onBatchDelete={(ids) =>
              setDeleteConfirm({
                ids,
                label: `確定要刪除已選取的 ${ids.length} 則收藏嗎？`,
              })
            }
            batchResetKey={batchResetKey}
          />
        )}

        {activeTab === 'collections' && (
          <CollectionsView
            collections={collections}
            items={items}
            onSelectCollection={(colId) => {
              setFilters({
                ...INITIAL_FILTERS,
                collectionId: colId,
              });
              setActiveTab('home');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onCreateCollection={handleCreateCollection}
            onUpdateCollection={handleUpdateCollection}
            onDeleteCollection={handleDeleteCollection}
          />
        )}

        {activeTab === 'settings' && !showPalettePage && (
          <SettingsView
            user={user}
            isGuest={isGuest}
            items={items}
            collections={collections}
            tags={tags}
            palette={palette}
            onOpenWrapped={() => setWrappedOpen(true)}
            onOpenPalettePage={() => setShowPalettePage(true)}
            onExportBackup={handleExportBackup}
            onImportBackup={(incoming, mode) => void handleImportBackup(incoming, mode)}
            onClearAll={() => void handleClearAll()}
            onSignOut={() => void handleSignOut()}
            onGoogleSignIn={() => void handleGoogleSignInFromSettings()}
            notificationPermission={notificationPermission}
            pushSupported={pushSupported}
            pushServerReady={pushServerReady}
            pushSubscribed={pushSubscribed}
            pushBusy={pushBusy}
            onRequestNotificationPermission={requestNotificationPermission}
            onEnableBackgroundPush={enableBackgroundPush}
            onDisableBackgroundPush={disableBackgroundPush}
            onSendTestNotification={sendTestNotification}
            onNotify={notify}
          />
        )}

        {activeTab === 'settings' && showPalettePage && (
          <PaletteSettingsPage
            palette={palette}
            onChange={setPalette}
            onBack={() => setShowPalettePage(false)}
          />
        )}
      </main>

      {/* Fixed Bottom Tab Bar */}
      <nav
        aria-label="主導覽"
        className="fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-xl pb-safe"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto grid h-[58px] max-w-lg grid-cols-3 items-center px-2">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTabChange(key)}
                aria-current={active ? 'page' : undefined}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors"
                style={{
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                <span className="text-[11px] font-medium leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 z-[95] -translate-x-1/2 rounded-full border px-4 py-2 text-[13px] font-medium shadow-xl backdrop-blur-md whitespace-nowrap animate-sheet-up"
          style={{
            bottom: 'calc(var(--safe-bottom) + 4.75rem)',
            backgroundColor:
              toast.tone === 'danger'
                ? 'rgba(180, 46, 46, 0.94)'
                : toast.tone === 'accent'
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface-2)',
            borderColor: 'var(--border-strong)',
            color:
              toast.tone === 'danger'
                ? '#FFFFFF'
                : toast.tone === 'accent'
                  ? 'var(--accent-primary-ink)'
                  : 'var(--text-primary)',
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      <ItemFormModal
        open={formOpen}
        editingItem={editingItem}
        allItems={items}
        collections={collections}
        tags={tags}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={requestNotificationPermission}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
        onCreateTag={handleCreateTag}
        onSave={handleSaveItem}
        onViewDuplicate={(existing) => {
          setDetailItem({ item: existing, label: '既有收藏' });
        }}
      />

      {/* Item Detail Modal */}
      <ItemDetailModal
        item={detailItem?.item || null}
        headerLabel={detailItem?.label}
        collection={
          detailItem?.item.collectionId
            ? collectionMap.get(detailItem.item.collectionId)
            : undefined
        }
        tags={
          detailItem
            ? detailItem.item.tagIds
                .map((id) => tagMap.get(id))
                .filter((t): t is HoldOnTag => Boolean(t))
            : []
        }
        onClose={() => setDetailItem(null)}
        onEdit={(item) => {
          setDetailItem(null);
          setEditingItem(item);
          setFormOpen(true);
        }}
        onToggleArchive={handleToggleArchiveSingle}
        onDelete={(item) =>
          setDeleteConfirm({
            ids: [item.id],
            label: `確定要刪除「${item.title || '這則收藏'}」嗎？`,
          })
        }
        onOpenPhoto={(item, index) => {
          const imgs = getItemImages(item);
          if (imgs.length > 0) {
            setLightbox({ images: imgs, index, title: item.title });
          }
        }}
      />

      {/* Fullscreen Photo Lightbox */}
      {lightbox && (
        <PhotoLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}

      {/* Annual Wrapped Modal (Settings only) */}
      <WrappedModal
        open={wrappedOpen}
        items={items}
        tags={tags}
        onClose={() => setWrappedOpen(false)}
        onNotify={(msg) => notify(msg, 'accent')}
      />

      {/* Batch Move Modal */}
      <BatchMoveModal
        open={Boolean(batchMoveIds)}
        count={batchMoveIds?.length || 0}
        collections={collections}
        onClose={() => setBatchMoveIds(null)}
        onConfirm={handleBatchMoveConfirm}
      />

      {/* Batch Tags Modal */}
      <BatchTagsModal
        open={Boolean(batchTagIds)}
        count={batchTagIds?.length || 0}
        tags={tags}
        onClose={() => setBatchTagIds(null)}
        onCreateTag={handleCreateTag}
        onConfirm={handleBatchTagsConfirm}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title={deleteConfirm?.label || '確認刪除'}
        description="刪除後無法復原，若需要保留請先取消並匯出備份。"
        confirmLabel="確認刪除"
        danger
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={handleConfirmDeleteItems}
      />
    </div>
  );
}
