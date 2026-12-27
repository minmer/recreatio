/**
 * 2026-12-19 (owner: „a loading part, so that we see the world itself loading, then what the person has — and say what loads right
 * now; nothing to enter before everything is there") — THE LOADING LAYER OF THE WORLD SCREEN. One look at every level that loads
 * (the store in `LearnView`, the map's program in `CogitaHome`, the questions in `WorldScreen`, the build and the first picture in
 * `WorldLandscape`): the same four phases (`worldLoad.ts`), the same card — a hand-over between them never flashes, because the
 * session remembers that the layer is already up. Inline (before the map exists: a box of the map's height) or over the map (the map
 * builds up behind it, dimmed and inert). No layer at all for loads under `SHOW_AFTER_MS`.
 *
 * <code>
 *   each phase   waiting / now / done ✓ (with its measured time) / failed (what failed + „Spróbuj ponownie" for that phase) / not needed
 *   the bar      a real fraction where the loader counts (entries, answers), otherwise an indeterminate bar for that phase only
 *   actions      what is safe without the drawn map, given by the host once its data is there (the review first)
 *   offline      no network: says that the copies kept on this device are used
 * </code>
 */

import { Component, useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { fmtNumber, useT, type T } from '../../core/i18n';
import { currentPhase } from '../../core/loading';
import { useOffline } from '../../core/reach';
import { LoadPanel } from '../../ui/LoadPanel';
import { setStage, useEarlyHeld } from '../early/earlyStage';
import { isDocKind } from '../kinds';
import type { LearnerLoading } from '../holders';
import type { Learner } from '../learn';
import type { CogitaCtx } from '../ui';
import { allDone, NO_FACTS, phasesOf, worldScreenLoadId, type LoadFacts, type Phase, type PhaseId } from './worldLoad';
import { loadBegun, mapFailed } from './wmTelemetry';
import './worldLoading.css';

/** Whose progress loads: the own, a place's (a link), or a named person's. */
export type Whose = { readonly kind: 'own' } | { readonly kind: 'seat' } | { readonly kind: 'other'; readonly name: string };

/** Whose progress a learner holds: a place (a link) or the own account. */
export const whoseOf = (learner: Learner | null): Whose => (learner?.holder.kind === 'seat' ? { kind: 'seat' } : { kind: 'own' });

/** The learner's part of the facts, from what the Nauka knows (`CogitaCtx.learnerStatus`, `learnerLoading`) and the learner itself. */
export function learnerFactsOf(status: CogitaCtx['learnerStatus'], loading: LearnerLoading | null | undefined, learner: Learner | null): LoadFacts['learner'] {
  if (learner !== null) return { status: 'ready', answers: learner.progress.answers.size };
  if (status == null) return loading != null ? { status: 'loading', done: loading.done, total: loading.total } : { status: 'none' };
  if (status.status === 'failed') return { status: 'failed', error: status.failed ?? '' };
  if (status.status === 'none' || status.status === 'ready') return { status: 'none' };
  return { status: 'loading', done: loading?.done ?? 0, total: loading?.total ?? null };
}

const ENTRIES = new WeakMap<object, { readonly revision: number; readonly n: number }>();
/** How many entries the base has (documents not counted) — the same number as the base's header. Kept per revision. */
export function entriesOf(store: { readonly revision: number; all(): readonly { readonly kind: string }[] }): number {
  const had = ENTRIES.get(store);
  if (had !== undefined && had.revision === store.revision) return had.n;
  const n = store.all().filter((e) => !isDocKind(e.kind)).length;
  ENTRIES.set(store, { revision: store.revision, n });
  return n;
}

export interface WorldLoadingProps {
  /** The world screen (one session per id: the base and its view). */
  readonly id: string;
  readonly facts: LoadFacts;
  readonly whose?: Whose;
  /** A retry per failed phase. */
  readonly retry?: Partial<Record<PhaseId, () => void>>;
  /** What can be done while waiting (only what is valid without the drawn map). */
  readonly actions?: ReactNode;
  /** `inline`: instead of the map (it does not exist yet); `over`: over the map building up behind. */
  readonly mode: 'inline' | 'over';
  /** The gate opened: the layer fades out (it lets everything through already). */
  readonly leaving?: boolean;
}

/** No network right now (the kept copies are used) — one answer for the whole app (`core/reach.ts`). */
export { useOffline };

export function phaseTitle(t: T, id: PhaseId, whose: Whose | undefined): string {
  if (id !== 'progress') return t(`cogitaWorldLoad.phase.${id}`);
  if (whose?.kind === 'seat') return t('cogitaWorldLoad.phase.progressSeat');
  if (whose?.kind === 'other') return t('cogitaWorldLoad.phase.progressOf', { name: whose.name });
  return t('cogitaWorldLoad.phase.progress');
}

const lineText = (t: T, p: Phase): string => {
  const vars: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(p.line.vars ?? {})) vars[k] = typeof v === 'number' && k !== 'count' ? fmtNumber(v, undefined, t.lang) : v;
  return t(`cogitaWorldLoad.${p.line.key}`, vars);
};

