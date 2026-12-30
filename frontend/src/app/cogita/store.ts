/**
 * COGITA — DIE BAZA WIEDZY ALS SCHEMA, Einträge und Karten (COGITA.md §2–6).
 *
 * <b>Eine Schicht über dem versiegelten Speicher</b> (`libraryStore.ts`, den
 * die Bibliothek ebenso benutzt): dort liegen die Hüllen, der Abgleich, das
 * Speichern mit `stale`. Hier wird daraus, was Cogita braucht — die Arten
 * (eingebaut, geändert, eigene), die Entitäten mit ihren Etiketten und
 * Rückverweisen, die Dokumente (Vorlagen, Wiederholungen, Abläufe, Zbiory,
 * Widoki, Ustawienia), und die Karten.
 *
 * <b>0110 — mit ihren Quellen.</b> Eine Baza wiedzy steht NEBEN der
 * Bibliothek, nicht in ihr, und verweist auf andere, auch in anderen
 * Bereichen: auf Bibliotheken nur zum Verweisen (ihre Werke, Zitate, Personen
 * in Verweisfeldern und Zitaten), auf andere Bazy wiedzy zum Wiederverwenden
 * (ihre Arten, Einträge, Vorlagen, Wiederholungen, Abläufe gelten mit).
 * Geschrieben wird nur in die eigene.
 *
 * Gerechnet wird je Stand der Speicher einmal (`revision`) und nur, wenn
 * jemand fragt.
 */

import { projectLiturgyEntries } from '../library/liturgy/projection';
import { newId } from '../core/ids';
import { Pace } from '../core/steps';
import { emptySays, type Entry, type LibraryStore, type PreparedSave, type SaveInput } from '../library/libraryStore';
import { entryTitle, KINDS as LIBRARY_KINDS, type Lookup as MarkupLookup } from '../library/libraryKinds';
import { refsOf } from '../library/refIndex';
import { statementOf } from '../library/circles';
import { cardsOf, generatorProblem, questionCards, readTemplate, redrawCard, templatesFor, type Template } from './cards';
import type { GenWorld } from './generator';
import { blockMarkups, blockRefs, blocksKeyOf } from '../library/blocks';
import { statementTokens } from '../library/statement';
import { citedKeys } from '../library/libraryMarkup';
import { entityBlocks } from './statements';
import { type Card } from './cardBasics';
import { isBoundScope, readScope, type BoundMember } from './layers/layers';
import { DOC_KINDS, entityOf, entryData, isBaseKind, isDocKind, kindDefs, kindDoc, overrideEntryOf, plainKindOf, textTypeKind, type DocKind } from './kinds';
import { planKindRemoval, type KindRemoval } from './kindRemoval';
import type { Dependency, DependencyKind, Mark, Spacing } from './knowness';
import type { RevisionContext } from './revision';
import { kitLookup, withKits, type KitLookup } from '../pages/motion/scene/kitRefs';
import type { FlowFacts } from './logic';
import { DEPENDENCY_KINDS } from './knowness';
import { readImplied, readLinkWeight, type ImpliedSetup } from './implied';
import { readAreaSpacing, readAreaStack, spacingFor, type AreaSpacing, type AreaStack } from './spacing';
import { readLevelsSetup, type LevelsSetup } from './worldmap/wmRuns';
import { readDailyGoal } from './lessons';
import { fieldDependencies, prerequisiteGraph, type PrerequisiteGraph } from './prerequisites';
import { readGroups } from './worlds/groups';
import type { WorldGroup } from './worlds/types';
import type { JoinedParts } from './worlds/joined';
import type { WorldInput } from './worldmap/wmTypes';
import { joinLanguages, readLanguageKey, spokenData } from './lexicon/languages';
import { sureLang } from './lang';
import { fieldOf, labelOf, lookupOf, plainOf, refIndex, replaceRef, tellOf, valuesOf, fieldsOf, type Backlink, type Entity, type KindDef, type Lookup } from './schema';
import { readRule, ruleMatches, type RuleGroup, type SelectContext } from './selection';
import { readView } from './views';
import { movesOf, type Moves } from './boards/join';
import { proposalRow, seenOf, withoutShown } from './boards/proposal';
import { appLang, t, texts } from '../core/i18n';
import { isObject, str } from '../core/jsonKit';
import { fold } from '../shell/search';

/* -- Einstellungen einer Bibliothek als Kurs -------------------------------------------- */

export const MOTIVATIONS = ['none', 'progress', 'streaks', 'exploration', 'rewards'] as const;
export type Motivation = (typeof MOTIVATIONS)[number];

export const MOTIVATION_LABEL: Readonly<Record<Motivation, string>> = texts({
  none: 'cogitaData.motivation.none',
  progress: 'cogitaData.motivation.progress',
  streaks: 'cogitaData.motivation.streaks',
  exploration: 'cogitaData.motivation.exploration',
  /* 2026-11-02 — Punkte, Serie, Tagesziel, Stufen, Abzeichen nach einem Dokument „Nagrody" (`rewards.ts`). */
  rewards: 'cogitaData.motivation.rewards'
});

export interface DependencyEdge extends Dependency {
  /** Vorgeschlagen (aus Abläufen, Übergaben) und noch nicht bestätigt [E5]. */
  readonly proposed?: boolean;
}

export interface CogitaSettings {
  /** Wohin die Antworten der Lernenden gehen [E10]; fehlt: der eigene private Bereich (oder der der Bibliothek). */
  readonly storageAreaId?: string;
  /** Die Bibliothek, in die Lesende Vorschläge schreiben, bevor ein Autor sie annimmt [K2]. */
  readonly contributionLibraryId?: string;
  readonly motivation: Motivation;
  /**
   * 2026-11-01 (Lemma, 2.11) — mit „Serie dni nauki" (`streaks`): wie viele verschiedene Karten am Tag das Ziel sind
   * (fehlt es: `DEFAULT_DAILY_GOAL`). Ohne `streaks` wird nichts davon gezeigt.
   */
  readonly dailyGoal?: number;
  /**
   * 2026-11-02 — mit „Punkty i nagrody" (`rewards`): welches Dokument „Nagrody" dieser Baza in der Nauka gilt (fehlt
   * es: das erste, ohne eines die eingebaute Regel). Bausteine auf Seiten wählen ihr eigenes.
   */
  readonly rewards?: string;
  /** Die Perspektiven der Bibliothek [C8]. */
  readonly tags: readonly string[];
  /** Voraussetzungen, Vertiefungen, Zusammenhänge zwischen Einträgen [E3]. */
  readonly dependencies: readonly DependencyEdge[];
  /** Welche Wiederholungen das Gerät ohne Netz bereithält [E9]. */
  readonly offline: readonly string[];
  /** Die Seite, auf der man einer Sitzung beitritt (mit dem Baustein „Dołącz do sesji"). */
  readonly joinPage?: string;
  /** 0110 — worauf diese Baza wiedzy verweist: Bibliotheken und andere Bazy wiedzy, auch in anderen Bereichen. */
  readonly sources: readonly SourceRef[];
  /** 2026-11-04 — in welcher Sprache die Nauka dieser Baza spricht (`lang.ts`); fehlt sie: aus ihren Worten erkannt. */
  readonly language?: 'pl' | 'de' | 'en';
  /**
   * 2026-11-04 (Prompt 15) — die Abstände der Wiederholungen für alle, die hier lernen (`spacing.ts`), und ob sie sie
   * selbst ändern dürfen (`locked`); fehlt es: die Vorgabe (oder die eigene Einstellung des Lernenden).
   */
  readonly spacing?: AreaSpacing;
  /** 2026-11-05 — wie viele Karten eine Wiederholung zugleich hat (`spacing.ts`, Stapel), und ob die Lernenden es ändern dürfen. */
  readonly stack?: AreaStack;
  /**
   * 2026-11-09 (Weltkarte) — STUFEN DER EROBERUNG (`worldmap/wmRuns.ts`): wie viele (0–5), ihre Regeln, der Anteil gekonnter
   * Karten ohne Stufen, die Breite der Säulen, und ob die Lernenden es ändern dürfen. Fehlt es: 0 Stufen (wie bisher).
   */
  readonly levelsSetup?: LevelsSetup;
  /**
   * 2026-11-05 (Prompt 24) — der bleibende Name dieser Baza für Verweise aus anderen („@@historia:@…", `worlds.ts`):
   * klein, ohne Leerzeichen; bleibt, auch wenn die Baza umbenannt wird.
   */
  readonly handle?: string;
  /** 2026-11-05 (Prompt 24) — die anderen Bazy, auf die Verweise „@@name:…" hier zeigen (Name → Kennung); nie zusammengeführt. */
  readonly worlds: readonly WorldRef[];
  /** 2026-12-26 — zu welchen Gruppen von Welten sie gehört (`worlds/groups.ts`); fehlt es: zu keiner. */
  readonly groups?: readonly WorldGroup[];
  /**
   * 2026-11-15 — WOZU DIE BAZA DA IST: `work` — das Wissen eines Werks (Personen, Orte, Begriffe eines Buches im
   * Skryptorium, `scriptorium/work/`): die Nauka bietet sie nicht als Kurs an (auf Wunsch doch), die Wiedza drängt keine
   * Karten auf. Fehlt es: Lernen, wie bisher. Nichts wird gelöscht, wenn es wechselt.
   */
  readonly purpose?: 'work';
  /** 2026-12-30 — an earlier world put aside by those who write in it (`earlier/earlierWorlds.ts`): since when. Nothing else changes by it. */
  readonly putAside?: string;
  /**
   * 2026-12-06 (guide-good-world, „Ask the owner first“) — FÜR WEN UND IN WELCHER LAGE die Welt gebaut ist: Lernende, Vorwissen, Quelle zur
   * Hand, allein oder in der Klasse, wozu (Prüfung, Wettbewerb), Massgebliches — ein freier Text des Eigentümers. Die App rechnet nichts daraus;
   * `get_knowledge_setup` gibt ihn weiter (settings.audience), damit wer die Welt später verbessert, ihn findet. Fehlt es: nicht gesagt.
   */
  readonly audience?: string;
  /**
   * 2026-12-26 (COGITA-ORDER §4) — WAS DIESE WELT IST, in einem Satz für die Lernenden: er steht auf der Karte am Eingang der Welt
   * (`learnNext/WorldCard.tsx`). Fehlt er: dort stehen die Zahlen (Gebiete, Türme).
   */
  readonly description?: string;
  /**
   * 2026-12-04 — MITGEWUSST (`implied.ts`): ob richtige Antworten oben als Zeugnis für die Grundlagen zählen, mit Gewicht, Abfall
   * je Schritt, Schwelle, Stichprobe und der Gutschrift nach unten in der Einstufung. Fehlt es: wie bisher.
   */
  readonly implied?: ImpliedSetup;
}

