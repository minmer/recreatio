/**
 * DIE ARTEN DER BIBLIOTHEK (0064) — was ein Eintrag sein kann, an EINER Stelle.
 *
 * <b>Wie die Bausteine einer Seite (`part.ts`):</b> eine Art sagt, welche
 * Felder sie hat, welche davon privat bleiben, worauf sie verweist, wie sie
 * heisst und wie sie sortiert wird. Der Editor zeichnet daraus sein Formular,
 * die Veröffentlichung ihre offene Fassung, der JSON-Import seine
 * Beschreibung. Eine neue Art (später für Cogita: Wort, Satz, Frage) ist ein
 * Eintrag in `KINDS` — nichts sonst muss sie kennen.
 *
 * <b>Ein Werk gibt es einmal.</b> Ein Zitat zeigt auf sein Werk, das Werk
 * auf seine Autoren, ein Text (eine Predigt, ein Kapitel) nennt Werke und
 * Zitate über ihren Zitierschlüssel (`[@ratzinger2007, s. 23]`). Wer den
 * Titel eines Werks berichtigt, berichtigt ihn überall, wo es genannt wird.
 *
 * <b>Wer einen Eintrag liest, entscheidet sein Bereich — und nur er</b>
 * (2026-10-22). Es gibt keine privaten Felder und kein einzelnes
 * Veröffentlichen.
 *
 * <b>2026-10-23 — DREI TEILE.</b> Die Bibliothek hält nur noch Quellen
 * (`LIBRARY_KINDS`: Werke, Zitate, Personen) und zeigt nur auf Quellen. Das
 * Schreiben (`WRITING_KINDS`: Texte, Wygłoszenia, Projekte) steht im
 * Skryptorium; Komentarze und alles Geordnete sind eigene Arten in Cogita.
 * Themen gibt es keine mehr. `kindOf` kennt beide Gruppen — gelesen und
 * zitiert wird über die Teile hinweg.
 */

import { LITURGY_KINDS } from './liturgy/kinds';
import { blockMarkups, blockRefs, blocksOf, blocksTitle, statementBlocks } from './blocks';
import { mapRefTokens } from './libraryMarkup';
import { placeWords } from './placeLink';
import { TEXT_SCHEMES, workLocatorKey } from './locations';
import { t, texts } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { addressTarget } from './addressRead';
import { cuesField } from '../scriptorium/sermons/passages/cues';
import { CARRIER, VERSION_KINDS } from './versions/kinds';
import { COPY_KINDS } from './cite/copyKinds';
import { PASSAGE } from './passage/kinds';
import { RIGHTS_KIND } from './rights/kind';

export type EntryData = Record<string, unknown>;

/** Was eine Art von einem Eintrag braucht — der ganze Eintrag oder seine offene Fassung. */
export interface LibEntry {
  readonly id: string;
  readonly kind: string;
  readonly key?: string;
  readonly data: EntryData;
}

/** Wie man einen Eintrag findet — im Speicher des Browsers oder in einer veröffentlichten Sammlung. */
export interface Lookup {
  get(id: string): LibEntry | undefined;
  byKey(key: string): LibEntry | undefined;
  /**
   * 2026-10-21 — wer auf einen Eintrag zeigt. Nur der Speicher im Browser
   * kennt es (die Wygłoszenia eines Textes); eine veröffentlichte Sammlung
   * nennt sie im Text selbst (`deliveries`).
   */
  backlinks?(id: string): readonly LibEntry[];
  /** 2026-10-22 — alles Lesbare, über die Bibliothek hinaus (für „Komentarze o tym wpisie"). */
  readable?(): readonly LibEntry[];
  /** 2026-10-22 — wie ein Eintrag heisst, wo die Bibliothek seine Art nicht kennt (ein Eintrag einer Baza wiedzy). */
  title?(entry: LibEntry): string;
  /**
   * 2026-10-23 — steigt, wenn sich hier oder bei einem Nachbarn etwas ändert (ein Speicher hat es).
   * Eine Zeichnung, die sich etwas merkt (Fussnoten), rechnet damit neu: auf einer Seite kommt die
   * Bibliothek, aus der ein Text des Skryptorium zitiert, oft erst nach dem Text an.
   */
  readonly revision?: number;
  /**
   * 2026-10-24 — die Texte eines Werks (ihre Verzeichnisse, `sourceText.ts`) und ein Teil davon,
   * geholt, wenn jemand liest. Nur ein Speicher kennt sie — und nur, was dieser Leser lesen darf.
   */
  texts?(workId: string): readonly LibEntry[];
  heavy?(id: string): Promise<LibEntry | null>;
  /**
   * 2026-10-25 — ist diese Frage beantwortet? Eine Baza wiedzy rechnet es für alle ihre Einträge
   * auf einmal (eine Aussage zeigt auf sie, oder ein Schritt liegt in der Struktur unter ihr);
   * `undefined`: weiss es nicht — dann rechnet `answersTo` aus `readable`.
   */
  answered?(id: string): boolean | undefined;
}

/**
 * `items` (2026-10-21): eine Liste von Objekten mit eigenen Feldern (`LibField.item`)
 * — die Punkte eines Plans, die Zeilen „co z planu" eines Wygłoszenia.
 * `blocks` (2026-10-22): der Inhalt eines Komentarza — Absätze, Listen,
 * Tabellen, in deren Zellen echte Verweise stehen (`comment.ts`).
 * `fields` (2026-10-23): die Felder eines Rodzaj tekstu — Felder wie die
 * eines Rodzaj in Nauka (`cogita/schema.ts`, `FieldDef`), mit demselben Editor.
 * `tags` (2026-12-20): eine Liste von Worten; `options` schlägt die bekannten vor, eigene gelten ebenso.
 */
/**
 * 2026-12-23 — `object`: ONE record with the sub-fields of `item` (like an `items` list of exactly one: the picture of a structure,
 * the board of a sermon); `json`: a free JSON value read by `read` (the pins of a board, a focal point). Generic forms skip both.
 */
export type LibFieldType = 'line' | 'text' | 'markup' | 'number' | 'date' | 'select' | 'url' | 'ref' | 'refs' | 'outline' | 'items' | 'blocks' | 'fields' | 'media' | 'tags' | 'object' | 'json';

export interface LibField {
  readonly key: string;
  readonly label: string;
  readonly type: LibFieldType;
  /** Was das Feld im JSON bedeutet — für die Beschreibung neben dem Import. */
  readonly says: string;
  readonly hint?: string;
  /** 2026-10-26 — `group`: unter welcher Überschrift die Wahl steht (die Rodzaje: Texte, Musik). */
  readonly options?: readonly { readonly value: string; readonly label: string; readonly group?: string; /** As `apart` of a field. */ readonly apart?: true }[];
  /** Bei `ref`/`refs`: auf welche Arten es zeigen darf. */
  readonly to?: readonly string[];
  /**
   * 2026-10-26 — bei `ref`/`refs`: nur diese Einträge zur Wahl, und was ein dort neu angelegter bekommt
   * („Utwór" eines Nagrania: nur Utwory; ein neuer ist ein Utwór).
   */
  readonly pick?: { readonly only?: (entry: LibEntry) => boolean; readonly makeWith?: EntryData; /** `false`: only chosen, nothing new made here. */ readonly canMake?: boolean };
  /** 2026-12-27 — no longer offered: not in the description of the format; an import that fills it anew is told what to use instead (`says`). */
  readonly old?: boolean;
  /**
   * 2026-12-31 — belongs to a part that has a page and a guide of its own (an arrangement, `forms/`): read and kept like every field, but neither in
   * the general description of the format nor among the fields of the general editors.
   */
  readonly apart?: true;
  /** 2026-12-31 — read, kept and exported, but not yet offered in the forms nor described (it has a place of its own, still being tried). */
  readonly quiet?: boolean;
  /** Nur gezeigt, wenn — etwa Seitenzahlen nur bei Kapitel und Artikel. */
  readonly when?: (data: EntryData) => boolean;
  /**
   * 2026-10-21 — bei `items`: die Felder EINES Eintrags der Liste. Sie werden
   * beschrieben, importiert und durchsucht wie die Felder einer Art.
   */
  readonly item?: readonly LibField[];
  /** 2026-12-23 — bei `json`: liest den Wert (`null`: verworfen) und sagt Falsches über `warn`. */
  readonly read?: (value: unknown, warn: (line: string) => void, where: string) => unknown;
}

export interface LibKind {
  readonly kind: string;
  readonly label: string;
  readonly plural: string;
  /** Wozu die Art da ist, in einem Satz. */
  readonly says: string;
  /** Trägt sie einen Zitierschlüssel (`[@schlüssel]`)? */
  readonly keyed: boolean;
  readonly fields: readonly LibField[];
  readonly title: (data: EntryData, look: Lookup) => string;
  /** Wonach sie in Listen und öffentlich geordnet wird. */
  readonly sort: (entry: LibEntry, look: Lookup) => string;
  /** Ein ausgefülltes Beispiel für die Beschreibung (Verweise als `@schlüssel`). */
  readonly example: { readonly key?: string; readonly data: EntryData };
  /** 2026-10-26 — weitere Beispiele mit einer Überschrift (ein Werk: auch Musik). */
  readonly more?: readonly { readonly label: string; readonly key?: string; readonly data: EntryData }[];
}

/* -- Duldsame Leser ------------------------------------------------------------------ */

export const str = (data: EntryData, key: string): string => {
  const value = data[key];
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
};

export const ids = (data: EntryData, key: string): string[] => {
  const value = data[key];
  if (Array.isArray(value)) return value.filter((one): one is string => typeof one === 'string' && one !== '');
  return typeof value === 'string' && value !== '' ? [value] : [];
};

export const num = (data: EntryData, key: string): number | null => {
  const value = data[key];
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

/** 2026-12-20 — die Worte eines `tags`-Feldes: jedes einmal (ohne Rücksicht auf Gross und Klein), ohne leere. */
export function tagsOf(data: EntryData, key: string): string[] {
  const value = data[key];
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;]/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const one of list) {
    if (typeof one !== 'string' && typeof one !== 'number') continue;
    const word = String(one).replace(/\s+/g, ' ').trim();
    if (word === '' || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push(word);
  }
  return out;
}

/** Die Einträge eines `items`-Feldes — duldsam: was kein Objekt ist, fällt weg. */
export function itemsOf(data: EntryData, key: string): Record<string, unknown>[] {
  const value = data[key];
  if (!Array.isArray(value)) return [];
  return value.filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null && !Array.isArray(one));
}

/** 2026-12-23 — the records of an `items` field, or the one record of an `object` field (as a list of one). */
export function recordsOf(data: EntryData, field: Pick<LibField, 'key' | 'type'>): Record<string, unknown>[] {
  if (field.type !== 'object') return itemsOf(data, field.key);
  const value = data[field.key];
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? [value as Record<string, unknown>] : [];
}

/** Ein Punkt der Gliederung eines Projekts: eine Überschrift oder ein Text. */
export type OutlineItem = { readonly heading: string } | { readonly text: string };

export function outline(data: EntryData, key = 'outline'): OutlineItem[] {
  const value = data[key];
  if (!Array.isArray(value)) return [];
  const out: OutlineItem[] = [];
  for (const one of value) {
    if (typeof one !== 'object' || one === null) continue;
    const item = one as Record<string, unknown>;
    if (typeof item.text === 'string' && item.text !== '') out.push({ text: item.text });
    else if (typeof item.heading === 'string') out.push({ heading: item.heading });
  }
  return out;
}

const clip = (text: string, length: number): string =>
  text.length <= length ? text : `${text.slice(0, length - 1).trimEnd()}…`; // i18n-ignore

/** Polnisch nach ASCII, für Schlüssel: „Świętość” → „swietosc”. */
export function slug(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l') // i18n-ignore
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/* -- Personen ---------------------------------------------------------------------------- */

export const personName = (data: EntryData): string =>
  str(data, 'name').trim() || [str(data, 'givenNames'), str(data, 'surname')].map((s) => s.trim()).filter(Boolean).join(' ') || t('libraryKinds.person.label');

const PERSON: LibKind = {
  kind: 'person',
  label: 'libraryKinds.person.label',
  plural: 'libraryKinds.person.plural',
  says: 'libraryKinds.person.says',
  keyed: true,
  fields: [
    {
      key: 'personType', label: 'libraryKinds.person.fields.personType.label', type: 'select', says: 'libraryKinds.person.fields.personType.says',
      options: [{ value: 'person', label: 'libraryKinds.person.type.person' }, { value: 'organization', label: 'libraryKinds.person.type.organization' }]
    },
    { key: 'name', label: 'libraryKinds.person.fields.name.label', type: 'line', says: 'libraryKinds.person.fields.name.says', hint: 'libraryKinds.person.fields.name.hint' },
    { key: 'givenNames', label: 'libraryKinds.person.fields.givenNames.label', type: 'line', says: 'libraryKinds.person.fields.givenNames.says', hint: 'libraryKinds.person.fields.givenNames.hint' },
    { key: 'surname', label: 'libraryKinds.person.fields.surname.label', type: 'line', says: 'libraryKinds.person.fields.surname.says', hint: 'libraryKinds.person.fields.surname.hint' },
    { key: 'years', label: 'libraryKinds.person.fields.years.label', type: 'line', says: 'libraryKinds.person.fields.years.says', hint: 'libraryKinds.person.fields.years.hint' },
    { key: 'description', label: 'libraryKinds.person.fields.description.label', type: 'text', says: 'libraryKinds.person.fields.description.says' },
    { key: 'url', label: 'libraryKinds.person.fields.url.label', type: 'url', says: 'libraryKinds.person.fields.url.says' }
  ],
  title: (data) => personName(data),
  sort: (entry) => (str(entry.data, 'surname') || personName(entry.data)).toLowerCase(),
  example: {
    key: 'ratzinger',
    data: { personType: 'person', givenNames: 'Joseph', surname: 'Ratzinger', years: '1927–2022', description: 'Papież Benedykt XVI.' } // i18n-ignore
  },
  /* 2026-10-26 — der Komponist und der Chor der Musikbeispiele (beim Werk). */
  more: [
    { label: 'libraryKinds.person.more.composer', key: 'mozart', data: { personType: 'person', givenNames: 'Wolfgang Amadeus', surname: 'Mozart', years: '1756–1791' } },
    { label: 'libraryKinds.person.more.choir', key: 'schola-katedralna', data: { personType: 'organization', name: 'Schola Katedralna' } }
  ]
};

/* -- Werke (Quellen) --------------------------------------------------------------------- */

/** Die Überschriften der Rodzaje in der Auswahl (2026-10-26) — 2026-11-09 als Schlüssel; gezeichnet übersetzt (`LibraryFields.tsx`). */
const TEXT_GROUP = 'libraryKinds.group.texts';
export const MUSIC_GROUP = 'libraryKinds.group.music';

export const WORK_TYPES = [
  { value: 'book', label: 'libraryKinds.workTypes.book', group: TEXT_GROUP },
  { value: 'chapter', label: 'libraryKinds.workTypes.chapter', group: TEXT_GROUP },
  { value: 'article', label: 'libraryKinds.workTypes.article', group: TEXT_GROUP },
  { value: 'periodical', label: 'libraryKinds.workTypes.periodical', group: TEXT_GROUP },
  { value: 'document', label: 'libraryKinds.workTypes.document', group: TEXT_GROUP },
  { value: 'bible', label: 'libraryKinds.workTypes.bible', group: TEXT_GROUP },
  { value: 'web', label: 'libraryKinds.workTypes.web', group: TEXT_GROUP },
  { value: 'talk', label: 'libraryKinds.workTypes.talk', group: TEXT_GROUP },
  { value: 'other', label: 'libraryKinds.workTypes.other', group: TEXT_GROUP },
  /*
    2026-10-26 — MUSIK, ein eigener Teil der Bibliothek („Muzyka"): der Utwór als solcher, Nuty (eine Ausgabe,
    mit ihren Dateien), ein Nagranie (eine Aufführung: eine Datei oder mehrere — die Stimmen, die Instrumente,
    die zusammen spielen) und die Płyta, auf der Nagrania stehen. Was der Rodzaj ist, entscheidet, welche Felder es gibt.
  */
  { value: 'piece', label: 'libraryKinds.workTypes.piece', group: MUSIC_GROUP },
  { value: 'score', label: 'libraryKinds.workTypes.score', group: MUSIC_GROUP },
  { value: 'recording', label: 'libraryKinds.workTypes.recording', group: MUSIC_GROUP },
  { value: 'album', label: 'libraryKinds.workTypes.album', group: MUSIC_GROUP }
] as const;

/** Was ein Rodzaj im JSON heisst und bedeutet. */
const MUSIC_SAYS: Readonly<Record<string, string>> = texts({
  piece: 'libraryKinds.musicSays.piece',
  score: 'libraryKinds.musicSays.score',
  recording: 'libraryKinds.musicSays.recording',
  album: 'libraryKinds.musicSays.album'
});

export const MUSIC_TYPES: ReadonlySet<string> = new Set(['piece', 'score', 'recording', 'album']);

/** Ein Werk der Musik — es steht unter „Muzyka", nicht unter „Źródła". */
export const isMusic = (data: EntryData): boolean => MUSIC_TYPES.has(str(data, 'workType'));

const typeIs = (...types: readonly string[]) => (data: EntryData): boolean => types.includes(str(data, 'workType'));
const typeIsNot = (...types: readonly string[]) => (data: EntryData): boolean => !types.includes(str(data, 'workType'));
const notMusic = (data: EntryData): boolean => !isMusic(data);
const ofType = (type: string) => (entry: LibEntry): boolean => entry.kind === 'work' && str(entry.data, 'workType') === type;

const PSALMS = [
  { value: 'hebrew', label: 'libraryKinds.psalms.hebrew' },
  { value: 'greek', label: 'libraryKinds.psalms.greek' }
] as const;

const isPart = (data: EntryData) =>['chapter', 'article'].includes(str(data, 'workType'));

/** Was man in die Hand nimmt und ins Regal stellt — Seiten, Einband, Masse, eine eigene Nummer (auch Nuty). */
const isVolume = typeIsNot('chapter', 'article', 'web', 'talk', 'piece', 'recording', 'album');

/** Eine Datei der Nuty: was sie ist (die Partitur, eine Stimme) und die Datei. */
const SCORE_FILE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.scoreFileItem.id.label', type: 'line', says: 'libraryKinds.scoreFileItem.id.says' },
  { key: 'label', label: 'libraryKinds.scoreFileItem.label.label', type: 'line', says: 'libraryKinds.scoreFileItem.label.says', hint: 'libraryKinds.scoreFileItem.label.hint' },
  { key: 'file', label: 'libraryKinds.scoreFileItem.file.label', type: 'media', says: 'libraryKinds.scoreFileItem.file.says' },
  /* 2026-12-25 — versions of a score: a stored version never changes; the newest one marked "current" is the one shown. */
  { key: 'version', label: 'libraryKinds.scoreFileItem.version.label', type: 'line', says: 'libraryKinds.scoreFileItem.version.says', hint: 'libraryKinds.scoreFileItem.version.hint' },
  {
    key: 'current', label: 'libraryKinds.scoreFileItem.current.label', type: 'select',
    options: [{ value: 'yes', label: 'libraryKinds.yesNo.yes' }, { value: 'no', label: 'libraryKinds.yesNo.no' }],
    says: 'libraryKinds.scoreFileItem.current.says'
  }
];

/** Eine Spur eines Nagrania: die Stimme oder das Instrument (oder das Ganze) und die Datei. */
export const TRACK_ROLES = [
  { value: 'part', label: 'libraryKinds.trackRoles.part' },
  { value: 'whole', label: 'libraryKinds.trackRoles.whole' }
] as const;

const TRACK_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.trackItem.id.label', type: 'line', says: 'libraryKinds.trackItem.id.says' },
  { key: 'label', label: 'libraryKinds.trackItem.label.label', type: 'line', says: 'libraryKinds.trackItem.label.says', hint: 'libraryKinds.trackItem.label.hint' },
  {
    key: 'role', label: 'libraryKinds.trackItem.role.label', type: 'select', options: TRACK_ROLES,
    says: 'libraryKinds.trackItem.role.says'
  },
  { key: 'file', label: 'libraryKinds.trackItem.file.label', type: 'media', says: 'libraryKinds.trackItem.file.says' },
  /* 2026-12-27 — a finished voice (LIBRARY.md „Voices of a recording"; read by `voices/lines.ts`): all optional, a track without them stays what it was. */
  { key: 'voice', label: 'libraryKinds.trackItem.voice.label', type: 'line', says: 'libraryKinds.trackItem.voice.says' },
  { key: 'part', label: 'libraryKinds.trackItem.part.label', type: 'line', says: 'libraryKinds.trackItem.part.says' },
  { key: 'singer', label: 'libraryKinds.trackItem.singer.label', type: 'line', says: 'libraryKinds.trackItem.singer.says' },
  { key: 'transpose', label: 'libraryKinds.trackItem.transpose.label', type: 'number', says: 'libraryKinds.trackItem.transpose.says' },
  { key: 'date', label: 'libraryKinds.trackItem.date.label', type: 'line', says: 'libraryKinds.trackItem.date.says' },
  { key: 'gain', label: 'libraryKinds.trackItem.gain.label', type: 'number', says: 'libraryKinds.trackItem.gain.says' },
  { key: 'listen', label: 'libraryKinds.trackItem.listen.label', type: 'media', says: 'libraryKinds.trackItem.listen.says' },
  { key: 'lead', label: 'libraryKinds.trackItem.lead.label', type: 'number', says: 'libraryKinds.trackItem.lead.says' },
  { key: 'seconds', label: 'libraryKinds.trackItem.seconds.label', type: 'number', says: 'libraryKinds.trackItem.seconds.says' },
  { key: 'sung', label: 'libraryKinds.trackItem.sung.label', type: 'select', options: [{ value: 'yes', label: 'libraryKinds.yesNo.yes' }], says: 'libraryKinds.trackItem.sung.says' }
];

const BINDINGS = [
  { value: 'soft', label: 'libraryKinds.bindings.soft' },
  { value: 'soft-flaps', label: 'libraryKinds.bindings.softFlaps' },
  { value: 'hard', label: 'libraryKinds.bindings.hard' },
  { value: 'integrated', label: 'libraryKinds.bindings.integrated' },
  { value: 'cloth', label: 'libraryKinds.bindings.cloth' },
  { value: 'leather', label: 'libraryKinds.bindings.leather' },
  { value: 'spiral', label: 'libraryKinds.bindings.spiral' },
  { value: 'ebook', label: 'libraryKinds.bindings.ebook' },
  { value: 'other', label: 'libraryKinds.bindings.other' }
] as const;

export const workTitle = (data: EntryData): string => {
  const title = str(data, 'title').trim();
  const sub = str(data, 'subtitle').trim();
  return title === '' ? t('libraryKinds.untitled') : sub === '' ? title : `${title}. ${sub}`; // i18n-ignore
};

/** 2026-12-25 — the same words as a text's status (TEXT_STATUS, below), here because a work is read first. */
const WORK_STATUS = [
  { value: 'idea', label: 'libraryKinds.textStatus.idea' },
  { value: 'draft', label: 'libraryKinds.textStatus.draft' },
  { value: 'revision', label: 'libraryKinds.textStatus.revision' },
  { value: 'final', label: 'libraryKinds.textStatus.final' }
] as const;

