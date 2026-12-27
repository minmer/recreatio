/**
 * Was jede Karte trägt (COGITA.md §5, §7): die Stücke auf den Leitungen (`Item`), Zufall mit Samen, Frage und Antwort, die Kennung — und das Zerlegen eines Zitats in Fragmente.
 */

import type { PointExpected, TextRule } from './check';
import type { InteractiveSpec } from './interactive';
import type { ReadingSpec } from './reading/readingSpec';
import type { DatePrecision, Entity, Lookup, MediaRef, ValueState } from './schema';
import { isObject } from '../core/jsonKit';
import type { MapSpec } from '../ui/geo/mapSpec';
import type { BoundMember, BoundScope } from './layers/layers';

/* -- Was auf den Leitungen fliesst ------------------------------------------------- */

export interface Item {
  readonly text: string;
  /** Der Wert mit seinem Typ: Zahl, Datum, ja/nein, Ort … */
  readonly value?: unknown;
  /** Wofür das Stück steht, wenn es ein Eintrag ist. */
  readonly entity?: string;
  readonly media?: MediaRef;
  readonly state?: ValueState;
}

export interface TemplateContext {
  readonly look: Lookup;
  /** Der Eintrag, für den die Karte entsteht. */
  readonly entity: Entity;
  /** Die Einträge einer Art — woraus Dystraktoren kommen. */
  readonly pool: (kind: string) => readonly Entity[];
  /** Die aktuelle Sammlung: Dystraktoren „nur aus ihr" [D15]. */
  readonly scope?: ReadonlySet<string>;
  /** Der Same des Zufalls — je Versuch ein anderer, damit Wahlmöglichkeiten neu gemischt werden. */
  readonly seed: string;
  /** Pyodide im Browser [D10]; fehlt er, scheitert nur der Python-Baustein. */
  readonly python?: (code: string, args: readonly unknown[]) => Promise<unknown>;
  /** Der Wert der Schleife „dla każdej wartości" in diesem Lauf. */
  readonly variant?: string;
  /** 2026-11-03 — eine Art aus dem, was dasteht (Kennung, `@bleibender/name`, Name) — für den Generator (`generate`). */
  readonly kindOf?: (ref: string) => string | undefined;
}

/* -- Zufall mit Samen -------------------------------------------------------------- */

