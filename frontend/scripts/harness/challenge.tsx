/**
 * 2026-12-24 (guardians order) — THE HARNESS PAGE of `app-wm-challenge-screen-check.mjs`: ChallengeRun / PersonTalk on the synthetic
 * world of `challengeWorld.ts`, inside the map's own run page (`.rg-page.rg-run`), with a fake learner and a fake host map.
 * Query: mode=challenge|talk · target=region|tower|foundation · key=<region or tower> · covers=0 (no `covers`) · known=<g,g> (groups
 * answered right before) · host=fake|none (none: no showMap — every moment over at once) · hold=1 (a moment waits for
 * `__h.release()`; the moment's line shows over a plain "map") · asks=<g,g> (talk) · dark=1 · 2026-12-25: choose=<all|groups>:<i>
 * (without hold: the fake map's answer to the start's choice) · bar=1 (the map's group bar over the run, as MapView has it) · keep=1
 * (this device's storage is not cleared: the last choice is offered again).
 * `window.__h`: records (answers), moments (with the spark's start and the start's choice), states, kept, learned, closed, done,
 * momentAnswer (what the fake map answers a moment: on, or { prefer }), pick(tower) (the host's arena picked a guardian: he asks next),
 * group(i) (the group bar chose group i: during a moment at once, else after "Dalej"), right(cardKey) → the right option's text.
 * 2026-12-25 — a moment behind the card (`behind`: the next question is already up) leaves the run page seen, as MapView does.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useMemo, useRef, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import '../../src/app/cogita/worldmap/regions/regions.css';
import { ChallengeMoment, ChallengeRun, type ChoiceOffer, type MapMoment, type MomentEnd } from '../../src/app/cogita/worldmap/play/ChallengeRun';
import { GroupBar } from '../../src/app/cogita/worldmap/play/GroupBar';
import { PersonTalk } from '../../src/app/cogita/worldmap/play/PersonTalk';
import { groupCards } from '../../src/app/cogita/worldmap/play/playModel';
import type { ChallengeMode, ChallengeState, ChallengeTarget } from '../../src/app/cogita/worldmap/model/challenge';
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
  moments: { kind: string; line: string; tower?: string; putOut?: string[]; gaveWay?: string[]; spark?: { x: number; y: number; score: number }; choose?: ChoiceOffer; behind?: boolean; at: number }[];
  states: { mode: ChallengeMode; active: number; queued: number | null; groups: number[]; tries: number; prefer: string | null; done: boolean; asked: number; ms: number; outs: Record<string, number>; guardians: Record<string, { lights: number; warm: number; grown: number; gaveWay: boolean }> }[];
  kept: Record<string, number>[];
  learned: { towers: readonly string[]; groups: readonly string[] }[];
  closed: number;
  done: number;
  momentAnswer: MomentEnd;
  release: () => void;
  pick: (tower: string) => void;
  group: (i: number) => void;
  right: (key: string) => string;
  ready: boolean;
}
const H: H = {
  records: [], moments: [], states: [], kept: [], learned: [], closed: 0, done: 0, momentAnswer: 'continue', release: () => undefined, pick: () => undefined,
  group: () => undefined, right: (key) => QUESTIONS.find((x) => x.key === key)?.options[0] ?? '', ready: false
};
(window as unknown as { __h: H }).__h = H;

const groupOf = new Map(QUESTIONS.map((x) => [x.key, x.group] as const));
const learner = {
  record(card: { key: string }, correctness: number, extras: { via?: string; ms?: number } = {}) {
    H.records.push({ key: card.key, group: groupOf.get(card.key) ?? card.key, correctness, ...extras });
    return { answer: { key: card.key, at: Date.now(), correctness }, snapshot: null } as never;
  },
  marks: () => [],
  spacing: undefined,
  holder: { kind: 'local' } as never,
  /* 2026-12-27 — a tower won without a mistake is stored as a run (its star) */
  keepRun: async (r: { place: string; cards: number; firstTry: number }) => { ((window as unknown as { __runs?: unknown[] }).__runs ??= []).push(r); }
};

