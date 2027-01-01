/**
 * DOSTĘP DLA AI — DIE ABSCHRIFT EINES BEHÄLTERS (0126).
 *
 * Ein Assistent kann keine Hülle öffnen; er liest JSON über den Link
 * (`/ai/{link}`, `backend/Api/Library/AiAccess.Read.cs`). Was er liest, baut
 * dieser Browser: je Behälter (Bibliothek, Skryptorium, Baza wiedzy) ein
 * lesbares Dokument — Titel, Art, Felder, worauf ein Eintrag zeigt — aus
 * DEMSELBEN Code, der die Einträge in der App zeigt (`entryTitle`,
 * `labelOf`, die Arten mit ihren Feldern und deren Bedeutung, die
 * Beschreibung der Auszeichnung). So läuft die Beschreibung nie auseinander.
 *
 * <b>Nur innerhalb des Links.</b> Titel, Schlüssel und Verweise werden allein
 * über die Behälter dieses Links aufgelöst. Was ausserhalb liegt (ein anderer
 * Behälter des Bereichs, ein anderer Bereich), bleibt eine nackte Kennung —
 * kein Titel, kein Schlüssel verrät es.
 *
 * Format 1:
 * <code>
 *   { v: 1, library, part: books|writing|knowledge, name, madeAt, notes,
 *     kinds:   [{ id, name, says?, label?, fields: [{ key, label, type, says?, … }] }],
 *     entries: [{ id, kind, kinds?, kindName, typeName?, title, tell?, key?, ref?, updatedAt?, refs?, data }],
 *     setup?:  { course, cards: { total, questions, templates: [{ ref, name, kinds, source?, cards, entries, problems? }] }, readers? }
 *     texts?:  [{ id, work, workTitle?, workKey?, scheme, edition, pageSeries?, parts: [{ key, label, order, first?, last?, pages?,
 *                 blocks: [{ type, level?, loc?, at?, pages?, text }] }] }],
 *     sermons?: SermonBrief          nur ein Skryptorium (2026-12-20): Kazania, Strukturen, Veröffentlichtes (`scriptorium/sermons/sermonBrief.ts`);
 *                                    2026-12-23 dazu writings, projects, stations, blocks (get_writings, get_block_usage)
 *     works?:  [WorkBrief] }      nur ein Skryptorium (2026-11-15): je Werk mit Knoten (`scriptorium/work/workBrief.ts`)
 * </code>
 * 2026-11-15 — `works`: je Projekt mit Struktur das Werk, wie die App es sieht — Regelbuch, Baum, Dimensionen, Wege,
 * Vorlagen, das Wissen des Werks und je Weg Reihenfolge, erste Einführungen, Befunde der Prüfung und der Kontext je Knoten.
 * Das Wissen kommt NUR aus Bazy wiedzy, die auch in diesem Link liegen — sonst bleibt ein Eintrag eine nackte Kennung.
 * `pageSeries` (2026-10-27): die Muster der Seiten-Serien des Textes außer den gewöhnlichen („#*", „A#") — der
 * Dienst kennt damit die Zeichen, mit denen er die Seitenzahlen der Blöcke wieder schreibt (`AiAccess.PageWord`).
 *
 * 2026-10-24 — `texts`: die vollständigen Texte der Werke (`library/sourceText.ts`), die IN diesem
 * Behälter liegen — wer den Behälter liest, liest auch sie; ein Text in einem anderen (privaten)
 * Behälter kommt nur über ihn. Je Block: seine Stelle, wie sie dasteht (`loc`), die Stelle, zu der
 * er gehört, einheitlich geschrieben (`at`, auch geerbt), seine Seiten und sein Text — lesbar
 * gemacht ([s. 46] für einen Seitenwechsel, [^3] für einen Przypis, [?] für Unsicheres).
 */

import { finishedIn, finishedState, type FinishedState } from '../library/finished';
import { LITURGY_KINDS } from '../library/liturgy/kinds';
import { barredForAssistant } from '../library/rights/goesOut';
import { FULL_KINDS } from '../library/rights/kind';
import { ADDITION_KIND } from '../library/additions';
import { projectLiturgyEntries } from '../library/liturgy/projection';
import { entitiesOf as liturgicalEntities } from '../library/liturgy/resources';
import { docEntity as liturgicalDoc } from '../library/liturgy/liturgyJson';
import { landscapeLayouts, type LandscapeLayoutDoc } from '../cogita/landscapeExport';
import { tagsForAi, worldLayouts, type TagRowForAi, type WorldLayoutDoc } from '../cogita/worldmap/wmExport';
import { exportSetup, nameIn, type KnowledgeSetup } from '../cogita/json';
import { aiWorldOf, onlyKnownNames, type AiWorld } from '../cogita/worlds/aiWorld';
import { isBoundScope, readEpisode, readOwner, readScope, scopeOfOwnerKind, type BoundScope, type EpisodeKind, type MediaDoc, type OwnerKind, type Scope } from '../cogita/layers/layers';
import { episodeBindingsOf, episodeMediaRefs, longFileSpans, lookupOfLib, mediaDocOf, readStepMedia, shownSlideOf } from '../cogita/story/storyCore';
import { spansWithin } from '../cogita/story/sync';
import { readFlow } from '../cogita/flow';
import { movesOf } from '../cogita/boards/join';
import { boardsForAi, type BoardsForAi } from '../cogita/boards/boardsForAi';
import { feedbackForAi } from '../cogita/feedback';
import { CogitaLibrary } from '../cogita/store';
import { drawnFrom, MAX_SOURCES } from '../cogita/sources';
import type { Card } from '../cogita/cardBasics';
import { worldChecks, type WorldCheckReport } from '../cogita/worldChecks';
import { fieldData, textTypeKind } from '../cogita/kinds';
import { FIELD_TYPE_LABEL, FIELD_TYPES, labelOf, tellOf, VALUE_STATE_LABEL, VALUE_STATES, type KindDef } from '../cogita/schema';
import { QUESTION_TYPES } from '../cogita/questionTypes';
import { readTextsOfBase } from '../cogita/readTexts';
import { isNotesLibrary, type ShownKind } from '../library/library';
import { bibleDoc, markupDoc } from '../library/libraryJson';
import { langLoaded, loadLang, t, withLang, type Lang } from '../core/i18n';
import {
  entryTitle, ids, kindOf, LIBRARY_KINDS, refTarget, shownMarkup, textTypeName, WRITING_KINDS,
  type LibEntry, type LibField, type LibKind, type Lookup
} from '../library/libraryKinds';
import { citedKeys } from '../library/libraryMarkup';
import { texSource } from '../core/tex';
import { blockLabels, blockPages, boxesOf, pageSeriesIn, pieces, placeInManifest, placeLabel, readManifest, readPart, statementHead, texSearchText, type SourceBlock } from '../library/sourceText';
import type { LibraryStore } from '../library/libraryStore';
import { partRev, textRev } from '../library/textEdit';
import { checkQuote } from '../library/quoteCheck';
import { workBriefs, type WorkBrief } from '../scriptorium/work/workBrief';
import { litDayOf } from '../scriptorium/sermons/litDayOf';
import { sermonBrief, type SermonBrief } from '../scriptorium/sermons/sermonBrief';
import { knowledgeFrom, knowledgeOf, type WorkEntity } from '../scriptorium/work/workKnowledge';

/**
 * 2026-11-22 (0145) — FORMAT 2: die Abschrift trägt nur das VERZEICHNIS der Texte (`IndexText`: Werk, Regel der Stellen, Teile
 * mit erster/letzter Stelle und Seiten, Blöcke, Wörter, Bytes, Stand); die Blöcke jedes Teils liegen in eigenen Stücken
 * (`snapshotTextObjects`), inhaltlich adressiert (SHA-256 des JSON), je höchstens `CHUNK_JSON` Zeichen. So macht ein grosses
 * Buch nie ein anderes unlesbar, und ein Neubau lädt nur, was sich geändert hat (`aiAccess.ts`). Der Dienst liest Format 1
 * (Texte darin) weiter.
 */
export const SNAPSHOT_VERSION = 2;
/** So viele Zeichen JSON trägt ein Stück höchstens (ein Teil wird an Blockgrenzen geschnitten). */
export const CHUNK_JSON = 1_500_000;
/** So gross darf ein Stück versiegelt sein — wie `AiAccess.MaxTextObject` im Dienst. */
export const MAX_TEXT_OBJECT = 8 * 1024 * 1024;

