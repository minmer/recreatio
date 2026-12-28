/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §2, B) — THE MENU OF A KNOWLEDGE BASE, IN ONE FILE.
 *
 * Three people use a base, and each sees only their own things: who learns, who teaches (teacher mode is on), who writes. One line per
 * entry; the order of the lines is the order on the screen. The words stand in `locales/<lang>/cogitaMenu.json` (`menu.<id>`).
 *
 * <code>
 *   to rename an entry    its word in the three `cogitaMenu.json`
 *   to move an entry      its line up or down; `place` puts it in the bar, under "More" or under "Older"
 *   who sees it           `who` (learner: everybody on the side "Learn"; teacher: with teacher mode; author: the side "Write") and `when`
 *   the phone             `PHONE`: which three stand in the bar there
 * </code>
 *
 * <b>No address changes here.</b> `slug` and `covers` are words of today's addresses (`parts.ts`): every link in a text, a page, a message
 * or a bookmark goes on leading to the same page (`placeOf`), also when the entry of that page is not shown.
 *
 * Pure: no React, no store. `CogitaHome.tsx` gives the facts and draws what `menuOf` says. Check: `scripts/app-cogita-menu-check.mjs`.
 */

import { partOfTab, type CogitaPart } from './parts';

/** The two sides of the menu. "Write" holds what an author does, wherever its address lies (`learn/<base>/powtorki` is there too). */
export type MenuSide = 'learn' | 'write';
export type MenuWho = 'learner' | 'teacher' | 'author';
export type MenuPlaceId = 'world' | 'stories' | 'labs' | 'reviews' | 'progress' | 'order' | 'flows' | 'oldMap' | 'lessons' | 'classes' | 'live'
  | 'entries' | 'import' | 'suggestions' | 'setup' | 'lookUp' | 'suggest' | 'fromClass' | 'classSessions' | 'oldEntries' | 'worlds' | 'boards';

/** What the menu has to know of the base and of who is looking. */
export interface MenuFacts {
  /** May write in this base. */
  readonly writes: boolean;
  /** May lead a class with this base (`useLeadAreas`). */
  readonly leads: boolean;
  /** Teacher mode is on (and they may lead). */
  readonly teaching: boolean;
  /** The base has a world map: towers. Without one it is a base of facts. */
  readonly world: boolean;
  /** Points and rewards are on. */
  readonly rewards: boolean;
  /** Stories and flows as this person is offered them: a learner those of their mode (`story/storyMode.ts`), whoever writes all. */
  readonly stories: number;
  readonly labs: number;
  readonly flows: number;
  readonly classSessions: number;
  /** Views of the old hexagon landscape. */
  readonly landscapes: number;
  readonly templates: number;
  readonly oldEntries: number;
  /** 2026-12-26 — groups of worlds this base belongs to (`worlds/groups.ts`). */
  readonly groups: number;
  /** 2026-12-28 — boards of thoughts (`boards/`); a base without them shows no entrance. */
  readonly boards: number;
  /** Sessions, homework and competitions of my classes that are open now — asked only when "More" opens. */
  readonly openForMe: number;
}

type When = (f: MenuFacts) => boolean;
/** Another address that lights this entry: `postepy`, `nagrody/odznaki`, `nagrody/*` (`*`: any one step) — with a condition when it is not always so. */
type Cover = string | readonly [string, When];

export interface MenuTab { readonly slug: string; readonly key: string; readonly when?: When }

export interface MenuEntry {
  readonly id: MenuPlaceId;
  readonly who: MenuWho;
  /** The address this entry opens. */
  readonly slug: string;
  readonly covers: readonly Cover[];
  readonly place: 'bar' | 'more' | 'older';
  readonly when?: When;
  /** Another word than `menu.<id>`. */
  readonly name?: string;
  /** The second row, while this entry is lit. */
  readonly tabs?: readonly MenuTab[];
}

/**
 * What stands already. A page that is still being built is `false`: its line waits in the list and no menu shows it.
 * `lessons`: `lesson/prepare/LessonsPage.tsx` (COGITA-ORDER package 6).
 */
export const BUILT: { lessons: boolean } = { lessons: true };

