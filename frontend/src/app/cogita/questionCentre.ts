/**
 * 2026-12-26 (owner, guide 1.4 "The pupil who combines well") — THE CENTRE OF THE OPTIONS: does the right option of a question "one"
 * share clearly more parts with the others than every wrong option does? Then a pupil who knows nothing finds it by counting:
 * "Hans Frank; Kraków" / "Hans Frank; Warszawa" / "Albert Forster; Kraków", or 0.2 / 0.02 / 0.4.
 *
 * <b>The parts of an option.</b> Words: names (words with a capital side by side are one part), words, numbers with their unit; an
 * inflected word is the same word ("Krakowie" / "Kraków" stay two — only a clearly common stem counts). Numbers (every option is one
 * quantity): the digits, the power of ten, the sign, the unit; small whole numbers count as a whole (1, 2, 3, 10 share no digits).
 * A part that stands in EVERY option says nothing and falls out.
 *
 * <b>When it is the centre</b> — all of this, so that a good question is never reported:
 * <code>
 *   two shared parts    at least two different parts of the right option stand in other options too
 *   nobody else         every wrong option has fewer such parts, and fewer meetings in all (a full grid is a tie: no finding)
 *   variations of it    at least two wrong options keep one part of the right one and change another
 *                       ("A and B" / "only A" / "only B" is a set, not a variation: no finding)
 *   mostly made of it   at most one part of the right option is its own (whole sentences are prose, not combinations)
 * </code>
 * `many` is left out on purpose: several right options naturally share parts with each other, there is no single one to find; what gives
 * a `many` away is how many are right (`tower.sameCount`). Pure: no DOM, no texts.
 */

import { choicesOf } from './questionTypes';

/** The right option of a "one" as the centre of the others: which of its parts come back in how many wrong options. */
export interface Centre {
  readonly option: string;
  readonly parts: readonly { readonly text: string; readonly others: number }[];
}

/* -- Numbers ----------------------------------------------------------------------------------------------------------------- */

interface Quantity { readonly sign: string; readonly digits: string; readonly power: number | null; readonly unit: string }

const SUPER: Readonly<Record<string, string>> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '' };
/** One text of maths as a plain line: without `$`, spaces of TeX, `\text{…}`; `10^{5}` and `10⁵` alike. */
const plainNumber = (raw: string): string => raw
  .replace(/\$/g, '').replace(/\\[,;:! ]/g, '').replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, ' $1')
  .replace(/\{,\}/g, ',').replace(/\\(?:cdot|times)/g, '·').replace(/\\(?:frac|dfrac|tfrac)\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2')
  .replace(/\^\s*\{([^{}]*)\}/g, '^$1').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (s) => `^${[...s].map((c) => SUPER[c] ?? c).join('')}`)
  .replace(/−|–/g, '-').replace(/ | /g, ' ').replace(/[≈~]/g, '').trim();

const QUANTITY = /^([+-]?)\s*(\d+(?:[ ]\d{3})*(?:[.,]\d+)?)(?:\s*[·x×*]\s*10\^([+-]?\d+))?\s*([^\d\s][^\d]{0,11}(?:\^[+-]?\d+)?(?:\/[^\d\s]{1,6}(?:\^[+-]?\d+)?)?)?$/;
const TEN = /^([+-]?)\s*10\^([+-]?\d+)\s*([^\d\s][^\d]{0,11})?$/;

/** One option as one quantity ("0,2 A", "$2 \cdot 10^{5}$ J", "−5°C") — null: it is not one. */
function quantityOf(raw: string): Quantity | null {
  const s = plainNumber(raw);
  const ten = TEN.exec(s);
  if (ten !== null) return { sign: ten[1] === '-' ? '-' : '+', digits: '1', power: Number(ten[2]), unit: (ten[3] ?? '').trim() };
  const m = QUANTITY.exec(s);
  if (m === null) return null;
  const unit = (m[4] ?? '').trim();
  /* More than one word behind the number is a sentence ("3 razy więcej niż"), not a unit. */
  if (/\s/.test(unit) || /[;:=<>]/.test(unit)) return null;
  const number = m[2]!.replace(/ /g, '').replace(',', '.');
  const digits = number.replace('.', '').replace(/^0+/, '').replace(/0+$/, '');
  const value = Number(number);
  if (!Number.isFinite(value)) return null;
  /* The place of the first digit that counts: 0.02 → −2, 40 → 1; a power written out moves it. */
  const power = value === 0 ? null : Math.floor(Math.log10(value) + 1e-9) + (m[3] === undefined ? 0 : Number(m[3]));
  return { sign: m[1] === '-' ? '-' : '+', digits: digits === '' ? '0' : digits, power, unit };
}

