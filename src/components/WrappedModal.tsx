import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Share2, X } from 'lucide-react';
import { HoldOnItem, HoldOnTag } from '../types';
import { getItemImages } from '../utils/image';
import { getFilterPlatformBucket } from '../utils/url';

interface WrappedModalProps {
  open: boolean;
  items: HoldOnItem[];
  tags: HoldOnTag[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function resolvePersona(total: number, orgRate: number, photoCount: number): { title: string; subtitle: string } {
  if (orgRate >= 80 && total >= 5) {
    return { title: '秩序策展大師', subtitle: '每則靈感幾乎都有歸屬，你的收藏庫井井有條。' };
  }
  if (total > 0 && photoCount / total >= 0.5) {
    return { title: '視覺系靈感獵人', subtitle: '習慣用畫面記錄生活，相簿藏著半個腦袋。' };
  }
  if (total >= 30) {
    return { title: '深夜數位檔案家', subtitle: '任何值得重看的線索，都逃不過你的先放這清單。' };
  }
  if (total >= 10) {
    return { title: '靈感拾荒者', subtitle: '穩穩累積有價值的碎片，隨時回來都能挖到寶。' };
  }
  return { title: '輕盈暫存旅人', subtitle: '精挑細選只留真正打動你的內容。' };
}

export const WrappedModal: React.FC<WrappedModalProps> = ({
  open,
  items,
  tags,
  onClose,
  onNotify,
}) => {
  const [slide, setSlide] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (open) setSlide(0);
  }, [open]);