/** THE list. Its order is the order on the screen (in a base of facts "Reviews" stands first, `menuOf`). */
export const MENU: readonly MenuEntry[] = [
  /* -- Learn ---------------------------------------------------------------------------------- */
  { id: 'world', who: 'learner', slug: 'swiat', covers: [], place: 'bar', when: (f) => f.world },
  { id: 'stories', who: 'learner', slug: 'odcinki', covers: [], place: 'bar', when: (f) => f.stories > 0 || (f.writes && f.world) },
  { id: 'labs', who: 'learner', slug: 'arkusze', covers: [], place: 'bar', when: (f) => f.labs > 0 || f.writes },
  { id: 'reviews', who: 'learner', slug: 'nauka', covers: [], place: 'bar' },
  {
    id: 'progress', who: 'learner', slug: 'postepy/ja', covers: ['nagrody', 'nagrody/odznaki', ['postepy', (f) => !f.writes && !f.teaching]], place: 'bar',
    tabs: [{ slug: 'postepy/ja', key: 'know' }, { slug: 'nagrody', key: 'rewards', when: (f) => f.rewards }]
  },
  /* 2026-12-26 — the map of its group of worlds; last in the bar: the phone has it under "More". */
  { id: 'worlds', who: 'learner', slug: 'swiaty', covers: [], place: 'bar', when: (f) => f.groups > 0 },
  /* -- only a base of facts, without towers -- */
  { id: 'order', who: 'learner', slug: 'sciezka', covers: [], place: 'bar', when: (f) => !f.world },
  { id: 'flows', who: 'learner', slug: 'przebiegi', covers: [], place: 'bar', when: (f) => !f.world && (f.flows > 0 || f.writes) },
  { id: 'oldMap', who: 'learner', slug: 'mapa', covers: [], place: 'bar', name: 'map', when: (f) => !f.world },
  /* 2026-12-28 — boards of thoughts are no part of the learning world: an entrance of their own, for whoever reads here and for whoever writes. */
  { id: 'boards', who: 'learner', slug: 'tablice', covers: [], place: 'bar', when: (f) => f.boards > 0 && !f.writes },
  /* -- with teacher mode -- */
  { id: 'lessons', who: 'teacher', slug: 'lekcje', covers: [], place: 'bar', when: () => BUILT.lessons },
  { id: 'classes', who: 'teacher', slug: 'klasy', covers: ['postepy'], place: 'bar', tabs: [{ slug: 'klasy', key: 'classes' }, { slug: 'postepy', key: 'classProgress' }] },
  { id: 'live', who: 'teacher', slug: 'sesje', covers: ['zawody'], place: 'bar', tabs: [{ slug: 'sesje', key: 'sessions' }, { slug: 'zawody', key: 'contests' }] },
  /* -- somebody who only reads: under "More" -- */
  { id: 'lookUp', who: 'learner', slug: 'wpisy', covers: [], place: 'more', when: (f) => !f.writes },
  { id: 'suggest', who: 'learner', slug: 'zaproponuj', covers: [], place: 'more', when: (f) => !f.writes },
  { id: 'fromClass', who: 'learner', slug: 'sesje', covers: ['zawody'], place: 'more', when: (f) => !f.writes && !f.teaching && f.openForMe > 0 },
  /* -- "Older": only while a base still has such things -- */
  { id: 'classSessions', who: 'learner', slug: 'zajecia', covers: [], place: 'older', when: (f) => f.classSessions > 0 },
  { id: 'oldMap', who: 'learner', slug: 'mapa', covers: [], place: 'older', when: (f) => f.world && f.landscapes > 0 },

  /* -- Write ---------------------------------------------------------------------------------- */
  { id: 'entries', who: 'author', slug: 'wpisy', covers: ['dodaj'], place: 'bar' },
  {
    id: 'import', who: 'author', slug: 'json', covers: ['do-zrobienia', 'przeglad'], place: 'bar',
    tabs: [{ slug: 'json', key: 'import' }, { slug: 'do-zrobienia', key: 'todo' }, { slug: 'przeglad', key: 'lookThrough' }]
  },
  { id: 'boards', who: 'author', slug: 'tablice', covers: [], place: 'bar', when: (f) => f.boards > 0 },
  { id: 'suggestions', who: 'author', slug: 'propozycje', covers: [], place: 'bar' },
  {
    id: 'setup', who: 'author', slug: 'ustawienia', place: 'bar',
    covers: ['schematy', 'powtorki', ['przebiegi', (f) => f.world], 'grafiki', 'nagrody/zasady', 'nagrody/*', 'wejscia', 'karty']
  },
  { id: 'oldEntries', who: 'author', slug: 'stare', covers: [], place: 'older', when: (f) => f.oldEntries > 0 }
];