/** FNV-1a, 32 Bit — für Samen und Fingerabdrücke, nicht für Geheimnisse. */
export function hashOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** mulberry32 — dieselbe Folge für denselben Samen. */
export function rngOf(seed: string): () => number {
  let a = parseInt(hashOf(seed), 16) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 2026-10-31 — GEMISCHT, ABER NIE WIE GESPEICHERT: Reihenfolgen und Paare stehen richtig im Speicher (oft nach der Zeit);
 * zeigte die Karte sie so, wäre Ordnen nur Abschreiben. Ab zwei Stücken ist das Gezeigte nie die gespeicherte Folge
 * (ausser alle Stücke sind gleich).
 */
export function shuffleAway<T>(list: readonly T[], rng: () => number, same: (a: T, b: T) => boolean = (a, b) => a === b): T[] {
  let out = shuffle(list, rng);
  const unchanged = () => out.every((x, i) => same(x, list[i]));
  /*
   * 2026-12-04 — NEU GEZOGEN, NICHT VERSCHOBEN: früher rückte die gespeicherte Folge um eins weiter, so landete die erste
   * öfter am Ende (bei drei Stücken in der Hälfte der Fälle). Neu ziehen ist gleichmässig über alle anderen Folgen;
   * das Verschieben bleibt nur für Listen aus lauter gleichen Stücken.
   */
  for (let tries = 0; out.length >= 2 && unchanged() && tries < 24; tries += 1) out = shuffle(list, rng);
  if (out.length >= 2 && unchanged()) {
    out.push(out.shift()!);
    if (unchanged()) [out[0], out[1]] = [out[1], out[0]];
  }
  return out;
}

/**
 * 2026-12-04 — DIE MÖGLICHKEITEN EINER WAHL, GLEICHMÄSSIG GEMISCHT (Stelle beim Zeigen → Stelle in der Karte). Nicht
 * `shuffleAway`: „nie die Folge der Karte" verriet die Antwort — dieselbe Karte wieder gezeigt (fester Same: Seite,
 * Präsentation, Ablauf), stand die richtige bei zwei Möglichkeiten IMMER an der anderen Stelle, bei drei in der Hälfte
 * der Fälle an einer. Die Karte selbst ist schon gemischt (`questionCard`), die Folge des Autors kommt so nicht durch.
 * Gemessen in `scripts/app-shuffle-check.mjs`.
 */
export const shownOrder = (n: number): number[] => shuffle(Array.from({ length: n }, (_, i) => i), Math.random);

/**
 * 2026-11-22 (Eigentümer: „immer die Reihenfolge der Antworten mischen") — DIE REIHENFOLGE AUF EINEM GETEILTEN BILDSCHIRM
 * (Beamer einer Lektion, Live-Sitzung): die Möglichkeiten einer Wahl gemischt, aber je Karte fest (dieselbe Frage in
 * Runde 2 steht gleich da, Balken und Liste stimmen überein). Stelle auf dem Bildschirm → Stelle in der Karte. Die
 * Lernenden mischen auf ihrem Gerät je Zeigen neu (`CardFace`). 2026-12-04: gleichmässig (`shownOrder`).
 */
const screenOrders = new Map<string, number[]>();
export function screenOrder(card: Card): number[] {
  const a = card.answer;
  const n = a.form === 'one' || a.form === 'many' ? a.options.length : 0;
  const key = `${card.key}|${card.fingerprint}|${n}`;
  let order = screenOrders.get(key);
  if (order === undefined) {
    if (screenOrders.size > 500) screenOrders.clear();
    order = shownOrder(n);
    screenOrders.set(key, order);
  }
  return order;
}

/**
 * Eine Liste je Möglichkeit (Texte, Balken) in der Reihenfolge des Bildschirms — anders lange Listen bleiben, wie sie sind.
 * 2026-12-26 — bei „kilka z kilku" darf nach den Möglichkeiten noch eines stehen („nichts davon"): es bleibt am Ende.
 */
export function inScreenOrder<T>(card: Card, list: readonly T[]): T[] {
  const order = screenOrder(card);
  const more = card.answer.form === 'many' ? list.length - order.length : 0;
  return order.length === list.length || more === 1 ? [...order.map((i) => list[i]!), ...list.slice(order.length)] : list.slice();
}

/**
 * 2026-10-31 — PAARE ZUM VERBINDEN: beide Spalten unabhängig gemischt (die linke nie in der gespeicherten Folge, die
 * rechte nie gerade gegenüber ihrer Partnerin); `pairs` nennt je Paar die Stelle links und rechts.
 */
export function shuffledPairs(pairs: readonly { readonly left: string; readonly right: string }[], rng: () => number): { left: string[]; right: string[]; pairs: [number, number][] } {
  const ids = pairs.map((_p, i) => i);
  const lo = shuffleAway(ids, rng);
  const ro = shuffleAway(lo, rng);
  return {
    left: lo.map((i) => pairs[i].left),
    right: ro.map((i) => pairs[i].right),
    pairs: lo.map((p, at): [number, number] => [at, ro.indexOf(p)])
  };
}

/** Stabil serialisiert: gleiche Daten, gleicher Text, gleich in welcher Reihenfolge die Schlüssel kamen. */
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/* -- Die Karte --------------------------------------------------------------------- */

export interface PromptPart {
  /** Die Frage in Worten — für Listen, Suche und Titel (eine Grafik steht hier als ihre Beschreibung). */
  readonly text: string;
  /**
   * 2026-12-10 — die Frage, wie sie geschrieben ist, wenn sie Grafiken oder Tabellen hat (`richBlocks`): so zeichnet sie die
   * Karte, die man beantwortet (wie eine Folie). Fehlt sie, zeichnet die Karte `text`.
   */
  readonly markup?: string;
  readonly media?: MediaRef;
}

/**
 * 2026-11-01 — EINE LÜCKE in einem Text mit mehreren: was hineingehört (das Wort aus `[[…]]`) und, mit `choices`, die
 * falschen Möglichkeiten — dann wird gewählt (das richtige kommt dazu, gemischt), sonst getippt.
 */
export interface GapSlot {
  readonly accepted: readonly string[];
  readonly choices?: readonly string[];
}

/** 2026-11-01 — ein sichtbares Beispiel einer Frage in Code: `transform(input)` soll `output` geben. */
export interface CodeTest {
  readonly input: unknown;
  readonly output: unknown;
  readonly note?: string;
}

export type AnswerSpec =
  | { readonly form: 'text'; readonly accepted: readonly string[]; readonly rule: TextRule }
  /*
   * 2026-11-01 — mehrere Lücken (oder Lücken zum Wählen): `pieces` ist der Text zwischen den Lücken (eins mehr als
   * `gaps`), jede Lücke für sich geprüft; die Antwort ist eine Liste, ein Text je Lücke. Ohne `gaps` wie bisher: ein Feld.
   */
  | { readonly form: 'gap'; readonly shown: string; readonly accepted: readonly string[]; readonly rule: TextRule; readonly pieces?: readonly string[]; readonly gaps?: readonly GapSlot[] }
  /*
   * 2026-11-01 — AUS KACHELN BAUEN (Lemma): die Kacheln der richtigen Antwort in ihrer Folge, falsche dazu, andere
   * richtige Folgen; die Vorschau setzt das Gebaute als Wzór (`math`) oder als Text, `join` steht zwischen den Kacheln.
   */
  | { readonly form: 'build'; readonly items: readonly string[]; readonly extra: readonly string[]; readonly alternatives: readonly (readonly string[])[]; readonly preview: 'math' | 'text'; readonly join: string }
  | { readonly form: 'number'; readonly values: readonly number[]; readonly tolerance: number; readonly relative: boolean; readonly unit: string; readonly quantity?: string; readonly sigFigs?: readonly [number, number] }
  | { readonly form: 'date'; readonly values: readonly string[]; readonly precision: DatePrecision; readonly tolerance: number }
  | { readonly form: 'one'; readonly options: readonly string[]; readonly correct: number }
  /* 2026-11-01 — `set`: wessen Sätze es sind (die Frage, oder ein gemeinsamer Satz `share`) — jeder Satz ein Fakt. */
  | { readonly form: 'many'; readonly options: readonly string[]; readonly correct: readonly number[]; readonly set?: string }
  | { readonly form: 'truefalse'; readonly value: boolean }
  /* 2026-11-01 — `preview`: das Gelegte darüber als Wzór (`math`) oder Text, `join` zwischen den Stücken. */
  | { readonly form: 'order'; readonly items: readonly string[]; readonly shown: readonly string[]; readonly preview?: 'math' | 'text'; readonly join?: string }
  /* 2026-10-27 — `heads`: was über den beiden Spalten steht („Rok” — „Wydarzenie”). */
  /* 2026-11-01 — `set`: wessen Paare es sind (die Frage, oder ein gemeinsamer Satz `share`) — jedes Paar ein Fakt. */
  | { readonly form: 'match'; readonly left: readonly string[]; readonly right: readonly string[]; readonly pairs: readonly (readonly [number, number])[]; readonly heads?: readonly [string, string]; readonly set?: string }
  | { readonly form: 'flash'; readonly back: readonly string[] }
  /* 2026-11-01 — `tests`: sichtbare Beispiele, vor den verdeckten Fällen aus `create_input`/`reference` geprüft. */
  | { readonly form: 'code'; readonly task: string; readonly starter: string; readonly createInput: string; readonly reference: string; readonly cases: number; readonly tests?: readonly CodeTest[] }
  | { readonly form: 'point'; readonly on: 'map' | 'image'; readonly target: PointExpected }
  /* 2026-10-17 — ein Bild zum Anfassen (interactive.ts): die Antwort sind die eingestellten Werte. */
  | InteractiveSpec
  /* 2026-11-22 (Homer-Einheit) — Lektüre mit Aufgaben: Zeilen wählen, zuordnen, ein Mittel finden (`reading/readingSpec.ts`). */
  | ReadingSpec;

export interface Card {
  /** Die Frage: eine von Hand geschriebene, oder `vorlage:eintrag[:wert]`. */
  readonly question: string;
  readonly direction: string;
  /** Unter diesem Schlüssel liegen Antworten und Kenntnis. */
  readonly key: string;
  readonly entity?: string;
  readonly template?: string;
  readonly prompt: readonly PromptPart[];
  readonly answer: AnswerSpec;
  /** Was nach der Antwort zur Erklärung erscheint — Wissen, Einträge [D14]. */
  readonly explain: readonly string[];
  /** 2026-11-05 (Prompt 23, C3) — eine Kernfrage ihrer Themen (`"core": true`): „Sprawdź, co wiesz" fragt sie, das Zeichen „kluczowe". */
  readonly core?: true;
  /** 2026-12-04 (Mitgewusst, `implied.ts`) — `"evidence": false`: diese Frage ist nie ein Zeugnis für ihre Grundlagen. */
  readonly evidence?: false;
  /** 2026-12-04 (Mitgewusst) — `"alwaysAsk": true`: nie als mitgewusst übersprungen (als selbst gekonnt schon, wie bisher). */
  readonly alwaysAsk?: true;
  /**
   * 2026-12-06 (Fassungen, `variants.ts`) — die Gruppe der Fassungen (`"group": "<name>"` einer Frage, als `group:<name>`): Fragen
   * derselben Gruppe prüfen dasselbe — ihre Kenntnis ist die der Gruppe, gezählt wird die Gruppe einmal. Fehlt es: keine.
   */
  readonly group?: string;
  /**
   * 2026-12-07 — wie lange die Frage im Vergleich zu anderen braucht (`"time"` einer Frage, `rules.ts` `readFactor`, 0,2…10): in Zawody
   * wachsen ihre Uhren und das Fenster des Schnelligkeitsbonus mit diesem Faktor (`timedRules`). Fehlt es: 1.
   */
  readonly time?: number;
  /**
   * 2026-12-21 — how hard the question is (`"difficulty"` of a question, `rules.ts` `readFactor`, 0.2…10): together with `time` it says how many
   * points a right answer is worth (`questionWeight`). Left out: 1. Knowledge and the map do not count it.
   */
  readonly difficulty?: number;
  /** 2026-12-27 — estimate, in the head, or with the calculator (`"mode"` of a question, `calc/calcRule.ts`): a quiet label beside the answer. Left out: none. */
  readonly mode?: 'estimate' | 'mental' | 'calculator';
  /**
   * 2026-12-06 (`ui/geo/mapSpec.ts`) — die Karte der Frage ("map"): bei „Pokaż na mapie" das Antwortfeld (Blick, Bereich, Zoom, Ebenen), bei
   * jeder anderen Form unter der Frage gezeigt („Co to za miejsce?"). Fehlt es: keine (bei „Pokaż na mapie" Polen ohne Namen).
   */
  readonly map?: MapSpec;
  /**
   * 2026-12-10 (`questionDrawing.ts`) — the picture of the question ("drawing" on any form but `interactive`) as JSON text, the drawn
   * values filled in: drawn above the prompt, full screen on request, never graded.
   */
  readonly drawing?: string;
  /** 2026-12-10 — a picture per option (`one`/`many`, "optionDrawings"), in the order of `answer.options` — '' where none. */
  readonly optionDrawings?: readonly string[];
  /** Fingerabdruck dessen, was als richtig gilt [D7]. */
  readonly fingerprint: string;
  /** Fragt jedes Mal anderes (Zufall); der Fingerabdruck ist dann der der Vorlage. */
  readonly varies: boolean;
  /** Karten, die vorher sitzen müssen — die Teile eines Zitats vor dem Ganzen. */
  readonly requires: readonly string[];
  /**
   * 2026-10-27 — WAS DIE KARTE AUSSERDEM PRÜFT: die Einträge, über die ein Pytanie ist („O czym”).
   * Ihre Kenntnis zählt dort mit, und die Karte wartet auf das, was dort zuerst zu können ist
   * (`prerequisites.ts`). Eine Karte aus einer Vorlage prüft ihren Eintrag (`entity`).
   */
  readonly about?: readonly string[];
  /** 2026-10-27 — was diese Karte fragt, kurz, für Listen (die Karte eines Paars: „1410 — Grunwald”). */
  readonly label?: string;
  /**
   * 2026-10-30 — WOFÜR DIE KARTE ZEUGNIS GIBT, und wie stark: die Einträge, deren Kenntnis sie mitbestimmt, mit dem
   * Gewicht, das ihre Vorlage im Schema erklärt („Co sprawdza ta karta", `Template.tests`). Fehlt es: ihr Eintrag
   * und, bei einem Pytanie, was es prüft („O czym") — je mit 1 (`knowing.ts`, `cardTests`).
   */
  readonly tests?: readonly CardTest[];
  /**
   * 2026-11-01 — WAS DIE KARTE FRAGT, als Fakten (`<eintrag>#<facette>`): Karten, die denselben Fakt fragen, teilen jede
   * Antwort (`answerEvidence`). Von selbst: jedes Paar einer Liste „Połącz w pary" ist ein Fakt; eine Vorlage sagt es
   * mit `asks` („to samo pyta też…" — zwei Richtungen, zwei Vorlagen über dasselbe Feld). Fehlt es: nur die Karte selbst.
   */
  readonly facts?: readonly string[];
  /**
   * 2026-11-01 — PODPOWIEDZI vor der Antwort (Zapis, von sanft bis konkret): jede aufgedeckte senkt, was diese Antwort
   * höchstens zählt, um ein Viertel (`HINT_COST`).
   */
  readonly hints?: readonly string[];
  /** 2026-11-01 — DAS WYJAŚNIENIE nach der Antwort (Zapis, mit Wzory und Quellen), aufgeklappt vor den Einträgen. */
  readonly explanation?: string;
  /** 2026-11-01 — ein Satz je Möglichkeit (`one`, `many`), in der Folge von `answer.options` — '' wo keiner ist. */
  readonly feedback?: readonly string[];
  /**
   * 2026-11-01 — die für diesen Versuch gezogenen Werte einer Frage mit `params` — sie gehen mit der Antwort.
   * 2026-11-03 — auch die eines Szablon mit Zufall (`generate`, `random`); Einträge als `@kennung`, kurze Listen.
   */
  readonly params?: Readonly<Record<string, ParamValue>>;
  /** 2026-11-03 — der Same dieser Fassung: mit ihm entsteht genau dieselbe Aufgabe wieder (`questionCards`, `cardsOf`). */
  readonly seed?: string;
  /**
   * 2026-12-11 (Schichten, `layers/layers.ts`) — der Kontext einer gebundenen Frage ("scope": narrative | worksheet | class); fehlt es: eine
   * Frage der Basis. Gebundene Karten stehen nie in `lib.cards()` — nur `lib.contextCards(owner)` gibt sie ihrem Besitzer.
   */
  readonly scope?: BoundScope;
  /** 2026-12-11 — der Besitzer einer gebundenen Frage: die Kennung des Odcinek, Arkusz oder der Zajęcia ("owner"). */
  readonly owner?: string;
  /**
   * 2026-12-11 — an jeder Basisfassung einer Gruppe: die gebundenen Fassungen derselben Gruppe (Schlüssel, Fingerabdruck). `variants.ts`
   * zählt ihre Antworten zur Gruppe (`groupIndex`, `fpOf`) — so wirkt eine Antwort im Kontext auf die Gruppe, ohne dass die Karte je gewählt wird.
   */
  readonly bound?: readonly BoundMember[];
}

/** 2026-11-03 — ein gezogener Wert, wie ihn Karte und Antwort tragen: Zahl, Text, Eintrag (`@kennung`), kurze Liste. */
export type ParamValue = number | string | readonly (number | string)[];

/** 2026-11-01 — wie viel jede aufgedeckte Podpowiedź vom Höchsten einer Antwort nimmt. */
export const HINT_COST = 0.25;

/** Ein Eintrag, den eine Karte prüft, und wie stark (eine genaue Frage zählt mehr als eine allgemeine). */
export interface CardTest {
  readonly id: string;
  readonly weight: number;
}

export const cardKey = (question: string, direction: string): string => (direction === '' ? question : `${question}|${direction}`);

/* -- Bausteine --------------------------------------------------------------------- */

export const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

/** Ein Text, höchstens `n` Zeichen lang — gekürzt mit „…" am Ende. */
export const clip = (text: string, n: number): string => (text.length <= n ? text : `${text.slice(0, n - 1)}…`); // i18n-ignore

export const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** 2026-11-01 — gezogene Werte, wie sie mit einer Antwort gehen: höchstens 24 Namen, Zahlen und Texte bis 80 Zeichen. */
export function readParams(raw: unknown): Record<string, ParamValue> | undefined {
  if (!isObject(raw)) return undefined;
  const out: Record<string, ParamValue> = {};
  for (const [k, v] of Object.entries(raw).slice(0, 24)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'string') out[k] = v.length <= 80 ? v : `${v.slice(0, 79)}…`;
    /* 2026-11-03 — eine kurze Liste (gezogene Einträge, Wörter, Zahlen). */
    else if (Array.isArray(v)) {
      out[k] = v.slice(0, 12).flatMap((x): (number | string)[] => (typeof x === 'number' && Number.isFinite(x) ? [x] : typeof x === 'string' ? [x.length <= 40 ? x : `${x.slice(0, 39)}…`] : []));
    }
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

/** 2026-11-03 — der Same einer Fassung, wie ihn Karte und Antwort tragen (höchstens 120 Zeichen). */
export const readSeed = (raw: unknown): string | undefined => (typeof raw === 'string' && raw !== '' ? raw.slice(0, 120) : undefined);

export const lines = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x).trim()).filter((x) => x !== '') : typeof v === 'string' ? v.split('\n').map((x) => x.trim()).filter((x) => x !== '') : []);

