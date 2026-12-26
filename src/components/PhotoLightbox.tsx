import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';

interface PhotoLightboxProps {
  images: string[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  images,
  initialIndex,
  title,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setIndex(Math.max(0, Math.min(images.length - 1, initialIndex)));
    setZoomed(false);
  }, [initialIndex, images.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setZoomed(false);
        setIndex((prev) => (prev - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        setZoomed(false);
        setIndex((prev) => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, onClose]);

  if (images.length === 0) return null;

  const goPrev = () => {
    setZoomed(false);
    setIndex((prev) => (prev - 1 + images.length) % images.length);
  };
  const goNext = () => {
    setZoomed(false);
    setIndex((prev) => (prev + 1) % images.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoomed || images.length <= 1) return;
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (zoomed || images.length <= 1 || touchStartXRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (dx < -45) goNext();
    else if (dx > 45) goPrev();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-black/95 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="放大檢視照片"
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 pb-3 text-white"
        style={{ paddingTop: 'calc(var(--safe-top) + 0.75rem)' }}
      >
        <div className="min-w-0 pr-3">
          {title && <p className="truncate text-[14px] font-medium text-white/90">{title}</p>}
          {images.length > 1 && (
            <p className="font-mono-num text-[12px] text-white/60">
              {index + 1} / {images.length}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white"
            aria-label={zoomed ? '縮小' : '放大'}
          >
            {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white"
            aria-label="關閉檢視"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image stage with swipe support */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-auto p-3"
        onClick={onClose}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <img
          src={images[index]}
          alt={title || `圖片 ${index + 1}`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          className={`rounded-lg transition-transform duration-200 select-none ${
            zoomed
              ? 'max-w-none w-[170vw] sm:w-[130vw] cursor-zoom-out'
              : 'max-h-[78dvh] max-w-full object-contain cursor-zoom-in'
          }`}
        />

        {images.length > 1 && !zoomed && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
              aria-label="上一張"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
              aria-label="下一張"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div
          className="flex items-center justify-center gap-2 px-4 pt-2 overflow-x-auto no-scrollbar"
          style={{ paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }}
        >
          {images.map((src, idx) => (
            <button
              key={`${idx}_${src.slice(0, 16)}`}
              type="button"
              onClick={() => {
                setZoomed(false);
                setIndex(idx);
              }}
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity ${
                idx === index ? 'border-white opacity-100' : 'border-transparent opacity-45'
              }`}
            >
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
