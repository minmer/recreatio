/**
 * 2026-12-22 — THE CALCULATOR AS A STRIP OF PAPER (WORKBENCH-ORDER.md §10): every calculation stays as a line, the lines are
 * connected. Pure: no screen, no storage.
 *
 * <code>
 *   a line     a list of TOKENS, never a string: numbers as typed, signs, functions (they open a bracket), constants, and LINKS to
 *              other lines (`{ t: 'r', id }`) — a link survives every edit, a decimal comma stays a comma
 *   order      a line is computed after the lines it uses (not by its place); a circle is refused when it would be made
 *   computing  the tokens are read into a small tree, written as an expression of `pages/motion/expr.ts` and run with `compile`
 *              (no `eval`); division, powers and the functions go through checked helpers, so a division by zero is said in words
 *              ("Division by zero") at its own line, and the lines that use it wait ("needs ①") — never NaN
 *   per cent   `a + b %` = a + b % · a (and minus); `b %` alone = b / 100 — the line shows it written out (`reading`)
 *   angles     degrees unless the strip says radians (`deg`)
 *   numbers    kept in full, shown with ten significant digits (`0,1 + 0,2` → `0,3`), very large and small ones as `6,67 · 10⁻¹¹`;
 *              the decimal sign of the language (`,` in German and Polish, where `;` separates the arguments of a function)
 * </code>
 *
 * Checked in `scripts/app-calculator-check.mjs` (every case of the order's table).
 */

import { tIn } from '../../core/i18n';
import { compile, FUNCTIONS, isExprError, type KitFunction, type Val } from '../../pages/motion/expr';
import type { CalcLineView } from '../../pages/motion/bench/benchTypes';

export type CalcLang = 'en' | 'de' | 'pl';

/* -- tokens -------------------------------------------------------------------------------------------------------------------- */

/** The signs: the four, power, brackets, the separator of arguments, per cent, square (x²), factorial (n!). */
export type CalcOp = '+' | '-' | '*' | '/' | '^' | '(' | ')' | ';' | '%' | 'sq' | '!';
export const CALC_OPS: readonly CalcOp[] = ['+', '-', '*', '/', '^', '(', ')', ';', '%', 'sq', '!'];

/** The functions a key may bring (each opens a bracket). */
export type CalcFn = 'sqrt' | 'cbrt' | 'root' | 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'log' | 'ln' | 'exp' | 'abs' | 'binom';
export const CALC_FNS: Readonly<Record<CalcFn, { readonly min: number; readonly max: number; readonly angle?: 'in' | 'out' }>> = {
  sqrt: { min: 1, max: 1 }, cbrt: { min: 1, max: 1 }, root: { min: 2, max: 2 },
  sin: { min: 1, max: 1, angle: 'in' }, cos: { min: 1, max: 1, angle: 'in' }, tan: { min: 1, max: 1, angle: 'in' },
  asin: { min: 1, max: 1, angle: 'out' }, acos: { min: 1, max: 1, angle: 'out' }, atan: { min: 1, max: 1, angle: 'out' },
  log: { min: 1, max: 2 }, ln: { min: 1, max: 1 }, exp: { min: 1, max: 1 }, abs: { min: 1, max: 1 }, binom: { min: 2, max: 2 }
};
export const isCalcFn = (x: unknown): x is CalcFn => typeof x === 'string' && Object.prototype.hasOwnProperty.call(CALC_FNS, x);

export type CalcTok =
  /** a number as typed, with a point (`"0.1"`, `"35"`, a kept result in full: `"219.9114857512855"`) */
  | { readonly t: 'n'; readonly s: string }
  /** a linked result: the line it comes from */
  | { readonly t: 'r'; readonly id: string }
  | { readonly t: 'o'; readonly o: CalcOp }
  | { readonly t: 'f'; readonly f: CalcFn }
  /** a constant: π, e, or one of the question (`g` = 9.81 m/s²) — its value and unit travel with it */
  | { readonly t: 'c'; readonly c: string; readonly v: number; readonly u?: string }
  /** a word being typed on a keyboard (`sq…`); a line that still holds one says which word it does not know */
  | { readonly t: 'w'; readonly s: string };

export interface CalcLine {
  readonly id: string;
  readonly toks: readonly CalcTok[];
  /** A name the learner gave it („circumference"). */
  readonly name?: string;
  /** The question it was written under (its key): a thin line naming the question stands between the calculations. */
  readonly q?: string;
}

/** The way to an answer, kept with the answer (the lines as they were when it was checked). */
export interface CalcWay {
  readonly at: number;
  /** The line the answer came from (its number then). */
  readonly n: number;
  readonly text: string;
  readonly lines: readonly CalcLineView[];
}

export interface CalcStrip {
  readonly v: 1;
  readonly lines: readonly CalcLine[];
  /** The next number for an id. */
  readonly seq: number;
  /** Angles in degrees (else radians). */
  readonly deg: boolean;
  /** When it last changed (ms) — the younger strip counts across devices. */
  readonly at: number;
  /** The names of the questions the lines were written under (key → name). */
  readonly qs: Readonly<Record<string, string>>;
  /** The ways to the answers (question key → way). */
  readonly ways: Readonly<Record<string, CalcWay>>;
}

export const emptyStrip = (at = 0): CalcStrip => ({ v: 1, lines: [], seq: 1, deg: true, at, qs: {}, ways: {} });

/* -- errors in words ---------------------------------------------------------------------------------------------------------- */

