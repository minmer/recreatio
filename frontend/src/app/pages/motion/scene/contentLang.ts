/**
 * 2026-12-21 (A8) — THE LANGUAGE OF THE CONTENT: inside a course its kits speak the course's language (a Polish course on a German
 * screen says „zniszczony", not „zerstört"); outside one, the app's. A course sets it while it is open (`cogita/ui.tsx`
 * `CogitaProvider`); a world may say it itself (`"lang"`). Kept apart from `kits.ts` so that setting it loads no kit.
 */

import { appLang } from '../../../core/i18n';

const LANGS: ReadonlySet<string> = new Set(['en', 'de', 'pl']);
let current: string | null = null;

export function setContentLang(lang: string | null): void {
  current = lang !== null && LANGS.has(lang) ? lang : null;
}

/** The language a course set (`null`: none is open). */
export const contentLangNow = (): string | null => current;

/** The language the words of a kit are said in. */
export const kitLang = (): string => current ?? appLang();
