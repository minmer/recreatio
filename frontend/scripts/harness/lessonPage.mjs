/**
 * 2026-12-26 — the page of `lessonDesk.tsx`, bundled, with the small world of `lessonWorld.mjs` in it, and the page `beside.html` that shows
 * several of its views over ONE stream (`?` + views, comma separated) — for the two checks of the desk. `room(b)`: what a teacher and a
 * class do there, with real taps.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)).split('\\').join('/');

export async function buildLessonPage(outDir, world, setup = () => undefined) {
  mkdirSync(outDir, { recursive: true });
  const page = await buildPage(outDir, 'lessondesk', join(HERE, 'lessonDesk.tsx'), {
    setup, lang: 'en', pre: `window.__world = ${JSON.stringify(world).replaceAll('</', '<\\/')};`, body: 'margin:0;padding:0',
    alias: [[/^\.\.?\/(media\/)?mediaStore$/, `${HERE}/stubPictures.ts`], [/maplibre-gl-worker\.mjs\?url$/, `${HERE}/stubMapWorker.ts`]]
  });
  const beside = join(outDir, 'beside.html');
  writeFileSync(beside, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;display:flex;gap:16px;align-items:flex-start;background:#8a8f98}iframe{border:0;border-radius:12px;background:#fff;flex:none}</style></head><body><script>
window.__bus = { events: [], state: 'running', listen: new Set(), seq: 0 };
var q = new URLSearchParams(location.search), size = { desk: [390, 844], play: [390, 844], code: [390, 844], screen: [1280, 720] };
q.get('views').split(',').forEach(function (v) {
  var f = document.createElement('iframe'); f.name = v; f.id = 'f-' + v; f.width = size[v][0]; f.height = size[v][1];
  f.src = 'lessondesk.html?view=' + (v === 'code' ? 'play&code=1' : v) + '&' + (q.get('more') || ''); document.body.appendChild(f);
});
</script></body></html>`);
  return { page, beside };
}

/** A teacher and a class in a page of the harness (`frame`: the name of a frame of `beside.html`). */
export function room(b, frame = null) {
  const doc = frame === null ? 'document' : `document.getElementById('f-${frame}').contentDocument`;
  const win = frame === null ? 'window' : `document.getElementById('f-${frame}').contentWindow`;
  const api = {
    doc, win,
    at: () => b.eval(`${doc}.querySelector('[data-desk]')?.dataset.deskAt.split(':').pop()`),
    text: (sel = 'body') => b.eval(`(${doc}.querySelector(${JSON.stringify(sel)})?.innerText ?? '')`),
    has: (sel) => b.eval(`${doc}.querySelector(${JSON.stringify(sel)}) !== null`),
    /** The place of an element in the window, after it was brought into view. */
    async place(sel) {
      return JSON.parse(await b.eval(`(() => { const e = ${doc}.querySelector(${JSON.stringify(sel)}); if (e === null) return 'null'; const r0 = e.getBoundingClientRect(); const H = ${win}.innerHeight;
        if (r0.top < 0 || r0.bottom > H - 90 && e.closest('[data-desk-page]') !== null) e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(); const f = ${frame === null ? '{ left: 0, top: 0 }' : `document.getElementById('f-${frame}').getBoundingClientRect()`};
        return JSON.stringify({ x: f.left + r.left + r.width / 2, y: f.top + r.top + r.height / 2, w: r.width, h: r.height, off: e.disabled === true }); })()`));
    },
    /** A tap with a finger, at the place where the element stands. */
    async tap(sel) {
      const p = await api.place(sel);
      if (p === null) throw new Error(`nothing to tap: ${sel}`);
      if (p.off) throw new Error(`cannot be tapped now: ${sel}`);
      await b.touch('touchStart', [[p.x, p.y]]);
      await b.touch('touchEnd', []);
      await b.sleep(120);
      return p;
    },
    /** The page itself is there (20 MB, and the machine may be busy): this waits long, so that every wait after it can stay short and measures the lesson. */
    loaded: (sel = '[data-desk]') => b.until(`(${doc}?.querySelector(${JSON.stringify(sel)}) ?? null) !== null`, 90000),
    /** Until the class stands at this step and the player has followed. */
    arrive: (step, ms = 6000) => b.until(`(() => { const d = ${doc}.querySelector('[data-desk]'); return d !== null && (d.dataset.deskAt === ${JSON.stringify(step)} || d.dataset.deskAt.endsWith(${JSON.stringify(`:${step}`)})) && d.dataset.deskSynced === '1'; })()`, ms),
    async next(step) { await api.tap('[data-desk-next]'); return api.arrive(step); },
    go: async (step) => { await api.tap(`[data-desk-step$=${JSON.stringify(`:${step}`)}] .cg-desk-go`); return api.arrive(step); },
    vote: (who, given, letter = false) => b.eval(`${win}.__room.vote(${JSON.stringify(who)}, ${JSON.stringify(given)}, ${letter})`),
    asked: () => b.until(`${doc}.querySelector('[data-desk-vote], [data-desk-ways]') !== null`, 5000),
    counted: (n) => b.until(`${doc}.querySelector('[data-desk-votes="${n}"]') !== null`, 5000),
    async close() { await api.tap('[data-desk-close]'); return b.until(`${doc}.querySelector('[data-desk-close]') === null`, 5000); },
    last: async (kind) => JSON.parse(await b.eval(`JSON.stringify(${win}.__room.last(${JSON.stringify(kind)}))`)),
    steps: async () => JSON.parse(await b.eval(`JSON.stringify(${win}.__room.steps())`)),
    kinds: async () => JSON.parse(await b.eval(`JSON.stringify(${win}.__room.kinds())`)),
    stream: () => b.eval(`${win}.__room.stream()`),
    marks: async () => JSON.parse(await b.eval(`JSON.stringify([...${doc}.querySelectorAll('[data-desk-step]')].map((e) => e.dataset.deskStep.split(':').pop() + ' ' + e.dataset.deskState))`))
  };
  return api;
}
