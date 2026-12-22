/**
 * THE COLOUR OF A PICTURE, MEASURED IN THE BROWSER (2026-12-23): the picture drawn small (48 × 48) on a canvas, its pixels to
 * `dominantColor` (`../picture.ts`). `''` when the browser cannot (no canvas, a picture from elsewhere that taints the canvas).
 */

import { dominantColor } from '../picture';

const SIDE = 48;

/** The dominant colour of a loaded picture element or bitmap. */
export function accentOfImage(source: CanvasImageSource): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SIDE;
    canvas.height = SIDE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx === null) return '';
    ctx.drawImage(source, 0, 0, SIDE, SIDE);
    return dominantColor(ctx.getImageData(0, 0, SIDE, SIDE).data);
  } catch {
    return '';
  }
}

/** The dominant colour of an image file (before or after it is uploaded). */
export async function accentOfFile(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) return '';
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      try { return accentOfImage(bitmap); } finally { bitmap.close(); }
    }
  } catch { /* SVG and others: through an <img> */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return accentOfImage(img);
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}
