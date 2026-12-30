/**
 * PEOPLE-AND-GROUPS.md §15.4 — THE CHECK OF THE SIGNED RECORD, as the operator sees it (`backend/Api/Record`).
 *
 * <code>
 *   the service         reckons the record again every night and compares it with the state kept beside it
 *   this browser        keeps the last seal it saw — one number with its moment — and asks every time whether
 *                       everything it saw then is still there. It is a second place of its own: another computer.
 * </code>
 *
 * The seal is only exchanged for a newer one when the old one still held and nothing was found. Otherwise it stays,
 * until the operator says IN THIS BROWSER that they know about it.
 *
 * What is said about an answer is reckoned here, without a browser (`scripts/app-record-check.mjs`).
 */

import { fmtDate, fmtNumber, type T } from '../core/i18n';
import { call } from '../core/session';

export interface Finding {
  readonly what: 'missing' | 'changed' | 'signature' | 'key' | 'cut' | 'other' | 'gone' | 'late' | 'whole';
  readonly kind: string;
  readonly seq: number;
  readonly was: number;
  readonly now: number;
  readonly thing?: { readonly id: string; readonly path: string | null; readonly roleKind: string | null } | null;
}

/** What has to be said about the comparison itself, until the operator knows: it begins (anew), an older state was taken, the clock was ahead. */
export type NoticeKind = 'new' | 'unreadable' | 'older' | 'clock';

export interface SeenSeal { readonly at: number; readonly root: string; readonly chains: number; readonly entries: number }

export interface RecordAnswer {
  readonly running: boolean;
  readonly progress: number;
  readonly since: string | null;
  /** The clock of the service. */
  readonly now: number;
  readonly notices: readonly { readonly what: NoticeKind; readonly at: string }[];
  readonly unwritable: boolean;
  readonly failedAt: string | null;
  readonly last: null | {
    readonly run: string; readonly at: string; readonly chains: number; readonly entries: number; readonly unchecked: number;
    readonly known: number; readonly found: number; readonly compared: boolean; readonly agreesUntil: string | null;
    readonly endsEarlier: boolean; readonly missing: number; readonly newest: string | null; readonly findings: readonly Finding[];
  };
  readonly seal: SeenSeal | null;
  readonly acknowledged: readonly { readonly at: string; readonly findings: number; readonly missing: number; readonly notices: readonly NoticeKind[] }[];
  /** Is everything this browser saw still there? `null`: it had nothing to ask, or the service cannot say now. */
  readonly inside: boolean | null;
}

/* -- What this browser saw --------------------------------------------------------------------------------- */

const SEEN = 'recreatio.record.seen';

export function readSeen(text: string | null): SeenSeal | null {
  if (text === null) return null;
  try {
    const s = JSON.parse(text) as SeenSeal;
    return Number.isSafeInteger(s.at) && /^[0-9a-f]{64}$/.test(s.root) && Number.isSafeInteger(s.entries) ? s : null;
  } catch {
    return null;
  }
}

export function seenHere(): SeenSeal | null {
  try { return readSeen(localStorage.getItem(SEEN)); } catch { return null; }
}

export function keepSeen(seal: SeenSeal): void {
  try { localStorage.setItem(SEEN, JSON.stringify(seal)); } catch { /* a browser that keeps nothing */ }
}

/** So much ahead is a wrong clock (ten minutes, like the service). */
const AHEAD = 600_000;

/** What to keep after this answer — a newer seal only when the old one held and the service found nothing. */
export function nextSeen(seen: SeenSeal | null, answer: RecordAnswer): SeenSeal | null {
  if (answer.seal === null || (answer.last?.found ?? 0) > 0) return seen;
  /* A seal of a time that has not come yet is from a clock that was ahead: nothing can be asked with it. */
  if (seen !== null && seen.at > answer.now + AHEAD) return answer.seal;
  if (seen !== null && (answer.inside !== true || answer.seal.at <= seen.at)) return seen;
  return answer.seal;
}

/* -- Asking the service ------------------------------------------------------------------------------------- */

export const loadRecord = (seen: SeenSeal | null) =>
  call<RecordAnswer>(`/workspace/record-check${seen === null ? '' : `?at=${seen.at}&root=${seen.root}`}`);
export const checkRecordNow = () => call<RecordAnswer>('/workspace/record-check/run', { method: 'POST', body: '{}' });
export const recordKnown = (run: string) => call<RecordAnswer>('/workspace/record-check/known', { method: 'POST', body: JSON.stringify({ run }) });

/* -- What is said ------------------------------------------------------------------------------------------------ */

const DAY = 86_400_000;
/** After so many days without a check the line says so by itself. */
const LATE_DAYS = 3;