export type CalcErrorCode =
  | 'empty' | 'incomplete' | 'extraClose' | 'adjacent' | 'args' | 'unknownWord' | 'divZero' | 'domain' | 'tooBig' | 'circle' | 'needs' | 'missing';

export interface CalcError {
  readonly code: CalcErrorCode;
  /** the function (domain, args) */
  readonly fn?: string;
  /** the word nobody knows */
  readonly word?: string;
  /** the numbers of the lines it waits for */
  readonly need?: readonly number[];
}

export interface LineResult {
  readonly value: number | null;
  readonly error: CalcError | null;
  /** The ids of the lines it uses (directly). */
  readonly uses: readonly string[];
  /** A line with per cent, written out (`200 + 10 % · 200`); else null. */
  readonly reading: string | null;
}

const NUM_CIRCLE = (n: number): string => {
  if (n >= 1 && n <= 20) return String.fromCodePoint(0x2460 + n - 1);
  if (n >= 21 && n <= 35) return String.fromCodePoint(0x3251 + n - 21);
  if (n >= 36 && n <= 50) return String.fromCodePoint(0x32b1 + n - 36);
  return `(${n})`;
};
/** The number of a line as it is shown: ①, ②, … (51) … */
export const lineMark = (n: number): string => NUM_CIRCLE(n);

/** The sentence of an error, in a language. */
export function errorWords(e: CalcError, lang: CalcLang): string {
  if (e.code === 'needs') return tIn(lang, 'calculator.error.needs', { lines: (e.need ?? []).map(lineMark).join(' ') });
  if (e.code === 'unknownWord') return tIn(lang, 'calculator.error.unknownWord', { word: e.word ?? '' });
  if (e.code === 'domain' || e.code === 'args') return tIn(lang, `calculator.error.${e.code}`, { fn: fnWords(e.fn ?? '', lang) });
  return tIn(lang, `calculator.error.${e.code}`);
}

/** How a function is written on its key (`tg` in Polish). */
export const fnWords = (fn: string, lang: CalcLang): string => (isCalcFn(fn) || fn === 'pow' || fn === 'fact' ? tIn(lang, `calculator.fn.${fn}`) : fn);

/* -- numbers ------------------------------------------------------------------------------------------------------------------ */

const SUP: Readonly<Record<string, string>> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '' };
const decimalSign = (lang: CalcLang): string => (lang === 'en' ? '.' : ',');
/** A narrow no-break space between the thousands (from 10 000 on), in every language — a comma there would read as a decimal sign. */
const GROUP = '\u202F';

function grouped(int: string): string {
  if (int.length <= 4) return int;
  let out = '';
  for (let i = 0; i < int.length; i += 1) {
    if (i > 0 && (int.length - i) % 3 === 0) out += GROUP;
    out += int[i];
  }
  return out;
}

/** Ten significant digits, the zeros at the end gone, as a plain decimal (`"439.8229715"`) — or null when it needs the power of ten. */
function plainDigits(n: number): string | null {
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e10 || a < 1e-6)) return null;
  const s = String(Number(n.toPrecision(10)));
  return /e/i.test(s) ? null : s;
}

/**
 * A RESULT AS IT IS SHOWN: ten significant digits, the decimal sign of the language, thousands apart from 10 000 on (`group`), a
 * real minus; very large and very small numbers as `6,67 · 10⁻¹¹`. `null`/NaN: "–".
 */
export function fmtValue(n: number | null, lang: CalcLang, group = true): string {
  if (n === null || !Number.isFinite(n)) return '–';
  if (n === 0) return '0';
  const plain = plainDigits(n);
  if (plain === null) {
    const [m, e] = n.toExponential(9).split('e');
    const mant = (m ?? '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', decimalSign(lang)).replace('-', '−');
    const exp = String(Number(e)).split('').map((c) => SUP[c] ?? c).join('');
    return `${mant} · 10${exp}`;
  }
  const neg = plain.startsWith('-');
  const [int, frac] = (neg ? plain.slice(1) : plain).split('.');
  return `${neg ? '−' : ''}${group ? grouped(int ?? '') : int}${frac === undefined ? '' : decimalSign(lang) + frac}`;
}

/** What arrives in an answer field: the number as displayed, without the thousands apart, with a plain minus (`check.ts` reads it). */
export function answerText(n: number, lang: CalcLang): string {
  const shown = fmtValue(n, lang, false);
  return shown.replace('−', '-');
}

/**
 * A NUMBER WRITTEN BY SOMEBODY (a field, a cell, a dropped text): both decimal signs are understood; spaces and thousands apart are
 * dropped; `6,67 · 10⁻¹¹` and `6.67e-11` read. In English a comma before exactly three digits groups thousands ("12,500").
 */
export function readNumberText(raw: string, lang: CalcLang): number | null {
  let s = raw.trim().replace(/[\s\u202F\u00A0]/g, '').replace(/[−–]/g, '-');
  if (s === '') return null;
  const sci = /^([-+]?[\d.,]+)[·×x*]10([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\^[-+]?\d+)$/.exec(s);
  let power = 0;
  if (sci !== null) {
    const ex = sci[2]!.startsWith('^') ? sci[2]!.slice(1) : sci[2]!.split('').map((c) => (c === '⁻' ? '-' : c === '⁺' ? '+' : String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)))).join('');
    power = Number(ex);
    s = sci[1]!;
  }
  const comma = s.lastIndexOf(',');
  const point = s.lastIndexOf('.');
  if (comma >= 0 && point >= 0) s = comma > point ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (comma >= 0) s = lang === 'en' && /^[-+]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const v = Number(s) * 10 ** power;
  return Number.isFinite(v) ? v : null;
}

