/**
 * 2026-12-22 — WRITING A LINE OF THE CALCULATOR (WORKBENCH-ORDER.md §10.2, §10.4): the line being written is a list of tokens with a
 * cursor between them. The calculator's own keys and a real keyboard (`*`, `/`, `^`, `sqrt` …) go through the same few steps, and a
 * typed or pasted text is read by feeding it to them character by character. Pure.
 *
 * <code>
 *   digits      join the number before the cursor ("7", "70"); the decimal sign starts its fraction ("0," when nothing stands before)
 *   letters     make a word ("s", "sq", "sqrt"); "(", a space, a sign or Enter turn it into its function (which opens a bracket) or
 *               constant — a word the calculator has no key for stays a word, and the line says which ("„sin" is not a key here")
 *   ⌫           takes the last digit of a number, the last letter of a word, or the token before the cursor (a link as a whole)
 *   ;           separates the arguments of a function; in English a comma inside a function's brackets does the same
 * </code>
 */

import type { CalcFn, CalcLang, CalcOp, CalcTok } from './calcModel';

/** The keys beyond the digits, the four signs, the brackets and the decimal sign (those every calculator has). */
export type CalcKey = 'sq' | 'pow' | 'sqrt' | 'cbrt' | 'root' | 'pct' | 'pi' | 'e' | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'log' | 'ln' | 'exp' | 'abs' | 'fact' | 'binom';
export const CALC_KEYS: readonly CalcKey[] = ['sq', 'pow', 'sqrt', 'cbrt', 'root', 'pct', 'pi', 'e', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'log', 'ln', 'exp', 'abs', 'fact', 'binom'];
export const isCalcKey = (x: unknown): x is CalcKey => typeof x === 'string' && (CALC_KEYS as readonly string[]).includes(x);

/** Keys with an angle: the display says DEG/RAD as soon as one of them is there. */
export const ANGLE_KEYS: ReadonlySet<CalcKey> = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan']);
/** Functions of two numbers: the separator key is there as soon as one of them is. */
export const TWO_KEYS: ReadonlySet<CalcKey> = new Set(['root', 'binom', 'log']);

/**
 * 2026-12-23 — THE FUNCTION KEYS IN PAGES OF WHOLE KEYS (WB-CALC-14): `count` keys in rows of `slots` places. All of them when they fit;
 * otherwise the first page ends with › and every later one begins with ‹ (each takes a place). The indices of the keys of each page.
 */
export function fnPages(count: number, slots: number): number[][] {
  const n = Math.max(3, Math.floor(slots));
  const range = (from: number, len: number): number[] => Array.from({ length: len }, (_, i) => from + i);
  if (count <= n) return [range(0, Math.max(0, count))];
  const pages: number[][] = [];
  for (let at = 0; at < count;) {
    const room = n - (pages.length === 0 ? 0 : 1);
    const take = count - at <= room ? count - at : room - 1;
    pages.push(range(at, take));
    at += take;
  }
  return pages;
}

/** A constant of the question or of a key set (`g` = 9.81 m/s²). */
export interface CalcConstant {
  readonly name: string;
  readonly value: number;
  readonly unit?: string;
}

/** What one key puts in. */
export function keyTok(key: CalcKey): CalcTok {
  switch (key) {
    case 'sq': return { t: 'o', o: 'sq' };
    case 'pow': return { t: 'o', o: '^' };
    case 'pct': return { t: 'o', o: '%' };
    case 'fact': return { t: 'o', o: '!' };
    case 'pi': return { t: 'c', c: 'pi', v: Math.PI };
    case 'e': return { t: 'c', c: 'e', v: Math.E };
    default: return { t: 'f', f: key };
  }
}

export interface Draft {
  readonly toks: readonly CalcTok[];
  /** The cursor: how many tokens stand before it. */
  readonly at: number;
}
export const EMPTY_DRAFT: Draft = { toks: [], at: 0 };
export const draftOf = (toks: readonly CalcTok[]): Draft => ({ toks: [...toks], at: toks.length });

/** What the calculator of this question allows, and how links are named when a line number is typed (①). */
export interface EditContext {
  readonly keys: ReadonlySet<CalcKey>;
  readonly constants: readonly CalcConstant[];
  readonly lang: CalcLang;
  /** The line with this number (from 1) — for a typed ①. */
  readonly lineOf?: (n: number) => string | null;
}

