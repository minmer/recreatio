/**
 * The plan of a transfer beside the page (`planBeside.ts`): for 2,000 towers it is a second of work in one piece. A worker has no words of its own,
 * so those of the language now come along; they have to lie there before anything of the app is loaded.
 */

import type { PlanAsked } from './planDraft';

export interface PlanWork { readonly asked: PlanAsked; readonly words: { readonly app: string; readonly dicts: unknown } }

self.addEventListener('message', (event: MessageEvent<PlanWork>) => {
  const { asked, words } = event.data;
  const here = globalThis as unknown as { window?: unknown; __recreatioI18n?: unknown };
  /* The development server's modules ask for a window. */
  here.window ??= self;
  here.__recreatioI18n = { ...words, loading: {}, loader: null, version: 0, listeners: new Set() };
  void import('./planDraft').then((m) => m.planDraft(asked)).then((planned) => { self.postMessage({ planned }); }, (e: unknown) => { self.postMessage({ failed: e instanceof Error ? e.message : String(e) }); });
});
