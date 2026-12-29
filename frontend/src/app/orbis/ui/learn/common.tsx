/** ORBIS — what the learning screens share: the session's changes, loading with trouble, names, the frame of a screen. */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { localeOf, useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading, type LoadingShape } from '../../../ui/Loading';
import type { RegionId, TowerId } from '../../core/types';
import type { Session } from '../../run/session';
import { wordsOf } from '../wordsOf';
import '../../../ui/ui.css';
import './learn.css';

export type Go = (path: string) => void;

/** Drawn again whenever the session says something changed. */
export function useRevision(session: Session): number {
  return useSyncExternalStore(useCallback((heard: () => void) => session.subscribe(heard), [session]), () => session.revision);
}

export interface Loaded<T> { readonly value: T | undefined; readonly failed: boolean; readonly retry: () => void }

/** Loads again when `key` changes; an answer that comes too late is dropped. */
export function useLoad<T>(load: () => Promise<T>, key: string): Loaded<T> {
  const [round, setRound] = useState(0);
  const [state, setState] = useState<{ readonly key: string; readonly value?: T; readonly failed?: boolean }>({ key: '' });
  const full = `${key}#${round}`;
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let live = true;
    loader.current().then(
      (value) => { if (live) setState({ key: full, value }); },
      () => { if (live) setState({ key: full, failed: true }); });
    return () => { live = false; };
  }, [full]);
  const here = state.key === full ? state : undefined;
  return { value: here?.value, failed: here?.failed === true, retry: useCallback(() => setRound((n) => n + 1), []) };
}

export function useNames(session: Session) {
  const t = useT();
  const fallback = session.world.language;
  return {
    tower: (id: TowerId) => wordsOf(session.world.towers.get(id)?.title, t.lang, fallback),
    region: (id: RegionId) => wordsOf(session.world.regions.get(id)?.title, t.lang, fallback),
    words: (words: Parameters<typeof wordsOf>[0]) => wordsOf(words, t.lang, fallback)
  };
}

export function useDate() {
  const t = useT();
  return (at: number) => new Date(at).toLocaleDateString(localeOf(t.lang), {
    day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' })
  });
}

/** A new screen puts the keyboard and the reader on its heading (never on the first showing of a page one only looks at). */
export function useArrive<E extends HTMLElement>(key: string) {
  const ref = useRef<E | null>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, [key]);
  return ref;
}

export function Screen({ back, onBack, aside, wide, name, children }: {
  readonly back: string; readonly onBack: () => void; readonly aside?: ReactNode; readonly wide?: boolean; readonly name: string; readonly children: ReactNode;
}) {
  return (
    <div className={`orl${wide === true ? ' is-wide' : ''}`} data-orl={name}>
      <div className="orl-top">
        <button type="button" className="wk-link-btn orl-back" onClick={onBack} data-orl-back=""><Icon name="prev" /><span>{back}</span></button>
        {aside !== undefined && <span className="orl-aside">{aside}</span>}
      </div>
      {children}
    </div>
  );
}

export function Trouble({ session, retry }: { readonly session: Session; readonly retry?: () => void }) {
  const t = useT();
  const again = session.trouble === null || session.trouble.again;
  return (
    <div className="orl-trouble" role="alert">
      <p className="wk-warn">{session.trouble?.text ?? t('orbisLearn.trouble')}</p>
      {retry !== undefined && again && <button type="button" className="wk-btn orl-main" onClick={() => { void session.retry().then(retry, retry); }} data-orl-retry="">{t('common.retry')}</button>}
    </div>
  );
}

export function Wait({ shape, rows }: { readonly shape: LoadingShape; readonly rows?: number }) {
  return <div className="orl-wait"><Loading shape={shape} {...(rows === undefined ? {} : { rows })} /></div>;
}

/* Since when answers have been waiting, per session: it must outlive the screens that say so. */
const waitingSince = new WeakMap<Session, { at: number | null }>();
/** Answers go out together after 20 seconds (`store/learner.ts`): only what then still waits is worth telling. */
const TELL_AFTER_MS = 30_000;

function sinceOf(session: Session): { at: number | null } {
  let since = waitingSince.get(session);
  if (since === undefined) {
    const mine = { at: session.waiting > 0 ? Date.now() : null };
    session.subscribe(() => { mine.at = session.waiting > 0 ? mine.at ?? Date.now() : null; });
    waitingSince.set(session, mine);
    since = mine;
  }
  return since;
}

/** Answers kept here: said when they have waited for a while, or at once without a network. */
export function Waiting({ session }: { readonly session: Session }) {
  const t = useT();
  const [, again] = useState(0);
  const since = sinceOf(session);
  if (session.waiting <= 0) since.at = null;
  else since.at ??= Date.now();
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const left = since.at === null || offline ? 0 : since.at + TELL_AFTER_MS - Date.now();
  useEffect(() => {
    const look = () => again((n) => n + 1);
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => { window.removeEventListener('online', look); window.removeEventListener('offline', look); };
  }, []);
  useEffect(() => {
    if (left <= 0) return undefined;
    const timer = window.setTimeout(() => again((n) => n + 1), left + 20);
    return () => window.clearTimeout(timer);
  }, [since.at, left > 0]);
  if (session.waiting <= 0 || left > 0) return null;
  return <p className="orl-quiet orl-waiting">{t('orbisLearn.waiting', { count: session.waiting })}</p>;
}
