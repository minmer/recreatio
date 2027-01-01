/**
 * 2027-01-01 — AN IMPORT NEVER CHANGES THE NAME OF SOMETHING THAT EXISTS. The name of a container (an Orbis world, a page, a unit of a
 * community, an opened form) belongs to its owner, who changes it by hand in the app. A file's title is only a suggestion for something
 * new. Here is the decision every import asks, and the one quiet line its preview shows instead of renaming.
 */

/** `t` of `core/i18n`, or of a screen. */
type Say = (key: string, params: { readonly file: string; readonly name: string }) => string;

/** Only what has no name yet takes the one a file says. */
export const mayTakeName = (own: string): boolean => own.trim() === '';

/** The names the files say that are not the own one, each once. Empty for something without a name. */
export function otherNames(own: string, files: readonly string[]): string[] {
  if (mayTakeName(own)) return [];
  return [...new Set(files.map((f) => f.trim()).filter((f) => f !== '' && f !== own.trim()))];
}

/** What is written onto something that exists: everything the file says but its name. */
export const keepName = <W extends { readonly name?: string }>(wish: W, own: string): W => (mayTakeName(own) ? wish : { ...wish, name: undefined });

export type Named = 'world' | 'page' | 'unit' | 'council' | 'form';

export const keepsNameLines = (t: Say, what: Named, own: string, files: readonly string[]): string[] =>
  otherNames(own, files).map((file) => t(`common.keepsName.${what}`, { file, name: own.trim() }));