export function WorldLoading({ id, facts, whose, retry, actions, mode, leaving = false }: WorldLoadingProps) {
  const t = useT();
  const phases = useMemo(() => phasesOf(facts), [facts]);
  /* 2026-12-26 — what loads is told to the question one may answer meanwhile (`early/EarlyQuestion.tsx`); over the map it stands in this card. */
  const held = useEarlyHeld(id);
  const now = currentPhase(phases);
  const line = now === null ? '' : lineText(t, now);
  const state = leaving || allDone(phases) ? 'ready' : now?.status === 'failed' ? 'failed' : 'loading';
  const fraction = now?.fraction ?? null;
  useEffect(() => { setStage(id, { state, line, fraction }); }, [id, state, line, fraction]);
  const slot = useCallback((el: HTMLDivElement | null) => setStage(id, { slot: el }), [id]);
  /* 2026-12-27 — how long it takes on this device, or what failed (`wmTelemetry.ts`). */
  useEffect(() => loadBegun(id), [id]);
  const failedPhase = now?.status === 'failed' ? now.id : null;
  useEffect(() => { if (failedPhase !== null) mapFailed(`phase-${failedPhase}`); }, [failedPhase]);
  return (
    <LoadPanel id={id} title={t('cogitaWorldLoad.title')} readyText={t('cogitaWorldLoad.ready')} offline={facts.offline} actions={actions} mode={mode} leaving={leaving}
      className="cg-wl" mark="world" {...(held && mode === 'over' && !leaving ? { instead: <div ref={slot} data-early-slot="" /> } : {})}
      phases={phases.map((p) => ({ id: p.id, status: p.status, title: phaseTitle(t, p.id, whose), line: lineText(t, p), lineKey: p.line.key, fraction: p.fraction, retry: retry?.[p.id] }))} />
  );
}

/** The map's program failed to arrive (a lost connection while the lazy bundle loads): the layer with „Spróbuj ponownie". */
export class WorldChunkBoundary extends Component<{ readonly children: ReactNode; readonly fallback: (retry: () => void) => ReactNode; readonly onRetry: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { mapFailed('code'); }
  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback(() => { this.setState({ failed: false }); this.props.onRetry(); });
  }
}

/** What the store says about its first opening (re-rendered on every counted step, `LibraryStore.onOpening`). */
interface OpeningStore {
  readonly libraryId: string;
  readonly loaded: boolean;
  readonly opening: LoadFacts['store']['opening'];
  onOpening(listener: () => void): () => void;
  sync(): Promise<void>;
}

/** The world screen while the base's store opens (`LearnView`): the first phase counts, the others wait. */
export function StoreWorldLoading({ store, failed }: { readonly store: OpeningStore; readonly failed: string | null }) {
  const opening = useSyncExternalStore((f) => store.onOpening(f), () => store.opening, () => null);
  const offline = useOffline();
  const facts: LoadFacts = { ...NO_FACTS, store: { loaded: store.loaded, opening, failed: opening !== null ? null : failed, entries: 0 }, offline };
  return <WorldLoading id={worldScreenLoadId(store.libraryId)} facts={facts} retry={{ world: () => { void store.sync().catch(() => undefined); } }} mode="inline" />;
}
