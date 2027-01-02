/**
 * 2026-11-05 — DER LADER DER SPRACHEN. Wer diese Datei importiert, meldet ihn an; `startI18n()` lädt dann die Sprache der
 * Anwendung.
 *
 * In a build the words come in parts, each only when a module that needs them is loaded (`vite.words.ts`,
 * `setWordsSource`). Elsewhere (`vite dev`, check bundles) each language is one bundle (`bundle-<lang>.ts`).
 */
import { setLangLoader, setWordsSource, type Dictionary, type Lang } from '../app/core/i18n';
import { fetchPatiently } from '../app/core/missingPart';

declare const __WORDS_SPLIT__: boolean | undefined;

if (typeof __WORDS_SPLIT__ === 'boolean' && __WORDS_SPLIT__) {
  setWordsSource(async (lang, part) => {
    const got = await fetchPatiently(`${import.meta.env.BASE_URL}assets/words-${lang}-${part}.json`).catch(() => null);
    /* Read by `isMissingPart` (core/missingPart.ts). */
    if (got === null || !got.ok) throw new Error(`words ${lang} ${part}: ${got?.status ?? 'no answer'}`); // i18n-ignore
    return await got.json() as Record<string, Dictionary>;
  });
} else {
  const BUNDLES: Record<Lang, () => Promise<{ default: Record<string, Dictionary> }>> = {
    en: () => import('./bundle-en'),
    de: () => import('./bundle-de'),
    pl: () => import('./bundle-pl')
  };
  setLangLoader(async (lang) => (await BUNDLES[lang]()).default);
}
