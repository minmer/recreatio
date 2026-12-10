/**
 * 2026-12-10 — STIMMT EIN ZITAT MIT DEM TEXT? (Eigentümer: „wenn später der volle Text da ist, soll ein abweichendes Zitat als
 * abweichend vom wirklichen Text ausgewiesen werden".)
 *
 * Ein Zitat (Art `quote`: `text`, `work`, `locator`) wird mit dem gespeicherten Text seines Werks verglichen — an seiner Stelle
 * (`locator`: Seite, Vers, Nummer, Label), sonst im ganzen Teil:
 *   same       jedes Stück des Zitats steht dort, in dieser Reihenfolge (Auslassungen „…", „[…]", „..." sind Lücken)
 *   elsewhere  es steht wörtlich im Text, aber nicht an der genannten Stelle
 *   differs    an der Stelle steht etwas Ähnliches, aber nicht dasselbe (`found`: was dort steht)
 *   notFound   nichts Ähnliches
 * Verglichen werden Wörter: Gross-/Kleinschreibung, Satzzeichen, Anführungszeichen und Zeilenumbrüche zählen nicht, Buchstaben
 * (auch Diakritika) schon. Rein, ohne Speicher — die App (Zitat, Import eines Textes) und die Abschrift für MCP rechnen gleich.
 */

import { parsePlace, type SchemeId } from './locations';
import { findBlocks, labelBlocks, placeOptions, plainOfText, type Edition, type SourceBlock } from './sourceText';
import { looksLikeLabel } from './textLabels';

export type QuoteState = 'same' | 'elsewhere' | 'differs' | 'notFound';

export interface QuoteVerdict {
  readonly state: QuoteState;
  /** Anteil der Wörter des Zitats, die dort in derselben Reihenfolge stehen (0–1). */
  readonly similarity: number;
  /** Was im Text steht (bei `differs`), oder wo es steht (bei `elsewhere`: die Blöcke). */
  readonly found?: string;
  readonly blocks?: readonly number[];
  /** Wörter des Zitats, die im Text an dieser Stelle fehlen (bei `differs`, höchstens 12). */
  readonly missing?: readonly string[];
}

/** Ab diesem Anteil gleicher Wörter gilt eine Stelle als „ähnlich" (sonst: nicht gefunden). */
const SIMILAR = 0.6;

interface Word { readonly w: string; readonly shown: string; readonly block: number }

const GAP = /\[\s*(?:…|\.\.\.)\s*\]|\(\s*(?:…|\.\.\.)\s*\)|…|\.\.\./g;

const tokensOf = (text: string): { w: string; shown: string }[] =>
  (text.normalize('NFC').match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) ?? []).map((shown) => ({ w: shown.toLowerCase().replace(/’/g, "'"), shown }));

/** Was ein Block an Wörtern trägt (Text, Titel, Liste, Tabelle, Bildunterschrift) — ohne Auszeichnung. */
function blockWords(b: SourceBlock): string {
  if (b.type === 'page') return '';
  const raw = b as unknown as Record<string, unknown>;
  const bits: string[] = [];
  for (const k of ['title', 'text', 'alt']) if (typeof raw[k] === 'string') bits.push(plainOfText(raw[k] as string));
  if (Array.isArray(raw.items)) bits.push(...(raw.items as unknown[]).map((x) => plainOfText(String(x))));
  if (Array.isArray(raw.columns)) bits.push(...(raw.columns as unknown[]).map((x) => plainOfText(String(x))));
  if (Array.isArray(raw.rows)) for (const r of raw.rows as unknown[]) if (Array.isArray(r)) bits.push(...r.map((x) => plainOfText(String(x))));
  return bits.join(' ');
}

function wordsOf(blocks: readonly SourceBlock[], indices: readonly number[]): Word[] {
  const out: Word[] = [];
  for (const i of indices) for (const t of tokensOf(blockWords(blocks[i]!))) out.push({ ...t, block: i });
  return out;
}

/** Die Stücke eines Zitats zwischen den Auslassungen, je als Wörter. */
export function quoteSegments(quote: string): string[][] {
  return quote.split(GAP).map((s) => tokensOf(s).map((t) => t.w)).filter((s) => s.length > 0);
}

/** Stehen alle Stücke in dieser Reihenfolge, jedes zusammenhängend? Zurück: die Wörter, an denen sie stehen, oder null. */
function inOrder(segments: readonly (readonly string[])[], hay: readonly Word[]): number[] | null {
  const at: number[] = [];
  let from = 0;
  for (const seg of segments) {
    let hit = -1;
    for (let i = from; i + seg.length <= hay.length; i += 1) {
      let ok = true;
      for (let j = 0; j < seg.length; j += 1) if (hay[i + j]!.w !== seg[j]) { ok = false; break; }
      if (ok) { hit = i; break; }
    }
    if (hit < 0) return null;
    for (let j = 0; j < seg.length; j += 1) at.push(hit + j);
    from = hit + seg.length;
  }
  return at;
}

