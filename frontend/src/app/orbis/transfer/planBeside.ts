/** TRANSFER INTO ORBIS — the plan in a worker, so that the page goes on meanwhile. Where no worker can be had or it fails, here instead. */

import type { PlanWork } from './plan.worker';
import { planDraft, type PlanAsked, type Planned } from './planDraft';
import { planWorker } from './spawn';

/** A small draft is planned faster than a worker starts. */
const SMALL = 60;

export async function planBeside({ documents, handle, language, library, worldId }: PlanAsked): Promise<Planned> {
  const asked: PlanAsked = { documents, handle, language, library, worldId };
  const towers = documents.reduce((sum, d) => sum + (Array.isArray(d.towers) ? d.towers.length : 0), 0);
  if (typeof Worker === 'undefined' || towers < SMALL) return planDraft(asked);
  const beside = await new Promise<Planned | null>((done) => {
    try {
      const worker = planWorker();
      const end = (planned: Planned | null): void => { worker.terminate(); done(planned); };
      worker.onmessage = (e: MessageEvent<{ readonly planned?: Planned }>) => end(e.data.planned ?? null);
      worker.onerror = (e) => { e.preventDefault(); end(null); };
      worker.onmessageerror = () => end(null);
      const store = (globalThis as unknown as { __recreatioI18n: { app: string; here?: string | null; dicts: Record<string, unknown> } }).__recreatioI18n, lang = store.here ?? store.app;
      worker.postMessage({ asked, words: { app: lang, dicts: { [lang]: store.dicts[lang] } } } satisfies PlanWork);
    } catch { done(null); }
  });
  return beside ?? planDraft(asked);
}
