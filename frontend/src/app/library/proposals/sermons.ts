/** PROPOSALS — A PUBLISHED SERMON IS A COPY of the one in the workshop. It could say of itself which text it is a published version of. */
import { publicationsIn } from '../../scriptorium/sermons/publish';
import { str, type LibEntry } from '../libraryKinds';
import { formatDay } from './words';
import { asWording } from '../versions/version';
import { proposal } from './make';
import { memberOf, type Going, type Proposal, type Shelf, type Thing } from './model';

const wordsOf = (entry: LibEntry | undefined, shelf: Shelf): string => (entry === undefined ? '' : asWording(entry, shelf.look, 'body')?.key ?? '');

export async function publishedCopies(shelf: Shelf, going: Going): Promise<Proposal[]> {
  const out: Proposal[] = [];
  for (const p of publicationsIn(shelf.collections.filter((c) => c.leads).map((c) => c.store)).values()) {
    if (!(await going.on())) return out;
    if (!('text' in p.content)) continue;
    const own = shelf.get(p.source), copy = { id: p.entry.id, kind: 'text', data: p.content.text.data } as LibEntry;
    const kind = own === undefined ? 'sermonAlone' : wordsOf(own, shelf) === wordsOf(copy, shelf) ? 'sermonSame' : 'sermonChanged';
    const title = str(p.content.text.data, 'title') || shelf.title(p.entry);
    out.push(proposal('sermons', kind, title, [memberOf(shelf, p.entry as Thing, { title, place: formatDay(p.at) }), ...(own === undefined ? [] : [memberOf(shelf, own)])],
      { sure: kind === 'sermonSame', count: 1, reach: shelf.homeOf(p.entry.id)?.reach ?? 'others', ways: own === undefined ? [] : ['published'] }));
  }
  return out;
}