/** A number token as it is shown: as typed (with the decimal sign of the language), a kept result of many digits like a result. */
export function numTokText(s: string, lang: CalcLang): string {
  const digits = s.replace(/^-/, '').replace('.', '').replace(/^0+/, '').length;
  const v = Number(s);
  if (digits > 10 && Number.isFinite(v)) return fmtValue(v, lang);
  return s.replace('.', decimalSign(lang)).replace('-', '−');
}

/* -- reading tokens into a tree ----------------------------------------------------------------------------------------------- */

type Ast =
  | { readonly k: 'num'; readonly v: number; readonly tok: 'n' | 'c' | 'r' }
  | { readonly k: 'ref'; readonly id: string }
  | { readonly k: 'neg'; readonly a: Ast }
  | { readonly k: 'bin'; readonly o: '+' | '-' | '*' | '/' | '^'; readonly a: Ast; readonly b: Ast }
  /** a ± b % (of a) */
  | { readonly k: 'addpct'; readonly o: '+' | '-'; readonly a: Ast; readonly b: Ast }
  | { readonly k: 'pct'; readonly a: Ast }
  | { readonly k: 'sq'; readonly a: Ast }
  | { readonly k: 'fact'; readonly a: Ast }
  | { readonly k: 'fn'; readonly f: CalcFn; readonly args: readonly Ast[] }
  | { readonly k: 'paren'; readonly a: Ast };

class Fail extends Error {
  constructor(readonly error: CalcError) { super(error.code); }
}

/** Reads the tokens of a line: missing closing brackets at the end are closed (as a pocket calculator does). */
function readTree(toks: readonly CalcTok[]): Ast {
  if (toks.length === 0) throw new Fail({ code: 'empty' });
  for (const tok of toks) if (tok.t === 'w') throw new Fail({ code: 'unknownWord', word: tok.s });
  let i = 0;
  const peek = (): CalcTok | undefined => toks[i];
  const isOp = (tok: CalcTok | undefined, ...os: CalcOp[]): boolean => tok !== undefined && tok.t === 'o' && os.includes(tok.o);
  /** Does this token begin a value (for multiplying without a sign: `2π`, `3(4 + 1)`, `① ②`)? */
  const starts = (tok: CalcTok | undefined): boolean => tok !== undefined && (tok.t === 'n' || tok.t === 'c' || tok.t === 'r' || tok.t === 'f' || (tok.t === 'o' && tok.o === '('));

  const expr = (): Ast => {
    let left = term();
    while (isOp(peek(), '+', '-')) {
      const o = (peek() as { o: '+' | '-' }).o;
      i += 1;
      const right = term();
      left = right.k === 'pct' ? { k: 'addpct', o, a: left, b: right.a } : { k: 'bin', o, a: left, b: right };
    }
    return left;
  };
  const term = (): Ast => {
    let left = unary();
    for (;;) {
      const tok = peek();
      if (isOp(tok, '*', '/')) {
        i += 1;
        left = { k: 'bin', o: (tok as { o: '*' | '/' }).o, a: left, b: unary() };
        continue;
      }
      if (starts(tok)) {
        /* two numbers side by side are no product: a sign is missing */
        if (tok!.t === 'n' && toks[i - 1]?.t === 'n') throw new Fail({ code: 'adjacent' });
        left = { k: 'bin', o: '*', a: left, b: unary() };
        continue;
      }
      return left;
    }
  };
  const unary = (): Ast => {
    if (isOp(peek(), '-')) { i += 1; return { k: 'neg', a: unary() }; }
    if (isOp(peek(), '+')) { i += 1; return unary(); }
    return power();
  };
  const power = (): Ast => {
    const base = postfix();
    if (isOp(peek(), '^')) { i += 1; return { k: 'bin', o: '^', a: base, b: unary() }; }
    return base;
  };
  const postfix = (): Ast => {
    let a = primary();
    while (isOp(peek(), 'sq', '!', '%')) {
      const o = (peek() as { o: CalcOp }).o;
      i += 1;
      a = o === 'sq' ? { k: 'sq', a } : o === '!' ? { k: 'fact', a } : { k: 'pct', a };
    }
    return a;
  };
  const close = (): void => {
    if (isOp(peek(), ')')) { i += 1; return; }
    if (peek() === undefined) return;
    throw new Fail({ code: 'incomplete' });
  };
  const primary = (): Ast => {
    const tok = peek();
    if (tok === undefined) throw new Fail({ code: 'incomplete' });
    i += 1;
    switch (tok.t) {
      case 'n': {
        const v = Number(tok.s);
        if (tok.s === '' || tok.s === '.' || !Number.isFinite(v)) throw new Fail({ code: 'incomplete' });
        return { k: 'num', v, tok: 'n' };
      }
      case 'c': return { k: 'num', v: tok.v, tok: 'c' };
      case 'r': return { k: 'ref', id: tok.id };
      case 'f': {
        const args = [expr()];
        while (isOp(peek(), ';')) { i += 1; args.push(expr()); }
        const spec = CALC_FNS[tok.f];
        if (args.length < spec.min || args.length > spec.max) throw new Fail({ code: 'args', fn: tok.f });
        close();
        return { k: 'fn', f: tok.f, args };
      }
      case 'o':
        if (tok.o === '(') { const a = expr(); close(); return { k: 'paren', a }; }
        if (tok.o === ')') throw new Fail({ code: 'extraClose' });
        throw new Fail({ code: 'incomplete' });
      default:
        throw new Fail({ code: 'incomplete' });
    }
  };
  const tree = expr();
  if (i < toks.length) {
    const rest = toks[i]!;
    throw new Fail({ code: rest.t === 'o' && rest.o === ')' ? 'extraClose' : 'incomplete' });
  }
  return tree;
}

