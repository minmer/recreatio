/**
 * LEXICON — ONE FIELD IN SEVERAL LANGUAGES (2026-12-29). The plain text stays where it always stood; the other languages stand beside it as
 * ordinary fields, so every older website, copy for the AI and export still reads them:
 *
 *   { "definition": "Every body …", "definition__in": "en", "definition__de": "Jeder Körper …", "definition__pl": "Każde ciało …" }
 *
 * `__in` names the language of the plain text; it stands only where there are other languages. In JSON one writes and gets
 * `"definition": { "en": "…", "de": "…" }` (`liftLanguages`, `foldLanguages`). Data without these keys is never touched. Pure.
 *
 * An import never writes over a text of another language. Which language a plain text without `__in` is in, somebody has to have said
 * (`Speaks`); if nobody has, it is kept as `und` (undetermined) and the new language stands beside it.
 */

/** Two small letters (ISO 639-1), the old languages of the sources by their three, and `und`. Anything else (`min`, `max`) is no language. */
const CODES: ReadonlySet<string> = new Set((
  'aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ' // i18n-ignore
  + 'ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt ' // i18n-ignore
  + 'qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu ' // i18n-ignore
  + 'akk ang arc chu cop csb dsb egy enm frm fro gez gmh goh got grc hbo hit hsb non orv pal peo phn sux syc syr szl uga xcl und').split(' '));
export const UNKNOWN_LANG = 'und';
const KEY = /^([A-Za-z][A-Za-z0-9_]*?)__([a-z]{2,3})$/;
/** `__in` is taken by the language of the plain text; Indonesian is `id` today, so nothing is lost. */
const PLAIN_LANG = 'in';

type Data = Readonly<Record<string, unknown>>;
/** Is there a declared field of this name? Such a field is never taken for a language. */
type Declared = (key: string) => boolean;
interface WordsField { readonly type: string; readonly multi?: boolean }

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
export const isLangCode = (v: unknown): v is string => typeof v === 'string' && CODES.has(v);
const NONE: Declared = () => false;

/** Fields whose value may stand in several languages: one line, one text, one text with markup. */
export const mayHaveLanguages = (field: WordsField | undefined): boolean =>
  field !== undefined && field.multi !== true && (field.type === 'line' || field.type === 'text' || field.type === 'markup');

export const languageKey = (key: string, lang: string): string => `${key}__${lang}`;
/** `definition__de` → the field and the language (`in`: the mark of the plain text). A field of the kind itself is never one (`declared`). */
export function readLanguageKey(key: string, declared: Declared = NONE): { readonly field: string; readonly lang: string } | null {
  const m = key.includes('__') ? KEY.exec(key) : null;
  return m === null || !(m[2] === PLAIN_LANG || CODES.has(m[2]!)) || declared(key) ? null : { field: m[1]!, lang: m[2]! };
}

/** The other languages of a field, by code, without the plain text. */
function siblings(data: Data, key: string, declared: Declared): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(data)) {
    const at = k.startsWith(`${key}__`) ? readLanguageKey(k, declared) : null;
    if (at !== null && at.field === key && at.lang !== PLAIN_LANG && text(v).trim() !== '') out.set(at.lang, text(v));
  }
  return out;
}

/** In which language the plain text is, when it is said. */
export const plainLanguage = (data: Data, key: string): string | undefined => {
  const v = data[languageKey(key, PLAIN_LANG)];
  return isLangCode(v) ? v : undefined;
};

/** Everything a field says, by language. The plain text stands under its language, or under `base` if none is said. */
export function languagesOf(data: Data, key: string, base: string, declared: Declared = NONE): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const plain = text(data[key]);
  if (plain.trim() !== '') out.set(plainLanguage(data, key) ?? base, plain);
  for (const [lang, v] of siblings(data, key, declared)) if (!out.has(lang)) out.set(lang, v);
  return out;
}

/** The text for a person who reads `lang`: that language, else the plain text, else any there is. `undefined`: take the plain value. */
export function inLanguage(data: Data, key: string, lang: string, declared: Declared = NONE): string | undefined {
  if (plainLanguage(data, key) === lang && text(data[key]).trim() !== '') return undefined;
  const others = siblings(data, key, declared);
  const mine = others.get(lang);
  if (mine !== undefined) return mine;
  if (text(data[key]).trim() !== '') return undefined;
  return [...others.values()][0];
}