const WORK: LibKind = {
  kind: 'work',
  label: 'libraryKinds.work.label',
  plural: 'libraryKinds.work.plural',
  says: 'libraryKinds.work.says',
  keyed: true,
  fields: [
    {
      key: 'workType', label: 'libraryKinds.work.fields.workType.label', type: 'select', options: WORK_TYPES,
      get says() {
        return t('libraryKinds.work.fields.workType.says', {
          types: WORK_TYPES.filter((w) => !MUSIC_TYPES.has(w.value)).map((w) => `"${w.value}" (${w.label})`).join(', '),
          music: WORK_TYPES.filter((w) => MUSIC_TYPES.has(w.value)).map((w) => `"${w.value}" (${w.label} — ${MUSIC_SAYS[w.value]})`).join(', ')
        });
      }
    },
    { key: 'title', label: 'libraryKinds.work.fields.title.label', type: 'line', says: 'libraryKinds.work.fields.title.says' },
    { key: 'subtitle', label: 'libraryKinds.work.fields.subtitle.label', type: 'line', says: 'libraryKinds.work.fields.subtitle.says' },
    { key: 'originalTitle', label: 'libraryKinds.work.fields.originalTitle.label', type: 'line', says: 'libraryKinds.work.fields.originalTitle.says', when: typeIsNot('score', 'album') },
    /* 2026-10-26 — wonach man einen Utwór kennt: der Incipit, ein Titel in einer anderen Sprache (auch eine Antwort, die später gelten soll). */
    {
      key: 'otherTitles', label: 'libraryKinds.work.fields.otherTitles.label', type: 'text', when: typeIs('piece', 'recording'),
      says: 'libraryKinds.work.fields.otherTitles.says', hint: 'libraryKinds.work.fields.otherTitles.hint'
    },
    { key: 'authors', label: 'libraryKinds.work.fields.authors.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.authors.says', when: notMusic },
    { key: 'composers', label: 'libraryKinds.work.fields.composers.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.composers.says', when: typeIs('piece', 'score', 'recording') },
    { key: 'lyricists', label: 'libraryKinds.work.fields.lyricists.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.lyricists.says', when: typeIs('piece', 'score', 'recording') },
    { key: 'arrangers', label: 'libraryKinds.work.fields.arrangers.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.arrangers.says', when: typeIs('piece', 'score', 'recording') },
    { key: 'editors', label: 'libraryKinds.work.fields.editors.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.editors.says', when: typeIsNot('piece', 'recording', 'album') },
    { key: 'translators', label: 'libraryKinds.work.fields.translators.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.translators.says', when: typeIsNot('score', 'recording', 'album') },
    { key: 'performers', label: 'libraryKinds.work.fields.performers.label', type: 'refs', to: ['person'], says: 'libraryKinds.work.fields.performers.says', when: typeIs('recording', 'album') },
    {
      key: 'piece', label: 'libraryKinds.work.fields.piece.label', type: 'ref', to: ['work'], when: typeIs('score', 'recording'),
      says: 'libraryKinds.work.fields.piece.says',
      pick: { only: ofType('piece'), makeWith: { workType: 'piece' } }
    },
    {
      key: 'album', label: 'libraryKinds.work.fields.album.label', type: 'ref', to: ['work'], when: typeIs('recording'),
      says: 'libraryKinds.work.fields.album.says',
      pick: { only: ofType('album'), makeWith: { workType: 'album' } }
    },
    /* 2026-12-27 — the sheet music a recording was sung from: its words and notes move along (`voices/songScore.ts`). */
    {
      key: 'score', label: 'libraryKinds.work.fields.score.label', type: 'ref', to: ['work'], when: typeIs('recording'),
      says: 'libraryKinds.work.fields.score.says', pick: { only: ofType('score'), canMake: false }
    },
    { key: 'scoreFile', label: 'libraryKinds.work.fields.scoreFile.label', type: 'line', says: 'libraryKinds.work.fields.scoreFile.says', when: (d) => typeIs('recording')(d) && str(d, 'score') !== '' },
    { key: 'track', label: 'libraryKinds.work.fields.track.label', type: 'line', says: 'libraryKinds.work.fields.track.says', hint: 'libraryKinds.work.fields.track.hint', when: typeIs('recording') },
    { key: 'container', label: 'libraryKinds.work.fields.container.label', type: 'ref', to: ['work'], says: 'libraryKinds.work.fields.container.says', when: isPart },
    { key: 'volume', label: 'libraryKinds.work.fields.volume.label', type: 'line', says: 'libraryKinds.work.fields.volume.says', hint: 'libraryKinds.work.fields.volume.hint', when: typeIsNot('piece', 'recording', 'album') },
    { key: 'issue', label: 'libraryKinds.work.fields.issue.label', type: 'line', says: 'libraryKinds.work.fields.issue.says', when: (d) => str(d, 'workType') === 'article' },
    { key: 'edition', label: 'libraryKinds.work.fields.edition.label', type: 'line', says: 'libraryKinds.work.fields.edition.says', hint: 'libraryKinds.work.fields.edition.hint', when: typeIsNot('piece', 'recording', 'album') },
    { key: 'catalogue', label: 'libraryKinds.work.fields.catalogue.label', type: 'line', says: 'libraryKinds.work.fields.catalogue.says', hint: 'libraryKinds.work.fields.catalogue.hint', when: typeIs('piece', 'score', 'album') },
    { key: 'musicKey', label: 'libraryKinds.work.fields.musicKey.label', type: 'line', says: 'libraryKinds.work.fields.musicKey.says', hint: 'libraryKinds.work.fields.musicKey.hint', when: typeIs('piece', 'score', 'recording') },
    { key: 'voicing', label: 'libraryKinds.work.fields.voicing.label', type: 'line', says: 'libraryKinds.work.fields.voicing.says', hint: 'libraryKinds.work.fields.voicing.hint', when: typeIs('piece', 'score', 'recording') },
    /* 2026-10-27 — auch bei Büchern: eine Powieść biograficzna erzählt Wirkliches anders als eine Biografia, ein Mszał ist ein Zbiór numerierter Teile. */
    { key: 'genre', label: 'libraryKinds.work.fields.genre.label', type: 'line', says: 'libraryKinds.work.fields.genre.says', hint: 'libraryKinds.work.fields.genre.hint', when: typeIs('piece', 'book') },
    { key: 'duration', label: 'libraryKinds.work.fields.duration.label', type: 'line', says: 'libraryKinds.work.fields.duration.says', hint: 'libraryKinds.work.fields.duration.hint', when: typeIs('recording', 'album') },
    { key: 'publisher', label: 'libraryKinds.work.fields.publisher.label', type: 'line', says: 'libraryKinds.work.fields.publisher.says', when: typeIsNot('piece') },
    { key: 'place', label: 'libraryKinds.work.fields.place.label', type: 'line', says: 'libraryKinds.work.fields.place.says', hint: 'libraryKinds.work.fields.place.hint', when: typeIsNot('piece') },
    { key: 'year', label: 'libraryKinds.work.fields.year.label', type: 'line', says: 'libraryKinds.work.fields.year.says', hint: 'libraryKinds.work.fields.year.hint' },
    { key: 'series', label: 'libraryKinds.work.fields.series.label', type: 'line', says: 'libraryKinds.work.fields.series.says', hint: 'libraryKinds.work.fields.series.hint', when: isVolume },
    { key: 'pages', label: 'libraryKinds.work.fields.pages.label', type: 'line', says: 'libraryKinds.work.fields.pages.says', hint: 'libraryKinds.work.fields.pages.hint', when: isPart },
    { key: 'pageCount', label: 'libraryKinds.work.fields.pageCount.label', type: 'number', says: 'libraryKinds.work.fields.pageCount.says', hint: 'libraryKinds.work.fields.pageCount.hint', when: isVolume },
    { key: 'binding', label: 'libraryKinds.work.fields.binding.label', type: 'select', options: BINDINGS, get says() { return t('libraryKinds.work.fields.binding.says', { list: BINDINGS.map((b) => `"${b.value}" (${b.label})`).join(', ') }); }, when: isVolume },
    { key: 'height', label: 'libraryKinds.work.fields.height.label', type: 'number', says: 'libraryKinds.work.fields.height.says', hint: 'libraryKinds.work.fields.height.hint', when: isVolume },
    { key: 'width', label: 'libraryKinds.work.fields.width.label', type: 'number', says: 'libraryKinds.work.fields.width.says', hint: 'libraryKinds.work.fields.width.hint', when: isVolume },
    { key: 'length', label: 'libraryKinds.work.fields.length.label', type: 'number', says: 'libraryKinds.work.fields.length.says', hint: 'libraryKinds.work.fields.length.hint', when: isVolume },
    { key: 'siglum', label: 'libraryKinds.work.fields.siglum.label', type: 'line', says: 'libraryKinds.work.fields.siglum.says', hint: 'libraryKinds.work.fields.siglum.hint', when: (d) => str(d, 'workType') === 'bible' },
    { key: 'isbn', label: 'libraryKinds.work.fields.isbn.label', type: 'line', says: 'libraryKinds.work.fields.isbn.says', when: notMusic },
    { key: 'ismn', label: 'libraryKinds.work.fields.ismn.label', type: 'line', says: 'libraryKinds.work.fields.ismn.says', hint: 'libraryKinds.work.fields.ismn.hint', when: typeIs('score') },
    { key: 'libraryNumber', label: 'libraryKinds.work.fields.libraryNumber.label', type: 'line', says: 'libraryKinds.work.fields.libraryNumber.says', hint: 'libraryKinds.work.fields.libraryNumber.hint', when: (d) => isVolume(d) || typeIs('album')(d) },
    { key: 'doi', label: 'libraryKinds.work.fields.doi.label', type: 'line', says: 'libraryKinds.work.fields.doi.says', when: notMusic },
    { key: 'url', label: 'libraryKinds.work.fields.url.label', type: 'url', says: 'libraryKinds.work.fields.url.says' },
    { key: 'accessed', label: 'libraryKinds.work.fields.accessed.label', type: 'date', says: 'libraryKinds.work.fields.accessed.says', when: (d) => str(d, 'workType') === 'web' || str(d, 'url') !== '' },
    { key: 'language', label: 'libraryKinds.work.fields.language.label', type: 'line', says: 'libraryKinds.work.fields.language.says', when: typeIsNot('album') },
    /* 2026-12-27 — the words of a song stand in Liturgia (a hymn, `text_resource`); the piece points at them. `lyrics` is only shown where it still holds something. */
    { key: 'words', label: 'libraryKinds.work.fields.words.label', type: 'ref', to: ['lit_text'], says: 'libraryKinds.work.fields.words.says', when: typeIs('piece'), pick: { only: (e) => e.data.resource_type === 'hymn', canMake: false } },
    { key: 'lyrics', label: 'libraryKinds.work.fields.lyrics.label', type: 'text', says: 'libraryKinds.work.fields.lyrics.says', when: (d) => typeIs('piece')(d) && str(d, 'lyrics') !== '', old: true },
    /* 2026-12-31 — which kind of copy somebody had (`cite/copy.ts`): it decides how a footnote names the place. */
    { key: 'copy', label: 'libraryKinds.work.fields.copy.label', type: 'select', options: COPY_KINDS.map((value) => ({ value, label: `cite.copies.${value}` })), says: 'libraryKinds.work.fields.copy.says', quiet: true },
    /* 2026-10-24 — wie Stellen in diesem Werk gelesen werden, und wovon es eine Ausgabe ist (`locations.ts`, `sourceText.ts`). */
    {
      key: 'scheme', label: 'libraryKinds.work.fields.scheme.label', type: 'select', options: TEXT_SCHEMES.map((s) => ({ value: s.id, get label() { return s.label; } })),
      get says() { return t('libraryKinds.work.fields.scheme.says', { list: TEXT_SCHEMES.map((s) => `"${s.id}" (${s.label})`).join(', ') }); },
      hint: 'libraryKinds.work.fields.scheme.hint', when: notMusic
    },
    /*
     * 2026-10-27 — Seiten in Serien, für jedes Buch: in welcher Reihenfolge sie im Buch stehen — je eine Beispielseite
     * (`locations.ts` readSeries). Welche Zeichen eine Serie hat, sagt die Seite selbst; hier nur die Reihenfolge.
     */
    {
      key: 'pageSeries', label: 'libraryKinds.work.fields.pageSeries.label', type: 'line',
      says: 'libraryKinds.work.fields.pageSeries.says',
      hint: "np. xii 12* 1 3'", when: (d) => notMusic(d) && ['', 'pages', 'outline'].includes(str(d, 'scheme'))
    },
    {
      key: 'psalms', label: 'libraryKinds.work.fields.psalms.label', type: 'select', options: PSALMS,
      says: 'libraryKinds.work.fields.psalms.says',
      when: (d) => str(d, 'workType') === 'bible' || str(d, 'scheme') === 'bible'
    },
    { key: 'editionOf', label: 'libraryKinds.work.fields.editionOf.label', type: 'ref', to: ['work'], says: 'libraryKinds.work.fields.editionOf.says', when: notMusic },
    /* 2026-10-26 — die Dateien der Musik: die Seiten der Nuty, die Spuren eines Nagrania (`MusicFiles.tsx`). */
    { key: 'files', label: 'libraryKinds.work.fields.files.label', type: 'items', item: SCORE_FILE_ITEM, says: 'libraryKinds.work.fields.files.says', when: typeIs('score') },
    { key: 'tracks', label: 'libraryKinds.work.fields.tracks.label', type: 'items', item: TRACK_ITEM, says: 'libraryKinds.work.fields.tracks.says', when: typeIs('recording') },
    /* 2026-12-25 — finished or being built (`finished.ts`): empty = finished; a draft of a new version points at the work it replaces. */
    { key: 'status', label: 'libraryKinds.work.fields.status.label', type: 'select', options: WORK_STATUS, get says() { return t('libraryKinds.work.fields.status.says', { list: WORK_STATUS.map((s) => `"${s.value}"`).join(', ') }); } },
    { key: 'revises', label: 'libraryKinds.shared.revises.label', type: 'ref', to: ['work'], says: 'libraryKinds.shared.revises.says' }
  ],
  title: (data) => workTitle(data),
  sort: (entry, look) => {
    /* 2026-10-26 — Musik nach dem Komponisten, sonst nach den Ausführenden. */
    const people = isMusic(entry.data) ? [...ids(entry.data, 'composers'), ...ids(entry.data, 'performers')] : ids(entry.data, 'authors');
    const first = people[0];
    const author = first === undefined ? undefined : look.get(first);
    const by = author === undefined ? '' : `${(str(author.data, 'surname') || personName(author.data)).toLowerCase()} `;
    return clip(`${by}${str(entry.data, 'title').toLowerCase()} ${str(entry.data, 'year')}`, 64);
  },
  example: {
    key: 'ratzinger2007',
    data: {
      workType: 'book', title: 'Jezus z Nazaretu', subtitle: 'Część 1: Od chrztu w Jordanie do Przemienienia', // i18n-ignore
      originalTitle: 'Jesus von Nazareth', authors: ['@ratzinger'], volume: '1', publisher: 'Wydawnictwo M', place: 'Kraków', year: '2007', // i18n-ignore
      series: 'Dzieła wybrane, t. 1', pageCount: 384, binding: 'hard', height: 24, width: 16.5, length: 3, // i18n-ignore
      isbn: '978-83-7595-061-8', libraryNumber: 'B-0042'
    }
  },
  /* 2026-10-26 — Musik: der Utwór und ein Nagranie davon in Stimmen (die Dateien kommen in der App dazu). */
  more: [
    {
      label: 'libraryKinds.work.more.piece', key: 'mozart-ave-verum',
      data: {
        workType: 'piece', title: 'Ave verum corpus', otherTitles: 'Witaj, Ciało prawdziwe', composers: ['@mozart'], // i18n-ignore
        catalogue: 'KV 618', musicKey: 'D-dur', voicing: 'chór mieszany, smyczki i organy', genre: 'motet', year: '1791', language: 'la' // i18n-ignore
      }
    },
    {
      label: 'libraryKinds.work.more.recording', key: 'ave-verum-schola2024',
      data: {
        workType: 'recording', title: 'Ave verum corpus', piece: '@mozart-ave-verum', performers: ['@schola-katedralna'], year: '2024', duration: '3:05', // i18n-ignore
        tracks: [{ label: 'Sopran', role: 'part' }, { label: 'Alt', role: 'part' }, { label: 'Tenor', role: 'part' }, { label: 'Bas', role: 'part' }, { label: 'Całość', role: 'whole' }] // i18n-ignore
      }
    }
  ]
};

/* -- Zitate ------------------------------------------------------------------------------- */

const QUOTE: LibKind = {
  kind: 'quote',
  label: 'libraryKinds.quote.label',
  plural: 'libraryKinds.quote.plural',
  says: 'libraryKinds.quote.says',
  keyed: true,
  fields: [
    { key: 'text', label: 'libraryKinds.quote.fields.text.label', type: 'text', says: 'libraryKinds.quote.fields.text.says' },
    { key: 'work', label: 'libraryKinds.quote.fields.work.label', type: 'ref', to: ['work'], says: 'libraryKinds.quote.fields.work.says' },
    { key: 'locator', label: 'libraryKinds.quote.fields.locator.label', type: 'line', says: 'libraryKinds.quote.fields.locator.says', hint: 'libraryKinds.quote.fields.locator.hint' },
    { key: 'language', label: 'libraryKinds.quote.fields.language.label', type: 'line', says: 'libraryKinds.quote.fields.language.says' },
    { key: 'translation', label: 'libraryKinds.quote.fields.translation.label', type: 'text', says: 'libraryKinds.quote.fields.translation.says' },
    /* 2026-12-31 — for the footnote (`cite/cite.ts`): whose translation, and from where it was taken while the original was not seen. */
    { key: 'ownTranslation', label: 'libraryKinds.quote.fields.ownTranslation.label', type: 'select', options: [{ value: 'yes', label: 'common.yes' }], says: 'libraryKinds.quote.fields.ownTranslation.says', quiet: true },
    { key: 'after', label: 'libraryKinds.quote.fields.after.label', type: 'ref', to: ['work', 'quote'], says: 'libraryKinds.quote.fields.after.says', quiet: true },
    { key: 'afterLocator', label: 'libraryKinds.quote.fields.afterLocator.label', type: 'line', says: 'libraryKinds.quote.fields.afterLocator.says', quiet: true }
  ],
  title: (data) => clip(str(data, 'text').replace(/\s+/g, ' ').trim() || t('libraryKinds.quote.label'), 90),
  sort: (entry, look) => quoteOrder(entry, look).slice(0, 64),
  example: {
    key: 'ratzinger2007-1',
    data: {
      text: 'Modlitwa jest rozmową z Bogiem, w której człowiek staje się sobą.', // i18n-ignore
      work: '@ratzinger2007', locator: 's. 168'
    }
  }
};

/**
 * 2026-10-22 — WIE ZITATE STEHEN: nach dem Werk, dann nach der Stelle — in der
 * Schrift nach dem Kanon („Dz 1,8" vor „Dz 1,14", „Rdz" vor „Mt"), sonst mit
 * Zahlen als Zahlen („s. 9" vor „s. 10").
 */
export function quoteOrder(entry: LibEntry, look: Lookup): string {
  const work = look.get(ids(entry.data, 'work')[0] ?? '');
  /* 2026-10-24 — nach der Regel des Werks (`locations.ts`): Seiten, Verse, Nummern, Quaestionen, Propositionen. */
  return `${work === undefined ? '~' : WORK.sort(work, look).slice(0, 36)}|${workLocatorKey(str(entry.data, 'locator'), work?.data)}`;
}

/* -- Eigene Texte ------------------------------------------------------------------------- */

/** 2026-10-23 — der Name des Rodzaj tekstu eines Textes (leer: ein einfacher Text). */
export function textTypeName(data: EntryData, look: Lookup): string {
  const type = look.get(ids(data, 'textType')[0] ?? '');
  return type !== undefined && type.kind === 'texttype' ? str(type.data, 'name').trim() : '';
}

export const TEXT_STATUS = [
  { value: 'idea', label: 'libraryKinds.textStatus.idea' },
  { value: 'draft', label: 'libraryKinds.textStatus.draft' },
  { value: 'revision', label: 'libraryKinds.textStatus.revision' },
  { value: 'final', label: 'libraryKinds.textStatus.final' }
] as const;

/*
 * 2026-10-21 — DER PLAN EINES TEXTES: die Hauptgedanken der Reihe nach, unter
 * ihnen Zitate, Beispiele, Fragen, Anwendungen. Jeder Punkt hat eine feste
 * Kennung — ein Wygłoszenie sagt über sie, was gesagt wurde und was nicht.
 * Der Punkt selbst ist Zapis: `[@klucz, s. 12]` wird zur Fussnote, ein
 * `![@cytat]` allein ist ein Zitat aus der Bibliothek.
 */
export const POINT_KINDS = [
  { value: 'thought', label: 'libraryKinds.pointKinds.thought' },
  { value: 'quote', label: 'libraryKinds.pointKinds.quote' },
  { value: 'example', label: 'libraryKinds.pointKinds.example' },
  { value: 'question', label: 'libraryKinds.pointKinds.question' },
  { value: 'application', label: 'libraryKinds.pointKinds.application' }
] as const;

const PLAN_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.planItem.id.label', type: 'line', says: 'libraryKinds.planItem.id.says' },
  { key: 'text', label: 'libraryKinds.planItem.text.label', type: 'markup', says: 'libraryKinds.planItem.text.says' },
  { key: 'depth', label: 'libraryKinds.planItem.depth.label', type: 'number', says: 'libraryKinds.planItem.depth.says' },
  { key: 'kind', label: 'libraryKinds.planItem.kind.label', type: 'select', options: POINT_KINDS, get says() { return t('libraryKinds.planItem.kind.says', { list: POINT_KINDS.map((k) => `"${k.value}" (${k.label})`).join(', ') }); } },
  /* 2026-12-23 — a label of at most four words (the board at middle zoom); a building block taken in whole, without some of its points, or in another order. */
  { key: 'short', label: 'libraryKinds.planItem.short.label', type: 'line', says: 'libraryKinds.planItem.short.says' },
  { key: 'include', label: 'libraryKinds.planItem.include.label', type: 'ref', to: ['text'], says: 'libraryKinds.planItem.include.says' },
  { key: 'skip', label: 'libraryKinds.planItem.skip.label', type: 'tags', says: 'libraryKinds.planItem.skip.says' },
  { key: 'order', label: 'libraryKinds.planItem.order.label', type: 'tags', says: 'libraryKinds.planItem.order.says' }
];

/*
 * 2026-10-21 — WAS EIN WYGŁOSZENIE ÜBER DEN PLAN SAGT: Punkt für Punkt, ob er
 * gesagt, nur gestreift oder ausgelassen wurde (mit der Stelle im Nagranie),
 * und was dazukam, das nicht im Plan stand.
 */
export const COVERAGE_STATES = [
  { value: 'said', label: 'libraryKinds.coverageStates.said' },
  { value: 'short', label: 'libraryKinds.coverageStates.short' },
  { value: 'skipped', label: 'libraryKinds.coverageStates.skipped' }
] as const;

const COVERAGE_ITEM: readonly LibField[] = [
  { key: 'point', label: 'libraryKinds.coverageItem.point.label', type: 'line', says: 'libraryKinds.coverageItem.point.says' },
  { key: 'state', label: 'libraryKinds.coverageItem.state.label', type: 'select', options: COVERAGE_STATES, says: 'libraryKinds.coverageItem.state.says' },
  { key: 'at', label: 'libraryKinds.coverageItem.at.label', type: 'line', says: 'libraryKinds.coverageItem.at.says' },
  { key: 'note', label: 'libraryKinds.coverageItem.note.label', type: 'text', says: 'libraryKinds.coverageItem.note.says' }
];

