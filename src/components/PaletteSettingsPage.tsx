import React, { useEffect, useState } from 'react';
import { ChevronLeft, RotateCcw } from 'lucide-react';
import { ThemePalette } from '../types';
import {
  BACKGROUND_PRESETS,
  DEFAULT_PALETTE,
  hexToHsl,
  hslToHex,
  isValidHex,
  PRIMARY_PRESETS,
  SECONDARY_PRESETS,
} from '../utils/color';

interface PaletteSettingsPageProps {
  palette: ThemePalette;
  onChange: (next: ThemePalette) => void;
  onBack: () => void;
}

interface ColorControlBlockProps {
  label: string;
  description: string;
  value: string;
  presets: { name: string; hex: string }[];
  minLightness: number;
  maxLightness: number;
  defaultSat: number;
  onUpdate: (hex: string) => void;
}

const ColorControlBlock: React.FC<ColorControlBlockProps> = ({
  label,
  description,
  value,
  presets,
  minLightness,
  maxLightness,
  defaultSat,
  onUpdate,
}) => {
  const [hexInput, setHexInput] = useState(value);
  const hsl = hexToHsl(value);
  const activeSat = Math.max(hsl.s, defaultSat);

  useEffect(() => {
    setHexInput(value.toUpperCase());
  }, [value]);

  const handleHexChange = (raw: string) => {
    const cleaned = raw.startsWith('#') ? raw : `#${raw}`;
    setHexInput(cleaned.toUpperCase());
    if (isValidHex(cleaned)) {
      onUpdate(cleaned.toUpperCase());
    }
  };

  return (
    <section
      className="space-y-4 rounded-2xl border p-4"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {label}
          </h3>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            {description}
          </p>
        </div>
        <span
          className="h-9 w-9 rounded-xl border shrink-0"
          style={{
            backgroundColor: value,
            borderColor: 'var(--border-strong)',
          }}
        />
      </div>

      {/* Preset swatches */}
      <div className="grid grid-cols-6 gap-2">
        {presets.map((p) => {
          const active = value.toUpperCase() === p.hex.toUpperCase();
          return (
            <button
              key={p.hex}
              type="button"
              onClick={() => onUpdate(p.hex)}
              title={p.name}
              aria-label={`${label}預設色 ${p.name}`}
              className="flex flex-col items-center gap-1"
            >
              <span
                className="h-9 w-full rounded-xl border transition-transform active:scale-95"
                style={{
                  backgroundColor: p.hex,
                  borderColor: active ? 'var(--text-primary)' : 'rgba(255,255,255,0.12)',
                  boxShadow: active ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--text-primary)' : 'none',
                }}
              />
              <span className="text-[10px] truncate max-w-full" style={{ color: 'var(--text-muted)' }}>
                {p.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hue Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px]">
          <span style={{ color: 'var(--text-secondary)' }}>色相</span>
          <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
            {hsl.h}°
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={360}
          value={hsl.h}
          onChange={(e) => onUpdate(hslToHex(Number(e.target.value), activeSat, hsl.l))}
          className="palette-slider w-full"
          style={{
            background:
              'linear-gradient(to right, #ff5f5f, #e8c65f, #65c97a, #65b5c9, #6b7ee6, #c46de0, #ff5f5f)',
          }}
        />
      </div>

      {/* Lightness Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px]">
          <span style={{ color: 'var(--text-secondary)' }}>明暗</span>
          <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
            {hsl.l}%
          </span>
        </div>
        <input
          type="range"
          min={minLightness}
          max={maxLightness}
          value={Math.max(minLightness, Math.min(maxLightness, hsl.l))}
          onChange={(e) => onUpdate(hslToHex(hsl.h, hsl.s, Number(e.target.value)))}
          className="palette-slider w-full"
          style={{
            background: `linear-gradient(to right, ${hslToHex(hsl.h, hsl.s, minLightness)}, ${hslToHex(hsl.h, hsl.s, Math.round((minLightness + maxLightness) / 2))}, ${hslToHex(hsl.h, hsl.s, maxLightness)})`,
          }}
        />
      </div>

      {/* #RRGGBB Input */}
      <div className="flex items-center gap-3">
        <label className="text-[12px] shrink-0" style={{ color: 'var(--text-secondary)' }}>
          色碼
        </label>
        <input
          type="text"
          maxLength={7}
          value={hexInput}
          onChange={(e) => handleHexChange(e.target.value)}
          placeholder="#RRGGBB"
          className="h-[40px] w-full rounded-xl border px-3 font-mono-num text-[14px] outline-none"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: isValidHex(hexInput) ? 'var(--border-subtle)' : '#DC4A4A',
            color: 'var(--text-primary)',
          }}
        />
      </div>
    </section>
  );
};

export const PaletteSettingsPage: React.FC<PaletteSettingsPageProps> = ({
  palette,
  onChange,
  onBack,
}) => {
  const isDefault =
    palette.primary.toUpperCase() === DEFAULT_PALETTE.primary &&
    palette.secondary.toUpperCase() === DEFAULT_PALETTE.secondary &&
    palette.background.toUpperCase() === DEFAULT_PALETTE.background;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-tabbar sm:px-6 animate-slide-right">
      {/* Header */}
      <header className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full transition-colors hover:bg-white/10"
            style={{ color: 'var(--text-primary)' }}
            aria-label="返回設定"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            自訂調色盤
          </h1>
        </div>

        <button
          type="button"
          disabled={isDefault}
          onClick={() => onChange(DEFAULT_PALETTE)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap disabled:opacity-40"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>重設預設值</span>
        </button>
      </header>

      {/* Live Preview Card */}
      <div
        className="mb-5 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <p className="text-[12px] mb-2" style={{ color: 'var(--text-muted)' }}>
          即時預覽
        </p>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[16px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              預覽收藏卡片標題
            </p>
            <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              我的收藏夾 · <span style={{ color: 'var(--accent-secondary)' }}>#靈感 #筆記</span> · 剛剛
            </p>
          </div>
          <span
            className="shrink-0 rounded-xl px-3.5 py-2 text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            先放這
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-4">
        <ColorControlBlock
          label="主強調色"
          description="主要按鈕、選取框與當前分頁指示"
          value={palette.primary}
          presets={PRIMARY_PRESETS}
          minLightness={36}
          maxLightness={78}
          defaultSat={45}
          onUpdate={(primary) => onChange({ ...palette, primary })}
        />

        <ColorControlBlock
          label="次強調色"
          description="標籤篩選、提醒時間與歸檔提示"
          value={palette.secondary}
          presets={SECONDARY_PRESETS}
          minLightness={38}
          maxLightness={78}
          defaultSat={32}
          onUpdate={(secondary) => onChange({ ...palette, secondary })}
        />

        <ColorControlBlock
          label="背景底色"
          description="自動衍生表面卡片層次與高對比文字"
          value={palette.background}
          presets={BACKGROUND_PRESETS}
          minLightness={2}
          maxLightness={20}
          defaultSat={14}
          onUpdate={(background) => onChange({ ...palette, background })}
        />
      </div>
    </div>
  );
};
