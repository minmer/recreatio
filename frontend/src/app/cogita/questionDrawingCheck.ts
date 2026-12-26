/**
 * 2026-12-10 — ARE THE PICTURES OF A QUESTION RIGHT, before it is imported (`questionDrawing.ts`)? For the import preview
 * (`json.ts`), MCP `check_import` and `check_drawing` (bundled with Jint, `importCheck/server.ts`):
 * <code>
 *   JSON       "drawing" / each of "optionDrawings" a drawing with "elements"? (otherwise the card has no picture)
 *   place      "optionDrawings" only on one/many, one per option, still (their controls are not shown)
 *   layout     like a slide drawing (`drawingLayout.ts`, place card / option): texts overlapping, outside, axis titles,
 *              built-in names, too many controls for a phone with the question
 *   answer     a text of the picture shows what is asked: the expected number (within its tolerance or the shown digits),
 *              the right option (when not every option stands there), the accepted word — a warning, never an error
 * </code>
 * With "params" the question is drawn with a few fixed seeds and the picture checked with the drawn values.
 */

import { t } from '../core/i18n';
import { layoutDrawing, layoutWarnings, type DrawingLayoutReport, type LayoutOptions } from '../pages/motion/drawingLayout';
import { questionCard } from './cards';
import type { Card } from './cardBasics';
import { choicesOf } from './questionTypes';
import { drawingObject, hasQuestionDrawing, rawOptionDrawings } from './questionDrawing';
import type { KitLookup } from '../pages/motion/scene/kitRefs';
import { planWithKits, questionWithKits } from './questionGraphic';

type Data = Readonly<Record<string, unknown>>;
interface PlannedEntity { readonly id: string; readonly kinds: readonly string[]; readonly data: Data }

/** At most so many layout problems per picture as a warning (the rest as one line). */
const PER_DRAWING = 4;
/** Seeds a question with "params" is drawn with for the check. */
const SEEDS = ['check-1', 'check-2', 'check-3'];

/** Whether a drawing value is a usable drawing (an object with elements). */
const usable = (value: unknown): boolean => {
  const d = drawingObject(value);
  return d !== null && Array.isArray(d.elements) && d.elements.length > 0;
};

/** A card of the question as a learner would get it (drawn with `seed`) — `null`: none (no answer, a generator that needs the base). */
function sampleCard(id: string, data: Data, seed: string): Card | null {
  try { return questionCard({ id, kinds: ['question'], data }, seed); } catch { return null; }
}

/** The texts a drawing shows (every value set of the layout: start, slider ends …). */
const shownTexts = (report: DrawingLayoutReport): string[] =>
  [...new Set(report.cases.flatMap((c) => c.boxes.filter((b) => (b.kind === 'text' || b.kind === 'axisTitle') && typeof b.text === 'string').map((b) => b.text!.trim())))].filter((x) => x !== '');

/** A number standing for itself — not the index of a name („F1”, „v₂”). */
const NUMBER = /(?<![\p{L}_\d.,])[-−]?\d+(?:[.,]\d+)?/gu;

/** The numbers in a text with half a unit of their last shown digit ("12,3" → 12.3 ± 0.05). */
function numbersIn(text: string): { value: number; half: number }[] {
  return [...text.matchAll(NUMBER)].map((m) => {
    const raw = m[0].replace('−', '-').replace(',', '.');
    const digits = raw.includes('.') ? raw.split('.')[1]!.length : 0;
    /* A whole number is the number itself; a decimal stands for what rounds to it. */
    return { value: Number(raw), half: digits === 0 ? 0 : 0.5 * 10 ** -digits };
  }).filter((n) => Number.isFinite(n.value));
}

const lower = (s: string) => s.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
/** Whether `all` has `word` as a whole word (or phrase) — „A” is not found in „Kraków”. */
const hasWord = (all: string, word: string): boolean => {
  const w = lower(word);
  if (w === '') return false;
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, 'u').test(all);
};

/**
 * WHAT OF THE ANSWER THE PICTURE SHOWS AS TEXT: for `number` a number within the tolerance (or the digits it shows) of an
 * expected value — unless the prompt itself has that number (then it is given); for `one`/`many` the text of a right option when
 * not every option stands in the picture; for `text`/`gap` an accepted answer (3 letters or more). The words found (empty: none).
 */
