/**
 * 2026-12-20 — the episode player alone, on a small synthetic base in memory (`app-story-end-check.mjs`): ?ep=<name>. Nothing is stored.
 * 2026-12-25 — `place=run`: inside the world's place for a run (`WorldLandscape.tsx` `cg-wm-runplace … is-run`, with `useRunFit`: the zoom
 * and the wide mode of a full screen), as a story stands on the world screen; `dark=1`: the dark mode.
 */
import { createRoot } from 'react-dom/client';
import { useRef, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import '../../src/app/ui/stage/stage.css';
import { CogitaContext } from '../../src/app/cogita/ui';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { EpisodePlayer } from '../../src/app/cogita/episode/EpisodePlayer';
import { episodesOf } from '../../src/app/cogita/episode/episodeLib';
import { InFullFrame } from '../../src/app/ui/FullFrame';
import { useRunFit } from '../../src/app/cogita/worldmap/wmRunFit';

const win = window as unknown as Record<string, unknown>;

/** The world's place for a run, as `WorldLandscape.tsx` builds it (a layer of the stage, the whole window). */
function RunPlace({ children }: { readonly children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useRunFit(ref, true);
  return (
    <div className="wk-stage-places" style={{ position: 'fixed', inset: 0 }}>
      <div className="wk-stage-layer">
        <div className="wk-stage-body">
          <InFullFrame.Provider value>
            <div ref={ref} className="cg-wm-runplace cg-wm-fullview is-page is-run" data-full-view="run">
              <div className="cg-wm-runzoom"><div className="cg-ls-run" data-world-running="episode">{children}</div></div>
            </div>
          </InFullFrame.Provider>
        </div>
      </div>
    </div>
  );
}

void (async () => {
  const q = new URLSearchParams(location.search);
  document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
  const made = await memoryBase(win.__world as never);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const name = q.get('ep') ?? '';
  const ep = episodesOf(lib).find((e) => e.name === name)!;
  /* A learner who only remembers what he is told. */
  const records: { entity?: string; via?: string; correctness: number }[] = [];
  win.__records = records;
  const learner = {
    progress: { positions: new Map(), answers: [] }, spacing: undefined, marks: () => [], subscribe: () => () => undefined,
    record: (card: { entity?: string }, correctness: number, more: { via?: string }) => { records.push({ entity: lib.entry(card.entity ?? '')?.data._ref as string, via: more.via, correctness }); },
    keepPosition: async () => undefined, keepValues: async () => undefined
  };
  const player = <EpisodePlayer episode={ep} mode="learn" learner={learner as never} onClose={() => undefined} />;
  createRoot(document.getElementById('root')!).render(
    <CogitaContext.Provider value={{ lib, name: 'Test', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, href: () => '#' } as never}>
      {q.get('place') === 'run' ? <RunPlace>{player}</RunPlace> : player}
    </CogitaContext.Provider>
  );
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); });
