/**
 * 2026-11-05 — DIE SPRACHE EINER SEITE UND EINES BAUSTEINS (LOCALIZATION.md, Stufe 3).
 *
 * Die Seite trägt sie in ihrem Aussehen (`look.lang`, page_theme), der Baustein in seiner Anordnung
 * (`layout.lang`). Fehlt sie, gilt die darüber — und dann steht hier KEIN zusätzlicher Rahmen im DOM:
 * und auch mit eigener Sprache nicht (`bare`): Regeln mit `>` (`.wk-card > .wk-card-title`, `.wk-deck-actor > .wk-deck-card`)
 * griffen sonst ins Leere.
 */

import type { ReactNode } from 'react';

import { LangScope, type Lang } from '../core/i18n';

/** `main` (2026-12-26): die ganze Seite — auch die Texte aus Hilfsfunktionen sprechen dann ihre Sprache. */
export function InLang({ lang, main = false, children }: { lang: Lang | null | undefined; main?: boolean; children: ReactNode }) {
  return lang == null ? <>{children}</> : <LangScope lang={lang} main={main} bare>{children}</LangScope>;
}

