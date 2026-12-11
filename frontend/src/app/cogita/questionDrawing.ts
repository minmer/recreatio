/**
 * 2026-12-10 (owner: "questions need pictures that are not function graphs") — A DRAWING ON A QUESTION of every form except
 * `interactive` (there "drawing" is the answer itself): the same JSON as the drawing of a show step — drawn above the prompt on
 * every card that asks the question, with the full-screen button; static, or with `vars`/`controls` to explore — nothing in it is
 * graded. For `one`/`many` also a drawing per option (`optionDrawings`, in the order of `options`; `null`/`""` where none).
 * <code>
 *   "drawing":        {size, elements, vars, controls …}  or its JSON text
 *   "optionDrawings": [{…}, {…}, null, …]                  one per option of `one`/`many`
 * </code>
 * WITH "params": the drawing reads the drawn values (params and `let` of the question) BY NAME — every number becomes a `let` of
 * the drawing (`"x2": "=F1*cos(rad(a))"`), and every text of the drawing may hold placeholders like the question's texts
 * (`"text": "{F1} N"`). A name the drawing defines itself (vars, let) wins.
 *
 * Pure (no UI): used by `cards.ts` (the card carries the drawing as JSON text, values filled in), the import check
 * (`questionDrawingCheck.ts`) and the MCP `check_drawing`.
 */

import { isObject } from '../core/jsonKit';
import { fillParams } from './generator';
import type { Val } from '../pages/motion/expr';
import { BUILTINS, NAME, reservedGroup } from '../pages/motion/liveModel';

type Data = Readonly<Record<string, unknown>>;

/** A drawing as an object — from an object or its JSON text; `null`: none (empty, broken, not an object). */
export function drawingObject(value: unknown): Record<string, unknown> | null {
  if (isObject(value)) return value as Record<string, unknown>;
  if (typeof value !== 'string' || value.trim() === '') return null;
  try {
    const v = JSON.parse(value) as unknown;
    return isObject(v) ? v as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** Whether a question has a picture drawing (a key "drawing" that is not the answer of `interactive`). */
export const hasQuestionDrawing = (d: Data): boolean => d.form !== 'interactive' && d.drawing !== undefined && d.drawing !== null && d.drawing !== '';

/** The raw option drawings as written (a JSON text of a list is read too). */
export function rawOptionDrawings(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try { const v = JSON.parse(value) as unknown; return Array.isArray(v) ? v : []; } catch { return []; }
  }
  return [];
}

const BUILT = new Set<string>(BUILTINS);

/** Every text of the drawing with the drawn values (`{F1} N`); expressions (`=…`) keep their names — they read the `let` below. */
function fillTexts(v: unknown, values: Readonly<Record<string, Val>>, depth: number): unknown {
  if (depth > 12) return v;
  if (typeof v === 'string') return v.trimStart().startsWith('=') || !v.includes('{') ? v : fillParams(v, values);
  if (Array.isArray(v)) return v.map((x) => fillTexts(x, values, depth + 1));
  if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillTexts(x, values, depth + 1)]));
  return v;
}

/** The names a drawing defines itself (vars, let) — they win over a drawn value of the same name. */
function ownNames(drawing: Readonly<Record<string, unknown>>): Set<string> {
  const out = new Set<string>();
  for (const key of ['vars', 'let']) {
    const list = drawing[key];
    if (Array.isArray(list)) for (const one of list) if (isObject(one) && typeof one.name === 'string') out.add(one.name.trim());
  }
  return out;
}

/**
 * THE DRAWING WITH THE DRAWN VALUES: texts filled in, every number (param or `let` of the question) a `let` of the drawing
 * (before the drawing's own). Without values the drawing as it is.
 */
export function drawingWithValues(drawing: Readonly<Record<string, unknown>>, values: Readonly<Record<string, Val>> | null): Record<string, unknown> {
  if (values === null || Object.keys(values).length === 0) return { ...drawing };
  const own = ownNames(drawing);
  const theirs = Object.fromEntries(Object.entries(values).filter(([name]) => !own.has(name)));
  /* A placeholder the drawing computes itself (`{fmt(v, 1)}` of its own slider `v`) stays — its own name wins. */
  const filled = fillTexts(drawing, theirs, 0) as Record<string, unknown>;
  const lets = Object.entries(values)
    .filter(([name, v]) => typeof v === 'number' && Number.isFinite(v) && NAME.test(name) && !BUILT.has(name) && reservedGroup(name) === null && !own.has(name))
    .map(([name, v]) => ({ name, value: Number((v as number).toPrecision(12)) }));
  if (lets.length === 0) return filled;
  return { ...filled, let: [...lets, ...(Array.isArray(filled.let) ? filled.let : [])] };
}

/** The drawing of a question as the card carries it (JSON text), values filled in — `undefined`: none. */
export function questionDrawingText(d: Data, values: Readonly<Record<string, Val>> | null): string | undefined {
  if (!hasQuestionDrawing(d)) return undefined;
  const drawing = drawingObject(d.drawing);
  if (drawing === null || !Array.isArray(drawing.elements) || drawing.elements.length === 0) return undefined;
  return JSON.stringify(drawingWithValues(drawing, values));
}

/**
 * The option drawings of a `one`/`many` question in the order of the ORIGINAL options (`kept`: the written positions of the options
 * that stayed — empty ones fall out, `choicesOf`), as texts ('' where none). `undefined`: no option has one.
 */
export function optionDrawingTexts(d: Data, kept: readonly number[], values: Readonly<Record<string, Val>> | null): string[] | undefined {
  if (d.form !== 'one' && d.form !== 'many') return undefined;
  const raw = rawOptionDrawings(d.optionDrawings);
  if (raw.length === 0) return undefined;
  const out = kept.map((i) => {
    const drawing = drawingObject(raw[i]);
    return drawing === null || !Array.isArray(drawing.elements) || drawing.elements.length === 0 ? '' : JSON.stringify(drawingWithValues(drawing, values));
  });
  return out.some((x) => x !== '') ? out : undefined;
}

/**
 * The names a drawing may read of the drawn values — any word of its texts and expressions (for the import warning "the
 * parameters never appear": a drawing that draws them counts).
 */
export function drawingWords(value: unknown): Set<string> {
  const out = new Set<string>();
  const visit = (v: unknown, depth: number): void => {
    if (depth > 12) return;
    if (typeof v === 'string') { for (const m of v.matchAll(/[\p{L}_][\p{L}\p{N}_]*/gu)) out.add(m[0]); return; }
    if (Array.isArray(v)) { v.forEach((x) => visit(x, depth + 1)); return; }
    if (isObject(v)) for (const x of Object.values(v)) visit(x, depth + 1);
  };
  visit(typeof value === 'string' ? drawingObject(value) ?? value : value, 0);
  return out;
}