export function answerShownIn(card: Card, texts: readonly string[]): string[] {
  const a = card.answer;
  const prompt = card.prompt.map((p) => p.markup ?? p.text).join(' ');
  const out: string[] = [];
  if (a.form === 'number') {
    const given = numbersIn(prompt);
    for (const v of a.values) {
      if (v === 0) continue;
      const tol = a.relative ? Math.abs(v) * a.tolerance : a.tolerance;
      const near = (n: { value: number; half: number }) => Math.abs(n.value - v) <= Math.max(tol, n.half, Math.abs(v) * 1e-9);
      if (given.some((n) => Math.abs(n.value - v) <= Math.max(tol, Math.abs(v) * 1e-9))) continue;
      const hit = texts.find((x) => numbersIn(x).some(near));
      if (hit !== undefined) out.push(hit);
    }
  } else if (a.form === 'one' || a.form === 'many') {
    const all = lower(texts.join(' | '));
    const right = a.form === 'one' ? [a.options[a.correct] ?? ''] : a.correct.map((i) => a.options[i] ?? '');
    const present = a.options.filter((o) => hasWord(all, o));
    if (present.length < a.options.length) for (const r of right) if (hasWord(all, r)) out.push(r);
  } else if (a.form === 'text' || a.form === 'gap') {
    const all = lower(texts.join(' | '));
    for (const w of a.accepted) if (lower(w).length >= 3 && hasWord(all, w)) out.push(w);
  }
  return [...new Set(out)];
}

/** What a picture of a question is checked with: the drawing (text, drawn values filled in) and where it stands. */
export interface QuestionPicture {
  readonly text: string;
  readonly place: 'card' | 'option';
  /** For an option: its number as written (1-based). */
  readonly option?: number;
}

/** The pictures of one drawn card: the question's, then the options' (back in the written order). */
function picturesOf(card: Card | null, data: Data): QuestionPicture[] {
  const out: QuestionPicture[] = [];
  if (card !== null) {
    if (card.drawing !== undefined) out.push({ text: card.drawing, place: 'card' });
    const a = card.answer;
    if (card.optionDrawings !== undefined && (a.form === 'one' || a.form === 'many')) {
      const { options, kept } = choicesOf(data);
      card.optionDrawings.forEach((text, shown) => {
        const at = options.indexOf(a.options[shown] ?? '');
        if (text !== '') out.push({ text, place: 'option', option: (kept[at] ?? shown) + 1 });
      });
      out.sort((x, y) => (x.option ?? 0) - (y.option ?? 0));
    }
    return out;
  }
  /* No card (no answer yet, a generator that needs the base): the pictures as written. */
  if (usable(data.drawing)) out.push({ text: JSON.stringify(drawingObject(data.drawing)), place: 'card' });
  rawOptionDrawings(data.optionDrawings).forEach((d, i) => { if (usable(d)) out.push({ text: JSON.stringify(drawingObject(d)), place: 'option', option: i + 1 }); });
  return out;
}

/** The layout of one picture of a question — as a slide drawing, in its place on the card. */
export function pictureLayout(p: QuestionPicture, options: Omit<LayoutOptions, 'place'> = {}): DrawingLayoutReport {
  return layoutDrawing(p.text, { ...options, place: p.place });
}

/** Whether a question has pictures to check (a "drawing" on a form other than `interactive`, or "optionDrawings"). */
export const hasQuestionPictures = (data: Data): boolean => hasQuestionDrawing(data) || data.optionDrawings !== undefined;

/**
 * THE PROBLEMS OF THE PICTURES OF ONE QUESTION, in words (each starting with where: "the drawing" / "the picture of option 2").
 * `layout`: also the layout (import preview: quick, phone only).
 */
