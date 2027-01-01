/** PROPOSALS — WHAT OTHERS READ AND PERHAPS SHOULD NOT. What is outside is decided by `rights/outside.ts` alone; here only the ways out are put beside it. */
import { t } from '../../core/i18n';
import { baseEntryTitle } from '../refLabels';
import { ids, str, type LibEntry } from '../libraryKinds';
import { knownFrom } from '../rights/known';
import { outside, type Finding } from '../rights/outside';
import type { Placed } from '../rights/run';
import { voiceFilesOf } from '../voices/lines';
import { proposal } from './make';
import { firstWords, memberOf, type Collection, type Going, type Kind, type Proposal, type Shelf, type Thing, type Way } from './model';

const WAYS: Readonly<Record<string, readonly Way[]>> = {
  piece: ['quote', 'private', 'permission'], whole: ['private', 'quote', 'permission'], file: ['private', 'permission'],
  long: ['shorten', 'private', 'permission'], log: ['putAway'], names: ['rewrite'], points: ['describe', 'rewrite']
};
const TEXT_REASONS = new Set<Finding['why']>(['protected', 'unclear']);
const kindOf = (f: Finding): Kind => (!TEXT_REASONS.has(f.why) ? f.why as Kind : f.entry.kind === 'wording' ? 'piece' : f.entry.kind === 'work' ? 'file' : 'whole');

export async function openThings(shelf: Shelf, going: Going): Promise<Proposal[]> {
  const agreed = new Set(shelf.collections.flatMap((c) => [...c.agreed ?? []]));
  const known = knownFrom({ entries: shelf.things, agreed });
  if (!(await going.on())) return [];
  const homes = new Map(shelf.collections.map((c) => [c.id, c]));
  const world = {
    resolve: (token: string) => (shelf.get(token) ?? shelf.look.byKey(token))?.id.toLowerCase(),
    homeOf: (id: string) => { const e = shelf.get(id), at = shelf.homeOf(id); return e === undefined || at === undefined ? undefined : { libraryId: at.id, name: at.name, title: shelf.title(e) }; },
    isPublic: (id: string) => { return homes.get(id)?.forAll; }
  };
  /* A learning world shared with a class is looked at where it is made; here only a public one, for what it points at. */
  const openOf = (id: string) => { const at = homes.get(id); return at === undefined || at.reach === 'me' || (at.kind === 'knowledge' && at.reach !== 'everybody') ? null : at.reach; };
  const filesOf = (e: Placed) => { const voices = new Set(voiceFilesOf(e.kind, e.data)); return (homes.get(e.libraryId)?.store.filesOf(e.id) ?? []).map((f) => ({ file: f.file, voice: voices.has(f.file.toLowerCase()) })); };
  const heldBack = (id: string, all: readonly string[]) => { const held = homes.get(id)?.held; return held !== undefined && all.every((x) => held.has(x.toLowerCase())); };

  const secrets = shelf.things.filter((e) => openOf(e.libraryId) === null) as readonly Placed[], found: Finding[] = [];
  /* In portions: what is private is needed each time (its names), what is open is looked at once. */
  const open = shelf.things.filter((e) => homes.get(e.libraryId)?.leads === true && openOf(e.libraryId) !== null) as readonly Placed[];
  for (let i = 0; i < open.length; i += PORTION) {
    if (!(await going.on())) break;
    going.at?.(i, open.length);
    found.push(...outside({ entries: [...secrets, ...open.slice(i, i + PORTION)], openOf, known, filesOf, world, heldBack }));
  }

  const out: Proposal[] = [], logs = new Map<string, Thing[]>();
  for (const f of found) {
    const e = f.entry as Thing, reach = f.open;
    if (f.why === 'log') { logs.set(e.libraryId, [...logs.get(e.libraryId) ?? [], e]); continue; }
    const kind = kindOf(f), work = e.kind === 'sourcetext' ? shelf.get(ids(e.data, 'work')[0] ?? '') : undefined;
    const title = work === undefined ? shelf.title(e) : shelf.title(work), words = e.kind === 'wording' || e.kind === 'quote' ? firstWords(str(e.data, 'text')) : '';
    out.push(proposal('open', kind, f.at ?? '', [memberOf(shelf, e, { title, ...(words === '' ? {} : { words }) })], { sure: f.why !== 'unclear', reach, ways: [...(f.why === 'unclear' ? ['sayFree' as const] : []), ...WAYS[kind]!] }));
  }
  for (const [library, all] of logs) out.push(proposal('open', 'log', whereOf(homes.get(library)), all.map((e) => memberOf(shelf, e, { title: logTitle(e, shelf) })), { sure: true, reach: openOf(library) ?? 'others', ways: WAYS.log! }));
  return out.sort((a, b) => Number(b.reach === 'everybody') - Number(a.reach === 'everybody') || Number(b.sure) - Number(a.sure));
}
const PORTION = 400;
/** One group often has a library, a Scriptorium and a Liturgy of the same name: the name alone does not say which is meant. */
const whereOf = (home: Collection | undefined): string => (home === undefined ? '' : t(`proposals.home.${home.kind}`, { name: home.name }));
/** A log has no name of its own that says much: the day it was made is enough. */
const logTitle = (e: LibEntry & { readonly updatedAt?: string }, shelf: Shelf): string => str(e.data, 'title') || (e.updatedAt ?? '').slice(0, 10) || baseEntryTitle(e, shelf.look);
