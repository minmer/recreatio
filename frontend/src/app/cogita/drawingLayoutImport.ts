/**
 * 2026-12-06 — DIE LAGE DER RYSUNKI EINES IMPORTS (`pages/motion/drawingLayout.ts`): für jeden Schritt „show" (oder „choice")
 * eines Ablaufs mit einem Bild ("drawing" — im Schritt, eine Grafik der Baza, ein Feld des gezeigten Eintrags) — Texte
 * übereinander, ein Text auf einem Achsentitel, ein Teil über den Rand der Zeichnung oder seines Rahmens, eine Bedienung, die
 * auf einem Telefon (390×844) nicht mit dem Bild auf einen Bildschirm passt, und eine Folie mit Bedienung und LANGEM Text
 * (mehr als `LONG_SLIDE_WORDS` = 60 Wörter in allen Textfeldern des gezeigten Eintrags). Warnungen, nie Fehler.
 *
 * Dasselbe für die Vorschau des Imports (`json.ts`) und für MCP `check_import` (gebündelt mit Jint). Ein Bild, das mehrere
 * Folien zeigen, wird einmal gelegt (beim ersten Schritt genannt).
 */

import { t } from '../core/i18n';
import { isObject, trimmed as str } from '../core/jsonKit';
import { layoutDrawing, layoutWarnings, LONG_SLIDE_WORDS } from '../pages/motion/drawingLayout';
import { readFlow } from './flow';
import { planGraphicLookup, planWithKits } from './questionGraphic';
import { slideGraphicOf } from './slideGraphics';
import type { CogitaLibrary } from './store';

type Data = Readonly<Record<string, unknown>>;

/** Höchstens so viele Probleme je Bild als Warnung (der Rest als eine Zeile). */
const PER_DRAWING = 4;

const ID_LIKE = /^(@|[0-9a-f]{8}-[0-9a-f]{4}-)/i;

/** Wie viele Wörter ein Text hat (Formeln und Verweise wie ein Wort, eingezäunte Blöcke nicht). */
export function slideWordCount(text: string): number {
  return text.replace(/(```|~~~)[\s\S]*?\1/g, ' ').replace(/\[\[([^\]|]*)\|[^\]]*\]\]/g, '$1').replace(/\[\^?@[^\]]*\]/g, ' ')
    .split(/\s+/).filter((w) => /[0-9A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/.test(w)).length;
}

/** Die Wörter aller Textfelder eines Eintrags (Absätze, Listen, Tabellen) — ohne Verweise, Kennungen, Bilder und `_…`. */
export function entryWords(data: Data): number {
  let n = 0;
  const visit = (v: unknown, depth: number): void => {
    if (depth > 4) return;
    if (typeof v === 'string') { if (!ID_LIKE.test(v.trim()) && !v.trim().startsWith('{')) n += slideWordCount(v); return; }
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    if (isObject(v)) for (const key of ['text', 'items', 'rows', 'cells']) if (key in v) visit(v[key], depth + 1);
  };
  for (const [key, value] of Object.entries(data)) {
    if (key.startsWith('_') || key === 'drawing' || key === 'media' || key === 'form') continue;
    visit(value, 0);
  }
  return n;
}

/** Das Bild eines Schrittes, wie die Folie es zeigt (FlowPlayer showBody: `slideGraphicOf` + `slideDrawingText`). */
export function stepDrawing(value: unknown, graphic: (ref: string) => { readonly id: string; readonly drawing: Record<string, unknown> } | null, shown: Data | null, put?: <T>(drawing: T) => T): Record<string, unknown> | null {
  const g = slideGraphicOf(value, graphic, () => {
    if (isObject(value)) return JSON.stringify(value);
    const s = str(value);
    if (s === '') return null;
    if (s.startsWith('{')) return s;
    const field = shown?.[s];
    if (typeof field === 'string' && field.trim() !== '') return field.trim();
    return isObject(field) ? JSON.stringify(field) : null;
  }, put);
  return g === null ? null : g.raw;
}

/** Die Warnungen der Lage für die Folien eines geplanten Imports. */
export function drawingLayoutImportWarnings(
  lib: Pick<CogitaLibrary, 'entity' | 'namedGraphic' | 'kit'>,
  plan: { readonly entities: readonly { readonly id: string; readonly data: Data }[]; readonly docs: readonly { readonly id: string; readonly kind: string; readonly data: Data }[] }
): string[] {
  const out: string[] = [];
  const graphic = planGraphicLookup(plan.docs, (ref) => lib.namedGraphic(ref, false), (name) => lib.kit(name));
  const put = planWithKits(plan.docs, (name) => lib.kit(name));
  const entityData = (id: string): Data | null => plan.entities.find((e) => e.id === id)?.data ?? lib.entity(id)?.data ?? null;
  const seen = new Set<string>();
  for (const doc of plan.docs) {
    if (doc.kind !== 'flow') continue;
    const flow = readFlow(doc.id, doc.data, { authored: true });
    for (const node of flow.graph.nodes) {
      if (node.type !== 'show' && node.type !== 'choice') continue;
      const k = node.config;
      if (k.drawing === undefined || k.drawing === null || k.drawing === '') continue;
      const shownId = typeof k.of === 'string' ? k.of : typeof k.explain === 'string' ? k.explain : '';
      const shown = shownId === '' ? null : entityData(shownId);
      const raw = stepDrawing(k.drawing, graphic, shown, put);
      if (raw === null) continue;
      const title = str(k.title) || (shown === null ? '' : str(shown.title) || str(shown.name));
      const step = title === '' || title === node.id ? node.id : `${title.slice(0, 50)} (${node.id})`;
      const words = shown === null ? 0 : entryWords(shown);
      const key = JSON.stringify(raw);
      const first = !seen.has(key);
      seen.add(key);
      /* Ein Bild, das schon gelegt wurde: nur noch, ob DIESE Folie zu viel Text hat. */
      if (!first && words <= LONG_SLIDE_WORDS) continue;
      const report = layoutDrawing(raw, { devices: ['phone'], slideWords: words, maxBoxes: 0, quick: true });
      if (report.error !== undefined) continue;
      const all = layoutWarnings(report, { slide: true });
      const list = first ? all : all.filter((w) => report.problems.some((p) => p.code === 'slide.longText' && p.message === w));
      const say = (problem: string) => t('cogitaData.interactive.slideDrawing', { step, flow: flow.name, problem });
      for (const w of list.slice(0, PER_DRAWING)) out.push(say(w));
      if (list.length > PER_DRAWING) out.push(t('pageMotion.layout.more', { name: `„${step}” (${flow.name})`, count: list.length - PER_DRAWING }));
    }
  }
  return out;
}