/** The lines a token list uses (directly). */
export const usesOf = (toks: readonly CalcTok[]): string[] => [...new Set(toks.filter((x): x is { t: 'r'; id: string } => x.t === 'r').map((x) => x.id))];

/* -- computing with expr.ts --------------------------------------------------------------------------------------------------- */

/** Values of a trigonometric function that are a half or a whole are exactly that (sin 30° = 0,5; sin 180° = 0). */
const snap = (v: number): number => {
  if (Math.abs(v) < 1e-12) return 0;
  const half = Math.round(v * 2) / 2;
  return Math.abs(v - half) < 1e-12 ? half : v;
};

/** The checked helpers the written expression calls: each says a domain error in words instead of giving NaN. */
function helpers(deg: boolean, failed: { error: CalcError | null }): ReadonlyMap<string, KitFunction> {
  const fail = (code: CalcErrorCode, fn?: string): number => { if (failed.error === null) failed.error = { code, ...(fn === undefined ? {} : { fn }) }; return NaN; };
  const num = (v: Val): number => (typeof v === 'number' ? v : NaN);
  const run = (name: string, ...args: number[]): number => num(FUNCTIONS[name]!.run(...args));
  const toRad = (x: number): number => (deg ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number): number => (deg ? (x * 180) / Math.PI : x);
  const one = (f: (x: number) => number): KitFunction => ({ min: 1, max: 1, live: true, run: (a) => f(num(a[0]!)) });
  const two = (f: (x: number, y: number) => number, min = 2): KitFunction => ({ min, max: 2, live: true, run: (a) => f(num(a[0]!), a[1] === undefined ? NaN : num(a[1])) });
  /* degrees reduced first, so that 90°, 180° … are exact */
  const turn = (x: number): number => (deg ? toRad(((x % 360) + 360) % 360) : x);
  return new Map<string, KitFunction>([
    ['k_div', two((a, b) => (b === 0 ? fail('divZero') : a / b))],
    ['k_pow', two((a, b) => {
      if (a === 0 && b < 0) return fail('divZero');
      if (a < 0 && !Number.isInteger(b)) return fail('domain', 'pow');
      return a ** b;
    })],
    ['k_fact', one((n) => (!Number.isInteger(n) || n < 0 ? fail('domain', 'fact') : n > 170 ? fail('tooBig') : run('fact', n)))],
    ['k_sqrt', one((x) => (x < 0 ? fail('domain', 'sqrt') : Math.sqrt(x)))],
    ['k_cbrt', one((x) => Math.cbrt(x))],
    ['k_root', two((x, n) => (n === 0 ? fail('divZero') : x < 0 && Math.abs(n % 2) !== 1 ? fail('domain', 'root') : run('root', x, n)))],
    ['k_sin', one((x) => snap(Math.sin(turn(x))))],
    ['k_cos', one((x) => snap(Math.cos(turn(x))))],
    ['k_tan', one((x) => {
      const r = turn(x);
      const c = snap(Math.cos(r));
      return c === 0 ? fail('domain', 'tan') : snap(Math.sin(r) / Math.cos(r));
    })],
    ['k_asin', one((x) => (Math.abs(x) > 1 ? fail('domain', 'asin') : snap(fromRad(Math.asin(x)))))],
    ['k_acos', one((x) => (Math.abs(x) > 1 ? fail('domain', 'acos') : snap(fromRad(Math.acos(x)))))],
    ['k_atan', one((x) => snap(fromRad(Math.atan(x))))],
    ['k_log', two((x, b) => {
      if (x <= 0) return fail('domain', 'log');
      if (!Number.isNaN(b) && (b <= 0 || b === 1)) return fail('domain', 'log');
      return Number.isNaN(b) ? run('log', x) : run('log', x, b);
    }, 1)],
    ['k_ln', one((x) => (x <= 0 ? fail('domain', 'ln') : Math.log(x)))],
    ['k_exp', one((x) => Math.exp(x))],
    ['k_abs', one((x) => Math.abs(x))],
    ['k_binom', two((n, k) => (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 ? fail('domain', 'binom') : run('binom', n, k)))]
  ]);
}

/** The tree written in the language of `expr.ts`: numbers in full, links already replaced by their values. */
function writeExpr(a: Ast, value: (id: string) => number): string {
  const w = (x: Ast): string => writeExpr(x, value);
  switch (a.k) {
    case 'num': return `(${String(a.v)})`;
    case 'ref': return `(${String(value(a.id))})`;
    case 'neg': return `(-${w(a.a)})`;
    case 'paren': return w(a.a);
    case 'bin':
      if (a.o === '/') return `k_div(${w(a.a)}, ${w(a.b)})`;
      if (a.o === '^') return `k_pow(${w(a.a)}, ${w(a.b)})`;
      return `(${w(a.a)} ${a.o} ${w(a.b)})`;
    case 'addpct': return `(${w(a.a)} ${a.o} ${w(a.a)} * ${w(a.b)} / 100)`;
    case 'pct': return `(${w(a.a)} / 100)`;
    case 'sq': return `k_pow(${w(a.a)}, 2)`;
    case 'fact': return `k_fact(${w(a.a)})`;
    case 'fn': return `k_${a.f}(${a.args.map(w).join(', ')})`;
  }
}

