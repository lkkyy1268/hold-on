import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronRight,
  Download,
  LogOut,
  Palette,
  Share,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { HoldOnCollection, HoldOnItem, HoldOnTag, ThemePalette } from '../types';
import { HoldOnDataset, parseBackupFile } from '../db/storage';
import { NotificationPermissionState } from '../hooks/useReminderNotifications';
import { getItemImages } from '../utils/image';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ConfirmDialog } from './BatchModals';

interface SettingsViewProps {
  user: User | null;
  isGuest: boolean;
  items: HoldOnItem[];
  collections: HoldOnCollection[];
  tags: HoldOnTag[];
  palette: ThemePalette;
  onOpenWrapped: () => void;
  onOpenPalettePage: () => void;
  onExportBackup: () => void;
  onImportBackup: (incoming: HoldOnDataset, mode: 'merge' | 'replace') => void;
  onClearAll: () => void;
  onSignOut: () => void;
  onGoogleSignIn: () => void;
  notificationPermission: NotificationPermissionState;
  pushSupported: boolean;
  pushServerReady: boolean;
  pushSubscribed: boolean;
  pushBusy: boolean;
  onRequestNotificationPermission: () => Promise<NotificationPermissionState>;
  onEnableBackgroundPush: () => Promise<{ ok: boolean; reason?: string }>;
  onDisableBackgroundPush: () => Promise<void>;
  onSendTestNotification: () => Promise<'push' | 'local' | 'failed'>;
  onNotify: (msg: string, tone?: 'default' | 'accent' | 'danger') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  isGuest,
  items,
  collections,
  tags,
  palette,
  onOpenWrapped,
  onOpenPalettePage,
  onExportBackup,
  onImportBackup,
  onClearAll,
  onSignOut,
  onGoogleSignIn,
  notificationPermission,
  pushSupported,
  pushServerReady,
  pushSubscribed,
  pushBusy,
  onRequestNotificationPermission,
  onEnableBackgroundPush,
  onDisableBackgroundPush,
  onSendTestNotification,
  onNotify,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<HoldOnDataset | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const photoCount = useMemo(
    () => items.filter((it) => getItemImages(it).length > 0).length,
    [items]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseBackupFile(text);
      if (result.ok === false) {
        onNotify(result.error, 'danger');
      } else {
        setPendingImport(result.data);
      }
    } catch {
      onNotify('無法讀取該檔案，請重試。', 'danger');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-tabbar sm:px-6">
      <header className="mb-5">
        <h1 className="text-[28px] font-bold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
          設定
        </h1>
      </header>

      <div className="space-y-4">
        {/* Account Card */}
        <section
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {isGuest || !user?.photoURL ? (
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold"
                style={{
                  backgroundColor: isGuest ? 'var(--accent-secondary-soft)' : 'var(--accent-primary-soft)',
                  color: isGuest ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                }}
              >
                {isGuest ? (
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                ) : (
                  (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()
                )}
              </span>
            ) : (
              <img
                src={user.photoURL}
                alt={user.displayName || '使用者頭像'}
                referrerPolicy="no-referrer"
                className="h-11 w-11 shrink-0 rounded-full object-cover border"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {isGuest ? '訪客模式' : user?.displayName || 'HoldOn 帳號'}
              </p>
              <p className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {isGuest ? '資料僅儲存於此裝置本機' : user?.email || ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isGuest && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3 text-[13px] font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                登入 Google
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-white/5"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{isGuest ? '離開訪客' : '登出'}</span>
            </button>
          </div>
        </section>

        {/* 我的年度回顧 — ONLY placed inside Settings */}
        <section>
          <button
            type="button"
            onClick={onOpenWrapped}
            className="flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-transform duration-150 active:scale-[0.99]"
            style={{
              background:
                'linear-gradient(135deg, var(--accent-primary-soft) 0%, var(--bg-surface) 60%, var(--accent-secondary-soft) 100%)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  我的年度回顧
                </h2>
                <p className="mt-0.5 text-[13px] truncate" style={{ color: 'var(--text-secondary)' }}>
                  {new Date().getFullYear()} 收藏統計、最常來源與一鍵分享成績單
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          </button>
        </section>

        {/* 外觀：自訂調色盤收合入口列 */}
        <section className="space-y-2">
          <h2 className="px-1 text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            外觀
          </h2>
          <button
            type="button"
            onClick={onOpenPalettePage}
            className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors hover:bg-white/5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  color: 'var(--text-primary)',
                }}
              >
                <Palette className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
                  自訂調色盤
                </p>
                <p className="font-mono-num text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {palette.primary} · {palette.secondary} · {palette.background}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center -space-x-1.5">
                {[palette.primary, palette.secondary, palette.background].map((hex, i) => (
                  <span
                    key={i}
                    className="h-5 w-5 rounded-full border"
                    style={{
                      backgroundColor: hex,
                      borderColor: 'rgba(255,255,255,0.28)',
                    }}
                  />
                ))}
              </div>
              <ChevronRight className="h-5 w-5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </div>
          </button>
        </section>

        {/* 提醒通知 */}
        <section className="space-y-2">
          <h2 className="px-1 text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            提醒通知
          </h2>
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor:
                    pushSubscribed || notificationPermission === 'granted'
                      ? 'var(--accent-secondary-soft)'
                      : 'var(--bg-surface-2)',
                  color:
                    pushSubscribed || notificationPermission === 'granted'
                      ? 'var(--accent-secondary)'
                      : 'var(--text-secondary)',
                }}
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
                  {pushSubscribed
                    ? '已開啟背景推播提醒'
                    : isIOS && !isInstalled
                      ? '加入主畫面以啟用 iPhone 推播'
                      : notificationPermission === 'denied'
                        ? '已封鎖通知權限'
                        : pushServerReady && pushSupported
                          ? '尚未開啟背景推播'
                          : notificationPermission === 'granted'
                            ? '已開啟應用提醒通知'
                            : notificationPermission === 'unsupported'
                              ? '僅支援應用內提醒'
                              : '尚未開啟系統通知'}
                </p>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {pushSubscribed
                    ? '關閉 App 或鎖屏時，時間到也會直接通知'
                    : isIOS && !isInstalled
                      ? 'iOS 規定須從主畫面圖示打開 App 才能接收背景通知'
                      : notificationPermission === 'denied'
                        ? '請到手機「設定 → 通知」或瀏覽器設定允許通知'
                        : pushServerReady && pushSupported
                          ? '開啟後就算關閉 App 也能準時收到提醒'
                          : notificationPermission === 'granted'
                            ? '目前網站無推播主機，打開 App 時會顯示提醒'
                            : notificationPermission === 'unsupported'
                              ? '此瀏覽器環境無法發送系統通知'
                              : '開啟後到期時會跳出提醒通知'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isIOS && !isInstalled ? (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3.5 text-[13px] font-semibold whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  查看步驟
                </button>
              ) : pushSubscribed ? (
                <>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      const mode = await onSendTestNotification();
                      if (mode === 'push') {
                        onNotify('已送出背景測試推播，可先鎖屏查看', 'accent');
                      } else if (mode === 'local') {
                        onNotify('已發送本機測試通知', 'accent');
                      } else {
                        onNotify('無法發送測試通知，請檢查系統通知與勿擾設定', 'danger');
                      }
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap hover:bg-white/5 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    測試推播
                  </button>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      await onDisableBackgroundPush();
                      onNotify('已關閉背景推播');
                    }}
                    className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl border px-3 text-[13px] whitespace-nowrap hover:bg-white/5 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    停用
                  </button>
                </>
              ) : pushServerReady && pushSupported && notificationPermission !== 'denied' ? (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    const res = await onEnableBackgroundPush();
                    if (res.ok) {
                      onNotify('已開啟背景推播，提醒時間會自動同步', 'accent');
                    } else {
                      onNotify(res.reason || '無法開啟背景推播', 'danger');
                    }
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3.5 text-[13px] font-semibold whitespace-nowrap disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  {pushBusy ? '開啟中…' : '開啟背景推播'}
                </button>
              ) : notificationPermission === 'default' ? (
                <button
                  type="button"
                  onClick={async () => {
                    const next = await onRequestNotificationPermission();
                    if (next === 'granted') {
                      onNotify('已開啟提醒通知', 'accent');
                    } else if (next === 'denied') {
                      onNotify('未允許通知，請至系統設定開啟', 'danger');
                    }
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl px-3.5 text-[13px] font-semibold whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  開啟通知
                </button>
              ) : notificationPermission === 'granted' ? (
                <button
                  type="button"
                  onClick={async () => {
                    const mode = await onSendTestNotification();
                    onNotify(
                      mode !== 'failed' ? '已發送測試通知' : '無法顯示系統通知，請檢查勿擾設定',
                      mode !== 'failed' ? 'accent' : 'danger'
                    );
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl border px-3.5 text-[13px] font-medium whitespace-nowrap hover:bg-white/5"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  測試通知
                </button>
              ) : null}
            </div>
          </div>
          <p className="px-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {pushServerReady
              ? 'iPhone 需為 iOS 16.4 以上並從「主畫面」打開 App；開啟背景推播後，點擊通知即可直接跳回該筆收藏。'
              : '目前網址是純靜態網站，沒有連接推播伺服器，因此在 iOS 上只有打開或切回 App 時才會檢查並跳出提醒。'}
          </p>
        </section>

        {/* 加入主畫面 / PWA Install */}
        {!isInstalled && (
          <section className="space-y-2">
            <h2 className="px-1 text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              主畫面安裝
            </h2>
            <button
              type="button"
              onClick={async () => {
                if (isInstallable) {
                  await install();
                } else {
                  setShowIOSGuide(true);
                }
              }}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors hover:bg-white/5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent-secondary-soft)',
                    color: 'var(--accent-secondary)',
                  }}
                >
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    {isInstallable ? '安裝「先放這」應用程式' : isIOS ? '加入 iPhone 主畫面' : '加入主畫面使用全螢幕模式'}
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    離線開啟更快，享有無網址列全螢幕體驗
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </section>
        )}

        {/* 資料與備份 */}
        <section className="space-y-2">
          <h2 className="px-1 text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            資料與備份（Android 版相容）
          </h2>

          <div
            className="overflow-hidden rounded-2xl border divide-y"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Storage summary */}
            <div className="grid grid-cols-4 divide-x px-2 py-3.5 text-center" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {items.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>收藏</p>
              </div>
              <div style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {collections.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>收藏夾</p>
              </div>
              <div style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {tags.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>標籤</p>
              </div>
              <div style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {photoCount}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>含照片</p>
              </div>
            </div>

            {/* Export JSON */}
            <button
              type="button"
              onClick={onExportBackup}
              className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-white/5"
              style={{ borderTopColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-3">
                <Download className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    匯出 HoldOn JSON 備份檔
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    相容 Android 版格式（v2）
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            {/* Import JSON */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 text-left transition-colors hover:bg-white/5"
              style={{ borderTopColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-3">
                <Upload className="h-5 w-5" style={{ color: 'var(--accent-secondary)' }} aria-hidden="true" />
                <div>
                  <p className="text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    匯入 HoldOn JSON 備份檔
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    支援合併匯入或完整覆蓋
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* Clear all */}
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left text-red-400 transition-colors hover:bg-red-500/10"
              style={{ borderTopColor: 'var(--border-subtle)' }}
            >
              <Trash2 className="h-5 w-5" aria-hidden="true" />
              <span className="text-[15px] font-medium">清空所有離線資料</span>
            </button>
          </div>
          <p className="px-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {isGuest
              ? '訪客模式的連結、分類、標籤、筆記與附加照片均隔離保存在目前裝置的 IndexedDB 中；登入 Google 後即可跨裝置同步。'
              : '連結、分類、標籤與筆記會即時同步至你的專屬帳號，離線時自動讀取本機快取；本機附加的多張照片會隔離保存在目前裝置的 IndexedDB 中。'}
          </p>
        </section>
      </div>

      {/* iOS Safari Add to Home Screen Guide */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center animate-fade-in"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-3xl border p-6 shadow-2xl animate-sheet-up"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                加入 iPhone 主畫面
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-9 w-9 -mr-1.5 -mt-1.5 items-center justify-center rounded-full"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex gap-2.5">
                <span className="font-mono-num font-semibold" style={{ color: 'var(--accent-primary)' }}>1.</span>
                <span>
                  在 Safari 下方工具列點擊「分享」圖示 <Share className="inline h-4 w-4 mx-0.5 align-text-bottom" aria-hidden="true" />。
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono-num font-semibold" style={{ color: 'var(--accent-primary)' }}>2.</span>
                <span>向下捲動並點選「加入主畫面」。</span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono-num font-semibold" style={{ color: 'var(--accent-primary)' }}>3.</span>
                <span>點擊右上角「新增」，即可從主畫面全螢幕離線開啟「先放這」。</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 min-h-[46px] w-full rounded-2xl text-[14px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              知道了
            </button>
          </div>
        </div>
      )}

      {/* Import Preview Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-3xl border p-6 shadow-2xl animate-sheet-up"
            style={{
              backgroundColor: 'var(--bg-sheet)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <h3 className="text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              匯入 HoldOn 備份檔
            </h3>
            <p className="mt-2 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              偵測到以下資料，請選擇匯入方式：
            </p>
            <div
              className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border p-3 text-center"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {pendingImport.items.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>收藏</p>
              </div>
              <div>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {pendingImport.collections.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>收藏夾</p>
              </div>
              <div>
                <p className="font-mono-num text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {pendingImport.tags.length}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>標籤</p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingImport, 'merge');
                  setPendingImport(null);
                }}
                className="min-h-[46px] w-full rounded-2xl text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                合併匯入（保留既有資料）
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingImport, 'replace');
                  setPendingImport(null);
                }}
                className="min-h-[46px] w-full rounded-2xl border text-[14px] font-medium text-red-400"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'rgba(220,74,74,0.45)',
                }}
              >
                完整覆蓋既有資料
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[42px] w-full rounded-2xl text-[14px]"
                style={{ color: 'var(--text-muted)' }}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Data Confirm */}
      <ConfirmDialog
        open={confirmClearOpen}
        title="確定要清空所有資料嗎？"
        description="這會移除本機儲存的所有收藏、收藏夾、標籤與照片，且無法復原。建議先匯出 JSON 備份。"
        confirmLabel="清空全部"
        danger
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearAll();
        }}
      />
    </div>
  );
};
