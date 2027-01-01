/** FORMS — what is written after an answer to corrected words, and when a place is told which wording it means. Pure. */
import { newId } from '../../core/ids';
import { patched } from '../../scriptorium/songbook/songbook';
import type { EntryData, LibEntry } from '../libraryKinds';
import type { SaveInput } from '../libraryStore';
import { answered, type Answer, type Now } from '../versions/repair';
import { markOf } from '../versions/revision';
import { asWording, WORDING_KIND } from '../versions/version';
import type { Carrier } from '../versions/types';

/**
 * take   the place means the words that stand there now
 * keep, print   the old words become a version of their own (in a library, beside the text they come from), and the place means that one: the
 *               arrangement keeps saying what it said, and the text it comes from stays as somebody corrected it
 */
export function answerSaves(node: LibEntry, from: Carrier, how: Answer, old: string | null, now: Now, source: LibEntry | undefined): { readonly wording?: SaveInput & { readonly id: string }; readonly node: SaveInput } | null {
  if (how === 'take') return { node: patched(node, { from: now.carrier }) };
  const was = source === undefined ? null : asWording(source), base: EntryData = was === null ? {} : { ...(was.title === '' ? {} : { title: was.title }), ...(was.lang === '' ? {} : { lang: was.lang }), ...(was.of.length === 0 ? {} : { of: was.of }) };
  const data = answered({ ...base, from }, from, how, old, now);
  if (data === null || old === null) return null;
  const id = newId();
  return { wording: { id, kind: WORDING_KIND, data }, node: patched(node, { from: { in: 'wording', entry: id, ...markOf(old) } }) };
}
