/** 2026-12-28 — bundles `harness/showcase.tsx`: the public collection comes from memory (`stubPageWide.ts`), knowledge bases from `__stores` (`stubPageLibrary.ts`);
 * the board itself is a stand-in (`stubSermonBoards.tsx`), or with `boards: true` the real one. */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

export const buildShowcase = (outDir, { lang = 'pl', pre = '', boards = false } = {}) => buildPage(outDir, 'showcase', join(HERE, 'showcase.tsx'), {
  lang, pre, body: 'margin:0',
  setup: (b) => {
    if (!boards) b.onResolve({ filter: /boards\/ui\/SermonBoards$/ }, () => ({ path: join(HERE, 'stubSermonBoards.tsx') }));
    b.onResolve({ filter: /library\/libraryOpen$/ }, (a) => (/[\\/]roomOpen\.ts$/.test(a.importer) ? { path: join(HERE, 'stubPageWide.ts') } : /[\\/]boards[\\/]bases\.ts$/.test(a.importer) ? { path: join(HERE, 'stubPageLibrary.ts') } : undefined));
  }
});
