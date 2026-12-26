import React from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { getItemImages, isSafeHttpUrl } from '../utils/image';
import { formatDateShort, formatReminderLabel } from '../utils/url';

interface ItemDetailModalProps {
  item: HoldOnItem | null;
  collection?: HoldOnCollection;
  tags: HoldOnTag[];
  headerLabel?: string;
  onClose: () => void;
  onEdit: (item: HoldOnItem) => void;
  onToggleArchive: (item: HoldOnItem) => void;
  onDelete: (item: HoldOnItem) => void;
  onOpenPhoto: (item: HoldOnItem, index: number) => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  collection,
  tags,
  headerLabel,
  onClose,
  onEdit,
  onToggleArchive,
  onDelete,
  onOpenPhoto,
}) => {
  if (!item) return null;

  const images = getItemImages(item);
  const reminderInfo = item.reminderAt ? formatReminderLabel(item.reminderAt) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="收藏詳情"
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl border sm:rounded-3xl animate-sheet-up overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            {headerLabel || (collection ? collection.name : '未分類暫存')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="關閉"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {images.length > 0 && (
            <div className={images.length === 1 ? 'w-full' : 'flex gap-2.5 overflow-x-auto no-scrollbar pb-1'}>
              {images.map((src, idx) => (
                <button
                  key={`${idx}_${src.slice(0, 20)}`}
                  type="button"
                  onClick={() => onOpenPhoto(item, idx)}
                  className={`relative overflow-hidden rounded-2xl border cursor-zoom-in shrink-0 ${
                    images.length === 1 ? 'w-full aspect-[16/10]' : 'h-48 w-64'
                  }`}
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-2)' }}
                >
                  <img
                    src={src}
                    alt={`${item.title} 圖片 ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <h2 className="text-[20px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {item.title || item.url || '未命名收藏'}
          </h2>

          {/* Meta line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <span>{collection ? collection.name : '未分類暫存'}</span>
            {item.domain && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.domain}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{formatDateShort(item.createdAt)}</span>
            {item.isArchived && (
              <>
                <span aria-hidden="true">·</span>
                <span style={{ color: 'var(--accent-secondary)' }}>已歸檔</span>
              </>
            )}
          </div>

          {reminderInfo && (
            <div
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium font-mono-num"
              style={{
                backgroundColor: reminderInfo.isDue
                  ? 'var(--accent-primary-soft)'
                  : 'var(--accent-secondary-soft)',
                color: reminderInfo.isDue
                  ? 'var(--accent-primary)'
                  : 'var(--accent-secondary)',
              }}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>{reminderInfo.isDue ? `提醒已到期：${reminderInfo.label}` : `提醒時間：${reminderInfo.label}`}</span>
            </div>
          )}

          {isSafeHttpUrl(item.url) && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-[14px] font-medium transition-opacity hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent-primary)',
              }}
            >
              <span className="truncate">{item.url}</span>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          )}

          {item.note && (
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                個人筆記
              </h3>
              <p
                className="rounded-2xl p-4 text-[14px] leading-relaxed whitespace-pre-line"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {item.note}
              </p>
            </div>
          )}

          {item.description && (
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                內文摘要
              </h3>
              <p
                className="text-[14px] leading-relaxed whitespace-pre-line"
                style={{ color: 'var(--text-secondary)' }}
              >
                {item.description}
              </p>
            </div>
          )}

          {item.ocrText && (
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                OCR 辨識文字
              </h3>
              <p
                className="rounded-xl border p-3 text-[13px] leading-relaxed whitespace-pre-line"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {item.ocrText}
              </p>
            </div>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {tags.map((t) => (
                <span
                  key={t.id}
                  className="text-[13px]"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  #{t.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div
          className="grid grid-cols-3 gap-2 border-t px-4 py-3 pb-safe"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl text-[14px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>編輯</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleArchive(item)}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border text-[14px] font-medium"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {item.isArchived ? (
              <>
                <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                <span>取消歸檔</span>
              </>
            ) : (
              <>
                <Archive className="h-4 w-4" aria-hidden="true" />
                <span>歸檔</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onDelete(item)}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border text-[14px] font-medium text-red-400"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>刪除</span>
          </button>
        </div>
      </div>
    </div>
  );
};