const hasPercent = (a: Ast): boolean => {
  switch (a.k) {
    case 'addpct': case 'pct': return true;
    case 'num': case 'ref': return false;
    case 'neg': case 'paren': case 'sq': case 'fact': return hasPercent(a.a);
    case 'bin': return hasPercent(a.a) || hasPercent(a.b);
    case 'fn': return a.args.some(hasPercent);
  }
};

/** The tree as it reads, written out: `200 + 10 % · 200`. */
function readingOf(a: Ast, lang: CalcLang, numOf: (id: string) => number, valueOf: (id: string) => number | null, consts: ReadonlyMap<number, string>): string {
  const r = (x: Ast): string => readingOf(x, lang, numOf, valueOf, consts);
  const tight = (x: Ast): string => (x.k === 'num' || x.k === 'ref' || x.k === 'paren' || x.k === 'fn' ? r(x) : `(${r(x)})`);
  switch (a.k) {
    case 'num': return a.tok === 'c' && consts.has(a.v) ? consts.get(a.v)! : fmtValue(a.v, lang);
    case 'ref': return `${lineMark(numOf(a.id))} ${fmtValue(valueOf(a.id), lang)}`;
    case 'neg': return `−${tight(a.a)}`;
    case 'paren': return `(${r(a.a)})`;
    case 'bin': return `${r(a.a)} ${a.o === '*' ? '×' : a.o === '/' ? '÷' : a.o === '-' ? '−' : a.o} ${r(a.b)}`;
    case 'addpct': return `${r(a.a)} ${a.o === '-' ? '−' : '+'} ${tight(a.b)} % · ${tight(a.a)}`;
    case 'pct': return `${tight(a.a)} %`;
    case 'sq': return `${tight(a.a)}²`;
    case 'fact': return `${tight(a.a)}!`;
    case 'fn': return `${fnWords(a.f, lang)}(${a.args.map(r).join(lang === 'en' ? ', ' : '; ')})`;
  }
}

/** Computes one line whose links are known. */
function computeTokens(toks: readonly CalcTok[], deg: boolean, value: (id: string) => number): { value: number | null; error: CalcError | null; tree: Ast | null } {
  let tree: Ast;
  try { tree = readTree(toks); } catch (e) { if (e instanceof Fail) return { value: null, error: e.error, tree: null }; throw e; }
  const failed: { error: CalcError | null } = { error: null };
  const source = writeExpr(tree, value);
  const expr = compile(source, { known: () => false, functions: helpers(deg, failed) });
  if (isExprError(expr)) return { value: null, error: { code: 'incomplete' }, tree };
  const raw = expr.run(Object.create(null) as Record<string, Val>);
  const v = typeof raw === 'number' ? raw : NaN;
  if (failed.error !== null) return { value: null, error: failed.error, tree };
  if (Number.isNaN(v)) return { value: null, error: { code: 'domain' }, tree };
  if (!Number.isFinite(v)) return { value: null, error: { code: 'tooBig' }, tree };
  /* −0 is 0 */
  return { value: v === 0 ? 0 : v, error: null, tree };
}

/** The number of every line (its place, from 1). */
export const numbersOf = (strip: Pick<CalcStrip, 'lines'>): ReadonlyMap<string, number> => new Map(strip.lines.map((l, i) => [l.id, i + 1]));

/**
 * COMPUTES THE WHOLE STRIP: every line after the lines it uses. A line in a circle says so; a line that uses one with an error, or a
 * line that no longer exists, waits and names it.
 */
export function computeStrip(strip: Pick<CalcStrip, 'lines' | 'deg'>, lang: CalcLang = 'en'): ReadonlyMap<string, LineResult> {
  const byId = new Map(strip.lines.map((l) => [l.id, l]));
  const nums = numbersOf(strip);
  const out = new Map<string, LineResult>();
  const busy = new Set<string>();
  const constNames = new Map<number, string>([[Math.PI, 'π'], [Math.E, 'e']]);
  for (const l of strip.lines) for (const tok of l.toks) if (tok.t === 'c' && !constNames.has(tok.v)) constNames.set(tok.v, tok.c);
  const visit = (id: string): LineResult => {
    const done = out.get(id);
    if (done !== undefined) return done;
    const line = byId.get(id)!;
    const uses = usesOf(line.toks);
    if (busy.has(id)) return { value: null, error: { code: 'circle' }, uses, reading: null };
    busy.add(id);
    const waits: number[] = [];
    let circle = false;
    for (const u of uses) {
      if (!byId.has(u)) { waits.push(0); continue; }
      const r = u === id || busy.has(u) ? null : visit(u);
      if (r === null) { circle = true; continue; }
      if (r.error?.code === 'circle') circle = true;
      if (r.value === null) waits.push(nums.get(u) ?? 0);
    }
    busy.delete(id);
    let result: LineResult;
    if (circle) result = { value: null, error: { code: 'circle' }, uses, reading: null };
    else if (waits.includes(0)) result = { value: null, error: { code: 'missing' }, uses, reading: null };
    else if (waits.length > 0) result = { value: null, error: { code: 'needs', need: waits }, uses, reading: null };
    else {
      const valueOf = (u: string): number => out.get(u)?.value ?? NaN;
      const c = computeTokens(line.toks, strip.deg, valueOf);
      const reading = c.tree !== null && hasPercent(c.tree) ? readingOf(c.tree, lang, (u) => nums.get(u) ?? 0, (u) => out.get(u)?.value ?? null, constNames) : null;
      result = { value: c.value, error: c.error, uses, reading };
    }
    out.set(id, result);
    return result;
  };
  for (const l of strip.lines) visit(l.id);
  return out;
}