/* -- Die Teile eines Zitats (der Baum des Altbestands, features/revision/quote.ts) --- */

export interface Fragment {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly depth: number;
  /** Die beiden Hälften, falls das Stück geteilt wurde — sie sitzen zuerst. */
  readonly parts: readonly string[];
}

const isSpace = (c: string) => /\s/.test(c);

const isWord = (c: string) => /[\p{L}\p{N}]/u.test(c);

function boundary(text: string, at: number): number {
  const left = at > 0 ? text[at - 1] : '';
  const right = at < text.length ? text[at] : '';
  if (left === '' || right === '') return 0;
  if (isSpace(left) || isSpace(right)) return 3;
  if (isWord(left) !== isWord(right)) return 2;
  return !isWord(left) && !isWord(right) ? 1 : 0;
}

function splitAt(text: string, start: number, end: number, min: number): number | null {
  const lo = start + min;
  const hi = end - min;
  if (end - start <= min * 2 || hi <= lo) return null;
  const target = Math.floor((start + end) / 2);
  for (const need of [3, 2, 1]) {
    for (let off = 0; off <= Math.max(target - lo, hi - target); off += 1) {
      for (const at of [target - off, target + off]) {
        if (at < lo || at > hi || boundary(text, at) < need) continue;
        const l = text[at - 1] ?? '';
        const r = text[at] ?? '';
        if (l === '' || r === '' || isWord(l) !== isWord(r)) return at;
      }
    }
  }
  return null;
}

/**
 * Ein Zitat als Baum: halbiert an Wortgrenzen, bis die Stücke kurz genug sind
 * (7–13 Zeichen wie im Altbestand). Gefragt wird von unten: erst die kleinen
 * Stücke, dann das, was sie zusammen ergeben.
 */
export function fragmentTree(text: string, min = 7, max = 13): Fragment[] {
  const lo = Math.max(1, min);
  const hi = Math.max(lo, max);
  const out: Fragment[] = [];
  const build = (start: number, end: number, depth: number, id: string): void => {
    const at = end - start > hi ? splitAt(text, start, end, lo) : null;
    const parts = at === null || at <= start || at >= end ? [] : [`${id}0`, `${id}1`];
    out.push({ id, start, end, text: text.slice(start, end), depth, parts });
    if (parts.length === 2) {
      build(start, at!, depth + 1, parts[0]);
      build(at!, end, depth + 1, parts[1]);
    }
  };
  if (text.trim() !== '') build(0, text.length, 0, 'f');
  return out.sort((a, b) => b.depth - a.depth || a.start - b.start);
}