/*
 * 0134 — EINE LEKCJA IN EINER KLASSE ist ein Wygłoszenie des Textes (der Lekcja aus dem Programm):
 * mit der Klasse, ihrem Stand — geplant, gehalten, teilweise, nicht gehalten — und dem Zadanie für
 * die Klasse. Ohne Klasse ist es ein gewöhnliches Wygłoszenie (ein Kazanie), und der Stand fehlt.
 */
export const LESSON_STATES = [
  { value: 'planned', label: 'libraryKinds.lessonStates.planned' },
  { value: 'done', label: 'libraryKinds.lessonStates.done' },
  { value: 'partial', label: 'libraryKinds.lessonStates.partial' },
  { value: 'skipped', label: 'libraryKinds.lessonStates.skipped' }
] as const;

const CLASS_ITEM: readonly LibField[] = [
  { key: 'area', label: 'libraryKinds.classItem.area.label', type: 'line', says: 'libraryKinds.classItem.area.says' }
];

const ADDED_ITEM: readonly LibField[] = [
  { key: 'text', label: 'libraryKinds.addedItem.text.label', type: 'markup', says: 'libraryKinds.addedItem.text.says' },
  { key: 'at', label: 'libraryKinds.addedItem.at.label', type: 'line', says: 'libraryKinds.addedItem.at.says' },
  { key: 'after', label: 'libraryKinds.addedItem.after.label', type: 'line', says: 'libraryKinds.addedItem.after.says' }
];

/*
 * 2026-12-20 — EIN KAZANIE ist ein Text mit einem Wygłoszenie (`scriptorium/sermons/`): der Text trägt, was für es gilt (Tags,
 * Tag des Kirchenjahrs, Konspekt, Materialien, Parallelen), das Wygłoszenie, was an diesem einen Mal hängt (Nagranie, Zapis,
 * Berichtigungen). Wer nur ein Nagranie hat, braucht keinen Text davor: Plan und Treść dürfen leer bleiben.
 */
export const SERMON_KINDS = [
  { value: 'sunday', label: 'libraryKinds.sermonKinds.sunday' },
  { value: 'weekday', label: 'libraryKinds.sermonKinds.weekday' },
  { value: 'feast', label: 'libraryKinds.sermonKinds.feast' },
  { value: 'retreat', label: 'libraryKinds.sermonKinds.retreat' },
  { value: 'roraty', label: 'libraryKinds.sermonKinds.roraty' },
  { value: 'lent', label: 'libraryKinds.sermonKinds.lent' },
  { value: 'funeral', label: 'libraryKinds.sermonKinds.funeral' },
  { value: 'wedding', label: 'libraryKinds.sermonKinds.wedding' },
  { value: 'baptism', label: 'libraryKinds.sermonKinds.baptism' },
  { value: 'jubilee', label: 'libraryKinds.sermonKinds.jubilee' },
  { value: 'conference', label: 'libraryKinds.sermonKinds.conference' },
  /* 2026-12-23 — the rest of an author's archive: one archive, the same filters. */
  { value: 'article', label: 'libraryKinds.sermonKinds.article' },
  { value: 'devotion', label: 'libraryKinds.sermonKinds.devotion' },
  { value: 'meditation', label: 'libraryKinds.sermonKinds.meditation' },
  { value: 'catechesis', label: 'libraryKinds.sermonKinds.catechesis' },
  { value: 'interview', label: 'libraryKinds.sermonKinds.interview' },
  { value: 'booklet', label: 'libraryKinds.sermonKinds.booklet' },
  { value: 'other', label: 'libraryKinds.sermonKinds.other' }
] as const;

export const AUDIENCES = [
  { value: 'children', label: 'libraryKinds.audiences.children' },
  { value: 'youth', label: 'libraryKinds.audiences.youth' },
  { value: 'adults', label: 'libraryKinds.audiences.adults' },
  { value: 'elderly', label: 'libraryKinds.audiences.elderly' },
  { value: 'men', label: 'libraryKinds.audiences.men' },
  { value: 'women', label: 'libraryKinds.audiences.women' }
] as const;

export const LIT_CYCLES = [
  { value: 'A', label: 'libraryKinds.litCycles.A' },
  { value: 'B', label: 'libraryKinds.litCycles.B' },
  { value: 'C', label: 'libraryKinds.litCycles.C' },
  { value: 'I', label: 'libraryKinds.litCycles.I' },
  { value: 'II', label: 'libraryKinds.litCycles.II' }
] as const;

export const MATERIAL_KINDS = [
  { value: 'link', label: 'libraryKinds.materialKinds.link' },
  { value: 'file', label: 'libraryKinds.materialKinds.file' },
  { value: 'source', label: 'libraryKinds.materialKinds.source' },
  { value: 'text', label: 'libraryKinds.materialKinds.text' },
  { value: 'picture', label: 'libraryKinds.materialKinds.picture' },
  { value: 'handout', label: 'libraryKinds.materialKinds.handout' },
  /* 2026-12-27 — an hour of a certain day from Liturgia (`url`: its address), in a songbook or an evening. */
  { value: 'hour', label: 'libraryKinds.materialKinds.hour' }
] as const;

export const PARALLEL_KINDS = [
  { value: 'audience', label: 'libraryKinds.parallelKinds.audience' },
  { value: 'same-day', label: 'libraryKinds.parallelKinds.same-day' },
  { value: 'reading', label: 'libraryKinds.parallelKinds.reading' },
  { value: 'earlier', label: 'libraryKinds.parallelKinds.earlier' },
  { value: 'later', label: 'libraryKinds.parallelKinds.later' },
  { value: 'related', label: 'libraryKinds.parallelKinds.related' },
  /* 2026-12-23 — this text is the basis of that one / was made from that one; the same text in another language. */
  { value: 'basis', label: 'libraryKinds.parallelKinds.basis' },
  { value: 'derived', label: 'libraryKinds.parallelKinds.derived' },
  { value: 'translation', label: 'libraryKinds.parallelKinds.translation' }
] as const;

export const CORRECTION_KINDS = [
  { value: 'error', label: 'libraryKinds.correctionKinds.error' },
  { value: 'imprecise', label: 'libraryKinds.correctionKinds.imprecise' },
  { value: 'slip', label: 'libraryKinds.correctionKinds.slip' },
  { value: 'update', label: 'libraryKinds.correctionKinds.update' },
  /* 2026-12-26 — not a mistake: words easily taken out of their context (`scriptorium/sermons/context.ts`) */
  { value: 'context', label: 'libraryKinds.correctionKinds.context' }
] as const;

/** 2026-12-26 — why something of a recording is not heard. */
export const GAP_KINDS = [
  { value: 'muted', label: 'libraryKinds.gapKinds.muted' },
  { value: 'left-out', label: 'libraryKinds.gapKinds.leftOut' }
] as const;

export const TERM_KINDS = [
  { value: 'term', label: 'libraryKinds.termKinds.term' },
  { value: 'character', label: 'libraryKinds.termKinds.character' },
  { value: 'symbol', label: 'libraryKinds.termKinds.symbol' },
  { value: 'story', label: 'libraryKinds.termKinds.story' }
] as const;

const YES_NO = [
  { value: 'yes', label: 'libraryKinds.yesNo.yes' },
  { value: 'no', label: 'libraryKinds.yesNo.no' }
] as const;

/* -- 2026-12-23: the author's whole archive (SCRIPTORIUM.md "The whole archive") ------------------------------------------------ */

/** What a material is FOR the day it hangs on (a node's companions: „Na ten dzień"). Free words are kept. */
export const COMPANION_ROLES = [
  { value: 'meditation', label: 'libraryKinds.companionRoles.meditation' },
  { value: 'card', label: 'libraryKinds.companionRoles.card' },
  { value: 'picture', label: 'libraryKinds.companionRoles.picture' },
  { value: 'youth', label: 'libraryKinds.companionRoles.youth' },
  { value: 'article', label: 'libraryKinds.companionRoles.article' },
  { value: 'leaflet', label: 'libraryKinds.companionRoles.leaflet' },
  { value: 'original', label: 'libraryKinds.companionRoles.original' },
  { value: 'draft', label: 'libraryKinds.companionRoles.draft' },
  /* 2026-12-25 — the music of a work: `{ "role": "music", "ref": "@nr-7" }` (a piece, a score, a recording in the Library). */
  { value: 'music', label: 'libraryKinds.companionRoles.music' }
] as const;

/** Whose text it is: own, own reworking of another's text (with `source`), another's text kept for reference (never published). */
export const TEXT_ORIGINS = [
  { value: 'own', label: 'libraryKinds.textOrigins.own' },
  { value: 'adapted', label: 'libraryKinds.textOrigins.adapted' },
  { value: 'quoted', label: 'libraryKinds.textOrigins.quoted' }
] as const;

/** A literary character the author invented / a literary story (shown to readers as one line, `fictionNote`). */
export const FICTION_KINDS = [
  { value: 'character', label: 'libraryKinds.fictionKinds.character' },
  { value: 'story', label: 'libraryKinds.fictionKinds.story' }
] as const;

/** A text that is a building block: how I always explain something; sermons include it (`include` on a plan point). */
export const TEXT_USES = [
  { value: 'block', label: 'libraryKinds.textUses.block' }
] as const;

/** The links of a board (the scene of a sermon). */
export const BOARD_LINK_KINDS = [
  { value: 'returns', label: 'libraryKinds.boardLinks.returns' },
  { value: 'leads', label: 'libraryKinds.boardLinks.leads' },
  { value: 'contrasts', label: 'libraryKinds.boardLinks.contrasts' },
  { value: 'answers', label: 'libraryKinds.boardLinks.answers' },
  { value: 'illustrates', label: 'libraryKinds.boardLinks.illustrates' }
] as const;

/** The notes of the layer „Do poprawki" (to improve) — working notes, private unless `public`. */
export const IMPROVE_KINDS = [
  { value: 'unsaid', label: 'libraryKinds.improveKinds.unsaid' },
  { value: 'unclear', label: 'libraryKinds.improveKinds.unclear' },
  { value: 'add', label: 'libraryKinds.improveKinds.add' },
  { value: 'image', label: 'libraryKinds.improveKinds.image' },
  { value: 'order', label: 'libraryKinds.improveKinds.order' },
  { value: 'slip', label: 'libraryKinds.improveKinds.slip' }
] as const;

export const IMPROVE_STATES = [
  { value: 'open', label: 'libraryKinds.improveStates.open' },
  { value: 'done', label: 'libraryKinds.improveStates.done' },
  { value: 'dropped', label: 'libraryKinds.improveStates.dropped' }
] as const;

/** What the author was at a place of service. Free words are kept. */
export const STATION_ROLES = [
  { value: 'deacon', label: 'libraryKinds.stationRoles.deacon' },
  { value: 'vicar', label: 'libraryKinds.stationRoles.vicar' },
  { value: 'pastor', label: 'libraryKinds.stationRoles.pastor' },
  { value: 'chaplain', label: 'libraryKinds.stationRoles.chaplain' },
  { value: 'student', label: 'libraryKinds.stationRoles.student' },
  { value: 'other', label: 'libraryKinds.stationRoles.other' }
] as const;

/** `{ "x": 0.3, "y": 0.6 }` — numbers are kept as given (the check says when they lie outside 0–1). */
export function readPoint(value: unknown, warn: (line: string) => void, where: string): { x: number; y: number } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) { warn(t('libraryKinds.read.notPoint', { where })); return null; }
  const o = value as Record<string, unknown>;
  const x = typeof o.x === 'number' ? o.x : Number(o.x);
  const y = typeof o.y === 'number' ? o.y : Number(o.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) { warn(t('libraryKinds.read.notPoint', { where })); return null; }
  return { x, y };
}

/** `{ "<thing id>": { "x", "y" } }` — where the author put cards of a board by hand. */
export function readPins(value: unknown, warn: (line: string) => void, where: string): Record<string, { x: number; y: number }> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) { warn(t('libraryKinds.read.notPins', { where })); return null; }
  const out: Record<string, { x: number; y: number }> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    const p = readPoint(raw, warn, `${where} · ${id}`);
    if (p !== null) out[id] = p;
  }
  return out;
}

/** The ONE designed picture of a series (or of a day, or of one text): no meaning, no parts — only how it is shown. */
export const PICTURE_ITEM: readonly LibField[] = [
  { key: 'file', label: 'libraryKinds.pictureItem.file.label', type: 'media', says: 'libraryKinds.pictureItem.file.says' },
  { key: 'package', label: 'libraryKinds.pictureItem.package.label', type: 'line', says: 'libraryKinds.pictureItem.package.says' },
  { key: 'alt', label: 'libraryKinds.pictureItem.alt.label', type: 'line', says: 'libraryKinds.pictureItem.alt.says' },
  { key: 'caption', label: 'libraryKinds.pictureItem.caption.label', type: 'line', says: 'libraryKinds.pictureItem.caption.says' },
  { key: 'credit', label: 'libraryKinds.pictureItem.credit.label', type: 'line', says: 'libraryKinds.pictureItem.credit.says' },
  { key: 'focus', label: 'libraryKinds.pictureItem.focus.label', type: 'json', read: readPoint, says: 'libraryKinds.pictureItem.focus.says' },
  { key: 'accent', label: 'libraryKinds.pictureItem.accent.label', type: 'line', says: 'libraryKinds.pictureItem.accent.says' }
];

const BOARD_GROUP_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'title', label: 'libraryKinds.boardGroup.title.label', type: 'line', says: 'libraryKinds.boardGroup.title.says' },
  { key: 'points', label: 'libraryKinds.boardGroup.points.label', type: 'tags', says: 'libraryKinds.boardGroup.points.says' }
];

const BOARD_LINK_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'from', label: 'libraryKinds.boardLink.from.label', type: 'line', says: 'libraryKinds.boardLink.from.says' },
  { key: 'to', label: 'libraryKinds.boardLink.to.label', type: 'line', says: 'libraryKinds.boardLink.to.says' },
  { key: 'kind', label: 'libraryKinds.boardLink.kind.label', type: 'select', options: BOARD_LINK_KINDS, says: 'libraryKinds.boardLink.kind.says' }
];

const BOARD_WAY_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'name', label: 'libraryKinds.boardWay.name.label', type: 'line', says: 'libraryKinds.boardWay.name.says' },
  { key: 'points', label: 'libraryKinds.boardWay.points.label', type: 'tags', says: 'libraryKinds.boardWay.points.says' }
];

/** The board of a sermon: what the author says about the scene generated from the plan (never a copied scene). */
const BOARD_ITEM: readonly LibField[] = [
  { key: 'core', label: 'libraryKinds.board.core.label', type: 'line', says: 'libraryKinds.board.core.says' },
  { key: 'groups', label: 'libraryKinds.board.groups.label', type: 'items', item: BOARD_GROUP_ITEM, says: 'libraryKinds.board.groups.says' },
  { key: 'links', label: 'libraryKinds.board.links.label', type: 'items', item: BOARD_LINK_ITEM, says: 'libraryKinds.board.links.says' },
  { key: 'pins', label: 'libraryKinds.board.pins.label', type: 'json', read: readPins, says: 'libraryKinds.board.pins.says' },
  { key: 'ways', label: 'libraryKinds.board.ways.label', type: 'items', item: BOARD_WAY_ITEM, says: 'libraryKinds.board.ways.says' }
];

const IMPROVE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'kind', label: 'libraryKinds.improveItem.kind.label', type: 'select', options: IMPROVE_KINDS, says: 'libraryKinds.improveItem.kind.says' },
  { key: 'point', label: 'libraryKinds.improveItem.point.label', type: 'line', says: 'libraryKinds.improveItem.point.says' },
  { key: 'after', label: 'libraryKinds.improveItem.after.label', type: 'line', says: 'libraryKinds.improveItem.after.says' },
  { key: 'text', label: 'libraryKinds.improveItem.text.label', type: 'markup', says: 'libraryKinds.improveItem.text.says' },
  { key: 'sentence', label: 'libraryKinds.improveItem.sentence.label', type: 'markup', says: 'libraryKinds.improveItem.sentence.says' },
  { key: 'delivery', label: 'libraryKinds.improveItem.delivery.label', type: 'ref', to: ['delivery'], says: 'libraryKinds.improveItem.delivery.says' },
  { key: 'at', label: 'libraryKinds.improveItem.at.label', type: 'line', says: 'libraryKinds.improveItem.at.says' },
  { key: 'state', label: 'libraryKinds.improveItem.state.label', type: 'select', options: IMPROVE_STATES, says: 'libraryKinds.improveItem.state.says' },
  { key: 'public', label: 'libraryKinds.improveItem.public.label', type: 'select', options: YES_NO, says: 'libraryKinds.improveItem.public.says' },
  { key: 'proposed', label: 'libraryKinds.sermonItem.proposed.label', type: 'select', options: YES_NO, says: 'libraryKinds.sermonItem.proposed.says' }
];

const STRAND_ITEM: readonly LibField[] = [
  { key: 'key', label: 'libraryKinds.strandItem.key.label', type: 'line', says: 'libraryKinds.strandItem.key.says' },
  { key: 'name', label: 'libraryKinds.strandItem.name.label', type: 'line', says: 'libraryKinds.strandItem.name.says' },
  { key: 'description', label: 'libraryKinds.strandItem.description.label', type: 'text', says: 'libraryKinds.strandItem.description.says' }
];

const PROPOSED = { key: 'proposed', label: 'libraryKinds.sermonItem.proposed.label', type: 'select', options: YES_NO, says: 'libraryKinds.sermonItem.proposed.says' } as const satisfies LibField;

const MATERIAL_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'kind', label: 'libraryKinds.materialItem.kind.label', type: 'select', options: MATERIAL_KINDS, says: 'libraryKinds.materialItem.kind.says' },
  { key: 'label', label: 'libraryKinds.materialItem.label.label', type: 'line', says: 'libraryKinds.materialItem.label.says' },
  { key: 'url', label: 'libraryKinds.materialItem.url.label', type: 'url', says: 'libraryKinds.materialItem.url.says' },
  { key: 'ref', label: 'libraryKinds.materialItem.ref.label', type: 'ref', says: 'libraryKinds.materialItem.ref.says' },
  { key: 'locator', label: 'libraryKinds.sourceItem.locator.label', type: 'line', says: 'libraryKinds.materialItem.locator.says' },
  { key: 'file', label: 'libraryKinds.materialItem.file.label', type: 'media', says: 'libraryKinds.materialItem.file.says' },
  { key: 'note', label: 'libraryKinds.materialItem.note.label', type: 'markup', says: 'libraryKinds.materialItem.note.says' },
  /* 2026-12-23 — what it is for the day (companions), and the file's path in an import package until the file is there. */
  { key: 'role', label: 'libraryKinds.materialItem.role.label', type: 'select', options: COMPANION_ROLES, says: 'libraryKinds.materialItem.role.says' },
  { key: 'package', label: 'libraryKinds.materialItem.package.label', type: 'line', says: 'libraryKinds.materialItem.package.says' },
  PROPOSED
];

const PARALLEL_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'ref', label: 'libraryKinds.parallelItem.ref.label', type: 'ref', to: ['text'], says: 'libraryKinds.parallelItem.ref.says' },
  { key: 'relation', label: 'libraryKinds.parallelItem.relation.label', type: 'select', options: PARALLEL_KINDS, says: 'libraryKinds.parallelItem.relation.says' },
  { key: 'note', label: 'libraryKinds.parallelItem.note.label', type: 'line', says: 'libraryKinds.parallelItem.note.says' },
  PROPOSED
];

const TERM_ITEM: readonly LibField[] = [
  { key: 'term', label: 'libraryKinds.termItem.term.label', type: 'line', says: 'libraryKinds.termItem.term.says' },
  { key: 'kind', label: 'libraryKinds.termItem.kind.label', type: 'select', options: TERM_KINDS, says: 'libraryKinds.termItem.kind.says' },
  { key: 'says', label: 'libraryKinds.termItem.says.label', type: 'markup', says: 'libraryKinds.termItem.says.says' }
];

const RECORDING_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'label', label: 'libraryKinds.recordingItem.label.label', type: 'line', says: 'libraryKinds.recordingItem.label.says' },
  { key: 'file', label: 'libraryKinds.recordingItem.file.label', type: 'media', says: 'libraryKinds.recordingItem.file.says' },
  /* 2026-12-23 — the timed transcript (WebVTT) beside the recording; paths in an import package until the files are there. */
  { key: 'vtt', label: 'libraryKinds.recordingItem.vtt.label', type: 'media', says: 'libraryKinds.recordingItem.vtt.says' },
  /* 2026-12-26 — this file is a silenced copy (`sermons/recording/facts.ts`); where, says the delivery's `gaps`. */
  { key: 'silenced', label: 'libraryKinds.recordingItem.silenced.label', type: 'select', options: YES_NO, says: 'libraryKinds.recordingItem.silenced.says' },
  { key: 'package', label: 'libraryKinds.recordingItem.package.label', type: 'line', says: 'libraryKinds.recordingItem.package.says' },
  { key: 'vttPackage', label: 'libraryKinds.recordingItem.vttPackage.label', type: 'line', says: 'libraryKinds.recordingItem.vttPackage.says' }
];

/** 2026-12-26 — a place where the recording is muted or something was left out: where, how long, why. Public, always. */
const GAP_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'at', label: 'libraryKinds.gapItem.at.label', type: 'line', says: 'libraryKinds.gapItem.at.says' },
  { key: 'length', label: 'libraryKinds.gapItem.length.label', type: 'line', says: 'libraryKinds.gapItem.length.says' },
  { key: 'kind', label: 'libraryKinds.gapItem.kind.label', type: 'select', options: GAP_KINDS, says: 'libraryKinds.gapItem.kind.says' },
  { key: 'reason', label: 'libraryKinds.gapItem.reason.label', type: 'line', says: 'libraryKinds.gapItem.reason.says' }
];

const CORRECTION_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'at', label: 'libraryKinds.correctionItem.at.label', type: 'line', says: 'libraryKinds.correctionItem.at.says' },
  { key: 'quote', label: 'libraryKinds.correctionItem.quote.label', type: 'line', says: 'libraryKinds.correctionItem.quote.says' },
  { key: 'was', label: 'libraryKinds.correctionItem.was.label', type: 'line', says: 'libraryKinds.correctionItem.was.says' },
  { key: 'right', label: 'libraryKinds.correctionItem.right.label', type: 'markup', says: 'libraryKinds.correctionItem.right.says' },
  { key: 'kind', label: 'libraryKinds.correctionItem.kind.label', type: 'select', options: CORRECTION_KINDS, says: 'libraryKinds.correctionItem.kind.says' },
  PROPOSED
];

/**
 * 2026-12-25 — AN OPEN POINT (project, node, text, delivery): a stable id (an import recognises it), the moment in the recording
 * ("listen here"), my answer, and "hold" — keep this text or delivery from the public until it is settled (`scriptorium/openPoints.ts`).
 * An import may add points; it never answers, reopens or removes one I have answered. Never public.
 */
