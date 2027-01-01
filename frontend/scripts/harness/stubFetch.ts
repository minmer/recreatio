/** 2026-12-31 — for `harness/fetchPlace.tsx`: which device this is, who is there, what is open in the tab, and the way of the app to a website. */
import type { Wire } from '../../src/app/library/fetch/request';
import type { LibraryStore } from '../../src/app/library/libraryStore.ts';

export * from '../../src/app/core/platform.ts';
const q = new URLSearchParams(location.search), G = globalThis as never as { __stores: LibraryStore[]; __app: Wire };
export const native: boolean = q.get('app') === '1';
/* library/fetch/appWire */
export const appWire: Wire = (url, limits) => G.__app(url, limits);
