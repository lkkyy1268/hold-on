const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'igsh',
  'igshid',
  'si',
  'ref',
  'ref_src',
  'ref_url',
  's',
  't',
  'spm',
  'feature',
  'yclid',
  'mc_cid',
  'mc_eid',
  'share_id',
  'is_from_webapp',
  'sender_device',
]);

export function sanitizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function extractDomain(rawUrl: string): string {
  const safe = sanitizeUrlInput(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    return parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  } catch {
    return '';
  }
}

export function normalizeUrl(rawUrl: string): string {
  const safe = sanitizeUrlInput(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    parsed.protocol = 'https:';
    const host = parsed.hostname
      .toLowerCase()
      .replace(/^(www|m|mobile)\./, '');
    parsed.hostname = host;

    // Normalize twitter/x domain for duplicate detection
    if (parsed.hostname === 'twitter.com') {
      parsed.hostname = 'x.com';
    }

    // Remove tracking query params and sort the rest
    const nextParams = new URLSearchParams();
    const keys = Array.from(parsed.searchParams.keys()).sort();
    for (const key of keys) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) continue;
      for (const value of parsed.searchParams.getAll(key)) {
        nextParams.append(key, value);
      }
    }
    parsed.search = nextParams.toString() ? `?${nextParams.toString()}` : '';
    parsed.hash = '';

    // Normalize trailing slash on path
    let pathname = parsed.pathname.replace(/\/+$/, '');
    if (!pathname) pathname = '';

    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${pathname}${parsed.search}`;
  } catch {
    return safe.toLowerCase().replace(/\/+$/, '');
  }
}

export function detectPlatform(rawUrl: string): string {
  const domain = extractDomain(rawUrl);
  if (!domain) return '備忘錄';
  if (domain.includes('threads.net') || domain.includes('threads.com')) return 'Threads';
  if (domain.includes('instagram.com')) return 'Instagram';
  if (domain.includes('youtube.com') || domain.includes('youtu.be')) return 'YouTube';
  if (domain === 'x.com' || domain.includes('twitter.com')) return 'X';
  if (domain.includes('facebook.com') || domain.includes('fb.watch') || domain.includes('fb.com')) return 'Facebook';
  if (domain.includes('tiktok.com')) return 'TikTok';
  if (domain.includes('medium.com')) return 'Medium';
  if (domain.includes('github.com')) return 'GitHub';
  if (domain.includes('reddit.com')) return 'Reddit';
  if (domain.includes('ptt.cc')) return 'PTT';
  if (domain.includes('dcard.tw')) return 'Dcard';
  if (domain.includes('notion.so') || domain.includes('notion.site')) return 'Notion';
  if (domain.includes('maps.google') || domain.includes('goo.gl/maps') || domain.includes('maps.app.goo.gl')) return 'Google 地圖';
  return '網頁';
}

export const FILTER_PLATFORM_OPTIONS = [
  'Instagram',
  'Threads',
  'YouTube',
  '網頁連結',
  '文字靈感',
] as const;

export type FilterPlatformOption = (typeof FILTER_PLATFORM_OPTIONS)[number];

export function getFilterPlatformBucket(item: { url?: string; platform?: string }): FilterPlatformOption {
  const p = (item.platform || '').toLowerCase();
  const hasUrl = Boolean((item.url || '').trim());
  if (p === 'instagram') return 'Instagram';
  if (p === 'threads') return 'Threads';
  if (p === 'youtube') return 'YouTube';
  if (hasUrl) return '網頁連結';
  return '文字靈感';
}

export function formatPlatformDisplay(code: string): string {
  switch ((code || '').toUpperCase()) {
    case 'INSTAGRAM':
      return 'Instagram';
    case 'THREADS':
      return 'Threads';
    case 'YOUTUBE':
      return 'YouTube';
    case 'WEB':
      return '網頁';
    default:
      return code || '網頁';
  }
}

export function formatDateTimeFull(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 0) return formatDateShort(timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return '剛剛';
  if (diff < hour) return `${Math.floor(diff / minute)} 分鐘前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小時前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return formatDateShort(timestamp);
}

export function formatDateShort(timestamp: number): string {
  const d = new Date(timestamp);
  const nowYear = new Date().getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  if (d.getFullYear() === nowYear) {
    return `${month}/${day}`;
  }
  return `${d.getFullYear()}/${month}/${day}`;
}

export function formatReminderLabel(timestamp: number): { label: string; isDue: boolean } {
  const now = Date.now();
  const isDue = timestamp <= now;
  const d = new Date(timestamp);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(d, today)) {
    return { label: `今天 ${timeStr}`, isDue };
  }
  if (isSameDay(d, tomorrow)) {
    return { label: `明天 ${timeStr}`, isDue };
  }
  return {
    label: `${d.getMonth() + 1}/${d.getDate()} ${timeStr}`,
    isDue,
  };
}

export function toDatetimeLocalValue(timestamp: number | null): string {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