export const QUESTION_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.questionItem.id.label', type: 'line', says: 'libraryKinds.questionItem.id.says' },
  { key: 'text', label: 'libraryKinds.questionItem.text.label', type: 'text', says: 'libraryKinds.questionItem.text.says' },
  { key: 'at', label: 'libraryKinds.questionItem.at.label', type: 'line', says: 'libraryKinds.questionItem.at.says', hint: 'libraryKinds.questionItem.at.hint' },
  /* 2026-12-27 — words that were misheard: the place in seconds, what the transcript says, what was probably said. */
  { key: 'from', label: 'libraryKinds.questionItem.from.label', type: 'number', says: 'libraryKinds.questionItem.from.says' },
  { key: 'to', label: 'libraryKinds.questionItem.to.label', type: 'number', says: 'libraryKinds.questionItem.to.says' },
  { key: 'heard', label: 'libraryKinds.questionItem.heard.label', type: 'line', says: 'libraryKinds.questionItem.heard.says' },
  { key: 'likely', label: 'libraryKinds.questionItem.likely.label', type: 'line', says: 'libraryKinds.questionItem.likely.says' },
  { key: 'answer', label: 'libraryKinds.questionItem.answer.label', type: 'text', says: 'libraryKinds.questionItem.answer.says' },
  { key: 'hold', label: 'libraryKinds.questionItem.hold.label', type: 'select', options: YES_NO, says: 'libraryKinds.questionItem.hold.says' },
  { key: 'done', label: 'libraryKinds.questionItem.done.label', type: 'select', options: YES_NO, says: 'libraryKinds.questionItem.done.says' }
];

/* -- 2026-12-27: boards, issues and passages (documentation/SCRIPTORIUM.md "Boards and passages") ---------------------------------- */

/** What an import says anew over an accepted item: the accepted one stays here until the author decides (never written by a file). */
const BEFORE = { key: 'before', label: 'libraryKinds.sermonItem.before.label', type: 'json', says: 'libraryKinds.sermonItem.before.says', read: () => null, old: true } as const satisfies LibField;
const MAIN_SIDE = [{ value: 'main', label: 'libraryKinds.mainSide.main' }, { value: 'side', label: 'libraryKinds.mainSide.side' }] as const;
const TEXT_BOARD_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'board', label: 'libraryKinds.textBoard.board.label', type: 'ref', to: [], says: 'libraryKinds.textBoard.board.says' },
  { key: 'role', label: 'libraryKinds.textBoard.role.label', type: 'select', options: MAIN_SIDE, says: 'libraryKinds.textBoard.role.says' },
  PROPOSED, BEFORE
];
const TEXT_ISSUE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.sermonItem.id.says' },
  { key: 'issue', label: 'libraryKinds.textIssue.issue.label', type: 'ref', to: [], says: 'libraryKinds.textIssue.issue.says' },
  { key: 'role', label: 'libraryKinds.textIssue.role.label', type: 'select', options: MAIN_SIDE, says: 'libraryKinds.textIssue.role.says' },
  PROPOSED, BEFORE
];
/** What a passage does; several at once are normal. */
export const SPOKEN_KINDS = [
  { value: 'explanation', label: 'libraryKinds.spokenKinds.explanation' },
  { value: 'example', label: 'libraryKinds.spokenKinds.example' },
  { value: 'witness', label: 'libraryKinds.spokenKinds.witness' },
  { value: 'question', label: 'libraryKinds.spokenKinds.question' },
  { value: 'thesis', label: 'libraryKinds.spokenKinds.thesis' },
  { value: 'story', label: 'libraryKinds.spokenKinds.story' },
  { value: 'appeal', label: 'libraryKinds.spokenKinds.appeal' },
  { value: 'attention', label: 'libraryKinds.spokenKinds.attention' }
] as const;
const CORE_SUPPORT = [{ value: 'core', label: 'libraryKinds.coreSupport.core' }, { value: 'support', label: 'libraryKinds.coreSupport.support' }] as const;
/** From when to when something is said, and of what (`sermons/passages/passages.ts` reads it). */
const SPOKEN_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.sermonItem.id.label', type: 'line', says: 'libraryKinds.spoken.id.says' },
  { key: 'from', label: 'libraryKinds.spoken.from.label', type: 'number', says: 'libraryKinds.spoken.from.says' },
  { key: 'to', label: 'libraryKinds.spoken.to.label', type: 'number', says: 'libraryKinds.spoken.to.says' },
  { key: 'quote', label: 'libraryKinds.spoken.quote.label', type: 'line', says: 'libraryKinds.spoken.quote.says' },
  { key: 'on', label: 'libraryKinds.spoken.on.label', type: 'items', says: 'libraryKinds.spoken.on.says', item: [
    { key: 'board', label: 'libraryKinds.textBoard.board.label', type: 'ref', to: [], says: 'libraryKinds.textBoard.board.says' },
    { key: 'item', label: 'libraryKinds.spoken.item.label', type: 'line', says: 'libraryKinds.spoken.item.says' }
  ] },
  { key: 'kinds', label: 'libraryKinds.spoken.kinds.label', type: 'tags', options: SPOKEN_KINDS, says: 'libraryKinds.spoken.kinds.says' },
  { key: 'issues', label: 'libraryKinds.spoken.issues.label', type: 'items', says: 'libraryKinds.spoken.issues.says', item: [
    { key: 'issue', label: 'libraryKinds.textIssue.issue.label', type: 'ref', to: [], says: 'libraryKinds.textIssue.issue.says' },
    { key: 'role', label: 'libraryKinds.spoken.issueRole.label', type: 'select', options: CORE_SUPPORT, says: 'libraryKinds.spoken.issueRole.says' }
  ] },
  { key: 'needs', label: 'libraryKinds.spoken.needs.label', type: 'tags', says: 'libraryKinds.spoken.needs.says' },
  { key: 'own', label: 'libraryKinds.spoken.own.label', type: 'line', says: 'libraryKinds.spoken.own.says' },
  { key: 'links', label: 'libraryKinds.spoken.links.label', type: 'items', says: 'libraryKinds.spoken.links.says', item: [
    { key: 'board', label: 'libraryKinds.textBoard.board.label', type: 'ref', to: [], says: 'libraryKinds.textBoard.board.says' },
    { key: 'link', label: 'libraryKinds.spoken.link.label', type: 'line', says: 'libraryKinds.spoken.link.says' }
  ] },
  { key: 'back', label: 'libraryKinds.spoken.back.label', type: 'items', says: 'libraryKinds.spoken.back.says', item: [
    { key: 'board', label: 'libraryKinds.textBoard.board.label', type: 'ref', to: [], says: 'libraryKinds.textBoard.board.says' },
    { key: 'item', label: 'libraryKinds.spoken.item.label', type: 'line', says: 'libraryKinds.spoken.item.says' }
  ] },
  { key: 'hide', label: 'libraryKinds.spoken.hide.label', type: 'items', says: 'libraryKinds.spoken.hide.says', item: [
    { key: 'board', label: 'libraryKinds.textBoard.board.label', type: 'ref', to: [], says: 'libraryKinds.textBoard.board.says' },
    { key: 'item', label: 'libraryKinds.spoken.item.label', type: 'line', says: 'libraryKinds.spoken.item.says' }
  ] },
  { key: 'caption', label: 'libraryKinds.spoken.caption.label', type: 'line', says: 'libraryKinds.spoken.caption.says' },
  { key: 'doubt', label: 'libraryKinds.spoken.doubt.label', type: 'line', says: 'libraryKinds.spoken.doubt.says' },
  PROPOSED, BEFORE
];

const TEXT: LibKind = {
  kind: 'text',
  label: 'libraryKinds.text.label',
  plural: 'libraryKinds.text.plural',
  says: 'libraryKinds.text.says',
  keyed: true,
  fields: [
    /* 2026-10-23 — der Rodzaj gehört dem Besitzer (ein Eintrag „Rodzaj tekstu" mit eigenen Feldern); ohne ihn ist es ein einfacher Text. */
    { key: 'textType', label: 'libraryKinds.text.fields.textType.label', type: 'ref', to: ['texttype'], says: 'libraryKinds.text.fields.textType.says' },
    { key: 'title', label: 'libraryKinds.text.fields.title.label', type: 'line', says: 'libraryKinds.text.fields.title.says' },
    { key: 'subtitle', label: 'libraryKinds.text.fields.subtitle.label', type: 'line', says: 'libraryKinds.text.fields.subtitle.says' },
    { key: 'project', label: 'libraryKinds.text.fields.project.label', type: 'ref', to: ['project'], says: 'libraryKinds.text.fields.project.says' },
    { key: 'status', label: 'libraryKinds.text.fields.status.label', type: 'select', options: TEXT_STATUS, get says() { return t('libraryKinds.text.fields.status.says', { list: TEXT_STATUS.map((s) => `"${s.value}"`).join(', ') }); } },
    { key: 'date', label: 'libraryKinds.text.fields.date.label', type: 'date', says: 'libraryKinds.text.fields.date.says' },
    { key: 'occasion', label: 'libraryKinds.text.fields.occasion.label', type: 'line', says: 'libraryKinds.text.fields.occasion.says', hint: 'libraryKinds.text.fields.occasion.hint' },
    { key: 'place', label: 'libraryKinds.text.fields.place.label', type: 'line', says: 'libraryKinds.text.fields.place.says' },
    { key: 'readings', label: 'libraryKinds.text.fields.readings.label', type: 'line', says: 'libraryKinds.text.fields.readings.says', hint: 'libraryKinds.text.fields.readings.hint' },
    { key: 'summary', label: 'libraryKinds.text.fields.summary.label', type: 'text', says: 'libraryKinds.text.fields.summary.says' },
    {
      key: 'plan', label: 'libraryKinds.text.fields.plan.label', type: 'items', item: PLAN_ITEM,
      says: 'libraryKinds.text.fields.plan.says'
    },
    { key: 'body', label: 'libraryKinds.text.fields.body.label', type: 'markup', says: 'libraryKinds.text.fields.body.says' },
    { key: 'further', label: 'libraryKinds.text.fields.further.label', type: 'markup', says: 'libraryKinds.text.fields.further.says' },
    { key: 'audio', label: 'libraryKinds.text.fields.audio.label', type: 'url', says: 'libraryKinds.text.fields.audio.says' },
    { key: 'video', label: 'libraryKinds.text.fields.video.label', type: 'url', says: 'libraryKinds.text.fields.video.says' },
    { key: 'targetWords', label: 'libraryKinds.text.fields.targetWords.label', type: 'number', says: 'libraryKinds.text.fields.targetWords.says' },
    /* 2026-12-20 — ein Kazanie: Tags, Tag des Kirchenjahrs, und was danach beschrieben wird. */
    { key: 'kinds', label: 'libraryKinds.text.fields.kinds.label', type: 'tags', options: SERMON_KINDS, says: 'libraryKinds.text.fields.kinds.says' },
    { key: 'audience', label: 'libraryKinds.text.fields.audience.label', type: 'tags', options: AUDIENCES, says: 'libraryKinds.text.fields.audience.says' },
    { key: 'topics', label: 'libraryKinds.text.fields.topics.label', type: 'tags', says: 'libraryKinds.text.fields.topics.says' },
    { key: 'about', label: 'libraryKinds.text.fields.about.label', type: 'refs', to: [], says: 'libraryKinds.text.fields.about.says' },
    { key: 'litDay', label: 'libraryKinds.text.fields.litDay.label', type: 'line', says: 'libraryKinds.text.fields.litDay.says' },
    { key: 'litCycle', label: 'libraryKinds.text.fields.litCycle.label', type: 'select', options: LIT_CYCLES, says: 'libraryKinds.text.fields.litCycle.says' },
    { key: 'konspekt', label: 'libraryKinds.text.fields.konspekt.label', type: 'markup', says: 'libraryKinds.text.fields.konspekt.says' },
    { key: 'materials', label: 'libraryKinds.text.fields.materials.label', type: 'items', item: MATERIAL_ITEM, says: 'libraryKinds.text.fields.materials.says' },
    { key: 'parallels', label: 'libraryKinds.text.fields.parallels.label', type: 'items', item: PARALLEL_ITEM, says: 'libraryKinds.text.fields.parallels.says' },
    /* 2026-12-23 — building blocks, the board and the notes to improve; the archive: origin, fiction, language, picture. */
    { key: 'use', label: 'libraryKinds.text.fields.use.label', type: 'select', options: TEXT_USES, says: 'libraryKinds.text.fields.use.says' },
    { key: 'board', label: 'libraryKinds.text.fields.board.label', type: 'object', item: BOARD_ITEM, says: 'libraryKinds.text.fields.board.says' },
    /* 2026-12-27 — the boards of a base this text walks through, and the questions it answers. */
    { key: 'boards', label: 'libraryKinds.text.fields.boards.label', type: 'items', item: TEXT_BOARD_ITEM, says: 'libraryKinds.text.fields.boards.says' },
    { key: 'issues', label: 'libraryKinds.text.fields.issues.label', type: 'items', item: TEXT_ISSUE_ITEM, says: 'libraryKinds.text.fields.issues.says' },
    { key: 'refused', label: 'libraryKinds.shared.refused.label', type: 'tags', says: 'libraryKinds.shared.refused.says', old: true },
    { key: 'improve', label: 'libraryKinds.text.fields.improve.label', type: 'items', item: IMPROVE_ITEM, says: 'libraryKinds.text.fields.improve.says' },
    { key: 'origin', label: 'libraryKinds.text.fields.origin.label', type: 'select', options: TEXT_ORIGINS, says: 'libraryKinds.text.fields.origin.says' },
    { key: 'source', label: 'libraryKinds.text.fields.source.label', type: 'markup', says: 'libraryKinds.text.fields.source.says' },
    { key: 'fiction', label: 'libraryKinds.text.fields.fiction.label', type: 'select', options: FICTION_KINDS, says: 'libraryKinds.text.fields.fiction.says' },
    { key: 'fictionNote', label: 'libraryKinds.text.fields.fictionNote.label', type: 'line', says: 'libraryKinds.text.fields.fictionNote.says' },
    { key: 'lang', label: 'libraryKinds.text.fields.lang.label', type: 'line', says: 'libraryKinds.text.fields.lang.says' },
    { key: 'picture', label: 'libraryKinds.text.fields.picture.label', type: 'object', item: PICTURE_ITEM, says: 'libraryKinds.text.fields.picture.says' },
    /* 2026-12-25 — open points (never public), and the draft of a new version (`library/finished.ts`). */
    { key: 'questions', label: 'libraryKinds.shared.questions.label', type: 'items', item: QUESTION_ITEM, says: 'libraryKinds.shared.questions.says' },
    { key: 'revises', label: 'libraryKinds.shared.revises.label', type: 'ref', to: ['text'], says: 'libraryKinds.shared.revises.says' }
  ],
  title: (data) => str(data, 'title').trim() || t('libraryKinds.untitled'),
  sort: (entry) => (str(entry.data, 'date') || '0000-00-00') + ' ' + str(entry.data, 'title').toLowerCase().slice(0, 50),
  example: {
    key: 'kazanie-chleb',
    data: {
      textType: '@kazanie-maryjne', title: 'Chleb, który daje życie', date: '2026-08-02', occasion: 'XVIII Niedziela zwykła', // i18n-ignore
      readings: 'Wj 16,2-4.12-15; Ef 4,17.20-24; J 6,24-35', status: 'final',
      summary: 'O głodzie, którego nie nasyci chleb.', // i18n-ignore
      plan: [
        { id: 'p1', text: 'Głód, którego nie nasyci chleb', depth: 0 }, // i18n-ignore
        { id: 'p2', text: 'Prośba o chleb sięga dalej niż pokarm [@ratzinger2007, s. 183]', depth: 1, kind: 'quote' }, // i18n-ignore
        { id: 'p3', text: '![@ratzinger2007-1]', depth: 1, kind: 'quote' }, // i18n-ignore
        { id: 'p4', text: 'Chleb dzielony przy stole w domu', depth: 1, kind: 'example' }, // i18n-ignore
        { id: 'p5', text: 'Gdzie w tym tygodniu będę szukać chleba?', depth: 0, kind: 'question' } // i18n-ignore
      ],
      body: '## Głód\nJezus mówi, że jest chlebem życia — a prośba o chleb sięga dalej niż pokarm [@ratzinger2007, s. 183].\n\n![@ratzinger2007-1]\n\nModlitwa to nie technika^[Por. też Katechizm, nr 2559.].', // i18n-ignore
      further: 'Do czytania: [@ratzinger2007].', project: '@niedziele-2026',
      kinds: ['sunday'], audience: ['adults'], topics: ['Eucharystia'], litDay: 'ordinary-18-7', litCycle: 'B', // i18n-ignore
      konspekt: '1. Głód. 2. Chleb, który zostaje. 3. Pytanie na tydzień.', // i18n-ignore
      materials: [{ kind: 'source', label: 'O modlitwie o chleb', ref: '@ratzinger2007' }] // i18n-ignore
    }
  }
};

/* -- Wygłoszenia: ein Text, gesagt (2026-10-21) --------------------------------------------- */

/** Der erste Text eines Wygłoszenia — sein Titel nennt es in Listen. */
const deliveredText = (data: EntryData, look: Lookup): LibEntry | undefined => look.get(ids(data, 'texts')[0] ?? '');

const DELIVERY: LibKind = {
  kind: 'delivery',
  label: 'libraryKinds.delivery.label',
  plural: 'libraryKinds.delivery.plural',
  says: 'libraryKinds.delivery.says',
  keyed: false,
  fields: [
    { key: 'texts', label: 'libraryKinds.delivery.fields.texts.label', type: 'refs', to: ['text'], says: 'libraryKinds.delivery.fields.texts.says' },
    { key: 'date', label: 'libraryKinds.delivery.fields.date.label', type: 'date', says: 'libraryKinds.delivery.fields.date.says' },
    { key: 'occasion', label: 'libraryKinds.delivery.fields.occasion.label', type: 'line', says: 'libraryKinds.delivery.fields.occasion.says', hint: 'libraryKinds.delivery.fields.occasion.hint' },
    { key: 'place', label: 'libraryKinds.delivery.fields.place.label', type: 'line', says: 'libraryKinds.delivery.fields.place.says', hint: 'libraryKinds.delivery.fields.place.hint' },
    { key: 'audience', label: 'libraryKinds.delivery.fields.audience.label', type: 'line', says: 'libraryKinds.delivery.fields.audience.says', hint: 'libraryKinds.delivery.fields.audience.hint' },
    { key: 'readings', label: 'libraryKinds.delivery.fields.readings.label', type: 'line', says: 'libraryKinds.delivery.fields.readings.says' },
    { key: 'audio', label: 'libraryKinds.delivery.fields.audio.label', type: 'url', says: 'libraryKinds.delivery.fields.audio.says' },
    { key: 'video', label: 'libraryKinds.delivery.fields.video.label', type: 'url', says: 'libraryKinds.delivery.fields.video.says' },
    { key: 'duration', label: 'libraryKinds.delivery.fields.duration.label', type: 'line', says: 'libraryKinds.delivery.fields.duration.says', hint: 'libraryKinds.delivery.fields.duration.hint' },
    { key: 'summary', label: 'libraryKinds.delivery.fields.summary.label', type: 'text', says: 'libraryKinds.delivery.fields.summary.says' },
    {
      key: 'coverage', label: 'libraryKinds.delivery.fields.coverage.label', type: 'items', item: COVERAGE_ITEM,
      says: 'libraryKinds.delivery.fields.coverage.says'
    },
    {
      key: 'added', label: 'libraryKinds.delivery.fields.added.label', type: 'items', item: ADDED_ITEM,
      says: 'libraryKinds.delivery.fields.added.says'
    },
    { key: 'transcript', label: 'libraryKinds.delivery.fields.transcript.label', type: 'markup', says: 'libraryKinds.delivery.fields.transcript.says' },
    /* 2026-12-20 — das Nagranie als Datei, und was daran falsch war, an seiner Stelle. */
    { key: 'recordings', label: 'libraryKinds.delivery.fields.recordings.label', type: 'items', item: RECORDING_ITEM, says: 'libraryKinds.delivery.fields.recordings.says' },
    { key: 'corrections', label: 'libraryKinds.delivery.fields.corrections.label', type: 'items', item: CORRECTION_ITEM, says: 'libraryKinds.delivery.fields.corrections.says' },
    /* 2026-12-27 — what is said when (`sermons/passages/`), and the exact times of the recording. */
    { key: 'passages', label: 'libraryKinds.delivery.fields.passages.label', type: 'items', item: SPOKEN_ITEM, says: 'libraryKinds.delivery.fields.passages.says' },
    { key: 'cues', label: 'libraryKinds.delivery.fields.cues.label', type: 'json', says: 'libraryKinds.delivery.fields.cues.says', read: (value, warn, where) => { const made = typeof value === 'string' ? cuesField(value) : null; if (made === null) { warn(t('libraryData.import.notCues', { where })); return null; } return made; } },
    { key: 'refused', label: 'libraryKinds.shared.refused.label', type: 'tags', says: 'libraryKinds.shared.refused.says', old: true },
    { key: 'gaps', label: 'libraryKinds.delivery.fields.gaps.label', type: 'items', item: GAP_ITEM, says: 'libraryKinds.delivery.fields.gaps.says' },
    /* 0134 — eine Lekcja in einer Klasse. */
    { key: 'classArea', label: 'libraryKinds.delivery.fields.classArea.label', type: 'line', says: 'libraryKinds.delivery.fields.classArea.says' },
    { key: 'state', label: 'libraryKinds.delivery.fields.state.label', type: 'select', options: LESSON_STATES, get says() { return t('libraryKinds.delivery.fields.state.says', { list: LESSON_STATES.map((s) => `"${s.value}" (${s.label})`).join(', ') }); } },
    { key: 'homework', label: 'libraryKinds.delivery.fields.homework.label', type: 'text', says: 'libraryKinds.delivery.fields.homework.says' },
    /* 2026-12-23 — the language it was given in. */
    { key: 'lang', label: 'libraryKinds.delivery.fields.lang.label', type: 'line', says: 'libraryKinds.delivery.fields.lang.says' },
    /* 2026-12-25 — open points about this delivery ("hold": keep it from the public until settled). */
    { key: 'questions', label: 'libraryKinds.shared.questions.label', type: 'items', item: QUESTION_ITEM, says: 'libraryKinds.shared.questions.says' }
  ],
  title: (data, look) => {
    const text = deliveredText(data, look);
    return [text === undefined ? '' : str(text.data, 'title').trim(), str(data, 'date'), str(data, 'occasion')].filter((s) => s !== '').join(' · ') || t('libraryKinds.delivery.label');
  },
  sort: (entry, look) => clip(`${str(entry.data, 'date') || '0000-00-00'} ${str(deliveredText(entry.data, look)?.data ?? {}, 'title').toLowerCase()}`, 64),
  example: {
    data: {
      texts: ['@kazanie-chleb'], date: '2026-08-02', occasion: 'XVIII Niedziela zwykła', place: 'Kraków, Msza o 10:30', // i18n-ignore
      audio: 'https://example.pl/kazania/2026-08-02.mp3', duration: '14:30', summary: 'Tym razem mocniej o niedzielnej Eucharystii.',
      coverage: [
        { point: 'p1', state: 'said', at: '0:40' },
        { point: 'p2', state: 'said', at: '2:05' },
        { point: 'p3', state: 'short', at: '4:30', note: 'Bez całego cytatu.' }, // i18n-ignore
        { point: 'p4', state: 'skipped' },
        { point: 'p5', state: 'said', at: '11:20' }
      ],
      added: [{ text: 'Zaproszenie na czwartkową adorację.', at: '13:05', after: 'p5' }], // i18n-ignore
      corrections: [{ at: '6:12', quote: 'jak pisze Marek', was: 'Cytat przypisany Markowi.', right: 'To zdanie stoi u Jana: J 6,35.', kind: 'error' }] // i18n-ignore
    }
  }
};

/**
 * 2026-12-25 (common goal package 8, "explained" 8.1) — WHAT A PROJECT TYPE COUNTS AS is said beside the list (`PROJECT_TYPE_COUNTS`), as data,
 * not in the code that reads it: 'series' → a structure of sermons (Cykle, the shelf's Droga, the review queue), 'book' → a
 * work that is never a series even when its parts were preached; neither: a series only when its parts were preached.
 */
