import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownUp,
  CheckSquare,
  FolderInput,
  Plus,
  Search,
  Shuffle,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { FilterState, HoldOnCollection, HoldOnItem, HoldOnTag } from '../types';
import { FilterSheet } from './FilterSheet';
import { ItemCard } from './ItemCard';

interface HomeViewProps {
  items: HoldOnItem[];
  filteredItems: HoldOnItem[];
  collections: HoldOnCollection[];
  tags: HoldOnTag[];
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
  onOpenAdd: () => void;
  onRandomPick: () => void;
  onOpenDetail: (item: HoldOnItem) => void;
  onOpenPhoto: (item: HoldOnItem, index: number) => void;
  onCopyItem: (item: HoldOnItem) => void;
  onShareItem: (item: HoldOnItem) => void;
  onToggleArchiveItem: (item: HoldOnItem) => void;
  onDeleteItem: (item: HoldOnItem) => void;
  onEditItem: (item: HoldOnItem) => void;
  onBatchMove: (ids: string[]) => void;
  onBatchTags: (ids: string[]) => void;
  onBatchArchive: (ids: string[], archive: boolean) => void;
  onBatchDelete: (ids: string[]) => void;
  batchResetKey?: number;
}

export const HomeView: React.FC<HomeViewProps> = ({
  items,
  filteredItems,
  collections,
  tags,
  filters,
  onFiltersChange,
  onOpenAdd,
  onRandomPick,
  onOpenDetail,
  onOpenPhoto,
  onCopyItem,
  onShareItem,
  onToggleArchiveItem,
  onDeleteItem,
  onEditItem,
  onBatchMove,
  onBatchTags,
  onBatchArchive,
  onBatchDelete,
  batchResetKey = 0,
}) => {
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (batchResetKey > 0) {
      setSelectionMode(false);
      setSelectedIds([]);
    }
  }, [batchResetKey]);

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections]
  );
  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  const advancedFilterCount =
    (filters.platform ? 1 : 0) +
    (filters.collectionId !== null ? 1 : 0) +
    filters.tagIds.length;

  // Removable horizontal chips placed directly under the search bar
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (filters.query.trim()) {
      chips.push({
        key: 'q',
        label: `關鍵字：${filters.query.trim()}`,
        onRemove: () => onFiltersChange({ ...filters, query: '' }),
      });
    }
    if (filters.status === 'archived') {
      chips.push({
        key: 'status',
        label: '已歸檔',
        onRemove: () => onFiltersChange({ ...filters, status: 'all' }),
      });
    }
    if (filters.platform) {
      chips.push({
        key: `plat_${filters.platform}`,
        label: `來源：${filters.platform}`,
        onRemove: () => onFiltersChange({ ...filters, platform: null }),
      });
    }
    if (filters.collectionId === 'uncategorized') {
      chips.push({
        key: 'col_uncat',
        label: '收藏夾：未分類',
        onRemove: () => onFiltersChange({ ...filters, collectionId: null }),
      });
    } else if (filters.collectionId) {
      const col = collectionMap.get(filters.collectionId);
      if (col) {
        chips.push({
          key: `col_${col.id}`,
          label: `收藏夾：${col.name}`,
          onRemove: () => onFiltersChange({ ...filters, collectionId: null }),
        });
      }
    }
    for (const tagId of filters.tagIds) {
      const tag = tagMap.get(tagId);
      if (tag) {
        chips.push({
          key: `tag_${tagId}`,
          label: `#${tag.name}`,
          onRemove: () =>
            onFiltersChange({
              ...filters,
              tagIds: filters.tagIds.filter((id) => id !== tagId),
            }),
        });
      }
    }
    return chips;
  }, [filters, collectionMap, tagMap, onFiltersChange]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleLongPressSelect = (id: string) => {
    setSelectionMode(true);
    setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const toggleSelectAll = () => {
    const visibleIds = filteredItems.map((i) => i.id);
    if (selectedIds.length === visibleIds.length && visibleIds.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const allSelectedAreArchived = useMemo(() => {
    if (selectedIds.length === 0) return false;
    return selectedIds.every((id) => items.find((it) => it.id === id)?.isArchived);
  }, [selectedIds, items]);

  const clearAllFilters = () => {
    onFiltersChange({
      ...filters,
      query: '',
      status: 'all',
      platform: null,
      collectionId: null,
      tagIds: [],
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-tabbar sm:px-6 lg:px-8">
      {/* Simplified Header: ONLY 「先放這」 title, saved count, and 「隨機抽一則」 button */}
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1
            className="text-[28px] font-bold tracking-tight leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            先放這
          </h1>
          <p className="mt-1.5 text-[13px]" style={{ color: 'var(--text-muted)' }}>
            已存 <span className="font-mono-num">{items.length}</span> 則
            {filteredItems.length !== items.length && (
              <>
                {' '}· 顯示 <span className="font-mono-num">{filteredItems.length}</span> 則
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onRandomPick}
          disabled={items.length === 0}
          className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl border px-4 text-[14px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98] disabled:opacity-40"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Shuffle className="h-[16px] w-[16px]" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          <span>隨機抽一則</span>
        </button>
      </header>

      {/* Search bar */}
      <div className="relative mb-2.5">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <input
          type="search"
          value={filters.query}
          onChange={(e) => onFiltersChange({ ...filters, query: e.target.value })}
          placeholder="搜尋標題、網址、內文、筆記、OCR、收藏夾、標籤"
          aria-label="搜尋收藏"
          className="h-[46px] w-full rounded-2xl border pl-10 pr-10 text-[15px] outline-none transition-colors focus:ring-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        />
        {filters.query && (
          <button
            type="button"
            onClick={() => onFiltersChange({ ...filters, query: '' })}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full"
            style={{ color: 'var(--text-muted)' }}
            aria-label="清除搜尋"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Horizontal removable active filter chips directly below search bar */}
      {activeChips.length > 0 && (
        <div className="mb-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border pl-3 pr-2 text-[12px] font-medium whitespace-nowrap transition-opacity hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
              aria-label={`取消篩選條件 ${chip.label}`}
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </button>
          ))}
          {activeChips.length >= 2 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[34px] shrink-0 px-2 text-[12px] font-medium whitespace-nowrap"
              style={{ color: 'var(--accent-primary)' }}
            >
              清除全部
            </button>
          )}
        </div>
      )}

      {/* Toolbar: 全部／已歸檔, 最新／最舊, 篩選, 多選 */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <div
          className="inline-flex shrink-0 items-center rounded-xl border p-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {(['all', 'archived'] as const).map((st) => {
            const active = filters.status === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => onFiltersChange({ ...filters, status: st })}
                className="min-h-[36px] rounded-[10px] px-3 text-[13px] font-medium whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-surface-2)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {st === 'all' ? '全部' : '已歸檔'}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            onFiltersChange({
              ...filters,
              sort: filters.sort === 'newest' ? 'oldest' : 'newest',
            })
          }
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <ArrowDownUp className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} aria-hidden="true" />
          <span>{filters.sort === 'newest' ? '最新' : '最舊'}</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap"
          style={{
            backgroundColor: advancedFilterCount > 0 ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
            borderColor: advancedFilterCount > 0 ? 'var(--accent-primary)' : 'var(--border-subtle)',
            color: advancedFilterCount > 0 ? 'var(--accent-primary)' : 'var(--text-primary)',
          }}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>篩選</span>
          {advancedFilterCount > 0 && (
            <span className="font-mono-num text-[12px] font-semibold">
              {advancedFilterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
          className="ml-auto inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap"
          style={{
            backgroundColor: selectionMode ? 'var(--accent-secondary-soft)' : 'var(--bg-surface)',
            borderColor: selectionMode ? 'var(--accent-secondary)' : 'var(--border-subtle)',
            color: selectionMode ? 'var(--accent-secondary)' : 'var(--text-secondary)',
          }}
        >
          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{selectionMode ? '完成' : '多選'}</span>
        </button>
      </div>

      {/* Multi-select hint bar */}
      {selectionMode && (
        <div
          className="mb-4 flex items-center justify-between rounded-2xl border px-4 py-2.5 text-[13px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent-primary)',
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>
            已選取 <span className="font-mono-num font-semibold">{selectedIds.length}</span> 則
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="font-medium"
              style={{ color: 'var(--accent-primary)' }}
            >
              {selectedIds.length === filteredItems.length && filteredItems.length > 0
                ? '取消全選'
                : '全選'}
            </button>
            <button
              type="button"
              onClick={exitSelectionMode}
              className="font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Card Grid or Empty State */}
      {filteredItems.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-3xl border px-6 py-16 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <p className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {items.length === 0 ? '還沒有任何收藏' : '找不到符合條件的收藏'}
          </p>
          <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {items.length === 0
              ? '點右下角「＋」按鈕，貼上網址、文字筆記或多張照片開始收集。'
              : '試著放寬標籤交集條件，或清除目前搜尋與篩選。'}
          </p>
          <div className="mt-5 flex items-center gap-2.5">
            {items.length === 0 ? (
              <button
                type="button"
                onClick={onOpenAdd}
                className="min-h-[44px] rounded-xl px-5 text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                新增第一則收藏
              </button>
            ) : (
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-h-[44px] rounded-xl border px-5 text-[14px] font-medium"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                清除篩選
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              collection={item.collectionId ? collectionMap.get(item.collectionId) : undefined}
              tags={item.tagIds.map((id) => tagMap.get(id)).filter((t): t is HoldOnTag => Boolean(t))}
              selectionMode={selectionMode}
              isSelected={selectedIds.includes(item.id)}
              onSelectToggle={toggleSelect}
              onLongPressSelect={handleLongPressSelect}
              onOpenDetail={onOpenDetail}
              onOpenPhoto={onOpenPhoto}
              onCopy={onCopyItem}
              onShare={onShareItem}
              onToggleArchive={onToggleArchiveItem}
              onDelete={onDeleteItem}
              onEdit={onEditItem}
            />
          ))}
        </div>
      )}

      {/* Floating Add Button (thumb-zone) when NOT in multi-select mode */}
      {!selectionMode && (
        <button
          type="button"
          onClick={onOpenAdd}
          aria-label="新增收藏"
          title="新增收藏"
          className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full shadow-2xl transition-transform active:scale-95 sm:right-6"
          style={{
            bottom: 'calc(var(--safe-bottom) + 4.75rem)',
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-primary-ink)',
          }}
        >
          <Plus className="h-6 w-6 stroke-[2.6]" aria-hidden="true" />
        </button>
      )}

      {/* Batch Action Bar */}
      {selectionMode && selectedIds.length > 0 && (
        <div
          className="fixed left-3 right-3 z-40 mx-auto max-w-xl rounded-2xl border p-2 shadow-2xl backdrop-blur-xl animate-sheet-up"
          style={{
            bottom: 'calc(var(--safe-bottom) + 4.75rem)',
            backgroundColor: 'rgba(21, 24, 29, 0.94)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => onBatchMove(selectedIds)}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
            >
              <FolderInput className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>移動收藏夾</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBatchArchive(selectedIds, !allSelectedAreArchived);
                exitSelectionMode();
              }}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
            >
              {allSelectedAreArchived ? (
                <>
                  <ArchiveRestore className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>取消歸檔</span>
                </>
              ) : (
                <>
                  <Archive className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>歸檔</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onBatchTags(selectedIds)}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition-colors hover:bg-white/5"
              style={{ color: 'var(--text-primary)' }}
            >
              <Tag className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>增刪標籤</span>
            </button>
            <button
              type="button"
              onClick={() => onBatchDelete(selectedIds)}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium text-red-400 transition-colors hover:bg-red-500/10"
            >
              <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>刪除</span>
            </button>
          </div>
        </div>
      )}

      {/* Advanced Filter Bottom Sheet */}
      <FilterSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        items={items}
        filters={filters}
        onApply={onFiltersChange}
        collections={collections}
        tags={tags}
      />
    </div>
  );
};
