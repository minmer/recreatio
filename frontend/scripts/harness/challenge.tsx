/**
 * 2026-12-24 (guardians order) — THE HARNESS PAGE of `app-wm-challenge-screen-check.mjs`: ChallengeRun / PersonTalk on the synthetic
 * world of `challengeWorld.ts`, inside the map's own run page (`.rg-page.rg-run`), with a fake learner and a fake host map.
 * Query: mode=challenge|talk · target=region|tower|foundation · key=<region or tower> · covers=0 (no `covers`) · known=<g,g> (groups
 * answered right before) · host=fake|none (none: no showMap — every moment over at once) · hold=1 (a moment waits for
 * `__h.release()`; the moment's line shows over a plain "map") · asks=<g,g> (talk) · dark=1.
 * `window.__h`: records (answers), moments (with the spark's start), states, kept, learned, closed, done, momentAnswer (what the fake
 * map answers a moment: on, or { prefer }), pick(tower) (the host's arena picked a guardian: he asks next), right(cardKey) → the right
 * option's text.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useMemo, useRef, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import '../../src/app/cogita/worldmap/regions/regions.css';
import { ChallengeMoment, ChallengeRun, type MapMoment, type MomentEnd } from '../../src/app/cogita/worldmap/play/ChallengeRun';
import { PersonTalk } from '../../src/app/cogita/worldmap/play/PersonTalk';
import { groupCards } from '../../src/app/cogita/worldmap/play/playModel';
import type { ChallengeState, ChallengeTarget } from '../../src/app/cogita/worldmap/model/challenge';
import { challengeWorld, cardsOf, modelWorld, NAMES, QUESTIONS, stateOf } from './challengeWorld';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const list = (k: string): string[] => (q.get(k) ?? '').split(',').map((s) => s.trim()).filter((s) => s !== '');
const NOW = Date.now();

interface H {
  records: { key: string; group: string; correctness: number; via?: string; ms?: number }[];
  moments: { kind: string; line: string; tower?: string; putOut?: string[]; gaveWay?: string[]; spark?: { x: number; y: number; score: number } }[];
  states: { stage: number; prefer: string | null; done: boolean; asked: number; ms: number; outs: Record<string, number>; guardians: Record<string, { lights: number; warm: number; grown: number; gaveWay: boolean }> }[];
  kept: Record<string, number>[];
  learned: { towers: readonly string[]; groups: readonly string[] }[];
  closed: number;
  done: number;
  momentAnswer: MomentEnd;
  release: () => void;
  pick: (tower: string) => void;
  right: (key: string) => string;
  ready: boolean;
}
const H: H = {
  records: [], moments: [], states: [], kept: [], learned: [], closed: 0, done: 0, momentAnswer: 'continue', release: () => undefined, pick: () => undefined,
  right: (key) => QUESTIONS.find((x) => x.key === key)?.options[0] ?? '', ready: false
};
(window as unknown as { __h: H }).__h = H;

const groupOf = new Map(QUESTIONS.map((x) => [x.key, x.group] as const));
const learner = {
  record(card: { key: string }, correctness: number, extras: { via?: string; ms?: number } = {}) {
    H.records.push({ key: card.key, group: groupOf.get(card.key) ?? card.key, correctness, ...extras });
    return { answer: { key: card.key, at: Date.now(), correctness }, snapshot: null } as never;
  },
  marks: () => [],
  spacing: undefined
};

const summary = (s: ChallengeState): H['states'][number] => ({
  stage: s.stage, prefer: s.prefer, done: s.done, asked: s.asked, ms: s.ms, outs: Object.fromEntries(s.outs),
  guardians: Object.fromEntries([...s.guardians].map(([k, g]) => [k, { lights: g.lights.length, warm: g.lights.filter((l) => l.warm).length, grown: g.grown, gaveWay: g.gaveWay }]))
});

function App() {
  const mw = useMemo(() => modelWorld(q.get('covers') !== '0'), []);
  const w = useMemo(() => challengeWorld(mw), [mw]);
  const state = useMemo(() => stateOf(mw, list('known'), NOW), [mw]);
  const cards = useMemo(() => cardsOf(), []);
  const byGroup = useMemo(() => groupCards(cards as never) as never, [cards]);
  const [moment, setMoment] = useState<MapMoment | null>(null);
  const resolver = useRef<((e: MomentEnd | void) => void) | null>(null);
  const [open, setOpen] = useState(true);
  const [pick, setPick] = useState<{ tower: string; n: number } | null>(null);
  H.pick = (tower) => setPick((x) => ({ tower, n: (x?.n ?? 0) + 1 }));
  const nameOf = (id: string): string => NAMES.get(id) ?? id;
  const kind = (q.get('target') ?? 'region') as ChallengeTarget['kind'];
  const key = q.get('key') ?? (kind === 'region' ? 'r:ojcowie' : 'jozef');
  const target: ChallengeTarget = kind === 'region' ? { kind: 'region', region: key } : kind === 'tower' ? { kind: 'tower', tower: key } : { kind: 'foundation', tower: key };
  const end = (e: MomentEnd | void): void => { const r = resolver.current; resolver.current = null; setMoment(null); r?.(e); };
  H.release = () => end(H.momentAnswer);
  const showMap = q.get('host') === 'none' ? undefined : (m: MapMoment): Promise<MomentEnd | void> => {
    H.moments.push({ kind: m.kind, line: m.line, ...(m.tower === undefined ? {} : { tower: m.tower }), ...(m.effect === undefined ? {} : { putOut: m.effect.putOut.map((x) => x.group), gaveWay: [...m.effect.gaveWay] }), ...(m.spark === undefined ? {} : { spark: m.spark }) });
    return new Promise((resolve) => {
      if (q.get('hold') === '1') { resolver.current = resolve; setMoment(m); return; }
      resolve(H.momentAnswer);
    });
  };
  H.ready = true;
  if (!open) return <p data-h-closed="">closed</p>;
  return (
    <div className="h-stage">
      <div className="h-map" aria-hidden="true" />
      {moment !== null && <div className="h-moment"><ChallengeMoment moment={moment} onEnd={end} /></div>}
      <section className={`rg-page rg-run${moment !== null ? ' h-away' : ''}`} role="dialog" aria-label={nameOf(key)}>
        {q.get('mode') === 'talk'
          ? <PersonTalk id="ep:rebeka" name="Rebeka" asks={list('asks')} covers={w.covers} learner={learner as never} cardsByGroup={byGroup} colour="hsl(12 52% 56%)"
              {...(q.get('welcome') === null ? {} : { welcome: q.get('welcome') })} onDone={() => { H.done += 1; }} onClose={() => { H.closed += 1; setOpen(false); }} />
          : <ChallengeRun world={w} model={{ world: mw, state, keep: async (c) => { H.kept.push({ ...c }); } }} learner={learner as never} cardsByGroup={byGroup}
              nameOf={nameOf} target={target} {...(showMap === undefined ? {} : { showMap })} {...(pick === null ? {} : { pick })} onState={(s) => H.states.push(summary(s))}
              onLearn={(towers, groups) => { H.learned.push({ towers, groups }); }} onClose={() => { H.closed += 1; setOpen(false); }} />}
      </section>
    </div>
  );
}

document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