const PROJECT_TYPES = [
  { value: 'book', label: 'libraryKinds.projectTypes.book' },
  { value: 'series', label: 'libraryKinds.projectTypes.series' },
  { value: 'collection', label: 'libraryKinds.projectTypes.collection' },
  { value: 'article', label: 'libraryKinds.projectTypes.article' },
  /* 0134 — das Programm einer Schule: seine Lekcje in der Gliederung, die Klassen, die es verwirklichen. */
  { value: 'program', label: 'libraryKinds.projectTypes.program' },
  /* 2026-12-20 — Strukturen von Kazania. */
  { value: 'retreat', label: 'libraryKinds.projectTypes.retreat' },
  { value: 'roraty', label: 'libraryKinds.projectTypes.roraty' },
  /* 2026-12-25 — an entrance to the archive (by theme or by occasion), never a structure of sermons; and a musical (Akt / Numer / Część). */
  { value: 'index', label: 'libraryKinds.projectTypes.index' },
  { value: 'musical', label: 'libraryKinds.projectTypes.musical' },
  /* 2026-12-27 — a selection of songs, prayers, readings and hours, also for one evening (`scriptorium/songbook/`); it copies no words. */
  { value: 'songbook', label: 'libraryKinds.projectTypes.songbook' },
  /* 2026-12-31 — an arrangement: passages of exact versions in a fixed order or by date (`library/forms/`); it copies no words either. */
  { value: 'form', label: 'libraryKinds.projectTypes.form', apart: true },
  { value: 'other', label: 'libraryKinds.projectTypes.other' }
] as const;

/** 2026-12-25 — what a project type counts as: 'series', 'book' or '' (decided by what its parts are). */
const PROJECT_TYPE_COUNTS: Readonly<Record<string, 'series' | 'book'>> = {
  book: 'book', collection: 'book', article: 'book', program: 'book', songbook: 'book', form: 'book', series: 'series', retreat: 'series', roraty: 'series'
};
export const projectTypeCounts = (value: string): 'series' | 'book' | '' => PROJECT_TYPE_COUNTS[value] ?? '';

/** 2026-12-31 — an arrangement is read from its beginning, or opens at the day it is opened on. */
const FORM_ORDERS = [
  { value: 'fixed', label: 'libraryKinds.formOrders.fixed' },
  { value: 'date', label: 'libraryKinds.formOrders.date' }
];
/** What stands at a place of an arrangement when it is no passage and no heading. */
const FORM_BLOCKS = [
  { value: 'passage', label: 'libraryKinds.formBlocks.passage' },
  { value: 'heading', label: 'libraryKinds.formBlocks.heading' },
  { value: 'rubric', label: 'libraryKinds.formBlocks.rubric' },
  { value: 'words', label: 'libraryKinds.formBlocks.words' }
];

/** 2026-12-25 — how an index leads in: by theme (questions, topics) or by occasion (days, events). */
export const INDEX_ENTRANCES = [
  { value: 'theme', label: 'libraryKinds.indexEntrances.theme' },
  { value: 'occasion', label: 'libraryKinds.indexEntrances.occasion' }
] as const;

const PROJECT_STATUS = [
  { value: 'planned', label: 'libraryKinds.projectStatus.planned' },
  { value: 'writing', label: 'libraryKinds.projectStatus.writing' },
  { value: 'editing', label: 'libraryKinds.projectStatus.editing' },
  { value: 'done', label: 'libraryKinds.projectStatus.done' }
] as const;

/* -- 2026-11-15: das Werk von oben nach unten (scriptorium/work/, documentation/WORK.md) ------------------- */

export const WORK_LANGS = [
  { value: 'pl', label: 'libraryKinds.workLangs.pl' },
  { value: 'de', label: 'libraryKinds.workLangs.de' },
  { value: 'en', label: 'libraryKinds.workLangs.en' }
] as const;

/** Wie eine Ebene der Struktur gedruckt wird — `\part` … `\paragraph`. */
export const LATEX_LEVELS = [
  { value: 'part', label: 'libraryKinds.latexLevels.part' },
  { value: 'chapter', label: 'libraryKinds.latexLevels.chapter' },
  { value: 'section', label: 'libraryKinds.latexLevels.section' },
  { value: 'subsection', label: 'libraryKinds.latexLevels.subsection' },
  { value: 'subsubsection', label: 'libraryKinds.latexLevels.subsubsection' },
  { value: 'paragraph', label: 'libraryKinds.latexLevels.paragraph' }
] as const;

export const LATEX_CLASSES = [
  { value: 'book', label: 'libraryKinds.latexClasses.book' },
  { value: 'article', label: 'libraryKinds.latexClasses.article' },
  { value: 'booklet', label: 'libraryKinds.latexClasses.booklet' },
  { value: 'handout', label: 'libraryKinds.latexClasses.handout' }
] as const;

export const CITATION_STYLES = [
  { value: 'notes', label: 'libraryKinds.citationStyles.notes' },
  { value: 'authorYear', label: 'libraryKinds.citationStyles.authorYear' }
] as const;

/** Die Rollen eines Knotens: was er dem Leser gibt. `brings`: new — muss Neues bringen; nothing — darf nichts Neues bringen. */
export const NODE_ROLES = [
  { value: 'new', label: 'libraryKinds.nodeRoles.new', brings: 'new' },
  { value: 'summary', label: 'libraryKinds.nodeRoles.summary', brings: 'nothing' },
  { value: 'introduction', label: 'libraryKinds.nodeRoles.introduction', brings: 'any' },
  { value: 'transition', label: 'libraryKinds.nodeRoles.transition', brings: 'nothing' },
  { value: 'example', label: 'libraryKinds.nodeRoles.example', brings: 'any' },
  { value: 'exercise', label: 'libraryKinds.nodeRoles.exercise', brings: 'nothing' },
  { value: 'conclusion', label: 'libraryKinds.nodeRoles.conclusion', brings: 'any' },
  /* 2026-12-06 — die Funktionen der untersten Ebene (eines Akapit): niemand braucht mehr eine Sammelrolle. */
  { value: 'define', label: 'libraryKinds.nodeRoles.define', brings: 'new' },
  { value: 'develop', label: 'libraryKinds.nodeRoles.develop', brings: 'any' },
  { value: 'argue', label: 'libraryKinds.nodeRoles.argue', brings: 'any' },
  { value: 'narrate', label: 'libraryKinds.nodeRoles.narrate', brings: 'any' },
  { value: 'correct', label: 'libraryKinds.nodeRoles.correct', brings: 'any' },
  { value: 'cite', label: 'libraryKinds.nodeRoles.cite', brings: 'any' }
] as const;

export const ROLE_BRINGS = [
  { value: 'new', label: 'libraryKinds.roleBrings.new' },
  { value: 'nothing', label: 'libraryKinds.roleBrings.nothing' },
  { value: 'any', label: 'libraryKinds.roleBrings.any' }
] as const;

export const NODE_STATUS = [
  { value: 'idea', label: 'libraryKinds.nodeStatus.idea' },
  { value: 'planned', label: 'libraryKinds.nodeStatus.planned' },
  { value: 'drafting', label: 'libraryKinds.nodeStatus.drafting' },
  { value: 'written', label: 'libraryKinds.nodeStatus.written' },
  { value: 'done', label: 'libraryKinds.nodeStatus.done' }
] as const;

/** Wie ein Begriff, eine Person, ein Ort an einer Stelle vorkommt. */
export const MARK_ROLES = [
  { value: 'intro', label: 'libraryKinds.markRoles.intro' },
  { value: 'def', label: 'libraryKinds.markRoles.def' },
  { value: 'ex', label: 'libraryKinds.markRoles.ex' },
  { value: 'use', label: 'libraryKinds.markRoles.use' },
  { value: 'recall', label: 'libraryKinds.markRoles.recall' }
] as const;

const RULE_WEIGHTS = [
  { value: 'must', label: 'libraryKinds.ruleWeights.must' },
  { value: 'should', label: 'libraryKinds.ruleWeights.should' }
] as const;

/** Was eine Regel von selbst prüfen kann (`work/workRules.ts`). */
export const RULE_CHECKS = [
  { value: 'sentenceWords', label: 'libraryKinds.ruleChecks.sentenceWords' },
  { value: 'maxWords', label: 'libraryKinds.ruleChecks.maxWords' },
  { value: 'minWords', label: 'libraryKinds.ruleChecks.minWords' },
  { value: 'forbid', label: 'libraryKinds.ruleChecks.forbid' },
  { value: 'require', label: 'libraryKinds.ruleChecks.require' },
  { value: 'needsDefinition', label: 'libraryKinds.ruleChecks.needsDefinition' },
  { value: 'needsExample', label: 'libraryKinds.ruleChecks.needsExample' },
  { value: 'oneNew', label: 'libraryKinds.ruleChecks.oneNew' }
] as const;

const LEVEL_ITEM: readonly LibField[] = [
  { key: 'name', label: 'libraryKinds.levelItem.name.label', type: 'line', says: 'libraryKinds.levelItem.name.says' },
  { key: 'latex', label: 'libraryKinds.levelItem.latex.label', type: 'select', options: LATEX_LEVELS, says: 'libraryKinds.levelItem.latex.says' }
];

const VALUE_ITEM: readonly LibField[] = [
  { key: 'key', label: 'libraryKinds.valueItem.key.label', type: 'line', says: 'libraryKinds.valueItem.key.says' },
  { key: 'name', label: 'libraryKinds.valueItem.name.label', type: 'line', says: 'libraryKinds.valueItem.name.says' }
];

const DIMENSION_ITEM: readonly LibField[] = [
  { key: 'key', label: 'libraryKinds.dimensionItem.key.label', type: 'line', says: 'libraryKinds.dimensionItem.key.says' },
  { key: 'name', label: 'libraryKinds.dimensionItem.name.label', type: 'line', says: 'libraryKinds.dimensionItem.name.says' },
  { key: 'ordered', label: 'libraryKinds.dimensionItem.ordered.label', type: 'select', options: YES_NO, says: 'libraryKinds.dimensionItem.ordered.says' },
  { key: 'values', label: 'libraryKinds.dimensionItem.values.label', type: 'items', item: VALUE_ITEM, says: 'libraryKinds.dimensionItem.values.says' }
];

const CHOICE_ITEM: readonly LibField[] = [
  { key: 'dimension', label: 'libraryKinds.choiceItem.dimension.label', type: 'line', says: 'libraryKinds.choiceItem.dimension.says' },
  { key: 'value', label: 'libraryKinds.choiceItem.value.label', type: 'line', says: 'libraryKinds.choiceItem.value.says' }
];

const PATH_ITEM: readonly LibField[] = [
  { key: 'key', label: 'libraryKinds.pathItem.key.label', type: 'line', says: 'libraryKinds.pathItem.key.says' },
  { key: 'name', label: 'libraryKinds.pathItem.name.label', type: 'line', says: 'libraryKinds.pathItem.name.says' },
  { key: 'choose', label: 'libraryKinds.pathItem.choose.label', type: 'items', item: CHOICE_ITEM, says: 'libraryKinds.pathItem.choose.says' }
];

const ROLE_ITEM: readonly LibField[] = [
  { key: 'value', label: 'libraryKinds.roleItem.value.label', type: 'line', says: 'libraryKinds.roleItem.value.says' },
  { key: 'label', label: 'libraryKinds.roleItem.label.label', type: 'line', says: 'libraryKinds.roleItem.label.says' },
  { key: 'brings', label: 'libraryKinds.roleItem.brings.label', type: 'select', options: ROLE_BRINGS, says: 'libraryKinds.roleItem.brings.says' }
];

const BASE_ITEM: readonly LibField[] = [
  { key: 'base', label: 'libraryKinds.baseItem.base.label', type: 'line', says: 'libraryKinds.baseItem.base.says' }
];

/** 2026-12-06 — WIE ein Begriff an einer Stelle eingeführt wird (die Marke des Plans sagt es). */
export const MARK_HOW = [
  { value: 'definition', label: 'libraryKinds.markHow.definition' },
  { value: 'example', label: 'libraryKinds.markHow.example' },
  { value: 'story', label: 'libraryKinds.markHow.story' },
  { value: 'contrast', label: 'libraryKinds.markHow.contrast' },
  { value: 'source', label: 'libraryKinds.markHow.source' },
  { value: 'image', label: 'libraryKinds.markHow.image' },
  { value: 'question', label: 'libraryKinds.markHow.question' },
  { value: 'explanation', label: 'libraryKinds.markHow.explanation' }
] as const;

const MARK_ITEM: readonly LibField[] = [
  { key: 'entry', label: 'libraryKinds.markItem.entry.label', type: 'ref', says: 'libraryKinds.markItem.entry.says' },
  { key: 'role', label: 'libraryKinds.markItem.role.label', type: 'select', options: MARK_ROLES, says: 'libraryKinds.markItem.role.says' },
  { key: 'how', label: 'libraryKinds.markItem.how.label', type: 'select', options: MARK_HOW, get says() { return t('libraryKinds.markItem.how.says', { list: MARK_HOW.map((h) => `"${h.value}" (${h.label})`).join(', ') }); } },
  { key: 'note', label: 'libraryKinds.markItem.note.label', type: 'line', says: 'libraryKinds.markItem.note.says' }
];

/* -- 2026-12-06: was ein Gespräch über einen Teil festhält — in Feldern, nicht in Notizen ---------------------- */

const SOURCE_ITEM: readonly LibField[] = [
  { key: 'source', label: 'libraryKinds.sourceItem.source.label', type: 'ref', to: ['work', 'quote'], says: 'libraryKinds.sourceItem.source.says' },
  { key: 'locator', label: 'libraryKinds.sourceItem.locator.label', type: 'line', says: 'libraryKinds.sourceItem.locator.says' },
  { key: 'note', label: 'libraryKinds.sourceItem.note.label', type: 'line', says: 'libraryKinds.sourceItem.note.says' }
];

const DECISION_ITEM: readonly LibField[] = [
  { key: 'text', label: 'libraryKinds.decisionItem.text.label', type: 'text', says: 'libraryKinds.decisionItem.text.says' },
  { key: 'why', label: 'libraryKinds.decisionItem.why.label', type: 'text', says: 'libraryKinds.decisionItem.why.says' },
  { key: 'at', label: 'libraryKinds.decisionItem.at.label', type: 'line', says: 'libraryKinds.decisionItem.at.says' }
];


/** 2026-12-06 — ein Wort des Textes, das der Autor einem Eintrag zugeordnet (join "yes") oder abgelehnt hat ("no"). */
const WORDFORM_ITEM: readonly LibField[] = [
  { key: 'word', label: 'libraryKinds.wordFormItem.word.label', type: 'line', says: 'libraryKinds.wordFormItem.word.says' },
  { key: 'entry', label: 'libraryKinds.wordFormItem.entry.label', type: 'ref', says: 'libraryKinds.wordFormItem.entry.says' },
  { key: 'join', label: 'libraryKinds.wordFormItem.join.label', type: 'select', options: YES_NO, says: 'libraryKinds.wordFormItem.join.says' }
];

/** 2026-12-06 — was ein Import an einem Werk geändert hat (`importlog`): je Eintrag neu, geändert, gelöscht, mit Feldern. */
export const CHANGE_KINDS = [
  { value: 'new', label: 'libraryKinds.changeKinds.new' },
  { value: 'changed', label: 'libraryKinds.changeKinds.changed' },
  { value: 'removed', label: 'libraryKinds.changeKinds.removed' },
  /* 2026-12-23 — a delivery attached to another text; a duplicate merged into the original. */
  { value: 'moved', label: 'libraryKinds.changeKinds.moved' },
  { value: 'merged', label: 'libraryKinds.changeKinds.merged' }
] as const;

const CHANGE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.changeItem.id.label', type: 'line', says: 'libraryKinds.changeItem.id.says' },
  { key: 'kind', label: 'libraryKinds.changeItem.kind.label', type: 'line', says: 'libraryKinds.changeItem.kind.says' },
  { key: 'title', label: 'libraryKinds.changeItem.title.label', type: 'line', says: 'libraryKinds.changeItem.title.says' },
  { key: 'change', label: 'libraryKinds.changeItem.change.label', type: 'select', options: CHANGE_KINDS, says: 'libraryKinds.changeItem.change.says' },
  { key: 'fields', label: 'libraryKinds.changeItem.fields.label', type: 'line', says: 'libraryKinds.changeItem.fields.says' }
];

/** 2026-11-16 — DER BLICK DES AUTORS auf einen Knoten (meist aus einer KI): angenommen, zu überarbeiten, zu streichen. */
export const REVIEW_STATES = [
  { value: 'accepted', label: 'libraryKinds.reviewStates.accepted' },
  { value: 'revise', label: 'libraryKinds.reviewStates.revise' },
  /* 2026-12-06 — fertig, aber nicht zufrieden: braucht noch einen Durchgang. */
  { value: 'again', label: 'libraryKinds.reviewStates.again' },
  { value: 'remove', label: 'libraryKinds.reviewStates.remove' }
] as const;

/* 2026-12-06 — ABSCHNITTE UND IHRE ARTEN (scriptorium/work/workPassages.ts): die Arten legt das Werk fest. */
const REF_NEEDS = [
  { value: 'required', label: 'libraryKinds.refNeeds.required' },
  { value: 'optional', label: 'libraryKinds.refNeeds.optional' },
  { value: 'none', label: 'libraryKinds.refNeeds.none' }
] as const;
const REF_TOS = [
  { value: 'source', label: 'libraryKinds.refTos.source' },
  { value: 'part', label: 'libraryKinds.refTos.part' },
  { value: 'entry', label: 'libraryKinds.refTos.entry' }
] as const;
export const PASSAGE_VERDICTS = [
  { value: 'confirmed', label: 'libraryKinds.verdicts.confirmed' },
  { value: 'unsupported', label: 'libraryKinds.verdicts.unsupported' },
  { value: 'contradicts', label: 'libraryKinds.verdicts.contradicts' },
  { value: 'check', label: 'libraryKinds.verdicts.check' }
] as const;
export const PASSAGE_COLOR_OPTIONS = [
  { value: 'blue', label: 'libraryKinds.passageColors.blue' },
  { value: 'green', label: 'libraryKinds.passageColors.green' },
  { value: 'amber', label: 'libraryKinds.passageColors.amber' },
  { value: 'violet', label: 'libraryKinds.passageColors.violet' },
  { value: 'red', label: 'libraryKinds.passageColors.red' },
  { value: 'teal', label: 'libraryKinds.passageColors.teal' },
  { value: 'gray', label: 'libraryKinds.passageColors.gray' },
  { value: 'rose', label: 'libraryKinds.passageColors.rose' }
] as const;

const PASSAGE_KIND_ITEM: readonly LibField[] = [
  { key: 'key', label: 'libraryKinds.passageKindItem.key.label', type: 'line', says: 'libraryKinds.passageKindItem.key.says' },
  { key: 'name', label: 'libraryKinds.passageKindItem.name.label', type: 'line', says: 'libraryKinds.passageKindItem.name.says' },
  { key: 'says', label: 'libraryKinds.passageKindItem.says.label', type: 'text', says: 'libraryKinds.passageKindItem.says.says' },
  { key: 'color', label: 'libraryKinds.passageKindItem.color.label', type: 'select', options: PASSAGE_COLOR_OPTIONS, says: 'libraryKinds.passageKindItem.color.says' },
  { key: 'mark', label: 'libraryKinds.passageKindItem.mark.label', type: 'line', says: 'libraryKinds.passageKindItem.mark.says' },
  { key: 'draft', label: 'libraryKinds.passageKindItem.draft.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageKindItem.draft.says' },
  { key: 'source', label: 'libraryKinds.passageKindItem.source.label', type: 'select', options: REF_NEEDS, says: 'libraryKinds.passageKindItem.source.says' },
  { key: 'sourcePlace', label: 'libraryKinds.passageKindItem.sourcePlace.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageKindItem.sourcePlace.says' },
  { key: 'sourceFullText', label: 'libraryKinds.passageKindItem.sourceFullText.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageKindItem.sourceFullText.says' },
  { key: 'part', label: 'libraryKinds.passageKindItem.part.label', type: 'select', options: REF_NEEDS, says: 'libraryKinds.passageKindItem.part.says' },
  { key: 'partEarlier', label: 'libraryKinds.passageKindItem.partEarlier.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageKindItem.partEarlier.says' },
  { key: 'entry', label: 'libraryKinds.passageKindItem.entry.label', type: 'select', options: REF_NEEDS, says: 'libraryKinds.passageKindItem.entry.says' },
  { key: 'entryEarlier', label: 'libraryKinds.passageKindItem.entryEarlier.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageKindItem.entryEarlier.says' },
  { key: 'maxRefs', label: 'libraryKinds.passageKindItem.maxRefs.label', type: 'number', says: 'libraryKinds.passageKindItem.maxRefs.says' },
  { key: 'forbid', label: 'libraryKinds.passageKindItem.forbid.label', type: 'line', says: 'libraryKinds.passageKindItem.forbid.says' }
];

const PASSAGE_REF_ITEM: readonly LibField[] = [
  { key: 'to', label: 'libraryKinds.passageRefItem.to.label', type: 'select', options: REF_TOS, says: 'libraryKinds.passageRefItem.to.says' },
  { key: 'target', label: 'libraryKinds.passageRefItem.target.label', type: 'line', says: 'libraryKinds.passageRefItem.target.says' },
  { key: 'place', label: 'libraryKinds.passageRefItem.place.label', type: 'line', says: 'libraryKinds.passageRefItem.place.says' },
  { key: 'note', label: 'libraryKinds.passageRefItem.note.label', type: 'line', says: 'libraryKinds.passageRefItem.note.says' }
];

const PASSAGE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.passageItem.id.label', type: 'line', says: 'libraryKinds.passageItem.id.says' },
  { key: 'kind', label: 'libraryKinds.passageItem.kind.label', type: 'line', says: 'libraryKinds.passageItem.kind.says' },
  { key: 'at', label: 'libraryKinds.passageItem.at.label', type: 'text', says: 'libraryKinds.passageItem.at.says' },
  { key: 'plan', label: 'libraryKinds.passageItem.plan.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageItem.plan.says' },
  { key: 'says', label: 'libraryKinds.passageItem.says.label', type: 'text', says: 'libraryKinds.passageItem.says.says' },
  { key: 'refs', label: 'libraryKinds.passageItem.refs.label', type: 'items', item: PASSAGE_REF_ITEM, says: 'libraryKinds.passageItem.refs.says' },
  { key: 'needsSource', label: 'libraryKinds.passageItem.needsSource.label', type: 'select', options: YES_NO, says: 'libraryKinds.passageItem.needsSource.says' },
  { key: 'verdict', label: 'libraryKinds.passageItem.verdict.label', type: 'select', options: PASSAGE_VERDICTS, says: 'libraryKinds.passageItem.verdict.says' },
  { key: 'verdictNote', label: 'libraryKinds.passageItem.verdictNote.label', type: 'text', says: 'libraryKinds.passageItem.verdictNote.says' },
  { key: 'verdictAt', label: 'libraryKinds.passageItem.verdictAt.label', type: 'line', says: 'libraryKinds.passageItem.verdictAt.says' },
  { key: 'verdictSig', label: 'libraryKinds.passageItem.verdictSig.label', type: 'line', says: 'libraryKinds.passageItem.verdictSig.says' },
  { key: 'proposal', label: 'libraryKinds.passageItem.proposal.label', type: 'select', options: PASSAGE_VERDICTS, says: 'libraryKinds.passageItem.proposal.says' },
  { key: 'proposalNote', label: 'libraryKinds.passageItem.proposalNote.label', type: 'text', says: 'libraryKinds.passageItem.proposalNote.says' },
  { key: 'proposalAt', label: 'libraryKinds.passageItem.proposalAt.label', type: 'line', says: 'libraryKinds.passageItem.proposalAt.says' }
];

