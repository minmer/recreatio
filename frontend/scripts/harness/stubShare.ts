/** 2026-12-31 — for `harness/shareLive.tsx`: the switch, and what a yes writes into the collection. */
const G = globalThis as never as { __trial: boolean; __asked: string[] };
/* core/trials */
export const TRIALS = ['orbis-filters', 'sources'] as const;
export const trialOn = (): boolean => G.__trial;
export const useTrial = trialOn;
export const setTrial = (): boolean => false;
/* liturgy/persistence: the yes of the edition goes into its own data */
export const commitImport = async (_store: unknown, doc: { entities: readonly { id: string; permitted_usage: readonly string[] }[] }): Promise<void> => { for (const e of doc.entities) G.__asked.push(`WRITE ${e.id} ${e.permitted_usage.join(',')}`); };
