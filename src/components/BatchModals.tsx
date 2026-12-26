import React, { useState } from 'react';
import { Folder, Plus, X } from 'lucide-react';
import { HoldOnCollection, HoldOnTag } from '../types';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = '確認',
  cancelLabel = '取消',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div
        className="w-full max-w-sm rounded-3xl border p-6 shadow-2xl animate-sheet-up"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-title" className="text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {description}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-2xl border text-[14px] font-medium"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[46px] rounded-2xl text-[14px] font-semibold"
            style={{
              backgroundColor: danger ? '#DC4A4A' : 'var(--accent-primary)',
              color: danger ? '#FFFFFF' : 'var(--accent-primary-ink)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface BatchMoveModalProps {
  open: boolean;
  count: number;
  collections: HoldOnCollection[];
  onClose: () => void;
  onConfirm: (collectionId: string | null) => void;
}

export const BatchMoveModal: React.FC<BatchMoveModalProps> = ({
  open,
  count,
  collections,
  onClose,
  onConfirm,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border pb-safe sm:rounded-3xl animate-sheet-up overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h3 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            移動 {count} 則收藏至
          </h3>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full" style={{ color: 'var(--text-secondary)' }}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[60dvh] divide-y overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => onConfirm(null)}
            className="flex min-h-[56px] w-full items-center gap-3 px-5 text-left transition-colors hover:bg-white/5"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--text-secondary)' }}>
              <Folder className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-medium">未分類暫存</span>
          </button>
          {collections.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => onConfirm(col.id)}
              className="flex min-h-[56px] w-full items-center gap-3 px-5 text-left transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)', borderTopColor: 'var(--border-subtle)' }}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${col.color}26` }}
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: col.color }} />
              </span>
              <span className="text-[15px] font-medium">{col.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface BatchTagsModalProps {
  open: boolean;
  count: number;
  tags: HoldOnTag[];
  onClose: () => void;
  onCreateTag: (name: string) => HoldOnTag;
  onConfirm: (tagIds: string[], mode: 'add' | 'remove') => void;
}

export const BatchTagsModal: React.FC<BatchTagsModalProps> = ({
  open,
  count,
  tags,
  onClose,
  onCreateTag,
  onConfirm,
}) => {
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [picked, setPicked] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');

  if (!open) return null;

  const toggle = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAddNew = () => {
    const trimmed = newTagInput.trim().replace(/^#/, '');
    if (!trimmed) return;
    const tag = onCreateTag(trimmed);
    setPicked((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
    setNewTagInput('');
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-3xl border pb-safe sm:rounded-3xl animate-sheet-up overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h3 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            批次調整 {count} 則標籤
          </h3>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full" style={{ color: 'var(--text-secondary)' }}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl p-1" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <button
              type="button"
              onClick={() => setMode('add')}
              className="min-h-[38px] rounded-lg text-[13px] font-semibold transition-colors"
              style={{
                backgroundColor: mode === 'add' ? 'var(--accent-primary)' : 'transparent',
                color: mode === 'add' ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
              }}
            >
              加入標籤
            </button>
            <button
              type="button"
              onClick={() => setMode('remove')}
              className="min-h-[38px] rounded-lg text-[13px] font-semibold transition-colors"
              style={{
                backgroundColor: mode === 'remove' ? '#DC4A4A' : 'transparent',
                color: mode === 'remove' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              移除標籤
            </button>
          </div>

          {mode === 'add' && (
            <div className="flex gap-2">
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddNew();
                  }
                }}
                placeholder="新增標籤名稱"
                className="h-[42px] flex-1 rounded-xl border px-3.5 text-[14px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={handleAddNew}
                className="flex h-[42px] items-center gap-1 rounded-xl px-3.5 text-[13px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  color: 'var(--text-primary)',
                }}
              >
                <Plus className="h-4 w-4" />
                建立
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {tags.length === 0 ? (
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                尚無標籤
              </p>
            ) : (
              tags.map((tag) => {
                const active = picked.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggle(tag.id)}
                    className="min-h-[38px] rounded-xl border px-3 text-[13px] font-medium transition-colors"
                    style={{
                      backgroundColor: active
                        ? mode === 'add'
                          ? 'var(--accent-secondary)'
                          : '#DC4A4A'
                        : 'var(--bg-surface)',
                      borderColor: active
                        ? mode === 'add'
                          ? 'var(--accent-secondary)'
                          : '#DC4A4A'
                        : 'var(--border-subtle)',
                      color: active
                        ? mode === 'add'
                          ? 'var(--accent-secondary-ink)'
                          : '#FFFFFF'
                        : 'var(--text-primary)',
                    }}
                  >
                    #{tag.name}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="border-t px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => {
              onConfirm(picked, mode);
              setPicked([]);
            }}
            className="min-h-[46px] w-full rounded-2xl text-[15px] font-semibold disabled:opacity-40"
            style={{
              backgroundColor: mode === 'add' ? 'var(--accent-primary)' : '#DC4A4A',
              color: mode === 'add' ? 'var(--accent-primary-ink)' : '#FFFFFF',
            }}
          >
            {mode === 'add' ? '加入已選標籤' : '移除已選標籤'}（{picked.length}）
          </button>
        </div>
      </div>
    </div>
  );
};