export function questionPictureProblems(id: string, data: Data, layout = true): string[] {
  if (!hasQuestionPictures(data)) return [];
  const out: string[] = [];
  const where = (p: QuestionPicture) => (p.place === 'card' ? t('cogitaData.questionDrawing.drawing') : t('cogitaData.questionDrawing.option', { n: p.option ?? 0 }));
  if (data.form !== 'interactive' && data.drawing !== undefined && data.drawing !== null && data.drawing !== '' && !usable(data.drawing)) out.push(t('cogitaData.questionDrawing.broken'));
  if (data.optionDrawings !== undefined) {
    const raw = rawOptionDrawings(data.optionDrawings);
    if (data.form !== 'one' && data.form !== 'many') out.push(t('cogitaData.questionDrawing.optionsOnlyChoice', { form: String(data.form ?? '') }));
    else {
      const count = Array.isArray(data.options) ? data.options.length : choicesOf(data).options.length;
      if (!Array.isArray(data.optionDrawings) && raw.length === 0) out.push(t('cogitaData.questionDrawing.optionsNotList'));
      else if (raw.length !== count) out.push(t('cogitaData.questionDrawing.optionsCount', { drawings: raw.length, options: count }));
      raw.forEach((d, i) => {
        if (d === null || d === '' || d === undefined) return;
        if (!usable(d)) { out.push(t('cogitaData.questionDrawing.optionBroken', { n: i + 1 })); return; }
        const o = drawingObject(d)!;
        if ((Array.isArray(o.controls) && o.controls.length > 0) || o.sim !== undefined) out.push(t('cogitaData.questionDrawing.optionStill', { n: i + 1 }));
      });
    }
  }
  const drawn = data.params !== undefined;
  const seen = new Set<string>();
  /* With params: the layout of the first draw (the others differ only in their numbers), the answer of every draw — said once. */
  let leaked = false;
  for (const [k, seed] of (drawn ? SEEDS : [SEEDS[0]!]).entries()) {
    const card = sampleCard(id, data, seed);
    for (const p of picturesOf(card, data)) {
      const solved = (data.sceneTask as { solved?: unknown } | undefined)?.solved;
      const report = pictureLayout(p, { devices: ['phone'], maxBoxes: 400, quick: true, ...(solved == null ? {} : { solved }) });
      if (report.error !== undefined) continue;
      if (layout && k === 0) {
        /* Small texts count here (a slide leaves them to check_drawing): the picture of a question is smaller, an option's much smaller. */
        const small = report.problems.filter((x) => x.code === 'text.small' && x.device === 'phone').map((x) => x.message);
        const list = [...layoutWarnings(report, { slide: p.place === 'card' }), ...small];
        for (const w of list.slice(0, PER_DRAWING)) { const s = `${where(p)}: ${w}`; if (!seen.has(s)) { seen.add(s); out.push(s); } }
        if (list.length > PER_DRAWING) { const s = t('cogitaData.questionDrawing.moreLayout', { where: where(p), count: list.length - PER_DRAWING }); if (!seen.has(s)) { seen.add(s); out.push(s); } }
      }
      /* The pictures of the options ARE the options — only the question's picture can give the answer away. */
      if (p.place === 'card' && card !== null && !leaked) {
        const text = answerShownIn(card, shownTexts(report))[0];
        if (text !== undefined) { leaked = true; out.push(t('cogitaData.questionDrawing.answerShown', { text, answer: answerWords(card) })); }
      }
    }
  }
  return out;
}

/** What is asked, short (for the message). */
function answerWords(card: Card): string {
  const a = card.answer;
  if (a.form === 'number') return `${a.values.map((v) => String(Number(v.toPrecision(6)))).join(' / ')}${a.unit === '' ? '' : ` ${a.unit}`}`;
  if (a.form === 'one') return a.options[a.correct] ?? '';
  if (a.form === 'many') return a.correct.length === 0 ? t('cogitaLearn.choice.none') : a.correct.map((i) => a.options[i] ?? '').join(', ');
  if (a.form === 'text' || a.form === 'gap') return a.accepted[0] ?? '';
  return '';
}

/** THE WARNINGS OF THE PICTURES OF QUESTIONS of a planned import — empty: all well (or none). */
export function questionDrawingImportWarnings(plan: { readonly entities: readonly PlannedEntity[]; readonly docs?: Parameters<typeof planWithKits>[0]; readonly kit?: KitLookup }): string[] {
  const out: string[] = [];
  const put = planWithKits(plan.docs, plan.kit);
  for (const e of plan.entities) {
    if (!e.kinds.includes('question') || !hasQuestionPictures(e.data)) continue;
    const prompt = typeof e.data.prompt === 'string' && e.data.prompt.trim() !== '' ? e.data.prompt.trim() : e.id;
    const name = t('cogitaData.questionDrawing.question', { name: prompt.length > 60 ? `${prompt.slice(0, 59)}…` : prompt });
    for (const p of questionPictureProblems(e.id, questionWithKits(e.data, put))) out.push(`${name}: ${p}`);
  }
  return out;
}

/**
 * 2026-12-10 — FOR MCP `check_drawing` with a question: the picture to lay out (the question's, or of option `option`, 1-based,
 * as written) drawn with a fixed seed, and what of the answer it shows. `null`: the question has no such picture.
 */
export function questionPictureFor(data: Data, option: number | null): { readonly picture: QuestionPicture; readonly shown: (report: DrawingLayoutReport) => string[] } | null {
  const card = sampleCard('check', data, SEEDS[0]!);
  const pictures = picturesOf(card, data);
  const picture = option === null ? pictures.find((p) => p.place === 'card') : pictures.find((p) => p.place === 'option' && p.option === option);
  if (picture === undefined) return null;
  return {
    picture,
    shown: (report) => (picture.place === 'card' && card !== null ? answerShownIn(card, shownTexts(report)).map((text) => t('cogitaData.questionDrawing.answerShown', { text, answer: answerWords(card) })) : [])
  };
}