/** 2026-12-06 — wie lang der Text „für wen“ (`audience`) höchstens ist. */
export const AUDIENCE_MAX = 4000;
/** 2026-12-26 — und der Satz „was diese Welt ist“ (`description`). */
export const DESCRIPTION_MAX = 300;

/** 2026-11-15 — ist diese Baza das Wissen eines Werks (und kein Kurs)? */
export const isWorkBase = (settings: Pick<CogitaSettings, 'purpose'>): boolean => settings.purpose === 'work';

/** 2026-11-05 (Prompt 24) — eine andere Baza, auf die hier verwiesen wird (`worlds.ts`). */
export interface WorldRef {
  readonly id: string;
  readonly handle: string;
  readonly name: string;
}

/** Ein bleibender Name einer Baza: klein, Buchstaben, Ziffern, „-" und „_", höchstens 40. */
export const WORLD_HANDLE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export const readHandle = (raw: unknown): string | undefined => {
  if (typeof raw !== 'string') return undefined;
  const h = raw.trim().toLowerCase().replace(/^@+/, '');
  return WORLD_HANDLE.test(h) ? h : undefined;
};

/** So viele andere Welten kennt eine Baza höchstens. */
export const WORLDS_MAX = 40;

export function readWorlds(raw: unknown): WorldRef[] {
  const out: WorldRef[] = [];
  for (const one of Array.isArray(raw) ? raw : []) {
    if (typeof one !== 'object' || one === null || out.length >= WORLDS_MAX) continue;
    const o = one as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    const handle = readHandle(o.handle);
    if (id === '' || handle === undefined || out.some((w) => w.handle === handle)) continue;
    out.push({ id, handle, name: typeof o.name === 'string' && o.name.trim() !== '' ? o.name.trim().slice(0, 120) : handle });
  }
  return out;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : []);

