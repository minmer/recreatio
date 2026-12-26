/**
 * 2026-12-04 — MITGEWUSST („implied knowledge", COGITA.md §6.5): richtige Antworten auf schwerere Karten zählen als Zeugnis für
 * das Leichtere, auf dem sie aufbauen. Wer oben in einer Kette arbeitet, wird nicht immer wieder nach den Grundlagen gefragt.
 * Rein (ohne React), gerechnet bei jeder Messung (`knowing.ts` `gauge`), nie gespeichert; geprüft in
 * `scripts/app-implied-check.mjs`.
 * <code>
 *   Zeugnis     eine Karte, deren letzte Antwort richtig war und deren Kenntnis mindestens FORGOTTEN ist, gibt jedem Thema
 *               unter ihren Themen den Anteil f · p (p = Kenntnis, höchstens 1). Ziele: was ihre Frage unter "needs" nennt
 *               (nur das), sonst die direkten Voraussetzungen ihrer Themen; weiter nach unten mit jedem Schritt × decay.
 *               f = Π Gewichte der Kanten (`dependencies[].weight`, sonst `weight`) × decay^(Tiefe − 1); auf mehreren Wegen
 *               zählt der stärkste (nie doppelt). Nie an die eigenen Themen; nie mit "evidence": false.
 *   Kombination implied(T) = 1 − Π (1 − f · p) über alle Karten — eine 50 %, zwei 75 %, drei 87,5 %, nie über 100 %.
 *   Aus         ein Thema, von dessen eigenen Karten eine zuletzt falsch beantwortet wurde, bekommt nichts (zurück, sobald sie
 *               wieder richtig ist — ohne Zustand, das deckt auch die Stichprobe).
 *   Mitgewusst  eine Karte gilt für die Planung als gekonnt, wenn: eingeschaltet, nicht "alwaysAsk", mindestens einmal richtig
 *               beantwortet, und JEDES ihrer Themen ("about", sonst ihr Eintrag) mindestens `threshold` und nicht aus ist.
 *   Stichprobe  davon wird ein Anteil (`spotCheck`) doch gefragt: hash(Schlüssel + ":" + fälliger Termin) < spotCheck — fest,
 *               bis die Karte wieder beantwortet ist (der Termin ändert sich nur mit einer Antwort).
 * </code>
 * Ein Anteil unter `MIN_SHARE` je Karte und Thema wird nicht gerechnet, und was eine Quelle erreicht, wird je Graph gemerkt (es
 * hängt nicht von den Antworten ab): so bleibt die Rechnung bei 5 000 Karten und 50 000 Kanten kurz (mit den Vorgaben reicht ein
 * Zeugnis drei Schritte nach unten; gemessen in `app-implied-check`).
 */

import { hashOf, type Card } from './cardBasics';
import { FORGOTTEN, gradeOf, knownessAt, type CardState } from './knowness';
import { cardEntities, type PrerequisiteGraph } from './prerequisites';
import { isObject } from '../core/jsonKit';
import { refList } from './variants';

/* -- Die Einstellung --------------------------------------------------------------------------------------------- */

export interface ImpliedSetup {
  readonly on: boolean;
  /** Der Anteil, den eine Karte über eine Kante gibt (ohne eigenes Gewicht der Kante). */
  readonly weight: number;
  /** Mal diesem Wert für jeden weiteren Schritt nach unten. */
  readonly decay: number;
  /** Ab diesem Wert gelten die Karten eines Themas als gekonnt (für die Planung). */
  readonly threshold: number;
  /** Welcher Anteil der mitgewussten Karten doch gefragt wird. */
  readonly spotCheck: number;
  /** The former placement test ("explore") credited the towers beneath a passed one; 2026-12-26: still read and kept, nothing asks for it. */
  readonly placement: boolean;
}