/** Ein Behälter des Links: sein Speicher, seine Art, sein Name — und (2026-10-24) die Texte, die in ihm liegen, geöffnet. */
export interface ScopePart {
  readonly store: LibraryStore;
  readonly kind: ShownKind;
  readonly name: string;
  readonly texts?: readonly ScopeText[];
  /** 2026-10-30 — wer den Behälter liest (aus der Zeile der Bibliothek, wie „Kto czyta"): die Mitglieder, jeder, oder die Mitglieder, bis er geöffnet ist. */
  readonly readers?: Readers;
}

export type Readers = 'members' | 'everyone' | 'members-until-opened';

/**
 * 2026-10-30 — WAS DAS LERNEN EINER BAZA WIEDZY STEUERT (`get_knowledge_setup`): ein Kurs ohne Einträge in der Gestalt des
 * Exports (`exportSetup`), wie viele Karten jede Vorlage gibt, und wer liest. Keine Antworten, kein Fortschritt.
 */
export interface SnapshotSetup extends KnowledgeSetup {
  /**
   * 2026-12-11 (Schichten) — dazu `scopes`: Kontext und Besitzer der gebundenen Fragen (`scopesForAi`); 2026-12-13 (Geschichten) —
   * `episodeMedia`: je Odcinek die Medien seiner Schritte (`episodeMediaForAi`).
   */
  readonly cards: KnowledgeSetup['cards'] & { readonly scopes?: ScopeSetupInfo; readonly episodeMedia?: readonly EpisodeMediaInfo[] };
  readonly readers?: Readers;
  /**
   * 2026-11-03 (H) — die feste Karte jedes Widoku im Modus „landscape" (Zellen, Bereiche, Werte — ohne Höhen); 2026-11-09 — ein
   * Widok `style: "world"` als Weltkarte ([x, y] je Ort, Linien, Umsteigeorte; Entscheidung 13).
   */
  readonly landscapes?: readonly (LandscapeLayoutDoc | WorldLayoutDoc)[];
  /** 2026-11-20 — Rückmeldungen zu Karten, Fragen und Folien für die KI (`cogita/feedback.ts`, MCP `get_feedback`). */
  readonly feedback?: readonly Record<string, unknown>[];
  /** 2026-11-22 (A5) — die Tags der Welt mit ihrer Hierarchie und den Türmen darunter (`tagsForAi`): erst lesen, dann taggen. */
  readonly tags?: readonly TagRowForAi[];
  /** 2026-12-06 — die Kontrolle der Welt (`worldChecks`), mit der Abschrift gerechnet: MCP `get_world_checks` liest sie hier. */
  readonly worldChecks?: SnapshotWorldChecks;
  /** 2026-12-26 — what this base says of other worlds (`worlds/aiWorld.ts`): the service reads it, nobody gets it as it is. A home has nothing here about its additions. */
  readonly world?: AiWorld;
  /** 2026-12-27 — the cards and issues of the boards in short lines (`boards/boardsForAi.ts`): MCP `get_boards`. */
  readonly boards?: BoardsForAi;
}

/**
 * 2026-12-06 — EIN BEFUND IN DER ABSCHRIFT: wie in `WorldCheckReport`, aber Meldung und Behebung als Stelle in `texts` (je Sprache
 * eine Liste, an derselben Stelle derselbe Satz in jeder Sprache; gleiche Sätze stehen nur einmal da), Eintrag, Turm und Pfad als
 * Stelle in `refs` (je Ding einmal: `[Kennung, bleibender Name, wie es heisst]`).
 */
export interface SnapshotFinding {
  readonly code: string;
  readonly weight: string;
  readonly message: number;
  readonly fix: number;
  readonly entity?: number;
  readonly tower?: number;
  readonly path?: number;
  readonly step?: string;
}

/**
 * 2026-12-06 — DIE KONTROLLE DER WELT MIT DER ABSCHRIFT (MCP `get_world_checks`). Vorher rechnete der Dienst sie mit Jint aus der
 * Abschrift — bei einer Baza mit ~10 000 Einträgen lief das in Zeitgrenzen und aus dem Speicher. Hier rechnet sie der Browser, der
 * die Abschrift ohnehin baut (dieselbe Baza, dieselben Karten, in Node ~1 s für 10 000 Einträge), in allen geladenen Sprachen
 * (`langs`); der Dienst liest, filtert und blättert nur. `error`: die Kontrolle scheiterte (die Abschrift ist trotzdem ganz).
 */
export interface SnapshotWorldChecks {
  readonly v: 1;
  readonly langs: readonly Lang[];
  /** Wie lange die Kontrolle in allen Sprachen zusammen dauerte. */
  readonly ms: number;
  readonly size?: WorldCheckReport['size'];
  readonly view?: string | null;
  readonly texts?: Readonly<Partial<Record<Lang, readonly string[]>>>;
  readonly refs?: readonly (readonly [string, string, string])[];
  readonly findings?: readonly SnapshotFinding[];
  /** So viele Befunde fielen über `MAX_FINDINGS` weg (die letzten — Hinweise zuerst, nach der Ordnung must → should → info). */
  readonly dropped?: number;
  readonly error?: string;
}

/** Höchstens so viele Befunde trägt eine Abschrift (eine Welt mit 10 000 Einträgen hat ~12 000). */
export const MAX_FINDINGS = 40_000;
/** In diesen Sprachen (die erste ist die der Meldungen im Dienst, wenn keine gewählt ist). */
const CHECK_LANGS: readonly Lang[] = ['pl', 'en', 'de'];