/** The three of the phone, by who is there: the first three of the row that are there now (no stories: the next one comes in). */
export const PHONE: Readonly<Record<'learner' | 'facts' | 'teacher' | 'author', readonly MenuPlaceId[]>> = {
  learner: ['world', 'stories', 'reviews', 'progress'],
  facts: ['reviews', 'flows', 'progress'],
  teacher: ['world', 'lessons', 'classes', 'live'],
  author: ['entries', 'import', 'setup']
};

/** "Set up": one line for each thing, on one page (`SetUpPage.tsx`). Words: `setup.<key>` and one sentence `setup.<key>Says`. */
export interface SetUpLine { readonly slug: string; readonly key: string; readonly when?: When }
export const SET_UP: readonly SetUpLine[] = [
  /* The settings stand on the same page, below the list. */
  { slug: 'ustawienia', key: 'settings' },
  { slug: 'schematy/rodzaje', key: 'kinds' },
  { slug: 'schematy/dodawanie', key: 'forms' },
  { slug: 'schematy/wyswietlanie', key: 'views' },
  { slug: 'powtorki', key: 'plans' },
  { slug: 'przebiegi', key: 'flows', when: (f) => f.world },
  { slug: 'grafiki', key: 'graphics' },
  { slug: 'nagrody/zasady', key: 'rewards' },
  { slug: 'wejscia', key: 'anchors' },
  { slug: 'karty', key: 'templates', when: (f) => !f.world || f.templates > 0 }
];

/* -- What stands in the menu -------------------------------------------------------------------- */

export const sideOf = (e: MenuEntry): MenuSide => (e.who === 'author' ? 'write' : 'learn');

/** Shown to this person in this base now. */
const seen = (e: MenuEntry, f: MenuFacts): boolean =>
  (e.who === 'learner' || (e.who === 'teacher' ? f.teaching : f.writes)) && (e.when?.(f) ?? true);

export interface MenuNow {
  readonly side: MenuSide;
  readonly bar: readonly MenuEntry[];
  readonly more: readonly MenuEntry[];
  readonly older: readonly MenuEntry[];
  /** The page of this side when the address names none. */
  readonly first: string;
}

/** The menu of one side. Somebody who only reads has one menu, wherever the address lies: the learner's. */
export function menuOf(side: MenuSide, f: MenuFacts): MenuNow {
  const mine: MenuSide = side === 'write' && f.writes ? 'write' : 'learn';
  const all = MENU.filter((e) => sideOf(e) === mine && seen(e, f));
  const at = (place: MenuEntry['place']) => all.filter((e) => e.place === place);
  const bar = f.world ? at('bar') : [...at('bar').filter((e) => e.id === 'reviews'), ...at('bar').filter((e) => e.id !== 'reviews')];
  return { side: mine, bar, more: at('more'), older: at('older'), first: side === 'write' ? 'wpisy' : f.world ? 'swiat' : 'nauka' };
}

/**
 * Which `n` entries stand in the bar and which go under "More": the ones of `PHONE` first, then the others from the left. The order in the
 * bar stays the one of the list.
 */
export function standing(menu: MenuNow, f: MenuFacts, n: number): { readonly shown: readonly MenuEntry[]; readonly rest: readonly MenuEntry[] } {
  const wish = PHONE[menu.side === 'write' ? 'author' : f.teaching ? 'teacher' : f.world ? 'learner' : 'facts'];
  const rank = (e: MenuEntry) => { const i = wish.indexOf(e.id); return i < 0 ? wish.length + menu.bar.indexOf(e) : i; };
  const kept = new Set([...menu.bar].sort((a, b) => rank(a) - rank(b)).slice(0, Math.max(0, n)));
  return { shown: menu.bar.filter((e) => kept.has(e)), rest: menu.bar.filter((e) => !kept.has(e)) };
}

/* -- Which entry a page belongs to ---------------------------------------------------------------- */

