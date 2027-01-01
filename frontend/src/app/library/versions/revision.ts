/**
 * VERSIONS — ONE HASH FOR EVERY WORDING, AND WHAT "THE SAME WORDS" MEANS. Whatever points at words keeps the hash of exactly those words, so
 * it can say "changed" instead of showing other words. It is the one Liturgia has used for its texts all along (`liturgy/text.ts`), taken over
 * the words as they are read: without marks for pages and notes, without soft hyphens.
 *
 *   revOf    exactly the same: words, signs, breaks. A division holds only for this.
 *   keyOf    the same words: capital letters, signs and breaks do not count. Same key = one version with two places.
 *
 * Pure, no imports beside the two word lists. Shared vectors: `scripts/fixtures/revision-vectors.json`.
 */
import { textVersion } from '../liturgy/text';
import { wordForm, wordsOf } from '../words';

/** A wording as it is kept and hashed: one way of writing letters, no soft hyphens, no spaces at the end of a line, at most one empty line. */
export const tidy = (text: string): string => text.normalize('NFC').replace(/[\u00ad\u200b\ufeff]/g, '').replace(/\r\n?/g, '\n')
  .replace(/[ \t\u00a0\u202f]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export const revOf = (text: string): string => textVersion(text);

/** The words of a text as they are compared. */
export const formsOf = (text: string): string[] => wordsOf(text.replace(/[\u00ad\u200b\ufeff]/g, '').normalize('NFC')).map(wordForm);
export const keyOfForms = (forms: readonly string[]): string => (forms.length === 0 ? '' : `k${textVersion(forms.join(' ')).slice(1)}`);
/** '' for a text without any word. */
export const keyOf = (text: string): string => keyOfForms(formsOf(text));

export const isRev = (v: unknown): v is string => typeof v === 'string' && /^v[0-9a-f]{16}$/.test(v);
export const isKeyMark = (v: unknown): v is string => typeof v === 'string' && /^k[0-9a-f]{16}$/.test(v);
/** Both hashes of a wording, as a carrier keeps them. */
export const markOf = (text: string): { readonly rev: string; readonly key: string } => ({ rev: revOf(text), key: keyOf(text) });

/**
 * A word as it is compared when a person is asked whether two wordings belong together: without accents and stress marks ("inquiétum"), and
 * without the number of a note that is glued to it in some books ("Porcie7"). The words themselves are never changed by it.
 */
export const looseForm = (word: string): string => wordForm(word).replace(/(\p{L}{2})\d{1,3}$/u, '$1').normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss'); // i18n-ignore
export const looseFormsOf = (text: string): string[] => wordsOf(text.replace(/[\u00ad\u200b\ufeff]/g, '').normalize('NFC')).map(looseForm);
