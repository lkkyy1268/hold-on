const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function readAndCompressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function readMultipleImages(fileList: FileList | null): Promise<string[]> {
  if (!fileList || fileList.length === 0) return [];
  const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
  const results: string[] = [];
  for (const file of files) {
    try {
      const dataUrl = await readAndCompressImage(file);
      results.push(dataUrl);
    } catch {
      // Skip unreadable file safely
    }
  }
  return results;
}

export function getItemImages(item: { imageUrl?: string; imageUrls?: string[] }): string[] {
  const list: string[] = [];
  if (Array.isArray(item.imageUrls)) {
    for (const img of item.imageUrls) {
      if (img && typeof img === 'string' && !list.includes(img)) {
        if (img.startsWith('data:image/') || isSafeHttpUrl(img)) {
          list.push(img);
        }
      }
    }
  }
  if (item.imageUrl && typeof item.imageUrl === 'string' && !list.includes(item.imageUrl)) {
    if (item.imageUrl.startsWith('data:image/') || isSafeHttpUrl(item.imageUrl)) {
      list.unshift(item.imageUrl);
    }
  }
  return list;
}