export function readSettings(raw: unknown): CogitaSettings {
  const d = isObject(raw) ? raw : {};
  const dependencies: DependencyEdge[] = [];
  for (const one of Array.isArray(d.dependencies) ? d.dependencies : []) {
    if (!isObject(one)) continue;
    const parent = str(one.parent);
    const child = str(one.child);
    const kind = (DEPENDENCY_KINDS as readonly string[]).includes(str(one.kind)) ? (one.kind as DependencyKind) : 'prerequisite';
    const impact = typeof one.impact === 'number' && Number.isFinite(one.impact) ? Math.max(0, Math.min(1, one.impact)) : 0.5;
    if (parent === '' || child === '' || parent === child) continue;
    /* 2026-12-04 (Mitgewusst) — das eigene Gewicht der Kante, begrenzt auf 0–1. */
    const weight = readLinkWeight(one.weight);
    dependencies.push({ parent, child, kind, impact, ...(weight === undefined ? {} : { weight }), ...(one.proposed === true ? { proposed: true } : {}) });
  }
  const dailyGoal = readDailyGoal(d.dailyGoal);
  const spacing = readAreaSpacing(d.spacing);
  const stack = readAreaStack(d.stack);
  const levelsSetup = readLevelsSetup(d.levelsSetup);
  const handle = readHandle(d.handle);
  const implied = readImplied(d.implied);
  const groups = readGroups(d.groups);
  return {
    storageAreaId: str(d.storageAreaId) || undefined,
    contributionLibraryId: str(d.contributionLibraryId) || undefined,
    motivation: (MOTIVATIONS as readonly string[]).includes(str(d.motivation)) ? (d.motivation as Motivation) : 'progress',
    ...(dailyGoal === undefined ? {} : { dailyGoal }),
    ...(str(d.rewards).trim() === '' ? {} : { rewards: str(d.rewards).trim() }),
    tags: strings(d.tags),
    dependencies,
    offline: strings(d.offline),
    ...(str(d.joinPage).trim() === '' ? {} : { joinPage: str(d.joinPage).trim().replace(/^#?\/+/, '') }),
    sources: readSources(d.sources),
    ...(d.language === 'pl' || d.language === 'de' || d.language === 'en' ? { language: d.language } : {}),
    ...(spacing === undefined ? {} : { spacing }),
    ...(stack === undefined ? {} : { stack }),
    ...(levelsSetup === undefined ? {} : { levelsSetup }),
    ...(handle === undefined ? {} : { handle }),
    worlds: readWorlds(d.worlds),
    ...(groups.length === 0 ? {} : { groups }),
    ...(d.purpose === 'work' ? { purpose: 'work' as const } : {}),
    ...(str(d.putAside) === '' ? {} : { putAside: str(d.putAside) }),
    ...(str(d.audience).trim() === '' ? {} : { audience: str(d.audience).trim().slice(0, AUDIENCE_MAX) }),
    ...(str(d.description).trim() === '' ? {} : { description: str(d.description).trim().slice(0, DESCRIPTION_MAX) }),
    ...(implied === undefined ? {} : { implied })
  };
}

/* -- 0110: die Quellen einer Baza wiedzy ---------------------------------------------------- */

/**
 * WIE EINE QUELLE GEBRAUCHT WIRD. Eine BIBLIOTHEK (`books`) nur zum
 * Verweisen: ihre Werke, Zitate, Personen und Themen stehen in Verweisfeldern
 * und Zitaten, nie als Karten. Eine andere BAZA WIEDZY (`knowledge`) zum
 * Wiederverwenden: ihre Arten, Einträge, Vorlagen, Wiederholungen und Abläufe
 * gelten hier mit — geändert werden sie dort.
 */
export type SourceKind = 'books' | 'knowledge' | 'writing' | 'liturgy';

export interface SourceRef {
  readonly id: string;
  readonly kind: SourceKind;
  /** Wie sie hiess, als sie dazukam — damit die Liste sie nennt, auch wenn sie gerade nicht lesbar ist. */
  readonly name: string;
  /** 2026-12-26 — not written in the settings: the home of an addition (`library/circles.ts`), or a knowledge base the home itself draws from (`Source.lent`). */
  readonly lent?: true;
}

/** Eine geöffnete Quelle: ihr Speicher (versiegelt unter ihrem eigenen Bereich), wie sie gebraucht wird, ihr Name. */
export interface Source {
  readonly store: LibraryStore;
  readonly kind: SourceKind;
  readonly name: string;
  /**
   * 2026-12-26 (documentation/COGITA-WORLDS.md, 4a) — only LENT to an addition: its kinds, templates, looks, drawings and laboratories
   * hold here, and its entries can be pointed at; none of them is learned, listed or counted here — they are won in their own world.
   */
  readonly lent?: true;
}

/** Woher ein Eintrag kommt — aus dieser Baza wiedzy oder aus einer ihrer Quellen. */
export interface Origin {
  readonly libraryId: string;
  readonly areaId: string;
  readonly name: string;
  readonly own: boolean;
  readonly kind: SourceKind;
}

export function readSources(raw: unknown): SourceRef[] {
  const out: SourceRef[] = [];
  for (const one of Array.isArray(raw) ? raw : []) {
    if (!isObject(one) || out.length >= 20) continue;
    const id = str(one.id).trim();
    if (id === '' || out.some((s) => s.id === id)) continue;
    /* 2026-10-23 — auch ein Skryptorium (`writing`): seine Texte sind Stoff wie die Einträge einer Bibliothek. */
    const kind: SourceKind = one.kind === 'books' ? 'books' : one.kind === 'writing' ? 'writing' : one.kind === 'liturgy' ? 'liturgy' : 'knowledge';
    out.push({ id, kind, name: str(one.name).trim().slice(0, 120) || (kind === 'books' ? 'Biblioteka' : kind === 'writing' ? 'Skryptorium' : kind === 'liturgy' ? 'Liturgia' : 'Baza wiedzy') });
  }
  return out;
}

/** Was eine Bibliothek oder ein Skryptorium ist und keine Baza wiedzy: diese Arten legt man dort an — hier verweist man auf sie (aus `libraryKinds.ts`). */
export const BOOK_KINDS: ReadonlySet<string> = new Set(LIBRARY_KINDS.map((k) => k.kind));

/** Was eine wiederverwendete Baza wiedzy mitbringt — Einstellungen, Widoki, Vorschläge und Arten (die kommen über das Schema) bleiben ihre. */
/* 2026-12-11 (Schichten) — auch Odcinki, Arkusze, Zajęcia und Medien: ihre gebundenen Fragen kommen als Einträge mit. */
const SHARED_DOCS: ReadonlySet<string> = new Set<DocKind>(['template', 'revision', 'flow', 'look', 'rules', 'values', 'collection', 'merge', 'addform', 'reward', 'unit', 'graphic', 'kit', 'episode', 'worksheet', 'classsession', 'media', 'board']);

/** 2026-12-26 — what a base takes from a source that is only lent (`Source.lent`): what its own entries are made and shown with. */
const LENT_DOCS: ReadonlySet<string> = new Set<DocKind>(['template', 'look', 'rules', 'values', 'addform', 'graphic', 'kit', 'media', 'board']);

/* -- Zbiory: gespeicherte Filter und Listen [F1, F19] -------------------------------------- */

/* 2026-10-22 (Schritt 9) — die Regel gehört zur Auswahl, die Widoki und Powtórki teilen (`selection.ts`). */

export interface Collection {
  readonly id: string;
  readonly name: string;
  readonly rule: RuleGroup | null;
  readonly list: readonly string[];
}

export const readCollection = (id: string, raw: unknown): Collection => {
  const d = isObject(raw) ? raw : {};
  return { id, name: str(d.name).trim() || t('cogitaData.docKind.collection'), rule: readRule(d.rule), list: strings(d.list) };
};

/**
 * DIE KARTEN EINER BAZA (`CogitaLibrary.cards`). 2026-12-11 (Schichten, documentation/cogita-layers/DESIGN.md §3): `cards` sind nur die
 * Karten der Basis — die EINE Quelle jedes Planers (Wiederholungen, fällige Zahlen, Türme, Einstufung, Spiele, Prüfungen); die gebundenen
 * Karten (Fragen mit "scope" narrative | worksheet | class) stehen in `context` und gehen nur an ihren Besitzer (`contextCards`).
 */
export interface CardSet {
  readonly cards: Card[];
  readonly problems: Map<string, string[]>;
  readonly context: Card[];
}

/**
 * 2026-12-11 (Schichten) — DIE GEBUNDENEN KARTEN AUS DER LISTE NEHMEN und jeder Basisfassung ihrer Gruppe als `bound` mitgeben (Schlüssel,
 * Fingerabdruck): `variants.ts` zählt ihre Antworten zur Gruppe. Eine Gruppe ohne Basisfassung trägt sie nirgends hin (ein Befund der
 * Prüfung). Ohne gebundene Karten: die Liste, wie sie ist.
 */
export function splitBound(all: Card[], problems: Map<string, string[]>): CardSet {
  if (!all.some((c) => c.scope !== undefined)) return { cards: all, problems, context: [] };
  const cards: Card[] = [];
  const context: Card[] = [];
  const byGroup = new Map<string, BoundMember[]>();
  for (const c of all) {
    if (c.scope === undefined) { cards.push(c); continue; }
    context.push(c);
    if (c.group === undefined) continue;
    const list = byGroup.get(c.group);
    const one: BoundMember = { key: c.key, fingerprint: c.fingerprint };
    if (list === undefined) byGroup.set(c.group, [one]); else if (!list.some((b) => b.key === c.key)) list.push(one);
  }
  for (let i = 0; i < cards.length; i += 1) {
    const c = cards[i]!;
    const bound = c.group === undefined ? undefined : byGroup.get(c.group);
    if (bound !== undefined) cards[i] = { ...c, bound };
  }
  return { cards, problems, context };
}

/**
 * 2026-11-03 — GERECHNETE KARTEN JE SPEICHER (über Bilder hinweg: eine `CogitaLibrary` lebt mit ihrem Bild, der Speicher
 * länger) — je Samen das Ergebnis und der Stand, aus dem es kam.
 */
const cardsDone = new WeakMap<LibraryStore, Map<string, { readonly stamp: string; readonly result: CardSet }>>();

/** 2026-11-03 — was ein Import in einem Zug speichert (`saveBatch`): ein Rodzaj, eine Entität, ein Dokument. */
export type BatchItem =
  | { readonly sort: 'kind'; readonly def: KindDef; readonly marks?: Readonly<Record<string, unknown>> }
  /* `proposal` (2026-12-27) — what an import brings for the boards waits for the author (`boards/proposal.ts`). */
  | { readonly sort: 'entity'; readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>>; readonly marks?: Readonly<Record<string, unknown>>; readonly proposal?: boolean }
  | { readonly sort: 'doc'; readonly kind: DocKind; readonly id: string; readonly data: Readonly<Record<string, unknown>>; readonly proposal?: boolean };

/**
 * 2026-12-25 (Cogita package 2) — THE NAMES OF AN ENTRY SURVIVE EVERY SAVE: the lasting name it has (`_ref`) stays, and the
 * names it carries from merges (`_refs`) are only ever added to. Texts and other bases name it by them (`@@handle:@name`), so a
 * file, an editor or a mark that brings another `_ref` or a shorter `_refs` changes neither; a name it did not have yet may come.
 * Every save of an entity, a kind and a document goes through here (`app-ref-names-check.mjs`).
 */
export function keepNames(before: Readonly<Record<string, unknown>> | undefined, data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);
  const out: Record<string, unknown> = { ...data };
  if (typeof before?._ref === 'string' && before._ref !== '') out._ref = before._ref;
  const own = typeof out._ref === 'string' ? out._ref.toLowerCase() : '';
  const seen = new Set<string>();
  const carried: string[] = [];
  for (const name of [...names(before?._refs), ...names(data._refs)]) {
    const key = name.toLowerCase();
    if (key === own || seen.has(key)) continue;
    seen.add(key);
    carried.push(name);
  }
  if (carried.length > 0) out._refs = carried; else delete out._refs;
  return out;
}

/* -- Die Baza wiedzy --------------------------------------------------------------------- */

interface Memo {
  readonly stamp: string;
  readonly kinds: readonly KindDef[];
  /** Ohne die Arten der Bibliotheken — was man hier anlegt und lernt. */
  readonly contentKinds: readonly KindDef[];
  readonly entities: readonly Entity[];
  /** Was Bibliotheken beisteuern: nur zum Verweisen, nie zum Lernen. */
  readonly refs: readonly Entity[];
  readonly look: Lookup;
  readonly byKind: Map<string, Entity[]>;
  readonly docs: Map<DocKind, Entry[]>;
  readonly origin: Map<string, Origin>;
  backlinks: Map<string, Backlink[]> | null;
  /** 2026-10-25 — die eigenen Einträge nach ihrem Namen aus einem Import (`_ref`, dazu `_refs` zusammengeführter). */
  refs2: Map<string, Entry[]> | null;
  moves: Moves | null;
  /** 2026-12-26 — the same of the sources of kind `knowledge`, with the source each stands in (`namedInSource`). */
  refs3: Map<string, { readonly entry: Entry; readonly source: Source }[]> | null;
  /** 2026-10-25 — die beantworteten Fragen (Aussagen, auf die eine Aussage zeigt oder unter denen ein Schritt liegt). */
  answered: Set<string> | null;
  search: Map<string, string> | null;
  refSearch: Map<string, string> | null;
  markup: MarkupLookup | null;
  /** 2026-10-22 — die eigenen Arten und die der Bibliotheken, aus denen Stoff kommt. */
  materialKinds: readonly KindDef[] | null;
  /** 2026-10-23 (Schritt 5) — die Arten der anderen Teile: der Bibliothek, des Skryptorium und seine Rodzaje tekstów. */
  foreign: ReadonlySet<string>;
  /** 2026-10-27 — die Abhängigkeiten (Ustawienia und Felder „Najpierw trzeba znać") und ihr Graph der Voraussetzungen. */
  deps: { readonly all: Dependency[]; readonly graph: PrerequisiteGraph } | null;
  /** 2026-10-22 (Schritt 9) — wer auf welchen Eintrag zeigt, überhaupt (für „Idź po odwołaniu" rückwärts). */
  links: Map<string, Set<string>> | null;
}

/** Suchtext je Entität: Etikett, Unterscheidung, alle Textwerte — ohne Akzente. */
function searchIndex(entities: readonly Entity[], look: Lookup): Map<string, string> {
  const index = new Map<string, string>();
  for (const e of entities) {
    const parts = [labelOf(e, look), tellOf(e, look)];
    /* `definition__in` only says which language the text is in (`lexicon/languages.ts`); the other languages are found like the text. */
    for (const [k, v] of Object.entries(e.data)) if (typeof v === 'string' && !k.endsWith('__in')) parts.push(plainOf(v));
    index.set(e.id, fold(parts.join(' ')));
  }
  return index;
}

/**
 * 2026-10-25 — EIN VORHANDENER EINTRAG WECHSELT NIE SEINE SORTE: eine Entität bleibt Entität, ein
 * Rodzaj Rodzaj, ein Dokument eine Art Dokument. Sonst schriebe ein Import mit einer Kennung, die
 * schon etwas anderes trägt, einen Widok über einen Eintrag.
 */
function sameSort(before: Entry | undefined, sort: 'entity' | DocKind): void {
  if (before === undefined) return;
  const was = isDocKind(before.kind) ? before.kind : 'entity';
  if (was !== sort) throw new Error(t('cogitaData.store.otherSort'));
}

/** What changed in a store itself (`LibraryStore.content`); one made for a view or a check has only `revision`. */
const contentOf = (s: { readonly revision: number; readonly content?: number }): number => s.content ?? s.revision;

export class CogitaLibrary {
  constructor(readonly store: LibraryStore, readonly writes: boolean) {}

  private memo: Memo | null = null;
  private cardMemo: { revision: number; seed: string; made: Promise<CardSet> } | null = null;
  private sources: readonly Source[] = [];
  private round = 0;

  /** Ein Python-Läufer für die Vorlagen — von aussen hereingereicht, damit die Rechnung ohne Browser prüfbar bleibt. */
  python: ((code: string, args: readonly unknown[]) => Promise<unknown>) | undefined;

  get libraryId(): string { return this.store.libraryId; }
  get areaId(): string { return this.store.areaId; }

  /** 2026-12-26 — a home and one addition shown as one world (`worlds/joined.ts`): the two bases; `undefined` for a base by itself. */
  get parts(): JoinedParts | undefined { return undefined; }
  /** The library a file lies in, and the base that made a card: this one, except in the joined view. */
  fileOwner(ref: { readonly file: string; readonly library?: string }): string { return ref.library ?? this.libraryId; }
  genWorldFor(_card: Card): GenWorld { return this.genWorld(); }
  /** The last word on what the map reads (`worldmap/wmInput.ts`). */
  shapeWorld(input: WorldInput): WorldInput { return input; }

  /** Steigt mit jeder Änderung — der eigenen und der jeder Quelle (alle steigen nur). */
  get revision(): number {
    return contentOf(this.store) + this.round + this.sources.reduce((sum, s) => sum + contentOf(s.store), 0);
  }

  /** 0110 — die geöffneten Quellen (`sources.ts` lädt sie); gerechnet wird beim nächsten Fragen. */
  setSources(list: readonly Source[]): void {
    this.sources = list.filter((s) => s.store.libraryId !== this.store.libraryId);
    this.round += 1;
  }

  sourceList(): readonly Source[] { return this.sources; }

  private stamp(): string {
    return `${contentOf(this.store)}|${this.round}|${this.sources.map((s) => contentOf(s.store)).join(',')}`;
  }

  private fresh(): Memo {
    const stamp = this.stamp();
    if (this.memo !== null && this.memo.stamp === stamp) return this.memo;
    /* 2026-12-27 (boards) — with what waits for the author's yes, as it would be (`boards/proposal.ts`). */
    const own = seenOf(this.store).list;
    const theirs = this.sources.filter((s) => s.kind === 'knowledge' && s.lent !== true).flatMap((s) => seenOf(s.store).list);
    const lent = this.sources.filter((s) => s.kind === 'knowledge' && s.lent === true).flatMap((s) => seenOf(s.store).list);
    const books = this.sources.filter((s) => s.kind === 'books' || s.kind === 'writing' || s.kind === 'liturgy').flatMap((s) => s.kind === 'liturgy' ? projectLiturgyEntries(s.store.all()) : s.store.all());
    const merged = new Set<string>();
    for (const e of [...own, ...theirs, ...lent]) if (e.kind === 'merge' && typeof e.data.from === 'string') merged.add(e.data.from);
    /* Zuerst die Quellen, dann die eigenen: wer hier eine eingebaute Art ändert, gewinnt. */
    /* 2026-10-23 (Schritt 5) — die Rodzaje tekstów der Skryptoria, aus denen die Baza schöpft, sind Rodzaje wie andere (ihre Kennung). */
    const types = books.filter((e) => e.kind === 'texttype').map(textTypeKind);
    const kinds = [...kindDefs([...lent, ...theirs, ...own]), ...types];
    const foreign = new Set([...BOOK_KINDS, ...types.map((k) => k.id)]);
    const entities = [...own, ...theirs].map(entityOf).filter((e): e is Entity => e !== null && !merged.has(e.id));
    const refs = [...books.map(entityOf), ...lent.map(entityOf).filter((e) => e !== null && !merged.has(e.id))].filter((e): e is Entity => e !== null);
    const added = new Set([...lent, ...theirs, ...own].flatMap((e) => (e.kind === 'kind' && typeof e.data.builtin === 'string' ? [e.data.builtin] : [])));
    const byKind = new Map<string, Entity[]>();
    for (const e of entities) for (const k of e.kinds) { const list = byKind.get(k); if (list === undefined) byKind.set(k, [e]); else list.push(e); }
    const docs = new Map<DocKind, Entry[]>(DOC_KINDS.map((k) => [k, []]));
    for (const e of own) if (docs.has(e.kind as DocKind)) docs.get(e.kind as DocKind)!.push(e);
    for (const e of theirs) if (SHARED_DOCS.has(e.kind)) docs.get(e.kind as DocKind)!.push(e);
    for (const e of lent) if (LENT_DOCS.has(e.kind)) docs.get(e.kind as DocKind)!.push(e);
    const origin = new Map<string, Origin>();
    const mark = (store: LibraryStore, name: string, kind: SourceKind, mine: boolean) => {
      const from: Origin = { libraryId: store.libraryId, areaId: store.areaId, name, own: mine, kind };
      for (const e of seenOf(store).list) if (!origin.has(e.id)) origin.set(e.id, from);
    };
    mark(this.store, t('cogitaData.store.thisBase'), 'knowledge', true);
    for (const s of this.sources) mark(s.store, s.name, s.kind, false);
    this.memo = {
      /*
        2026-10-18 — KEIN RODZAJ VON SICH AUS: die eingebauten (seit
        2026-10-23 nur noch Pytanie) stehen nur da, wo man sie hinzugefügt (oder geändert) hat oder
        wo es Einträge von ihnen gibt. Die Maschine kennt sie trotzdem (`look`).
      */
      stamp, kinds, contentKinds: kinds.filter((k) => !foreign.has(k.id) && (!isBaseKind(k.id) || byKind.has(k.id) || added.has(k.id))), entities, refs,
      look: lookupOf(kinds, [...entities, ...refs]), byKind, docs, origin, backlinks: null, refs2: null, moves: null, refs3: null, answered: null, search: null, refSearch: null, markup: null, materialKinds: null, foreign, links: null, deps: null
    };
    return this.memo;
  }

  /** Die Arten dieser Baza wiedzy — eingebaut, geändert, eigene, aus wiederverwendeten Quellen; ohne die der Bibliotheken. */
  get kinds(): readonly KindDef[] { return this.fresh().contentKinds; }
  /** Dazu die Arten der Bibliotheken — als Ziele eines Verweises. */
  get refKinds(): readonly KindDef[] { return this.fresh().kinds; }

  /**
   * 2026-10-22 — STOFF ZUM LERNEN (Schritt 5): die eigenen Arten und die Arten
   * der Bibliotheken, aus denen diese Baza wiedzy schöpft — sofern dort
   * Einträge stehen (Cytaty, Dzieła, Teksty, Komentarze …). Szablony und
   * Powtórki dürfen sie wählen; „Wpisy" listet weiter nur das Eigene.
   */
  get materialKinds(): readonly KindDef[] {
    const m = this.fresh();
    m.materialKinds ??= [...m.contentKinds, ...m.kinds.filter((k) => m.foreign.has(k.id) && m.refs.some((r) => r.kinds.includes(k.id)))];
    return m.materialKinds;
  }

  /** Die Einträge einer Art als Stoff: die eigenen (und die der Bazy wiedzy) — bei einer Art der Bibliotheken und Skryptoria (auch einem Rodzaj tekstu) deren Einträge. */
  material(kindId: string): readonly Entity[] {
    const own = this.ofKind(kindId);
    if (!this.isForeignKind(kindId)) return own;
    return [...own, ...this.fresh().refs.filter((r) => r.kinds.includes(kindId))];
  }

  /** 2026-10-23 (Schritt 5) — eine Art der anderen Teile (Bibliothek, Skryptorium, ein Rodzaj tekstu): man verweist auf sie, man legt sie hier nicht an. */
  isForeignKind(kindId: string): boolean { return this.fresh().foreign.has(kindId); }

  /** Woraus die Wpisy rodzaju und Dystraktory eines Szablons schöpfen: für Stoff einer Bibliothek aus dem Stoff, sonst aus dem Eigenen. */
  poolFor(entity: Entity): (kindId: string) => readonly Entity[] {
    return this.fresh().refs.includes(entity) ? (k) => this.material(k) : (k) => this.ofKind(k);
  }

  /**
   * 2026-11-03 — EINE ART AUS DEM, WAS IN EINEM GENERATOR STEHT (`generator.ts`): ihre Kennung, ihr bleibender Name aus
   * einem Import (`@chem/jon` — so bleibt ein exportiertes Pytanie in einer anderen Baza gültig) oder ihr Name.
   */
  kindOf(ref: string): string | undefined {
    const bare = ref.trim().replace(/^@/, '');
    if (bare === '') return undefined;
    if (this.kind(bare) !== undefined) return bare;
    const lasting = this.namedAnywhere(bare, 'kind');
    if (lasting !== undefined) return lasting.id;
    const named = this.refKinds.find((k) => k.name.toLocaleLowerCase('pl-PL') === bare.toLocaleLowerCase('pl-PL'));
    return named?.id;
  }

  /**
   * 2026-12-18 — a named base graphic ("@name", id or name) with its drawing — for a question that points to a scene (`questionGraphic.ts`).
   * `kits` false: the base's kits are not put in yet (an import puts its own kits first, `planWithKits`).
   */
  namedGraphic(ref: string, kits = true): { readonly id: string; readonly drawing: Record<string, unknown> } | null {
    const r = ref.trim();
    const name = r.startsWith('@') ? r.slice(1) : r;
    const list = this.docs('graphic');
    const hit = list.find((e) => e.id === r) ?? (r.startsWith('@') ? this.namedAnywhere(name, 'graphic') : undefined)
      ?? list.find((e) => String(e.data.name ?? '').trim().toLowerCase() === name.toLowerCase());
    let d: unknown = hit?.data.drawing;
    if (typeof d === 'string') { try { d = JSON.parse(d) as unknown; } catch { d = null; } }
    if (hit === undefined || typeof d !== 'object' || d === null || Array.isArray(d)) return null;
    return { id: hit.id, drawing: kits ? this.withKits(d as Record<string, unknown>) : d as Record<string, unknown> };
  }

  /** 2026-12-20 — A KIT OF THIS BASE ("@lab/kit", its id or name) for the scenes that name it (`pages/motion/scene/kitRefs.ts`). */
  kit(name: string): Record<string, unknown> | null {
    return this.kitsNow().lookup(name);
  }

  /** A drawing with the kits of this base in the place of their names — the same object as long as the base stands still. */
  withKits<T>(drawing: T): T {
    const { lookup, made } = this.kitsNow();
    if (typeof drawing !== 'object' || drawing === null) return withKits(drawing, lookup);
    const had = made.get(drawing);
    if (had !== undefined) return had as T;
    const now = withKits(drawing, lookup);
    made.set(drawing, now as object);
    return now;
  }

  private kitMemo: { readonly revision: number; readonly lookup: KitLookup; readonly made: WeakMap<object, object> } | null = null;
  private kitsNow(): { readonly lookup: KitLookup; readonly made: WeakMap<object, object> } {
    if (this.kitMemo === null || this.kitMemo.revision !== this.revision) this.kitMemo = { revision: this.revision, lookup: kitLookup(this.docs('kit')), made: new WeakMap() };
    return this.kitMemo;
  }

  /** 2026-11-03 — woraus ein Generator Einträge zieht: die Einträge dieser Baza (und ihres Stoffs), ihre Arten. */
  genWorld(): GenWorld {
    return { look: this.look, pool: (kind) => this.material(kind), kindOf: (ref) => this.kindOf(ref), graphic: (ref) => this.namedGraphic(ref), withKits: (drawing) => this.withKits(drawing) };
  }

  /**
   * 2026-11-03 — EINE NEUE FASSUNG EINER KARTE MIT ZUFALL (für jedes neue Zeigen in einem Lauf): ein Pytanie mit
   * Generator neu gezogen, eine Karte eines Szablon mit Zufall neu gerechnet — mit diesem Samen. Gelingt es nicht (kein
   * Zug, die Karte gibt es so nicht mehr), bleibt die alte.
   */
  async redrawn(card: Card, seed: string): Promise<Card> {
    if (!card.varies || card.entity === undefined) return card;
    const entity = this.entity(card.entity);
    if (entity === undefined) return card;
    if (card.template === undefined) return redrawCard(card, entity, seed, this.genWorld());
    const template = this.templates().find((t) => t.id === card.template);
    if (template === undefined) return card;
    const done = await cardsOf(template, { look: this.look, entity, pool: this.poolFor(entity), seed, kindOf: (ref) => this.kindOf(ref), ...(this.python === undefined ? {} : { python: this.python }) });
    return done.cards.find((c) => c.key === card.key) ?? card;
  }

  /**
   * Was eine Powtórka zum Wählen braucht — die Karten, die Arten eines
   * Eintrags (auch eines aus einer Bibliothek), Zbiory, Themen, den
   * Fortschritt, und (2026-10-22) woher ein Eintrag kommt.
   */
  revisionContext(cards: readonly Card[], marks: (key: string) => readonly Mark[], now: number, flows?: ReadonlyMap<string, FlowFacts>, spacing?: Spacing): RevisionContext {
    return {
      /* 2026-11-04 (Prompt 15) — die Abstände des Lernenden (`spacingFor(lib, learner)`); ohne sie die der Baza, sonst die Vorgabe. */
      spacing: spacing ?? spacingFor(this, null),
      ...(flows === undefined || flows.size === 0 ? {} : { flows }),
      cards,
      kindsOf: (id) => this.entity(id)?.kinds ?? [],
      collection: (id) => this.members(id),
      marks,
      now,
      from: (id) => this.origin(id)?.libraryId,
      select: this.selectContext(),
      /* 2026-10-27 — die Reihenfolge des Lernens: „Idź po kolejności nauki", „to, co wcześniej", „najpierw ogólne". */
      deps: this.dependencies(),
      /* 2026-10-30 — ein gespeicherter Widok als Quelle einer Powtórka. */
      viewSteps: (id) => { const doc = this.docs('view').find((e) => e.id === id); return doc === undefined ? undefined : readView(doc.data).steps; }
    };
  }
  get look(): Lookup { return this.fresh().look; }
  kind(id: string): KindDef | undefined { return this.fresh().look.kind(id); }
  entities(): readonly Entity[] { return this.fresh().entities; }
  entity(id: string): Entity | undefined { return this.fresh().look.entity(id); }
  entry(id: string): Entry | undefined {
    for (const s of [this.store, ...this.sources.map((x) => x.store)]) { const waiting = seenOf(s).byId.get(id); if (waiting !== undefined) return waiting; }
    return this.store.get(id) ?? this.sources.map((s) => s.store.get(id)).find((e) => e !== undefined);
  }
  /** 2026-12-27 — what these kinds are for the boards: a card, an issue. Such an entry is no part of the learning world (map, cards, progress, checks). */
  forBoards(kinds: readonly string[]): 'card' | 'issue' | null { return (kinds[0] === undefined ? undefined : this.kind(kinds[0]))?.boards?.as ?? null; }
  /** The entries of the learning world: all but those that only serve the boards. */
  learningEntities(): readonly Entity[] {
    const only = new Set(this.kinds.filter((k) => k.boards !== undefined).map((k) => k.id));
    return only.size === 0 ? this.entities() : this.entities().filter((e) => !only.has(e.kinds[0] ?? ''));
  }
  /** The names the author said no to in this base (`boards/settle.ts`), small letters, without "@". */
  refusedNames(): ReadonlySet<string> { return new Set([...seenOf(this.store).refused.values()].flatMap((e) => (this.store.own(e.id) === undefined && e.data._to === undefined && typeof e.data._ref === 'string' ? [e.data._ref.toLowerCase()] : []))); }
  /** 2026-12-28 — the names of entries that were joined with another one (`boards/join.ts`): their rows in a file are left out, what names them finds the one that stayed. */
  joinedNames(): ReadonlySet<string> {
    return new Set([...[...seenOf(this.store).refused.values()].flatMap((e) => (typeof e.data._to === 'string' && typeof e.data._ref === 'string' ? [e.data._ref.toLowerCase()] : [])),
      ...this.docs('merge').flatMap((e) => (Array.isArray(e.data.names) && this.store.own(e.id) !== undefined ? e.data.names.filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase()) : []))]);
  }
  /** Where a joined card, issue, board or element is now. */
  moves(): Moves { const m = this.fresh(); return (m.moves ??= movesOf([this.store, ...this.sources.flatMap((s) => (s.kind === 'knowledge' ? [s.store] : []))].flatMap((s) => [...s.all()]))); }
  /** An entry of this base itself, also one that only waits for the author's yes. */
  private mine(id: string): Entry | undefined { return seenOf(this.store).byId.get(id) ?? this.store.own(id); }

  /**
   * Gehört der Eintrag dieser Baza wiedzy (und lässt sich hier ändern)? 2026-10-25 — nur die eigenen:
   * `LibraryStore.get` reicht seit 2026-10-22 auch in die anderen geladenen Bazy wiedzy.
   */
  isOwn(id: string): boolean { return this.mine(id) !== undefined; }
  /** Woher er kommt — `undefined`: es gibt ihn hier nicht. */
  origin(id: string): Origin | undefined { return this.fresh().origin.get(id); }
  /** In welchem Bereich eine Bibliothek liegt (diese oder eine Quelle) — für ihre Schlüssel und Dateien. */
  areaOf(libraryId: string): string | undefined {
    if (libraryId === this.store.libraryId) return this.store.areaId;
    return this.sources.find((s) => s.store.libraryId === libraryId)?.store.areaId;
  }

  /**
   * 2026-10-25 — EIN SCHLÜSSEL STRENG AUFGELÖST (der Import): eine Kennung oder ein Zitierschlüssel
   * nur dieser Baza und ihrer erklärten Quellen — nie einer Bibliothek, die bloss in diesem Tab offen ist.
   */
  resolveDeclared(token: string): string | undefined {
    for (const store of [this.store, ...this.sources.map((s) => s.store)]) {
      if (store.own(token) !== undefined || seenOf(store).byId.has(token)) return token;
      const found = store.ownByKey(token);
      if (found !== undefined) return found.id;
    }
    return undefined;
  }

  /**
   * 2026-10-25 — WAS EIN IMPORT SCHON ANGELEGT HAT: ein Name mit „/" (`@kowalski2020/calosc/pytanie`)
   * bleibt am eigenen Eintrag (`_ref`), damit dasselbe Dokument ein zweites Mal ihn ändert statt einen
   * neuen anzulegen; ein zusammengeführter trägt die Namen des anderen mit (`_refs`). Nur eigene
   * Einträge, ohne Rücksicht auf Gross und klein. `among`: nur Entitäten (`entity`) oder nur eine Art
   * Dokument (`kind`, `view`, `anchor` …) — die Namen der Arten stören einander nicht.
   */
  byImportRef(ref: string, among?: 'entity' | DocKind): Entry | undefined {
    const m = this.fresh();
    if (m.refs2 === null) {
      const map = new Map<string, Entry[]>();
      const add = (name: unknown, e: Entry) => {
        if (typeof name !== 'string' || name === '') return;
        const list = map.get(name.toLowerCase()) ?? [];
        if (!list.includes(e)) list.push(e);
        map.set(name.toLowerCase(), list);
      };
      const all = seenOf(this.store).list;
      /* Erst die eigenen Namen, dann die mitgetragenen — ein eigener geht vor. */
      for (const e of all) add(e.data._ref, e);
      for (const e of all) if (Array.isArray(e.data._refs)) for (const name of e.data._refs) add(name, e);
      for (const e of seenOf(this.store).refused.values()) { const to = typeof e.data._to === 'string' ? this.mine(this.moves().id(e.data._to)) : e; if (to !== undefined) add(e.data._ref, to); }
      m.refs2 = map;
    }
    const list = m.refs2.get(ref.replace(/^@/, '').toLowerCase()) ?? [];
    return among === undefined ? list[0] : list.find((e) => (isDocKind(e.kind) ? e.kind : 'entity') === among);
  }

  /**
   * 2026-12-26 (documentation/COGITA-WORLDS.md, 4a) — A LASTING NAME THAT STANDS IN A SOURCE of kind `knowledge` (the home of an addition
   * first), with that source. An import that would make a second kind or template of this name is refused with it ("lives in …").
   */
  namedInSource(ref: string, among?: 'entity' | DocKind): { readonly entry: Entry; readonly source: Source } | undefined {
    const m = this.fresh();
    if (m.refs3 === null) {
      const map = new Map<string, { entry: Entry; source: Source }[]>();
      for (const source of this.sources) {
        if (source.kind !== 'knowledge') continue;
        for (const entry of seenOf(source.store).list) for (const name of [entry.data._ref, ...(Array.isArray(entry.data._refs) ? entry.data._refs : [])]) {
          if (typeof name !== 'string' || name === '') continue;
          const list = map.get(name.toLowerCase());
          if (list === undefined) map.set(name.toLowerCase(), [{ entry, source }]); else list.push({ entry, source });
        }
      }
      m.refs3 = map;
    }
    const list = m.refs3.get(ref.replace(/^@/, '').toLowerCase()) ?? [];
    return among === undefined ? list[0] : list.find((x) => (isDocKind(x.entry.kind) ? x.entry.kind : 'entity') === among);
  }

  /** The entry of a lasting name: here, else in a source of kind `knowledge`. `byImportRef` stays with the own entries — an import decides with it what is new. */
  namedAnywhere(ref: string, among?: 'entity' | DocKind): Entry | undefined {
    return this.byImportRef(ref, among) ?? this.namedInSource(ref, among)?.entry;
  }

  /** 2026-12-26 — the entry stands in the home of this addition (or in what the home draws from): it is pointed at, not learned here. */
  isLent(id: string): boolean { return this.sources.some((s) => s.lent === true && s.store.own(id) !== undefined); }

  /**
   * 2026-12-26 — what an entry of an addition points at in its HOME, by a plain id (picked in an editor, or named "@…" in a file), is a
   * reference into another world: "@@<home>:<id>", as the settings call the home. Everything else stays as it is.
   */
  intoHome(): (value: string) => string {
    const home = statementOf(this.store)?.wider[0];
    const there = home === undefined ? undefined : this.sources.find((s) => s.lent === true && s.store.libraryId === home)?.store;
    const handle = there === undefined ? undefined : this.settings().worlds.find((w) => w.id === home)?.handle;
    return there === undefined || handle === undefined ? (v) => v : (v) => (this.store.own(v) === undefined && there.own(v) !== undefined ? `@@${handle}:${v}` : v);
  }

  /**
   * 2026-10-25 — DIE BEANTWORTETEN FRAGEN dieser Baza, einmal je Stand gerechnet (statt für jede
   * Frage alles Lesbare durchzugehen): eine Aussage ist beantwortet, sobald eine andere Aussage auf
   * sie zeigt — auch ein Schritt, der in einer Struktur unter ihr liegt (`up`) —, oder sobald sie
   * selbst in einem `down`-Feld Aussagen unter sich nennt.
   */
  answeredIds(): ReadonlySet<string> {
    const m = this.fresh();
    if (m.answered !== null) return m.answered;
    const look = this.markupLook;
    const out = new Set<string>();
    const statement = new Map<string, boolean>();
    const isStatement = (id: string): boolean => {
      let known = statement.get(id);
      if (known === undefined) { const e = this.entry(id); known = e !== undefined && blocksKeyOf(e, look) !== null; statement.set(id, known); }
      return known;
    };
    for (const entity of m.entities) {
      if (!isStatement(entity.id)) continue;
      const entry = this.entry(entity.id)!;
      for (const token of statementTokens(entry, look, 'down')) {
        const target = this.resolve(token);
        if (target !== undefined && target !== entity.id && isStatement(target)) out.add(target);
      }
      for (const f of fieldsOf(entity, m.look)) {
        if (f.type !== 'ref' || f.structure !== 'down') continue;
        if (valuesOf(entity, f).some((v) => typeof v.value === 'string' && v.value !== entity.id && isStatement(v.value))) out.add(entity.id);
      }
    }
    m.answered = out;
    return out;
  }

  /** Ein Verweis im Zapis nennt eine Kennung oder einen Zitierschlüssel — hier wird es eine Kennung (auch aus einer Quelle). */
  resolve(token: string): string | undefined {
    for (const store of [this.store, ...this.sources.map((s) => s.store)]) {
      if (store.get(token) !== undefined) return token;
      const found = store.byKey(token);
      if (found !== undefined) return found.id;
    }
    return undefined;
  }
  ofKind(kindId: string): readonly Entity[] { return this.fresh().byKind.get(kindId) ?? []; }
  docs(kind: DocKind): readonly Entry[] { return this.fresh().docs.get(kind) ?? []; }
  /**
   * 2026-12-29 — AS THIS PERSON READS IT: names, definitions and statements in their language where the entry has it (`lexicon/languages.ts`),
   * also in what it points at. For showing only: cards, checks, copies and the import read `look`, the entry as it stands.
   */
  spoken(entity: Entity): Entity {
    const data = spokenData(entity.data, appLang(), (key) => fieldOf(entity, this.look, key));
    return data === entity.data ? entity : { ...entity, data: data as Entity['data'] };
  }
  get spokenLook(): Lookup {
    const { look } = this;
    return { kind: (id) => look.kind(id), entity: (id) => { const e = look.entity(id); return e === undefined ? undefined : this.spoken(e); } };
  }
  label(entity: Entity): string { return labelOf(this.spoken(entity), this.spokenLook); }
  /** 2026-11-01 — das Etikett mit seinen Wzory als `$…$` — gezeigt mit `TexText` (Listen, Widoki, Postępy); `label` bleibt eine Zeile ohne LaTeX. */
  labelTex(entity: Entity): string { return labelOf(this.spoken(entity), this.spokenLook, 0, false, true); }

  /**
   * 2026-10-22 — DER ZAPIS EINES WISSENS liest mit denselben Bausteinen wie ein
   * Text der Bibliothek (`markupView.tsx`): eine Kennung oder ein Schlüssel
   * wird ein Eintrag — hier oder in einer Quelle. Ein Werk, ein Zitat, eine
   * Person werden Fussnoten, alles andere ein Link mit dem Etikett.
   */
  get markupLook(): MarkupLookup {
    const m = this.fresh();
    if (m.markup === null) {
      const look: MarkupLookup = {
        get: (id) => this.entry(id),
        /* 2026-12-26 — also a lasting name ("miejsca/kock"): a place link names its entry so (`library/placeLink.ts`). */
        byKey: (key) => { const id = this.resolve(key) ?? this.namedAnywhere(key, 'entity')?.id; return id === undefined ? undefined : this.entry(id); },
        revision: this.revision,
        readable: () => [this.store, ...this.sources.map((s) => s.store)].flatMap((s) => s.all()),
        texts: (workId) => [this.store, ...this.sources.map((s) => s.store)].flatMap((s) => s.ownTexts(workId)),
        heavy: async (id) => {
          const owner = [this.store, ...this.sources.map((s) => s.store)].find((s) => s.ownsHeavy(id));
          return owner === undefined ? null : owner.heavy(id);
        },
        title: (entry) => { const e = this.entity(entry.id); return e === undefined ? entryTitle(entry, look) : this.label(e); },
        /* 2026-10-25 — beantwortet: einmal für die ganze Baza gerechnet (statt „Pytanie otwarte" überall). */
        answered: (id) => (this.entity(id) === undefined ? undefined : this.answeredIds().has(id))
      };
      m.markup = look;
    }
    return m.markup;
  }
  tell(entity: Entity): string { return tellOf(this.spoken(entity), this.spokenLook); }

  /** Wer auf wen zeigt — mit dem Namen der Gegenseite [B9, B10]. */
  backlinks(id: string): readonly Backlink[] {
    const m = this.fresh();
    m.backlinks ??= refIndex(m.entities, m.look);
    return m.backlinks.get(id) ?? [];
  }

  /**
   * Suchen in Etiketten und Textwerten, ohne Rücksicht auf Akzente. `refs`:
   * auch in dem, worauf man nur verweist (die Bücher der Bibliotheken) — für
   * ein Verweisfeld, nicht für das, was man lernt.
   */
  search(query: string, kinds?: readonly string[], refs = false): Entity[] {
    const m = this.fresh();
    const pool = refs ? [...m.entities, ...m.refs] : m.entities;
    const index = refs ? (m.refSearch ??= searchIndex(pool, m.look)) : (m.search ??= searchIndex(m.entities, m.look));
    const words = fold(query).split(/\s+/).filter(Boolean);
    return pool.filter((e) => (kinds === undefined || kinds.some((k) => e.kinds.includes(k)))
      && words.every((w) => (index.get(e.id) ?? '').includes(w)));
  }

  templates(): Template[] { return this.docs('template').map((e) => readTemplate(e.id, e.data)); }

  collections(): Collection[] { return this.docs('collection').map((e) => readCollection(e.id, e.data)); }

  /** Die Einträge eines Zbiór: die Liste, und wer zum Filter passt. */
  members(collectionId: string): ReadonlySet<string> | undefined {
    const doc = this.docs('collection').find((e) => e.id === collectionId);
    if (doc === undefined) return undefined;
    const c = readCollection(doc.id, doc.data);
    const out = new Set(c.list);
    if (c.rule !== null && c.rule.items.length > 0) for (const e of this.entities()) if (ruleMatches(e, this.look, c.rule)) out.add(e.id);
    return out;
  }

  /**
   * 2026-10-22 (Schritt 9) — WER AUF EINEN EINTRAG ZEIGT, gleich welcher Art:
   * Felder und Zapis, über Eigenes und den Stoff der Bibliotheken.
   */
  pointing(id: string): ReadonlySet<string> {
    const m = this.fresh();
    if (m.links === null) {
      const links = new Map<string, Set<string>>();
      const resolve = (token: string) => this.resolve(token);
      for (const e of [...m.entities, ...m.refs]) {
        for (const ref of refsOf(e, resolve)) {
          if (ref.target === e.id) continue;
          let set = links.get(ref.target);
          if (set === undefined) { set = new Set(); links.set(ref.target, set); }
          set.add(e.id);
        }
      }
      m.links = links;
    }
    return m.links.get(id) ?? new Set();
  }

  /**
   * 2026-10-22 (Schritt 9) — WAS EINE AUSWAHL VON DER BAZA BRAUCHT
   * (`selection.ts`): dieselbe für einen Widok und für die Knoten einer
   * Powtórka.
   */
  selectContext(): SelectContext {
    return {
      /* 2026-12-28 — a base with nothing but boards: "all entries" are its cards and questions, not an empty list */
      entities: () => { const learning = this.learningEntities(); return learning.length > 0 ? learning : this.entities(); },
      material: (kind) => this.material(kind),
      entity: (id) => this.entity(id),
      look: this.look,
      collection: (id) => this.members(id),
      pointing: (id) => this.pointing(id),
      from: (id) => this.origin(id)?.libraryId,
      /* 2026-10-22 (Schritt 11) — worauf ein Eintrag verweist: ein Kazanie der Bibliothek, ein Eintrag hier (ohne sich selbst). */
      refsOf: (id) => {
        const entry = this.entry(id);
        if (entry === undefined) return [];
        return [...new Set(refsOf(entry, (token) => this.resolve(token)).map((r) => r.target))].filter((t) => t !== id && this.entity(t) !== undefined);
      },
      /* 2026-10-27 — die Ebenen der Reihenfolge des Lernens (Gruppierung „według kolejności nauki"). */
      prerequisites: () => this.prerequisites()
    };
  }

  /** Die eigenen Einstellungen — die einer Quelle gelten dort. */
  settingsEntry(): Entry | undefined { return this.docs('settings')[0]; }
  settings(): CogitaSettings { return readSettings(this.settingsEntry()?.data); }

  /**
   * Die bestätigten Abhängigkeiten — was die Kenntnis weitergibt und sperrt.
   * 0110: die wiederverwendeter Bazy wiedzy gelten mit; die eigene gewinnt.
   * 2026-10-27: dazu die Felder „Najpierw trzeba znać" aller Einträge (`prerequisites.ts`) —
   * hinter den Kanten der Ustawienia (bei einem Kreis gewinnt die frühere Kante).
   */
  dependencies(): Dependency[] {
    return this.depsMemo().all;
  }

  /** 2026-10-27 — die Voraussetzungen als Graph: Ebenen, was vor und nach einem Eintrag kommt, Kreise. */
  prerequisites(): PrerequisiteGraph {
    return this.depsMemo().graph;
  }

  private depsMemo(): { readonly all: Dependency[]; readonly graph: PrerequisiteGraph } {
    const m = this.fresh();
    if (m.deps !== null) return m.deps;
    const out = new Map<string, Dependency>();
    const add = (list: readonly DependencyEdge[]) => {
      for (const d of list) if (d.proposed !== true) out.set(`${d.parent}>${d.child}`, { parent: d.parent, child: d.child, kind: d.kind, impact: d.impact, ...(d.weight === undefined ? {} : { weight: d.weight }) });
    };
    for (const s of this.sources) if (s.kind === 'knowledge' && s.lent !== true) add(readSettings(s.store.all().find((e) => e.kind === 'settings')?.data).dependencies);
    add(this.settings().dependencies);
    for (const d of fieldDependencies(m.entities, m.look)) if (!out.has(`${d.parent}>${d.child}`)) out.set(`${d.parent}>${d.child}`, d);
    const all = [...out.values()];
    m.deps = { all, graph: prerequisiteGraph(all) };
    return m.deps;
  }

  /** Zusammengeführt [B16]: wer in wen aufging. */
  merges(): ReadonlyMap<string, string> {
    const out = new Map<string, string>();
    for (const e of this.docs('merge')) if (typeof e.data.from === 'string' && typeof e.data.to === 'string') out.set(e.data.from, e.data.to);
    return out;
  }

  /* -- Schreiben ------------------------------------------------------------------------------ */

  /** 0110 — was aus einer Quelle kommt, wird dort geändert: hier geht nur die eigene Baza wiedzy. */
  private ownOnly(id: string | undefined): void {
    if (id === undefined || this.mine(id) !== undefined) return;
    const from = this.origin(id);
    if (from !== undefined) throw new Error(t('cogitaData.store.fromSource', { name: from.name }));
  }

  /**
   * Eine Entität speichern — die Arten in ihrer Reihenfolge, die Daten wie sie sind. 2026-10-25:
   * `marks` — Buchhaltung mit `_` (der Name aus einem Import, `_ref`), die mitgespeichert wird.
   */
  async saveEntity(input: { readonly id?: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>>; readonly marks?: Readonly<Record<string, unknown>> }): Promise<Entry> {
    return this.saveOwn(this.entityInput(input));
  }

  /** The author's own hand: what waited under this id is settled with it (`boards/proposal.ts`). */
  private async saveOwn(input: SaveInput): Promise<Entry> {
    const waiting = input.id === undefined ? undefined : seenOf(this.store).pending.get(input.id);
    if (waiting === undefined) return this.store.save(input);
    const done = await this.store.saveAll([input], undefined, [waiting.id]);
    return done[0]!;
  }

  /** What a batch writes: a proposal as an entry of its own, everything else as it is (and what waited under its id goes). */
  private batchInputs(items: readonly BatchItem[], remove: readonly string[]): { readonly inputs: SaveInput[]; readonly remove: string[] } {
    for (const id of remove) this.ownOnly(id);
    const { pending, refused } = seenOf(this.store);
    const gone = new Set(remove.flatMap((id) => { const p = pending.get(id); return [...(this.store.own(id) === undefined ? [] : [id]), ...(p === undefined ? [] : [p.id])]; }));
    const inputs: SaveInput[] = [];
    for (const item of items) {
      if (item.sort === 'kind') { inputs.push(this.kindInput(item.def, item.marks)); continue; }
      const input = item.sort === 'entity' ? this.entityInput(item) : this.docInput(item.kind, item.data, item.id);
      const waiting = pending.get(item.id) ?? (refused.has(item.id) ? this.store.own(String(refused.get(item.id)!.data._pid)) : undefined);
      if (item.proposal === true) {
        const row = proposalRow(input, this.store.own(item.id), waiting, newId);
        if (row !== null) { if (JSON.stringify(row.data) !== JSON.stringify(waiting?.data)) inputs.push(row); continue; }
      } else inputs.push(input);
      if (waiting !== undefined && !inputs.some((x) => x.id === waiting.id)) gone.add(waiting.id);
    }
    return { inputs, remove: [...gone].filter((id) => !inputs.some((x) => x.id === id)) };
  }

  /** Wie eine Entität in den Speicher geht — geprüft (eigene Baza, dieselbe Sorte), noch nicht geschrieben. */
  private entityInput(input: { readonly id?: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>>; readonly marks?: Readonly<Record<string, unknown>> }): SaveInput {
    this.ownOnly(input.id);
    const before = input.id === undefined ? undefined : this.mine(input.id);
    sameSort(before, 'entity');
    const plain = before?.kind ?? plainKindOf(input.kinds);
    const data = keepNames(before?.data, entryData({ kinds: input.kinds, data: input.data }, plain, { ...(before?.data ?? {}), ...(input.marks ?? {}) }));
    return { ...(input.id === undefined ? {} : { id: input.id }), kind: plain, ...(before?.key === undefined ? {} : { key: before.key }), data: withoutShown(data) };
  }

  /**
   * 2026-11-03 — EIN IMPORT IN EINEM ZUG: Rodzaje, Entitäten und Dokumente als EIN Zapis, alle oder keiner
   * (`LibraryStore.saveAll` → eine Transaktion des Dienstes), in der Reihenfolge, in der sie kommen. Zuerst wird
   * jedes geprüft (eigene Baza, dieselbe Sorte) — scheitert eines, ist nichts gesendet.
   */
  async saveBatch(items: readonly BatchItem[], progress?: (done: number, total: number) => void, remove: readonly string[] = [], sent?: (done: number, total: number) => void): Promise<Entry[]> {
    /* 2026-11-03 — `remove`: Einträge und Dokumente dieser Baza, die derselbe Zapis löscht (alle oder keiner). */
    const batch = this.batchInputs(items, remove);
    /* 2026-11-22 (A4) — `sent`: ein grosser Zapis geht in Stücken (je Stück einmal). */
    return this.store.saveAll(batch.inputs, progress, batch.remove, sent);
  }

  /**
   * 2026-12-08 — DERSELBE ZAPIS, VORBEREITET (geprüft und versiegelt), damit er mit dem Zapis eines Skryptorium in EINER
   * Transaktion geht (`saveTogether`: ein Werk und seine Baza wiedzy ändern sich zusammen oder gar nicht).
   */
  async prepareBatch(items: readonly BatchItem[], progress?: (done: number, total: number) => void, remove: readonly string[] = []): Promise<PreparedSave> {
    const batch = this.batchInputs(items, remove);
    return this.store.prepareSave(batch.inputs, batch.remove, progress);
  }

  /**
   * 2026-11-03 — SIND ALLE ERKLÄRTEN QUELLEN GELADEN? Erst dann heisst „diese Kennung kenne ich nicht" auch „es gibt sie
   * nicht" (ein Verweis auf ein Werk einer Bibliothek, die noch lädt, ist kein Verweis ins Leere).
   */
  sourcesLoaded(): boolean {
    const loaded = new Set(this.sources.map((s) => s.store.libraryId));
    const home = statementOf(this.store)?.wider[0];
    return (home === undefined || loaded.has(home)) && this.settings().sources.every((s) => loaded.has(s.id));
  }

  /**
   * 2026-10-17 — VIELE ENTITÄTEN AUF EINMAL (Formularze dodawania): neue mit
   * ihrer schon vergebenen Kennung, vorhandene ergänzt. Was aus einer Quelle
   * kommt, wird vorher abgelehnt — dann geht nichts.
   */
  async saveMany(
    list: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>>; readonly marks?: Readonly<Record<string, unknown>> }[],
    progress?: (done: number, total: number) => void
  ): Promise<{ saved: number; failed: { id: string; error: string }[] }> {
    /* Alle werden geprüft (`entityInput`), bevor einer gesendet wird. */
    const inputs = list.map((one) => this.entityInput(one));
    const done = await this.store.saveMany(inputs, progress);
    return { saved: done.saved.length, failed: done.failed };
  }

  /**
   * Eine Art speichern — eine eingebaute als Änderung (`builtin`), eine eigene als ihr Eintrag.
   * 2026-10-25: was der Eintrag mit `_` trug (der bleibende Name aus einem Import), bleibt; `marks` kommt dazu.
   */
  async saveKind(kind: KindDef, marks?: Readonly<Record<string, unknown>>): Promise<Entry> {
    return this.store.save(this.kindInput(kind, marks));
  }

  private kindInput(kind: KindDef, marks?: Readonly<Record<string, unknown>>): SaveInput {
    if (isBaseKind(kind.id)) {
      const had = overrideEntryOf(this.store.all(), kind.id);
      return { id: had?.id ?? newId(), kind: 'kind', data: kindDoc(kind) };
    }
    this.ownOnly(kind.id);
    const before = this.store.own(kind.id);
    sameSort(before, 'kind');
    const keep = Object.fromEntries(Object.entries({ ...(before?.data ?? {}), ...(marks ?? {}) }).filter(([key]) => key.startsWith('_')));
    /* Die Kennung des Entwurfs bleibt — sonst zeigen ein Verweis auf sich selbst, die Auswahl danach und importierte Einträge ins Leere. */
    return { id: kind.id, kind: 'kind', data: keepNames(before?.data, { ...keep, ...kindDoc(kind) }) };
  }

  saveDoc(kind: DocKind, data: Readonly<Record<string, unknown>>, id?: string): Promise<Entry> {
    return this.saveOwn(this.docInput(kind, data, id));
  }

  private docInput(kind: DocKind, data: Readonly<Record<string, unknown>>, id?: string): SaveInput {
    this.ownOnly(id);
    const before = id === undefined ? undefined : this.mine(id);
    sameSort(before, kind);
    /* 2026-10-25 — was das Dokument mit `_` trug (der bleibende Name aus einem Import `_ref`, sein Dokument `_refDoc`), überlebt das Ändern im Editor: sonst verdoppelte der nächste Import das Dokument. */
    const keep = Object.fromEntries(Object.entries(before?.data ?? {}).filter(([key]) => key.startsWith('_')));
    return { id: id ?? newId(), kind, data: withoutShown(keepNames(before?.data, { ...keep, ...data })) };
  }

  async saveSettings(patch: Partial<Record<keyof CogitaSettings, unknown>>): Promise<Entry> {
    const had = this.settingsEntry();
    return this.saveDoc('settings', { ...(had?.data ?? {}), ...patch }, had?.id);
  }

  async remove(id: string): Promise<void> {
    this.ownOnly(id);
    const waiting = seenOf(this.store).pending.get(id);
    if (waiting === undefined) return this.store.remove(id);
    await this.store.saveAll([], undefined, [waiting.id, ...(this.store.own(id) === undefined ? [] : [id])]);
  }

  /** 2026-10-18 — was es heisst, diesen Rodzaj zu entfernen (`kindRemoval.ts`). */
  planKindRemoval(kindId: string): KindRemoval | null {
    const kind = this.kind(kindId);
    if (kind === undefined) return null;
    const docs = (k: DocKind) => this.docs(k).map((e) => ({ id: e.id, data: e.data }));
    return planKindRemoval({
      kind, isBase: isBaseKind(kindId), kinds: this.kinds, entities: this.entities(), look: this.look, isOwn: (id) => this.isOwn(id),
      templates: docs('template'), forms: docs('addform'), collections: docs('collection')
    });
  }

  /** Den Plan ausführen: erst was bleibt umschreiben, dann löschen, zuletzt den Rodzaj selbst. */
  async removeKind(plan: KindRemoval, progress?: (text: string) => void): Promise<void> {
    if (plan.blocked !== null) throw new Error(plan.blocked);
    const rewrite = [...plan.unlink, ...plan.narrow];
    if (rewrite.length > 0) {
      progress?.(t('cogitaData.store.fixingRefs', { count: rewrite.length }));
      const done = await this.saveMany(rewrite.map((c) => ({ id: c.id, kinds: c.kinds, data: c.data })));
      if (done.failed.length > 0) throw new Error(t('cogitaData.store.notSaved', { count: done.failed.length, error: done.failed[0].error }));
    }
    for (const k of plan.kinds) await this.saveKind(k);
    for (const d of [...plan.templates.map((x) => ['template', x] as const), ...plan.forms.map((x) => ['addform', x] as const), ...plan.collections.map((x) => ['collection', x] as const)]) {
      const [kind, change] = d;
      if (change.data === null) await this.store.remove(change.id); else await this.saveDoc(kind, change.data, change.id);
    }
    let n = 0;
    for (const id of plan.remove) {
      await this.store.remove(id);
      n += 1;
      if (n % 10 === 0 || n === plan.remove.length) progress?.(t('cogitaData.store.removing', { n, total: plan.remove.length }));
    }
    if (isBaseKind(plan.kind.id)) {
      const override = overrideEntryOf(this.store.all(), plan.kind.id);
      if (override !== undefined) await this.store.remove(override.id);
    } else {
      await this.store.remove(plan.kind.id);
    }
  }

  /**
   * ZUSAMMENFÜHREN [B16]: jeder Verweis auf `drop` zeigt danach auf `keep`;
   * was `drop` hatte und `keep` nicht, geht mit; `drop` wird gelöscht und ein
   * Vermerk „połączony z" bleibt (für Seiten und Fortschritte, die ihn nennen).
   * Beide müssen dieser Baza wiedzy gehören; umgeschrieben werden ihre eigenen
   * Einträge. Gibt zurück, wie viele Einträge umgeschrieben wurden.
   */
  async merge(keepId: string, dropId: string): Promise<number> {
    const keep = this.entity(keepId);
    const drop = this.entity(dropId);
    if (keep === undefined || drop === undefined || keepId === dropId) return 0;
    this.ownOnly(keepId);
    this.ownOnly(dropId);
    let rewritten = 0;
    for (const other of this.entities()) {
      if (other.id === dropId || !this.isOwn(other.id)) continue;
      const changed = replaceRef(other, this.look, dropId, keepId);
      if (changed === null) continue;
      await this.saveEntity({ id: other.id, kinds: changed.kinds, data: changed.data });
      rewritten += 1;
    }
    const data: Record<string, unknown> = { ...keep.data };
    /* 2026-12-29 — a language of a field goes with its field: what only the other one says is added under its language. */
    const declared = (key: string): boolean => fieldOf(keep, this.look, key) !== undefined || fieldOf(drop, this.look, key) !== undefined;
    for (const key of Object.keys(drop.data)) {
      const more = joinLanguages(keep.data, drop.data, fieldOf(keep, this.look, key), key, { before: this.settings().language, sure: sureLang }, declared);
      if (more !== null) for (const [k, v] of Object.entries(more)) if (v === null) delete data[k]; else data[k] = v;
    }
    const spoken = (key: string): boolean => { const at = readLanguageKey(key, declared); const own = at === null ? undefined : keep.data[at.field]; return typeof own === 'string' && own.trim() !== ''; };
    for (const [key, value] of Object.entries(drop.data)) if (!spoken(key)) if (data[key] === undefined || data[key] === '' || (Array.isArray(data[key]) && (data[key] as unknown[]).length === 0 && !emptySays(undefined, key, keep.data))) data[key] = value;
    const kinds = [...keep.kinds, ...drop.kinds.filter((k) => !keep.kinds.includes(k))];
    /* 2026-10-25 — die Namen aus einem Import gehen mit (`_refs`): derselbe Import danach ändert den Bleibenden, statt den Gelöschten neu anzulegen. */
    const names = (id: string): string[] => {
      const d = this.store.own(id)?.data;
      return d === undefined ? [] : [d._ref, ...(Array.isArray(d._refs) ? d._refs : [])].filter((x): x is string => typeof x === 'string' && x !== '');
    };
    const own = this.store.own(keepId)?.data._ref;
    const known = names(keepId).map((x) => x.toLowerCase());
    const carried = names(dropId).filter((x) => !known.includes(x.toLowerCase()));
    const keepRefs = names(keepId).filter((x) => x !== own);
    await this.saveEntity({ id: keepId, kinds, data, ...(carried.length === 0 ? {} : { marks: { _refs: [...keepRefs, ...carried] } }) });
    await this.saveDoc('merge', { from: dropId, to: keepId, at: new Date().toISOString(), label: this.label(drop) });
    await this.store.remove(dropId);
    return rewritten;
  }

  /** Ein Autor hat nachgesehen [C7]: die verbundenen Einträge gelten als geprüft, so wie sie jetzt sind. */
  async markChecked(id: string): Promise<void> {
    this.ownOnly(id);
    const entry = this.store.get(id);
    if (entry === undefined) return;
    const entity = this.entity(id);
    if (entity === undefined) return;
    const checked: Record<string, string> = {};
    for (const token of linkedOf(entity, this.look)) {
      const linked = this.resolve(token);
      const at = linked === undefined ? undefined : this.entry(linked)?.updatedAt;
      if (linked !== undefined && at !== undefined) checked[linked] = at;
    }
    await this.store.save({ id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: { ...entry.data, _checked: checked } });
  }

  /* -- Karten -------------------------------------------------------------------------------- */

  /**
   * ALLE KARTEN dieser Baza wiedzy: jede Vorlage für jede Entität ihrer Arten,
   * jede von Hand geschriebene Frage — die eigenen und die wiederverwendeter
   * Quellen. 2026-10-22: dazu der Stoff der Bibliotheken und Skryptoria — ein
   * Szablon für eine ihrer Arten (Cytat, Dzieło, Tekst, ein Rodzaj tekstu …)
   * gibt Karten ihrer Einträge, mit Schlüsseln `szablon:wpis` wie sonst.
   * (Themen mit Odpowiedzi gaben bis 2026-10-23 eigene Karten — Themen gibt
   * es nicht mehr.) Je Stand der Speicher und Samen einmal gerechnet.
   * 2026-12-26 — `quiet`: es eilt nicht (`worlds/run.ts`) — alle zehn Millisekunden kommt dran, was sonst wartet.
   */
  cards(seed = '', o: { readonly quiet?: boolean } = {}): Promise<CardSet> {
    const revision = this.revision;
    if (this.cardMemo !== null && this.cardMemo.revision === revision && this.cardMemo.seed === seed) return this.cardMemo.made;
    /* 2026-11-03 — dieselbe Baza in einem neuen Bild (ein anderer Reiter und zurück): die Karten desselben Standes sind schon da. */
    const done = cardsDone.get(this.store)?.get(seed);
    if (done !== undefined && done.stamp === this.cardStamp()) {
      this.cardMemo = { revision, seed, made: Promise.resolve(done.result) };
      return this.cardMemo.made;
    }
    const made = (async () => {
      const look = this.look;
      const templates = this.templates();
      const cards: Card[] = [];
      const problems = new Map<string, string[]>();
      const pool = (kind: string) => this.ofKind(kind);
      /* 2026-11-03 — ein Generator (Pytanie oder Szablon) zieht Einträge dieser Baza, Arten auch beim bleibenden Namen. */
      const kindOf = (ref: string) => this.kindOf(ref);
      const world = this.genWorld();
      /* 2026-12-27 — the awaits below never let the browser in by themselves: a large base stood still for seconds on a phone (no
         picture, no taps). Now it gives way every 40 ms. */
      const pace = o.quiet === true ? new Pace('cards', 10, true) : new Pace('cards', 40);
      for (const entity of this.learningEntities()) {
        if (pace.due()) await pace.rest();
        /* 2026-12-11 (Schichten) — eine gebundene Frage gibt keine Karten einer Vorlage: Karten aus Vorlagen sind immer Basis. */
        const boundQuestion = entity.kinds.includes('question') && isBoundScope(readScope(entity.data.scope));
        if (!boundQuestion) for (const template of templatesFor(entity, templates)) {
          const done = await cardsOf(template, { look, entity, pool, seed, kindOf, ...(this.python === undefined ? {} : { python: this.python }) });
          cards.push(...done.cards);
          if (done.problems.length > 0) problems.set(template.id, [...(problems.get(template.id) ?? []), ...done.problems]);
        }
        /* 2026-10-27 — eine lange Liste von Paaren: jedes Paar seine Karte (`questionCards`). */
        if (entity.kinds.includes('question')) {
          const made = questionCards(entity, seed, world);
          cards.push(...made);
          /* 2026-11-03 — ein Generator, der keine Aufgabe zieht: keine Karte, und der Grund beim Pytanie. */
          if (made.length === 0) { const why = generatorProblem(entity, seed, world); if (why !== null) problems.set(entity.id, [why]); }
        }
      }
      const material = (kind: string) => this.material(kind);
      const foreign = this.fresh().foreign;
      /* 2026-12-26 — a template that is only lent makes cards of the addition's own entries; what it asks of the books is asked in the home. */
      const forBooks = templates.filter((t) => !this.isLent(t.id));
      for (const entity of this.fresh().refs) {
        if (pace.due()) await pace.rest();
        for (const template of templatesFor(entity, forBooks).filter((t) => t.kinds.some((k) => foreign.has(k) && entity.kinds.includes(k)))) {
          const done = await cardsOf(template, { look, entity, pool: material, seed, kindOf, ...(this.python === undefined ? {} : { python: this.python }) });
          cards.push(...done.cards);
          if (done.problems.length > 0) problems.set(template.id, [...(problems.get(template.id) ?? []), ...done.problems]);
        }
      }
      const split = splitBound(cards, problems);
      pace.done();
      return split;
    })();
    this.cardMemo = { revision, seed, made };
    const stamp = this.cardStamp();
    void made.then((result) => {
      let per = cardsDone.get(this.store);
      if (per === undefined) { per = new Map(); cardsDone.set(this.store, per); }
      per.set(seed, { stamp, result });
    }, () => undefined);
    return made;
  }

  /** Der Stand, aus dem Karten gerechnet sind: diese Baza und ihre Quellen (je Speicher, nicht je Bild). */
  private cardStamp(): string {
    return `${contentOf(this.store)}|${this.sources.map((s) => `${s.store.libraryId}:${contentOf(s.store)}`).join(',')}`;
  }

  /**
   * 2026-11-03 — DIE KARTEN, WENN SIE SCHON GERECHNET SIND (ohne Warten): ein Bild, das wiederkommt, zeigt sofort, was es
   * zeigte, statt „Liczenie kart…" — `undefined`, wenn für diesen Stand noch nichts da ist.
   */
  cardsReady(seed = ''): Card[] | undefined {
    const done = cardsDone.get(this.store)?.get(seed);
    return done !== undefined && done.stamp === this.cardStamp() ? done.result.cards : undefined;
  }

  /**
   * Die Karten eines Eintrags — für seine Seite und die Vorschau einer Vorlage. 2026-12-11 (Schichten): auch die einer gebundenen
   * Frage (die Vorschau zeigt sie; gefragt werden sie nur im Kontext ihres Besitzers).
   */
  async cardsFor(entityId: string, seed = ''): Promise<Card[]> {
    const made = await this.cards(seed);
    return [...made.cards, ...made.context].filter((c) => c.entity === entityId);
  }

  /**
   * 2026-12-11 (Schichten, documentation/cogita-layers/DESIGN.md §3) — DIE GEBUNDENEN KARTEN EINES BESITZERS: die Fragen mit "scope"
   * narrative | worksheet | class und "owner" = diese Kennung (eines Odcinek, Arkusz, der Zajęcia) — nur für dessen Spieler, den Lauf
   * eines Arkusz und die Leinwand der Zajęcia. Ohne `owner`: alle gebundenen (für Prüfungen und die Abschrift, nie zum Fragen).
   * Kein Plan, keine Wiederholung, kein Turm und keine Einstufung sieht sie: `cards()` lässt sie aus.
   */
  async contextCards(owner?: string, seed = ''): Promise<Card[]> {
    const { context } = await this.cards(seed);
    return owner === undefined ? [...context] : context.filter((c) => c.owner === owner);
  }

  newId(): string { return newId(); }
}

