/**
 * 2027-01-01 (owner: "it should automatically detect a calculation") — A CALCULATION TYPED INTO A NUMBER FIELD: `750/2500`,
 * `3·(4 + 1,5) m`, `2^3`, `√(9+16)`, `750:2500`. Pure, no `eval`.
 *
 * <code>
 *   signs      + − · * × x / ÷ : ^ ** ( ) √ π and raised digits (`10³`); both decimal signs; thousands apart (`12 000`); `3e6`
 *   order      as usual: brackets, powers, a sign in front (−2² = −4), times and divided, plus and minus
 *   the unit   whatever follows the calculation (`750/2500 m²`) — a unit's own slash (`27 km/h`) is no division
 *   `… = 0,3`  the learner wrote the result too: then the result counts
 *   null       no calculation (a plain number, `7,6·10⁶ N`, words), an unfinished one, or a division by zero
 * </code>
 */

const RAISED: Readonly<Record<string, string>> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
const NUMBER = /^(?:\d{1,3}(?: \d{3})+(?![\d])(?:[.,]\d+)?|\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][-+]?\d+)?/;
/** A number in the usual powers of ten is a number as it stands: its digits count as typed (`sigFigs`). */
const SCIENTIFIC = /^[-+]?[\d ]*[.,]?\d+\s*[·*×x]\s*10\s*(?:(?:\^|\*\*)\s*\(?[-+]?\d+\)?|[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)(?!\s*[-+*/·×÷:^(\d])/;
/** A fraction that cannot be made smaller is a number too, not a calculation left undone. */
const FRACTION = /^[-+]?\s*(\d+)\s*[/÷:]\s*(\d+)$/;

export interface Calculation {
  /** Twelve significant digits. */
  readonly value: number;
  /** The calculation as typed, without the unit. */
  readonly text: string;
  /** What follows it ('' — nothing). */
  readonly rest: string;
  /** What was written behind "=" — it counts instead of the value. */
  readonly result?: string;
  /** A fraction in lowest terms (`3/4`). */
  readonly fraction: boolean;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function readCalculation(raw: string): Calculation | null {
  const all = raw.normalize('NFC').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[−–]/g, '-').trim();
  const equal = all.indexOf('=');
  const s = (equal < 0 ? all : all.slice(0, equal)).trim();
  if (s.length > 200 || SCIENTIFIC.test(s)) return null;

  let i = 0;
  let signs = 0;
  let failed = false;
  const skip = (): void => { while (s[i] === ' ') i += 1; };
  const fail = (): number => { failed = true; return NaN; };
  /** The sign at this place, if what follows it begins a value (so the `x` of a word or the `·` of a unit stays where it is). */
  const sign = (pattern: RegExp): string | null => {
    const back = i;
    skip();
    const m = pattern.exec(s.slice(i));
    if (m !== null && /^\s*[-+]?\s*[\d.,(√π]/.test(s.slice(i + m[0].length))) { i += m[0].length; signs += 1; return m[0]; }
    i = back;
    return null;
  };

  const sum = (): number => {
    let a = product();
    for (let o = sign(/^[-+]/); o !== null && !failed; o = sign(/^[-+]/)) { const b = product(); a = o === '+' ? a + b : a - b; }
    return a;
  };
  const product = (): number => {
    let a = signed();
    while (!failed) {
      const o = sign(/^(?:\*(?!\*)|[·×⋅xX/÷:])/);
      if (o !== null) { const b = signed(); a = /[/÷:]/.test(o) ? a / b : a * b; continue; }
      /* `2(3 + 4)`, `2π`, `2√3`: times, without the sign */
      const back = i;
      skip();
      if (/[(√π]/.test(s[i] ?? '')) { signs += 1; a *= power(); continue; }
      i = back;
      return a;
    }
    return a;
  };
  const signed = (): number => {
    skip();
    if (s[i] === '-') { i += 1; return -signed(); }
    if (s[i] === '+') { i += 1; return signed(); }
    return power();
  };
  const power = (): number => {
    const a = value();
    if (sign(/^(?:\^|\*\*)/) !== null) return a ** signed();
    const up = /^[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/.exec(s.slice(i));
    if (up === null) return a;
    i += up[0].length;
    signs += 1;
    return a ** Number([...up[0]].map((c) => RAISED[c]).join(''));
  };
  const value = (): number => {
    skip();
    const c = s[i];
    if (c === '(') {
      i += 1;
      signs += 1;
      const a = sum();
      skip();
      if (s[i] !== ')') return fail();
      i += 1;
      return a;
    }
    if (c === '√') { i += 1; signs += 1; return Math.sqrt(value()); }
    if (c === 'π') { i += 1; signs += 1; return Math.PI; }
    const m = NUMBER.exec(s.slice(i));
    if (m === null) return fail();
    i += m[0].length;
    return Number(m[0].replace(/ /g, '').replace(',', '.'));
  };

  const v = sum();
  if (failed || signs === 0 || !Number.isFinite(v)) return null;
  const rest = s.slice(i).trim();
  /* a digit or a sign of arithmetic left over: not understood whole, so not at all */
  if (/^[-+*/·×÷:^)(\d.,%]/.test(rest)) return null;
  const text = s.slice(0, i).trim();
  const f = FRACTION.exec(text);
  const result = equal < 0 ? '' : all.slice(all.lastIndexOf('=') + 1).trim();
  return { value: Number(v.toPrecision(12)), text, rest, fraction: f !== null && gcd(Number(f[1]), Number(f[2])) === 1, ...(result === '' ? {} : { result }) };
}

/**
 * WHAT COUNTS OF A TYPED ANSWER: a calculation becomes its result with its unit (`750/2500 m²` → `0,3 m²`), everything else stays as it
 * is. `inHead`: the question is to be solved without a calculator — then only a fraction in lowest terms counts as a number.
 */
export function calculated(given: string, inHead = false): { readonly text: string; readonly from: Calculation | null } {
  const c = readCalculation(given);
  if (c === null || (inHead && !c.fraction && c.result === undefined)) return { text: given, from: null };
  return { text: c.result ?? `${String(c.value).replace('.', ',')}${c.rest === '' ? '' : ` ${c.rest}`}`, from: c };
}