/** Ein Text eines Werks: sein Verzeichnis und seine Teile (die schweren Einträge, vorher geholt — `aiAccess.ts`). */
export interface ScopeText {
  readonly entry: LibEntry;
  readonly parts: readonly { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[];
}

export interface SnapshotBlock {
  readonly type: string;
  readonly level?: number;
  readonly loc?: string;
  readonly at?: string;
  readonly pages?: readonly [number, number];
  readonly text: string;
  /** 2026-11-01 — was der Block nummeriert, wie gedruckt („Twierdzenie 2.3", „(2.4)", „Rys. 1") — `read_text` findet ihn daran. */
  readonly labels?: readonly string[];
  /** 2026-11-01 — bei einer Aussage: ihr letzter Block (Kopf bis hier ist sie ganz). */
  readonly end?: number;
  /** 2026-11-01 — bei einer Aussage und ihrem Inhalt: ihre Art (theorem, proof …), von aussen nach innen. */
  readonly within?: readonly string[];
  /** 2026-11-01 — die Wzory als Zeile Text (α, ∫, ℝ) — damit `search_text` sie auch so findet. */
  readonly search?: string;
  /** 2026-12-10 — der Block, wie gespeichert (flach, Aussagen mit `id`/`in`) — nur in Format 2, für `export_text`. */
  readonly src?: SourceBlock;
}

export interface SnapshotText {
  readonly id: string;
  readonly work: string;
  readonly workTitle?: string;
  readonly workKey?: string;
  readonly scheme: string;
  readonly edition?: Readonly<Record<string, unknown>>;
  readonly pageSeries?: readonly string[];
  readonly parts: readonly { readonly key: string; readonly label: string; readonly order: number; readonly first?: string; readonly last?: string; readonly pages?: readonly [number, number]; readonly rev?: string; readonly blocks: readonly SnapshotBlock[] }[];
  /** 2026-12-10 — der Stand des ganzen Textes (`textRev`); je Teil `rev` (`partRev`) — Korrekturen nennen ihn. */
  readonly rev?: string;
}

export interface SnapshotEntry {
  /** Exact importable canonical data; projections remain in data for search/readers. */
  readonly canonical?: Readonly<Record<string, unknown>>;
  readonly id: string;
  readonly kind: string;
  /** Mehrere Arten: ein Eintrag einer Baza wiedzy, ein Text mit seinem Rodzaj tekstu. */
  readonly kinds?: readonly string[];
  readonly kindName: string;
  readonly typeName?: string;
  readonly title: string;
  readonly tell?: string;
  readonly key?: string;
  /** 2026-10-30 — Baza wiedzy: der bleibende Name aus einem Import (`_ref`, ohne „@"). */
  readonly ref?: string;
  readonly updatedAt?: string;
  /** Worauf er zeigt — nur Kennungen von Einträgen dieses Links. */
  readonly refs?: readonly string[];
  /** 2026-12-25 — Library and Scriptorium: finished, or being built (`library/finished.ts`); MCP says it. */
  readonly state?: FinishedState;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface SnapshotKind {
  readonly id: string;
  readonly name: string;
  readonly says?: string;
  readonly label?: string;
  readonly fields: readonly Readonly<Record<string, unknown>>[];
}

export interface SnapshotDoc {
  readonly v: typeof SNAPSHOT_VERSION;
  readonly library: string;
  readonly part: ShownKind;
  readonly name: string;
  readonly madeAt: string;
  readonly notes: string;
  readonly kinds: readonly SnapshotKind[];
  readonly entries: readonly SnapshotEntry[];
  readonly texts?: readonly (SnapshotText | IndexText)[];
  /** 2026-10-30 — nur eine Baza wiedzy: was ihr Lernen steuert. */
  readonly setup?: SnapshotSetup;
  /** Die Texte waren zu gross für eine Abschrift und fehlen (die Einträge sind da). */
  readonly textsOmitted?: true;
  /** 2026-11-15 — nur ein Skryptorium: seine Werke (Struktur, Regeln, Wissen, Register, Prüfung — `get_work_briefing`). */
  readonly sermons?: SermonBrief;
  readonly works?: readonly WorkBrief[];
  /** 2026-12-06 — die Werke liessen sich nicht rechnen: warum (sonst fehlten sie stumm, und die KI sah kein Werk). */
  readonly worksFailed?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* -- Was die Felder und die Auszeichnung bedeuten — aus dem Code, nicht daneben ----------- */

/** Für eine Baza wiedzy: wie Werte aussehen (die Typen und Stände aus `cogita/schema.ts`). */
const BASE_NOTES = (): string => t('aiAccess.snap.base', {
  types: FIELD_TYPES.map((one) => `"${one}" (${FIELD_TYPE_LABEL[one]})`).join(', '),
  states: VALUE_STATES.map((s) => `"${s}" (${VALUE_STATE_LABEL[s]})`).join(', '),
  questions: QUESTION_TYPES.map((one) => `"${one.form}" (${one.label})`).join(', '),
  markup: markupDoc()
});

const NOTES: Readonly<Record<ShownKind, () => string>> = {
  liturgy: () => t('aiAccess.snap.liturgy'),
  books: () => t('aiAccess.snap.books', { bible: bibleDoc() }),
  writing: () => t('aiAccess.snap.writing', { markup: markupDoc() }),
  knowledge: BASE_NOTES
};

const libField = (f: LibField): Record<string, unknown> => ({
  key: f.key, label: f.label, type: f.type, says: f.says,
  ...(f.hint === undefined ? {} : { hint: f.hint }),
  ...(f.to === undefined ? {} : { to: f.to }),
  ...(f.options === undefined ? {} : { options: f.options.filter((o) => o.apart !== true) }),
  ...(f.item === undefined ? {} : { item: f.item.map(libField) })
});

const libKind = (def: LibKind): SnapshotKind => ({ id: def.kind, name: def.label, says: def.says, fields: def.fields.filter((f) => f.apart !== true && f.quiet !== true).map(libField) });

/** Eine Art von Nauka (auch ein Rodzaj tekstu) — reine Daten, ohne leere Angaben. */
const cogitaKind = (kind: KindDef, name?: string): SnapshotKind => ({
  id: kind.id,
  name: name ?? kind.name,
  ...(kind.label === '' ? {} : { label: kind.label }),
  fields: kind.fields.map((f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0))))
});

/* -- Nachschlagen nur innerhalb des Links -------------------------------------------------- */

/**
 * Ein Lookup über alle Behälter des Links — für Titel (ein Zitat nennt sein
 * Werk), Schlüssel im Zapis und Verweise. Einträge einer Baza wiedzy heissen
 * mit ihrem Etikett aus Nauka.
 */
function scopeLookup(parts: readonly ScopePart[], bases: ReadonlyMap<string, CogitaLibrary>): Lookup {
  const byId = new Map<string, LibEntry>();
  const byKey = new Map<string, LibEntry>();
  const home = new Map<string, string>();
  const ordered = [...parts].sort((a, b) => order(a.kind) - order(b.kind));
  for (const part of ordered) {
    for (const entry of part.store.all()) {
      if (!byId.has(entry.id)) { byId.set(entry.id, entry); home.set(entry.id, part.store.libraryId); }
      const key = entry.key?.toLowerCase();
      if (key !== undefined && key !== '' && !byKey.has(key)) byKey.set(key, entry);
    }
  }
  const look: Lookup = {
    get: (id) => byId.get(id),
    byKey: (key) => byKey.get(key.toLowerCase()),
    readable: () => [...byId.values()],
    title: (entry) => {
      const lib = bases.get(home.get(entry.id) ?? '');
      const entity = lib?.entity(entry.id);
      return lib !== undefined && entity !== undefined ? labelOf(entity, lib.look) : entryTitle(entry, look);
    }
  };
  return look;
}

const order = (kind: ShownKind): number => (kind === 'books' ? 0 : kind === 'writing' ? 1 : 2);

/**
 * WORAUF EIN EINTRAG ZEIGT — überall in seinen Daten: Kennungen in Feldern
 * (auch in Hüllen `{value}` und Zellen `{ref}`) und Verweise im Zapis
 * (`[@schlüssel]`, `[[…|@…]]`, `![@…]`). Nur, was dieser Link enthält.
 */
export function refsOf(entry: { readonly id: string; readonly data: Readonly<Record<string, unknown>> }, look: Lookup): string[] {
  const out = new Set<string>();
  const walk = (value: unknown, depth: number): void => {
    if (depth > 12) return;
    if (typeof value === 'string') {
      const text = value.trim();
      if (UUID.test(text)) { if (look.get(text.toLowerCase()) !== undefined) out.add(text.toLowerCase()); return; }
      if (text.includes('@')) for (const token of citedKeys(text)) { const target = refTarget(look, token); if (target !== undefined) out.add(target.id); }
      return;
    }
    if (Array.isArray(value)) { for (const one of value) walk(one, depth + 1); return; }
    if (typeof value === 'object' && value !== null) for (const [key, one] of Object.entries(value)) if (!key.startsWith('_')) walk(one, depth + 1);
  };
  walk(entry.data, 0);
  out.delete(entry.id);
  return [...out];
}

/* -- Die Abschrift -------------------------------------------------------------------------- */

/** Bibliothek oder Skryptorium: die Einträge der Arten dieses Teils (alte Arten bleiben unter „Stare wpisy", nicht hier). */
function sourceEntries(part: ScopePart, look: Lookup, quoteCheck: QuoteChecker = () => undefined): SnapshotEntry[] {
  const own = new Set((part.kind === 'liturgy' ? LITURGY_KINDS : part.kind === 'books' ? LIBRARY_KINDS : WRITING_KINDS).map((k) => k.kind));
  /* 2026-12-25 (order „Circles“, package 7) — a circle's additions stand in its own snapshot only, each with the id of its thing (`of`): never merged into the wider one's. */
  if (part.kind !== 'liturgy') own.add(ADDITION_KIND);
  const out: SnapshotEntry[] = [];
  const barred = barredForAssistant(part.store.all());
  /* 2026-11-09 — kanonisch heisst: wie die App exportiert (Teilungen als Stücke, ohne was die App zählt) — importierbar wie es ist. */
  const canonical = part.kind === 'liturgy' ? new Map(liturgicalEntities(part.store.all()).map(e => [e.id, liturgicalDoc(e)])) : null;
  const finished = part.kind === 'books' || part.kind === 'writing' ? finishedIn({ get: (id) => look.get(id), all: () => part.store.all() }) : null;
  for (const entry of part.kind === 'liturgy' ? projectLiturgyEntries(part.store.all()) : part.store.all()) {
    const def = kindOf(entry.kind);
    if (def === undefined || !own.has(entry.kind) || (FULL_KINDS.has(entry.kind) && barred.text(entry.id))) continue;
    const typeId = entry.kind === 'text' ? ids(entry.data, 'textType')[0] : undefined;
    const typed = typeId !== undefined && look.get(typeId)?.kind === 'texttype';
    const typeName = typed ? textTypeName(entry.data, look) : '';
    const refs = refsOf(entry, look);
    out.push({
      id: entry.id,
      kind: entry.kind,
      ...(typed ? { kinds: [entry.kind, typeId] } : {}),
      kindName: def.label,
      ...(canonical?.has(String(entry.data.id)) ? { canonical: canonical.get(String(entry.data.id))! } : {}),
      ...(typeName === '' ? {} : { typeName }),
      title: entryTitle(entry, look),
      ...(entry.key === undefined || entry.key === '' ? {} : { key: entry.key }),
      ...(updatedOf(entry) === undefined ? {} : { updatedAt: updatedOf(entry) }),
      ...(refs.length === 0 ? {} : { refs }),
      ...(finished === null ? {} : { state: finishedState(finished(entry)) }),
      data: withTextCheck(fieldData(shownMarkup(entry.kind, entry.data, look)), entry.kind === 'quote' ? quoteCheck(entry) : undefined)
    });
  }
  return out;
}

/* -- 2026-12-10 — Zitate gegen die vollen Texte (quoteCheck.ts), für MCP: get_entry zeigt `textCheck` ---------------------- */

type QuoteChecker = (entry: LibEntry) => Record<string, unknown> | undefined;

const withTextCheck = (data: Readonly<Record<string, unknown>>, check: Record<string, unknown> | undefined): Readonly<Record<string, unknown>> =>
  check === undefined ? data : { ...data, textCheck: check };

/** Ein Zitat gegen den Text seines Werks in diesem Link (nur dasselbe Werk; Texte anderer Ausgaben weichen natürlich ab). */
export function quoteCheckerOf(parts: readonly ScopePart[]): QuoteChecker {
  const byWork = new Map<string, ScopeText>();
  for (const p of parts) for (const text of p.texts ?? []) {
    const work = readManifest(text.entry.data).work;
    if (work !== '' && !byWork.has(work)) byWork.set(work, text);
  }
  return (entry) => {
    const workId = ids(entry.data, 'work')[0];
    const quote = typeof entry.data.text === 'string' ? entry.data.text : '';
    const locator = typeof entry.data.locator === 'string' ? entry.data.locator : '';
    const text = workId === undefined ? undefined : byWork.get(workId);
    if (text === undefined || quote.trim() === '') return undefined;
    const manifest = readManifest(text.entry.data);
    const at = locator.trim() === '' ? undefined : placeInManifest(manifest, locator);
    const part = at?.status === 'found' ? at.part : undefined;
    const stored = part === undefined ? undefined : text.parts.find((x) => x.id === part.id);
    if (part === undefined || stored === undefined) return { state: 'placeNotInText' };
    const v = checkQuote(quote, readPart(stored.data).blocks, locator, manifest.scheme, manifest.edition);
    return {
      state: v.state, part: part.key, similarity: v.similarity,
      ...(v.found === undefined ? {} : { textReads: v.found }),
      ...(v.missing === undefined || v.missing.length === 0 ? {} : { missing: v.missing })
    };
  };
}

const updatedOf = (entry: LibEntry): string | undefined => {
  const at = (entry as { readonly updatedAt?: unknown }).updatedAt;
  return typeof at === 'string' && at !== '' ? at : undefined;
};

/** Baza wiedzy: ihre eigenen Einträge (Entitäten ihrer Arten, Pytania) — keine Werkzeuge (Szablony, Widoki, Powtórki …). */
function baseEntries(part: ScopePart, lib: CogitaLibrary, look: Lookup): SnapshotEntry[] {
  const out: SnapshotEntry[] = [];
  for (const entity of lib.entities()) {
    if (!lib.isOwn(entity.id)) continue;
    const entry = part.store.get(entity.id);
    const first = entity.kinds[0] ?? 'entity';
    const tell = tellOf(entity, lib.look);
    const refs = refsOf(entity, look);
    const lasting = entry?.data._ref;
    out.push({
      id: entity.id,
      kind: first,
      /* 2026-10-30 — der bleibende Name aus einem Import: so nennen ihn Widoki, Powtórki … in `get_knowledge_setup`. */
      ...(typeof lasting === 'string' && lasting !== '' ? { ref: lasting } : {}),
      kinds: entity.kinds,
      kindName: lib.kind(first)?.name ?? first,
      title: labelOf(entity, lib.look),
      ...(tell === '' ? {} : { tell }),
      ...(entry?.key === undefined || entry.key === '' ? {} : { key: entry.key }),
      ...(entry === undefined || updatedOf(entry) === undefined ? {} : { updatedAt: updatedOf(entry) }),
      ...(refs.length === 0 ? {} : { refs }),
      data: fieldData(entity.data)
    });
  }
  return out;
}

/* -- 2026-10-24: die vollständigen Texte der Werke ----------------------------------------------------- */

/**
 * Ein Text mit seinen Zeichen, lesbar: [s. 46] ein Seitenwechsel, [^3] ein Przypis, wyraz[?] unsicher, […] eine Lücke.
 * 2026-11-01 — ein Wzór bleibt LaTeX in `$…$` / `$$…$$` (so liest ihn ein Sprachmodell am besten), ein Verweis {{ref …}} sein Wortlaut.
 */
function readable(text: string): string {
  return pieces(text).map((p) => {
    switch (p.t) {
      case 'text': return p.v.replace(/\$/g, '\\$');
      case 'math': return texSource(p.tex, p.display);
      case 'ref': return p.label;
      case 'page': return `[s. ${p.page}]`;
      case 'note': return `[^${p.id}]`;
      case 'unsure': return `${p.v}[?]`;
      default: return '[…]';
    }
  }).join('');
}

function blockText(b: SourceBlock): string {
  switch (b.type) {
    case 'list': return (b.items ?? []).map((item, i) => `${b.ordered === true ? `${i + 1}.` : '-'} ${readable(item)}`).join('\n');
    case 'table': return [
      ...(b.label !== undefined || b.text !== undefined ? [`${b.label ?? ''}${b.label !== undefined && b.text !== undefined ? '. ' : ''}${readable(b.text ?? '')}`] : []),
      ...((b.columns ?? []).length > 0 ? [(b.columns ?? []).map(readable).join(' | ')] : []), ...(b.rows ?? []).map((row) => row.map(readable).join(' | '))
    ].join('\n');
    case 'note': return `[^${b.id ?? ''}] ${readable(b.text ?? '')}`;
    case 'page': return `[s. ${b.page ?? ''}${b.pdf === undefined ? '' : ` · PDF ${b.pdf}`}]`;
    case 'statement': return `${readable(statementHead(b))}.`;
    case 'figure': return `[${b.label ?? 'Rysunek'}${b.text === undefined ? '' : `: ${readable(b.text)}`}${b.alt === undefined ? '' : ` — opis rysunku: ${readable(b.alt)}`}]`;
    case 'code': return `\`\`\`${b.lang ?? ''}\n${b.text ?? ''}\n\`\`\``;
    default: return readable(b.text ?? '');
  }
}

/**
 * DIE TEXTE EINES BEHÄLTERS für die Abschrift: je Text sein Werk (Titel und Schlüssel nur, wenn
 * das Werk im Link ist), seine Regel der Stellen und seine Teile Block für Block. `at` ist die
 * Stelle, zu der ein Block gehört — auch geerbt —, so geschrieben, wie die App sie schreibt.
 */
export function snapshotTexts(texts: readonly ScopeText[], look: Lookup, raw = false): SnapshotText[] {
  const out: SnapshotText[] = [];
  for (const text of texts) {
    const manifest = readManifest(text.entry.data);
    const work = look.get(manifest.work);
    const series = new Set<string>(manifest.parts.flatMap((p) => p.series ?? []));
    const parts = manifest.parts.map((p) => {
      const found = text.parts.find((x) => x.id === p.id);
      const read = found === undefined ? undefined : readPart(found.data);
      const blocks = read?.blocks ?? [];
      const rev = raw && read !== undefined ? partRev({ label: read.label, order: read.order, blocks }) : undefined;
      const pages = blockPages(blocks);
      for (const key of pageSeriesIn(blocks)) series.add(key);
      /* 2026-11-01 — Aussagen: in welchen ein Block steht (ihre Art), wo eine endet. */
      const chains = boxesOf(blocks);
      const boxKind = new Map<string, string>();
      const lastOf = new Map<string, number>();
      blocks.forEach((b) => { if (b.type === 'statement' && b.id !== undefined) boxKind.set(b.id, b.kind ?? 'other'); });
      chains.forEach((chain, i) => { for (const id of chain) lastOf.set(id, i); });
      let current = '';
      return {
        key: p.key, label: p.label, order: p.order,
        ...(p.first === undefined ? {} : { first: p.first }), ...(p.last === undefined ? {} : { last: p.last }), ...(p.pages === undefined ? {} : { pages: p.pages }),
        ...(rev === undefined ? {} : { rev }),
        blocks: blocks.map((b, i): SnapshotBlock => {
          const own = b.loc !== undefined && b.loc.trim() !== '' ? b.loc.trim() : undefined;
          if (own !== undefined && b.type !== 'note' && b.type !== 'page') current = own;
          const at = own ?? (b.type === 'note' || b.type === 'page' ? '' : current);
          const range = pages[i];
          const labels = blockLabels(b).map((l) => l.label);
          const within = (chains[i] ?? []).map((id) => boxKind.get(id) ?? 'other');
          const end = b.type === 'statement' && b.id !== undefined ? lastOf.get(b.id) : undefined;
          const search = texSearchText(b);
          return {
            type: b.type,
            ...(b.type === 'heading' ? { level: b.level ?? 1 } : {}),
            ...(own === undefined ? {} : { loc: own }),
            ...(at === '' ? {} : { at: placeLabel(at, manifest.scheme, manifest.edition) || at }),
            ...(range === null ? {} : { pages: [range.from, range.to] as const }),
            text: blockText(b),
            ...(labels.length === 0 ? {} : { labels }),
            ...(end === undefined ? {} : { end }),
            ...(within.length === 0 ? {} : { within }),
            ...(search === '' ? {} : { search }),
            ...(raw ? { src: b } : {})
          };
        })
      };
    });
    out.push({
      id: text.entry.id,
      work: manifest.work,
      ...(work === undefined ? {} : { workTitle: entryTitle(work, look), ...(work.key === undefined ? {} : { workKey: work.key }) }),
      scheme: manifest.scheme,
      ...(Object.keys(manifest.edition).length === 0 ? {} : { edition: { ...manifest.edition } }),
      ...(series.size === 0 ? {} : { pageSeries: [...series] }),
      ...(raw && parts.every((p) => p.rev !== undefined) ? { rev: textRev(parts.map((p) => ({ key: p.key, rev: p.rev! }))) } : {}),
      parts
    });
  }
  return out;
}

/* -- 2026-11-22 (0145): Verzeichnis und Stücke ------------------------------------------------------------------------- */

export type TextState = 'readable' | 'too_large' | 'excluded' | 'not_uploaded';
export interface IndexChunk { readonly hash: string; readonly from: number; readonly count: number; readonly bytes: number }
export interface IndexPart {
  readonly key: string; readonly label: string; readonly order: number;
  readonly first?: string; readonly last?: string; readonly pages?: readonly [number, number];
  readonly rev?: string;
  readonly blocks: number; readonly words: number; readonly chunks: readonly IndexChunk[];
}
export interface IndexText extends Omit<SnapshotText, 'parts'> {
  readonly state: TextState;
  readonly words: number;
  readonly bytes: number;
  readonly limit: number;
  readonly parts: readonly IndexPart[];
}
export interface TextObjects {
  readonly texts: readonly IndexText[];
  /** Je Hash das JSON des Stücks (`{"blocks": […]}`) — genau die Bytes, deren SHA-256 der Hash ist. */
  readonly chunks: ReadonlyMap<string, string>;
}

/** Wörter wie der Dienst sie zählt (an Leerzeichen, Zeilenumbrüchen, Tabs). */
const wordsIn = (text: string): number => text.split(/[ \n\t]+/).filter((w) => w !== '').length;
const utf8Length = (text: string): number => new TextEncoder().encode(text).length;

/** SHA-256 als Kleinbuchstaben-Hex (im Browser und in Node). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Ein Teil in Stücke an Blockgrenzen, je höchstens `max` Zeichen JSON (ein einzelner grösserer Block bleibt allein). */
export function chunkBlocks(blocks: readonly SnapshotBlock[], max = CHUNK_JSON): { readonly from: number; readonly blocks: readonly SnapshotBlock[] }[] {
  const out: { from: number; blocks: SnapshotBlock[] }[] = [];
  let current: SnapshotBlock[] = [];
  let from = 0;
  let size = 0;
  blocks.forEach((b, i) => {
    const one = JSON.stringify(b).length + 1;
    if (current.length > 0 && size + one > max) { out.push({ from, blocks: current }); current = []; from = i; size = 0; }
    current.push(b);
    size += one;
  });
  if (current.length > 0) out.push({ from, blocks: current });
  return out;
}

/**
 * DIE TEXTE ALS VERZEICHNIS UND STÜCKE: dieselben Blöcke wie Format 1 (`snapshotTexts`), je Teil in Stücke geschnitten. Ein
 * Text, den sein Besitzer für AI ausgeschaltet hat (`ai: false` am Text), steht mit `excluded` im Verzeichnis, ohne Stücke.
 */
export async function snapshotTextObjects(scope: readonly ScopePart[], libraryId: string, hash: (json: string) => Promise<string> = sha256Hex): Promise<TextObjects> {
  refuseNotes(scope.find((p) => p.store.libraryId === libraryId), libraryId);
  const texts = scope.find((p) => p.store.libraryId === libraryId)?.texts ?? [];
  const full = snapshotTexts(texts, scopeLookup(scope, basesOf(scope)), true);
  const chunks = new Map<string, string>();
  const index: IndexText[] = [];
  for (const [i, t] of full.entries()) {
    const excluded = texts[i]?.entry.data.ai === false;
    const parts: IndexPart[] = [];
    for (const p of t.parts) {
      const pieces: IndexChunk[] = [];
      if (!excluded) {
        for (const c of chunkBlocks(p.blocks)) {
          const json = JSON.stringify({ blocks: c.blocks });
          const h = await hash(json);
          chunks.set(h, json);
          pieces.push({ hash: h, from: c.from, count: c.blocks.length, bytes: utf8Length(json) });
        }
      }
      const { blocks, ...meta } = p;
      parts.push({ ...meta, blocks: blocks.length, words: blocks.reduce((n, b) => n + wordsIn(b.text), 0), chunks: pieces });
    }
    const { parts: _drop, ...head } = t;
    index.push({
      ...head,
      state: excluded ? 'excluded' : 'readable',
      words: parts.reduce((n, p) => n + p.words, 0),
      bytes: parts.reduce((n, p) => n + p.chunks.reduce((m, c) => m + c.bytes, 0), 0),
      limit: MAX_TEXT_OBJECT,
      parts
    });
  }
  return { texts: index, chunks };
}

/** Nach dem Hinaufladen: ein Text mit einem Stück, das zu gross war oder nicht ankam, sagt es — nur er. */
export function withTextStates(texts: readonly IndexText[], bad: ReadonlyMap<string, 'too_large' | 'not_uploaded'>): IndexText[] {
  return texts.map((t) => {
    if (t.state !== 'readable') return t;
    const states = t.parts.flatMap((p) => p.chunks.map((c) => bad.get(c.hash))).filter((x): x is 'too_large' | 'not_uploaded' => x !== undefined);
    return states.length === 0 ? t : { ...t, state: states.includes('too_large') ? 'too_large' : 'not_uploaded' };
  });
}

/** Die Arten, die ein Teil braucht, um gelesen zu werden — mit der Bedeutung jedes Feldes. */
function kindsFor(part: ScopePart, lib: CogitaLibrary | undefined, entries: readonly SnapshotEntry[]): SnapshotKind[] {
  if (part.kind === 'knowledge' && lib !== undefined) return lib.kinds.map((k) => cogitaKind(k));
  const used = new Set(entries.map((e) => e.kind));
  const kinds = (part.kind === 'liturgy' ? LITURGY_KINDS : part.kind === 'books' ? LIBRARY_KINDS : WRITING_KINDS).filter((k) => used.has(k.kind)).map(libKind);
  /* Ein Rodzaj tekstu ist eine Art: seine Felder stehen neben den festen eines Textes. */
  const types = part.kind === 'writing'
    ? part.store.all().filter((e) => e.kind === 'texttype').map((e) => cogitaKind(textTypeKind(e), typeof e.data.name === 'string' && e.data.name.trim() !== '' ? e.data.name.trim() : 'Rodzaj tekstu'))
    : [];
  return [...kinds, ...types];
}

/**
 * DIE ABSCHRIFT EINES BEHÄLTERS des Links — rein gerechnet aus den offenen
 * Speichern (ohne Netz, ohne Schlüssel), damit sie ohne Browser prüfbar ist
 * (`scripts/app-library-check.mjs`). Holen, packen und versiegeln:
 * `aiAccess.ts`.
 */
/**
 * 2026-12-25 (package 5) — MY NOTES ARE NEVER IN AN AI COPY: not even when the service asks for one (it never should). Known by the
 * part's kind, by the store (`openNotes`) or by the list (`notesRowOf`) — any one of them is enough.
 */
function refuseNotes(part: ScopePart | undefined, libraryId: string): void {
  if ((part?.kind as string | undefined) === 'notes' || part?.store.isNotes === true || isNotesLibrary(libraryId)) throw new Error(t('aiAccess.snap.notesNever'));
}

export function snapshotDoc(parts: readonly ScopePart[], libraryId: string, madeAt: string, withTexts = true, setup?: SnapshotSetup, textIndex?: readonly IndexText[]): SnapshotDoc {
  const part = parts.find((p) => p.store.libraryId === libraryId);
  refuseNotes(part, libraryId);
  if (part === undefined) throw new Error(t('aiAccess.snap.notInAccess'));
  const bases = basesOf(parts);
  const look = scopeLookup(parts, bases);
  const lib = bases.get(libraryId);
  const entries = part.kind === 'knowledge' && lib !== undefined ? baseEntries(part, lib, look) : sourceEntries(part, look, quoteCheckerOf(parts));
  const worked = part.kind === 'writing' ? worksOf(part, look, basesOf(parts, true)) : { works: [] as WorkBrief[] };
  const works = worked.works;
  const sermons = part.kind === 'writing' ? sermonsOf(parts, part, look) : null;
  return {
    v: SNAPSHOT_VERSION,
    library: libraryId,
    part: part.kind,
    name: part.name,
    madeAt,
    notes: NOTES[part.kind](),
    kinds: kindsFor(part, lib, entries),
    entries,
    ...(setup === undefined || part.kind !== 'knowledge' ? {} : { setup }),
    /* 2026-11-22 (0145) — mit Verzeichnis (Format 2: die Blöcke in Stücken), sonst die Texte darin wie in Format 1. */
    ...(textIndex !== undefined ? (textIndex.length === 0 ? {} : { texts: textIndex })
      : part.texts === undefined || part.texts.length === 0 ? {} : withTexts ? { texts: snapshotTexts(part.texts, look) } : { textsOmitted: true as const }),
    ...(works.length === 0 ? {} : { works }),
    ...(sermons === null ? {} : { sermons }),
    ...(worked.failed === undefined ? {} : { worksFailed: worked.failed })
  };
}

/** 2026-12-20 — die Kazania eines Skryptorium (`get_sermons`); eigene Feiern aus den Liturgia-Bibliotheken dieses Links. */
function sermonsOf(parts: readonly ScopePart[], part: ScopePart, look: Lookup): SermonBrief | null {
  const feasts = parts.filter((p) => p.kind === 'liturgy').flatMap((p) => p.store.all());
  const additions = new Map<string, LibEntry['data'][]>();
  for (const p of parts) if (p.kind === 'writing') for (const e of p.store.all()) if (e.kind === ADDITION_KIND && typeof e.data.of === 'string') additions.set(e.data.of.toLowerCase(), [...(additions.get(e.data.of.toLowerCase()) ?? []), e.data]);
  return sermonBrief(part.store, (date) => litDayOf(date, feasts), (id) => { const e = look.get(id); return e === undefined ? null : entryTitle(e, look); },
    /* 2026-12-27 — what waits for a sermon of a public circle lies in the addition of a narrower one, when that is shared here too */
    (id) => additions.get(id.toLowerCase()) ?? [], movesOf(parts.filter((p) => p.kind === 'knowledge').flatMap((p) => p.store.all())));
}

/**
 * 2026-11-15 — DIE WERKE EINES SKRYPTORIUM für die Abschrift (`workBrief.ts`). Das Wissen eines Werks kommt aus den
 * Bazy wiedzy, die das Projekt nennt UND die in diesem Link liegen; eine Baza ausserhalb gibt nichts, nicht einmal
 * einen Namen. Knoten, Regeln und Vorlagen sind die dieses Skryptorium; Texte und Zitate über den ganzen Link.
 */
function worksOf(part: ScopePart, look: Lookup, bases: ReadonlyMap<string, CogitaLibrary>): { works: WorkBrief[]; failed?: string } {
  const own = part.store.all();
  const workLook = { all: () => own, get: (id: string) => look.get(id), byKey: (key: string) => look.byKey(key) };
  try {
    return { works: workBriefs(own.filter((e) => e.kind === 'project'), workLook, (wanted, extra) => {
      const merged = new Map<string, WorkEntity>();
      for (const id of wanted) {
        const lib = bases.get(id);
        if (lib === undefined) continue;
        /* Auch genannte Einträge nur, wenn sie in einer Baza dieses Links liegen. */
        const inLink = extra.filter((x) => { const home = lib.origin(x)?.libraryId ?? (lib.isOwn(x) ? id : undefined); return home !== undefined && bases.has(home); });
        for (const e of knowledgeFrom(lib, [id], inLink).all()) if (!merged.has(e.id)) merged.set(e.id, e);
      }
      return knowledgeOf([...merged.values()]);
    }) };
  } catch (e) {
    /* Ein Werk, das sich nicht rechnen lässt, nimmt der Abschrift nicht die Texte — aber der Grund steht darin (MCP sagt ihn). */
    return { works: [], failed: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Jede Baza wiedzy des Links mit ihren Quellen — nur mit denen, die auch im Link liegen.
 *
 * 2026-12-06 — QUELLEN SIND, WAS DIE EINSTELLUNGEN NENNEN (wie in der App, `cogita/sources.ts` `loadSources`: die genannten, dann
 * deren genannte, breit zuerst, höchstens `MAX_SOURCES`). Vorher war JEDER andere Behälter des Links eine Quelle: in einem Link
 * über einen ganzen Bereich trug dann jede Baza die Einträge, Rodzaje und Tags aller anderen (Tags von „Lalka" und „Dżuma" in einer
 * Welt der Physik). `linkWide`: wie früher — nur für die Werke eines Skryptorium (`worksOf`), deren Wissen ausdrücklich genannte
 * Einträge aus jeder Baza des Links nimmt.
 */
function basesOf(parts: readonly ScopePart[], linkWide = false): Map<string, CogitaLibrary> {
  const bases = new Map<string, CogitaLibrary>();
  const byId = new Map(parts.map((p) => [p.store.libraryId, p] as const));
  for (const one of parts) {
    if (one.kind !== 'knowledge') continue;
    const lib = new CogitaLibrary(one.store, false);
    if (linkWide) lib.setSources(parts.filter((o) => o !== one).map((o) => ({ store: o.store, kind: o.kind, name: o.name })));
    else {
      const sources: { store: LibraryStore; kind: ShownKind; name: string; lent?: true }[] = [];
      const seen = new Set<string>([one.store.libraryId]);
      const queue = drawnFrom(one.store);
      while (queue.length > 0 && sources.length < MAX_SOURCES) {
        const ref = queue.shift()!;
        if (seen.has(ref.id)) continue;
        seen.add(ref.id);
        const part = byId.get(ref.id);
        if (part === undefined) continue;
        sources.push({ store: part.store, kind: part.kind, name: part.name, ...(ref.lent === true ? { lent: true as const } : {}) });
        if (part.kind === 'knowledge') queue.push(...drawnFrom(part.store, ref.lent === true));
      }
      if (sources.length > 0) lib.setSources(sources);
    }
    bases.set(one.store.libraryId, lib);
  }
  return bases;
}

/**
 * 2026-10-30 — WAS DAS LERNEN EINER BAZA WIEDZY STEUERT, für ihre Abschrift: Vorlagen, Powtórki, Widoki, Przebiegi,
 * Zbiory, Wejścia, Formularze, Einstellungen als Kurs ohne Einträge, und wie viele Karten jede Vorlage gibt — mit den
 * Quellen dieses Links (eine Quelle ausserhalb des Links zählt nicht mit). Kein Fortschritt, keine Antwort.
 */
export async function snapshotSetup(
  parts: readonly ScopePart[], libraryId: string,
  opts: { readonly worldChecks?: (lib: CogitaLibrary, input: { readonly cards: readonly Card[] }) => WorldCheckReport } = {}
): Promise<SnapshotSetup | undefined> {
  const part = parts.find((p) => p.store.libraryId === libraryId);
  const lib = basesOf(parts).get(libraryId);
  if (part === undefined || lib === undefined) return undefined;
  const made = await exportSetup(lib, part.name);
  const setup = { ...made, course: onlyKnownNames(made.course, new Set(parts.map((p) => p.store.libraryId))) };
  /* 2026-11-03 (H) — die Karten sind eben gerechnet (gemerkt je Stand der Baza): die feste Karte jedes Krajobraz dazu. */
  let landscapes: readonly (LandscapeLayoutDoc | WorldLayoutDoc)[] = [];
  let tags: readonly TagRowForAi[] = [];
  let checks: SnapshotWorldChecks | undefined;
  let world: AiWorld | undefined;
  let cards: readonly Card[] | undefined;
  try { cards = (await lib.cards()).cards; } catch (e) {
    checks = { v: 1, langs: [], ms: 0, error: e instanceof Error ? e.message : String(e) };
  }
  if (cards !== undefined) {
    try { landscapes = [...landscapeLayouts(lib, cards), ...(await worldLayouts(lib, cards).catch(() => []))]; } catch { /* ohne Karte: der Rest kommt */ }
    try { tags = tagsForAi(lib, cards); } catch { /* ohne Tags: der Rest kommt */ }
    try { world = aiWorldOf(lib, cards); } catch { /* without the other worlds: the rest comes */ }
    /* Nie ohne Antwort: scheitert sie, steht ihr Fehler da (`worldChecksForAi` fängt selbst). */
    await readTextsOfBase(lib).catch(() => undefined);
    checks = await worldChecksForAi(lib, cards, opts.worldChecks ?? worldChecks);
  }
  const feedback = feedbackForAi(lib, nameIn(lib));
  const scopes = scopesForAi(lib);
  let episodeMedia: EpisodeMediaInfo[] | null = null;
  try { episodeMedia = episodeMediaForAi(lib); } catch { /* ohne Übersicht der Medien: der Rest kommt */ }
  const extra = { ...(scopes === null ? {} : { scopes }), ...(episodeMedia === null ? {} : { episodeMedia }) };
  return {
    ...setup, ...(Object.keys(extra).length === 0 ? {} : { cards: { ...setup.cards, ...extra } }), ...(landscapes.length === 0 ? {} : { landscapes }), ...(tags.length === 0 ? {} : { tags }), ...(feedback.length === 0 ? {} : { feedback }),
    ...(part.readers === undefined ? {} : { readers: part.readers }), ...(checks === undefined ? {} : { worldChecks: checks }), ...(world === undefined ? {} : { world }), ...((b) => (b === undefined ? {} : { boards: b }))(boardsForAi(lib))
  };
}

/**
 * 2026-12-11 (Schichten, `get_knowledge_setup` → `cards.scopes`) — DER KONTEXT DER FRAGEN: wie viele eigene Fragen je Kontext
 * (`base`, `narrative`, `worksheet`, `class`), je Besitzer (Odcinek, Arkusz, Zajęcia — als @name) seine gebundenen Fragen, und
 * gebundene Fragen, deren Besitzer fehlt (`orphans`). `null`, solange die Baza weder gebundene Fragen noch Schichten hat — dann
 * bleibt die Abschrift, wie sie war.
 */
export interface ScopeSetupInfo {
  readonly counts: Readonly<Record<Scope, number>>;
  readonly owners: readonly { readonly owner: string; readonly kind: OwnerKind; readonly scope: BoundScope; readonly name: string; readonly questions: readonly string[] }[];
  readonly orphans?: readonly string[];
}

const OWNER_KINDS: readonly OwnerKind[] = ['episode', 'worksheet', 'classsession'];

export function scopesForAi(lib: CogitaLibrary): ScopeSetupInfo | null {
  const named = nameIn(lib);
  const counts: Record<Scope, number> = { base: 0, narrative: 0, worksheet: 0, class: 0 };
  const owners = new Map<string, { owner: string; kind: OwnerKind; scope: BoundScope; name: string; questions: string[] }>();
  /* Die Besitzer nach Kennung und nach bleibendem Namen (ein Import, dessen Besitzer noch als @name steht). */
  const ownerDocs = new Map<string, { id: string; kind: OwnerKind; name: string }>();
  for (const kind of OWNER_KINDS) {
    for (const e of lib.docs(kind)) {
      const doc = { id: e.id, kind, name: typeof e.data.name === 'string' && e.data.name !== '' ? e.data.name : e.id };
      ownerDocs.set(e.id, doc);
      ownerDocs.set(`@${named(e.id)}`.toLowerCase(), doc);
      const own = owners.get(e.id);
      if (own === undefined) owners.set(e.id, { owner: `@${named(e.id)}`, kind, scope: scopeOfOwnerKind(kind), name: doc.name, questions: [] });
    }
  }
  const orphans: string[] = [];
  for (const e of lib.entities()) {
    if (!e.kinds.includes('question') || !lib.isOwn(e.id)) continue;
    const scope = readScope(e.data.scope);
    counts[scope] += 1;
    if (!isBoundScope(scope)) continue;
    const raw = readOwner(e.data.owner);
    const doc = raw === undefined ? undefined : ownerDocs.get(raw) ?? ownerDocs.get(raw.toLowerCase());
    if (doc === undefined) { orphans.push(`@${named(e.id)}`); continue; }
    owners.get(doc.id)!.questions.push(`@${named(e.id)}`);
  }
  const bound = counts.narrative + counts.worksheet + counts.class;
  if (bound === 0 && owners.size === 0) return null;
  return { counts, owners: [...owners.values()], ...(orphans.length === 0 ? {} : { orphans }) };
}

/**
 * 2026-12-13 (Geschichten, `get_knowledge_setup` → `cards.episodeMedia`, documentation/cogita-stories P5) — DIE MEDIEN JE ODCINEK: wie
 * viele Schritte (Segmente) etwas zeigen oder fragen, wie viele davon Ton haben, wie viele mit Ton auch Karaoke-Spannen (`syncCoverage`),
 * wie lange der Ton ist (die lange Datei oder die verschiedenen Ausschnitte zusammen; `unknownDuration`: Ausschnitte ohne gemessene
 * Dauer), angegebene Medien mit und ohne angehängte Datei (S15: Dateien sind freiwillig), Bilder, Videos, Musikanfänge und genannte
 * Medien, die gar nicht angegeben sind (`missing`). Nur Bau — nichts vom Lernen. `null` ohne Odcinki.
 */
export interface EpisodeMediaInfo {
  readonly episode: string;
  readonly name: string;
  readonly kind: EpisodeKind;
  readonly flow: string | null;
  readonly longFile: string | null;
  readonly steps: number;
  readonly withAudio: number;
  readonly withoutAudio: number;
  readonly withSync: number;
  readonly syncCoverage: number | null;
  /** 2026-12-13 (S15: zuerst JSON, Dateien freiwillig) — genannte und angegebene Medien, davon mit angehängter Datei, und die ohne. */
  readonly declared: number;
  readonly withFile: number;
  readonly notAttached?: readonly string[];
  readonly duration: number | null;
  readonly unknownDuration?: number;
  readonly images?: number;
  readonly videos?: number;
  readonly music?: number;
  readonly missing?: readonly string[];
}

/** Schritte, die nichts zeigen und nichts fragen — sie zählen nicht als Schritte der Geschichte. */
const QUIET_STEPS: ReadonlySet<string> = new Set(['condition', 'set', 'end', 'return', 'restart', 'chapterEnd', 'subflow', 'each', 'handoff']);

export function episodeMediaForAi(lib: CogitaLibrary): EpisodeMediaInfo[] | null {
  const episodes = lib.docs('episode');
  if (episodes.length === 0) return null;
  const named = nameIn(lib);
  const look = lookupOfLib(lib);
  const bindings = episodeBindingsOf(lib);
  const flows = new Map(lib.docs('flow').map((f) => [f.id, f]));
  const round = (x: number): number => Math.round(x * 10) / 10;
  return episodes.map((doc): EpisodeMediaInfo => {
    const e = readEpisode(doc.id, doc.data);
    const flowId = bindings.byEpisode.get(doc.id) ?? null;
    const flowDoc = flowId === null ? undefined : flows.get(flowId);
    const longDoc = e.media === undefined ? null : mediaDocOf(lib, e.media);
    const missing = new Set<string>();
    const clips = new Map<string, number | null>();
    const clip = (ref: string): void => {
      const m = mediaDocOf(lib, ref);
      if (m === null) return;
      clips.set(m.id, m.duration);
    };
    let steps = 0;
    let withAudio = 0;
    let withSync = 0;
    let images = 0;
    let videos = 0;
    let music = 0;
    if (flowDoc !== undefined) {
      const graph = readFlow(flowDoc.id, flowDoc.data).graph;
      const spans = longFileSpans(graph.nodes.map((n) => ({ id: n.id, ...((t) => (t === undefined ? {} : { at: t }))(readStepMedia(n.config).at) })), longDoc?.duration ?? null);
      for (const n of graph.nodes) {
        if (QUIET_STEPS.has(n.type)) continue;
        steps += 1;
        const slide = shownSlideOf(n);
        const m = readStepMedia(n.config, slide === null ? null : look.entity(slide)?.data ?? null);
        const span = spans.get(n.id);
        const audible = m.audio !== undefined || (longDoc !== null && span !== undefined);
        if (m.audio !== undefined) clip(m.audio);
        if (audible) {
          withAudio += 1;
          const synced = (m.sync?.length ?? 0) > 0 || (span !== undefined && spansWithin(e.sync ?? [], span.from, span.to).length > 0);
          if (synced) withSync += 1;
        }
        if (m.image !== undefined) images += 1;
        if (m.video !== undefined) videos += 1;
        if (typeof m.music === 'string') music += 1;
      }
    } else {
      for (const s of e.segments) {
        steps += 1;
        if (s.media !== undefined) { withAudio += 1; clip(s.media); }
        else if (longDoc !== null) withAudio += 1;
      }
    }
    /* Alles, was der Odcinek nennt (lange Aufnahme, Segmente, Schritte, Folien, Porträts der Sprecher): angegeben oder nicht, mit Datei oder ohne. */
    const declared = new Map<string, MediaDoc>();
    for (const ref of episodeMediaRefs(e, flowDoc === undefined ? null : readFlow(flowDoc.id, flowDoc.data).graph, look)) {
      const m = mediaDocOf(lib, ref);
      if (m === null) missing.add(ref); else declared.set(m.id, m);
    }
    const waiting = [...declared.values()].filter((m) => m.file === undefined).map((m) => `@${named(m.id)}`);
    const known = [...clips.values()];
    const unknown = known.filter((d) => d === null).length + (longDoc !== null && longDoc.duration === null ? 1 : 0);
    const sum = longDoc !== null ? longDoc.duration : known.reduce<number>((a, d) => a + (d ?? 0), 0);
    const duration = longDoc === null && known.length === 0 ? null : sum === null ? null : round(sum);
    return {
      episode: `@${named(doc.id)}`, name: e.name || doc.id, kind: e.kind,
      flow: flowId !== null ? `@${named(flowId)}` : e.flow === undefined ? null : e.flow,
      longFile: longDoc === null ? (e.media ?? null) : `@${named(longDoc.id)}`,
      steps, withAudio, withoutAudio: steps - withAudio, withSync,
      syncCoverage: withAudio === 0 ? null : Math.round((withSync / withAudio) * 100) / 100,
      declared: declared.size, withFile: declared.size - waiting.length, ...(waiting.length === 0 ? {} : { notAttached: waiting }),
      duration,
      ...(unknown === 0 ? {} : { unknownDuration: unknown }),
      ...(images === 0 ? {} : { images }), ...(videos === 0 ? {} : { videos }), ...(music === 0 ? {} : { music }),
      ...(missing.size === 0 ? {} : { missing: [...missing] })
    };
  });
}

/**
 * 2026-12-06 — DIE KONTROLLE DER WELT FÜR DIE ABSCHRIFT: `worldChecks` je Sprache (`withLang` — die Rechnung ist synchron; zwischen
 * den Sprachen gibt der Browser die Hand ab), die Befunde einmal, ihre Sätze je Sprache in einer Liste ohne Wiederholungen. Scheitert
 * sie, steht nur `error` da — nie fehlt deshalb etwas anderes. Stimmen Codes zweier Sprachen nicht überein (sollte nie sein), bleibt
 * nur die erste Sprache.
 */
async function worldChecksForAi(
  lib: CogitaLibrary, cards: readonly Card[], run: (lib: CogitaLibrary, input: { readonly cards: readonly Card[] }) => WorldCheckReport
): Promise<SnapshotWorldChecks> {
  const started = Date.now();
  try {
    await Promise.all(CHECK_LANGS.map((l) => loadLang(l).catch(() => undefined)));
    const langs = CHECK_LANGS.filter((l) => langLoaded(l));
    if (langs.length === 0) langs.push(CHECK_LANGS[0]!);
    const reports: WorldCheckReport[] = [];
    for (const l of langs) {
      if (reports.length > 0) await new Promise((done) => setTimeout(done, 0));
      reports.push(withLang(l, () => run(lib, { cards })));
    }
    const first = reports[0]!;
    const same = (r: WorldCheckReport) => r.findings.length === first.findings.length && r.findings.every((f, i) => f.code === first.findings[i]!.code && f.weight === first.findings[i]!.weight);
    const used = langs.filter((_, k) => k === 0 || same(reports[k]!));
    const usedReports = reports.filter((_, k) => k === 0 || same(reports[k]!));
    const texts: Record<string, string[]> = Object.fromEntries(used.map((l) => [l, []]));
    const slot = new Map<string, number>();
    const textOf = (pick: (r: WorldCheckReport) => string): number => {
      const words = usedReports.map(pick);
      const key = words.join('\u0000');
      const had = slot.get(key);
      if (had !== undefined) return had;
      const at = slot.size;
      slot.set(key, at);
      used.forEach((l, k) => texts[l]!.push(words[k]!));
      return at;
    };
    const refs: [string, string, string][] = [];
    const refAt = new Map<string, number>();
    const refOf = (r: { readonly id: string; readonly name: string; readonly label: string }): number => {
      const key = JSON.stringify([r.id, r.name, r.label]);
      const had = refAt.get(key);
      if (had !== undefined) return had;
      refAt.set(key, refs.length);
      refs.push([r.id, r.name, r.label]);
      return refs.length - 1;
    };
    const kept = first.findings.slice(0, MAX_FINDINGS);
    const findings: SnapshotFinding[] = kept.map((f, i) => ({
      code: f.code, weight: f.weight,
      message: textOf((r) => r.findings[i]!.message),
      fix: textOf((r) => r.findings[i]!.fix),
      ...(f.entity === undefined ? {} : { entity: refOf(f.entity) }),
      ...(f.tower === undefined ? {} : { tower: refOf(f.tower) }),
      ...(f.path === undefined ? {} : { path: refOf(f.path) }),
      ...(f.step === undefined ? {} : { step: f.step })
    }));
    return {
      v: 1, langs: used, ms: Date.now() - started, size: first.size, view: first.view, texts, refs, findings,
      ...(first.findings.length > kept.length ? { dropped: first.findings.length - kept.length } : {})
    };
  } catch (e) {
    return { v: 1, langs: [], ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) };
  }
}

/** gzip (CompressionStream, im Browser wie in Node) — der Dienst entpackt mit einer Obergrenze. */
export async function gzip(text: string): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') throw new Error(t('aiAccess.snap.noGzip'));
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
