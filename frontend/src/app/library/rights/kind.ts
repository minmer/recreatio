/** Two names the light parts of the library need without loading anything of the rights. */
export const RIGHTS_KIND = 'rights';
/**
 * Kinds that hold a whole text, or its table of contents: the service gives them out only as far as their mark goes, in a library that keeps rights
 * (`Library.Rights.cs`). A description, a quotation, a person need none; nor does a passage (`passage`: at most a few words that help to find it) or the
 * page that holds the versions of a text together (`textwork`). The pictures of a text (`figures`: names, labels, formulas) go as far as the text.
 */
export const FULL_KINDS: ReadonlySet<string> = new Set(['sourcepart', 'wording', 'lit_text', 'figures']);
export const MARKED_KINDS: ReadonlySet<string> = new Set([...FULL_KINDS, 'sourcetext']);