export const IMPLIED_DEFAULTS: ImpliedSetup = { on: false, weight: 0.5, decay: 0.5, threshold: 0.85, spotCheck: 0.1, placement: false };
export const IMPLIED_NUMBERS = ['weight', 'decay', 'threshold', 'spotCheck'] as const;
export const IMPLIED_FLAGS = ['on', 'placement'] as const;
const KNOWN_KEYS: ReadonlySet<string> = new Set<string>([...IMPLIED_NUMBERS, ...IMPLIED_FLAGS]);

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Die Einstellung aus den Ustawienia (`settings.implied`) — `undefined`: keine (dann wie bisher). Was fehlt, ist die Vorgabe. */
export function readImplied(raw: unknown): ImpliedSetup | undefined {
  if (!isObject(raw)) return undefined;
  const num = (k: (typeof IMPLIED_NUMBERS)[number]) => (finite(raw[k]) ? clamp01(raw[k] as number) : IMPLIED_DEFAULTS[k]);
  return { on: raw.on === true, weight: num('weight'), decay: num('decay'), threshold: num('threshold'), spotCheck: num('spotCheck'), placement: raw.placement === true };
}

/** Was an `settings.implied` nicht stimmt — für die Vorschau des Imports (der Wert wird begrenzt, ein fremder Schlüssel fällt weg). */
export type ImpliedIssue =
  | { readonly kind: 'notObject' }
  | { readonly kind: 'unknownKey'; readonly key: string }
  | { readonly kind: 'notNumber' | 'notBool'; readonly key: string }
  | { readonly kind: 'range'; readonly key: string; readonly value: number; readonly to: number };

export function impliedIssues(raw: unknown): ImpliedIssue[] {
  if (raw === undefined || raw === null) return [];
  if (!isObject(raw)) return [{ kind: 'notObject' }];
  const out: ImpliedIssue[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!KNOWN_KEYS.has(k)) { out.push({ kind: 'unknownKey', key: k }); continue; }
    if ((IMPLIED_FLAGS as readonly string[]).includes(k)) { if (typeof v !== 'boolean') out.push({ kind: 'notBool', key: k }); continue; }
    if (!finite(v)) out.push({ kind: 'notNumber', key: k });
    else if (v < 0 || v > 1) out.push({ kind: 'range', key: k, value: v, to: clamp01(v) });
  }
  return out;
}

/** Wie `settings.implied` gespeichert wird: nur die bekannten Schlüssel, die es nennt, begrenzt — fehlt etwas, gilt die Vorgabe. */
export function impliedDoc(raw: unknown): Record<string, unknown> | undefined {
  if (!isObject(raw)) return undefined;
  const out: Record<string, unknown> = {};
  /* In der Reihenfolge des Autors (ein Export gibt sie genau so zurück). */
  for (const [k, v] of Object.entries(raw)) {
    if ((IMPLIED_FLAGS as readonly string[]).includes(k)) { if (typeof v === 'boolean') out[k] = v; }
    else if ((IMPLIED_NUMBERS as readonly string[]).includes(k) && finite(v)) out[k] = clamp01(v);
  }
  return out;
}

/** Das Gewicht einer Kante (`dependencies[].weight`), begrenzt — `undefined`: keines (dann `implied.weight`). */
export const readLinkWeight = (v: unknown): number | undefined => (finite(v) ? clamp01(v) : undefined);

/* -- Der Schalter des Lernenden ---------------------------------------------------------------------------------- */

/** Der Lernende schaltet es für sich aus — in seinen Werten (wie `~spacing.*`): > 0 heisst aus. */
export const IMPLIED_OFF = '~implied.off';

export const learnerImpliedOff = (values: Readonly<Record<string, number>> | undefined): boolean => (values?.[IMPLIED_OFF] ?? 0) > 0;

/** Was für diesen Lernenden gilt: `null` — aus (nicht eingeschaltet, oder er hat es ausgeschaltet). */
export function impliedFor(settings: { readonly implied?: ImpliedSetup } | null | undefined, values: Readonly<Record<string, number>> | undefined): ImpliedSetup | null {
  const s = settings?.implied;
  if (s === undefined || !s.on || learnerImpliedOff(values)) return null;
  return s;
}

/** Dasselbe aus einer Baza und einem Lernenden (ohne Baza oder ohne Lernenden: nach dem, was da ist). */
export const impliedOfBase = (
  lib: { settings(): { readonly implied?: ImpliedSetup } } | null | undefined,
  learner: { readonly progress: { readonly values: Readonly<Record<string, number>> } } | null | undefined
): ImpliedSetup | null => impliedFor(lib?.settings(), learner?.progress.values);

/** Die Werte mit dem Schalter des Lernenden (aus: 1, an: 0 — dann gilt wieder die Baza). */
export const withImpliedOff = (off: boolean): Record<string, number> => ({ [IMPLIED_OFF]: off ? 1 : 0 });

