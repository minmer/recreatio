/**
 * 2026-12-22 — WHAT THE IMPORT CHECK SAYS ABOUT THE CALCULATOR (WORKBENCH-ORDER.md §10.3), for a document of the format
 * `knowledge-base`. Registered by package KITS in `src/app/importCheck/` (one function, `calcImportNotes`). Pure; words in the app's
 * language.
 *
 * <code>
 *   advice    ONE line for all number questions where nothing is written (on the question, its worksheet or the settings):
 *             "12 questions ask for a number and do not say whether a calculator is allowed; they have one."
 *   warnings  the keys do not fit: the solution or the `let` of a generated question uses `sqrt`, `sin` … and its calculator has
 *             no such key; a key set named that the world does not have; a key set that names keys no calculator has
 * </code>
 */

import { t } from '../../core/i18n';
import { isCalcKey, type CalcKey } from './calcEdit';
import { decideCalc, isNumberAnswer, readKeySet, type CalcLayer } from './calcRule';

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter(isObj) : []);
const lower = (x: unknown): string => (typeof x === 'string' ? x.toLowerCase() : '');

/** The words of `expr.ts` that need a key of the calculator. */
const NEEDS: Readonly<Record<string, CalcKey>> = {
  sqrt: 'sqrt', cbrt: 'cbrt', root: 'root', sin: 'sin', cos: 'cos', tan: 'tan', asin: 'asin', acos: 'acos', atan: 'atan',
  log: 'log', log10: 'log', log2: 'log', ln: 'ln', exp: 'exp', abs: 'abs', fact: 'fact', binom: 'binom', pow: 'pow', pi: 'pi'
};

/** The keys a written calculation needs (`sqrt(…)`, `x^2` …). */
export function keysUsedIn(text: string): CalcKey[] {
  const out = new Set<CalcKey>();
  for (const m of text.matchAll(/\b([a-z][a-z0-9]*)\s*(\()?/gi)) {
    const word = m[1]!.toLowerCase();
    const key = NEEDS[word];
    if (key === undefined || (key !== 'pi' && m[2] === undefined)) continue;
    out.add(key);
  }
  /* a square is a key of its own (x²); any other power needs xʸ */
  for (const m of text.matchAll(/\^\s*([^\s+\-*/^]*)/g)) out.add(m[1] === '2' ? 'sq' : 'pow');
  return [...out];
}

/** All texts of a question in which its calculation is written: `solution` and the expressions of `let`. */
function calculationsOf(data: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof data.solution === 'string') parts.push(data.solution);
  const walk = (v: unknown): void => {
    if (typeof v === 'string') parts.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v)) Object.values(v).forEach(walk);
  };
  walk(data.let);
  return parts.join('\n');
}

const asksNumber = (data: Record<string, unknown>): boolean => {
  if (data.form === 'number') return true;
  if (data.form !== 'gap') return false;
  const answers = Array.isArray(data.answers) ? data.answers : [];
  if (answers.length > 0) return typeof answers[0] === 'string' ? isNumberAnswer(answers[0]) : typeof answers[0] === 'number';
  const gaps = typeof data.prompt === 'string' ? [...data.prompt.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!.trim()) : [];
  return gaps.some(isNumberAnswer);
};

const isQuestion = (row: Record<string, unknown>): boolean =>
  row.kind === 'question' || (Array.isArray(row.kinds) && row.kinds[0] === 'question');

/** The key sets a document brings (kits of kind `calculator`; one kit document may hold several in `kits`). */
function keySetsOf(doc: Record<string, unknown>): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  const take = (k: Record<string, unknown>): void => {
    if (k.kind === 'calculator' && typeof k.ref === 'string') out.set(k.ref, k);
    for (const inner of list(k.kits)) take(inner);
  };
  for (const k of list(doc.kits)) take(k);
  return out;
}

export interface CalcImportNotes {
  /** One line at most: number questions where nothing is written (they have a calculator). */
  readonly advice: readonly string[];
  readonly warnings: readonly string[];
}

/** THE NOTES FOR ONE IMPORT DOCUMENT (format `knowledge-base`). Never throws. */
export function calcImportNotes(doc: unknown): CalcImportNotes {
  if (!isObj(doc)) return { advice: [], warnings: [] };
  const warnings: string[] = [];
  const sets = keySetsOf(doc);
  for (const [ref, raw] of sets) {
    const read = readKeySet(raw);
    if (read !== null && read.unknown.length > 0) warnings.push(t('calculator.check.unknownKeys', { name: ref, keys: read.unknown.join(', ') }));
  }
  const lookup = (name: string): unknown => sets.get(name);
  const base = list(doc.settings).find((s) => s.calculator !== undefined)?.calculator;
  const sheets = new Map<string, unknown>();
  for (const w of [...list(doc.worksheets), ...list(doc.workspaces)]) if (typeof w.ref === 'string') sheets.set(w.ref.toLowerCase(), w.calculator);
  let silent = 0;
  for (const row of list(doc.entities)) {
    if (!isQuestion(row) || row.remove === true || !isObj(row.data)) continue;
    const data = row.data;
    const sheet = sheets.get(lower(data.owner));
    const layers: CalcLayer[] = [{ level: 'question', calculator: data.calculator }, { level: 'worksheet', calculator: sheet }, { level: 'base', calculator: base }];
    const asks = asksNumber(data);
    const decision = decideCalc(layers, asks, lookup);
    if (asks && decision.from === 'rule') silent += 1;
    const name = typeof data.prompt === 'string' && data.prompt.trim() !== '' ? data.prompt.trim().slice(0, 60) : typeof row.ref === 'string' ? row.ref : '?';
    if (decision.missing !== null) warnings.push(t('calculator.check.missingSet', { question: name, name: decision.missing }));
    if (!decision.on) continue;
    const lacking = keysUsedIn(calculationsOf(data)).filter((k) => isCalcKey(k) && !decision.keys.keys.has(k) && !(k === 'sq' && decision.keys.keys.has('pow')));
    if (lacking.length > 0) warnings.push(t('calculator.check.keysMissing', { question: name, keys: lacking.join(', '), set: decision.keys.ref }));
  }
  return { advice: silent > 0 ? [t('calculator.check.unsaid', { count: silent })] : [], warnings };
}