/** The options as numbers, or null where not every one is a single quantity (fractions: numerator and denominator are the parts). */
function numberParts(options: readonly string[]): string[][] | null {
  const fractions = options.map((o) => /^([+-]?)\s*(\d+)\s*\/\s*(\d+)$/.exec(plainNumber(o)));
  if (fractions.every((f) => f !== null)) return fractions.map((f) => [...(f![1] === '-' ? ['−'] : []), `${f![2]!}/`, `/${f![3]!}`]);
  const quantities = options.map(quantityOf);
  if (quantities.some((q) => q === null)) return null;
  const qs = quantities as Quantity[];
  /*
    Counts ("1", "2", "3", "10"; "12 krzeseł" — whole numbers below 100): their digits are no pattern of an author, only the number as a
    whole, its sign and its unit are.
  */
  const counts = options.every((o, i) => !/[.,^/]/.test(plainNumber(o).replace(qs[i]!.unit, '')) && (qs[i]!.power ?? 0) < 2);
  const signs = new Set(qs.map((q) => q.sign)).size > 1;
  const units = new Set(qs.map((q) => q.unit)).size > 1;
  return qs.map((q, i) => [
    ...(signs ? [q.sign === '-' ? '−' : '+'] : []),
    counts ? /\d+/.exec(plainNumber(options[i]!))![0] : q.digits,
    ...(counts || q.power === null ? [] : [`10^${q.power}`]),
    ...(units ? [q.unit === '' ? '∅' : q.unit] : [])
  ]);
}

/* -- Words ------------------------------------------------------------------------------------------------------------------- */

/** Small words that say nothing about an answer (pl / en / de), and the words of a denial or a limit: "nie", "only", "beide". */
const SMALL = new Set((
  /* i18n-ignore — words to skip, never shown */ 'a i o u w z na do od za ze we ku po pod nad przez przy oraz albo lub ani nie tak tylko oba obie oboje jest sa byl byla bylo byli byly sie to ten ta te tego tej tych tym jego jej ich go mu im co ktory ktora ktore bo gdy jak niz dla bez by aby zeby juz '
  /* i18n-ignore */ + 'an the and or of in on at to by for from with without not no only both neither nor is are was were be been it its he she his her their they that this these those as than when if so into '
  /* i18n-ignore */ + 'der die das den dem des ein eine einen einem einer eines und oder von vom im in am an auf zu zum zur mit ohne nicht kein keine nur beide weder noch ist sind war waren er sie es sein seine ihr ihre als wenn da dass fur aus bei durch gegen um'
).split(/\s+/));

const folded = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/ß/g, 'ss').toLowerCase(); // i18n-ignore — letters without a base form

interface Part { readonly text: string; readonly key: string }

