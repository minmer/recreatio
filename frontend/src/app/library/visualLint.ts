/**
 * 2026-12-10 — DIE GRAFIKEN EINES TEXTES IM IMPORT PRÜFEN (Vorschau des Imports und `check_import`, über `cogita/slideLint.ts`):
 * jeder umzäunte Block einer Grafik (```plot, ```chart, ```diagram …) wird gelesen wie beim Zeichnen — was der Leser warnt,
 * steht als Warnung da; ein ```plot dazu mit seiner Geometrie (`plotLayout.ts`: Punkte ausserhalb des Bereichs,
 * abgeschnittene oder überlappende Beschriftungen, zu dichte Striche, Funktionen, die nicht übersetzen). Code-Zäune bleiben still.
 */

import { t } from '../core/i18n';
import { parseMarkup } from './libraryMarkup';
import { plotIssues } from './plotLayout';
import { readVisual, visualKindOf } from './visual';

export interface VisualLint { readonly kind: string; readonly title: string; readonly text: string }

/** Die Warnungen der Grafiken in einem Text — leer: keine Grafik oder alles gut. `params`: Platzhalter `{a}` überspringen (Generator). */
export function fencedVisualWarnings(text: string, params = false): VisualLint[] {
  if (!text.includes('```') && !text.includes('~~~')) return [];
  const out: VisualLint[] = [];
  const fence = (lang: string, info: string, body: string) => {
    const kind = visualKindOf(lang);
    if (kind === null) return;
    /* Eine Grafik mit Platzhaltern eines Generators steht erst nach dem Ziehen fest. */
    if (params && /\{[A-Za-z_][\w.]*\}/.test(body)) return;
    const read = readVisual(lang, info, body);
    const title = info.trim();
    for (const w of read.warnings) out.push({ kind, title, text: w });
    if (read.visual?.kind === 'plot') for (const i of plotIssues(read.visual)) out.push({ kind, title, text: t(`visuals.warn.${i.key}`, i.params) });
  };
  const walk = (v: unknown, depth: number): void => {
    if (depth > 12) return;
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
    if (typeof v !== 'object' || v === null) return;
    const o = v as Record<string, unknown>;
    if (o.t === 'fence' && typeof o.lang === 'string') { fence(o.lang, typeof o.info === 'string' ? o.info : '', typeof o.body === 'string' ? o.body : ''); return; }
    for (const x of Object.values(o)) walk(x, depth + 1);
  };
  walk(parseMarkup(text), 0);
  return out;
}
