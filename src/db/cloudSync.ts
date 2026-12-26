import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { getItemImages } from '../utils/image';
import {
  clearAllLocalImagesForUser,
  clearUserCache,
  deleteLocalImages,
  HoldOnDataset,
  sanitizeDocId,
  saveLocalImages,
} from './storage';

const QUERY_LIMIT = 500;
const BATCH_CHUNK = 380;

function clip(value: string, max: number): string {
  return (value || '').slice(0, max);
}

function remoteImageUrlForFirestore(item: HoldOnItem): { imageUrl: string; hasLocalImages: boolean } {
  const imgs = getItemImages(item);
  const localImgs = imgs.filter((src) => src.startsWith('data:'));
  const remoteUrl = imgs.find((src) => /^https?:\/\//i.test(src)) || '';
  return {
    imageUrl: clip(remoteUrl, 2048),
    hasLocalImages: localImgs.length > 0,
  };
}

function serializeCollectionCreate(uid: string, col: HoldOnCollection) {
  return {
    id: sanitizeDocId(col.id, 'col'),
    ownerId: uid,
    name: clip(col.name.trim() || '未命名收藏夾', 80),
    color: /^#[0-9a-fA-F]{6}$/.test(col.color) ? col.color.toUpperCase() : '#E6A95C',
    createdAt: col.createdAt || Date.now(),
    updatedAt: col.updatedAt || Date.now(),
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };
}

function serializeTagCreate(uid: string, tag: HoldOnTag) {
  return {
    id: sanitizeDocId(tag.id, 'tag'),
    ownerId: uid,
    name: clip(tag.name.trim() || '未命名標籤', 60),
    createdAt: tag.createdAt || Date.now(),
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };
}

function serializeItemCreate(uid: string, item: HoldOnItem) {
  const { imageUrl, hasLocalImages } = remoteImageUrlForFirestore(item);
  return {
    id: sanitizeDocId(item.id, 'item'),
    ownerId: uid,
    url: clip(item.url, 2048),
    title: clip(item.title, 300),
    description: clip(item.description, 4000),
    imageUrl,
    hasLocalImages,
    platform: clip(item.platform || '備忘錄', 60),
    domain: clip(item.domain, 255),
    collectionId: item.collectionId ? sanitizeDocId(item.collectionId, 'col') : null,
    note: clip(item.note, 4000),
    isRead: Boolean(item.isRead),
    isArchived: Boolean(item.isArchived),
    createdAt: item.createdAt || Date.now(),
    updatedAt: item.updatedAt || Date.now(),
    reminderAt: typeof item.reminderAt === 'number' ? item.reminderAt : null,
    ocrText: clip(item.ocrText, 6000),
    normalizedUrl: clip(item.normalizedUrl, 2048),
    tagIds: Array.from(new Set(item.tagIds || []))
      .map((id) => sanitizeDocId(id, 'tag'))
      .slice(0, 50),
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/account`;

  try {
    const profileRef = doc(db, 'users', uid);
    const snap = await getDoc(profileRef);
    const displayName = clip(user.displayName || 'HoldOn 使用者', 100);
    const photoUrl = clip(user.photoURL || '', 1000);

    if (!snap.exists()) {
      await setDoc(profileRef, {
        ownerId: uid,
        displayName,
        photoUrl,
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        displayName,
        photoUrl,
        serverUpdatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    const privSnap = await getDoc(privateRef);
    const email = clip(user.email || '', 254);

    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        ownerId: uid,
        email,
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        serverUpdatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }
}

export function subscribeUserDataset(
  uid: string,
  callbacks: {
    onCollections: (cols: HoldOnCollection[]) => void;
    onTags: (tags: HoldOnTag[]) => void;
    onItems: (items: HoldOnItem[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const colPath = `users/${uid}/collections`;
  const tagPath = `users/${uid}/tags`;
  const itemPath = `users/${uid}/items`;

  const unsubCols = onSnapshot(
    query(collection(db, colPath), where('ownerId', '==', uid), limit(QUERY_LIMIT)),
    (snap) => {
      const cols: HoldOnCollection[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          color: String(data.color || '#E6A95C'),
          createdAt: Number(data.createdAt || Date.now()),
          updatedAt: Number(data.updatedAt || Date.now()),
        };
      });
      callbacks.onCollections(cols);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubTags = onSnapshot(
    query(collection(db, tagPath), where('ownerId', '==', uid), limit(QUERY_LIMIT)),
    (snap) => {
      const tags: HoldOnTag[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          createdAt: Number(data.createdAt || Date.now()),
        };
      });
      callbacks.onTags(tags);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, tagPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubItems = onSnapshot(
    query(collection(db, itemPath), where('ownerId', '==', uid), limit(QUERY_LIMIT)),
    (snap) => {
      const items: HoldOnItem[] = snap.docs.map((d) => {
        const data = d.data();
        const remoteImg = typeof data.imageUrl === 'string' ? data.imageUrl : '';
        return {
          id: d.id,
          url: String(data.url || ''),
          title: String(data.title || ''),
          description: String(data.description || ''),
          imageUrl: remoteImg,
          imageUrls: remoteImg ? [remoteImg] : [],
          platform: String(data.platform || '備忘錄'),
          domain: String(data.domain || ''),
          collectionId: typeof data.collectionId === 'string' ? data.collectionId : null,
          note: String(data.note || ''),
          isRead: Boolean(data.isRead),
          isArchived: Boolean(data.isArchived),
          createdAt: Number(data.createdAt || Date.now()),
          updatedAt: Number(data.updatedAt || Date.now()),
          reminderAt: typeof data.reminderAt === 'number' ? data.reminderAt : null,
          ocrText: String(data.ocrText || ''),
          normalizedUrl: String(data.normalizedUrl || ''),
          tagIds: Array.isArray(data.tagIds) ? data.tagIds.map(String) : [],
        };
      });
      callbacks.onItems(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, itemPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubCols();
    unsubTags();
    unsubItems();
  };
}

export async function createCloudCollection(uid: string, col: HoldOnCollection): Promise<void> {
  const safeId = sanitizeDocId(col.id, 'col');
  const path = `users/${uid}/collections/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'collections', safeId), serializeCollectionCreate(uid, { ...col, id: safeId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudCollection(uid: string, col: HoldOnCollection): Promise<void> {
  const path = `users/${uid}/collections/${col.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'collections', col.id), {
      name: clip(col.name.trim() || '未命名收藏夾', 80),
      color: /^#[0-9a-fA-F]{6}$/.test(col.color) ? col.color.toUpperCase() : '#E6A95C',
      updatedAt: col.updatedAt || Date.now(),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCollection(
  uid: string,
  collectionId: string,
  affectedItemIds: string[]
): Promise<void> {
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    const now = Date.now();
    // Unassign items first so no orphan reference exists
    for (let i = 0; i < affectedItemIds.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const itemId of affectedItemIds.slice(i, i + BATCH_CHUNK)) {
        batch.update(doc(db, 'users', uid, 'items', itemId), {
          collectionId: null,
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'collections', collectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createCloudTag(uid: string, tag: HoldOnTag): Promise<void> {
  const safeId = sanitizeDocId(tag.id, 'tag');
  const path = `users/${uid}/tags/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tags', safeId), serializeTagCreate(uid, { ...tag, id: safeId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudItem(uid: string, item: HoldOnItem, isEdit: boolean): Promise<void> {
  const safeId = sanitizeDocId(item.id, 'item');
  const imgs = getItemImages(item);
  await saveLocalImages(uid, safeId, imgs);

  const path = `users/${uid}/items/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'items', safeId);
    if (!isEdit) {
      await setDoc(ref, serializeItemCreate(uid, { ...item, id: safeId }));
    } else {
      const { imageUrl, hasLocalImages } = remoteImageUrlForFirestore(item);
      await updateDoc(ref, {
        url: clip(item.url, 2048),
        title: clip(item.title, 300),
        description: clip(item.description, 4000),
        imageUrl,
        hasLocalImages,
        platform: clip(item.platform || '備忘錄', 60),
        domain: clip(item.domain, 255),
        collectionId: item.collectionId ? sanitizeDocId(item.collectionId, 'col') : null,
        note: clip(item.note, 4000),
        isRead: Boolean(item.isRead),
        isArchived: Boolean(item.isArchived),
        updatedAt: item.updatedAt || Date.now(),
        reminderAt: typeof item.reminderAt === 'number' ? item.reminderAt : null,
        ocrText: clip(item.ocrText, 6000),
        normalizedUrl: clip(item.normalizedUrl, 2048),
        tagIds: Array.from(new Set(item.tagIds || []))
          .map((id) => sanitizeDocId(id, 'tag'))
          .slice(0, 50),
        serverUpdatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function batchPatchArchive(uid: string, ids: string[], isArchived: boolean): Promise<void> {
  const path = `users/${uid}/items`;
  try {
    const now = Date.now();
    for (let i = 0; i < ids.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + BATCH_CHUNK)) {
        batch.update(doc(db, 'users', uid, 'items', id), {
          isArchived,
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchPatchCollection(
  uid: string,
  ids: string[],
  collectionId: string | null
): Promise<void> {
  const path = `users/${uid}/items`;
  try {
    const now = Date.now();
    const safeCol = collectionId ? sanitizeDocId(collectionId, 'col') : null;
    for (let i = 0; i < ids.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + BATCH_CHUNK)) {
        batch.update(doc(db, 'users', uid, 'items', id), {
          collectionId: safeCol,
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchPatchTags(
  uid: string,
  updates: { id: string; tagIds: string[] }[]
): Promise<void> {
  const path = `users/${uid}/items`;
  try {
    const now = Date.now();
    for (let i = 0; i < updates.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const entry of updates.slice(i, i + BATCH_CHUNK)) {
        batch.update(doc(db, 'users', uid, 'items', entry.id), {
          tagIds: Array.from(new Set(entry.tagIds)).slice(0, 50),
          updatedAt: now,
          serverUpdatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchDeleteItems(uid: string, ids: string[]): Promise<void> {
  const path = `users/${uid}/items`;
  try {
    for (let i = 0; i < ids.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + BATCH_CHUNK)) {
        batch.delete(doc(db, 'users', uid, 'items', id));
      }
      await batch.commit();
    }
    await deleteLocalImages(uid, ids);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearUserCloudData(uid: string, existing: HoldOnDataset): Promise<void> {
  const path = `users/${uid}`;
  try {
    const targets: { col: string; id: string }[] = [
      ...existing.items.map((it) => ({ col: 'items', id: it.id })),
      ...existing.tags.map((t) => ({ col: 'tags', id: t.id })),
      ...existing.collections.map((c) => ({ col: 'collections', id: c.id })),
    ];
    for (let i = 0; i < targets.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const entry of targets.slice(i, i + BATCH_CHUNK)) {
        batch.delete(doc(db, 'users', uid, entry.col, entry.id));
      }
      await batch.commit();
    }
    await clearAllLocalImagesForUser(uid);
    await clearUserCache(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function importDatasetToCloud(
  uid: string,
  existing: HoldOnDataset,
  targetDataset: HoldOnDataset,
  mode: 'merge' | 'replace'
): Promise<void> {
  const path = `users/${uid}`;
  try {
    if (mode === 'replace') {
      await clearUserCloudData(uid, existing);
    }

    // Step 1: Write collections & tags FIRST so item.collectionId exists() check passes
    const existingColIds = new Set(mode === 'merge' ? existing.collections.map((c) => c.id) : []);
    const existingTagIds = new Set(mode === 'merge' ? existing.tags.map((t) => t.id) : []);
    const existingItemIds = new Set(mode === 'merge' ? existing.items.map((i) => i.id) : []);

    const colOps = targetDataset.collections;
    for (let i = 0; i < colOps.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const col of colOps.slice(i, i + BATCH_CHUNK)) {
        const ref = doc(db, 'users', uid, 'collections', col.id);
        if (existingColIds.has(col.id)) {
          batch.update(ref, {
            name: clip(col.name, 80),
            color: /^#[0-9a-fA-F]{6}$/.test(col.color) ? col.color.toUpperCase() : '#E6A95C',
            updatedAt: col.updatedAt || Date.now(),
            serverUpdatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, serializeCollectionCreate(uid, col));
        }
      }
      await batch.commit();
    }

    const tagOps = targetDataset.tags;
    for (let i = 0; i < tagOps.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const tag of tagOps.slice(i, i + BATCH_CHUNK)) {
        const ref = doc(db, 'users', uid, 'tags', tag.id);
        if (existingTagIds.has(tag.id)) {
          batch.update(ref, {
            name: clip(tag.name, 60),
            serverUpdatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, serializeTagCreate(uid, tag));
        }
      }
      await batch.commit();
    }

    // Step 2: Persist local base64 images to user-scoped IndexedDB, then write items metadata
    for (const item of targetDataset.items) {
      const imgs = getItemImages(item);
      if (imgs.some((src) => src.startsWith('data:'))) {
        await saveLocalImages(uid, item.id, imgs);
      }
    }

    const itemOps = targetDataset.items;
    for (let i = 0; i < itemOps.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const item of itemOps.slice(i, i + BATCH_CHUNK)) {
        const ref = doc(db, 'users', uid, 'items', item.id);
        if (existingItemIds.has(item.id)) {
          const { imageUrl, hasLocalImages } = remoteImageUrlForFirestore(item);
          batch.update(ref, {
            url: clip(item.url, 2048),
            title: clip(item.title, 300),
            description: clip(item.description, 4000),
            imageUrl,
            hasLocalImages,
            platform: clip(item.platform || '備忘錄', 60),
            domain: clip(item.domain, 255),
            collectionId: item.collectionId ? sanitizeDocId(item.collectionId, 'col') : null,
            note: clip(item.note, 4000),
            isRead: Boolean(item.isRead),
            isArchived: Boolean(item.isArchived),
            updatedAt: item.updatedAt || Date.now(),
            reminderAt: typeof item.reminderAt === 'number' ? item.reminderAt : null,
            ocrText: clip(item.ocrText, 6000),
            normalizedUrl: clip(item.normalizedUrl, 2048),
            tagIds: Array.from(new Set(item.tagIds || []))
              .map((id) => sanitizeDocId(id, 'tag'))
              .slice(0, 50),
            serverUpdatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, serializeItemCreate(uid, item));
        }
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