/* -- Die Rechnung ------------------------------------------------------------------------------------------------ */

/**
 * Ein Anteil darunter (je Karte und Thema) wird nicht gerechnet: mit den Vorgaben reicht ein Zeugnis so drei Schritte nach unten
 * (0,5 · 0,125 · 0,031; der vierte gäbe 0,008). Erst über hundert solcher Karten zusammen hätten den Ausschlag geben können.
 */
export const MIN_SHARE = 0.01;

/** Eine Karte, wie die Rechnung sie braucht. */
export type ImpliedCard = Pick<Card, 'key' | 'question' | 'entity' | 'about' | 'evidence' | 'alwaysAsk'> & Partial<Pick<Card, 'group'>>;

/**
 * 2026-12-06 (Fassungen, `variants.ts`) — eine Gruppe ist EIN Zeugnis (gezählt einmal, mit dem Zustand der Gruppe); `"evidence": false` an
 * IRGENDEINER Fassung: die Gruppe ist kein Zeugnis; `"alwaysAsk": true` an irgendeiner: keine Fassung wird als mitgewusst übersprungen.
 */
function groupFlags(cards: readonly ImpliedCard[]): { readonly noEvidence: ReadonlySet<string>; readonly alwaysAsk: ReadonlySet<string> } {
  const noEvidence = new Set<string>();
  const alwaysAsk = new Set<string>();
  for (const c of cards) {
    if (c.group === undefined) continue;
    if (c.evidence === false) noEvidence.add(c.group);
    if (c.alwaysAsk === true) alwaysAsk.add(c.group);
  }
  return { noEvidence, alwaysAsk };
}

export type ImpliedVerdict = 'skip' | 'spot';

export interface ImpliedResult {
  readonly setup: ImpliedSetup;
  /** Je Thema der mitgewusste Wert (nur, was über 0 liegt). */
  readonly topics: ReadonlyMap<string, number>;
  /** Themen, deren eigene Karte zuletzt falsch war: ohne Zeugnis. */
  readonly off: ReadonlySet<string>;
  /** Je beantwortete Karte: mitgewusst ('skip') oder mitgewusst, aber als Stichprobe doch zu fragen ('spot'). */
  readonly cards: ReadonlyMap<string, ImpliedVerdict>;
}

/**
 * Der Graph mit Kennzahlen, als Felder (einmal je Graph): je Knoten, was direkt davor kommt (`upStart`…`upStart+1` in `upTo`), mit
 * dem Gewicht der Kante (`upW`, NaN: keines); `maxW` — das grösste eigene Gewicht (0: keines).
 */
interface Indexed {
  readonly index: ReadonlyMap<string, number>;
  readonly ids: readonly string[];
  readonly upStart: Int32Array;
  readonly upTo: Int32Array;
  readonly upW: Float64Array;
  readonly maxW: number;
}

const INDEXED = new WeakMap<PrerequisiteGraph, Indexed>();

function indexed(graph: PrerequisiteGraph): Indexed {
  const had = INDEXED.get(graph);
  if (had !== undefined) return had;
  const index = new Map<string, number>();
  const ids: string[] = [];
  const at = (id: string): number => { let i = index.get(id); if (i === undefined) { i = ids.length; index.set(id, i); ids.push(id); } return i; };
  const pairs = graph.edges.map((e) => [at(e.child), at(e.parent), readLinkWeight(e.weight) ?? Number.NaN] as const);
  const n = ids.length;
  const upStart = new Int32Array(n + 1);
  for (const [c] of pairs) upStart[c + 1] += 1;
  for (let i = 0; i < n; i += 1) upStart[i + 1] += upStart[i];
  const fill = upStart.slice(0, n);
  const upTo = new Int32Array(pairs.length);
  const upW = new Float64Array(pairs.length);
  let maxW = 0;
  for (const [c, p, w] of pairs) {
    const k = fill[c]++;
    upTo[k] = p;
    upW[k] = w;
    if (!Number.isNaN(w)) maxW = Math.max(maxW, w);
  }
  const out = { index, ids, upStart, upTo, upW, maxW };
  INDEXED.set(graph, out);
  return out;
}

