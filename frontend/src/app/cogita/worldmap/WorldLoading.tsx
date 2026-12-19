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

import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { fmtNumber, useT, type T } from '../../core/i18n';
import { useMotion } from '../../ui/motion';
import { isDocKind } from '../kinds';
import type { LearnerLoading } from '../holders';
import type { Learner } from '../learn';
import type { CogitaCtx } from '../ui';
import { layerVisible, NO_FACTS, notePhases, phaseMs, phasesOf, sessionOf, SHOW_AFTER_MS, worldScreenLoadId, type LoadFacts, type Phase, type PhaseId } from './worldLoad';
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
  if (status.status === 'class') return { status: 'class' };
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

const subscribeOnline = (f: () => void): (() => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};
/** No network right now (the kept copies are used). */
export const useOffline = (): boolean => useSyncExternalStore(subscribeOnline, () => typeof navigator !== 'undefined' && navigator.onLine === false, () => false);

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

function Bar({ fraction }: { fraction: number | null }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => { if (ref.current !== null && fraction !== null) ref.current.style.setProperty('--f', String(fraction)); }, [fraction]);
  return <span ref={ref} className={`cg-wl-bar${fraction === null ? ' is-open' : ''}`} aria-hidden="true" data-world-load-fraction={fraction === null ? '' : fraction.toFixed(3)}><span /></span>;
}

export function WorldLoading({ id, facts, whose, retry, actions, mode, leaving = false }: WorldLoadingProps) {
  const t = useT();
  const motion = useMotion();
  const session = useMemo(() => sessionOf(id), [id]);
  useEffect(() => {
    session.mounted += 1;
    return () => { session.mounted -= 1; session.lastSeen = Date.now(); };
  }, [session]);
  const [visible, setVisible] = useState(() => layerVisible(session));
  useEffect(() => {
    if (visible) { session.shown = true; return undefined; }
    const tm = window.setTimeout(() => setVisible(true), Math.max(0, session.startedAt + SHOW_AFTER_MS - Date.now()));
    return () => window.clearTimeout(tm);
  }, [visible, session]);
  const phases = useMemo(() => phasesOf(facts), [facts]);
  notePhases(session, phases);
  const current = phases.find((p) => p.status === 'failed') ?? phases.find((p) => p.status === 'now') ?? null;
  const fade = motion === 'full' && visible;

  return (
    <div className={`cg-wl is-${mode}${visible ? '' : ' is-hidden'}${leaving ? ' is-leaving' : ''}${fade ? ' can-fade' : ''}`} aria-busy={!leaving}
      data-world-loading={current?.id ?? 'done'} data-world-loading-visible={visible ? '1' : '0'}>
      <section className="cg-wl-card" aria-label={t('cogitaWorldLoad.title')}>
        <h3 className="cg-wl-title">{t('cogitaWorldLoad.title')}</h3>
        <p className="cg-wl-now" role="status" aria-live="polite" data-world-loading-now="">
          {current === null ? t('cogitaWorldLoad.ready') : current.status === 'failed' ? t('cogitaWorldLoad.failedNow', { phase: phaseTitle(t, current.id, whose) }) : lineText(t, current)}
        </p>
        <ol className="cg-wl-phases">
          {phases.map((p) => {
            const ms = phaseMs(session, p.id);
            return (
              <li key={p.id} className={`cg-wl-phase is-${p.status}`} data-world-load-phase={p.id} data-world-load-status={p.status} data-world-load-line={p.line.key} data-world-load-ms={ms ?? ''}>
                <span className="cg-wl-mark" aria-hidden="true" />
                <span className="cg-wl-name">{phaseTitle(t, p.id, whose)}<span className="cg-wl-state">{t(`cogitaWorldLoad.status.${p.status}`)}</span></span>
                {p.status === 'done' && ms !== null && ms >= 50 && <span className="cg-wl-ms">{t('cogitaWorldLoad.took', { s: fmtNumber(ms / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, t.lang) })}</span>}
                <span className="cg-wl-line">{lineText(t, p)}</span>
                {p.status === 'now' && <Bar fraction={p.fraction} />}
                {p.status === 'failed' && retry?.[p.id] !== undefined && (
                  <button type="button" className="wk-btn is-small cg-wl-retry" onClick={retry[p.id]} data-world-load-retry={p.id}>{t('cogitaWorldLoad.retry')}</button>
                )}
              </li>
            );
          })}
        </ol>
        {facts.offline && <p className="wk-note cg-wl-offline" data-world-loading-offline="">{t('cogitaWorldLoad.offline')}</p>}
        {actions != null && <div className="cg-wl-actions" data-world-loading-actions="">{actions}</div>}
      </section>
    </div>
  );
}

/** The map's program failed to arrive (a lost connection while the lazy bundle loads): the layer with „Spróbuj ponownie". */
export class WorldChunkBoundary extends Component<{ readonly children: ReactNode; readonly fallback: (retry: () => void) => ReactNode; readonly onRetry: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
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