const before = (d: Draft): CalcTok | undefined => d.toks[d.at - 1];
const put = (d: Draft, tok: CalcTok): Draft => ({ toks: [...d.toks.slice(0, d.at), tok, ...d.toks.slice(d.at)], at: d.at + 1 });
const swapBefore = (d: Draft, tok: CalcTok): Draft => ({ toks: [...d.toks.slice(0, d.at - 1), tok, ...d.toks.slice(d.at)], at: d.at });

/** Insert a token at the cursor (a word before it is resolved first). */
export function typeTok(d0: Draft, tok: CalcTok, ctx: EditContext): Draft {
  return put(resolveWord(d0, ctx), tok);
}

export function typeDigit(d0: Draft, digit: string, ctx: EditContext): Draft {
  const d = resolveWord(d0, ctx);
  const b = before(d);
  if (b?.t === 'n') return swapBefore(d, { t: 'n', s: b.s === '0' ? digit : b.s + digit });
  return put(d, { t: 'n', s: digit });
}

export function typeDecimal(d0: Draft, ctx: EditContext): Draft {
  const d = resolveWord(d0, ctx);
  const b = before(d);
  if (b?.t === 'n') return b.s.includes('.') || /e/i.test(b.s) ? d : swapBefore(d, { t: 'n', s: `${b.s}.` });
  return put(d, { t: 'n', s: '0.' });
}

const BINARY: ReadonlySet<CalcOp> = new Set(['+', '*', '/', '^']);

/** A sign. A second sign of the four in a row replaces the first (as on a pocket calculator); a minus after one stays (−3). */
export function typeOp(d0: Draft, o: CalcOp, ctx: EditContext): Draft {
  const d = resolveWord(d0, ctx);
  if (o === '(' && before(d)?.t === 'f' && before(d0)?.t === 'w') return d;
  const b = before(d);
  if (BINARY.has(o) && b?.t === 'o' && (BINARY.has(b.o) || b.o === '-') && d.at > 1) return swapBefore(d, { t: 'o', o });
  return put(d, { t: 'o', o });
}

/** A letter of a word (a function or a constant typed on a keyboard). */
export function typeLetter(d: Draft, ch: string): Draft {
  const b = before(d);
  if (b?.t === 'w') return swapBefore(d, { t: 'w', s: (b.s + ch).slice(0, 20) });
  return put(d, { t: 'w', s: ch });
}

/** The words of the functions and constants, as they may be typed (the Polish `tg` beside `tan`). */
const FN_WORDS: Readonly<Record<string, CalcFn>> = {
  sqrt: 'sqrt', '√': 'sqrt', pierw: 'sqrt', cbrt: 'cbrt', '∛': 'cbrt', root: 'root', sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan',
  asin: 'asin', arcsin: 'asin', acos: 'acos', arccos: 'acos', atan: 'atan', arctan: 'atan', arctg: 'atan', log: 'log', lg: 'log', log10: 'log',
  ln: 'ln', exp: 'exp', abs: 'abs', binom: 'binom', ncr: 'binom'
};

/** The token a word stands for here — null: none (or no key for it on this calculator). */
export function wordTok(word: string, ctx: EditContext): CalcTok | null {
  const w = word.toLowerCase();
  const own = ctx.constants.find((c) => c.name === word) ?? ctx.constants.find((c) => c.name.toLowerCase() === w);
  if (own !== undefined) return { t: 'c', c: own.name, v: own.value, ...(own.unit === undefined ? {} : { u: own.unit }) };
  if ((w === 'pi' || w === 'π') && ctx.keys.has('pi')) return { t: 'c', c: 'pi', v: Math.PI };
  if (w === 'e' && ctx.keys.has('e')) return { t: 'c', c: 'e', v: Math.E };
  const fn = FN_WORDS[w];
  if (fn !== undefined && ctx.keys.has(fn)) return { t: 'f', f: fn };
  return null;
}

/** The word before the cursor turned into its token (a function opens its bracket itself: a "(" typed after it is not doubled). */
export function resolveWord(d: Draft, ctx: EditContext): Draft {
  const b = before(d);
  if (b?.t !== 'w') return d;
  const tok = wordTok(b.s, ctx);
  return tok === null ? d : swapBefore(d, tok);
}

export function backspace(d: Draft): Draft {
  const b = before(d);
  if (b === undefined) return d;
  if (b.t === 'n' && b.s.length > 1 && b.s.length <= 12) return swapBefore(d, { t: 'n', s: b.s.slice(0, -1) });
  if (b.t === 'w' && b.s.length > 1) return swapBefore(d, { t: 'w', s: b.s.slice(0, -1) });
  return { toks: [...d.toks.slice(0, d.at - 1), ...d.toks.slice(d.at)], at: d.at - 1 };
}