/**
 * Woran ein Eintrag hängt: Verweisfelder, die Verweise im Zapis (`[[…|@id]]`)
 * und (2026-10-23) die Verweise einer Aussage — ihre Zellen und ihr Zapis.
 */
export function linkedOf(entity: Entity, look: Lookup): string[] {
  const out = new Set<string>();
  for (const field of fieldsOf(entity, look)) {
    /* 2026-10-25 — eine Verbindung der Struktur (`structure`) ist keine Abhängigkeit des Inhalts: ändert sich der Schritt darüber, ist dieser nicht zu prüfen. */
    if (field.type === 'ref' && field.structure === undefined) for (const v of valuesOf(entity, field)) if (typeof v.value === 'string') out.add(v.value);
    if (field.type === 'markup') for (const v of valuesOf(entity, field)) if (typeof v.value === 'string') for (const m of v.value.matchAll(/\[\[[^\]|]+\|(?:map:\s*)?@([^\]]+)\]\]/g)) out.add(m[1].trim());
  }
  const blocks = entityBlocks(entity, look);
  for (const r of blockRefs(blocks)) out.add(r.ref);
  for (const key of citedKeys(...blockMarkups(blocks))) out.add(key);
  out.delete(entity.id);
  return [...out];
}

/** Ein Eintrag als Zeile einer Liste: Etikett und, was Gleichnamige unterscheidet. */
export const lineOf = (lib: CogitaLibrary, entity: Entity): string => {
  const tell = lib.tell(entity);
  return tell === '' ? lib.label(entity) : `${lib.label(entity)} · ${tell}`;
};