/** Längste gemeinsame Teilfolge (Wörter) — mit den Wörtern von `a`, die nicht darin sind. */
function lcs(a: readonly string[], b: readonly string[]): { length: number; missing: string[] } {
  const n = a.length, m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const missing: string[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { i += 1; j += 1; } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) { missing.push(a[i]!); i += 1; } else j += 1;
  }
  while (i < n) { missing.push(a[i]!); i += 1; }
  return { length: dp[0]![0]!, missing };
}

/** Die ähnlichste Stelle: ein Fenster etwa der Länge des Zitats, zuerst nach gemeinsamen Wörtern vorgewählt, dann genau verglichen. */
function closest(quote: readonly string[], hay: readonly Word[]): { similarity: number; start: number; end: number; missing: string[] } | null {
  const n = quote.length;
  if (n === 0 || hay.length === 0) return null;
  const size = Math.min(hay.length, Math.ceil(n * 1.25) + 2);
  const want = new Map<string, number>();
  for (const w of quote) want.set(w, (want.get(w) ?? 0) + 1);
  const have = new Map<string, number>();
  let common = 0;
  const add = (w: string, d: 1 | -1) => {
    const before = Math.min(have.get(w) ?? 0, want.get(w) ?? 0);
    have.set(w, (have.get(w) ?? 0) + d);
    common += Math.min(have.get(w)!, want.get(w) ?? 0) - before;
  };
  for (let i = 0; i < size; i += 1) add(hay[i]!.w, 1);
  const starts: { start: number; common: number }[] = [{ start: 0, common }];
  for (let s = 1; s + size <= hay.length; s += 1) {
    add(hay[s - 1]!.w, -1);
    add(hay[s + size - 1]!.w, 1);
    starts.push({ start: s, common });
  }
  starts.sort((x, y) => y.common - x.common);
  let best: { similarity: number; start: number; end: number; missing: string[] } | null = null;
  for (const { start } of starts.slice(0, 6)) {
    const window = hay.slice(start, start + size).map((w) => w.w);
    const r = lcs(quote, window);
    const similarity = r.length / n;
    if (best === null || similarity > best.similarity) best = { similarity, start, end: start + size - 1, missing: r.missing };
  }
  return best;
}

/** Welche Blöcke die Stelle meint (wie der Czytnik: ein Label ganz, sonst die Stelle). Leer: keine Stelle gefunden. */
export function blocksAt(blocks: readonly SourceBlock[], locator: string, scheme: SchemeId, edition: Edition = {}): number[] {
  const wanted = locator.trim();
  if (wanted === '') return [];
  if (looksLikeLabel(wanted)) { const byLabel = labelBlocks(blocks, wanted); if (byLabel.length > 0) return byLabel; }
  return findBlocks(blocks, parsePlace(wanted, scheme, placeOptions(edition)), scheme, edition);
}

/**
 * DAS URTEIL über ein Zitat und einen Teil des Textes. `locator` wie am Zitat; die Stelle umfasst die gefundenen Blöcke und den
 * nächsten (ein Zitat läuft über eine Seitengrenze oder einen Absatz hinaus).
 */
export function checkQuote(quote: string, blocks: readonly SourceBlock[], locator: string, scheme: SchemeId, edition: Edition = {}): QuoteVerdict {
  const segments = quoteSegments(quote);
  const flat = segments.flat();
  if (flat.length === 0) return { state: 'notFound', similarity: 0 };
  const all = blocks.map((_, i) => i);
  const at = blocksAt(blocks, locator, scheme, edition);
  const region = at.length === 0 ? all : [...new Set(at.flatMap((i) => (i + 1 < blocks.length ? [i, i + 1] : [i])))].sort((a, b) => a - b);
  const here = wordsOf(blocks, region);
  if (inOrder(segments, here) !== null) return { state: 'same', similarity: 1 };
  if (region.length < all.length) {
    const whole = wordsOf(blocks, all);
    const hit = inOrder(segments, whole);
    if (hit !== null) return { state: 'elsewhere', similarity: 1, blocks: [...new Set(hit.map((k) => whole[k]!.block))] };
  }
  const near = closest(flat, here);
  if (near !== null && near.similarity >= SIMILAR) {
    return {
      state: 'differs',
      similarity: Math.round(near.similarity * 100) / 100,
      found: here.slice(near.start, near.end + 1).map((w) => w.shown).join(' '),
      blocks: [...new Set(here.slice(near.start, near.end + 1).map((w) => w.block))],
      missing: near.missing.slice(0, 12)
    };
  }
  return { state: 'notFound', similarity: near === null ? 0 : Math.round(near.similarity * 100) / 100 };
}
