/** PROPOSALS — WHAT NOBODY WROTE DOWN YET, and what would be won by it: one proposal for each kind of gap, the most useful entries first. */
import { copyKind } from '../cite/copy';
import { ids, str } from '../libraryKinds';
import { workScheme } from '../locations';
import { peopleOf, propose } from '../rights/propose';
import { partPageRanges, readManifest } from '../sourceText';
import { proposal } from './make';
import { memberOf, type Going, type Kind, type Member, type Proposal, type Shelf, type Thing, type Way } from './model';

/** Only holds others together; it is never cited or read itself. */
const HOLDS = new Set(['periodical', 'album', 'piece']);

export async function missingFacts(shelf: Shelf, going: Going, today: Date = new Date()): Promise<Proposal[]> {
  const works = shelf.things.filter((e) => e.kind === 'work' && shelf.homeOf(e.id)?.leads === true && !HOLDS.has(str(e.data, 'workType')));
  const quotes = new Map<string, number>(), year = today.getFullYear();
  for (const e of shelf.things) if (e.kind === 'quote') for (const id of ids(e.data, 'work')) quotes.set(id.toLowerCase(), (quotes.get(id.toLowerCase()) ?? 0) + 1);
  const people = new Map<string, { e: Thing; works: number; alone: number }>(), noPages: Member[] = [], noLanguage: Member[] = [], noCopy: Member[] = [];
  for (const [i, work] of works.entries()) {
    if (!(await going.on())) break;
    going.at?.(i, works.length);
    const uses = quotes.get(work.id.toLowerCase()) ?? 0, member = () => memberOf(shelf, work, { count: uses }), type = str(work.data, 'workType');
    /* A source nobody can answer for because a person has no years: whom would one have to ask, and is it the only one? */
    if (propose(work, shelf.look, today).why === 'noYears') {
      const without = peopleOf(work, shelf.look, year).filter((p) => p.years === null);
      for (const id of new Set(without.map((p) => p.id.toLowerCase()))) {
        const e = shelf.get(id);
        if (e === undefined || str(e.data, 'personType') === 'organization') continue;
        const had = people.get(id) ?? { e, works: 0, alone: 0 };
        people.set(id, { e, works: had.works + 1, alone: had.alone + (new Set(without.map((p) => p.id.toLowerCase())).size === 1 ? 1 : 0) });
      }
    }
    if (type === 'recording') continue;
    const texts = shelf.look.texts?.(work.id) ?? [];
    if (workScheme(work.data) === 'pages' && texts.length > 0 && !texts.some((x) => readManifest(x.data).parts.some((p) => partPageRanges(p).length > 0))) noPages.push(member());
    if (str(work.data, 'language').trim() === '' && !texts.some((x) => (readManifest(x.data).edition.language ?? '') !== '')) noLanguage.push(member());
    if (copyKind(work, shelf.look) === undefined) noCopy.push(member());
  }
  const most = (list: Member[]): Member[] => list.sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.title.localeCompare(b.title));
  const one = (kind: Kind, way: Way, list: Member[], won: number): Proposal[] => (list.length === 0 ? [] : [proposal('gaps', kind, '', list, { sure: true, won, ways: [way], wide: true })]);
  const cited = (list: readonly Member[]): number => list.reduce((n, m) => n + (m.count ?? 0), 0);
  const waiting = [...people.values()];
  return [
    ...one('noYears', 'addYears', most(waiting.map((p) => memberOf(shelf, p.e, { count: p.works }))), waiting.reduce((n, p) => n + p.alone, 0)),
    ...one('noPages', 'addPages', most(noPages), cited(noPages)), ...one('noLanguage', 'addLanguage', most(noLanguage), cited(noLanguage)), ...one('noCopy', 'addCopy', most(noCopy), cited(noCopy))
  ];
}