/** The parts of an option in words; null: a formula that is no text (it is not judged). */
function wordParts(option: string): Part[] | null {
  /* `$…$` with a number only becomes that number; any other formula has parts this rule cannot weigh. */
  if (/\$/.test(option)) {
    if (option.split('$').some((x, i) => i % 2 === 1 && quantityOf(x) === null)) return null;
  }
  /* `{…}` is one part, whatever is calculated in it: it stands as {0}, {1} … while the option is cut. */
  const params: string[] = [];
  const plain = option.replace(/\{[^{}]*\}/g, (m) => `{${params.push(m) - 1}}`).replace(/\$([^$]*)\$/g, (_m, x: string) => ` ${plainNumber(x)} `).replace(/\[\[([^\]|]*)\|[^\]]*\]\]/g, '$1').replace(/[*`]/g, '');
  const out: Part[] = [];
  const put = (cut: string): void => { const text = cut.replace(/\{(\d+)\}/g, (_m, i: string) => params[Number(i)] ?? ''); const key = folded(text); if (!out.some((p) => p.key === key)) out.push({ text, key }); };
  let name: string[] = [];
  const endName = (): void => { if (name.length > 0) put(name.join(' ')); name = []; };
  let first = true;
  /* The pieces between ; , ( ) . : — and inside them the words, the numbers with their unit, and a `{…}`. */
  for (const piece of plain.split(/[;()„”"«»!?]|,(?!\d)|[.:](?=\s|$)|\s[-–—/]\s/)) {
    const tokens = piece.trim().split(/\s+/).filter((x) => x !== '');
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i]!.replace(/^[^\p{L}\p{N}{+−-]+|[^\p{L}\p{N}}°%⁰¹²³⁴⁵⁶⁷⁸⁹]+$/gu, '');
      if (token === '') { endName(); continue; }
      const start = first;
      first = false;
      if (/^[+−-]?\d/.test(token)) {
        endName();
        const unit = tokens[i + 1] ?? '';
        const taken = /^[\p{L}°%Ω]{1,3}(?:[/·][\p{L}]{1,3})?[²³]?$/u.test(unit) && !SMALL.has(folded(unit));
        put(taken ? `${token} ${unit}` : token);
        if (taken) i += 1;
        continue;
      }
      const small = SMALL.has(folded(token));
      /* A capital inside a sentence is a name; at its beginning only when the next word has one too (German nouns stay single words). */
      const capital = /^\p{Lu}/u.test(token) && !small;
      const next = tokens[i + 1] ?? '';
      const goesOn = /^\p{Lu}/u.test(next) && !SMALL.has(folded(next));
      if (capital && (name.length > 0 || goesOn || !start)) { name.push(token); if (!goesOn) endName(); continue; }
      endName();
      if (small || (token.length < 3 && !/[\p{Lu}\d{]/u.test(token))) continue;
      put(token);
    }
    endName();
  }
  return out;
}

/** The same word in another form? Only a clearly common stem: "sodu" / "sód" stay two, "potasu" / "potas" are one. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (/[\d{}]/.test(a) || /[\d{}]/.test(b) || /\s/.test(a) !== /\s/.test(b)) return false;
  const short = Math.min(a.length, b.length);
  if (short < 5 || Math.abs(a.length - b.length) > 3) return false;
  let same = 0;
  while (same < short && a[same] === b[same]) same += 1;
  return same >= (short >= 6 ? short - 2 : short - 1);
}

/* -- The rule ---------------------------------------------------------------------------------------------------------------- */

/** The centre of these options, if the right one is it (see the rules above). */
export function centreOf(options: readonly string[], right: number): Centre | null {
  if (options.length < 3 || options[right] === undefined) return null;
  let parts: Part[][];
  let numbers = false;
  const quantities = numberParts(options);
  if (quantities !== null) {
    numbers = true;
    parts = quantities.map((list) => list.map((text) => ({ text, key: text })));
  } else {
    const words = options.map(wordParts);
    if (words.some((w) => w === null)) return null;
    parts = words as Part[][];
  }
  const same = numbers ? (a: Part, b: Part) => a.key === b.key : (a: Part, b: Part) => sameWord(a.key, b.key);
  const has = (i: number, p: Part): boolean => parts[i]!.some((x) => same(x, p));
  /* What stands in every option tells nothing. */
  const telling = parts.map((list) => list.filter((p) => !options.every((_o, j) => has(j, p))));
  const met = (i: number, p: Part): number => options.reduce((n, _o, j) => n + (j !== i && has(j, p) ? 1 : 0), 0);
  const shared = telling.map((list, i) => list.map((p) => met(i, p)).filter((n) => n > 0));
  const mine = shared[right]!;
  if (mine.length < 2 || telling[right]!.length - mine.length > 1) return null;
  const total = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
  const wrong = options.map((_o, i) => i).filter((i) => i !== right);
  if (wrong.some((i) => shared[i]!.length >= mine.length || total(shared[i]!) >= total(mine))) return null;
  /* A wrong option that keeps a part of the right one and changes another — two of them, or it is a set ("A and B" / "only A"). */
  const variations = wrong.filter((i) => telling[i]!.some((p) => has(right, p)) && telling[i]!.some((p) => !has(right, p)));
  if (variations.length < 2) return null;
  /* A range cut in three ("before 1232" / "1232–1267" / "after 1267"): the middle names both ends, the ends one each. */
  const common = telling[right]!.filter((p) => met(right, p) > 0);
  const count = (i: number): number => parts[i]!.filter((p) => /^[+−-]?\d/.test(p.key)).length;
  if (!numbers && common.every((p) => /^[+−-]?\d/.test(p.key)) && variations.every((i) => count(i) < count(right))) return null;
  return { option: options[right]!, parts: common.map((p) => ({ text: p.text, others: met(right, p) })) };
}

/** `centreOf` for a stored question: only "one" with exactly one right option. */
export function questionCentre(d: Readonly<Record<string, unknown>>): Centre | null {
  if (d.form !== 'one') return null;
  const { options, correct } = choicesOf(d);
  return correct.length === 1 ? centreOf(options, correct[0]!) : null;
}