const NOTE_AUTHORS = [
  { value: 'author', label: 'libraryKinds.noteAuthors.author' },
  { value: 'ai', label: 'libraryKinds.noteAuthors.ai' }
] as const;

/** Eine Notiz im Gespräch über einen Knoten — des Autors an die KI oder die Antwort der KI. */
const NOTE_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.noteItem.id.label', type: 'line', says: 'libraryKinds.noteItem.id.says' },
  { key: 'by', label: 'libraryKinds.noteItem.by.label', type: 'select', options: NOTE_AUTHORS, says: 'libraryKinds.noteItem.by.says' },
  { key: 'text', label: 'libraryKinds.noteItem.text.label', type: 'text', says: 'libraryKinds.noteItem.text.says' },
  { key: 'at', label: 'libraryKinds.noteItem.at.label', type: 'line', says: 'libraryKinds.noteItem.at.says' },
  { key: 'reply', label: 'libraryKinds.noteItem.reply.label', type: 'line', says: 'libraryKinds.noteItem.reply.says' },
  { key: 'para', label: 'libraryKinds.noteItem.para.label', type: 'number', says: 'libraryKinds.noteItem.para.says' },
  { key: 'done', label: 'libraryKinds.noteItem.done.label', type: 'select', options: YES_NO, says: 'libraryKinds.noteItem.done.says' }
];

const SKIP_ITEM: readonly LibField[] = [
  { key: 'value', label: 'libraryKinds.skipItem.value.label', type: 'line', says: 'libraryKinds.skipItem.value.says' },
  { key: 'note', label: 'libraryKinds.skipItem.note.label', type: 'line', says: 'libraryKinds.skipItem.note.says' }
];

const PART_ITEM: readonly LibField[] = [
  { key: 'id', label: 'libraryKinds.partItem.id.label', type: 'line', says: 'libraryKinds.partItem.id.says' },
  { key: 'title', label: 'libraryKinds.partItem.title.label', type: 'line', says: 'libraryKinds.partItem.title.says' },
  { key: 'kind', label: 'libraryKinds.partItem.kind.label', type: 'select', options: POINT_KINDS, says: 'libraryKinds.partItem.kind.says' },
  { key: 'words', label: 'libraryKinds.partItem.words.label', type: 'number', says: 'libraryKinds.partItem.words.says' },
  { key: 'minutes', label: 'libraryKinds.partItem.minutes.label', type: 'number', says: 'libraryKinds.partItem.minutes.says' },
  { key: 'note', label: 'libraryKinds.partItem.note.label', type: 'line', says: 'libraryKinds.partItem.note.says' }
];

/** What a place of an arrangement is called that has no name of its own: its words, or what it points at. */
const placeName = (data: EntryData, look: Lookup | undefined): string => {
  const own = str(data, 'line').replace(/\s+/g, ' ').trim(), from = data.from as { readonly entry?: unknown; readonly work?: unknown; readonly locator?: unknown } | undefined, at = from?.entry ?? from?.work;
  if (own !== '') return own.length > 60 ? `${own.slice(0, 59)}…` : own;
  const there = typeof at === 'string' ? look?.get(at) : undefined;
  return there === undefined ? '' : [str(there.data, 'title').trim(), typeof from?.locator === 'string' ? from.locator : ''].filter((x) => x !== '').join(', ');
};

/**
 * EIN KNOTEN DER STRUKTUR eines Werks: ein Teil, Kapitel, Abschnitt … bis zur kleinsten Einheit. Er steht, bevor es
 * Prosa gibt (Zweck, Kernsatz, Rolle, Ziel); seine Prosa ist ein gewöhnlicher Text (`text`). Ein Knoten mit `split`
 * teilt sich nach einer Dimension: seine Kinder tragen `variant` (einen Wert, leer = gemeinsamer Kern für alle).
 */
const NODE: LibKind = {
  kind: 'node',
  label: 'libraryKinds.node.label',
  plural: 'libraryKinds.node.plural',
  says: 'libraryKinds.node.says',
  keyed: true,
  fields: [
    { key: 'project', label: 'libraryKinds.node.fields.project.label', type: 'ref', to: ['project'], says: 'libraryKinds.node.fields.project.says' },
    { key: 'parent', label: 'libraryKinds.node.fields.parent.label', type: 'ref', to: ['node'], says: 'libraryKinds.node.fields.parent.says' },
    { key: 'order', label: 'libraryKinds.node.fields.order.label', type: 'number', says: 'libraryKinds.node.fields.order.says' },
    { key: 'number', label: 'libraryKinds.node.fields.number.label', type: 'line', says: 'libraryKinds.node.fields.number.says' },
    { key: 'title', label: 'libraryKinds.node.fields.title.label', type: 'line', says: 'libraryKinds.node.fields.title.says' },
    { key: 'purpose', label: 'libraryKinds.node.fields.purpose.label', type: 'text', says: 'libraryKinds.node.fields.purpose.says' },
    { key: 'synopsis', label: 'libraryKinds.node.fields.synopsis.label', type: 'text', says: 'libraryKinds.node.fields.synopsis.says' },
    { key: 'role', label: 'libraryKinds.node.fields.role.label', type: 'line', get says() { return t('libraryKinds.node.fields.role.says', { list: NODE_ROLES.map((r) => `"${r.value}" (${r.label})`).join(', ') }); } },
    { key: 'brings', label: 'libraryKinds.node.fields.brings.label', type: 'text', says: 'libraryKinds.node.fields.brings.says' },
    { key: 'targetWords', label: 'libraryKinds.node.fields.targetWords.label', type: 'number', says: 'libraryKinds.node.fields.targetWords.says' },
    { key: 'targetMinutes', label: 'libraryKinds.node.fields.targetMinutes.label', type: 'number', says: 'libraryKinds.node.fields.targetMinutes.says' },
    { key: 'status', label: 'libraryKinds.node.fields.status.label', type: 'select', options: NODE_STATUS, get says() { return t('libraryKinds.node.fields.status.says', { list: NODE_STATUS.map((s) => `"${s.value}"`).join(', ') }); } },
    { key: 'notes', label: 'libraryKinds.node.fields.notes.label', type: 'text', says: 'libraryKinds.node.fields.notes.says' },
    { key: 'text', label: 'libraryKinds.node.fields.text.label', type: 'ref', to: ['text'], says: 'libraryKinds.node.fields.text.says' },
    { key: 'split', label: 'libraryKinds.node.fields.split.label', type: 'line', says: 'libraryKinds.node.fields.split.says' },
    { key: 'variant', label: 'libraryKinds.node.fields.variant.label', type: 'line', says: 'libraryKinds.node.fields.variant.says' },
    { key: 'skip', label: 'libraryKinds.node.fields.skip.label', type: 'items', item: SKIP_ITEM, says: 'libraryKinds.node.fields.skip.says' },
    { key: 'template', label: 'libraryKinds.node.fields.template.label', type: 'ref', to: ['unittemplate'], says: 'libraryKinds.node.fields.template.says' },
    { key: 'templateSig', label: 'libraryKinds.node.fields.templateSig.label', type: 'line', says: 'libraryKinds.node.fields.templateSig.says' },
    { key: 'marks', label: 'libraryKinds.node.fields.marks.label', type: 'items', item: MARK_ITEM, says: 'libraryKinds.node.fields.marks.says' },
    /* 2026-11-16 — der Blick des Autors und das Gespräch mit der KI über diesen Knoten (die KI liest beides über MCP). */
    { key: 'review', label: 'libraryKinds.node.fields.review.label', type: 'select', options: REVIEW_STATES, get says() { return t('libraryKinds.node.fields.review.says', { list: REVIEW_STATES.map((r) => `"${r.value}" (${r.label})`).join(', ') }); } },
    { key: 'thread', label: 'libraryKinds.node.fields.thread.label', type: 'items', item: NOTE_ITEM, says: 'libraryKinds.node.fields.thread.says' },
    /* 2026-12-06 — was das Gespräch über diesen Teil festhält, in eigenen Feldern (nie im Druck): warum er hier steht, Umfang in Seiten, Quellen, Entscheidungen, offene Fragen; die Gestalt bei der Annahme. */
    { key: 'why', label: 'libraryKinds.node.fields.why.label', type: 'text', says: 'libraryKinds.node.fields.why.says' },
    { key: 'targetPages', label: 'libraryKinds.node.fields.targetPages.label', type: 'number', says: 'libraryKinds.node.fields.targetPages.says' },
    { key: 'sources', label: 'libraryKinds.node.fields.sources.label', type: 'items', item: SOURCE_ITEM, says: 'libraryKinds.node.fields.sources.says' },
    { key: 'decisions', label: 'libraryKinds.node.fields.decisions.label', type: 'items', item: DECISION_ITEM, says: 'libraryKinds.node.fields.decisions.says' },
    { key: 'questions', label: 'libraryKinds.node.fields.questions.label', type: 'items', item: QUESTION_ITEM, says: 'libraryKinds.node.fields.questions.says' },
    { key: 'acceptedSig', label: 'libraryKinds.node.fields.acceptedSig.label', type: 'line', says: 'libraryKinds.node.fields.acceptedSig.says' },
    /* 2026-12-06 — die Abschnitte (Plan und Text) mit Art, Verweisen und Urteilen; gelesen vom Autor. */
    { key: 'passages', label: 'libraryKinds.node.fields.passages.label', type: 'items', item: PASSAGE_ITEM, says: 'libraryKinds.node.fields.passages.says' },
    { key: 'readAt', label: 'libraryKinds.node.fields.readAt.label', type: 'line', says: 'libraryKinds.node.fields.readAt.says' },
    { key: 'readSig', label: 'libraryKinds.node.fields.readSig.label', type: 'line', says: 'libraryKinds.node.fields.readSig.says' },
    /* 2026-12-20 — GEMEINSAMES, EINMAL GESAGT: gilt für jedes Kazanie unter dieser Stelle und steht auch öffentlich dort. */
    { key: 'intro', label: 'libraryKinds.shared.intro.label', type: 'markup', says: 'libraryKinds.shared.intro.says' },
    { key: 'konspekt', label: 'libraryKinds.shared.konspekt.label', type: 'markup', says: 'libraryKinds.shared.konspekt.says' },
    { key: 'readings', label: 'libraryKinds.shared.readings.label', type: 'line', says: 'libraryKinds.shared.readings.says' },
    { key: 'terms', label: 'libraryKinds.shared.terms.label', type: 'items', item: TERM_ITEM, says: 'libraryKinds.shared.terms.says' },
    { key: 'materials', label: 'libraryKinds.shared.materials.label', type: 'items', item: MATERIAL_ITEM, says: 'libraryKinds.shared.materials.says' },
    /* 2026-12-25 — what an index node is about (documented in archiveDataFormat.ts; the import dropped both as unknown). */
    { key: 'topics', label: 'libraryKinds.node.fields.topics.label', type: 'tags', says: 'libraryKinds.node.fields.topics.says' },
    { key: 'about', label: 'libraryKinds.node.fields.about.label', type: 'refs', to: [], says: 'libraryKinds.node.fields.about.says' },
    { key: 'tags', label: 'libraryKinds.shared.tags.label', type: 'tags', options: AUDIENCES, says: 'libraryKinds.shared.tags.says' },
    /* 2026-12-23 — the picture of this day (wins over the structure's for everything below). */
    { key: 'picture', label: 'libraryKinds.shared.picture.label', type: 'object', item: PICTURE_ITEM, says: 'libraryKinds.shared.picture.says' },
    /* 2026-12-31 — a place of an arrangement (`library/forms/`): which exact words stand here, or a few own ones; its day. */
    { key: 'block', label: 'libraryKinds.node.fields.block.label', type: 'select', options: FORM_BLOCKS, says: 'libraryKinds.node.fields.block.says', apart: true },
    { key: 'from', label: 'libraryKinds.node.fields.from.label', type: 'object', item: CARRIER, says: 'libraryKinds.node.fields.from.says', apart: true },
    { key: 'division', label: 'libraryKinds.node.fields.division.label', type: 'line', says: 'libraryKinds.node.fields.division.says', apart: true },
    { key: 'line', label: 'libraryKinds.node.fields.line.label', type: 'text', says: 'libraryKinds.node.fields.line.says', apart: true },
    { key: 'day', label: 'libraryKinds.node.fields.day.label', type: 'date', says: 'libraryKinds.node.fields.day.says', apart: true },
    /* 2026-12-25 — the draft of a new version of this node (`library/finished.ts`). */
    { key: 'revises', label: 'libraryKinds.shared.revises.label', type: 'ref', to: ['node'], says: 'libraryKinds.shared.revises.says' }
  ],
  /* 2026-12-27 — a node of a songbook has no title of its own: it is called what it points at, so a corrected title appears here too. */
  title: (data, look) => str(data, 'title').trim() || itemsOf(data, 'materials').flatMap((m) => ids(m, 'ref')).map((id) => look?.get(id)).filter((e) => e !== undefined && e.kind.startsWith('lit_')).map((e) => str(e!.data, 'title').trim())[0]
    || placeName(data, look) || t('libraryKinds.untitled'),
  sort: (entry) => `${String(Math.round((num(entry.data, 'order') ?? 0) * 1000)).padStart(12, '0')} ${str(entry.data, 'title').toLowerCase().slice(0, 40)}`,
  example: {
    key: 'r1',
    data: {
      project: '@niedziele-2026', title: 'Dzieciństwo Anny', order: 1, role: 'new', // i18n-ignore
      purpose: 'Czytelnik poznaje Annę i dom, z którego wyrosła.', synopsis: 'Anna dorasta nad rzeką; pierwszy raz słyszy o „przymierzu”.', // i18n-ignore
      brings: 'Anna, dom nad rzeką, pojęcie przymierza', targetWords: 4000, status: 'planned', // i18n-ignore
      marks: [{ entry: '@anna', role: 'intro' }, { entry: '@przymierze', role: 'intro' }]
    }
  }
};

/**
 * EINE REGEL des Schreibens: die Regel, warum es sie gibt, wo sie gilt (das ganze Werk, ein Teilbaum, eine Rolle,
 * eine Vorlage, ein Wert einer Dimension, ein Eintrag der Wiedza — alles Genannte zugleich), wie streng, Beispiele,
 * und wenn möglich wie sie von selbst geprüft wird. Ohne Projekt gehört sie zum eigenen Regelbuch: sie gilt in jedem
 * Projekt dieses Skryptorium.
 */
const RULE: LibKind = {
  kind: 'rule',
  label: 'libraryKinds.rule.label',
  plural: 'libraryKinds.rule.plural',
  says: 'libraryKinds.rule.says',
  keyed: true,
  fields: [
    { key: 'project', label: 'libraryKinds.rule.fields.project.label', type: 'ref', to: ['project'], says: 'libraryKinds.rule.fields.project.says' },
    { key: 'rule', label: 'libraryKinds.rule.fields.rule.label', type: 'text', says: 'libraryKinds.rule.fields.rule.says' },
    { key: 'why', label: 'libraryKinds.rule.fields.why.label', type: 'text', says: 'libraryKinds.rule.fields.why.says' },
    { key: 'weight', label: 'libraryKinds.rule.fields.weight.label', type: 'select', options: RULE_WEIGHTS, says: 'libraryKinds.rule.fields.weight.says' },
    { key: 'node', label: 'libraryKinds.rule.fields.node.label', type: 'ref', to: ['node'], says: 'libraryKinds.rule.fields.node.says' },
    { key: 'role', label: 'libraryKinds.rule.fields.role.label', type: 'line', says: 'libraryKinds.rule.fields.role.says' },
    { key: 'template', label: 'libraryKinds.rule.fields.template.label', type: 'ref', to: ['unittemplate'], says: 'libraryKinds.rule.fields.template.says' },
    { key: 'dimension', label: 'libraryKinds.rule.fields.dimension.label', type: 'line', says: 'libraryKinds.rule.fields.dimension.says' },
    { key: 'value', label: 'libraryKinds.rule.fields.value.label', type: 'line', says: 'libraryKinds.rule.fields.value.says' },
    { key: 'entity', label: 'libraryKinds.rule.fields.entity.label', type: 'ref', says: 'libraryKinds.rule.fields.entity.says' },
    { key: 'good', label: 'libraryKinds.rule.fields.good.label', type: 'text', says: 'libraryKinds.rule.fields.good.says' },
    { key: 'bad', label: 'libraryKinds.rule.fields.bad.label', type: 'text', says: 'libraryKinds.rule.fields.bad.says' },
    { key: 'check', label: 'libraryKinds.rule.fields.check.label', type: 'select', options: RULE_CHECKS, get says() { return t('libraryKinds.rule.fields.check.says', { list: RULE_CHECKS.map((c) => `"${c.value}" (${c.label})`).join(', ') }); } },
    { key: 'param', label: 'libraryKinds.rule.fields.param.label', type: 'line', says: 'libraryKinds.rule.fields.param.says' }
  ],
  title: (data) => { const s = str(data, 'rule').trim(); return s === '' ? t('libraryKinds.rule.label') : clip(s.split('\n')[0], 80); },
  sort: (entry) => `${ids(entry.data, 'project').length === 0 ? '0' : '1'} ${str(entry.data, 'weight') === 'must' ? '0' : '1'} ${str(entry.data, 'rule').toLowerCase().slice(0, 40)}`,
  example: {
    key: 'dzieci-krotko',
    data: {
      project: '@niedziele-2026', rule: 'Dla dzieci: zdania krótkie, najwyżej 12 słów.', why: 'Dzieci gubią wątek w długich zdaniach.', // i18n-ignore
      weight: 'must', dimension: 'audience', value: 'children', check: 'sentenceWords', param: '12',
      good: 'Jezus przyszedł do domu Zacheusza.', bad: 'Kiedy Jezus, który właśnie przechodził przez Jerycho, zobaczył Zacheusza, który wszedł na drzewo, …' // i18n-ignore
    }
  }
};

/**
 * 2026-12-06 — WAS EIN IMPORT GEÄNDERT HAT: nach jedem Import eines Werks ein Eintrag mit jeder neuen, geänderten und
 * gelöschten Stelle (und welchen Feldern). Die Ansicht der Stufen zeigt den letzten — der Autor prüft, was die KI
 * geschrieben hat, nicht nur in der Vorschau vor dem Bestätigen.
 */
const IMPORT_LOG: LibKind = {
  kind: 'importlog',
  label: 'libraryKinds.importLog.label',
  plural: 'libraryKinds.importLog.plural',
  says: 'libraryKinds.importLog.says',
  keyed: false,
  fields: [
    { key: 'project', label: 'libraryKinds.importLog.fields.project.label', type: 'ref', to: ['project'], says: 'libraryKinds.importLog.fields.project.says' },
    { key: 'at', label: 'libraryKinds.importLog.fields.at.label', type: 'line', says: 'libraryKinds.importLog.fields.at.says' },
    { key: 'changes', label: 'libraryKinds.importLog.fields.changes.label', type: 'items', item: CHANGE_ITEM, says: 'libraryKinds.importLog.fields.changes.says' },
    /* 2026-12-23 — one import may write several records (one per work, one for the rest): the same importId; the old values to undo it. */
    { key: 'importId', label: 'libraryKinds.importLog.fields.importId.label', type: 'line', says: 'libraryKinds.importLog.fields.importId.says' },
    { key: 'undo', label: 'libraryKinds.importLog.fields.undo.label', type: 'json', says: 'libraryKinds.importLog.fields.undo.says' },
    { key: 'undoneAt', label: 'libraryKinds.importLog.fields.undoneAt.label', type: 'line', says: 'libraryKinds.importLog.fields.undoneAt.says' }
  ],
  title: (data) => str(data, 'at').slice(0, 16).replace('T', ' ') || t('libraryKinds.importLog.label'),
  sort: (entry) => str(entry.data, 'at'),
  example: { data: { project: '@niedziele-2026', at: '2026-12-06T10:00:00Z', changes: [{ id: '@r1', kind: 'node', title: 'Dzieciństwo Anny', change: 'changed', fields: 'purpose, marks' }] } } // i18n-ignore
};

/**
 * 2026-12-06 — EINE VORLAGE EINES WERKS (`scriptorium/work/workTemplate.ts`): Ebenen, Rollen, Arten der Abschnitte,
 * Regeln, Vorlagen der Einheiten und die Arten des Wissens — als JSON (`recreatio/work-template`), vom Autor oder
 * einer KI geschrieben. Fertige Vorlagen kommen mit der App; eigene stehen hier.
 */
const WORK_TEMPLATE: LibKind = {
  kind: 'worktemplate',
  label: 'libraryKinds.workTemplate.label',
  plural: 'libraryKinds.workTemplate.plural',
  says: 'libraryKinds.workTemplate.says',
  keyed: true,
  fields: [
    { key: 'name', label: 'libraryKinds.workTemplate.fields.name.label', type: 'line', says: 'libraryKinds.workTemplate.fields.name.says' },
    { key: 'says', label: 'libraryKinds.workTemplate.fields.says.label', type: 'text', says: 'libraryKinds.workTemplate.fields.says.says' },
    { key: 'doc', label: 'libraryKinds.workTemplate.fields.doc.label', type: 'text', says: 'libraryKinds.workTemplate.fields.doc.says' }
  ],
  title: (data) => str(data, 'name').trim() || t('libraryKinds.workTemplate.label'),
  sort: (entry) => str(entry.data, 'name').toLowerCase(),
  example: { key: 'moje-kazanie', data: { name: 'Moje kazanie', says: 'Temat, trzy części, tekst.', doc: '{"format":"recreatio/work-template","version":1}' } } // i18n-ignore
};

/**
 * EINE VORLAGE EINER EINHEIT: die innere Gestalt einer Art von Einheit (ein Fünf-Minuten-Kazanie: Einstieg — Schrift —
 * ein Gedanke — Beispiel — Anwendung) mit der Länge je Teil. Aus ihr entsteht ein Zyklus von N Einheiten; ändert sie
 * sich später, zeigen die Prüfungen, welche Einheiten nicht mehr passen (`templateSig`).
 */
const UNIT_TEMPLATE: LibKind = {
  kind: 'unittemplate',
  label: 'libraryKinds.unitTemplate.label',
  plural: 'libraryKinds.unitTemplate.plural',
  says: 'libraryKinds.unitTemplate.says',
  keyed: true,
  fields: [
    { key: 'name', label: 'libraryKinds.unitTemplate.fields.name.label', type: 'line', says: 'libraryKinds.unitTemplate.fields.name.says' },
    { key: 'description', label: 'libraryKinds.unitTemplate.fields.description.label', type: 'text', says: 'libraryKinds.unitTemplate.fields.description.says' },
    { key: 'role', label: 'libraryKinds.unitTemplate.fields.role.label', type: 'line', says: 'libraryKinds.unitTemplate.fields.role.says' },
    { key: 'targetWords', label: 'libraryKinds.unitTemplate.fields.targetWords.label', type: 'number', says: 'libraryKinds.unitTemplate.fields.targetWords.says' },
    { key: 'targetMinutes', label: 'libraryKinds.unitTemplate.fields.targetMinutes.label', type: 'number', says: 'libraryKinds.unitTemplate.fields.targetMinutes.says' },
    { key: 'parts', label: 'libraryKinds.unitTemplate.fields.parts.label', type: 'items', item: PART_ITEM, says: 'libraryKinds.unitTemplate.fields.parts.says' }
  ],
  title: (data) => str(data, 'name').trim() || t('libraryKinds.unitTemplate.label'),
  sort: (entry) => str(entry.data, 'name').toLowerCase(),
  example: {
    key: 'kazanie-5',
    data: {
      name: 'Kazanie 5 minut', role: 'new', targetWords: 650, targetMinutes: 5, // i18n-ignore
      parts: [
        { id: 'wstep', title: 'Wejście', kind: 'thought', words: 80 }, // i18n-ignore
        { id: 'pismo', title: 'Pismo', kind: 'quote', words: 120 }, // i18n-ignore
        { id: 'mysl', title: 'Jedna myśl', kind: 'thought', words: 250 }, // i18n-ignore
        { id: 'przyklad', title: 'Przykład', kind: 'example', words: 120 }, // i18n-ignore
        { id: 'zastosowanie', title: 'Zastosowanie', kind: 'application', words: 80 } // i18n-ignore
      ]
    }
  }
};

