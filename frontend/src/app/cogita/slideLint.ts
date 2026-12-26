/**
 * 2026-11-05 (Prompt 23, A6) — DER LINT DER FOLIEN IM IMPORT (Vorschau des Imports, neben den Warnungen der Generatoren):
 * in Feldern „blocks“ (Folien, Aussagen) — die alte Schreibweise „Cytat (…):“, eine handgeschriebene Liste „Przypisy“, „kliknij
 * dalej“, ein Zitat-Absatz („> …“) ohne Zeile „> — Autor“; in Fragen — ein Zitierschlüssel [@…] im Text der Frage. Nur
 * Warnungen: gespeichert wird trotzdem. Rein bis auf die Sprache der Baza (`slideLintOf` ist ohne Baza prüfbar).
 */

import type { KindDef } from './schema';
import { contentLangOf, type Lang } from './lang';
import { slideWords } from './slideWords';
import { listRestarts, TEXT_COLORS, unknownColors } from '../library/libraryMarkup';
import { blocksMarkup, blocksOf as blocksIn } from '../library/blocks';
import { fencedVisualWarnings } from '../library/visualLint';
import { t } from '../core/i18n';
import type { CogitaLibrary } from './store';

interface PlanPart {
  readonly kinds: readonly { readonly id: string; readonly def: KindDef }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>> }[];
}

const OLD_QUOTE = /\bCytat\s*\([^)\n]*\)\s*:/i;
const NOTES_HEAD = /(^|\n)\s*\**\s*(Przypisy|Fußnoten|Fussnoten|Anmerkungen)\s*\**\s*:?\s*(\n|$)/i;
const CLICK = /\b(klikni(j|jcie)|kliknąć|klicke?|click)\s+(na\s+|auf\s+|on\s+)?[„"«]?\s*(dalej|weiter|next)\b/i;
const CITE = /\[@[^\]\s][^\]]*\]/;

/** Die Texte eines Feldes „blocks“: Absätze, Listen, Tabellen — je Absatz ein Text. */
function blockTexts(v: unknown): string[] {
  if (!Array.isArray(v)) return typeof v === 'string' ? [v] : [];
  const out: string[] = [];
  const cell = (c: unknown): string => (Array.isArray(c) ? c.map((x) => (typeof x === 'object' && x !== null && typeof (x as { text?: unknown }).text === 'string' ? (x as { text: string }).text : '')).join('') : typeof c === 'string' ? c : '');
  for (const b of v) {
    if (typeof b !== 'object' || b === null) continue;
    const o = b as Record<string, unknown>;
    if (typeof o.text === 'string') out.push(o.text);
    if (Array.isArray(o.items)) out.push(o.items.map(cell).join('\n'));
    if (Array.isArray(o.rows)) for (const r of o.rows) if (Array.isArray(r)) out.push(r.map(cell).join(' | '));
  }
  return out;
}

/** Was an einem Text nicht stimmt (Kennungen der Regeln: quote, notes, click, quoteBy). */
export function textProblems(texts: readonly string[]): ('quote' | 'notes' | 'click' | 'quoteBy')[] {
  const out = new Set<'quote' | 'notes' | 'click' | 'quoteBy'>();
  for (const t of texts) {
    if (OLD_QUOTE.test(t)) out.add('quote');
    if (NOTES_HEAD.test(t)) out.add('notes');
    if (CLICK.test(t)) out.add('click');
    const ls = t.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    const quoted = ls.filter((l) => l.startsWith('>'));
    if (quoted.length > 0 && quoted.length >= Math.ceil(ls.length / 2) && !quoted.some((l) => /^>\s*[—–-]\s*\S/.test(l))) out.add('quoteBy');
  }
  return [...out];
}

/** Ein Zitierschlüssel im Text einer Frage? */
export const promptCites = (prompt: unknown): boolean => typeof prompt === 'string' && CITE.test(prompt);

