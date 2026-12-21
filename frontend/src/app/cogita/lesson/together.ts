/**
 * 2026-12-21 (Eigentümer: „die Klasse macht eine Geschichte zusammen") — WIE DIE GESCHICHTE EINER STUNDE WEITERGEHT, rein gerechnet
 * (geprüft in `scripts/app-lesson-together-check.mjs`; gespielt von `LessonHost.tsx`).
 * <code>
 *   Klasse   sieht die Folien, ohne „Weiter" und „Zurück"; an einer Frage oder Wahl antwortet jede und jeder auf dem eigenen Gerät
 *   seconds  so lange hat die Klasse (0: ohne Uhr — der Leiter schliesst); haben alle geantwortet, schliesst es früher
 *   Antwort  die meisten Stimmen; Gleichstand oder keine Stimme → das Los. Das Los ist aus Sitzung und Frage gerechnet (`pickOf`):
 *            jedes Gerät des Leiters zieht dasselbe
 *   auto     geht von selbst weiter: nach einer Folie (`slide` s, 0: so lange, wie das Lesen dauert; spricht der Erzähler: wenn er fertig
 *            ist), nach der gezeigten Antwort (`answer` s). Sonst geht nur der Leiter weiter
 * </code>
 */

import type { Card } from '../cardBasics';
import type { PublicEntity } from '../publish';
import type { LessonStep } from './lessonStep';

export interface Together {
  readonly seconds: number;
  readonly auto: boolean;
  readonly slide: number;
  readonly answer: number;
}

/** Eine neue Stunde: 50 Sekunden je Frage, weiter geht der Leiter. */
export const NEW_TOGETHER: Together = { seconds: 50, auto: false, slide: 0, answer: 8 };

/** Die Grenzen der Einstellungen (Sekunden). */
export const TOGETHER_LIMITS = { seconds: [5, 600], slide: [3, 600], answer: [2, 120] } as const;

const within = (v: unknown, [low, high]: readonly [number, number], fallback: number, zero: boolean): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  if (v <= 0) return zero ? 0 : fallback;
  return Math.min(high, Math.max(low, Math.round(v)));
};

/** Aus der Einstellung einer Stunde — `undefined`: eine Stunde von früher (alles wie bisher, von Hand). */
export function readTogether(raw: unknown): Together | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  return {
    seconds: within(o.seconds, TOGETHER_LIMITS.seconds, 0, true),
    auto: o.auto === true,
    slide: within(o.slide, TOGETHER_LIMITS.slide, 0, true),
    answer: within(o.answer, TOGETHER_LIMITS.answer, NEW_TOGETHER.answer, false)
  };
}

/* -- Das Los -------------------------------------------------------------------------------------------------------------------- */

/** Eine Zahl 0 … n−1 aus einem Satz (FNV-1a mit Nachmischen) — überall dieselbe. */
export function pickOf(seed: string, n: number): number {
  if (n <= 1) return 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) { h ^= seed.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) % n;
}

/** Eine Antwort durch das Los: eine der Möglichkeiten; wo es keine gibt (getippt, geordnet …): keine Antwort (`null`, zählt als falsch). */
export function drawnAnswer(card: Card, seed: string): unknown {
  const a = card.answer;
  if (a.form === 'one') return pickOf(seed, a.options.length);
  if (a.form === 'many') return [pickOf(seed, a.options.length)];
  if (a.form === 'truefalse') return pickOf(seed, 2) === 0;
  return null;
}

/* -- Wann es weitergeht ---------------------------------------------------------------------------------------------------------- */

const WORDS_PER_SECOND = 2.3;
/** So lange braucht eine Klasse für einen Text (Sekunden, 6 … 120). */
export function readingSeconds(texts: readonly string[]): number {
  const words = texts.join(' ').split(/\s+/).filter((w) => w !== '').length;
  return Math.min(120, Math.max(6, Math.round(4 + words / WORDS_PER_SECOND)));
}
export const slideTexts = (title: string | null, entity: PublicEntity | null): string[] => [title ?? '', ...(entity === null ? [] : entity.fields.map((f) => f.text))];

/** Die Abstimmung, wie sie für das Weitergehen zählt. */
export interface VoteNow {
  readonly index: number;
  readonly step: string;
  readonly kind: 'question' | 'choice' | 'chapters';
  readonly closed: boolean;
  readonly closesAt: number | null;
}

/** In wie vielen Millisekunden sich die Abstimmung von selbst schliesst: nach der Uhr (+ ½ s für Antworten unterwegs), oder gleich, wenn alle geantwortet haben. `null`: gar nicht. */
export function closesIn(together: Together | undefined, vote: VoteNow | null, now: number, voted: number, joined: number): number | null {
  if (together === undefined || vote === null || vote.closed || (vote.closesAt === null && !together.auto)) return null;
  if (joined > 0 && voted >= joined) return 1000;
  return vote.closesAt === null ? null : Math.max(0, vote.closesAt + 500 - now);
}

export type AutoMove =
  | { readonly key: string; readonly after: number; readonly do: 'next' }
  | { readonly key: string; readonly after: number; readonly do: 'exit'; readonly exit: string }
  | { readonly key: string; readonly after: number; readonly do: 'take' }
  | { readonly key: string; readonly after: number; readonly do: 'part' };

/**
 * WAS VON SELBST ALS NÄCHSTES GESCHIEHT und nach wie vielen Sekunden — `null`: nichts (von Hand, eine offene Abstimmung, der Erzähler
 * spricht, die Geschichte ist zu Ende). `moreParts`: es folgt noch eine Geschichte.
 */
export function autoMove(together: Together | undefined, step: LessonStep | null, vote: VoteNow | null, narrated: boolean, moreParts: boolean): AutoMove | null {
  if (together === undefined || !together.auto || step === null) return null;
  if (step.kind === 'end') return moreParts ? { key: `end:${step.flow}`, after: together.answer, do: 'part' } : null;
  const at = `${step.flow}:${step.step}`;
  const here = vote !== null && vote.step === step.step;
  if (step.kind === 'question') return here && vote.closed ? { key: `${at}:v${vote.index}`, after: together.answer, do: 'take' } : null;
  if (step.kind === 'choice' || step.kind === 'chapters') {
    const open = step.options.filter((o) => o.open);
    if (open.length >= 2) return here && vote.closed ? { key: `${at}:v${vote.index}`, after: Math.min(together.answer, 5), do: 'take' } : null;
    return open.length === 1 ? { key: `${at}:o`, after: 3, do: 'exit', exit: open[0]!.exit } : { key: `${at}:n`, after: 3, do: 'next' };
  }
  if (narrated) return null;
  const texts = step.kind === 'show' ? slideTexts(step.title, step.entity) : [];
  return { key: at, after: together.slide > 0 ? together.slide : readingSeconds(texts), do: 'next' };
}
