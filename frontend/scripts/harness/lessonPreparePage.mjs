/** 2026-12-26 — the page of `lessonPrepare.tsx`, bundled, with the small world of `lessonWorld.mjs` in it. */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)).split('\\').join('/');

export const buildPreparePage = (outDir, world, lang = 'en') => buildPage(outDir, 'lessonprepare', join(HERE, 'lessonPrepare.tsx'), {
  lang, pre: `window.__world = ${JSON.stringify(world).replaceAll('</', '<\\/')};`, body: 'margin:0;padding:12px',
  alias: [
    [/^\.\.?\/(media\/)?mediaStore$/, `${HERE}/stubPictures.ts`], [/maplibre-gl-worker\.mjs\?url$/, `${HERE}/stubMapWorker.ts`],
    [/^(\.\.\/)+areas\/area$/, `${HERE}/stubAreaKeys.ts`], [/^(\.\.?\/)+classes\/classes$/, `${HERE}/stubClasses.ts`]
  ]
});