/** Hat die Frage dieser Karte "needs" (Kanten zu ihr), und prüft sie Themen? Dann gehen ihre Zeugnisse nur dorthin. */
const ownNeeds = (card: ImpliedCard, graph: PrerequisiteGraph): boolean =>
  (card.about ?? []).length > 0 && (graph.needs.get(card.entity ?? card.question) ?? []).length > 0;

/** Wo die Zeugnisse einer Karte beginnen (ihre Kanten nach unten gehen von hier aus). */
const startsOf = (card: ImpliedCard, graph: PrerequisiteGraph): string[] => (ownNeeds(card, graph) ? [card.entity ?? card.question] : cardEntities(card));

/** Die Themen einer Karte (für „gekonnt"): was sie prüft ("about"), sonst ihr Eintrag. */
export const impliedTopicsOf = (card: Pick<Card, 'question' | 'entity' | 'about'>): readonly string[] =>
  (card.about !== undefined && card.about.length > 0 ? card.about : [card.entity ?? card.question]);

/** Was eine Rechnung wiederverwendet (Felder in der Grösse des Graphen; `gen` und `hop` machen ein Löschen unnötig). */
interface Work {
  gen: number;
  hop: number;
  readonly best: Float64Array;
  readonly bestGen: Int32Array;
  readonly ownGen: Int32Array;
  readonly inNext: Int32Array;
  readonly touched: Int32Array;
  readonly cur: Int32Array;
  readonly next: Int32Array;
}

const workFor = (n: number): Work => ({
  gen: 0, hop: 0, best: new Float64Array(n), bestGen: new Int32Array(n), ownGen: new Int32Array(n), inNext: new Int32Array(n),
  touched: new Int32Array(n), cur: new Int32Array(n), next: new Int32Array(n)
});

/**
 * DER STÄRKSTE WEG von den Anfängen nach unten, Schritt für Schritt (Bellman-Ford nach Schritten: ein Knoten, dessen Anteil auf
 * einem längeren Weg mit grösseren Gewichten noch steigt, geht noch einmal weiter). Unter `MIN_SHARE` geht es nicht weiter. Am
 * Ende bekommt jeder erreichte Knoten (nicht die eigenen) `add(anteil)` dazu — je Anteil einmal gerechnet.
 */
function reach(starts: readonly number[], own: readonly number[], ix: Indexed, setup: ImpliedSetup, w: Work): Reached {
  w.gen += 1;
  const g = w.gen;
  const { upStart, upTo, upW } = ix;
  const { best, bestGen, ownGen, inNext, touched } = w;
  let cur = w.cur;
  let next = w.next;
  for (const o of own) ownGen[o] = g;
  const weight = setup.weight;
  const decay = setup.decay;
  const deeper = Math.max(weight, ix.maxW) * decay;
  let nTouched = 0;
  let nCur = 0;
  w.hop += 1;
  let hop = w.hop;
  for (const s of starts) {
    for (let k = upStart[s]; k < upStart[s + 1]; k += 1) {
      const p = upTo[k];
      const wk = upW[k];
      const f = wk === wk ? wk : weight;
      if (f < MIN_SHARE) continue;
      if (bestGen[p] !== g) { bestGen[p] = g; best[p] = f; touched[nTouched++] = p; } else if (f > best[p]) best[p] = f; else continue;
      if (inNext[p] !== hop) { inNext[p] = hop; cur[nCur++] = p; }
    }
  }
  while (nCur > 0) {
    w.hop += 1;
    hop = w.hop;
    let nNext = 0;
    for (let i = 0; i < nCur; i += 1) {
      const n = cur[i];
      const f = best[n];
      if (f * deeper < MIN_SHARE) continue;
      for (let k = upStart[n]; k < upStart[n + 1]; k += 1) {
        const p = upTo[k];
        const wk = upW[k];
        const h = f * (wk === wk ? wk : weight) * decay;
        if (h < MIN_SHARE) continue;
        if (bestGen[p] !== g) { bestGen[p] = g; best[p] = h; touched[nTouched++] = p; } else if (h > best[p]) best[p] = h; else continue;
        if (inNext[p] !== hop) { inNext[p] = hop; next[nNext++] = p; }
      }
    }
    const swap = cur; cur = next; next = swap;
    nCur = nNext;
  }
  let m = 0;
  for (let i = 0; i < nTouched; i += 1) if (ownGen[touched[i]] !== g) m += 1;
  const nodes = new Int32Array(m);
  const shares = new Float64Array(m);
  m = 0;
  for (let i = 0; i < nTouched; i += 1) { const n = touched[i]; if (ownGen[n] === g) continue; nodes[m] = n; shares[m] = best[n]; m += 1; }
  return { nodes, shares };
}

