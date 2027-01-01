/* i18n-ignore-file: words people type to try something out, no words of the app */
/** PROPOSALS — WHAT LOOKS LIKE THE REST OF A TRIAL: a name one types to see whether it works, or nothing at all. Only a guess, so each one stands with how often it is used. */
import { str } from '../libraryKinds';
import { isBooksStore } from '../refLabels';
import { referenceIndex, warmReferenceIndex } from '../refIndex';
import { proposal } from './make';
import { memberOf, type Going, type Kind, type Proposal, type Shelf, type Thing } from './model';

/** Entries a person makes by hand. A learning world is left out on purpose: "Test" is an honest name there, and learners stand behind it. */
const MADE = new Set(['work', 'person', 'quote', 'text', 'project', 'textwork', 'wording']);
const WORD = /^(?:test(?:y|owy|owa|owe|ing)?|pr[oó]ba|pr[oó]bn[aey]|probe|versuch|asdf\w*|qwe\w*|qwertz?\w*|foo|bar|foobar|todo|tmp|temp|dummy|lorem ipsum.*|do usuni[eę]cia|usu[nń]|delete me|l[oö]schen|abc|xyz|nowy|nowa|neu|new|bez nazwy|untitled)(?:[\s_.-]*\d{0,3})$/iu;
const MASHED = /^(?:(.)\1{2,}|[bcdfghjklmnpqrstvwxz]{5,})$/iu;

const nameOf = (e: Thing): string => str(e.data, 'title') || str(e.data, 'name') || [str(e.data, 'givenNames'), str(e.data, 'surname')].filter(Boolean).join(' ') || (e.kind === 'quote' || e.kind === 'wording' ? str(e.data, 'text') : '');
/** Nothing written in it but how it is sorted. */
const isEmpty = (e: Thing): boolean => !Object.entries(e.data).some(([k, v]) => !k.startsWith('_') && !SORTS.has(k) && !(v === null || v === undefined || v === '' || v === false || (Array.isArray(v) && v.length === 0)));
const SORTS = new Set(['workType', 'personType', 'projectType', 'status', 'language', 'lang', 'scheme', 'order']);

export function looksLikeTrial(e: Thing): Kind | null {
  if (isEmpty(e)) return 'empty';
  const name = nameOf(e).trim();
  return name === '' ? null : WORD.test(name) ? 'testWord' : MASHED.test(name) ? 'keys' : null;
}

export async function trials(shelf: Shelf, going: Going): Promise<Proposal[]> {
  const found: { readonly e: Thing; readonly kind: Kind }[] = [];
  for (const e of shelf.things) {
    if (!(await going.on())) return [];
    if (!MADE.has(e.kind) || shelf.homeOf(e.id)?.leads !== true) continue;
    const kind = looksLikeTrial(e);
    if (kind !== null) found.push({ e, kind });
  }
  if (found.length === 0) return [];
  const stores = shelf.collections.map((c) => c.store);
  await warmReferenceIndex(stores, isBooksStore);
  if (!(await going.on())) return [];
  const index = referenceIndex(stores, isBooksStore);
  return found.map(({ e, kind }) => { const count = new Set(index.to(e.id).map((h) => h.from.id)).size; return proposal('tests', kind, '', [memberOf(shelf, e)], { sure: count === 0 && kind === 'empty', count, ways: ['removeTest'] }); })
    .sort((a, b) => a.count - b.count);
}
