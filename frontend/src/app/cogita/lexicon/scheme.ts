/**
 * LEXICON — THE READY-MADE KINDS, AS DATA (2026-12-29, order section 6): term, person, place, event, thought, and the addition an upper
 * Lexicon makes to an entry beneath it. They are ordinary kinds in the format of every scheme; nothing in the app needs them. They are
 * recognised by their lasting names (`lexicon/term` …), which a kind keeps through every save, export and rename.
 *
 * Not to be confused: `text` pieces of the kind "thought" in a unit (`units.ts`) and the board card "Myśl" (`@tablice/mysl`) are other
 * things. That is why every name here begins with "Lexicon:" and every lasting name with `lexicon/`.
 *
 * `templates/cogita/lexicon*.json` are these documents (kept equal by `scripts/app-lexicon-check.mjs`).
 */

import type { KindDef } from '../schema';

export const LEXICON_KINDS = ['term', 'person', 'place', 'event', 'thought', 'addition'] as const;
export type LexiconKind = (typeof LEXICON_KINDS)[number];
export const lexiconRef = (kind: LexiconKind): string => `lexicon/${kind}`;

/** What a source does for a thought. The order is the order on the screen. */
export const SOURCE_ROLES = ['supports', 'contradicts', 'explains'] as const;
export type SourceRole = (typeof SOURCE_ROLES)[number];

/** So long may a definition be before the app says that it is long. A hint, never a limit. */
export const DEFINITION_LENGTH = 300;
export const isLongDefinition = (text: string): boolean => text.trim().length > DEFINITION_LENGTH;

/** What a Lexicon points at in the Bibliotheca. */
const SOURCES = ['work', 'quote'];

interface Field { readonly key: string; readonly type: string; readonly more?: Readonly<Record<string, unknown>>; readonly inverse?: true; readonly says?: false }
const NAME: Field = { key: 'name', type: 'line', more: { role: 'name' } };
const DEFINITION: Field = { key: 'definition', type: 'text', more: { role: 'definition' } };
const FORMS: Field = { key: 'forms', type: 'line', more: { multi: true, role: 'forms' } };
const related = (...to: string[]): Field => ({ key: 'related', type: 'ref', more: { multi: true, symmetric: true, ...(to.length === 0 ? {} : { to }) } });
const refTo = (key: string, to: string, more: Readonly<Record<string, unknown>> = {}): Field => ({ key, type: 'ref', more: { to: [`@${to}`], ...more }, inverse: true });
const SOURCE: Field = { key: 'sources', type: 'ref', more: { multi: true, to: SOURCES, locator: true } };
const roles: readonly Field[] = SOURCE_ROLES.map((key) => ({ key, type: 'ref', more: { multi: true, to: SOURCES, locator: true }, inverse: true }));

const KINDS: Readonly<Record<LexiconKind, { readonly label: string; readonly tells?: string; readonly fields: readonly Field[] }>> = {
  term: { label: '{name}', tells: 'field', fields: [NAME, DEFINITION, FORMS, { key: 'field', type: 'line' }, refTo('broader', 'lexicon/term'), related('@lexicon/term'), SOURCE] },
  person: { label: '{name}', tells: 'definition', fields: [NAME, DEFINITION, FORMS, { key: 'born', type: 'date', more: { uncertain: true } }, { key: 'died', type: 'date', more: { uncertain: true } }, related(), SOURCE] },
  place: { label: '{name}', tells: 'definition', fields: [NAME, DEFINITION, FORMS, { key: 'position', type: 'geo' }, refTo('liesIn', 'lexicon/place'), SOURCE] },
  event: {
    label: '{name}', tells: 'when',
    fields: [NAME, DEFINITION, { key: 'when', type: 'range', more: { rangeOf: 'date' } }, refTo('where', 'lexicon/place'), refTo('people', 'lexicon/person', { multi: true }), related(), SOURCE]
  },
  thought: { label: '{statement}', fields: [{ key: 'statement', type: 'text' }, ...roles, related()] },
  addition: { label: '{of}', tells: 'text', fields: [{ key: 'of', type: 'ref', inverse: true }, { key: 'text', type: 'markup', more: { role: 'text' } }, ...roles, FORMS] }
};

