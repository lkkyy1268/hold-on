export interface LinkPreviewResult {
  ok: true;
  url: string;
  title: string;
  description: string;
  imageUrl: string;
  siteName: string;
  domain: string;
  platform: 'INSTAGRAM' | 'THREADS' | 'YOUTUBE' | 'WEB';
}

export async function fetchLinkPreview(
  rawUrl: string,
  signal?: AbortSignal
): Promise<LinkPreviewResult | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  } catch {
    return null;
  }

  try {
    const res = await fetch(
      `/api/link-preview?url=${encodeURIComponent(candidate)}`,
      { signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.ok) return null;
    return data as LinkPreviewResult;
  } catch {
    // Silent fallback: preview failure must never block manual saving
    return null;
  }
}