/** One line of tokens computed on its own, the links read from `results` (a draft while it is typed). */
export function computeDraft(toks: readonly CalcTok[], deg: boolean, results: ReadonlyMap<string, LineResult>): { readonly value: number | null; readonly error: CalcError | null } {
  const waits = usesOf(toks).filter((u) => results.get(u)?.value == null);
  if (waits.length > 0) return { value: null, error: { code: 'missing' } };
  const c = computeTokens(toks, deg, (u) => results.get(u)?.value ?? NaN);
  return { value: c.value, error: c.error };
}

/* -- the line as it is shown -------------------------------------------------------------------------------------------------- */

/** One token as it is shown (`①` for a link; its value beside it is drawn by the screen). */
export function tokText(tok: CalcTok, lang: CalcLang, nums: ReadonlyMap<string, number>): string {
  switch (tok.t) {
    case 'n': return numTokText(tok.s, lang);
    case 'r': return lineMark(nums.get(tok.id) ?? 0);
    case 'c': return tok.c === 'pi' ? 'π' : tok.c;
    case 'f': return `${fnWords(tok.f, lang)}(`;
    case 'w': return tok.s;
    case 'o':
      switch (tok.o) {
        case '*': return '×';
        case '/': return '÷';
        case '-': return '−';
        case 'sq': return '²';
        case ';': return lang === 'en' ? ',' : ';';
        default: return tok.o;
      }
  }
}

/** A line as one text, with its links as ① (and, with `values`, their value: `① 439,82`). */
export function lineText(toks: readonly CalcTok[], lang: CalcLang, nums: ReadonlyMap<string, number>, values?: ReadonlyMap<string, LineResult>): string {
  const parts: string[] = [];
  for (const tok of toks) {
    const text = tok.t === 'r' && values !== undefined ? `${tokText(tok, lang, nums)} ${fmtValue(values.get(tok.id)?.value ?? null, lang)}` : tokText(tok, lang, nums);
    const glue = tok.t === 'o' && (tok.o === 'sq' || tok.o === '!' || tok.o === ')' || tok.o === ';') || parts.length > 0 && /\($/.test(parts[parts.length - 1]!);
    if (glue && parts.length > 0) parts[parts.length - 1] += text; else parts.push(text);
  }
  return parts.join(' ');
}

/* -- changing the strip ------------------------------------------------------------------------------------------------------- */

/** Does line `from` use line `target`, directly or through others? */
export function dependsOn(strip: Pick<CalcStrip, 'lines'>, from: string, target: string): boolean {
  const byId = new Map(strip.lines.map((l) => [l.id, l]));
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return usesOf(byId.get(id)?.toks ?? []).some(walk);
  };
  return walk(from);
}

export type Refused = { readonly refused: 'circle' | 'self' };
export const isRefused = (x: unknown): x is Refused => typeof x === 'object' && x !== null && 'refused' in x;

/** Would these tokens on line `id` make a circle (a line that uses itself, or one that already uses it)? */
export function circleIn(strip: Pick<CalcStrip, 'lines'>, id: string | null, toks: readonly CalcTok[]): Refused | null {
  if (id === null) return null;
  for (const u of usesOf(toks)) {
    if (u === id) return { refused: 'self' };
    if (dependsOn(strip, u, id)) return { refused: 'circle' };
  }
  return null;
}

const touched = (strip: CalcStrip, at: number): CalcStrip => ({ ...strip, at: Math.max(at, strip.at + 1) });

/** A new line at the end (under the question `q`, named `qName`). */
export function addLine(strip: CalcStrip, toks: readonly CalcTok[], at: number, q?: { readonly key: string; readonly name: string }): { readonly strip: CalcStrip; readonly id: string } {
  const id = `l${strip.seq}`;
  const line: CalcLine = { id, toks: [...toks], ...(q === undefined ? {} : { q: q.key }) };
  const qs = q === undefined || strip.qs[q.key] === q.name ? strip.qs : { ...strip.qs, [q.key]: q.name };
  return { strip: touched({ ...strip, lines: [...strip.lines, line], seq: strip.seq + 1, qs }, at), id };
}

/** A line written anew. Refused (nothing changes) when it would make a circle. */
export function setLine(strip: CalcStrip, id: string, toks: readonly CalcTok[], at: number): CalcStrip | Refused {
  const circle = circleIn(strip, id, toks);
  if (circle !== null) return circle;
  return touched({ ...strip, lines: strip.lines.map((l) => (l.id === id ? { ...l, toks: [...toks] } : l)) }, at);
}

/** A result put INTO a line: between two signs (`at` = the place among the tokens) — inserted, linked. */
export function insertLink(strip: CalcStrip, id: string, at: number, from: string, now: number): CalcStrip | Refused {
  const line = strip.lines.find((l) => l.id === id);
  if (line === undefined) return strip;
  const k = Math.max(0, Math.min(line.toks.length, at));
  return setLine(strip, id, [...line.toks.slice(0, k), { t: 'r', id: from }, ...line.toks.slice(k)], now);
}

/** A result dropped ONTO a number or another result of a line: it replaces it, linked. */
export function replaceWithLink(strip: CalcStrip, id: string, k: number, from: string, now: number): CalcStrip | Refused {
  const line = strip.lines.find((l) => l.id === id);
  const tok = line?.toks[k];
  if (line === undefined || tok === undefined) return strip;
  if (tok.t !== 'n' && tok.t !== 'r' && tok.t !== 'c') return insertLink(strip, id, k + 1, from, now);
  return setLine(strip, id, line.toks.map((x, i) => (i === k ? { t: 'r', id: from } : x)), now);
}

