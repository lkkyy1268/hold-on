import React, { useMemo, useState } from 'react';
import { Folder, Inbox, Pencil, Plus, Trash2, X } from 'lucide-react';
import { HoldOnCollection, HoldOnItem } from '../types';
import { createId } from '../db/storage';
import { ConfirmDialog } from './BatchModals';

interface CollectionsViewProps {
  collections: HoldOnCollection[];
  items: HoldOnItem[];
  onSelectCollection: (collectionId: string | 'uncategorized') => void;
  onCreateCollection: (col: HoldOnCollection) => void;
  onUpdateCollection: (col: HoldOnCollection) => void;
  onDeleteCollection: (collectionId: string) => void;
}

const COLLECTION_COLORS = [
  '#E6A95C',
  '#6EB5A6',
  '#7FA8D1',
  '#C98A9E',
  '#A594E6',
  '#E07A6B',
  '#88B88A',
  '#B5B26E',
];

export const CollectionsView: React.FC<CollectionsViewProps> = ({
  collections,
  items,
  onSelectCollection,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HoldOnCollection | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLLECTION_COLORS[0]);
  const [deleteTarget, setDeleteTarget] = useState<HoldOnCollection | null>(null);

  const { counts, uncategorizedCount } = useMemo(() => {
    const validIds = new Set(collections.map((c) => c.id));
    const map: Record<string, number> = {};
    let uncat = 0;
    for (const item of items) {
      if (item.collectionId && validIds.has(item.collectionId)) {
        map[item.collectionId] = (map[item.collectionId] || 0) + 1;
      } else {
        uncat += 1;
      }
    }
    return { counts: map, uncategorizedCount: uncat };
  }, [collections, items]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setColor(COLLECTION_COLORS[collections.length % COLLECTION_COLORS.length]);
    setFormOpen(true);
  };

  const openEdit = (col: HoldOnCollection) => {
    setEditing(col);
    setName(col.name);
    setColor(col.color);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const now = Date.now();
    if (editing) {
      onUpdateCollection({
        ...editing,
        name: clean,
        color,
        updatedAt: now,
      });
    } else {
      onCreateCollection({
        id: createId('col'),
        name: clean,
        color,
        createdAt: now,
        updatedAt: now,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-tabbar sm:px-6 lg:px-8">
      {/* Header — strictly NO tag management section here */}
      <header className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
            收藏夾
          </h1>
          <p className="mt-1.5 text-[13px]" style={{ color: 'var(--text-muted)' }}>
            共 <span className="font-mono-num">{collections.length}</span> 個自訂收藏夾
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-[14px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-primary-ink)',
          }}
        >
          <Plus className="h-[18px] w-[18px] stroke-[2.5]" aria-hidden="true" />
          <span>新增收藏夾</span>
        </button>
      </header>

      {/* 2-column Grid of Collections + Uncategorized Inbox */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
        {/* Built-in Uncategorized Inbox Card */}
        <button
          type="button"
          onClick={() => onSelectCollection('uncategorized')}
          className="group flex min-h-[148px] flex-col justify-between rounded-2xl border p-4 text-left transition-transform duration-150 active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-start justify-between">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                color: 'var(--text-secondary)',
              }}
            >
              <Inbox className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4">
            <h2 className="text-[16px] font-semibold leading-snug line-clamp-1" style={{ color: 'var(--text-primary)' }}>
              未分類暫存
            </h2>
            <p className="mt-1 text-[13px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
              {uncategorizedCount} 則
            </p>
          </div>
        </button>

        {/* Custom Collection Cards */}
        {collections.map((col) => {
          const count = counts[col.id] || 0;
          return (
            <div
              key={col.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCollection(col.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectCollection(col.id);
                }
              }}
              className="group flex min-h-[148px] cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-transform duration-150 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-xl shrink-0"
                  style={{
                    backgroundColor: `${col.color}24`,
                    color: col.color,
                  }}
                >
                  <Folder className="h-5 w-5" aria-hidden="true" />
                </span>

                <div className="flex items-center -mr-1.5 -mt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEdit(col);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/10"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label={`編輯 ${col.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(col);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-red-500/15 hover:text-red-400"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label={`刪除 ${col.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <h2 className="text-[16px] font-semibold leading-snug line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                  {col.name}
                </h2>
                <p className="mt-1 text-[13px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {count} 則
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Collection Sheet */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setFormOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl border pb-safe sm:rounded-3xl animate-sheet-up overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h3 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {editing ? '編輯收藏夾' : '新增收藏夾'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full"
                style={{ color: 'var(--text-secondary)' }}
                aria-label="關閉"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 px-5 py-5">
              <div className="space-y-1.5">
                <label htmlFor="col-name" className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  收藏夾名稱
                </label>
                <input
                  id="col-name"
                  type="text"
                  autoFocus
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：口袋名單、設計參考"
                  className="h-[46px] w-full rounded-xl border px-3.5 text-[15px] outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="space-y-2">
                <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  代表色
                </span>
                <div className="flex flex-wrap gap-3">
                  {COLLECTION_COLORS.map((hex) => {
                    const active = color.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColor(hex)}
                        className="flex h-10 w-10 items-center justify-center rounded-full transition-transform active:scale-95"
                        style={{
                          backgroundColor: hex,
                          boxShadow: active ? '0 0 0 2px var(--bg-sheet), 0 0 0 4px var(--text-primary)' : 'none',
                        }}
                        aria-label={`選擇顏色 ${hex}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="border-t px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="submit"
                className="min-h-[48px] w-full rounded-2xl text-[15px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                {editing ? '儲存變更' : '建立收藏夾'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Collection */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`刪除「${deleteTarget?.name || ''}」？`}
        description="裡面的收藏不會被刪除，會自動移回「未分類暫存」。"
        confirmLabel="刪除收藏夾"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteCollection(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
