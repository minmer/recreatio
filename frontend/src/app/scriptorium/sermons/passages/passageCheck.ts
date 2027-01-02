/**
 * WHAT AN IMPORT SAYS ABOUT PASSAGES, BOARDS AND ISSUES OF A SERMON (2026-12-27) — pure; in the app and in `check_import`. Errors stop the
 * import and name the guide (`guide-sermon`), warnings are shown.
 *
 * <code>
 *   errors     a passage without a beginning and an end, or that ends before it begins · outside the recording · an item or a connection
 *              the board does not have
 *   warnings   without a target · the first words do not stand there (with the nearest place) · `needs` nobody finds · an issue that is not
 *              among the issues of the text · something hidden that is needed soon, carries its board, or too much of it (`growth.ts`) · too many boards, or one the main board does not lead to (`homeCheck.ts`)
 * </code>
 */

import { t } from '../../../core/i18n';
import { itemsOf, str, type EntryData } from '../../../library/libraryKinds';
import type { Board } from '../../../cogita/boards/boardModel';
import { cuesField, quoteAt, readCues, timedWords, type TimedWord } from './cues';
import { hideProblems } from './growth';
import { homeProblems } from './homeCheck';
import { passagesOf, readPassage, SPOKEN_ALL, type PassageOn } from './passages';

/** What the check has to know of a board a passage names: by its written name ("@tab/x") or id; `null`: it is not there; `undefined`: cannot be told. */
export interface BoardNames { readonly name: string; readonly items: ReadonlySet<string>; readonly links: ReadonlySet<string> }
export type FindBoard = (token: string) => BoardNames | null | undefined;
export interface PassageLook { readonly board: FindBoard; /** The id behind a written name; the name itself when nobody knows it. */ readonly idOf: (token: string) => string; /** The board itself, by its id, for the way through the boards. */ readonly view?: (id: string) => Board | undefined }

const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const tokenOf = (v: unknown): string => (Array.isArray(v) ? tokenOf(v[0]) : typeof v === 'string' ? v.trim() : '');

/** The length of a delivery in seconds, as far as it says it: the measured recording, else the end of the cues; `null`: not known. */
export function lengthOf(d: EntryData, cues: readonly { readonly end: number }[]): number | null {
  const measured = itemsOf(d, 'recordings').map((r) => { const f = r.file as { seconds?: unknown } | undefined; return typeof f?.seconds === 'number' ? f.seconds : 0; });
  const longest = Math.max(0, ...measured, cues.reduce((n, c) => Math.max(n, c.end), 0) / 1000);
  return longest > 0 ? longest : null;
}

export function passageProblems(title: string, d: EntryData, text: EntryData | undefined, look: PassageLook): { readonly errors: string[]; readonly warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const list = itemsOf(d, 'passages');
  if (list.length === 0) return { errors, warnings };
  const stored = cuesField(str(d, 'cues'));
  const cues = readCues(stored ?? '');
  const words: TimedWord[] = timedWords(cues);
  const length = lengthOf(d, cues);
  const have = new Set(list.map((p) => str(p, 'id')).filter((x) => x !== ''));
  const seen = new Set<string>();
  const issues = new Set(itemsOf(text ?? {}, 'issues').map((b) => look.idOf(tokenOf(b.issue))));

  const find = look.board;
  const strange = new Set<string>();
  const odd = new Set<string>();
  const say = (to: string[], key: string, values: Record<string, string | number> = {}) => { to.push(t(`sermonPassages.check.${key}`, { title, ...values })); };
  list.forEach((raw, i) => {
    const id = str(raw, 'id') || `${i + 1}`;
    if (seen.has(id)) say(errors, 'twice', { id }); else seen.add(id);
    const p = readPassage(raw);
    if (p === null) { say(errors, 'noTime', { id }); return; }
    const at = `${time(p.from)}–${time(p.to)}`;
    if (p.from < 0 || (length !== null && p.from >= length + 1)) say(errors, 'outside', { id, at, length: time(length ?? 0) });
    else if (length !== null && p.to > length + 1.5) say(warnings, 'tooLong', { id, at, length: time(length) });
    if (p.on.length === 0) say(warnings, 'noTarget', { id, at });
    for (const k of p.kinds) if (!SPOKEN_ALL.has(k)) odd.add(k);
    for (const o of [...(p.hide ?? []), ...(p.back ?? [])]) if (o.item === '') say(warnings, 'hideNothing', { id, board: o.board });
    for (const o of [...p.on, ...(p.hide ?? []), ...(p.back ?? [])]) {
      const b = find(o.board);
      if (b === undefined) continue;
      if (b === null) { say(errors, 'boardUnknown', { id, board: o.board }); continue; }
      if (o.item !== '' && !b.items.has(o.item)) say(errors, 'itemUnknown', { id, board: b.name, item: o.item, has: [...b.items].slice(0, 12).join(', ') || '—' });
    }
    for (const l of p.links) {
      const b = find(l.board);
      if (b === undefined) continue;
      if (b === null) { say(errors, 'boardUnknown', { id, board: l.board }); continue; }
      if (!b.links.has(l.link)) say(errors, 'linkUnknown', { id, board: b.name, link: l.link, has: [...b.links].slice(0, 12).join(', ') || '—' });
    }
    for (const x of p.issues) if (issues.size > 0 && !issues.has(look.idOf(x.issue))) strange.add(x.issue);
    const lost = p.needs.filter((n) => !have.has(n));
    if (lost.length > 0) say(warnings, p.issues.some((x) => x.role === 'core') ? 'coreNeeds' : 'needs', { id, list: lost.join(', ') });
    if (words.length > 0 && p.quote !== '') {
      const place = quoteAt(p.quote, words, p.from);
      if (!place.ok) say(warnings, place.nearest === undefined ? 'quoteNowhere' : 'quoteElsewhere', { id, at: time(p.from), quote: p.quote.slice(0, 60), nearest: place.nearest === undefined ? '' : `${time(place.nearest)} (${place.nearest})` });
    } else if (words.length > 0) say(warnings, 'noQuote', { id, at });
  });
  if (words.length === 0) say(warnings, 'noCues');
  if (strange.size > 0) say(warnings, 'issueElsewhere', { list: [...strange].join(', ') });
  if (odd.size > 0) say(warnings, 'kinds', { list: [...odd].join(', '), all: [...SPOKEN_ALL].join(', ') });
  warnings.push(...homeProblems(title, d, text, look, length));
  const { view } = look;
  if (view !== undefined) {
    const named = (xs: readonly PassageOn[]): PassageOn[] => xs.map((o) => ({ ...o, board: look.idOf(o.board) }));
    warnings.push(...hideProblems(title, passagesOf(d).map((p) => ({ ...p, on: named(p.on), links: p.links.map((l) => ({ ...l, board: look.idOf(l.board) })), ...(p.hide === undefined ? {} : { hide: named(p.hide) }), ...(p.back === undefined ? {} : { back: named(p.back) }) })), view));
  }

  return { errors, warnings };
}