/** A number (not a link) put into a line at a place, or onto a value (`replace`). */
export function putNumber(strip: CalcStrip, id: string, k: number, value: number, replace: boolean, now: number): CalcStrip {
  const line = strip.lines.find((l) => l.id === id);
  if (line === undefined) return strip;
  const tok: CalcTok = { t: 'n', s: String(value) };
  const target = line.toks[k];
  const toks = replace && target !== undefined && (target.t === 'n' || target.t === 'r' || target.t === 'c')
    ? line.toks.map((x, i) => (i === k ? tok : x))
    : [...line.toks.slice(0, k), tok, ...line.toks.slice(k)];
  return touched({ ...strip, lines: strip.lines.map((l) => (l.id === id ? { ...l, toks } : l)) }, now);
}

/** "Keep this number": the link in place `k` of a line becomes the number it stands for (in full). */
export function keepNumber(strip: CalcStrip, id: string, k: number, results: ReadonlyMap<string, LineResult>, now: number): CalcStrip {
  const line = strip.lines.find((l) => l.id === id);
  const tok = line?.toks[k];
  if (line === undefined || tok === undefined || tok.t !== 'r') return strip;
  const v = results.get(tok.id)?.value;
  if (v == null) return strip;
  return touched({ ...strip, lines: strip.lines.map((l) => (l.id === id ? { ...l, toks: l.toks.map((x, i) => (i === k ? { t: 'n', s: String(v) } : x)) } : l)) }, now);
}

/** A line deleted: where it was used, its value stays as a plain number (in full). */
export function deleteLine(strip: CalcStrip, id: string, now: number, results: ReadonlyMap<string, LineResult> = computeStrip(strip)): CalcStrip {
  const v = results.get(id)?.value ?? null;
  const lines = strip.lines.filter((l) => l.id !== id).map((l) => (usesOf(l.toks).includes(id)
    ? { ...l, toks: l.toks.flatMap((x): CalcTok[] => (x.t === 'r' && x.id === id ? (v === null ? [] : [{ t: 'n', s: String(v) }]) : [x])) }
    : l));
  return touched({ ...strip, lines }, now);
}

export function renameLine(strip: CalcStrip, id: string, name: string, now: number): CalcStrip {
  const clean = name.trim().slice(0, 60);
  return touched({ ...strip, lines: strip.lines.map((l) => (l.id === id ? (clean === '' ? { id: l.id, toks: l.toks, ...(l.q === undefined ? {} : { q: l.q }) } : { ...l, name: clean }) : l)) }, now);
}

/* -- what others read (constraints, the way beside the solution) ------------------------------------------------------------- */

/** The lines as constraints read them (`CalcLineView`, benchTypes.ts — package VERDICT, `lines()` in the goal env). */
export function calcLinesOf(strip: Pick<CalcStrip, 'lines' | 'deg'>, lang: CalcLang = 'en', results: ReadonlyMap<string, LineResult> = computeStrip(strip, lang)): CalcLineView[] {
  const nums = numbersOf(strip);
  return strip.lines.map((l, i) => {
    const r = results.get(l.id);
    return {
      n: i + 1, name: l.name ?? '', shown: lineText(l.toks, lang, nums), value: r?.value ?? null,
      error: r?.error == null ? null : errorWords(r.error, lang), uses: (r?.uses ?? usesOf(l.toks)).map((u) => nums.get(u) ?? 0).filter((n) => n > 0)
    };
  });
}

/**
 * A CONSEQUENTIAL ERROR, TRIED: line `n` gets `value` instead of its own result, and every line that uses it is computed again —
 * if the last line is then right, only that one step was wrong (package VERDICT says it so).
 */
export function calcLinesWith(strip: Pick<CalcStrip, 'lines' | 'deg'>, n: number, value: number, lang: CalcLang = 'en'): CalcLineView[] {
  const line = strip.lines[n - 1];
  if (line === undefined) return calcLinesOf(strip, lang);
  const changed = { ...strip, lines: strip.lines.map((l) => (l.id === line.id ? { ...l, toks: [{ t: 'n', s: String(value) } as CalcTok] } : l)) };
  return calcLinesOf(changed, lang);
}

/** The lines that led to line `id` (it and everything it uses), in their order — kept with an answer. */
export function wayTo(strip: CalcStrip, id: string, at: number, lang: CalcLang = 'en'): CalcWay | null {
  const results = computeStrip(strip, lang);
  const nums = numbersOf(strip);
  const r = results.get(id);
  if (r === undefined || r.value === null) return null;
  const keep = new Set<string>();
  const walk = (x: string): void => { if (keep.has(x)) return; keep.add(x); for (const u of results.get(x)?.uses ?? []) walk(u); };
  walk(id);
  const all = calcLinesOf(strip, lang, results);
  return { at, n: nums.get(id) ?? 0, text: answerText(r.value, lang), lines: all.filter((v) => keep.has(strip.lines[v.n - 1]!.id)) };
}