export const moveCursor = (d: Draft, delta: number): Draft => ({ toks: d.toks, at: Math.max(0, Math.min(d.toks.length, d.at + delta)) });
export const setCursor = (d: Draft, at: number): Draft => ({ toks: d.toks, at: Math.max(0, Math.min(d.toks.length, at)) });

/** Does the cursor stand inside the brackets of a function (where an English comma separates arguments)? */
function inFunction(d: Draft): boolean {
  let depth = 0;
  for (let i = d.at - 1; i >= 0; i -= 1) {
    const tok = d.toks[i]!;
    if (tok.t === 'o' && tok.o === ')') depth += 1;
    else if ((tok.t === 'o' && tok.o === '(') || tok.t === 'f') {
      if (depth === 0) return tok.t === 'f';
      depth -= 1;
    }
  }
  return false;
}

const CIRCLED = (ch: string): number | null => {
  const c = ch.codePointAt(0) ?? 0;
  if (c >= 0x2460 && c <= 0x2473) return c - 0x2460 + 1;
  if (c >= 0x3251 && c <= 0x325f) return c - 0x3251 + 21;
  if (c >= 0x32b1 && c <= 0x32bf) return c - 0x32b1 + 36;
  return null;
};

/**
 * ONE KEY OF A REAL KEYBOARD (or one character of a typed text): the changed draft, `'enter'`, or null when the key means nothing
 * here (the screen lets it through).
 */
export function keyInput(d: Draft, key: string, ctx: EditContext): Draft | 'enter' | null {
  if (key === 'Enter' || key === '=') return 'enter';
  if (key === 'Backspace') return backspace(d);
  if (key === 'ArrowLeft') return moveCursor(resolveWord(d, ctx), -1);
  if (key === 'ArrowRight') return moveCursor(resolveWord(d, ctx), 1);
  if (key === 'Home') return setCursor(d, 0);
  if (key === 'End') return setCursor(d, d.toks.length);
  if (key.length !== 1 && CIRCLED(key) === null) return null;
  if (/^[0-9]$/.test(key)) return typeDigit(d, key, ctx);
  if (key === '.') return typeDecimal(d, ctx);
  if (key === ',') return ctx.lang === 'en' && inFunction(d) ? typeOp(d, ';', ctx) : typeDecimal(d, ctx);
  if (key === ';') return typeOp(d, ';', ctx);
  if (key === '+') return typeOp(d, '+', ctx);
  if (key === '-' || key === '−' || key === '–') return typeOp(d, '-', ctx);
  if (key === '*' || key === '×' || key === '·') return typeOp(d, '*', ctx);
  if (key === '/' || key === '÷' || key === ':') return typeOp(d, '/', ctx);
  if (key === '(' || key === '[') return typeOp(d, '(', ctx);
  if (key === ')' || key === ']') return typeOp(d, ')', ctx);
  if (key === '^') return ctx.keys.has('pow') || ctx.keys.has('sq') ? typeOp(d, '^', ctx) : null;
  if (key === '²') return ctx.keys.has('sq') ? typeOp(d, 'sq', ctx) : null;
  if (key === '%') return ctx.keys.has('pct') ? typeOp(d, '%', ctx) : null;
  if (key === '!') return ctx.keys.has('fact') ? typeOp(d, '!', ctx) : null;
  if (key === 'π') return ctx.keys.has('pi') ? typeTok(d, { t: 'c', c: 'pi', v: Math.PI }, ctx) : null;
  if (key === '√') return ctx.keys.has('sqrt') ? typeTok(d, { t: 'f', f: 'sqrt' }, ctx) : null;
  if (key === '∛') return ctx.keys.has('cbrt') ? typeTok(d, { t: 'f', f: 'cbrt' }, ctx) : null;
  if (key === ' ') return resolveWord(d, ctx);
  const circled = CIRCLED(key);
  if (circled !== null) {
    const id = ctx.lineOf?.(circled) ?? null;
    return id === null ? d : typeTok(d, { t: 'r', id }, ctx);
  }
  if (/^\p{L}$/u.test(key)) return typeLetter(d, key);
  return null;
}

/** A typed or pasted text read into tokens (the same steps as typing it). */
export function readLineText(text: string, ctx: EditContext): readonly CalcTok[] {
  let d: Draft = EMPTY_DRAFT;
  for (const ch of Array.from(text)) {
    const next = keyInput(d, ch, ctx);
    if (next !== null && next !== 'enter') d = next;
  }
  return resolveWord(d, ctx).toks;
}