const PROJECT: LibKind = {
  kind: 'project',
  label: 'libraryKinds.project.label',
  plural: 'libraryKinds.project.plural',
  says: 'libraryKinds.project.says',
  keyed: true,
  fields: [
    { key: 'projectType', label: 'libraryKinds.project.fields.projectType.label', type: 'select', options: PROJECT_TYPES, get says() { return t('libraryKinds.project.fields.projectType.says', { list: PROJECT_TYPES.filter((p) => !('apart' in p)).map((p) => `"${p.value}" (${p.label})`).join(', ') }); } },
    { key: 'title', label: 'libraryKinds.project.fields.title.label', type: 'line', says: 'libraryKinds.project.fields.title.says' },
    { key: 'subtitle', label: 'libraryKinds.project.fields.subtitle.label', type: 'line', says: 'libraryKinds.project.fields.subtitle.says' },
    { key: 'description', label: 'libraryKinds.project.fields.description.label', type: 'text', says: 'libraryKinds.project.fields.description.says' },
    { key: 'outline', label: 'libraryKinds.project.fields.outline.label', type: 'outline', says: 'libraryKinds.project.fields.outline.says' },
    { key: 'status', label: 'libraryKinds.project.fields.status.label', type: 'select', options: PROJECT_STATUS, get says() { return t('libraryKinds.project.fields.status.says', { list: PROJECT_STATUS.map((p) => `"${p.value}"`).join(', ') }); } },
    { key: 'deadline', label: 'libraryKinds.project.fields.deadline.label', type: 'date', says: 'libraryKinds.project.fields.deadline.says' },
    { key: 'targetWords', label: 'libraryKinds.project.fields.targetWords.label', type: 'number', says: 'libraryKinds.project.fields.targetWords.says' },
    /* 0134 — ein Programm (der Projekt einer Schule) und die Klassen, die es verwirklichen. */
    { key: 'classes', label: 'libraryKinds.project.fields.classes.label', type: 'items', item: CLASS_ITEM, says: 'libraryKinds.project.fields.classes.says' },
    /* 2026-11-15 — DAS WERK (scriptorium/work/): Sprache, Ebenen, Dimensionen, Wege, eigene Rollen, die Wiedza des Werks, der Druck. */
    { key: 'lang', label: 'libraryKinds.project.fields.lang.label', type: 'select', options: WORK_LANGS, says: 'libraryKinds.project.fields.lang.says' },
    { key: 'levels', label: 'libraryKinds.project.fields.levels.label', type: 'items', item: LEVEL_ITEM, says: 'libraryKinds.project.fields.levels.says' },
    { key: 'dimensions', label: 'libraryKinds.project.fields.dimensions.label', type: 'items', item: DIMENSION_ITEM, says: 'libraryKinds.project.fields.dimensions.says' },
    { key: 'paths', label: 'libraryKinds.project.fields.paths.label', type: 'items', item: PATH_ITEM, says: 'libraryKinds.project.fields.paths.says' },
    { key: 'roles', label: 'libraryKinds.project.fields.roles.label', type: 'items', item: ROLE_ITEM, says: 'libraryKinds.project.fields.roles.says' },
    { key: 'knowledge', label: 'libraryKinds.project.fields.knowledge.label', type: 'items', item: BASE_ITEM, says: 'libraryKinds.project.fields.knowledge.says' },
    { key: 'latexClass', label: 'libraryKinds.project.fields.latexClass.label', type: 'select', options: LATEX_CLASSES, says: 'libraryKinds.project.fields.latexClass.says' },
    { key: 'citationStyle', label: 'libraryKinds.project.fields.citationStyle.label', type: 'select', options: CITATION_STYLES, says: 'libraryKinds.project.fields.citationStyle.says' },
    /* 2026-12-06 — DAS GANZE als oberste Stufe: was das Werk ist, für wen, warum, wie es gebaut ist; Entscheidungen, Fragen, Durchsicht. */
    { key: 'audience', label: 'libraryKinds.project.fields.audience.label', type: 'text', says: 'libraryKinds.project.fields.audience.says' },
    { key: 'purpose', label: 'libraryKinds.project.fields.purpose.label', type: 'text', says: 'libraryKinds.project.fields.purpose.says' },
    { key: 'synopsis', label: 'libraryKinds.project.fields.synopsis.label', type: 'text', says: 'libraryKinds.project.fields.synopsis.says' },
    { key: 'approach', label: 'libraryKinds.project.fields.approach.label', type: 'text', says: 'libraryKinds.project.fields.approach.says' },
    /* 2026-12-06 — der Kernwortschatz des Ganzen: die zentralen Begriffe, Personen, Orte als Einträge des Wissens. */
    { key: 'marks', label: 'libraryKinds.project.fields.marks.label', type: 'items', item: MARK_ITEM, says: 'libraryKinds.project.fields.marks.says' },
    { key: 'decisions', label: 'libraryKinds.project.fields.decisions.label', type: 'items', item: DECISION_ITEM, says: 'libraryKinds.project.fields.decisions.says' },
    { key: 'questions', label: 'libraryKinds.project.fields.questions.label', type: 'items', item: QUESTION_ITEM, says: 'libraryKinds.project.fields.questions.says' },
    { key: 'review', label: 'libraryKinds.project.fields.review.label', type: 'select', options: REVIEW_STATES, says: 'libraryKinds.project.fields.review.says' },
    { key: 'thread', label: 'libraryKinds.project.fields.thread.label', type: 'items', item: NOTE_ITEM, says: 'libraryKinds.project.fields.thread.says' },
    { key: 'acceptedSig', label: 'libraryKinds.project.fields.acceptedSig.label', type: 'line', says: 'libraryKinds.project.fields.acceptedSig.says' },
    { key: 'wordForms', label: 'libraryKinds.project.fields.wordForms.label', type: 'items', item: WORDFORM_ITEM, says: 'libraryKinds.project.fields.wordForms.says' },
    /* 2026-12-06 — die Arten der Abschnitte, die Art für Unmarkiertes, die Quellen des Ganzen, die Vorlage, aus der das Werk kam. */
    { key: 'passageKinds', label: 'libraryKinds.project.fields.passageKinds.label', type: 'items', item: PASSAGE_KIND_ITEM, says: 'libraryKinds.project.fields.passageKinds.says' },
    { key: 'defaultKind', label: 'libraryKinds.project.fields.defaultKind.label', type: 'line', says: 'libraryKinds.project.fields.defaultKind.says' },
    { key: 'sources', label: 'libraryKinds.project.fields.sources.label', type: 'items', item: SOURCE_ITEM, says: 'libraryKinds.project.fields.sources.says' },
    { key: 'workTemplate', label: 'libraryKinds.project.fields.workTemplate.label', type: 'line', says: 'libraryKinds.project.fields.workTemplate.says' },
    { key: 'knowledgeProblem', label: 'libraryKinds.project.fields.knowledgeProblem.label', type: 'text', says: 'libraryKinds.project.fields.knowledgeProblem.says' },
    /* 2026-12-20 — GEMEINSAMES, EINMAL GESAGT: gilt für jedes Kazanie unter dieser Stelle und steht auch öffentlich dort. */
    { key: 'intro', label: 'libraryKinds.shared.intro.label', type: 'markup', says: 'libraryKinds.shared.intro.says' },
    { key: 'konspekt', label: 'libraryKinds.shared.konspekt.label', type: 'markup', says: 'libraryKinds.shared.konspekt.says' },
    { key: 'readings', label: 'libraryKinds.shared.readings.label', type: 'line', says: 'libraryKinds.shared.readings.says' },
    { key: 'terms', label: 'libraryKinds.shared.terms.label', type: 'items', item: TERM_ITEM, says: 'libraryKinds.shared.terms.says' },
    { key: 'materials', label: 'libraryKinds.shared.materials.label', type: 'items', item: MATERIAL_ITEM, says: 'libraryKinds.shared.materials.says' },
    { key: 'kinds', label: 'libraryKinds.shared.kinds.label', type: 'tags', options: SERMON_KINDS, says: 'libraryKinds.shared.kinds.says' },
    { key: 'topics', label: 'libraryKinds.shared.topics.label', type: 'tags', says: 'libraryKinds.shared.topics.says' },
    /* 2026-12-23 — the picture of the whole series, and the strands of a booklet (its own kinds of sections, `## … {strand=key}`). */
    { key: 'picture', label: 'libraryKinds.shared.picture.label', type: 'object', item: PICTURE_ITEM, says: 'libraryKinds.shared.picture.says' },
    { key: 'strands', label: 'libraryKinds.project.fields.strands.label', type: 'items', item: STRAND_ITEM, says: 'libraryKinds.project.fields.strands.says' },
    /* 2026-12-25 — an index: how it leads in (one index per entrance); the draft of a new version of this project. */
    {
      key: 'entrance', label: 'libraryKinds.project.fields.entrance.label', type: 'select', options: INDEX_ENTRANCES, when: (d) => str(d, 'projectType') === 'index',
      get says() { return t('libraryKinds.project.fields.entrance.says', { list: INDEX_ENTRANCES.map((e) => `"${e.value}" (${e.label})`).join(', ') }); }
    },
    { key: 'formOrder', label: 'libraryKinds.project.fields.formOrder.label', type: 'select', options: FORM_ORDERS, says: 'libraryKinds.project.fields.formOrder.says', apart: true },
    { key: 'revises', label: 'libraryKinds.shared.revises.label', type: 'ref', to: ['project'], says: 'libraryKinds.shared.revises.says' }
  ],
  title: (data) => str(data, 'title').trim() || t('libraryKinds.project.label'),
  sort: (entry) => str(entry.data, 'title').toLowerCase(),
  example: {
    key: 'niedziele-2026',
    data: {
      projectType: 'series', title: 'Niedziele 2026', description: 'Kazania niedzielne roku B.', // i18n-ignore
      outline: [{ heading: 'Lipiec' }, { text: '@kazanie-chleb' }], status: 'writing' // i18n-ignore
    }
  }
};

/* 2026-10-23 (Schritt 5) — KEINE THEMEN MEHR, nirgends: Ordnung geben eigene Rodzaje in Nauka
 * („Tajemnica", „Obszar"), verbunden über Verweisfelder. Alte Einträge der Art `topic` stehen
 * unter „Stare wpisy" (Bibliothek, Skryptorium, Nauka). Den Komentarz gibt es seit Schritt 4
 * nicht mehr: er ist ein eigener Rodzaj in Nauka mit einem Feld `blocks`. */

/* -- Rodzaje tekstów (2026-10-23): eigene Felder eines Textes ------------------------------------
 * Ein Rodzaj tekstu (Art `texttype`) gehört dem Besitzer des Skryptorium: ein Name und die
 * Felder, die jeder Text dieses Rodzaju zusätzlich hat — beschrieben wie die
 * Felder eines Rodzaj in Nauka (`FieldDef`) und mit DEMSELBEN Editor bearbeitet
 * (`cogita/KindForm.tsx`). Ein Feld kann auf Einträge in Nauka zeigen („Kazanie
 * maryjne": Tajemnica, Obszar). Die festen Felder eines Textes bleiben; ihre
 * Schlüssel sind vergeben (`scriptorium/textTypes.ts`). */

const TEXT_TYPE: LibKind = {
  /* Gespeichert als Wort aus Kleinbuchstaben — wie jede Art beim Dienst (`IsKind`). */
  kind: 'texttype',
  label: 'libraryKinds.textType.label',
  plural: 'libraryKinds.textType.plural',
  says: 'libraryKinds.textType.says',
  keyed: true,
  fields: [
    { key: 'name', label: 'libraryKinds.textType.fields.name.label', type: 'line', says: 'libraryKinds.textType.fields.name.says' },
    { key: 'description', label: 'libraryKinds.textType.fields.description.label', type: 'text', says: 'libraryKinds.textType.fields.description.says' },
    {
      key: 'fields', label: 'libraryKinds.textType.fields.fields.label', type: 'fields',
      says: 'libraryKinds.textType.fields.fields.says'
    }
  ],
  title: (data) => str(data, 'name').trim() || t('libraryKinds.textType.label'),
  sort: (entry) => str(entry.data, 'name').toLowerCase(),
  example: {
    key: 'kazanie-maryjne',
    data: {
      name: 'Kazanie maryjne',
      description: 'Kazania o tajemnicach różańca w obszarach życia Maryi.', // i18n-ignore
      fields: [
        { key: 'tajemnica', label: 'Tajemnica', type: 'ref', to: ['Tajemnica'], says: 'Która tajemnica różańca' }, // i18n-ignore
        { key: 'obszar', label: 'Obszar', type: 'ref', to: ['Obszar'], says: 'Który obszar życia Maryi' } // i18n-ignore
      ]
    }
  }
};

/**
 * 2026-12-20 — EINE VERÖFFENTLICHUNG (`scriptorium/sermons/publish.ts`): die öffentliche Fassung eines Kazanie oder einer
 * Struktur, im Browser aus einer Liste erlaubter Felder gebaut und im Skryptorium eines öffentlichen Bereichs gespeichert.
 * Das Original bleibt, wo es ist; `content` ist die Fassung als Ganzes — sie wird nie von Hand, nie von einem Import geschrieben.
 */
const PUBLICATION: LibKind = {
  kind: 'publication',
  label: 'libraryKinds.publication.label',
  plural: 'libraryKinds.publication.plural',
  says: 'libraryKinds.publication.says',
  keyed: false,
  fields: [
    { key: 'of', label: 'libraryKinds.publication.fields.of.label', type: 'line', says: 'libraryKinds.publication.fields.of.says' },
    { key: 'title', label: 'libraryKinds.publication.fields.title.label', type: 'line', says: 'libraryKinds.publication.fields.title.says' },
    { key: 'date', label: 'libraryKinds.publication.fields.date.label', type: 'date', says: 'libraryKinds.publication.fields.date.says' },
    { key: 'publishedAt', label: 'libraryKinds.publication.fields.publishedAt.label', type: 'line', says: 'libraryKinds.publication.fields.publishedAt.says' },
    { key: 'source', label: 'libraryKinds.publication.fields.source.label', type: 'line', says: 'libraryKinds.publication.fields.source.says' },
    { key: 'files', label: 'libraryKinds.publication.fields.files.label', type: 'items', item: [
      { key: 'from', label: 'libraryKinds.publicationFile.from.label', type: 'line', says: 'libraryKinds.publicationFile.from.says' },
      { key: 'file', label: 'libraryKinds.publicationFile.file.label', type: 'media', says: 'libraryKinds.publicationFile.file.says' }
    ], says: 'libraryKinds.publication.fields.files.says' }
  ],
  title: (data) => str(data, 'title').trim() || t('libraryKinds.publication.label'),
  sort: (entry) => `${str(entry.data, 'date') || '0000-00-00'} ${str(entry.data, 'title').toLowerCase().slice(0, 50)}`,
  example: { data: { of: 'text', title: 'Chleb, który daje życie', date: '2026-08-02' } } // i18n-ignore
};

/* -- 2026-12-23: a place of service — where the author was, from when to when; a text without its own place gets the station of its date. */

const STATION: LibKind = {
  kind: 'station',
  label: 'libraryKinds.station.label',
  plural: 'libraryKinds.station.plural',
  says: 'libraryKinds.station.says',
  keyed: true,
  fields: [
    { key: 'place', label: 'libraryKinds.station.fields.place.label', type: 'line', says: 'libraryKinds.station.fields.place.says' },
    { key: 'parish', label: 'libraryKinds.station.fields.parish.label', type: 'line', says: 'libraryKinds.station.fields.parish.says' },
    { key: 'from', label: 'libraryKinds.station.fields.from.label', type: 'date', says: 'libraryKinds.station.fields.from.says' },
    { key: 'to', label: 'libraryKinds.station.fields.to.label', type: 'date', says: 'libraryKinds.station.fields.to.says' },
    { key: 'role', label: 'libraryKinds.station.fields.role.label', type: 'select', options: STATION_ROLES, says: 'libraryKinds.station.fields.role.says' },
    { key: 'note', label: 'libraryKinds.station.fields.note.label', type: 'text', says: 'libraryKinds.station.fields.note.says' },
    { key: 'picture', label: 'libraryKinds.shared.picture.label', type: 'object', item: PICTURE_ITEM, says: 'libraryKinds.shared.picture.says' }
  ],
  /* 2026-12-25 — `parish` may be the address of an area (`area:<id>`): its name is sealed, so the title names only the place. */
  title: (data) => [str(data, 'place').trim(), addressTarget(str(data, 'parish')) === null ? str(data, 'parish').trim() : ''].filter((s) => s !== '').join(', ') || t('libraryKinds.station.label'),
  sort: (entry) => `${str(entry.data, 'from') || '0000-00-00'} ${str(entry.data, 'place').toLowerCase().slice(0, 40)}`,
  example: {
    key: 'mistrzowice',
    data: { place: 'Kraków-Mistrzowice', parish: 'św. Maksymiliana', from: '2018-08-25', to: '2021-08-24', role: 'vicar' } // i18n-ignore
  }
};

/*
 * 2026-11-05 — DIE TEXTE DER ARTEN stehen in `locales/<lang>/libraryKinds.json`: oben steht je ein Schlüssel
 * ('libraryKinds.…'), hier wird daraus ein Getter, der beim Lesen übersetzt — `kind.label`, `field.says`,
 * `option.label` bleiben Texte für jeden, der sie liest.
 */
const LOCALIZED = new Set(['label', 'plural', 'says', 'hint']);
function localize(node: unknown, seen = new Set<object>()): void {
  if (typeof node !== 'object' || node === null || seen.has(node)) return;
  seen.add(node);
  for (const [prop, desc] of Object.entries(Object.getOwnPropertyDescriptors(node))) {
    if (!('value' in desc)) continue;
    const value: unknown = desc.value;
    if (LOCALIZED.has(prop) && typeof value === 'string' && /^(?:libraryKinds|versionKinds|passageKinds|cite|common)\./.test(value)) {
      Object.defineProperty(node, prop, { get: () => t(value), enumerable: true, configurable: true });
    } else if (typeof value === 'object' && prop !== 'data') localize(value, seen);
  }
}
localize([PERSON, WORK, QUOTE, TEXT, DELIVERY, PROJECT, TEXT_TYPE, NODE, RULE, UNIT_TEMPLATE, WORK_TYPES, TRACK_ROLES, BINDINGS, TEXT_STATUS, POINT_KINDS, COVERAGE_STATES, LESSON_STATES, PROJECT_TYPES, FORM_ORDERS, FORM_BLOCKS, PROJECT_STATUS,
  WORK_LANGS, LATEX_LEVELS, LATEX_CLASSES, CITATION_STYLES, NODE_ROLES, ROLE_BRINGS, NODE_STATUS, MARK_ROLES, RULE_WEIGHTS, RULE_CHECKS, YES_NO, GAP_KINDS, REVIEW_STATES, NOTE_AUTHORS, MARK_HOW, CHANGE_KINDS, IMPORT_LOG,
  WORK_TEMPLATE, REF_NEEDS, REF_TOS, PASSAGE_VERDICTS, PASSAGE_COLOR_OPTIONS,
  PUBLICATION, SERMON_KINDS, AUDIENCES, LIT_CYCLES, MATERIAL_KINDS, PARALLEL_KINDS, CORRECTION_KINDS, TERM_KINDS,
  STATION, COMPANION_ROLES, TEXT_ORIGINS, FICTION_KINDS, TEXT_USES, BOARD_LINK_KINDS, IMPROVE_KINDS, IMPROVE_STATES, STATION_ROLES]);

/** Die Bibliothek (2026-10-23): nur Quellen — in dieser Reihenfolge stehen ihre Reiter. */
export const LIBRARY_KINDS: readonly LibKind[] = [WORK, QUOTE, PERSON];

/**
 * Das Skryptorium (2026-10-23): das Schreiben — Texte, Wygłoszenia, Projekte und die eigenen Rodzaje tekstów;
 * 2026-11-15 dazu die Struktur eines Werks (Knoten), Regeln und Vorlagen von Einheiten.
 */
export const WRITING_KINDS: readonly LibKind[] = [TEXT, DELIVERY, PROJECT, TEXT_TYPE, NODE, RULE, UNIT_TEMPLATE, IMPORT_LOG, WORK_TEMPLATE, STATION];

/** 2026-12-20 — eine Angabe ohne Eintrag: in einer Veröffentlichung steht, WORAUS zitiert wird, nie der Eintrag selbst. */
export const WITHHELD = 'withheld';
export const isWithheld = (entry: LibEntry): boolean => entry.data[WITHHELD] === 'yes';

/** 2026-12-20 — abgeleitet, nicht geschrieben: kein Import, kein Export, keine Abschrift für AI, keine Liste der Texte. */
export const PUBLICATION_KIND = 'publication';

/**
 * 2026-12-23 — THE TRASH OF THE SCRIPTORIUM („Kosz", `scriptorium/trash.ts`): an entry an import (or its undo) removed, whole — its
 * id, kind, key, data and version — and the files it had. Restored, the entry comes back under its own id, so every reference works
 * again. Its files belong to the trash entry until then: emptying the trash is the only real deletion. Like a publication: made by
 * the app, never imported or exported, not in the AI copy, not in search.
 */
const TRASH: LibKind = {
  kind: 'trash',
  label: 'libraryKinds.trash.label',
  plural: 'libraryKinds.trash.plural',
  says: 'libraryKinds.trash.says',
  keyed: false,
  fields: [
    { key: 'of', label: 'libraryKinds.trash.fields.of.label', type: 'line', says: 'libraryKinds.trash.fields.of.says' },
    { key: 'title', label: 'libraryKinds.trash.fields.title.label', type: 'line', says: 'libraryKinds.trash.fields.title.says' },
    { key: 'removedAt', label: 'libraryKinds.trash.fields.removedAt.label', type: 'line', says: 'libraryKinds.trash.fields.removedAt.says' },
    { key: 'reason', label: 'libraryKinds.trash.fields.reason.label', type: 'line', says: 'libraryKinds.trash.fields.reason.says' },
    { key: 'importId', label: 'libraryKinds.trash.fields.importId.label', type: 'line', says: 'libraryKinds.trash.fields.importId.says' },
    { key: 'mergedInto', label: 'libraryKinds.trash.fields.mergedInto.label', type: 'line', says: 'libraryKinds.trash.fields.mergedInto.says' },
    { key: 'entry', label: 'libraryKinds.trash.fields.entry.label', type: 'json', says: 'libraryKinds.trash.fields.entry.says' },
    { key: 'files', label: 'libraryKinds.trash.fields.files.label', type: 'items', item: [
      { key: 'file', label: 'libraryKinds.trash.fields.file.label', type: 'media', says: 'libraryKinds.trash.fields.file.says' }
    ], says: 'libraryKinds.trash.fields.files.says' }
  ],
  title: (data) => str(data, 'title').trim() || t('libraryKinds.trash.label'),
  sort: (entry) => str(entry.data, 'removedAt'),
  example: { data: { of: 'text', title: 'Chleb, który daje życie', removedAt: '2026-12-23T10:00:00Z', reason: 'import' } } // i18n-ignore
};
localize([TRASH]);