/**
 * The fields that hold these words: what to set, `null` for what goes. `first`: the language of the plain text as it stands; if that is gone, the
 * usual one (`base`) takes its place, else any. `base` undefined: nobody has said which one is usual, so the language is always noted.
 */
function fieldsFor(data: Data, key: string, words: ReadonlyMap<string, string>, first: string | undefined, base: string | undefined, declared: Declared): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const k of Object.keys(data)) if (k === key || readLanguageKey(k, declared)?.field === key) out[k] = null;
  const said = [...words].filter(([, v]) => v.trim() !== '');
  if (said.length === 0) return { ...out, [key]: null };
  const plain = said.find(([l]) => l === first) ?? said.find(([l]) => l === base) ?? said[0]!;
  out[key] = plain[1];
  const more = said.filter((one) => one !== plain);
  /* One language that is the usual one needs no mark: the data then looks as it always did. */
  if (more.length > 0 || plain[0] !== base) out[languageKey(key, PLAIN_LANG)] = plain[0];
  for (const [lang, v] of more) out[languageKey(key, lang)] = v;
  return out;
}

/** For the editor: one language of a field set or (empty) taken away. Gives the fields to change; `undefined` removes one. */
export function withLanguage(data: Data, key: string, lang: string, value: string, base: string, declared: Declared = NONE): Record<string, string | undefined> {
  const words = new Map(languagesOf(data, key, base, declared));
  if (value.trim() === '') words.delete(lang); else words.set(lang, value);
  return Object.fromEntries(Object.entries(fieldsFor(data, key, words, plainLanguage(data, key) ?? base, base, declared)).map(([k, v]) => [k, v ?? undefined]));
}

/** `{ "en": "…", "de": "…" }`, also with `null` for a language that goes. Every key has to be a language. */
export const isLanguages = (v: unknown): v is Readonly<Record<string, string | null>> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length > 0
  && Object.entries(v).every(([k, x]) => isLangCode(k) && (typeof x === 'string' || x === null));

/** Who says which language a text is in. */
export interface Speaks {
  /** The usual language of the entries as they stand, if somebody has set it. */
  readonly before?: string;
  /** The usual one once the document is in: the one the document sets, else `before`. */
  readonly after?: string;
  /** The language of a text, only if its words leave no doubt. */
  sure(text: string): string | null;
  /** The language of this plain text is not known: it is kept beside what the document brings. */
  unsure?(key: string): void;
}

/** The language of a plain text that stands there; `und` if nobody has said it, or if there is another text in that language beside it. */
function plainIs(had: Data, key: string, given: Readonly<Record<string, string | null>>, speaks: Speaks, declared: Declared): string {
  const plain = text(had[key]);
  const others = siblings(had, key, declared);
  const free = (lang: string): string => (others.has(lang) ? UNKNOWN_LANG : lang);
  const marked = plainLanguage(had, key);
  if (marked !== undefined && marked !== UNKNOWN_LANG) return free(marked);
  if (marked === undefined && speaks.before !== undefined) return free(speaks.before);
  /* The document has the very same words: then it says their language. */
  const same = Object.entries(given).find(([, v]) => v !== null && v.trim() === plain.trim());
  return free(same?.[0] ?? speaks.sure(plain) ?? UNKNOWN_LANG);
}

/**
 * IMPORT: the data of one entry as the document says it → as it is stored. A language that is not named stays, `null` removes it, `null` for
 * the field removes all of them. A text is only ever replaced by one in the same language; whether an unmarked one is in the same language
 * has to be known (`Speaks`), never guessed. A plain text replaces the plain text, unless that is known to be in another language than the
 * document. `had`: the entry as it stands. Without languages the very same object comes back.
 */
