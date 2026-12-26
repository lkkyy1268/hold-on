import React, { useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { getItemImages, isSafeHttpUrl } from '../utils/image';
import { formatRelativeTime, formatReminderLabel } from '../utils/url';

interface ItemCardProps {
  item: HoldOnItem;
  collection?: HoldOnCollection;
  tags: HoldOnTag[];
  selectionMode: boolean;
  isSelected: boolean;
  onSelectToggle: (id: string) => void;
  onLongPressSelect: (id: string) => void;
  onOpenDetail: (item: HoldOnItem) => void;
  onOpenPhoto: (item: HoldOnItem, index: number) => void;
  onCopy: (item: HoldOnItem) => void;
  onShare: (item: HoldOnItem) => void;
  onToggleArchive: (item: HoldOnItem) => void;
  onDelete: (item: HoldOnItem) => void;
  onEdit: (item: HoldOnItem) => void;
}

const LONG_PRESS_MS = 450;

export const ItemCard: React.FC<ItemCardProps> = ({
  item,
  collection,
  tags,
  selectionMode,
  isSelected,
  onSelectToggle,
  onLongPressSelect,
  onOpenDetail,
  onOpenPhoto,
  onCopy,
  onShare,
  onToggleArchive,
  onDelete,
  onEdit,
}) => {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);
  const [imgErrorMap, setImgErrorMap] = useState<Record<number, boolean>>({});

  const images = getItemImages(item);
  const visibleImages = images.filter((_, idx) => !imgErrorMap[idx]);
  const reminderInfo = item.reminderAt ? formatReminderLabel(item.reminderAt) : null;

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (selectionMode) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    didLongPressRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(25);
        } catch {
          // Ignore unsupported vibrate
        }
      }
      onLongPressSelect(item.id);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!startPosRef.current) return;
    const dx = Math.abs(e.clientX - startPosRef.current.x);
    const dy = Math.abs(e.clientY - startPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimer();
    }
  };

  const handlePointerUpOrCancel = () => {
    clearTimer();
    startPosRef.current = null;
  };

  const handleCardClick = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (selectionMode) {
      onSelectToggle(item.id);
      return;
    }
    onOpenDetail(item);
  };

  const handlePhotoClick = (e: React.MouseEvent, idx: number) => {
    e.stopPropagation();
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (selectionMode) {
      onSelectToggle(item.id);
      return;
    }
    onOpenPhoto(item, idx);
  };

  const displayTitle = item.title.trim() || item.note.trim().slice(0, 48) || item.url || '未命名收藏';
  const showDescription = Boolean(item.description.trim());
  const showNote = Boolean(item.note.trim());

  return (
    <article
      onClick={handleCardClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerLeave={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onContextMenu={(e) => {
        if (!selectionMode) {
          e.preventDefault();
        }
      }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border text-left transition-colors select-none cursor-pointer"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
        boxShadow: isSelected ? '0 0 0 1px var(--accent-primary)' : 'none',
      }}
    >
      {/* Images: 1 image = 16:9 thumbnail; 2+ images = horizontal swipeable strip with "N 張" badge (NO top-left source/inspiration badge) */}
      {visibleImages.length === 1 && (
        <div
          onClick={(e) => handlePhotoClick(e, 0)}
          className="relative w-full aspect-video overflow-hidden cursor-zoom-in"
          style={{ backgroundColor: 'var(--bg-surface-2)' }}
        >
          <img
            src={images[0]}
            alt={displayTitle}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgErrorMap((prev) => ({ ...prev, 0: true }))}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>
      )}

      {visibleImages.length >= 2 && (
        <div className="relative w-full pt-3">
          <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar px-3 pb-1">
            {images.map((src, idx) =>
              imgErrorMap[idx] ? null : (
                <button
                  key={`${idx}_${src.slice(0, 20)}`}
                  type="button"
                  onClick={(e) => handlePhotoClick(e, idx)}
                  className="relative h-40 w-[76%] shrink-0 snap-start overflow-hidden rounded-xl border cursor-zoom-in"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-2)',
                  }}
                >
                  <img
                    src={src}
                    alt={`${displayTitle} 圖片 ${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setImgErrorMap((prev) => ({ ...prev, [idx]: true }))}
                    className="h-full w-full object-cover"
                  />
                </button>
              )
            )}
          </div>
          <span className="pointer-events-none absolute bottom-3 right-5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm font-mono-num">
            {visibleImages.length} 張
          </span>
        </div>
      )}

      {/* Selection checkbox only in multi-select mode (placed top-right) */}
      {selectionMode && (
        <div
          className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border transition-colors"
          style={{
            backgroundColor: isSelected ? 'var(--accent-primary)' : 'rgba(13, 15, 18, 0.78)',
            borderColor: isSelected ? 'var(--accent-primary)' : 'rgba(255, 255, 255, 0.5)',
            color: isSelected ? 'var(--accent-primary-ink)' : 'transparent',
          }}
          aria-hidden="true"
        >
          <Check className="h-4 w-4 stroke-[2.75]" />
        </div>
      )}

      {/* Body: domain, title, description, personal note, collection pill, #tags, created time, reminder badge */}
      <div className="flex flex-1 flex-col gap-2 p-4 pb-3">
        {item.domain && (
          <p
            className={`truncate text-[12px] ${selectionMode && visibleImages.length === 0 ? 'pr-9' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          >
            {item.domain}
          </p>
        )}

        <h3
          className={`text-[16px] font-semibold leading-snug line-clamp-2 ${
            selectionMode && visibleImages.length === 0 && !item.domain ? 'pr-9' : ''
          }`}
          style={{ color: 'var(--text-primary)' }}
        >
          {displayTitle}
        </h3>

        {showDescription && (
          <p
            className="text-[14px] leading-relaxed line-clamp-2 whitespace-pre-line"
            style={{ color: 'var(--text-secondary)' }}
          >
            {item.description}
          </p>
        )}

        {showNote && (
          <p
            className="rounded-xl px-3 py-2 text-[13px] leading-relaxed line-clamp-3 whitespace-pre-line"
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
            }}
          >
            {item.note}
          </p>
        )}

        {/* Collection pill, #tags, created time, reminder badge */}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-1.5 text-[12px]">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium max-w-[140px]"
            style={{
              backgroundColor: collection ? `${collection.color}22` : 'var(--bg-surface-2)',
              color: collection ? collection.color : 'var(--text-secondary)',
            }}
          >
            {collection && (
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: collection.color }}
              />
            )}
            <span className="truncate">{collection ? collection.name : '未分類暫存'}</span>
          </span>

          {tags.length > 0 && (
            <span
              className="truncate max-w-[190px]"
              style={{ color: 'var(--accent-secondary)' }}
            >
              {tags.slice(0, 3).map((t) => `#${t.name}`).join(' ')}
              {tags.length > 3 ? ` +${tags.length - 3}` : ''}
            </span>
          )}

          {item.isArchived && (
            <span style={{ color: 'var(--text-muted)' }}>· 已歸檔</span>
          )}

          <span className="font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
            {formatRelativeTime(item.createdAt)}
          </span>

          {reminderInfo && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium font-mono-num shrink-0"
              style={{
                backgroundColor: reminderInfo.isDue
                  ? 'var(--accent-primary-soft)'
                  : 'var(--accent-secondary-soft)',
                color: reminderInfo.isDue
                  ? 'var(--accent-primary)'
                  : 'var(--accent-secondary)',
              }}
            >
              <Bell className="h-3 w-3" aria-hidden="true" />
              <span>{reminderInfo.isDue ? `已到期 ${reminderInfo.label}` : reminderInfo.label}</span>
            </span>
          )}
        </div>
      </div>

      {/* Bottom Action Bar: 開連結、複製、分享、歸檔、刪除、編輯 */}
      {!selectionMode && (
        <div
          className="grid grid-cols-6 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {isSafeHttpUrl(item.url) ? (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="開連結"
              title="開連結"
              className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ExternalLink className="h-[16px] w-[16px]" aria-hidden="true" />
            </a>
          ) : (
            <span
              aria-disabled="true"
              title="無連結"
              className="flex min-h-[42px] items-center justify-center opacity-25"
              style={{ color: 'var(--text-muted)' }}
            >
              <ExternalLink className="h-[16px] w-[16px]" aria-hidden="true" />
            </span>
          )}

          <button
            type="button"
            onClick={() => onCopy(item)}
            aria-label="複製"
            title="複製"
            className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Copy className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onShare(item)}
            aria-label="分享"
            title="分享"
            className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-white/5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Share2 className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onToggleArchive(item)}
            aria-label={item.isArchived ? '取消歸檔' : '歸檔'}
            title={item.isArchived ? '取消歸檔' : '歸檔'}
            className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-white/5"
            style={{ color: item.isArchived ? 'var(--accent-secondary)' : 'var(--text-secondary)' }}
          >
            {item.isArchived ? (
              <ArchiveRestore className="h-[16px] w-[16px]" aria-hidden="true" />
            ) : (
              <Archive className="h-[16px] w-[16px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label="刪除"
            title="刪除"
            className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-red-500/10 hover:text-red-400"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Trash2 className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label="編輯"
            title="編輯"
            className="flex min-h-[42px] items-center justify-center transition-colors hover:bg-white/5"
            style={{ color: 'var(--accent-primary)' }}
          >
            <Pencil className="h-[16px] w-[16px]" aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  );
};
