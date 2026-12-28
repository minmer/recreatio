/**
 * 2026-12-28 (documentation/MUSIC.md, „Sheet music as pages") — SHEET MUSIC AS PICTURES OF PAGES, made in the browser of the one who shows it: a PDF page by page, a
 * photograph as it stands (without the place and the camera that a photograph carries). A picture of a page can be turned by a leader, is opened by every phone,
 * and has no print and no download button of its own.
 */
import { PdfFile, PdfUnsupported } from './pdfFile';
import { drawPage } from './pdfDraw';

/** The long side of a page, in dots: sharp on a big screen, and about 150 to 500 kB. */
export const PAGE_SIDE = 2300;
export interface PagePicture { readonly blob: Blob; readonly w: number; readonly h: number }

async function pack(canvas: HTMLCanvasElement): Promise<PagePicture> {
  const { width: w, height: h } = canvas, as = (type: string, q?: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
  /* A page of notes is mostly paper: WebP is smallest; a browser that cannot write it gives a PNG, and a large PNG (a photograph) becomes a JPEG. */
  let blob = await as('image/webp', 0.86);
  if (blob === null || blob.type !== 'image/webp') { blob = await as('image/png'); if (blob === null || blob.size > 1.5e6) blob = await as('image/jpeg', 0.86) ?? blob; }
  canvas.width = 0;
  if (blob === null) throw new PdfUnsupported('canvas');
  return { blob, w, h };
}

/** A file of sheet music, opened: how large its pages are, and one page at a time as a picture. */
export interface OpenSheet { readonly pages: readonly { readonly w: number; readonly h: number }[]; picture(page: number, signal?: AbortSignal): Promise<PagePicture> }
const strict = (e: unknown): never => { throw e instanceof PdfUnsupported ? e : new PdfUnsupported(String(e)); };

/** Throws `PdfUnsupported` when the file — or later one of its pages — cannot be drawn faithfully. */
export async function openSheet(file: Blob, kind: 'pdf' | 'image'): Promise<OpenSheet> {
  if (kind === 'pdf') {
    let pdf: PdfFile;
    const bytes = new Uint8Array(await file.arrayBuffer());
    try { pdf = new PdfFile(bytes); } catch (e) { return strict(e); }
    return {
      pages: pdf.pages.map((p) => ({ w: p.width, h: p.height })),
      picture: async (n, signal) => { try { return await pack(await drawPage(pdf, pdf.pages[n], PAGE_SIDE, signal)); } catch (e) { signal?.throwIfAborted(); return strict(e); } }
    };
  }
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { throw new PdfUnsupported('image'); } finally { URL.revokeObjectURL(url); }
  const w = img.naturalWidth || PAGE_SIDE, h = img.naturalHeight || PAGE_SIDE, k = Math.min(1, PAGE_SIDE / Math.max(w, h));
  return {
    pages: [{ w, h }],
    picture: async () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new PdfUnsupported('canvas');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return pack(canvas);
    }
  };
}
