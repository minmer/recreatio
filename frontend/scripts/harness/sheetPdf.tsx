/* i18n-ignore-file — a test harness. */
/** 2026-12-28 — THE HARNESS PAGE of `app-share-link-check.mjs`: a file of sheet music as pictures of its pages (`music/sheet/`), and those pages on the big screen. */
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { fromBase64Url, toBase64Url } from '../../src/app/core/crypto';
import { setAppLang } from '../../src/app/core/i18n';
import { openSheet } from '../../src/app/music/sheet/sheetPages';
import { ShowScreen } from '../../src/app/library/liturgy/show/ShowScreen';
import { SheetPages } from '../../src/app/library/liturgy/show/SheetView';
import type { SheetBook } from '../../src/app/library/liturgy/show/sheetBook';
import type { ShowDoc } from '../../src/app/library/liturgy/show/steps';

setAppLang((new URLSearchParams(location.search).get('lang') ?? 'pl') as never, false);
const root = createRoot(document.getElementById('root')!);
const blobOf = (b64: string, type: string) => new Blob([fromBase64Url(b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) as Uint8Array<ArrayBuffer>], { type });
/** A page drawn again at `w` × `h`, as grey values — for comparing two pictures of the same page. */
async function grey(blob: Blob, w: number, h: number): Promise<string> {
  const bitmap = await createImageBitmap(blob), c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bitmap, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.round(0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]);
  return toBase64Url(out);
}
const dataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });
let key = 0;
const book = (pages: { w: number; h: number }[], names = ['Partytura']): SheetBook => {
  const page = (sheet: number, n: number) => { const c = document.createElement('canvas'), p = pages[n]; c.width = p.w; c.height = p.h; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, p.w, p.h); x.strokeStyle = '#000'; for (let s = 0; s < 9; s += 1) for (let l = 0; l < 5; l += 1) { const y = p.h * (0.08 + s * 0.1) + l * p.h * 0.008; x.beginPath(); x.moveTo(p.w * 0.06, y); x.lineTo(p.w * 0.94, y); x.stroke(); } x.fillStyle = '#000'; x.font = `${p.h * 0.03}px serif`; x.fillText(`${names[sheet]} ${n + 1}`, p.w * 0.4, p.h * 0.05); return Promise.resolve(c.toDataURL()); };
  return { names: names.map((title) => ({ title })), open: () => Promise.resolve({ raw: false, pages }), page, close: () => undefined };
};
Object.assign(window, {
  async pages(b64: string, kind: 'pdf' | 'image', type: string) {
    try {
      const open = await openSheet(blobOf(b64, type), kind), out = [];
      for (let n = 0; n < open.pages.length; n += 1) { const p = await open.picture(n); out.push({ w: p.w, h: p.h, size: p.blob.size, type: p.blob.type, url: await dataUrl(p.blob) }); }
      return { ok: true, paper: open.pages, pages: out };
    } catch (e) { return { ok: false, why: String((e as Error).message), name: (e as Error).name }; }
  },
  async compare(a: string, b: string, w: number, h: number) {
    const [x, y] = await Promise.all([a, b].map(async (u) => fromBase64Url(await grey(await (await fetch(u)).blob(), w, h))));
    let ink = 0, missing = 0, extra = 0;
    /* A dot counts as missing only when nothing dark stands within two dots of it: two drawers never agree on the edge. */
    const near = (g: Uint8Array, i: number) => { let m = 255; const cx = i % w, cy = (i / w) | 0; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const px = cx + dx, py = cy + dy; if (px >= 0 && py >= 0 && px < w && py < h) m = Math.min(m, g[py * w + px]); } return m; };
    for (let i = 0; i < x.length; i += 1) { if (x[i] < 110) { ink += 1; if (near(y, i) > 170) missing += 1; } if (y[i] < 110 && near(x, i) > 170) extra += 1; }
    return { ink, missing, extra };
  },
  /** How dark the picture is at places given as parts of its width and height: 1 = ink, 0 = paper. */
  async probe(url: string, at: [number, number][]) {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob()), w = bitmap.width, h = bitmap.height, g = fromBase64Url(await grey(await (await fetch(url)).blob(), w, h));
    return at.map(([x, y]) => (g[Math.round(y * h) * w + Math.round(x * w)] < 128 ? 1 : 0)).join('');
  },
  screen(sizes: { w: number; h: number }[], words: boolean, names?: string[]) {
    key += 1;
    const doc: ShowDoc = { v: 1, title: 'Pieśń portu', language: 'pl', sheets: [], parts: [{ title: 'Pieśń portu', steps: words ? [{ label: '1', lines: [{ segs: [{ text: 'Świeć nam, gwiazdo,' }] }, { segs: [{ text: 'nad zatoką.' }] }] }] : [], sheets: (names ?? ['Partytura']).map((_, i) => i) }, { title: 'Dzwon', steps: [{ label: '1', lines: [{ segs: [{ text: 'Dzwon zawołał w białej mgle.' }] }] }] }] };
    flushSync(() => root.render(<ShowScreen key={key} doc={doc} book={book(sizes, names)} />));
  },
  sheet(sizes: { w: number; h: number }[]) { key += 1; flushSync(() => root.render(<main key={key} className="wk-root" style={{ padding: 16 }}><SheetPages book={book(sizes)} sheet={0} /></main>)); }
});
document.body.id = 'ready';
