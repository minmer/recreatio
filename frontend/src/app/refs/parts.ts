/**
 * REFERENCES — THE FIVE PARTS AND WHO POINTS AT WHOM (2026-12-29, order section 6). Orbis points at the Lexicon and the Bibliotheca, the
 * Lexicon at the Bibliotheca, the Scriptorium at everything. Existing data that points another way stays valid, readable and savable; it is
 * only not offered for something new. The knowledge bases that are no Lexicon keep every choice they have today (D82). Pure.
 */

export type Part = 'bibliotheca' | 'lexicon' | 'orbis' | 'scriptorium' | 'cantorium';

/** The part a kind of collection belongs to. Liturgy lies in the Bibliotheca; an unknown kind of an older service is a library. */
export function partOfCollection(kind: string | null | undefined): Part {
  switch (kind) {
    case 'knowledge': return 'lexicon';
    case 'orbis': return 'orbis';
    case 'writing': return 'scriptorium';
    case 'studio': return 'cantorium';
    default: return 'bibliotheca';
  }
}

const OFFERED: Readonly<Record<Part, readonly Part[]>> = {
  bibliotheca: ['bibliotheca'],
  lexicon: ['lexicon', 'bibliotheca'],
  orbis: ['orbis', 'lexicon', 'bibliotheca'],
  scriptorium: ['scriptorium', 'orbis', 'lexicon', 'bibliotheca', 'cantorium'],
  cantorium: ['cantorium', 'bibliotheca']
};
/** Is this direction offered for a new reference? Never a reason to refuse one that is there. */
export const offersReference = (from: Part, to: Part): boolean => OFFERED[from].includes(to);

/** What a knowledge base may name as a source. `lexicon`: it is a Lexicon (`isLexicon`); every other one is offered what it always was. */
export const offersSource = (lexicon: boolean, to: Part): boolean => (lexicon ? offersReference('lexicon', to) : to !== 'orbis');

/** Kinds of entries that live in the Scriptorium. */
const WRITING: ReadonlySet<string> = new Set(['text', 'delivery', 'project', 'node']);
/** What a reference field may be set to point at: in a Lexicon no texts of the Scriptorium, unless the field does so already. */
export const offeredTargets = <K extends { readonly id: string }>(lexicon: boolean, kinds: readonly K[], isText: (id: string) => boolean, had: ReadonlySet<string>): readonly K[] =>
  (lexicon ? kinds.filter((k) => had.has(k.id) || !(WRITING.has(k.id) || isText(k.id))) : kinds);
