/**
 * 2026-12-25 — THE WORDS OF SUGGESTIONS, TAKE SCORES AND TENDENCIES (documentation/CANTORIUM.md "Suggestions"; LOCALIZATION.md): the
 * analysis returns keys and rounded values (`reason.key` under `cantoriumWords.reason`, take reasons under `cantoriumWords.take.reason`,
 * tendencies under `cantoriumWords.tendency`); this turns them into a sentence in a language, numbers written the language's way
 * (decimal comma in German and Polish). `count` stays a number — it chooses the plural form. For the views, not for the workers:
 * nothing in the analysis imports it.
 */

import { appLang, fmtNumber, tIn, type Lang } from '../../../core/i18n';

export type WordsGroup = 'reason' | 'take.reason' | 'tendency';

/** A reason (or take reason, or tendency with `{ size, count }`) as a sentence. */
export function reasonText(r: { readonly key: string; readonly values: Readonly<Record<string, number | string>> }, lang: Lang = appLang(), group: WordsGroup = 'reason'): string {
  const params: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(r.values)) params[k] = typeof v === 'number' && k !== 'count' ? fmtNumber(v, { maximumFractionDigits: 1 }, lang) : v;
  return tIn(lang, `cantoriumWords.${group}.${r.key}`, params);
}