/** How well an address of the list fits a trail: 0 not at all; a step that is named weighs more than any (`*`). */
function fits(slug: string, trail: readonly string[]): number {
  const steps = slug.split('/');
  if (steps.length > trail.length) return 0;
  let weight = 0;
  for (const [i, step] of steps.entries()) {
    if (step !== '*' && step !== trail[i]) return 0;
    weight += step === '*' ? 1 : 2;
  }
  return weight;
}

/** Which entry is lit on this page; `null`: a page without an entry (it opens all the same). */
export function entryOf(trail: readonly string[], f: MenuFacts): MenuEntry | null {
  let best: MenuEntry | null = null;
  let weight = 0;
  for (const e of MENU) {
    if (!seen(e, f)) continue;
    for (const cover of [e.slug, ...e.covers]) {
      const [slug, when] = typeof cover === 'string' ? [cover, undefined] as const : cover;
      const w = when === undefined || when(f) ? fits(slug, trail) : 0;
      if (w > weight) { best = e; weight = w; }
    }
  }
  return best;
}

/** The tab of the second row that is lit (`null`: the entry has no second row now). */
export function tabsOf(entry: MenuEntry | null, trail: readonly string[], f: MenuFacts): { readonly tabs: readonly MenuTab[]; readonly on: string } | null {
  const tabs = (entry?.tabs ?? []).filter((x) => x.when?.(f) ?? true);
  if (tabs.length < 2) return null;
  const at = [...tabs].sort((a, b) => fits(b.slug, trail) - fits(a.slug, trail))[0]!;
  return { tabs, on: fits(at.slug, trail) > 0 ? at.slug : tabs[0]!.slug };
}

/** The line of "Set up" a page belongs to — for "‹ Set up" and the heading above it. */
export function setUpLineOf(trail: readonly string[]): SetUpLine | null {
  /* An old address of the reward rules (`nagrody/<document>`) is the page of the rules. */
  const at = trail[0] === 'nagrody' && trail[1] !== undefined && trail[1] !== 'zasady' ? ['nagrody', 'zasady'] : trail;
  let best: SetUpLine | null = null;
  let weight = 0;
  for (const line of SET_UP) { const w = fits(line.slug, at); if (w > weight) { best = line; weight = w; } }
  return best;
}

/* -- Which page an address opens -------------------------------------------------------------------- */

/** Every first word of the pages, by who may open them (the conditions of `when` do not matter: a page opens also when its entry is hidden). */
const opensFor = (word: string): ReadonlySet<MenuWho> => new Set(MENU
  .filter((e) => [e.slug, ...e.covers.map((c) => (typeof c === 'string' ? c : c[0]))].some((slug) => slug.split('/')[0] === word))
  .map((e) => e.who));

/** Pages only a teacher or an author opens: for somebody who reads, it must be known first whether they may lead (`leads`). */
export const asksLeads = (trail: readonly string[]): boolean => {
  const who = opensFor(trail[0] ?? '');
  return who.has('teacher') && !who.has('learner');
};

function mayOpen(word: string, f: MenuFacts): boolean {
  if (partOfTab(word) === null || (word === 'lekcje' && !BUILT.lessons)) return false;
  if (f.writes) return true;
  const who = opensFor(word);
  return who.has('learner') || (who.has('teacher') && f.leads);
}

export interface MenuPlace {
  /** The way to the page: the word of the address first (or the first page of this side). */
  readonly trail: readonly string[];
  readonly entry: MenuEntry | null;
  readonly side: MenuSide;
}

/**
 * THE ONE PLACE that decides which page an address opens. Every known word opens its page, also when its entry is hidden; only an
 * unknown word — and a page of the author, for somebody who reads — leads to the first page.
 */
export function placeOf(part: CogitaPart, trail: readonly string[], f: MenuFacts): MenuPlace {
  const word = trail[0];
  const at = word !== undefined && mayOpen(word, f) ? [...trail] : [menuOf(part === 'knowledge' ? 'write' : 'learn', f).first];
  const entry = entryOf(at, f);
  const side: MenuSide = entry !== null ? sideOf(entry) : f.writes && partOfTab(at[0]) === 'knowledge' ? 'write' : 'learn';
  return { trail: at, entry, side };
}