const summary = (s: ChallengeState): H['states'][number] => ({
  mode: s.mode, active: s.active, queued: s.queued, groups: s.groups.map((g) => g.towers.length), tries: s.tries, prefer: s.prefer, done: s.done, asked: s.asked, ms: s.ms, outs: Object.fromEntries(s.outs),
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
  /* 2026-12-25 — the map's group bar (as MapView): during a moment a choice ends it with { group } (at once); while a question is
     open it goes to the run (`group`) and its segment says "next" until that group asks. */
  const [cs, setCsH] = useState<ChallengeState | null>(null);
  const [groupReq, setGroupReq] = useState<{ index: number; n: number } | null>(null);
  const [groupNext, setGroupNext] = useState<number | null>(null);
  H.group = (i) => {
    /* a moment behind the card (the next question is up) is one while a question is open, as in MapView */
    if (moment !== null && moment.behind !== true) { if (moment.choose === undefined) end({ group: i }); return; }
    setGroupNext(i);
    setGroupReq((x) => ({ index: i, n: (x?.n ?? 0) + 1 }));
  };
  const nameOf = (id: string): string => NAMES.get(id) ?? id;
  const kind = (q.get('target') ?? 'region') as ChallengeTarget['kind'];
  const key = q.get('key') ?? (kind === 'region' ? 'r:ojcowie' : 'jozef');
  const target: ChallengeTarget = kind === 'region' ? { kind: 'region', region: key } : kind === 'tower' ? { kind: 'tower', tower: key } : { kind: 'foundation', tower: key };
  const end = (e: MomentEnd | void): void => { const r = resolver.current; resolver.current = null; setMoment(null); r?.(e); };
  H.release = () => end(H.momentAnswer);
  const showMap = q.get('host') === 'none' ? undefined : (m: MapMoment): Promise<MomentEnd | void> => {
    H.moments.push({ kind: m.kind, line: m.line, ...(m.tower === undefined ? {} : { tower: m.tower }), ...(m.effect === undefined ? {} : { putOut: m.effect.putOut.map((x) => x.group), gaveWay: [...m.effect.gaveWay] }), ...(m.spark === undefined ? {} : { spark: m.spark }), ...(m.choose === undefined ? {} : { choose: m.choose }), ...(m.behind === true ? { behind: true, at: performance.now() } : { at: performance.now() }) });
    return new Promise((resolve) => {
      if (q.get('hold') === '1') { resolver.current = resolve; setMoment(m); return; }
      const ch = q.get('choose');
      if (m.choose !== undefined && ch !== null) { const [md, gi] = ch.split(':'); resolve({ group: Number(gi ?? 0), mode: md === 'all' ? 'all' : 'groups' }); return; }
      resolve(H.momentAnswer);
    });
  };
  H.ready = true;
  if (!open) return <p data-h-closed="">closed</p>;
  return (
    <div className="h-stage">
      <div className="h-map" aria-hidden="true" />
      {q.get('bar') === '1' && cs !== null && cs.groups.length > 1 && !cs.done && moment?.choose === undefined && (
        <div className="h-bar"><GroupBar cs={cs} nameOf={nameOf} next={groupNext ?? cs.queued} onPick={(i) => H.group(i)} /></div>
      )}
      {moment !== null && <div className="h-moment"><ChallengeMoment moment={moment} onEnd={end} /></div>}
      <section className={`rg-page rg-run${moment !== null && moment.behind !== true ? ' h-away' : ''}`} role="dialog" aria-label={nameOf(key)}>
        {q.get('mode') === 'talk'
          ? <PersonTalk id="ep:rebeka" name="Rebeka" asks={list('asks')} covers={w.covers} learner={learner as never} cardsByGroup={byGroup} colour="hsl(12 52% 56%)"
              {...(q.get('welcome') === null ? {} : { welcome: q.get('welcome') })} onDone={() => { H.done += 1; }} onClose={() => { H.closed += 1; setOpen(false); }} />
          : <ChallengeRun world={w} model={{ world: mw, state, keep: async (c) => { H.kept.push({ ...c }); } }} learner={learner as never} cardsByGroup={byGroup}
              nameOf={nameOf} target={target} {...(showMap === undefined ? {} : { showMap })} {...(pick === null ? {} : { pick })} {...(groupReq === null ? {} : { group: groupReq })}
              onState={(s) => { H.states.push(summary(s)); setCsH(s); if (s.queued === null && groupNext !== null && (s.active === groupNext || s.mode === 'all')) setGroupNext(null); }}
              onLearn={(towers, groups) => { H.learned.push({ towers, groups }); }} onClose={() => { H.closed += 1; setOpen(false); }} />}
      </section>
    </div>
  );
}

document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
createRoot(document.getElementById('root')!).render(createElement(Catch, null, createElement(App)));