/** "today at 3:10", "yesterday at 3:10", "on 12 December at 3:10". */
export function whenSaid(t: T, at: string | number, now: Date): string {
  const d = new Date(at);
  const time = fmtDate(d, { hour: 'numeric', minute: '2-digit' }, t.lang);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(d)) / DAY);
  if (days === 0) return t('reports.record.today', { time });
  if (days === 1) return t('reports.record.yesterday', { time });
  return t('reports.record.onDay', { date: fmtDate(d, { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }, t.lang), time });
}

export interface Said {
  /** `ok`: one quiet line; `warn`: it stands on top and open. */
  readonly tone: 'ok' | 'warn';
  readonly line: string;
  /** What else belongs to a warning. */
  readonly more: readonly string[];
  /** What the folded part tells. */
  readonly details: readonly string[];
  /** Does this browser remember something that is not there any more? */
  readonly lostHere: boolean;
}

export function sayRecord(t: T, answer: RecordAnswer, seen: SeenSeal | null, now: Date): Said {
  const { last } = answer;
  const number = (n: number) => fmtNumber(n, undefined, t.lang);
  const more: string[] = [];
  const details: string[] = [];
  const lostHere = seen !== null && answer.inside === false;
  let warn = false;
  let line: string;

  if (last === null) {
    line = answer.running ? t('reports.record.runningFirst') : t('reports.record.never');
  } else {
    const when = whenSaid(t, last.at, now);
    const old = now.getTime() - new Date(last.at).getTime() > LATE_DAYS * DAY;
    if (last.found > 0) {
      warn = true;
      if (last.endsEarlier) {
        line = t('reports.record.endsEarlier', { count: last.missing, when });
        more.push(t('reports.record.backup'));
      } else {
        line = t('reports.record.found', { count: last.found, when });
      }
      if (last.agreesUntil !== null) more.push(t('reports.record.agrees', { when: whenSaid(t, last.agreesUntil, now) }));
    } else if (old) {
      warn = true;
      line = t('reports.record.old', { when });
    } else {
      line = answer.notices.length > 0 ? t('reports.record.noticed', { when }) : t('reports.record.ok', { when });
    }
    /* About the comparison itself: it stands there until the operator knows. */
    for (const one of answer.notices) { warn = true; more.push(t(`reports.record.notice.${one.what}`, { when: whenSaid(t, one.at, now) })); }

    details.push(t('reports.record.counts', { count: last.entries, entries: number(last.entries), chains: number(last.chains) }));
    if (last.compared && answer.since !== null) details.push(t('reports.record.compared', { date: fmtDate(new Date(answer.since), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) }));
    if (last.unchecked > 0) details.push(t('reports.record.unchecked', { count: last.unchecked }));
  }

  if (answer.unwritable) { warn = true; more.push(t('reports.record.unwritable')); }
  if (answer.failedAt !== null) details.push(t('reports.record.failed', { when: whenSaid(t, answer.failedAt, now) }));
  if (lostHere) {
    if (last !== null && last.found === 0) line = t('reports.record.lostHere', { count: seen.entries, when: whenSaid(t, seen.at, now) });
    else more.push(t('reports.record.lostHere', { count: seen.entries, when: whenSaid(t, seen.at, now) }));
    if (last === null || last.found === 0) more.push(t('reports.record.backup'));
    warn = true;
  } else if (seen !== null && answer.inside === true) {
    details.push(t('reports.record.insideHere', { when: whenSaid(t, seen.at, now) }));
  }
  for (const one of answer.acknowledged) {
    if (one.findings > 0) {
      details.push(t('reports.record.acknowledged', { count: one.findings, when: whenSaid(t, one.at, now) })
        + (one.missing > 0 ? ` ${t('reports.record.acknowledgedMissing', { count: one.missing })}` : ''));
    }
    for (const notice of one.notices) details.push(t(`reports.record.noticeKnown.${notice}`, { when: whenSaid(t, one.at, now) }));
  }
  return { tone: warn ? 'warn' : 'ok', line, more, details, lostHere };
}

/** Which thing, in words. `names`: the names of roles this browser can open. */
export function thingSaid(t: T, one: Finding, names: ReadonlyMap<string, string>): string {
  if (one.kind === 'takedown') return t('reports.record.thing.takedown');
  const known = ['page', 'menu', 'module', 'role'].includes(one.kind) ? one.kind : 'other';
  if (one.thing == null) return t(`reports.record.gone.${known}`);
  if (known === 'role') {
    const name = names.get(one.thing.id);
    return name === undefined ? t('reports.record.thing.roleHidden', { id: one.thing.id.slice(0, 8) }) : t('reports.record.thing.role', { name });
  }
  if (one.thing.path === null) return t(`reports.record.thing.${known}Alone`);
  return t(`reports.record.thing.${known}`, { path: one.thing.path });
}

export const findingSaid = (t: T, one: Finding, names: ReadonlyMap<string, string>): string =>
  t(`reports.record.finding.${one.what}`, { thing: one.what === 'whole' ? '' : thingSaid(t, one, names), seq: one.seq, was: one.was, now: one.now });