type Say = (key: string) => string;

/**
 * The scheme as a document (`recreatio.cogita.schema`), with the words of one language (`say`: a key of `locales/<lang>/lexicon.json`).
 * `only`: some of the kinds, for a Lexicon that finds the others in its base.
 */
export function lexiconScheme(say: Say, only: readonly LexiconKind[] = LEXICON_KINDS): Record<string, unknown> {
  return {
    format: 'recreatio.cogita.schema',
    version: 1,
    name: say('lexicon.scheme.name'),
    kinds: LEXICON_KINDS.filter((k) => only.includes(k)).map((kind) => ({
      ref: `@${lexiconRef(kind)}`,
      name: say(`lexicon.kind.${kind}.name`),
      label: KINDS[kind].label,
      ...(KINDS[kind].tells === undefined ? {} : { tells: KINDS[kind].tells }),
      fields: KINDS[kind].fields.map((f) => {
        const own = `lexicon.kind.${kind}.${f.key}`;
        const words = OWN_WORDS.has(`${kind}.${f.key}`) ? own : `lexicon.field.${f.key}`;
        return { key: f.key, label: say(`${words}.label`), type: f.type, ...f.more, ...(f.inverse ? { inverse: say(`${words}.inverse`) } : {}), says: say(`${words}.says`) };
      })
    }))
  };
}
/** Fields that say something else in one kind than elsewhere. */
const OWN_WORDS: ReadonlySet<string> = new Set(['person.definition', 'place.definition', 'event.definition', 'addition.text', 'addition.forms']);

/** What this needs of a base (`CogitaLibrary` is one). */
export interface KindsOf {
  readonly refKinds: readonly KindDef[];
  entry(id: string): { readonly data: Readonly<Record<string, unknown>> } | undefined;
}

const NAMES: ReadonlyMap<string, LexiconKind> = new Map(LEXICON_KINDS.map((k) => [lexiconRef(k), k]));
/** Which of the ready-made kinds this kind is, by its lasting name; `null`: another one. */
export function lexiconKindOf(lib: Pick<KindsOf, 'entry'>, kindId: string): LexiconKind | null {
  const data = lib.entry(kindId)?.data;
  if (data === undefined) return null;
  for (const name of [data._ref, ...(Array.isArray(data._refs) ? data._refs : [])]) {
    const kind = typeof name === 'string' ? NAMES.get(name.toLowerCase()) : undefined;
    if (kind !== undefined) return kind;
  }
  return null;
}
/** The first ready-made kind among the kinds of an entry. */
export const lexiconKindIn = (lib: Pick<KindsOf, 'entry'>, kinds: readonly string[]): LexiconKind | null => {
  for (const k of kinds) { const found = lexiconKindOf(lib, k); if (found !== null) return found; }
  return null;
};
/** The id of a ready-made kind this base has, itself or from a source. */
export const kindIdOf = (lib: KindsOf, kind: LexiconKind): string | undefined => lib.refKinds.find((k) => lexiconKindOf(lib, k.id) === kind)?.id;
/** Is this base a Lexicon: the ready-made kinds, its own or from beneath, and no others? A world that took them beside its own kinds is none. */
export const isLexicon = (lib: KindsOf & { readonly kinds: readonly { readonly id: string }[] }): boolean => lib.kinds.length > 0 && lib.kinds.every((k) => lexiconKindOf(lib, k.id) !== null);
export const missingKinds = (lib: KindsOf): LexiconKind[] => LEXICON_KINDS.filter((k) => kindIdOf(lib, k) === undefined);
