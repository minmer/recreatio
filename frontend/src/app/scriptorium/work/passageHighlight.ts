/**
 * ABSCHNITTE ALS LEISE MARKEN IM TEXT (2026-12-06) — der Wortlaut eines Abschnitts wird in der Farbe seiner Art
 * hinterlegt, ohne das DOM anzufassen: die CSS Custom Highlight API (`CSS.highlights`, `::highlight(pk-blue)` …,
 * styles/work-sources.css). Je Farbe ein Platz (`pk-blue` … `pk-rose`), gefüllt mit den Bereichen aller Akapity,
 * die gerade gezeichnet sind. Ohne die API bleibt nur der Balken am Rand (die Leseansicht zeichnet ihn selbst).
 *
 * Die Stellen kommen als Zeichen im lesbaren Text des Akapit (`plain`, wie `unitsOf` ihn bildet). Das gezeichnete
 * Akapit enthält mehr (Fussnotenzeichen) und anderen Leerraum — deshalb wird der Wortlaut der Stelle im gezeichneten
 * Text gesucht (Leerraum zusammengefasst, ohne Gross/klein), die nächste Fundstelle zur erwarteten gewinnt; nur
 * wenn er nicht zu finden ist, gelten die Zeichen selbst.
 */

import { PASSAGE_COLORS, type PassageColor } from './workPassages';

export interface HighlightSpan {
  readonly from: number;
  readonly to: number;
  readonly color: PassageColor;
}

/** Die Namen der Plätze, wie das CSS sie kennt. */
export const highlightName = (color: PassageColor): string => `pk-${color}`;

interface HighlightRegistryLike {
  set(name: string, value: unknown): unknown;
  delete(name: string): unknown;
}
type HighlightCtor = new (...ranges: Range[]) => unknown;

const registry = (): { reg: HighlightRegistryLike; Highlight: HighlightCtor } | null => {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as { CSS?: { highlights?: HighlightRegistryLike }; Highlight?: HighlightCtor };
  return g.CSS?.highlights !== undefined && typeof g.Highlight === 'function' ? { reg: g.CSS.highlights, Highlight: g.Highlight } : null;
};

/** Kann dieser Browser Bereiche hinterlegen? (Sonst: nur der Balken am Rand.) */
export const highlightSupported = (): boolean => registry() !== null;

/* -- Vom lesbaren Text zum DOM --------------------------------------------------------------------- */

/** Fussnotenzeichen und Bedienelemente gehören nicht zum Wortlaut. */
const SKIP = 'sup, [data-hl-skip], .lib-note-acts, .src-jump';

interface Flat {
  /** Der gezeichnete Text, Leerraum zusammengefasst. */
  readonly text: string;
  /** Je Zeichen: der Textknoten und die Stelle darin. */
  readonly at: readonly (readonly [Text, number])[];
}

function flatten(root: Element): Flat {
  const chars: string[] = [];
  const at: (readonly [Text, number])[] = [];
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  let space = true;
  for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
    const node = n as Text;
    if ((node.parentElement?.closest(SKIP) ?? null) !== null) continue;
    const v = node.data;
    for (let i = 0; i < v.length; i += 1) {
      const c = v[i]!;
      if (/\s/u.test(c)) {
        if (space) continue;
        space = true;
        chars.push(' ');
      } else {
        space = false;
        chars.push(c);
      }
      at.push([node, i]);
    }
  }
  return { text: chars.join(''), at };
}

const norm = (s: string): string => s.replace(/\s+/gu, ' ').trim().toLowerCase();

/** Wo der Wortlaut im gezeichneten Text steht — die Fundstelle, die der erwarteten am nächsten ist. */
export function locateIn(flat: string, plain: string, from: number, to: number): [number, number] | null {
  const want = norm(plain.slice(from, to));
  if (want === '') return null;
  const hay = flat.toLowerCase();
  let best = -1;
  for (let i = hay.indexOf(want); i >= 0; i = hay.indexOf(want, i + 1)) {
    if (best < 0 || Math.abs(i - from) < Math.abs(best - from)) best = i;
  }
  if (best >= 0) return [best, best + want.length];
  /* Nicht gefunden (anders gezeichnet): die Zeichen selbst, wenn sie passen. */
  return to <= flat.length && from < to ? [from, to] : null;
}

/** Die Bereiche der Stellen in einem gezeichneten Akapit. */
export function rangesIn(root: Element, plain: string, spans: readonly HighlightSpan[]): { color: PassageColor; range: Range }[] {
  const flat = flatten(root);
  const out: { color: PassageColor; range: Range }[] = [];
  for (const s of spans) {
    const hit = locateIn(flat.text, plain, s.from, s.to);
    if (hit === null) continue;
    const start = flat.at[hit[0]];
    const end = flat.at[hit[1] - 1];
    if (start === undefined || end === undefined) continue;
    const range = root.ownerDocument.createRange();
    range.setStart(start[0], start[1]);
    range.setEnd(end[0], end[1] + 1);
    out.push({ color: s.color, range });
  }
  return out;
}

/* -- Die Plätze ------------------------------------------------------------------------------------ */

/** Je Besitzer (ein gezeichnetes Akapit) seine Bereiche — die Plätze sind die Vereinigung. */
const owners = new Map<string, readonly { color: PassageColor; range: Range }[]>();

function apply(): void {
  const api = registry();
  if (api === null) return;
  for (const color of PASSAGE_COLORS) {
    const ranges = [...owners.values()].flatMap((list) => list.filter((x) => x.color === color).map((x) => x.range));
    if (ranges.length === 0) api.reg.delete(highlightName(color));
    else api.reg.set(highlightName(color), new api.Highlight(...ranges));
  }
}

/**
 * Die Stellen eines Akapit hinterlegen. Gibt zurück, wie man sie wieder wegnimmt (beim Neuzeichnen, beim Abschalten
 * der Marken). Ohne die API geschieht nichts (`false` aus `highlightSupported`).
 */
export function registerHighlights(owner: string, root: Element | null, plain: string, spans: readonly HighlightSpan[]): () => void {
  if (registry() === null || root === null) return () => undefined;
  owners.set(owner, spans.length === 0 ? [] : rangesIn(root, plain, spans));
  apply();
  return () => { owners.delete(owner); apply(); };
}
