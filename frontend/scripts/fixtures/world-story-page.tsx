/**
 * 2026-12-23 (STORY, WORKBENCH-ORDER.md C.6, ledger W20) — THE HARNESS PAGE of the story drive (`scripts/world-stage-drive.mjs`, part
 * "story"): the synthetic fixture `world-story.json` imported into memory by the app's own import (`memoryBase`: planImport +
 * applyImport into a store that seals and sends nothing), the real world screen (`WorldScreen` → `WorldLandscape`) over it, and a real
 * local learner of this page only (nothing stored anywhere else, no network, nothing of a real world).
 *
 * Query (read before the page, see `pre` in the drive): gfx=full|simple · motion=full|reduced|off · labway=approach|soft · wmdebug=1.
 * `window.__ws`: the base, the learner, the ids of the fixture's things by their lasting names (`@wst/…`).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/play/challenge.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import doc from './world-story.json';
import { memoryBase, type MemoryBase } from '../../src/app/cogita/memoryBase';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';
import { Learner } from '../../src/app/cogita/learn';
import { RECOMMENDED_LEVELS } from '../../src/app/cogita/worldmap/wmRuns';
import type { Card } from '../../src/app/cogita/cardBasics';
import { WorldScreen } from '../../src/app/cogita/worldmap/WorldScreen';
import '../harness/pressStart';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const LONG = {
  prompt: 'Why does the lamp in the kitchen go out when the switch on the wall is turned, although the wire to the lamp is still joined to the power station outside the town?',
  options: ['Because the circuit is open at the switch and no charge can go around any more', 'Because the switch takes the whole voltage of the power station into itself and keeps it there',
    'Because the wire between the switch and the lamp is too long for the small current', 'Because the charge in the lamp has been used up and has to be brought anew'],
  explanation: 'A switch opens the circuit: the voltage is still there, but nothing can flow around.'
};
/** calc=1 (2026-12-27) — the first tower asks for numbers, as physics does: a long prompt with TeX; what is written about the calculator differs. */
const HAIR = 'Włos ma grubość $d$. $d$ = 0,000063 m. Ile to mikrometrów? Podaj samą liczbę i pamiętaj, że $1\\,\\mathrm{\\mu m} = 10^{-6}\\,\\mathrm{m}$.';
const CALC: readonly Record<string, unknown>[] = [{ calculator: true }, { mode: 'calculator' }, { calculator: false }, { mode: 'estimate' }, { calculator: false, mode: 'mental' }];
const H = window as never as { __ws: Record<string, unknown> };
H.__ws = {};

function Page() {
  const [base, setBase] = useState<MemoryBase | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [cards, setCards] = useState<readonly Card[] | null>(null);
  const [learner, setLearner] = useState<Learner | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      /* levels=1: the recommended levels (a tower is conquered, `run`), as a new base has them. */
      const q = new URLSearchParams(location.search);
      const levels = q.get('levels') === '1' ? { ...doc, settings: [{ ...doc.settings[0], levelsSetup: RECOMMENDED_LEVELS }] } : doc;
      /* long=1: the first tower's question is long, as real ones are (a card taller than a phone's half). */
      const world = q.get('long') === '1' ? { ...levels, entities: levels.entities.map((e) => (e.ref !== '@wst/q/voltage' ? e : { ...e, data: { ...e.data, ...LONG } })) } : levels;
      const first = world.entities.find((e) => e.ref === '@wst/q/voltage')!;
      const numbers = q.get('calc') !== '1' ? world : { ...world, entities: world.entities.flatMap((e) => (e.ref !== '@wst/q/voltage' ? [e] : CALC.map((c, i) => {
        const { options: _o, correct: _c, ...rest } = first.data as Record<string, unknown>;
        return { ...first, ref: i === 0 ? first.ref : `${first.ref}-${i}`, data: { ...rest, form: 'number', answers: ['63'], tolerance: 0.5, unit: 'µm', ...c, prompt: `(${i + 1}) ${HAIR}` } };
      }))) };
      const b = await memoryBase(numbers as typeof world, { libraryId: 'wstory00-0000-4000-8000-000000000001', areaId: 'wstory-area' });
      if (!alive) return;
      if ('error' in b) { setFailed(b.error); return; }
      const { cards: made } = await b.lib.cards('world-story');
      const l = new Learner(b.lib.libraryId, { kind: 'local', id: `world-story-${Date.now()}` }, null);
      const ids: Record<string, string> = {};
      for (const e of b.lib.store.all()) { const r = e.data._ref; if (typeof r === 'string' && r !== '') ids[`@${r}`] = e.id; }
      Object.assign(H.__ws, { base: b, learner: l, warnings: b.warnings, ids, cards: made.length });
      setBase(b); setCards(made); setLearner(l);
    })().catch((e: unknown) => { if (alive) setFailed(String(e)); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { document.documentElement.dataset.mode = 'light'; }, []);
  if (failed !== null) return <pre id="err" data-ws-failed="">{failed}</pre>;
  if (base === null || learner === null) return <p data-ws-loading="">…</p>;
  const ctx: CogitaCtx = {
    lib: base.lib, name: base.name, writes: false, me: null, who: null, keyIn: async () => undefined, keyOf: async () => undefined,
    href: (...tail: string[]) => `#/ws/${tail.join('/')}`, learner, learnerLoading: null, learnerStatus: { status: 'ready', failed: null, retry: () => undefined }
  } as never;
  return (
    <CogitaContext.Provider value={ctx}>
      <div className="cg" data-harness="world-story"><WorldScreen trail={[]} learner={learner} cards={cards} /></div>
    </CogitaContext.Provider>
  );
}

createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(Page)));
