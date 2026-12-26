import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { FilterState, HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { FILTER_PLATFORM_OPTIONS, getFilterPlatformBucket } from '../utils/url';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  items: HoldOnItem[];
  filters: FilterState;
  onApply: (next: FilterState) => void;
  collections: HoldOnCollection[];
  tags: HoldOnTag[];
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  open,
  onClose,
  items,
  filters,
  onApply,
  collections,
  tags,
}) => {
  const [draft, setDraft] = useState<FilterState>(filters);

  useEffect(() => {
    if (open) {
      setDraft(filters);
    }
  }, [open, filters]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );
  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  const { platformCounts, collectionCounts, uncategorizedCount, tagCounts, previewCount } =
    useMemo(() => {
      const pCounts: Record<string, number> = {};
      const cCounts: Record<string, number> = {};
      const tCounts: Record<string, number> = {};
      let uncat = 0;

      const scoped = items.filter((item) =>
        draft.status === 'archived' ? item.isArchived : true
      );

      for (const item of scoped) {
        const bucket = getFilterPlatformBucket(item);
        pCounts[bucket] = (pCounts[bucket] || 0) + 1;
        if (item.collectionId && collectionMap.has(item.collectionId)) {
          cCounts[item.collectionId] = (cCounts[item.collectionId] || 0) + 1;
        } else {
          uncat += 1;
        }
        for (const tid of item.tagIds) {
          tCounts[tid] = (tCounts[tid] || 0) + 1;
        }
      }

      const q = draft.query.trim().toLowerCase();
      const matched = scoped.filter((item) => {
        if (draft.platform && getFilterPlatformBucket(item) !== draft.platform) return false;
        if (draft.collectionId === 'uncategorized') {
          if (item.collectionId && collectionMap.has(item.collectionId)) return false;
        } else if (draft.collectionId) {
          if (item.collectionId !== draft.collectionId) return false;
        }
        if (draft.tagIds.length > 0) {
          const hasAll = draft.tagIds.every((tid) => item.tagIds.includes(tid));
          if (!hasAll) return false;
        }
        if (q) {
          const tagNames = item.tagIds.map((id) => tagMap.get(id)?.name || '').join(' ');
          const colName = item.collectionId
            ? collectionMap.get(item.collectionId)?.name || '未分類暫存'
            : '未分類暫存';
          const hay = [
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
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      return {
        platformCounts: pCounts,
        collectionCounts: cCounts,
        uncategorizedCount: uncat,
        tagCounts: tCounts,
        previewCount: matched.length,
      };
    }, [items, draft, collectionMap, tagMap]);

  if (!open) return null;

  const toggleTag = (tagId: string) => {
    setDraft((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(tagId)
        ? prev.tagIds.filter((id) => id !== tagId)
        : [...prev.tagIds, tagId],
    }));
  };

  const clearAdvanced = () => {
    setDraft((prev) => ({
      ...prev,
      platform: null,
      collectionId: null,
      tagIds: [],
    }));
  };

  const hasAdvanced =
    draft.platform !== null ||
    draft.collectionId !== null ||
    draft.tagIds.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="進階篩選"
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border sm:rounded-3xl animate-sheet-up overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-sheet)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            進階篩選
          </h2>
          <div className="flex items-center gap-1">
            {hasAdvanced && (
              <button
                type="button"
                onClick={clearAdvanced}
                className="min-h-[40px] rounded-xl px-3 text-[13px] font-medium whitespace-nowrap"
                style={{ color: 'var(--accent-primary)' }}
              >
                重設
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-full"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Sections */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Platform (Single Select — exact 5 options) */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                來源平台
              </h3>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                單選
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, platform: null }))}
                className="min-h-[40px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: draft.platform === null ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  borderColor: draft.platform === null ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: draft.platform === null ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                }}
              >
                全部平台
              </button>
              {FILTER_PLATFORM_OPTIONS.map((name) => {
                const active = draft.platform === name;
                const count = platformCounts[name] || 0;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        platform: active ? null : name,
                      }))
                    }
                    className="min-h-[40px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                    }}
                  >
                    {name}
                    <span className="ml-1.5 font-mono-num text-[11px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Collection (Single Select including 未分類) */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                收藏夾
              </h3>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                單選
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, collectionId: null }))}
                className="min-h-[40px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: draft.collectionId === null ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  borderColor: draft.collectionId === null ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: draft.collectionId === null ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                }}
              >
                全部收藏夾
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    collectionId: prev.collectionId === 'uncategorized' ? null : 'uncategorized',
                  }))
                }
                className="min-h-[40px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                style={{
                  backgroundColor:
                    draft.collectionId === 'uncategorized' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  borderColor:
                    draft.collectionId === 'uncategorized' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color:
                    draft.collectionId === 'uncategorized' ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                }}
              >
                未分類
                <span className="ml-1.5 font-mono-num text-[11px] opacity-75">{uncategorizedCount}</span>
              </button>
              {collections.map((col) => {
                const active = draft.collectionId === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        collectionId: active ? null : col.id,
                      }))
                    }
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: active ? 'var(--accent-primary-ink)' : col.color }}
                    />
                    <span>{col.name}</span>
                    <span className="font-mono-num text-[11px] opacity-75">
                      {collectionCounts[col.id] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tags (Multi-Select AND intersection) */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                標籤
              </h3>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                複選 AND 交集（需同時符合）
              </span>
            </div>
            {tags.length === 0 ? (
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                目前尚未建立任何標籤
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const active = draft.tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className="min-h-[40px] rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-secondary)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent-secondary)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-secondary-ink)' : 'var(--text-primary)',
                      }}
                    >
                      #{tag.name}
                      <span className="ml-1.5 font-mono-num text-[11px] opacity-75">
                        {tagCounts[tag.id] || 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer with live preview count */}
        <div
          className="border-t px-5 py-4 pb-safe"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex min-h-[48px] w-full items-center justify-center rounded-2xl text-[15px] font-semibold transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            套用篩選（符合 <span className="mx-1 font-mono-num">{previewCount}</span> 筆）
          </button>
        </div>
      </div>
    </div>
  );
};
