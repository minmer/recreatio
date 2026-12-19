/** 2026-12-20 — the episode player alone, on a small synthetic base in memory (`app-story-end-check.mjs`): ?ep=<name>. Nothing is stored. */
import { createRoot } from 'react-dom/client';
import { CogitaContext } from '../../src/app/cogita/ui';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { EpisodePlayer } from '../../src/app/cogita/episode/EpisodePlayer';
import { episodesOf } from '../../src/app/cogita/episode/episodeLib';

const win = window as unknown as Record<string, unknown>;
void (async () => {
  const made = await memoryBase(win.__world as never);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const name = new URLSearchParams(location.search).get('ep') ?? '';
  const ep = episodesOf(lib).find((e) => e.name === name)!;
  /* A learner who only remembers what he is told. */
  const records: { entity?: string; via?: string; correctness: number }[] = [];
  win.__records = records;
  const learner = {
    progress: { positions: new Map(), answers: [] }, spacing: undefined, marks: () => [], subscribe: () => () => undefined,
    record: (card: { entity?: string }, correctness: number, more: { via?: string }) => { records.push({ entity: lib.entry(card.entity ?? '')?.data._ref as string, via: more.via, correctness }); },
    keepPosition: async () => undefined, keepValues: async () => undefined
  };
  createRoot(document.getElementById('root')!).render(
    <CogitaContext.Provider value={{ lib, name: 'Test', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, href: () => '#' } as never}>
      <EpisodePlayer episode={ep} mode="learn" learner={learner as never} onClose={() => undefined} />
    </CogitaContext.Provider>
  );
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); });