/** Was eine Quelle erreicht: Knoten und ihr Anteil (ohne die eigenen Themen). */
interface Reached {
  readonly nodes: Int32Array;
  readonly shares: Float64Array;
}

/**
 * GEMERKT JE GRAPH (und Gewicht, Abfall): was eine Quelle erreicht, hängt nur vom Graphen ab, nie von den Antworten — nach jeder Antwort
 * wird nur noch summiert. Höchstens `REACH_CAP` Einträge je Graph (darüber: jedes Mal neu gerechnet).
 */
const REACHED = new WeakMap<PrerequisiteGraph, Map<string, { size: number; readonly bySource: Map<string, Reached> }>>();
const REACH_CAP = 4_000_000;

/** Feste Zahl 0–1 aus einem Text (FNV-1a) — für die Stichprobe. */
export const spotRoll = (key: string, due: number): number => parseInt(hashOf(`${key}:${due}`), 16) / 4294967296;

/** Wurde die Karte schon einmal richtig beantwortet? (`CardState.right`; ein alter Zustand ohne es: zuletzt richtig.) */
const everRight = (st: CardState): boolean => st.right === true || gradeOf(st.q) === 'correct';

/**
 * DIE RECHNUNG: aus den Karten (je Schlüssel einmal), ihren Zuständen und dem Graphen der Voraussetzungen — was mitgewusst ist.
 * `state` gibt den Zustand einer Karte (fehlt er: nie beantwortet).
 */
export function impliedOf(cards: readonly ImpliedCard[], state: (key: string) => CardState | null | undefined, graph: PrerequisiteGraph, setup: ImpliedSetup, now: number): ImpliedResult {
  const ix = indexed(graph);
  const log = new Float64Array(ix.ids.length);
  const off = new Set<string>();
  /* Je Quelle (dieselben Anfänge, dieselben eigenen Themen): wie viele Karten mit p = 1, und die übrigen p. */
  const sources = new Map<string, { starts: number[]; own: number[]; full: number; parts: number[] }>();
  const seen = new Set<string>();
  const flags = groupFlags(cards);
  for (const card of cards) {
    const unit = card.group ?? card.key;
    if (seen.has(unit)) continue;
    seen.add(unit);
    const st = state(card.key);
    if (st === null || st === undefined) continue;
    if (gradeOf(st.q) === 'wrong') { for (const t of cardEntities(card)) off.add(t); continue; }
    if (card.evidence === false || (card.group !== undefined && flags.noEvidence.has(card.group)) || gradeOf(st.q) !== 'correct') continue;
    const k = knownessAt(st, now);
    if (!(k >= FORGOTTEN)) continue;
    const p = Math.min(1, k);
    const starts = startsOf(card, graph);
    const own = cardEntities(card);
    const key = `${starts.join('\u0001')}\u0002${[...own].sort().join('\u0001')}`;
    let src = sources.get(key);
    if (src === undefined) {
      src = {
        starts: starts.map((s) => ix.index.get(s)).filter((i): i is number => i !== undefined),
        own: own.map((s) => ix.index.get(s)).filter((i): i is number => i !== undefined),
        full: 0, parts: []
      };
      sources.set(key, src);
    }
    if (p >= 1) src.full += 1; else src.parts.push(p);
  }
  let byGraph = REACHED.get(graph);
  if (byGraph === undefined) { byGraph = new Map(); REACHED.set(graph, byGraph); }
  const shape = `${setup.weight}|${setup.decay}`;
  let memo = byGraph.get(shape);
  if (memo === undefined) { memo = { size: 0, bySource: new Map() }; byGraph.set(shape, memo); }
  let work: Work | null = null;
  /* Wenige verschiedene Anteile (ohne eigene Gewichte: einer je Schritt) — jeder einmal gerechnet. */
  const fs = new Float64Array(8);
  const adds = new Float64Array(8);
  for (const [key, src] of sources) {
    if (src.starts.length === 0) continue;
    let reached = memo.bySource.get(key);
    if (reached === undefined) {
      work ??= workFor(ix.ids.length);
      reached = reach(src.starts, src.own, ix, setup, work);
      if (memo.size + reached.nodes.length <= REACH_CAP) { memo.bySource.set(key, reached); memo.size += reached.nodes.length; }
    }
    const { full, parts } = src;
    let nf = 0;
    let last = -1;
    const { nodes, shares } = reached;
    for (let i = 0; i < nodes.length; i += 1) {
      const f = shares[i];
      let j = last >= 0 && fs[last] === f ? last : -1;
      for (let q = 0; j < 0 && q < nf; q += 1) if (fs[q] === f) j = q;
      if (j < 0) {
        if (nf >= 8) nf = 0;
        let add = full === 0 ? 0 : full * Math.log1p(-Math.min(1, f));
        for (const p of parts) add += Math.log1p(-f * p);
        j = nf;
        fs[j] = f;
        adds[j] = add;
        nf += 1;
      }
      last = j;
      log[nodes[i]] += adds[j];
    }
  }
  const topics = new Map<string, number>();
  for (let i = 0; i < log.length; i += 1) if (log[i] < 0) topics.set(ix.ids[i], 1 - Math.exp(log[i]));
  /* Die Karten, die jetzt als gekonnt gelten (und die Stichproben darunter). */
  const verdicts = new Map<string, ImpliedVerdict>();
  const seen2 = new Set<string>();
  for (const card of cards) {
    if (seen2.has(card.key)) continue;
    seen2.add(card.key);
    if (card.alwaysAsk === true || (card.group !== undefined && flags.alwaysAsk.has(card.group))) continue;
    const st = state(card.key);
    if (st === null || st === undefined || !everRight(st) || gradeOf(st.q) === 'wrong') continue;
    const ok = impliedTopicsOf(card).every((t) => !off.has(t) && (topics.get(t) ?? 0) >= setup.threshold - 1e-9);
    if (!ok) continue;
    verdicts.set(card.key, setup.spotCheck > 0 && spotRoll(card.group ?? card.key, st.at + st.interval) < setup.spotCheck ? 'spot' : 'skip');
  }
  return { setup, topics, off, cards: verdicts };
}