/** DIE WARNUNGEN, ohne Baza: `blocksOf` nennt je Eintrag seine Felder „blocks“; `lang` die Sprache der Worte. */
export function slideLintOf(plan: PlanPart, blocksOf: (kinds: readonly string[]) => readonly string[], lang: Lang, markupOf: (kinds: readonly string[]) => readonly string[] = () => []): string[] {
  const W = slideWords(lang);
  const out: string[] = [];
  const nameOf = (e: PlanPart['entities'][number]): string => {
    const d = e.data;
    const first = ['tytul', 'title', 'titel', 'nazwa', 'name', 'prompt'].map((k) => d[k]).find((v) => typeof v === 'string' && v.trim() !== '') as string | undefined;
    const s = (first ?? e.id).trim();
    return `„${s.length > 60 ? `${s.slice(0, 59)}…` : s}”`;
  };
  for (const e of plan.entities) {
    /* 2026-11-21 — eine Farbe, die es nicht gibt ([Wort]{.rot}): der Text steht ohne Farbe da. */
    const strings: string[] = [];
    const walk = (v: unknown, depth: number) => { if (depth > 6) return; if (typeof v === 'string') strings.push(v); else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1)); else if (typeof v === 'object' && v !== null) Object.values(v).forEach((x) => walk(x, depth + 1)); };
    walk(e.data, 0);
    const odd = [...new Set(strings.flatMap(unknownColors))];
    if (odd.length > 0) out.push(W.lintColor(nameOf(e), odd.map((c) => '.' + c).join(', '), TEXT_COLORS.join(', ')));
    /* 2026-12-10 — Grafiken im Zapis (```plot …): was der Leser warnt und die Geometrie eines ```plot (`library/visualLint.ts`). */
    {
      const params = e.data.params !== undefined || e.data.let !== undefined;
      const said = strings.flatMap((s) => fencedVisualWarnings(s, params)).map((w) => t('visuals.warn.inImport', { name: nameOf(e), graphic: w.title === '' ? w.kind : w.title, text: w.text }));
      out.push(...new Set(said));
    }
    /*
      2026-12-06 — a numbered list that starts again ("1. …" and "1. …" in two paragraphs or blocks): the reader sees "1. 1.".
      Items numbered on (1., 2., 3. — one per line, paragraph or block) are one list and pass.
    */
    {
      const texts = [...blocksOf(e.kinds).map((k) => blocksMarkup(blocksIn(e.data, k))), ...markupOf(e.kinds).map((k) => e.data[k]).filter((v): v is string => typeof v === 'string')];
      const hit = texts.flatMap(listRestarts)[0];
      if (hit !== undefined) out.push(W.lintListRestart(nameOf(e), hit.last, hit.n));
    }
    if (e.kinds.includes('question')) {
      if (promptCites(e.data.prompt)) out.push(W.lintCitePrompt(nameOf(e)));
      continue;
    }
    const keys = blocksOf(e.kinds);
    if (keys.length === 0) continue;
    const texts = keys.flatMap((k) => blockTexts(e.data[k]));
    for (const p of textProblems(texts)) {
      const who = nameOf(e);
      out.push(p === 'quote' ? W.lintQuoteLabel(who) : p === 'notes' ? W.lintNotes(who) : p === 'click' ? W.lintClick(who) : W.lintQuoteBy(who));
    }
  }
  return out;
}

/** Die Warnungen eines geplanten Imports (die Arten aus dem Dokument oder der Baza). */
export function slideImportWarnings(lib: CogitaLibrary, plan: PlanPart): string[] {
  const blocksOf = (kinds: readonly string[]): string[] => kinds.flatMap((k) => {
    const def = plan.kinds.find((x) => x.id === k)?.def ?? lib.kind(k);
    return (def?.fields ?? []).filter((f) => f.type === 'blocks').map((f) => f.key);
  });
  const markupOf = (kinds: readonly string[]): string[] => kinds.flatMap((k) => {
    const def = plan.kinds.find((x) => x.id === k)?.def ?? lib.kind(k);
    return (def?.fields ?? []).filter((f) => f.type === 'markup').map((f) => f.key);
  });
  return slideLintOf(plan, blocksOf, contentLangOf(lib), markupOf);
}
