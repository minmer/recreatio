/**
 * 2026-12-26 — A PLACE NAME IN A TEXT (owner: a place name on a slide or in the text of a podcast can be tapped; the story stops, the map
 * opens there, closing it goes on where it stopped). The form of the link, read in one place and WITHOUT IMPORTS (the reader of all texts
 * `libraryMarkup.ts`, the spans of a recording `cogita/story/sync.ts` and the import all use it).
 * <code>
 *   [[Kock|map:51.6417,22.4417]]          latitude first, then longitude, a dot in the number (as in a ```map block)
 *   [[Kock|map:51.6417,22.4417@12]]       … and how close the map begins (0 the world … 20; else `PLACE_ZOOM`)
 *   [[Kocku|map:51.6417,22.4417 Kock]]    … and the name on the map, where the text bends it (as after `pin:` in a ```map block)
 *   [[Kocku|map:@miejsca/kock]]           an entry with coordinates (a field "geo"); the map shows its name
 * </code>
 * A target nobody can read leaves the words as they are (never the signs); the import says what is wrong (`placeProblems`).
 */

/** How close the map begins without "@…": the place and the towns around it. */
export const PLACE_ZOOM = 10;

export type PlaceTarget =
  | { readonly at: readonly [number, number]; readonly zoom?: number; readonly name?: string }
  | { readonly key: string };

/** `comma`: a comma inside a number; `range`: not on Earth; `form`: neither coordinates nor "@entry"; `words`: nothing to tap. */
export type PlaceFault = 'comma' | 'range' | 'form' | 'words';

const SIGN = '|map:';
/** The name of an entry: an id, a key or a lasting name with "/". */
const ENTRY = /^@([A-Za-z0-9][A-Za-z0-9_.:/-]*)$/;
const POINT = /^([-−]?\d+(?:\.\d+)?)\s*,\s*([-−]?\d+(?:\.\d+)?)(?![\d.,])\s*(?:@\s*(\d+(?:\.\d+)?)(?![\d.,]))?(?:\s+(\S.*))?$/s;
const COMMAS = /^[-−]?\d+,\d+\s*[,;\s]\s*[-−]?\d+/;

const num = (s: string): number => Number(s.replace('−', '-'));

/** The inside of a `[[…]]`: its words and its raw target, with the place of the target in it — `null`: no place link. */
export function splitPlace(inside: string): { readonly words: string; readonly raw: string; readonly at: number } | null {
  const bar = inside.lastIndexOf(SIGN);
  if (bar < 0) return null;
  return { words: inside.slice(0, bar), raw: inside.slice(bar + SIGN.length), at: bar + SIGN.length };
}

/** The target after `map:` — or why it is none. */
export function readPlaceTarget(raw: string): PlaceTarget | PlaceFault {
  const s = raw.trim();
  const entry = ENTRY.exec(s);
  if (entry !== null) return { key: entry[1]! };
  const m = POINT.exec(s);
  if (m === null || COMMAS.test(s)) return COMMAS.test(s) ? 'comma' : 'form';
  const lat = num(m[1]!);
  const lon = num(m[2]!);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'range';
  return {
    at: [lat, lon],
    ...(m[3] === undefined ? {} : { zoom: Math.min(20, Number(m[3])) }),
    ...(m[4] === undefined ? {} : { name: m[4].trim() })
  };
}

/** The coordinates an entry carries: the first value `{ "lat", "lon" }` of its data (a field of type "geo"). */
export function pointOf(data: Readonly<Record<string, unknown>>): readonly [number, number] | null {
  for (const v of Object.values(data)) {
    if (typeof v !== 'object' || v === null) continue;
    /* An uncertain value stands in its wrapper (`{ "value": …, "certainty": … }`), a list holds several. */
    const inner = (v as { value?: unknown }).value;
    for (const one of Array.isArray(v) ? v : [v, inner]) {
      const o = one as { lat?: unknown; lon?: unknown } | null | undefined;
      if (typeof o === 'object' && o !== null && typeof o.lat === 'number' && typeof o.lon === 'number' && Math.abs(o.lat) <= 90 && Math.abs(o.lon) <= 180) return [o.lat, o.lon];
    }
  }
  return null;
}

/** Every entry a place link names, put through `map` (`map:@name`); every other sign stays as it is written. */
export const mapPlaceKeys = (text: string, map: (key: string) => string): string => (text.includes(SIGN) ? text.replace(/\[\[[^\]]*\]\]/g, (whole) => {
  const p = splitPlace(whole.slice(2, -2));
  const to = p === null ? null : readPlaceTarget(p.raw);
  if (p === null || to === null || typeof to === 'string' || !('key' in to)) return whole;
  const next = map(to.key);
  return next === to.key ? whole : `[[${p.words}${SIGN}@${next}]]`;
}) : text);

/** The text with its place links as their words (labels of a drawing, the count of words). */
export const placeWords = (text: string): string => (text.includes(SIGN) ? text.replace(/\[\[([^|\]]*)\|map:[^\]]*\]\]/g, '$1') : text);

/** The text with every place target blanked, character for character (a span "in Kock" is found in `in [[Kock|map:51.6,22.4]]`). */
export function maskPlaces(text: string): string {
  if (!text.includes(SIGN)) return text;
  return text.replace(/\[\[[^\]]*\]\]/g, (whole) => {
    const p = splitPlace(whole.slice(2, -2));
    return p === null ? whole : `${whole.slice(0, 2 + p.words.length)}${' '.repeat(whole.length - 4 - p.words.length)}]]`;
  });
}
