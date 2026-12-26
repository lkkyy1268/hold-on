import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { createId } from '../db/storage';
import { getItemImages, isSafeHttpUrl, readMultipleImages } from '../utils/image';
import { fetchLinkPreview } from '../utils/linkPreview';
import {
  detectPlatform,
  extractDomain,
  formatDateTimeFull,
  formatPlatformDisplay,
  formatReminderLabel,
  normalizeUrl,
  sanitizeUrlInput,
  toDatetimeLocalValue,
} from '../utils/url';
import { NotificationPermissionState } from '../hooks/useReminderNotifications';
import { ConfirmDialog } from './BatchModals';

interface ItemFormModalProps {
  open: boolean;
  editingItem: HoldOnItem | null;
  allItems: HoldOnItem[];
  collections: HoldOnCollection[];
  tags: HoldOnTag[];
  notificationPermission?: NotificationPermissionState;
  onRequestNotificationPermission?: () => Promise<NotificationPermissionState>;
  onClose: () => void;
  onCreateTag: (name: string) => HoldOnTag;
  onSave: (item: HoldOnItem, isEdit: boolean) => void;
  onViewDuplicate: (existing: HoldOnItem) => void;
}

export const ItemFormModal: React.FC<ItemFormModalProps> = ({
  open,
  editingItem,
  allItems,
  collections,
  tags,
  notificationPermission,
  onRequestNotificationPermission,
  onClose,
  onCreateTag,
  onSave,
  onViewDuplicate,
}) => {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [reminderAt, setReminderAt] = useState<number | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [isArchived, setIsArchived] = useState(false);
  const [showOcr, setShowOcr] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [loadingImages, setLoadingImages] = useState(false);
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [previewPlatform, setPreviewPlatform] = useState<string>('');
  const [previewDomain, setPreviewDomain] = useState<string>('');
  const [duplicateCandidate, setDuplicateCandidate] = useState<HoldOnItem | null>(null);
  const [pendingItem, setPendingItem] = useState<HoldOnItem | null>(null);
  const [formError, setFormError] = useState('');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const lastFetchedUrlRef = useRef<string>('');
  const dismissedDupUrlRef = useRef<string>('');

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );

  const findDuplicateByUrl = (rawUrl: string): HoldOnItem | null => {
    const norm = normalizeUrl(rawUrl);
    if (!norm) return null;
    return (
      allItems.find(
        (it) =>
          it.id !== editingItem?.id &&
          (it.normalizedUrl || normalizeUrl(it.url)) === norm
      ) || null
    );
  };

  const runLinkPreview = async (rawUrl: string, forceOverwrite = false) => {
    const clean = sanitizeUrlInput(rawUrl);
    if (!clean || !isSafeHttpUrl(clean)) return;

    const norm = normalizeUrl(clean);
    if (!forceOverwrite && norm && lastFetchedUrlRef.current === norm) return;

    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;

    setFetchingPreview(true);
    try {
      const preview = await fetchLinkPreview(clean, controller.signal);
      if (controller.signal.aborted || !preview) return;
      lastFetchedUrlRef.current = norm;

      if (preview.platform) setPreviewPlatform(preview.platform);
      if (preview.domain) setPreviewDomain(preview.domain);
      if (preview.title) {
        setTitle((prev) => (forceOverwrite || !prev.trim() ? preview.title : prev));
      }
      if (preview.description) {
        setDescription((prev) => (forceOverwrite || !prev.trim() ? preview.description : prev));
      }
      if (preview.imageUrl && isSafeHttpUrl(preview.imageUrl)) {
        setImages((prev) => {
          if (prev.includes(preview.imageUrl)) return prev;
          return prev.length === 0 ? [preview.imageUrl] : [...prev, preview.imageUrl];
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        setFetchingPreview(false);
      }
    }
  };

  useEffect(() => {
    if (!open) {
      previewAbortRef.current?.abort();
      setFetchingPreview(false);
      return;
    }
    setDuplicateCandidate(null);
    setPendingItem(null);
    setFormError('');
    setNewTagName('');
    setShowDiscardConfirm(false);
    setPreviewPlatform('');
    setPreviewDomain('');
    setFetchingPreview(false);
    dismissedDupUrlRef.current = '';
    lastFetchedUrlRef.current = editingItem ? normalizeUrl(editingItem.url || '') : '';

    if (editingItem) {
      const imgs = getItemImages(editingItem);
      setUrl(editingItem.url || '');
      setTitle(editingItem.title || '');
      setDescription(editingItem.description || '');
      setNote(editingItem.note || '');
      setImages(imgs);
      setCollectionId(editingItem.collectionId ?? null);
      setTagIds(editingItem.tagIds || []);
      setReminderAt(editingItem.reminderAt ?? null);
      setOcrText(editingItem.ocrText || '');
      setIsArchived(Boolean(editingItem.isArchived));
      setShowOcr(Boolean(editingItem.ocrText));
      setInitialSnapshot(
        JSON.stringify({
          url: editingItem.url || '',
          title: editingItem.title || '',
          description: editingItem.description || '',
          note: editingItem.note || '',
          images: imgs,
          collectionId: editingItem.collectionId ?? null,
          tagIds: editingItem.tagIds || [],
          reminderAt: editingItem.reminderAt ?? null,
          ocrText: editingItem.ocrText || '',
          isArchived: Boolean(editingItem.isArchived),
        })
      );
    } else {
      setUrl('');
      setTitle('');
      setDescription('');
      setNote('');
      setImages([]);
      setCollectionId(null);
      setTagIds([]);
      setReminderAt(null);
      setOcrText('');
      setIsArchived(false);
      setShowOcr(false);
      setInitialSnapshot(
        JSON.stringify({
          url: '',
          title: '',
          description: '',
          note: '',
          images: [],
          collectionId: null,
          tagIds: [],
          reminderAt: null,
          ocrText: '',
          isArchived: false,
        })
      );
    }
  }, [open, editingItem]);

  const isDirty = useMemo(() => {
    if (!open || !initialSnapshot) return false;
    const current = JSON.stringify({
      url,
      title,
      description,
      note,
      images,
      collectionId,
      tagIds,
      reminderAt,
      ocrText,
      isArchived,
    });
    return current !== initialSnapshot;
  }, [open, initialSnapshot, url, title, description, note, images, collectionId, tagIds, reminderAt, ocrText, isArchived]);

  const attemptClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  // Debounced auto-fetch link preview when URL changes
  useEffect(() => {
    if (!open) return;
    const clean = sanitizeUrlInput(url);
    if (!clean || !isSafeHttpUrl(clean)) {
      previewAbortRef.current?.abort();
      setFetchingPreview(false);
      return;
    }
    const norm = normalizeUrl(clean);
    if (norm && norm === lastFetchedUrlRef.current) return;

    const timer = window.setTimeout(() => {
      void runLinkPreview(clean, false);
    }, 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, url]);

  const detectedPlatform = useMemo(() => {
    if (!url.trim()) return images.length > 0 ? '圖片' : '備忘錄';
    if (previewPlatform) return formatPlatformDisplay(previewPlatform);
    return detectPlatform(url);
  }, [url, images.length, previewPlatform]);

  if (!open) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setLoadingImages(true);
    try {
      const added = await readMultipleImages(files);
      if (added.length > 0) {
        setImages((prev) => [...prev, ...added]);
      }
    } finally {
      setLoadingImages(false);
      if (albumInputRef.current) albumInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const makeCoverImage = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(index, 1);
      copy.unshift(picked);
      return copy;
    });
  };

  const toggleTag = (id: string) => {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateTag = () => {
    const clean = newTagName.trim().replace(/^#/, '');
    if (!clean) return;
    const tag = onCreateTag(clean);
    setTagIds((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
    setNewTagName('');
  };

  const applyReminderPreset = (preset: 'tonight' | 'weekend' | 'nextMonday') => {
    const now = new Date();
    const target = new Date(now);
    if (preset === 'tonight') {
      target.setHours(21, 0, 0, 0);
      if (target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }
    } else if (preset === 'weekend') {
      const day = now.getDay();
      const diff = day === 6 ? 7 : (6 - day + 7) % 7;
      target.setDate(now.getDate() + diff);
      target.setHours(10, 0, 0, 0);
    } else {
      const day = now.getDay();
      const diff = day === 1 ? 7 : (8 - day) % 7;
      target.setDate(now.getDate() + diff);
      target.setHours(9, 0, 0, 0);
    }
    setReminderAt(target.getTime());
  };

  const buildItemPayload = (): HoldOnItem | null => {
    const cleanUrl = sanitizeUrlInput(url);
    const hasContent =
      Boolean(cleanUrl) ||
      Boolean(title.trim()) ||
      Boolean(description.trim()) ||
      Boolean(note.trim()) ||
      images.length > 0;

    if (!hasContent) {
      setFormError('請至少輸入網址、標題、筆記或附加一張圖片。');
      return null;
    }

    const now = Date.now();
    const domain = previewDomain || extractDomain(cleanUrl);
    const fallbackTitle =
      title.trim() ||
      note.trim().split('\n')[0].slice(0, 50) ||
      description.trim().split('\n')[0].slice(0, 50) ||
      domain ||
      (images.length > 0 ? `圖片收藏（${images.length} 張）` : '未命名收藏');

    const resolvedPlatform = cleanUrl
      ? previewPlatform
        ? formatPlatformDisplay(previewPlatform)
        : detectPlatform(cleanUrl)
      : images.length > 0
        ? '圖片'
        : '備忘錄';

    return {
      id: editingItem ? editingItem.id : createId('item'),
      url: cleanUrl,
      title: fallbackTitle,
      description: description.trim(),
      imageUrl: images[0] || '',
      imageUrls: images,
      platform: resolvedPlatform,
      domain,
      collectionId,
      note: note.trim(),
      isRead: editingItem ? editingItem.isRead : false,
      isArchived,
      createdAt: editingItem ? editingItem.createdAt : now,
      updatedAt: now,
      reminderAt,
      ocrText: ocrText.trim(),
      normalizedUrl: normalizeUrl(cleanUrl),
      tagIds,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const candidate = buildItemPayload();
    if (!candidate) return;

    // Duplicate URL normalization check before saving
    if (candidate.normalizedUrl) {
      const existing = allItems.find(
        (it) =>
          it.id !== candidate.id &&
          (it.normalizedUrl || normalizeUrl(it.url)) === candidate.normalizedUrl
      );
      if (existing) {
        setPendingItem(candidate);
        setDuplicateCandidate(existing);
        return;
      }
    }

    onSave(candidate, Boolean(editingItem));
    onClose();
  };

  const reminderPreview = reminderAt ? formatReminderLabel(reminderAt) : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
        onClick={attemptClose}
        role="dialog"
        aria-modal="true"
        aria-label={editingItem ? '編輯收藏' : '先放這'}
      >
        <form
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl border sm:rounded-3xl animate-sheet-up overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {/* Handle */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="h-1 w-10 rounded-full bg-white/20" />
          </div>

          {/* Header */}
          <div
            className="flex items-center justify-between border-b px-5 py-3.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <h2 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {editingItem ? '編輯收藏' : '先放這'}
            </h2>
            <button
              type="button"
              onClick={attemptClose}
              className="flex h-11 w-11 items-center justify-center rounded-full"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {formError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-300">
                {formError}
              </div>
            )}

            {/* URL (optional) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="holdon-url" className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  網址（可留空，無網址也能存）
                </label>
                {url.trim() && (
                  <span className="text-[12px] truncate" style={{ color: 'var(--accent-secondary)' }}>
                    {fetchingPreview ? '抓取預覽中…' : `來源：${detectedPlatform}`}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  id="holdon-url"
                  type="text"
                  inputMode="url"
                  value={url}
                  onChange={(e) => {
                    const next = e.target.value;
                    setUrl(next);
                    if (!next.trim()) {
                      setPreviewPlatform('');
                      setPreviewDomain('');
                      lastFetchedUrlRef.current = '';
                    }
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData?.getData('text')?.trim() || '';
                    if (!pasted) return;
                    const norm = normalizeUrl(pasted);
                    if (!editingItem && norm && norm !== dismissedDupUrlRef.current) {
                      const existing = findDuplicateByUrl(pasted);
                      if (existing) {
                        setPendingItem(null);
                        setDuplicateCandidate(existing);
                      }
                    }
                  }}
                  placeholder="https://..."
                  className="h-[46px] min-w-0 flex-1 rounded-xl border px-3.5 text-[15px] outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {url.trim() && (
                  <button
                    type="button"
                    disabled={fetchingPreview || !isSafeHttpUrl(sanitizeUrlInput(url))}
                    onClick={() => void runLinkPreview(url, true)}
                    className="inline-flex h-[46px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap transition-opacity hover:opacity-85 disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--bg-surface-2)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                    title="重新抓取預覽"
                    aria-label="重新抓取預覽"
                  >
                    {fetchingPreview ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">重新抓取預覽</span>
                    <span className="sm:hidden">重抓</span>
                  </button>
                )}
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label htmlFor="holdon-title" className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                標題
              </label>
              <input
                id="holdon-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留空將自動取自筆記或網址"
                className="h-[46px] w-full rounded-xl border px-3.5 text-[15px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Photos (Album + Camera, multi-select) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  附加圖片（可多張）
                </span>
                {images.length > 1 && (
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    點擊縮圖可設為封面
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  disabled={loadingImages}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border text-[14px] font-medium transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ImagePlus className="h-[18px] w-[18px]" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
                  <span>{loadingImages ? '處理中…' : '從相簿選擇'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={loadingImages}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border text-[14px] font-medium transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Camera className="h-[18px] w-[18px]" style={{ color: 'var(--accent-secondary)' }} aria-hidden="true" />
                  <span>拍照附加</span>
                </button>
              </div>

              <input
                ref={albumInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />

              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 pt-1 sm:grid-cols-4">
                  {images.map((src, idx) => (
                    <div
                      key={`${idx}_${src.slice(0, 24)}`}
                      className="group relative aspect-square overflow-hidden rounded-xl border"
                      style={{
                        borderColor: idx === 0 ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      }}
                    >
                      <img
                        src={src}
                        alt={`預覽圖片 ${idx + 1}`}
                        onClick={() => makeCoverImage(idx)}
                        className="h-full w-full cursor-pointer object-cover"
                      />
                      {idx === 0 && (
                        <span
                          className="absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary-ink)',
                          }}
                        >
                          封面
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white"
                        aria-label={`移除第 ${idx + 1} 張圖片`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Personal Note */}
            <div className="space-y-1.5">
              <label htmlFor="holdon-note" className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                個人筆記
              </label>
              <textarea
                id="holdon-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="記下為什麼要存這個、之後想做什麼…"
                className="w-full rounded-xl border px-3.5 py-3 text-[15px] leading-relaxed outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label htmlFor="holdon-desc" className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                內文摘要（選填）
              </label>
              <textarea
                id="holdon-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="貼上重點摘錄或原文內容"
                className="w-full rounded-xl border px-3.5 py-3 text-[15px] leading-relaxed outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Reminder Time */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  <Bell className="h-3.5 w-3.5" style={{ color: 'var(--accent-secondary)' }} aria-hidden="true" />
                  稍後提醒時間
                </span>
                {reminderPreview && (
                  <button
                    type="button"
                    onClick={() => setReminderAt(null)}
                    className="text-[12px] font-medium"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    清除提醒
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {([
                  ['tonight', '今晚'],
                  ['weekend', '週末'],
                  ['nextMonday', '下週一'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyReminderPreset(key)}
                    className="min-h-[38px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                type="datetime-local"
                aria-label="自訂提醒日期與時間"
                value={toDatetimeLocalValue(reminderAt)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setReminderAt(null);
                  } else {
                    const parsed = new Date(val).getTime();
                    if (!Number.isNaN(parsed)) setReminderAt(parsed);
                  }
                }}
                className="h-[44px] w-full rounded-xl border px-3.5 text-[14px] outline-none font-mono-num"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />

              {reminderAt && notificationPermission === 'default' && onRequestNotificationPermission && (
                <button
                  type="button"
                  onClick={() => void onRequestNotificationPermission()}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors hover:bg-white/5"
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <span>尚未開啟通知權限，點此開啟到期提醒</span>
                  <span className="shrink-0 font-semibold">開啟</span>
                </button>
              )}
              {reminderAt && notificationPermission === 'denied' && (
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  瀏覽器已封鎖系統通知，到期時仍會於畫面頂部顯示應用內提醒。
                </p>
              )}
            </div>

            {/* Collection */}
            <div className="space-y-2">
              <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                放入收藏夾
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCollectionId(null)}
                  className="min-h-[38px] rounded-xl border px-3 text-[13px] font-medium"
                  style={{
                    backgroundColor: collectionId === null ? 'var(--accent-primary)' : 'var(--bg-surface)',
                    borderColor: collectionId === null ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: collectionId === null ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                  }}
                >
                  未分類暫存
                </button>
                {collections.map((col) => {
                  const active = collectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setCollectionId(col.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: active ? 'var(--accent-primary-ink)' : col.color }}
                      />
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-2.5">
              <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                標籤
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateTag();
                    }
                  }}
                  placeholder="輸入並新增標籤"
                  className="h-[42px] flex-1 rounded-xl border px-3.5 text-[14px] outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleCreateTag}
                  className="inline-flex h-[42px] items-center gap-1 rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Plus className="h-4 w-4" />
                  加入
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const active = tagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className="min-h-[36px] rounded-xl border px-3 text-[13px] font-medium transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-secondary)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent-secondary)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent-secondary-ink)' : 'var(--text-primary)',
                        }}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Collapsible OCR Text */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowOcr((v) => !v)}
                className="flex min-h-[40px] w-full items-center justify-between text-[13px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>辨識文字（OCR 備註）</span>
                {showOcr ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showOcr && (
                <textarea
                  rows={2}
                  value={ocrText}
                  onChange={(e) => setOcrText(e.target.value)}
                  placeholder="輸入截圖或照片中的關鍵文字"
                  className="mt-2 w-full rounded-xl border px-3.5 py-2.5 text-[14px] outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              )}
            </div>

            {/* Archive toggle (Edit mode) */}
            {editingItem && (
              <div
                className="flex items-center justify-between rounded-2xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <p className="text-[14px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    標記為已歸檔
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    已歸檔的收藏仍可在「全部」與「已歸檔」檢視
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isArchived}
                  onClick={() => setIsArchived((v) => !v)}
                  className="relative h-7 w-12 rounded-full transition-colors shrink-0"
                  style={{
                    backgroundColor: isArchived ? 'var(--accent-secondary)' : 'var(--bg-surface-2)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      isArchived ? 'translate-x-[22px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* Submit */}
          <div
            className="border-t px-5 py-4 pb-safe"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl text-[15px] font-semibold transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {editingItem ? '儲存修改' : '先放這'}
            </button>
          </div>
        </form>
      </div>

      {/* Duplicate URL Warning Modal */}
      {duplicateCandidate && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fade-in"
          role="alertdialog"
          aria-modal="true"
          aria-label="發現重複網址"
        >
          <div
            className="w-full max-w-sm rounded-3xl border p-6 shadow-2xl animate-sheet-up"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <h3 className="text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              這個網址已經存過了
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              比對網址後，收藏庫中已有相同連結：
            </p>
            <div
              className="mt-3 space-y-1.5 rounded-2xl border p-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <p className="text-[14px] font-semibold line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                {duplicateCandidate.title || duplicateCandidate.url || '未命名收藏'}
              </p>
              <p className="text-[12px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                存入時間：{formatDateTimeFull(duplicateCandidate.createdAt)}
              </p>
              <p className="text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>
                收藏夾：
                {duplicateCandidate.collectionId
                  ? collectionMap.get(duplicateCandidate.collectionId)?.name || '未分類暫存'
                  : '未分類暫存'}
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = duplicateCandidate;
                  setDuplicateCandidate(null);
                  setPendingItem(null);
                  onClose();
                  onViewDuplicate(target);
                }}
                className="min-h-[46px] w-full rounded-2xl text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                查看既有收藏
              </button>
              <button
                type="button"
                onClick={() => {
                  const itemToSave = pendingItem;
                  const norm = duplicateCandidate.normalizedUrl || normalizeUrl(duplicateCandidate.url);
                  dismissedDupUrlRef.current = norm;
                  setDuplicateCandidate(null);
                  setPendingItem(null);
                  if (itemToSave) {
                    onSave(itemToSave, Boolean(editingItem));
                    onClose();
                  }
                }}
                className="min-h-[46px] w-full rounded-2xl border text-[14px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                仍要另存一筆
              </button>
              <button
                type="button"
                onClick={() => {
                  const wasOnPaste = !pendingItem;
                  setDuplicateCandidate(null);
                  setPendingItem(null);
                  if (wasOnPaste) {
                    setUrl('');
                    setPreviewPlatform('');
                    setPreviewDomain('');
                    lastFetchedUrlRef.current = '';
                  }
                }}
                className="min-h-[44px] w-full rounded-2xl text-[14px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Secondary Confirmation */}
      <ConfirmDialog
        open={showDiscardConfirm}
        title="放棄未儲存的變更？"
        description="關閉視窗後，剛才編輯的內容將不會被儲存。"
        confirmLabel="放棄變更"
        cancelLabel="繼續編輯"
        danger
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
      />
    </>
  );
};
