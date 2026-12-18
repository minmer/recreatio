/**
 * 2026-12-17 — SHORT MAP NAMES for the test view "regions" (`RegionsView.tsx`). Pure.
 *
 * A tower name on the map is at most `SHORT_MAX` characters, cut only between whole words, never inside one:
 * <code>
 *   "Właściwości substancji"           → "Właściwości…"     (the second word does not fit; "…" says something is left out)
 *   "Kwasy i zasady"                   → "Kwasy i zasady"   (fits as it is)
 *   "Budowa atomu i układ okresowy"    → "Budowa atomu…"    (a trailing connector word such as "i", "und", "of" is dropped too)
 *   "Elektronegatywność pierwiastków"  → "Elektronegatywność…" (a first word longer than the limit is shown whole — never cut)
 * </code>
 * A world can give its own short name per tower (`settings.mapHints.short`, `rgHints.ts`); it wins and is only trimmed to
 * `HINT_MAX`. The full name is always on tap/hover and in the panels.
 */

export const SHORT_MAX = 14;
export const HINT_MAX = 24;

/* Short words that never end a shortened name (pl / de / en) — "Budowa atomu i" reads as broken. */
const CONNECTORS: ReadonlySet<string> = new Set([
  'i', 'a', 'w', 'z', 'ze', 'na', 'do', 'od', 'o', 'u', 'po', 'przy', 'oraz', 'lub', 'czy', 'dla', 'we',
  'und', 'oder', 'der', 'die', 'das', 'des', 'dem', 'den', 'im', 'in', 'am', 'an', 'von', 'zu', 'zur', 'zum', 'mit', 'für', 'auf', // i18n-ignore
  'and', 'or', 'of', 'the', 'to', 'for', 'on', 'at', 'with', 'by', '-', '–', '—', ':', ','
]);

/** The short name of a tower label (see above). `hint`: the world's own short name, if any. */
export function shortName(label: string, hint?: string, max = SHORT_MAX): string {
  const own = (hint ?? '').trim();
  if (own !== '') return own.length <= HINT_MAX ? own : own.slice(0, HINT_MAX).trimEnd();
  const text = label.trim().replace(/\s+/g, ' ');
  if (text.length <= max) return text;
  const words = text.split(' ');
  const kept: string[] = [];
  let length = 0;
  for (const w of words) {
    const next = length === 0 ? w.length : length + 1 + w.length;
    if (next > max) break;
    kept.push(w);
    length = next;
  }
  /* One first word longer than the limit: shown whole (never cut mid-word). */
  if (kept.length === 0) return `${words[0]!}…`;
  while (kept.length > 1 && CONNECTORS.has(kept[kept.length - 1]!.toLowerCase().replace(/[.,:;]$/, ''))) kept.pop();
  const head = kept.join(' ').replace(/[,:;–—-]+$/, '').trimEnd();
  return `${head}…`;
}

/** A region name on the map: never cut — broken into lines of about `max` characters between words (a longer word gets its own line). */
export const NAME_LINE = 16;
export function wrapName(name: string, max = NAME_LINE): string[] {
  const words = name.trim().replace(/\s+/g, ' ').split(' ').filter((w) => w !== '');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (line === '') { line = w; continue; }
    if (line.length + 1 + w.length <= max) { line = `${line} ${w}`; continue; }
    /* A connector word ("i", "und", "of") never ends a line: it moves down with the next word. */
    const words2 = line.split(' ');
    const tail = words2.length > 1 && CONNECTORS.has(words2[words2.length - 1]!.toLowerCase()) ? words2.pop()! : null;
    lines.push(words2.join(' '));
    line = tail === null ? w : `${tail} ${w}`;
  }
  if (line !== '') lines.push(line);
  return lines;
}