/**
 * 2026-12-25 (order „Circles", packages 3 and 5) — AN ADDITION of a narrower circle to a thing of a wider one (`additions.ts`):
 * `of` names the thing (a name of a wider part of the same import, or a stored one), the rest is what the table `ADDABLE` allows.
 * A kind of its own so that the Library and Scriptorium imports take it; never a tab of its own (the lists show it at its thing).
 */
export const ADDITION: LibKind = {
  kind: 'addition',
  label: 'libraryKinds.addition.label',
  plural: 'libraryKinds.addition.plural',
  says: 'libraryKinds.addition.says',
  keyed: false,
  fields: [
    { key: 'of', label: 'libraryKinds.addition.fields.of.label', type: 'ref', says: 'libraryKinds.addition.fields.of.says' },
    { key: 'fields', label: 'libraryKinds.addition.fields.fields.label', type: 'json', says: 'libraryKinds.addition.fields.fields.says' },
    { key: 'items', label: 'libraryKinds.addition.fields.items.label', type: 'json', says: 'libraryKinds.addition.fields.items.says' },
    { key: 'fill', label: 'libraryKinds.addition.fields.fill.label', type: 'json', says: 'libraryKinds.addition.fields.fill.says' },
    { key: 'note', label: 'libraryKinds.addition.fields.note.label', type: 'markup', says: 'libraryKinds.addition.fields.note.says' }
  ],
  title: (data, look) => { const of = look.get(str(data, 'of')); return of === undefined ? t('libraryKinds.addition.label') : `${t('libraryKinds.addition.label')}: ${entryTitle(of, look)}`; },
  sort: (entry) => str(entry.data, 'of'),
  example: { data: { of: '@meeting-1', fill: { leaflet: 'Words of the leaflet (made up).' }, note: 'For the participants.' } } // i18n-ignore
};
localize([ADDITION]);
localize([...VERSION_KINDS, PASSAGE]);

/**
 * 2026-12-31 — THE PICTURES OF A SOURCE TEXT (`figures/figures.ts`): one entry beside the text, in the same library. A kind the app knows so that the
 * files go along when the entry moves and go away when it is deleted; never a tab of its own, never in the export of the library, never in a copy for AI.
 */
export const FIGURES_KIND = 'figures';
const FIGURES: LibKind = {
  kind: FIGURES_KIND,
  label: 'libraryKinds.figures.label',
  plural: 'libraryKinds.figures.plural',
  says: 'libraryKinds.figures.says',
  keyed: false,
  fields: [
    { key: 'text', label: 'libraryKinds.figures.fields.text.label', type: 'ref', says: 'libraryKinds.figures.fields.text.says' },
    { key: 'items', label: 'libraryKinds.figures.fields.items.label', type: 'items', item: [
      { key: 'part', label: 'libraryKinds.figures.fields.part.label', type: 'line', says: 'libraryKinds.figures.fields.part.says' },
      { key: 'label', label: 'libraryKinds.figures.fields.label.label', type: 'line', says: 'libraryKinds.figures.fields.label.says' },
      { key: 'name', label: 'libraryKinds.figures.fields.name.label', type: 'line', says: 'libraryKinds.figures.fields.name.says' },
      { key: 'file', label: 'libraryKinds.figures.fields.file.label', type: 'media', says: 'libraryKinds.figures.fields.file.says' },
      { key: 'credit', label: 'libraryKinds.figures.fields.credit.label', type: 'line', says: 'libraryKinds.figures.fields.credit.says' }
    ], says: 'libraryKinds.figures.fields.items.says' }
  ],
  title: () => t('libraryKinds.figures.label'),
  sort: (entry) => str(entry.data, 'text'),
  example: { data: { text: 'text', items: [{ id: 'f1', part: 'part', n: 1, mark: '', label: 'Rys. 6.4', name: 'images/f6-4.png' }] } } // i18n-ignore
};
localize([FIGURES]);

/**
 * The rights of one thing (`rights/rights.ts`): a record beside a source, a text, a part of it, a picture or a file. Written and shown only on the page
 * "Rights"; the service gets a plain mark with the same save (0172).
 */
export const RIGHTS: LibKind = {
  kind: RIGHTS_KIND,
  label: 'libraryKinds.rights.label',
  plural: 'libraryKinds.rights.plural',
  says: 'libraryKinds.rights.says',
  keyed: false,
  fields: [
    { key: 'of', label: 'libraryKinds.rights.fields.of.label', type: 'ref', says: 'libraryKinds.rights.fields.of.says' },
    { key: 'item', label: 'libraryKinds.rights.fields.item.label', type: 'line', says: 'libraryKinds.rights.fields.item.says' },
    { key: 'state', label: 'libraryKinds.rights.fields.state.label', type: 'line', says: 'libraryKinds.rights.fields.state.says' },
    { key: 'why', label: 'libraryKinds.rights.fields.why.label', type: 'line', says: 'libraryKinds.rights.fields.why.says' },
    { key: 'licence', label: 'libraryKinds.rights.fields.licence.label', type: 'line', says: 'libraryKinds.rights.fields.licence.says' },
    { key: 'from', label: 'libraryKinds.rights.fields.from.label', type: 'line', says: 'libraryKinds.rights.fields.from.says' },
    { key: 'for', label: 'libraryKinds.rights.fields.for.label', type: 'line', says: 'libraryKinds.rights.fields.for.says' },
    { key: 'until', label: 'libraryKinds.rights.fields.until.label', type: 'line', says: 'libraryKinds.rights.fields.until.says' },
    { key: 'uses', label: 'libraryKinds.rights.fields.uses.label', type: 'json', says: 'libraryKinds.rights.fields.uses.says' },
    { key: 'by', label: 'libraryKinds.rights.fields.by.label', type: 'line', says: 'libraryKinds.rights.fields.by.says' },
    { key: 'on', label: 'libraryKinds.rights.fields.on.label', type: 'line', says: 'libraryKinds.rights.fields.on.says' },
    { key: 'run', label: 'libraryKinds.rights.fields.run.label', type: 'line', says: 'libraryKinds.rights.fields.run.says' },
    { key: 'undo', label: 'libraryKinds.rights.fields.undo.label', type: 'json', says: 'libraryKinds.rights.fields.undo.says' }
  ],
  title: (data, look) => { const of = look.get(str(data, 'of')); return of === undefined ? t('libraryKinds.rights.label') : `${t('libraryKinds.rights.label')}: ${entryTitle(of, look)}`; },
  sort: (entry) => str(entry.data, 'of'),
  example: { data: { of: '@opowiesci1899', state: 'free', why: 'years', uses: ['read', 'live', 'print', 'class', 'public', 'assistant'], by: 'list', on: '2026-12-31' } } // i18n-ignore
};
localize([RIGHTS]);

/** Alle Arten, die diese Fassung kennt — gelesen, zitiert und gezeigt wird über die Teile hinweg. */
export const KINDS: readonly LibKind[] = [...WRITING_KINDS, PUBLICATION, TRASH, ADDITION, ...VERSION_KINDS, PASSAGE, FIGURES, RIGHTS, ...LIBRARY_KINDS, ...LITURGY_KINDS];

export const isLibraryKind = (kind: string): boolean => LIBRARY_KINDS.some((k) => k.kind === kind);
export const isWritingKind = (kind: string): boolean => WRITING_KINDS.some((k) => k.kind === kind);

const BY_KIND = new Map(KINDS.map((one) => [one.kind, one]));

export const kindOf = (kind: string): LibKind | undefined => BY_KIND.get(kind);

/** Der Name eines Eintrags — gleich welcher Art. */
export function entryTitle(entry: LibEntry, look: Lookup): string {
  const def = kindOf(entry.kind);
  if (def !== undefined) return def.title(entry.data, look);
  /* 2026-10-22 (Schritt 11) — ein Eintrag einer Baza wiedzy (ein Słowo, ein Widok): sein Name aus den Daten. */
  for (const key of ['name', 'title', 'tekst', 'text', 'nazwa', 'word', 'slowo']) {
    const value = str(entry.data, key).trim();
    if (value !== '') return value.length > 80 ? `${value.slice(0, 79)}…` : value;
  }
  /* 2026-10-23 — eine Aussage (ein Rodzaj mit Feld `blocks`, z. B. ein Komentarz): ihre Teza. */
  const said = blocksTitle(statementBlocks(entry, look));
  if (said !== '') return said;
  return entry.kind;
}

export function entrySort(entry: LibEntry, look: Lookup): string {
  return (kindOf(entry.kind)?.sort(entry, look) ?? '').slice(0, 64);
}

/** Worauf ein Eintrag in seinen Feldern zeigt (Verweise in einem Text kommen aus `libraryMarkup`). */
export function fieldRefs(entry: LibEntry): string[] {
  if (entry.kind.startsWith('lit_')) return Array.isArray(entry.data._refs) ? entry.data._refs.filter((id): id is string => typeof id === 'string') : [];
  const def = kindOf(entry.kind);
  if (def === undefined) return [];
  const out: string[] = [];
  for (const field of def.fields) {
    if (field.type === 'ref' || field.type === 'refs') out.push(...ids(entry.data, field.key));
    if (field.type === 'outline') for (const item of outline(entry.data, field.key)) if ('text' in item) out.push(item.text);
    /* 2026-12-31 — the words a version or a place of an arrangement points at */
    if (field.type === 'object') { const one = entry.data[field.key]; if (typeof one === 'object' && one !== null) for (const sub of field.item ?? []) if (sub.type === 'ref') out.push(...ids(one as EntryData, sub.key)); }
    if (field.type === 'items') {
      const within = (subs: readonly LibField[] | undefined, item: Record<string, unknown>): void => { for (const sub of subs ?? []) { if (sub.type === 'ref' || sub.type === 'refs') out.push(...ids(item, sub.key)); else if (sub.type === 'items') for (const one of itemsOf(item, sub.key)) within(sub.item, one); } };
      for (const item of itemsOf(entry.data, field.key)) within(field.item, item);
    }
    if (field.type === 'blocks') out.push(...blockRefs(blocksOf(entry.data, field.key)).map((r) => r.ref));
  }
  return [...new Set(out)];
}

/**
 * 2026-10-21 — ALLES, WAS EIN EINTRAG IM ZAPIS TRÄGT: die Felder und die
 * Unterfelder (die Punkte eines Plans, „co doszło" eines Wygłoszenia). Wer
 * Quellen sucht — Rückverweise, Veröffentlichung, Bibliografie, LaTeX —,
 * liest hier, nicht Feld für Feld.
 */
export function markupsOf(entry: LibEntry): string[] {
  const def = kindOf(entry.kind);
  if (def === undefined) return [];
  const out: string[] = [];
  for (const field of def.fields) {
    if (field.type === 'markup') out.push(str(entry.data, field.key));
    if (field.type === 'blocks') out.push(...blockMarkups(blocksOf(entry.data, field.key)));
    if (field.type !== 'items') continue;
    for (const item of itemsOf(entry.data, field.key)) {
      for (const sub of field.item ?? []) if (sub.type === 'markup') out.push(str(item, sub.key));
    }
  }
  return out.filter((one) => one.trim() !== '');
}

/* -- 2026-10-22: Kennungen im Speicher, Schlüssel im Editor ----------------------------------- */

/**
 * Wohin ein Verweis im Zapis zeigt. Gespeichert steht eine Kennung (sie
 * ändert sich nie); getippt, im JSON und in alten Texten ein Schlüssel. Beide
 * gelten — die Kennung zuerst.
 */
export function refTarget(look: Lookup, token: string): LibEntry | undefined {
  return look.get(token) ?? look.byKey(token);
}

/**
 * 2026-10-22 — ZITIERT WIRD NUR, WAS VON AUSSEN KOMMT: ein Werk (auch ein
 * Lexikon: ein Werk mit dem Stichwort als Stelle), ein Zitat, eine Person —
 * das wird eine Fussnote. Die eigenen Einträge (Texte, Komentarze, Themen,
 * Projekte, Wygłoszenia, Einträge der Bazy wiedzy) werden verlinkt oder
 * eingebettet, nie zitiert. Ein Ziel, das dieser Leser nicht lesen kann,
 * bleibt eine Fussnote „[brak źródła]" (man sieht, dass da etwas ist — mehr nicht).
 */
export const SOURCE_KINDS: ReadonlySet<string> = new Set(['work', 'quote', 'person']);

export const isSource = (entry: LibEntry | undefined): boolean => entry === undefined || SOURCE_KINDS.has(entry.kind);

/** Wie ein eigener Eintrag im Text heisst (der Link). */
export const ownTitle = (entry: LibEntry, look: Lookup): string => look.title?.(entry) ?? entryTitle(entry, look);

/** Für den Speicher: ein Schlüssel, der aufgeht, wird seine Kennung; was nicht aufgeht, bleibt, wie es getippt ist. */
export const storedText = (text: string, look: Lookup): string =>
  mapRefTokens(text, (token) => (look.get(token) !== undefined ? token : (look.byKey(token)?.id ?? token)));

/**
 * Für den Editor, das JSON, die Polecenia: eine Kennung wird ihr Schlüssel —
 * aber nur, wenn dieser Schlüssel von hier aus wieder genau diesen Eintrag
 * findet (zwei Bibliotheken können denselben Schlüssel haben). Sonst bleibt
 * die Kennung stehen; der Text zeigt dann weiter genau dorthin.
 */
export const shownText = (text: string, look: Lookup): string =>
  mapRefTokens(text, (token) => {
    const entry = look.get(token);
    return entry === undefined ? token : calledIn(entry, look, token);
  });

/**
 * 2027-01-01 — A DELIVERY HAS NO KEY: in a text it is called by the key of its sermon and its day, "pasterz:2026-03-08". Nothing of this is stored (stored
 * is the id, as ever); the store finds it again (`saidOn`). Without a day, or with two on one day, there is no such name, and the id stands.
 */
function dayName(entry: LibEntry, look: Lookup): string | undefined {
  const date = entry.kind === 'delivery' ? str(entry.data, 'date') : '', key = date === '' ? undefined : look.get(ids(entry.data, 'texts')[0] ?? '')?.key;
  return key === undefined || !DAY_NAME.test(`${key}:${date}`) || !isKey(`${key}:${date}`) ? undefined : `${key}:${date}`;
}
const DAY_NAME = /^(.+):(\d{4}-\d{2}-\d{2})$/;
/** The one delivery such a name means. Not by the list of who points where: that list asks for names itself while it is made. */
export function saidOn(name: string, text: (key: string) => LibEntry | undefined, all: () => readonly LibEntry[]): LibEntry | undefined {
  const m = DAY_NAME.exec(name), of = m === null ? undefined : text(m[1]!);
  const hits = of === undefined ? [] : all().filter((e) => e.kind === 'delivery' && str(e.data, 'date') === m![2] && ids(e.data, 'texts')[0] === of.id);
  return hits.length === 1 ? hits[0] : undefined;
}
/** How an entry is called in a text that is written here: its key, a delivery by its day, otherwise (or where that name means another one) its id. */
export function calledIn(entry: LibEntry, look: Lookup, id = entry.id): string {
  const name = entry.key ?? dayName(entry, look);
  return name !== undefined && look.byKey(name)?.id === entry.id ? name : id;
}

/** `nowy/<Art>/work=<id>&…` — ein neuer Eintrag mit schon gewählten Feldern (Bibliothek und Skriptorium). */
export function presetFrom(part: string | undefined): Record<string, unknown> {
  if (part === undefined) return {};
  const out: Record<string, unknown> = {};
  for (const pair of part.split('&')) {
    const [k, v] = pair.split('=');
    if (k !== undefined && v !== undefined && /^[a-z]+$/i.test(k)) out[k] = decodeURIComponent(v);
  }
  return out;
}

/**
 * Jeder Zapis eines Eintrags durch `fn`: die Felder, die Unterfelder (die
 * Punkte eines Plans, „co doszło"), die Absätze und Textstücke eines
 * Komentarza. Was sich nicht ändert, bleibt dasselbe Objekt.
 */
export function mapMarkups(kind: string, data: EntryData, fn: (text: string) => string): EntryData {
  const def = kindOf(kind);
  if (def === undefined) return data;
  let out: EntryData | null = null;
  const set = (key: string, value: unknown) => { out ??= { ...data }; out[key] = value; };

  for (const field of def.fields) {
    const value = data[field.key];
    if (field.type === 'markup' && typeof value === 'string') {
      const next = fn(value);
      if (next !== value) set(field.key, next);
    } else if (field.type === 'items' && Array.isArray(value)) {
      const subs = (field.item ?? []).filter((sub) => sub.type === 'markup');
      if (subs.length === 0) continue;
      let changed = false;
      const items = value.map((raw) => {
        if (!isObject(raw)) return raw;
        let item = raw;
        for (const sub of subs) {
          const text = item[sub.key];
          if (typeof text !== 'string') continue;
          const next = fn(text);
          if (next !== text) { item = { ...item, [sub.key]: next }; changed = true; }
        }
        return item;
      });
      if (changed) set(field.key, items);
    } else if (field.type === 'blocks' && Array.isArray(value)) {
      let changed = false;
      const run = (raw: unknown): unknown => {
        if (typeof raw === 'string') { const next = fn(raw); if (next !== raw) changed = true; return next; }
        if (isObject(raw) && typeof raw.text === 'string') { const next = fn(raw.text); if (next !== raw.text) { changed = true; return { ...raw, text: next }; } }
        return raw;
      };
      const cell = (raw: unknown): unknown => (Array.isArray(raw) ? raw.map(run) : run(raw));
      const blocks = value.map((raw) => {
        if (!isObject(raw)) return raw;
        if (typeof raw.text === 'string' && raw.type === 'paragraph') { const next = fn(raw.text); if (next !== raw.text) { changed = true; return { ...raw, text: next }; } return raw; }
        if (Array.isArray(raw.items)) return { ...raw, items: raw.items.map(cell) };
        if (Array.isArray(raw.rows)) return { ...raw, rows: raw.rows.map((row) => (Array.isArray(row) ? row.map(cell) : cell(row))) };
        return raw;
      });
      if (changed) set(field.key, blocks);
    }
  }
  return out ?? data;
}

/** Ein ganzer Eintrag für den Speicher (Kennungen) … */
export const storedMarkup = (kind: string, data: EntryData, look: Lookup): EntryData => mapMarkups(kind, data, (text) => storedText(text, look));

/** … und für den Editor und das JSON (Schlüssel, wo sie eindeutig sind). */
export const shownMarkup = (kind: string, data: EntryData, look: Lookup): EntryData => mapMarkups(kind, data, (text) => shownText(text, look));

/**
 * ALTE SCHLÜSSEL (2026-10-22): wer einen Schlüssel ändert, behält den alten als
 * zweiten (`_aliases` in den Daten). Ein Text, der noch den alten nennt (aus
 * einer JSON-Datei, aus der Zeit vor den Kennungen, aus einer Bibliothek, die
 * man nicht ändern darf), findet den Eintrag weiter.
 */
export const ALIASES = '_aliases';

export function aliasesOf(data: EntryData): string[] {
  const value = data[ALIASES];
  return Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string' && isKey(one)) : [];
}

/** Die alten Schlüssel nach einer Änderung: der bisherige kommt dazu, der neue nicht; jeder einmal, höchstens zehn. */
export function nextAliases(previousKey: string | undefined, nextKey: string | undefined, given: readonly string[]): string[] {
  const all = [...given, ...(previousKey !== undefined && previousKey !== nextKey ? [previousKey] : [])];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const one of all) {
    const low = one.toLowerCase();
    if ((nextKey !== undefined && low === nextKey.toLowerCase()) || seen.has(low)) continue;
    seen.add(low);
    out.push(one);
  }
  return out.slice(-10);
}

/** Wörter eines Textes — ohne Zeichen des Zapis, ohne Verweise. */
export function wordCount(text: string): number {
  const plain = placeWords(text).replace(/\[\[([^\]|]*)\|@[^\]]*\]\]/g, ' $1 ').replace(/\[@[^\]]*\]/g, ' ').replace(/!\[@[^\]]*\]/g, ' ').replace(/[#>*_`[\]()^-]/g, ' ');
  const words = plain.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu);
  return words === null ? 0 : words.length;
}

/* -- Zitierschlüssel ------------------------------------------------------------------------- */

const firstWord = (text: string): string => slug(text).split('-').find((w) => w.length > 2) ?? slug(text).split('-')[0] ?? '';

/** Ein Vorschlag für den Schlüssel — noch nicht eindeutig gemacht. */
export function suggestKey(entry: LibEntry, look: Lookup): string {
  const data = entry.data;
  switch (entry.kind) {
    case 'person':
      return slug(str(data, 'surname') || personName(data)).slice(0, 40) || 'osoba';
    case 'work': {
      if (str(data, 'workType') === 'bible') return slug(str(data, 'siglum')) || 'biblia';
      /* 2026-10-26 — Musik nach dem Komponisten (ein Nagranie ohne ihn nach dem Titel). */
      const author = look.get(ids(data, isMusic(data) ? 'composers' : 'authors')[0] ?? '');
      const who = author === undefined ? firstWord(str(data, 'title')) : slug(str(author.data, 'surname') || personName(author.data)).split('-').pop() ?? '';
      const year = (str(data, 'year').match(/\d{4}/) ?? [''])[0];
      return `${who || 'zrodlo'}${year}`.slice(0, 40);
    }
    case 'quote': {
      const work = look.get(ids(data, 'work')[0] ?? '');
      return `${work?.key ?? 'cytat'}-1`;
    }
    case 'text':
      return slug(str(data, 'title')).slice(0, 40) || 'tekst';
    case 'project':
      return slug(str(data, 'title')).slice(0, 40) || 'projekt';
    default:
      return entry.kind;
  }
}

/** A key as it can stand in `[@…]`, as near to the wished one as possible: "kazanie/pasterz" → "kazanie-pasterz". One that can stand is left alone. */
export function tidyKey(wanted: string): string {
  if (isKey(wanted)) return wanted;
  return wanted.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/ß/g, 'ss') // i18n-ignore
    .replace(/[^a-z0-9_.:-]+/gi, '-').replace(/^[^a-z0-9]+|-+$/gi, '').slice(0, 60);
}
/** Den Vorschlag eindeutig machen: `ratzinger2007`, `ratzinger2007b`, …; bei Zitaten `…-1`, `…-2`. */
export function uniqueKey(wanted: string, taken: (key: string) => boolean): string {
  const base = tidyKey(wanted) || 'wpis';
  if (!taken(base)) return base;
  const numbered = /^(.*-)(\d+)$/.exec(base);
  if (numbered !== null) {
    for (let n = Number(numbered[2]) + 1; n < 10000; n += 1) if (!taken(`${numbered[1]}${n}`)) return `${numbered[1]}${n}`;
  }
  for (let i = 1; i < 26; i += 1) {
    const next = `${base}${String.fromCharCode(97 + i)}`;
    if (!taken(next)) return next;
  }
  for (let n = 2; n < 100000; n += 1) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${Date.now()}`;
}

/** Ein Schlüssel, wie er in `[@…]` stehen darf. */
export const isKey = (key: string): boolean => /^[a-z0-9][a-z0-9_.:-]{0,59}$/i.test(key);

