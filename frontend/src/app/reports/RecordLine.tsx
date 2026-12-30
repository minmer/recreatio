/**
 * PEOPLE-AND-GROUPS.md §15.4 — ONE LINE ABOUT THE SIGNED RECORD, for the operator (Sprawy). In order: a quiet line at
 * the end of the section, folded. Something does not fit: a box at its beginning, open, with the things it is about.
 * What is said is reckoned in `record.ts`; an account that is not the operator (403) and an older service (404) see nothing.
 * Any other failure is said, with a way to ask again: a warning never disappears because an answer did not come.
 */

import { useCallback, useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { namesFor } from '../people/names';
import { ask } from '../ui/dialogs';
import { said } from './reports';
import {
  checkRecordNow, findingSaid, keepSeen, loadRecord, nextSeen, recordKnown, sayRecord, seenHere,
  type RecordAnswer, type SeenSeal
} from './record';

export interface RecordView {
  /** `null`: the service could not be asked. */
  readonly answer: RecordAnswer | null;
  /** What this browser had kept when it asked. */
  readonly seen: SeenSeal | null;
  readonly act: (what: () => Promise<RecordAnswer>) => Promise<void>;
  readonly forget: () => void;
  readonly retry: () => void;
  readonly failed: string | null;
  readonly busy: boolean;
}

/** The status of a refusal; `undefined`: the service did not answer, or failed. */
const statusOf = (e: unknown) => (e instanceof WorkspaceError ? (e as { readonly status?: number }).status : undefined);
/** What the service calls it when it will not do something now. */
const codeOf = (e: unknown) => (e instanceof WorkspaceError ? (e.detail as { readonly code?: unknown } | null)?.code : undefined);

/** The answer of the service, asked again while a check is under way. `null`: nothing to show. */
export function useRecord(): RecordView | null {
  const [state, setState] = useState<{ answer: RecordAnswer | null; seen: SeenSeal | null } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useT();

  const look = useCallback(async () => {
    const seen = seenHere();
    const answer = await loadRecord(seen);
    const next = nextSeen(seen, answer);
    if (next !== null && next !== seen) keepSeen(next);
    return { answer, seen };
  }, []);

  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    look().then((found) => { if (alive) setState(found); }, (e: unknown) => {
      if (!alive) return;
      /* Not the operator, or a service from before: nothing to show. Otherwise what was said stays, or it is said that nobody knows now. */
      if (statusOf(e) === 403 || statusOf(e) === 404) setState(null);
      else setState((was) => was ?? { answer: null, seen: null });
    });
    return () => { alive = false; };
  }, [look, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);

  const running = state?.answer?.running === true;
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => { look().then(setState, () => { /* asked again */ }); }, 2500);
    return () => window.clearInterval(timer);
  }, [running, look]);

  const act = useCallback(async (what: () => Promise<RecordAnswer>) => {
    setBusy(true);
    setFailed(null);
    try {
      await what();
      setState(await look());
    } catch (e) {
      const code = codeOf(e);
      setFailed(code === 'record-soon' ? t('reports.record.soon') : code === 'record-moved' ? t('reports.record.moved') : said(e, t('common.failed')));
    } finally {
      setBusy(false);
    }
  }, [look, t]);

  const forget = useCallback(() => {
    const answer = state?.answer ?? null;
    if (answer === null || answer.seal === null) return;
    keepSeen(answer.seal);
    void act(async () => answer);
  }, [state, act]);

  return state === null ? null : { ...state, act, forget, retry, failed, busy };
}

export function RecordLine({ view, at }: { view: RecordView | null; at: 'top' | 'end' }) {
  const t = useT();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const findings = view?.answer?.last?.findings ?? [];
  const roles = findings.filter((one) => one.kind === 'role' && one.thing != null).map((one) => one.thing!.id).join(',');

  useEffect(() => {
    if (roles === '') return undefined;
    let alive = true;
    namesFor(roles.split(',')).then((found) => { if (alive) setNames(found); }, () => { /* without names */ });
    return () => { alive = false; };
  }, [roles]);

  if (view === null) return null;
  const { answer, seen, busy } = view;
  if (answer === null) {
    return at !== 'top' ? null : (
      <article className="wk-box wk-case" role="status" data-record="unknown">
        <div className="wk-case-body">
          <p>{t('reports.record.unknown')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={view.retry} data-record-retry="">{t('reports.record.askAgain')}</button>
          </div>
        </div>
      </article>
    );
  }
  const now = sayRecord(t, answer, seen, new Date());
  if ((now.tone === 'warn') !== (at === 'top')) return null;

  const found = answer.last?.found ?? 0;
  const waiting = found > 0 || answer.notices.length > 0;
  /* What is known is written beside the state: without a folder to write to there is nothing to press, and the box says why. */
  /* A restored backup is one sentence with its number; otherwise only what stands here is known, and the rest comes next. */
  const part = found > findings.length && answer.last?.endsEarlier !== true;
  const known = async () => {
    const yes = await ask({
      title: t('reports.record.knownAsk'), confirm: t('reports.record.known'),
      body: part ? `${t('reports.record.knownBody')} ${t('reports.record.knownPart', { count: findings.length })}` : t('reports.record.knownBody')
    });
    if (!yes) return;
    if (!waiting) { view.forget(); return; }
    await view.act(async () => {
      const after = await recordKnown(answer.last!.run);
      /* What this browser misses stood in the same box. */
      if (now.lostHere && (after.last?.found ?? 0) === 0 && after.seal !== null) keepSeen(after.seal);
      return after;
    });
  };

  const actions = (
    <div className="wk-actions">
      <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy || answer.running} onClick={() => void view.act(checkRecordNow)} data-record-run="">
        {answer.running ? t('reports.record.running') : t('reports.record.checkNow')}
      </button>
      {((waiting && !answer.unwritable) || (!waiting && now.lostHere && answer.seal !== null)) && (
        <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={busy || answer.running || (part && findings.length === 0)} onClick={() => void known()} data-record-known="">
          {t('reports.record.known')}
        </button>
      )}
      {view.failed !== null && <span className="wk-error" role="alert">{view.failed}</span>}
    </div>
  );
  const details = now.details.map((text) => <p className="wk-case-meta" key={text}>{text}</p>);

  if (now.tone === 'ok') {
    return (
      <details className="wk-fold" data-record="ok">
        <summary>{now.line}</summary>
        <div>
          {details}
          <p className="wk-case-meta">{t('reports.record.what')}</p>
          {actions}
        </div>
      </details>
    );
  }

  return (
    <article className="wk-box wk-case" role="status" data-record="warn">
      <div className="wk-case-body">
        <p className="wk-warn">{now.line}</p>
        {now.more.map((text) => <p key={text}>{text}</p>)}
        {findings.length > 0 && (
          <ul>
            {findings.map((one, i) => <li key={i}>{findingSaid(t, one, names)}</li>)}
          </ul>
        )}
        {found > findings.length && <p className="wk-case-meta">{t('reports.record.andMore', { count: found - findings.length })}</p>}
        {details}
        <p className="wk-case-meta">{t('reports.record.nothingRepaired')}</p>
        {actions}
      </div>
    </article>
  );
}