/* -- reading and writing JSON ------------------------------------------------------------------------------------------------- */

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function readTok(raw: unknown): CalcTok | null {
  if (!isObj(raw)) return null;
  switch (raw.t) {
    case 'n': return typeof raw.s === 'string' && /^-?(\d+\.?\d*|\.\d*)(e[-+]?\d+)?$/i.test(raw.s) ? { t: 'n', s: raw.s } : null;
    case 'r': return typeof raw.id === 'string' && raw.id !== '' ? { t: 'r', id: raw.id } : null;
    case 'o': return CALC_OPS.includes(raw.o as CalcOp) ? { t: 'o', o: raw.o as CalcOp } : null;
    case 'f': return isCalcFn(raw.f) ? { t: 'f', f: raw.f } : null;
    case 'c': return typeof raw.c === 'string' && typeof raw.v === 'number' && Number.isFinite(raw.v) ? { t: 'c', c: raw.c.slice(0, 20), v: raw.v, ...(typeof raw.u === 'string' ? { u: raw.u.slice(0, 20) } : {}) } : null;
    case 'w': return typeof raw.s === 'string' ? { t: 'w', s: raw.s.slice(0, 20) } : null;
    default: return null;
  }
}

function readView(raw: unknown): CalcLineView | null {
  if (!isObj(raw) || typeof raw.n !== 'number' || typeof raw.shown !== 'string') return null;
  return {
    n: raw.n, name: typeof raw.name === 'string' ? raw.name : '', shown: raw.shown.slice(0, 400),
    value: typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : null, error: typeof raw.error === 'string' ? raw.error : null,
    uses: Array.isArray(raw.uses) ? raw.uses.filter((u): u is number => typeof u === 'number') : []
  };
}

/**
 * 2026-12-23 — a strip kept in a LATER format than this app reads (a newer app wrote it, `v` > 1): `readStrip` cannot read it, and
 * nothing here ever writes over it (`CalcStore.newer`) — the calculator says so and keeps what is written now in this window only.
 */
export const stripIsNewer = (raw: unknown): boolean => isObj(raw) && typeof raw.v === 'number' && raw.v > 1;

/** Two lines with the same tokens (the same line, read again from another copy). */
export const sameToks = (a: readonly CalcTok[], b: readonly CalcTok[]): boolean => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/** A strip as stored — tolerant: what cannot be read is left out; `null` when it is no strip at all (or one of a later format). */
export function readStrip(raw: unknown): CalcStrip | null {
  if (!isObj(raw) || raw.v !== 1 || !Array.isArray(raw.lines)) return null;
  const seen = new Set<string>();
  const lines: CalcLine[] = [];
  for (const one of raw.lines) {
    if (!isObj(one) || typeof one.id !== 'string' || seen.has(one.id) || !Array.isArray(one.toks)) continue;
    seen.add(one.id);
    const toks = one.toks.map(readTok).filter((x): x is CalcTok => x !== null);
    lines.push({ id: one.id, toks, ...(typeof one.name === 'string' && one.name !== '' ? { name: one.name.slice(0, 60) } : {}), ...(typeof one.q === 'string' ? { q: one.q } : {}) });
  }
  const maxSeq = lines.reduce((m, l) => Math.max(m, Number(/^l(\d+)$/.exec(l.id)?.[1] ?? 0)), 0);
  const qs: Record<string, string> = {};
  if (isObj(raw.qs)) for (const [k, v] of Object.entries(raw.qs)) if (typeof v === 'string') qs[k] = v.slice(0, 120);
  const ways: Record<string, CalcWay> = {};
  if (isObj(raw.ways)) {
    for (const [k, w] of Object.entries(raw.ways)) {
      if (!isObj(w) || typeof w.n !== 'number' || typeof w.text !== 'string' || !Array.isArray(w.lines)) continue;
      ways[k] = { at: typeof w.at === 'number' ? w.at : 0, n: w.n, text: w.text, lines: w.lines.map(readView).filter((x): x is CalcLineView => x !== null) };
    }
  }
  return {
    v: 1, lines, seq: Math.max(typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? Math.floor(raw.seq) : 1, maxSeq + 1),
    deg: raw.deg !== false, at: typeof raw.at === 'number' ? raw.at : 0, qs, ways
  };
}

/** How large a kept strip may be (characters of JSON) — and how many ways it keeps. */
export const STRIP_MAX = 40_000;
const WAYS_MAX = 40;

/**
 * A strip made small enough to keep: the oldest ways first, then the oldest lines (where they are used, their value stays as a
 * plain number), and the names of questions no line names any more. Silently — the screen keeps the whole strip until it is read
 * again (WB-CALC-22).
 */
export function fitStrip(strip: CalcStrip, max = STRIP_MAX): CalcStrip {
  let s = strip;
  const wayKeys = Object.entries(s.ways).sort((a, b) => b[1].at - a[1].at);
  if (wayKeys.length > WAYS_MAX) s = { ...s, ways: Object.fromEntries(wayKeys.slice(0, WAYS_MAX)) };
  while (JSON.stringify(s).length > max && Object.keys(s.ways).length > 0) {
    const oldest = Object.entries(s.ways).sort((a, b) => a[1].at - b[1].at)[0]![0];
    const { [oldest]: _gone, ...rest } = s.ways;
    s = { ...s, ways: rest };
  }
  while (JSON.stringify(s).length > max && s.lines.length > 0) s = { ...deleteLine(s, s.lines[0]!.id, s.at), at: s.at };
  const named = new Set(s.lines.map((l) => l.q).filter((q): q is string => q !== undefined));
  if (Object.keys(s.qs).some((k) => !named.has(k) && s.ways[k] === undefined)) s = { ...s, qs: Object.fromEntries(Object.entries(s.qs).filter(([k]) => named.has(k) || s.ways[k] !== undefined)) };
  return s;
}
