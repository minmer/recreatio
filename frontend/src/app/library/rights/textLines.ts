/**
 * TWO MORE KINDS OF LINES IN "WHAT IS NOT RIGHT IN MY TEXTS" (`textCheck/others.ts`): a text that others read although it is protected or nobody knows, and
 * a quotation whose words no longer stand in the text it was taken from. Both only say it; nothing is changed from there.
 */

import { t } from '../../core/i18n';
import { forgetOnLeaving } from '../../core/leaving';
import { viewPath } from '../../routes';
import { ids, str, type LibEntry } from '../libraryKinds';
import { loadedStores, type LibraryStore } from '../libraryStore';
import type { CheckedText } from '../textCheck/others';
import type { TextLine } from '../textCheck/findings';
import { groundOf, type Ground } from '../versions/load';
import { formsOf } from '../versions/revision';
import { whatStands } from '../versions/there';
import { asWording } from '../versions/version';
import { knownFrom, type Known } from './known';
import { closed } from './rights';
import { loadGuard, type GuardSaid } from './service';

/* -- Open, but not cleared ------------------------------------------------------------------------------------------------------- */

/** `reads`: does anybody but those who write there get this part of the text? */
export function rightsLines(entry: LibEntry, parts: readonly { readonly id: string; readonly label: string }[], known: Known, reads: (part: string) => boolean, href: string): TextLine[] {
  const out = parts.filter((p) => reads(p.id)).map((p) => ({ p, said: known.part(entry.id, p.id) })).filter(({ said }) => said === null || closed(said.state));
  const why = (state: string | undefined): string => t(`rights.lines.${state === 'protected' ? 'protected' : 'unclear'}`);
  if (out.length === 0) return [];
  /* All of it for the same reason: one line for the text, not forty for its chapters. */
  if (out.length === parts.length && new Set(out.map((x) => x.said?.state === 'protected')).size === 1) return [{ kind: 'rights', part: '', what: '', why: why(out[0]!.said?.state), href }];
  return out.map(({ p, said }) => ({ kind: 'rights', part: p.id, what: p.label, why: `${t('rights.lines.part')} ${why(said?.state)}`, href }));
}

const asked = new Map<string, { readonly at: number; readonly guard: Promise<GuardSaid | null> }>();
/** Once for all texts of a library, and again when the page is opened later. */
function guardOf(libraryId: string): Promise<GuardSaid | null> {
  const had = asked.get(libraryId);
  if (had !== undefined && Date.now() - had.at < 60_000) return had.guard;
  const guard = loadGuard(libraryId).then((g) => (g.known ? g : null), () => null);
  asked.set(libraryId, { at: Date.now(), guard });
  return guard;
}

let kept: { readonly of: string; readonly known: Known; readonly quotes: ReadonlyMap<string, readonly LibEntry[]> } | null = null;
/* Both hold what one account may read. */
forgetOnLeaving(() => {
  asked.clear();
  kept = null;
});
/** What is known and who quotes which book, counted once for the state of all open libraries. */
function world(): NonNullable<typeof kept> {
  const stores = loadedStores(), of = stores.map((s) => `${s.libraryId}:${s.revision}`).join('|');
  if (kept?.of === of) return kept;
  const entries = stores.flatMap((s) => s.all()), quotes = new Map<string, LibEntry[]>();
  for (const e of entries) if (e.kind === 'quote') { const work = ids(e.data, 'work')[0]; if (work !== undefined && str(e.data, 'locator').trim() !== '') quotes.set(work, [...quotes.get(work) ?? [], e]); }
  kept = { of, known: knownFrom({ entries }), quotes };
  return kept;
}

export async function rightsOfText({ store, publicArea, entry, manifest }: CheckedText): Promise<TextLine[]> {
  const guard = await guardOf(store.libraryId), who = guard?.readers;
  if (!publicArea && (who === undefined || !Object.values(who).some(Boolean))) return [];
  const reach = guard?.keeps === true ? new Map(guard.things.map((x) => [(x.entryId ?? '').toLowerCase(), x.reach])) : null;
  return rightsLines(entry, manifest.parts, world().known, (p) => reach === null || (reach.get(p.toLowerCase()) ?? 0) > 0, viewPath('library', store.libraryId, 'prawa'));
}

