/**
 * FETCHING — WHICH SOURCES HAVE THIS PLACE, AND WHAT EACH OF THEM CAN GIVE HERE: the passage itself (step 3 of the ladder) or its link (step 4). The
 * whole text and the quotation (steps 1 and 2) come from the library and stand before; an edition that stands there already is not offered again.
 * `decide.ts` gives the step; this file only says what it may count on.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`.
 */
import { decide, type ReaderKind } from '../rights/decide';
import { fold } from '../../shell/search';
import type { PlaceOptions } from '../locations';
import { askedPlace, planOf, type NoFetch, type Plan } from './plan';
import type { Template } from './template';

export interface Here {
  readonly templates: readonly Template[];
  /** The operator of the service: whom "only me" means. The service itself hands nobody else the rules. */
  readonly me: boolean;
  readonly device: 'browser' | 'app';
  readonly use: 'read' | 'live';
}
/** An edition whose words this reader has here already. */
export interface Had { readonly id: string; readonly title: string; readonly isbn: string }
/** Why there is only the link, where that is worth a word. */
export type OnlyLink = NoFetch | 'app' | 'off';
export interface Row {
  readonly key: string;
  readonly template: Template;
  readonly plan: Plan;
  readonly step: 3 | 4;
  readonly fetch: boolean;
  readonly why?: OnlyLink;
}

const bare = (s: string): string => fold(s).replace(/[^\p{L}\p{N}]+/gu, '');
const isIsbn = (s: string): boolean => /^[\d\s-]{9,}[\dxX]$/.test(s.trim());
export const sameEdition = (t: Template, had: Had): boolean =>
  t.same.some((x) => (isIsbn(x) ? had.isbn !== '' && bare(x) === bare(had.isbn) : bare(x) !== '' && bare(x) === bare(had.title)));

/** May this source be read here, whatever the place? `null`: yes. */
export function shut(t: Template, here: Omit<Here, 'templates'>): OnlyLink | null {
  if (t.read === undefined || t.use === 'link' || t.checked?.ok === false || (t.use === 'me' && !here.me) || (here.use === 'live' && !t.rights.live)) return 'off';
  return t.read.way === 'app' && here.device !== 'app' ? 'app' : null;
}

export function rowOf(t: Template, plan: Plan, here: Omit<Here, 'templates'>, place: string): Row | null {
  if (plan.links.length === 0) return null;
  const why = shut(t, here) ?? plan.no ?? null, reader: ReaderKind = here.me ? 'me' : 'everybody';
  const { step } = decide({ thing: null, reader, use: here.use, there: false, template: why === null ? { template: t.key, place } : null, find: { link: plan.links[0]!.url } });
  return step === 3 ? { key: t.key, template: t, plan, step, fetch: true } : { key: t.key, template: t, plan, step: 4, fetch: false, ...(why === null ? {} : { why }) };
}

/** Every source of Scripture that has the place, in the order of the operator. `options`: how the work counts that is cited. */
export function shelf(here: Here, place: string, had: readonly Had[] = [], options: PlaceOptions = {}): Row[] {
  const asked = askedPlace(place, options);
  if (asked.spans.length === 0) return [];
  return here.templates.flatMap((t) => {
    if (t.of !== 'bible' || had.some((h) => sameEdition(t, h))) return [];
    const plan = planOf(t, asked);
    /* a website without this book has nothing to say here: not even its first page */
    return plan.pages.length === 0 && plan.no === 'book' ? [] : (rowOf(t, plan, here, place) ?? []);
  });
}
