// Phone photos are often 4000 px wide; Nano reads a bill just as well at 1600 px, and much faster.
export const MAX_PHOTO_SIDE = 1600;

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Returns a smaller JPEG for big photos, or null to keep the original (small photo, or no canvas support). */
export async function shrinkPhoto(file: File): Promise<{ base64: string; mimeType: 'image/jpeg' } | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = fitWithin(bitmap.width, bitmap.height, MAX_PHOTO_SIDE);
    if (size.width === bitmap.width && size.height === bitmap.height) {
      bitmap.close();
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const base64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1] ?? '';
    return base64 ? { base64, mimeType: 'image/jpeg' } : null;
  } catch {
    return null;
  }
}