/* -- Quotations that no longer agree -------------------------------------------------------------------------------------------- */

/** Words left out ("…", "[…]") and words put in ("[Jesus]") do not make a quotation wrong: each piece between them has to stand there. */
export const piecesOfQuote = (text: string): string[] => text.split(/\s*(?:\[[^\]]*\]|\((?:…|\.{3})\)|…|\.{3})\s*/u).filter((p) => formsOf(p).length > 0);

export type QuoteSaid = { readonly state: 'fits' | 'unread' | 'none' } | { readonly state: 'differs'; readonly now: string };
/** Do the words of a quotation stand where it says? Other signs and line breaks do not count. */
export async function quoteStands(quote: LibEntry, ground: Ground): Promise<QuoteSaid> {
  const version = asWording(quote, { get: (id) => ground.get(id), byKey: () => undefined }), work = ids(quote.data, 'work')[0], locator = str(quote.data, 'locator').trim();
  if (version?.text == null || work === undefined || locator === '') return { state: 'unread' };
  const now: string[] = [];
  let none = false, unread = false;
  for (const piece of piecesOfQuote(version.text)) {
    const there = await whatStands(piece, { id: 'q', work, locator, role: 'quoted' }, ground);
    if (there.state === 'unread') unread = true; else if (there.state === 'none') none = true; else if (there.state === 'differs') now.push(there.now);
  }
  /* A part that could not be opened says nothing: no quotation is called wrong because of it. */
  return unread ? { state: 'unread' } : now.length > 0 ? { state: 'differs', now: now.join(' … ') } : { state: none ? 'none' : 'fits' };
}

const SLOT = 'quotecheck';
interface Was { readonly of: string; readonly said: QuoteSaid }
const cut = (s: string, n = 160): string => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

/** What a quotation said is remembered on this device with the state of the quotation and of the text: the next visit opens no chapter again. */
export async function quotesOfText({ store, entry, work, manifest }: CheckedText): Promise<TextLine[]> {
  const mine = work === undefined ? [] : world().quotes.get(work.id) ?? [];
  if (mine.length === 0) return [];
  const slot = `${SLOT}-${entry.id}`, sign = manifest.parts.map((p) => store.heavyVersion(p.id) ?? 0).join('.');
  const before = (await store.peekKept([SLOT], slot).catch(() => null))?.[0]?.data.quotes as Record<string, Was> | undefined;
  const open = new Set(manifest.parts.filter((p) => store.heavyIsOpen(p.id)).map((p) => p.id)), ground: Ground = { ...groundOf(undefined), texts: (id) => (id === work!.id ? [entry] : []) };
  const now: Record<string, Was> = {}, out: TextLine[] = [];
  let news = false;
  for (const q of mine) {
    const of = `${(q as { version?: number }).version ?? 0}:${str(q.data, 'text').length}:${sign}`, had = before?.[q.id];
    const said = had?.of === of ? had.said : await quoteStands(q, ground).catch((): QuoteSaid => ({ state: 'unread' }));
    if (had?.of !== of) news = true;
    if (said.state !== 'unread') now[q.id] = { of, said };
    if (said.state !== 'differs' && said.state !== 'none') continue;
    const home = (loadedStores() as readonly LibraryStore[]).find((s) => s.own(q.id) !== undefined)?.libraryId ?? store.libraryId;
    out.push({ kind: 'quotes', part: '', what: `„${cut(str(q.data, 'text'), 70)}” (${str(q.data, 'locator')})`, why: said.state === 'differs' ? t('rights.lines.differs', { words: cut(said.now) }) : t('rights.lines.none'), href: viewPath('library', home, q.id) });
  }
  if (news) {
    store.closeHeavy(manifest.parts.filter((p) => !open.has(p.id)).map((p) => p.id));
    await store.keepMade(slot, SLOT, { quotes: now }, new Date().toISOString()).catch(() => false);
  }
  return out;
}