  const stats = useMemo(() => {
    const yearItems = items.filter((it) => new Date(it.createdAt).getFullYear() === currentYear);
    const scope = yearItems.length > 0 ? yearItems : items;
    const isFallbackAll = yearItems.length === 0 && items.length > 0;
    const total = scope.length;

    const photoCount = scope.filter((it) => getItemImages(it).length > 0).length;
    const photoRate = total > 0 ? Math.round((photoCount / total) * 100) : 0;

    // Top 3 sources (using unified buckets)
    const platMap = new Map<string, number>();
    for (const it of scope) {
      const bucket = getFilterPlatformBucket(it);
      platMap.set(bucket, (platMap.get(bucket) || 0) + 1);
    }
    const topPlatforms = Array.from(platMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    // Top 3 tags
    const tagMap = new Map(tags.map((t) => [t.id, t.name]));
    const tagCountMap = new Map<string, number>();
    for (const it of scope) {
      for (const tid of it.tagIds) {
        const name = tagMap.get(tid);
        if (name) {
          tagCountMap.set(name, (tagCountMap.get(name) || 0) + 1);
        }
      }
    }
    const topTags = Array.from(tagCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const organizedCount = scope.filter((it) => Boolean(it.collectionId) || it.isArchived).length;
    const categorizedCount = scope.filter((it) => Boolean(it.collectionId)).length;
    const archivedCount = scope.filter((it) => it.isArchived).length;
    const orgRate = total > 0 ? Math.round((organizedCount / total) * 100) : 0;

    const persona = resolvePersona(total, orgRate, photoCount);

    return {
      total,
      isFallbackAll,
      photoCount,
      photoRate,
      topPlatforms,
      topTags,
      categorizedCount,
      archivedCount,
      orgRate,
      persona,
    };
  }, [items, tags, currentYear]);

  const totalSlides = 4;

  useEffect(() => {
    if (!open || stats.total === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(totalSlides - 1, s + 1));
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, stats.total]);

  if (!open) return null;

  // Friendly Empty State when 0 items exist
  if (stats.total === 0) {
    return (
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center bg-black/92 p-5 backdrop-blur-md animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-label="我的年度回顧"
      >
        <div
          className="flex w-full max-w-sm flex-col items-center rounded-3xl border p-7 text-center"
          style={{
            backgroundColor: 'var(--bg-sheet)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <p className="text-[13px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
            {currentYear} 年度回顧
          </p>
          <h2 className="mt-3 text-[22px] font-bold" style={{ color: 'var(--text-primary)' }}>
            還沒有足夠的統計資料
          </h2>
          <p className="mt-2.5 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            目前收藏庫是空的。先存下第一則連結、照片或文字靈感，回來這裡就能看到你的專屬年度成績單。
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 min-h-[46px] w-full rounded-2xl text-[14px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            先回去收集靈感
          </button>
        </div>
      </div>
    );
  }

  const handleShare = async () => {
    const platText =
      stats.topPlatforms.length > 0
        ? stats.topPlatforms.map((p, i) => `${i + 1}. ${p.name}（${p.count}）`).join(' / ')
        : '尚無資料';
    const tagText =
      stats.topTags.length > 0
        ? stats.topTags.map((t) => `#${t.name}（${t.count}）`).join(' ')
        : '尚無資料';

    const shareText = [
      `我的 ${currentYear}「先放這 HoldOn」年度回顧`,
      `稱號：${stats.persona.title}`,
      `總收藏：${stats.total} 則`,
      `含照片：${stats.photoCount} 則（${stats.photoRate}%）`,
      `整理率：${stats.orgRate}%（已分類 ${stats.categorizedCount} / 已歸檔 ${stats.archivedCount}）`,
      `最常來源：${platText}`,
      `最常用標籤：${tagText}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${currentYear} 先放這年度回顧`,
          text: shareText,
        });
        onNotify('已開啟分享面板');
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      onNotify('已複製文字成績單到剪貼簿');
    } catch {
      onNotify('複製失敗，請手動選取分享');
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (dx < -45) {
      setSlide((s) => Math.min(totalSlides - 1, s + 1));
    } else if (dx > 45) {
      setSlide((s) => Math.max(0, s - 1));
    }
  };

  const gradients = [
    'radial-gradient(120% 90% at 20% 10%, rgba(230,169,92,0.30) 0%, #0D0F12 62%)',
    'radial-gradient(120% 90% at 15% 85%, rgba(127,168,209,0.28) 0%, #0C1017 62%)',
    'radial-gradient(120% 90% at 80% 15%, rgba(110,181,166,0.28) 0%, #0D1211 65%)',
    'radial-gradient(120% 100% at 50% 10%, rgba(230,169,92,0.30) 0%, #0B0D10 70%)',
  ];

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringDash = ringCirc * (1 - stats.orgRate / 100);

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/95 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="我的年度回顧"
    >
      <div
        className="relative flex h-full w-full max-w-md flex-col overflow-hidden sm:h-[90dvh] sm:max-h-[760px] sm:rounded-[32px] sm:border sm:border-white/10"
        style={{ background: gradients[slide] }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top 4-segment progress bars & Close */}
        <div className="px-4 pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 1rem)' }}>
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: totalSlides }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlide(idx)}
                className="h-1 rounded-full overflow-hidden bg-white/20"
                aria-label={`跳至第 ${idx + 1} 頁`}
              >
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: idx <= slide ? '100%' : '0%' }}
                />
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <span className="text-[13px] font-medium text-white/75 font-mono-num">
              {currentYear} 年度回顧{stats.isFallbackAll ? '（累計）' : ''}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white"
              aria-label="關閉年度回顧"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 4 Swipeable Slide Contents */}
        <div className="relative flex flex-1 flex-col justify-center px-7 py-5 text-white">
          {/* Page 1: Total saved & with photos */}
          {slide === 0 && (
            <div className="space-y-6 animate-slide-right">
              <div>
                <p className="text-[14px] font-medium text-white/70">今年你在先放這收藏了</p>
                <div className="mt-2 font-mono-num text-[76px] font-bold leading-none tracking-tight">
                  {stats.total}
                  <span className="ml-2 text-[22px] font-medium text-white/70">則</span>
                </div>
              </div>

              <div className="rounded-2xl border border-white/12 bg-white/6 p-4 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[14px] text-white/75">包含照片的收藏</span>
                  <span className="font-mono-num text-[22px] font-bold text-[#8FD4C4]">
                    {stats.photoCount} 則
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#6EB5A6] transition-all duration-500"
                    style={{ width: `${stats.photoRate}%` }}
                  />
                </div>
                <p className="text-[12px] text-white/65">
                  佔總收藏的 <span className="font-mono-num text-white">{stats.photoRate}%</span>
                </p>
              </div>
            </div>
          )}

          {/* Page 2: Top 3 sources */}
          {slide === 1 && (
            <div className="space-y-6 animate-slide-right">
              <div>
                <p className="text-[14px] font-medium text-white/70">最常讓你按下「先放這」的地方</p>
                <h2 className="mt-1.5 text-[26px] font-bold">最常來源前 3 名</h2>
              </div>
              <div className="space-y-4">
                {stats.topPlatforms.map((p, idx) => {
                  const max = stats.topPlatforms[0].count || 1;
                  const pct = Math.max(14, Math.round((p.count / max) * 100));
                  return (
                    <div key={p.name} className="space-y-1.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-[16px] font-semibold">
                          <span className="mr-2 font-mono-num text-white/50">0{idx + 1}</span>
                          {p.name}
                        </span>
                        <span className="font-mono-num text-[14px] text-white/75">{p.count} 則</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              idx === 0
                                ? '#7FA8D1'
                                : idx === 1
                                  ? 'rgba(127,168,209,0.72)'
                                  : 'rgba(127,168,209,0.48)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Page 3: Top 3 tags + Categorized/Archived organization rate */}
          {slide === 2 && (
            <div className="space-y-6 animate-slide-right">
              <div className="space-y-3">
                <h2 className="text-[22px] font-bold">最常用標籤前 3 名</h2>
                {stats.topTags.length === 0 ? (
                  <p className="text-[14px] text-white/60">目前尚未加上標籤</p>
                ) : (
                  <div className="space-y-3">
                    {stats.topTags.map((t, idx) => {
                      const max = stats.topTags[0].count || 1;
                      const pct = Math.max(14, Math.round((t.count / max) * 100));
                      return (
                        <div key={t.name} className="space-y-1">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[15px] font-semibold">
                              <span className="mr-2 font-mono-num text-[13px] text-white/50">0{idx + 1}</span>
                              #{t.name}
                            </span>
                            <span className="font-mono-num text-[13px] text-white/75">{t.count} 次</span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: idx === 0 ? '#D99AB0' : idx === 1 ? 'rgba(217,154,176,0.72)' : 'rgba(217,154,176,0.48)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-white/12 bg-white/6 p-4">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                  <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
                    <circle cx="56" cy="56" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="10" />
                    <circle
                      cx="56"
                      cy="56"
                      r={ringRadius}
                      fill="none"
                      stroke="#6EB5A6"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringDash}
                    />
                  </svg>
                  <span className="absolute font-mono-num text-[24px] font-bold">
                    {stats.orgRate}%
                  </span>
                </div>
                <div className="space-y-1.5 min-w-0">
                  <p className="text-[14px] font-semibold">已分類／歸檔整理率</p>
                  <p className="text-[13px] text-white/70 font-mono-num">
                    已分類：{stats.categorizedCount} 則
                  </p>
                  <p className="text-[13px] text-white/70 font-mono-num">
                    已歸檔：{stats.archivedCount} 則
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Page 4: Persona title & shareable summary card */}
          {slide === 3 && (
            <div className="space-y-5 animate-slide-right">
              <div className="rounded-3xl border border-white/15 bg-black/35 p-5 backdrop-blur-md">
                <p className="text-[12px] text-white/60 font-mono-num">
                  先放這 HoldOn · {currentYear}
                </p>
                <h2 className="mt-1.5 text-[26px] font-bold text-[#F3C88B]">
                  {stats.persona.title}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/75">
                  {stats.persona.subtitle}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
                  <div>
                    <p className="font-mono-num text-[22px] font-bold">{stats.total}</p>
                    <p className="text-[11px] text-white/65">總收藏</p>
                  </div>
                  <div>
                    <p className="font-mono-num text-[22px] font-bold">{stats.photoCount}</p>
                    <p className="text-[11px] text-white/65">含照片</p>
                  </div>
                  <div>
                    <p className="font-mono-num text-[22px] font-bold">{stats.orgRate}%</p>
                    <p className="text-[11px] text-white/65">整理率</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-white/60 shrink-0">最常來源</span>
                    <span className="truncate font-medium text-white">
                      {stats.topPlatforms.length > 0 ? stats.topPlatforms.map((p) => p.name).join(' · ') : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-white/60 shrink-0">最常用標籤</span>
                    <span className="truncate font-medium text-white">
                      {stats.topTags.length > 0 ? stats.topTags.map((t) => `#${t.name}`).join(' ') : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E6A95C] text-[15px] font-semibold text-[#12100D] transition-transform active:scale-[0.98]"
              >
                <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>分享文字成績單</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom slide controls */}
        <div
          className="flex items-center justify-between px-5"
          style={{ paddingBottom: 'calc(var(--safe-bottom) + 1.25rem)' }}
        >
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-25"
            aria-label="上一頁"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <span className="font-mono-num text-[12px] text-white/60">
            {slide + 1} / {totalSlides} · 左右滑動
          </span>

          <button
            type="button"
            disabled={slide === totalSlides - 1}
            onClick={() => setSlide((s) => Math.min(totalSlides - 1, s + 1))}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white disabled:opacity-25"
            aria-label="下一頁"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