export function liftLanguages<D extends Data>(fieldOf: (key: string) => WordsField | undefined, data: D, had: Data | undefined, speaks: Speaks): D {
  const declared: Declared = (k) => fieldOf(k) !== undefined;
  const before = had ?? {};
  let out: Record<string, unknown> | null = null;
  for (const [key, value] of Object.entries(data)) {
    if (value === null && had !== undefined) {
      for (const k of Object.keys(had)) if (readLanguageKey(k, declared)?.field === key && fieldOf(key) !== undefined) (out ??= { ...data })[k] ??= null;
      continue;
    }
    if (!mayHaveLanguages(fieldOf(key))) continue;
    let given: Readonly<Record<string, string | null>>;
    if (isLanguages(value)) given = value;
    else {
      const marked = plainLanguage(before, key);
      const lang = marked === undefined || typeof value !== 'string' || value.trim() === '' || value === before[key] ? undefined : speaks.after ?? speaks.sure(value) ?? undefined;
      if (lang === undefined || lang === marked) continue;
      given = { [lang]: value as string };
    }
    const plain = text(before[key]).trim() === '' ? undefined : plainIs(before, key, given, speaks, declared);
    const words = new Map<string, string>(plain === undefined ? [] : [[plain, text(before[key])]]);
    for (const [lang, v] of siblings(before, key, declared)) words.set(lang, v);
    if (plain === UNKNOWN_LANG && Object.keys(given).some((l) => l !== UNKNOWN_LANG)) speaks.unsure?.(key);
    for (const [lang, v] of Object.entries(given)) if (v === null || v.trim() === '') words.delete(lang); else words.set(lang, v);
    out = { ...(out ?? data), ...fieldsFor(before, key, words, plain, speaks.after, declared) };
    /* A new entry has nothing to remove. */
    if (had === undefined) for (const [k, v] of Object.entries(out)) if (v === null && data[k] === undefined) delete out[k];
  }
  return (out ?? data) as D;
}

/** EXPORT: a text with other languages beside it as one object, the plain text first. Everything else, and all older data, as it stands. */
export function foldLanguages<D extends Data>(data: D, fieldOf: (key: string) => WordsField | undefined): D {
  const declared: Declared = (k) => fieldOf(k) !== undefined;
  const fields = Object.keys(data).flatMap((k) => {
    const at = readLanguageKey(k, declared);
    if (at === null || at.lang !== PLAIN_LANG || !mayHaveLanguages(fieldOf(at.field)) || text(data[at.field]).trim() === '') return [];
    const plain = plainLanguage(data, at.field);
    return plain === undefined || siblings(data, at.field, declared).has(plain) ? [] : [at.field];
  });
  if (fields.length === 0) return data;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    const at = readLanguageKey(k, declared);
    /* An empty one says nothing; what is no text at all stays as it stands. */
    if (at !== null && fields.includes(at.field) && typeof v === 'string') continue;
    out[k] = fields.includes(k) ? Object.fromEntries(languagesOf(data, k, '', declared)) : v;
  }
  return out as D;
}

/** TWO ENTRIES BECOME ONE: a field of the one that stays, with the languages only the other has. `null`: it stays as it is. */
export function joinLanguages(keep: Data, drop: Data, field: WordsField | undefined, key: string, speaks: Speaks, declared: Declared): Record<string, string | null> | null {
  if (!mayHaveLanguages(field) || plainLanguage(drop, key) === undefined || text(keep[key]).trim() === '') return null;
  const there = languagesOf(drop, key, '', declared);
  const plain = plainIs(keep, key, Object.fromEntries(there), speaks, declared);
  const words = new Map<string, string>([[plain, text(keep[key])], ...siblings(keep, key, declared)]);
  for (const [lang, v] of there) if (!words.has(lang)) words.set(lang, v);
  return fieldsFor(keep, key, words, plain, speaks.before, declared);
}

/** Does this key hold only a language of a field (no field of its own, nothing to search in the case of `__in`)? */
export const languageOfField = (key: string, has: (field: string) => boolean): string | null => {
  const at = readLanguageKey(key);
  return at !== null && has(at.field) ? at.lang : null;
};

const spokenMemo = new WeakMap<object, Map<string, Data>>();
/**
 * The data as a person who reads `lang` sees it: each field with languages shows theirs. The same object when there is nothing to choose,
 * which is every entry of every older base.
 */
export function spokenData(data: Data, lang: string, fieldOf: (key: string) => WordsField | undefined): Data {
  let some = false;
  for (const k in data) if (k.includes('__')) { some = true; break; }
  if (!some) return data;
  const had = spokenMemo.get(data)?.get(lang);
  if (had !== undefined) return had;
  let out: Record<string, unknown> | null = null;
  const declared: Declared = (k) => fieldOf(k) !== undefined;
  for (const key of new Set(Object.keys(data).flatMap((k) => { const at = readLanguageKey(k, declared); return at === null ? [] : [at.field]; }))) {
    if (!mayHaveLanguages(fieldOf(key))) continue;
    const said = inLanguage(data, key, lang, declared);
    if (said !== undefined) (out ??= { ...data })[key] = said;
  }
  const made = out ?? data;
  const byLang = spokenMemo.get(data) ?? new Map<string, Data>();
  byLang.set(lang, made);
  spokenMemo.set(data, byLang);
  return made;
}