/* -- Nachprüfen nach einem Fehler oben -------------------------------------------------------------------------- */

/**
 * 2026-12-26 (owner) — WHAT A QUESTION ITSELF NAMES as its base: the entries of its "needs" (topics that come first) and of its
 * "covers" (easier questions it contains). Links into another base ("@@…") are only offers to read on, never a base. The
 * prerequisites of the question's topics do not count here: a question that names nothing brings no extra question.
 */
export const namedBasics = (data: Readonly<Record<string, unknown>> | null | undefined): string[] =>
  [...new Set([...refList(data?.needs), ...refList(data?.covers)].map((x) => x.trim()).filter((x) => x !== '' && !x.startsWith('@@')))];

/**
 * THE EXTRA QUESTION after a wrong answer to `card`: one card of what the question itself names (`named`, `namedBasics`) — first
 * the least known of those already answered (a tie: the one due first), else one never asked. `metOnly` (a repetition): only
 * something the learner has already answered. `null`: none.
 */
export function checkCardFor<C extends ImpliedCard>(card: ImpliedCard, named: readonly string[], all: readonly C[], state: (key: string) => CardState | null | undefined, now: number, opts: { readonly skip?: (key: string) => boolean; readonly metOnly?: boolean } = {}): C | null {
  const own = new Set(cardEntities(card));
  const basics = new Set(named.filter((x) => !own.has(x)));
  if (basics.size === 0) return null;
  let best: { c: C; k: number; due: number } | null = null;
  let fresh: C | null = null;
  for (const c of all) {
    if (c.key === card.key || opts.skip?.(c.key) === true || !cardEntities(c).some((t) => basics.has(t))) continue;
    const st = state(c.key);
    if (st === null || st === undefined) { if (fresh === null) fresh = c; continue; }
    const k = knownessAt(st, now);
    const due = st.at + st.interval;
    if (best === null || k < best.k - 1e-12 || (Math.abs(k - best.k) <= 1e-12 && due < best.due)) best = { c, k, due };
  }
  return best?.c ?? (opts.metOnly === true ? null : fresh);
}
