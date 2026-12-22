/**
 * 2026-12-21 — DIE VORBEREITETE SITZUNG (Seitenbaustein `cogita-play`, `pages/parts/play.tsx`), rein und ohne Bildschirm: welche
 * Fragen (`poolOf`, `deckOf`), nach welchen Regeln (`rulesFor…`), was der Besucher ändern darf (`pickOf`).
 *
 * <code>
 *   Regeln     die des Besitzers (`rules`, wie bei den Zawody), sonst PLAY_RULES; `seconds` und `penalty` sind die Kurzform für die
 *              zwei häufigsten Zahlen und gehen vor
 *   Fragen     gewählte Türme und einzeln gewählte zusammen (`playTowers.ts`), sonst die einer Powtórka, sonst alle der Baza — nur, was
 *              der Computer beurteilt; von Fassungen derselben Frage (`group`) höchstens eine; aus mehreren Türmen gleich viele
 *   allein     dieselben Regeln ohne das, was nur gegen andere Sinn hat (zuerst zu sein)
 * </code>
 */

import type { PlayConfig } from '../../pages/parts/play';
import type { Card } from '../cardBasics';
import { contestable, MAX_QUESTIONS } from '../contest/contestModel';
import { planFor } from '../RevisionRun';
import { DEFAULT_RULES, NEW_RULES, questionRules, readRules, type LiveRules } from '../rules';
import type { CogitaLibrary } from '../store';

/** Womit ein neuer Baustein beginnt: 30 Sekunden je Frage, die nächste kommt von selbst, was falsch ist, kostet. */
export const PLAY_RULES: LiveRules = readRules({
  ...DEFAULT_RULES, firstAnswerAction: 'none', roundTimer: { enabled: true, seconds: 30, onExpire: 'reveal' },
  nextQuestion: { mode: 'timer', seconds: 10 }, bonusTimer: { enabled: true, seconds: 30, startMode: 'round_start' }, scoring: NEW_RULES.scoring
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Die Regeln des Bausteins — auch halb geschriebene (JSON von Hand): was fehlt, kommt aus PLAY_RULES. */
export function playRules(config: Pick<PlayConfig, 'rules' | 'seconds' | 'penalty'>): LiveRules {
  let own: Record<string, unknown> = {};
  try { const parsed = JSON.parse(config.rules || '{}') as unknown; if (isObject(parsed)) own = parsed; } catch { /* unlesbar: die Vorgabe */ }
  const merged: Record<string, unknown> = { ...PLAY_RULES };
  for (const [key, value] of Object.entries(own)) merged[key] = isObject(value) && isObject(merged[key]) ? { ...(merged[key] as object), ...value } : value;
  let rules = readRules(merged);
  /* A speed window written in the rules stays as written; the usual one goes with the seconds. */
  if (config.seconds !== null) rules = withSeconds(rules, config.seconds, isObject(own.bonusTimer) && own.bonusTimer.seconds !== undefined);
  if (config.penalty !== null) rules = readRules({ ...rules, scoring: { ...rules.scoring, wrongAnswerPenalty: config.penalty } });
  return rules;
}

/**
 * Sekunden je Frage — 0: ohne Uhr. 2026-12-21 — das Fenster des Schnelligkeitsbonus geht mit (im selben Verhältnis), wenn es mit der Frage
 * beginnt: sonst brächte bei 12 s je Frage noch die letzte Sekunde einen Bonus, und bei 90 s wäre er nach einem Drittel vorbei.
 */
export function withSeconds(rules: LiveRules, seconds: number, keepWindow = false): LiveRules {
  if (seconds <= 0) return readRules({ ...rules, roundTimer: { ...rules.roundTimer, enabled: false } });
  const grows = !keepWindow && rules.bonusTimer.startMode === 'round_start';
  return readRules({
    ...rules, roundTimer: { ...rules.roundTimer, enabled: true, seconds },
    ...(grows ? { bonusTimer: { ...rules.bonusTimer, seconds: rules.bonusTimer.seconds * (seconds / rules.roundTimer.seconds) } } : {})
  });
}

export const secondsOf = (rules: LiveRules): number => (rules.roundTimer.enabled ? rules.roundTimer.seconds : 0);

/** Allein: niemand, gegen den man zuerst sein könnte; die Schnelligkeit zählt ab der Frage. */
export function aloneRules(rules: LiveRules, card?: Pick<Card, 'time' | 'difficulty'>): LiveRules {
  return questionRules({
    ...rules, bonusTimer: { ...rules.bonusTimer, startMode: 'round_start' },
    scoring: { ...rules.scoring, firstCorrectBonus: 0, firstWrongPenalty: 0 }
  }, card);
}

/* -- Was der Besucher wählt ------------------------------------------------------------------------------------------------ */

export interface PlayPick {
  readonly count: number;
  readonly seconds: number;
  readonly order: 'shuffled' | 'fixed';
  readonly mode: 'live' | 'race';
}

export const PLAY_CHANGES = ['count', 'seconds', 'order', 'mode'] as const;
export type PlayChange = (typeof PLAY_CHANGES)[number];

/** Womit er beginnt: die Einstellung des Besitzers. */
export const pickOf = (config: PlayConfig, available: number): PlayPick => ({
  count: Math.max(Math.min(config.count, available), Math.min(1, available)), seconds: secondsOf(playRules(config)), order: config.order, mode: config.mode
});

/** Nur, was der Besitzer freigibt — das Übrige bleibt, wie er es einstellte. */
export function allowed(config: PlayConfig, available: number, wanted: PlayPick): PlayPick {
  const own = pickOf(config, available);
  const may = new Set<PlayChange>(config.change);
  return {
    count: may.has('count') ? Math.max(1, Math.min(MAX_QUESTIONS, available, Math.round(wanted.count) || own.count)) : own.count,
    seconds: may.has('seconds') ? (wanted.seconds <= 0 ? 0 : Math.max(3, Math.min(600, Math.round(wanted.seconds)))) : own.seconds,
    order: may.has('order') ? wanted.order : own.order,
    mode: may.has('mode') ? wanted.mode : own.mode
  };
}

export function rulesForPick(config: PlayConfig, pick: PlayPick): LiveRules {
  const rules = playRules(config);
  return secondsOf(rules) === pick.seconds ? rules : withSeconds(rules, pick.seconds);
}

/* -- Die Fragen ------------------------------------------------------------------------------------------------------------ */

/** Woraus eine Sitzung schöpft. */
export interface PlayPool {
  readonly cards: readonly Card[];
  /** Zu welchem gewählten Turm eine Karte zählt (leer: es sind keine Türme gewählt) — `deckOf` nimmt aus jedem gleich viele. */
  readonly part: ReadonlyMap<string, string>;
}

/** Alle Fragen, aus denen der Baustein schöpft. `seed`: für Aufgaben, die sich jedes Mal neu rechnen. */
export async function poolOf(lib: CogitaLibrary, config: Pick<PlayConfig, 'towers' | 'questions' | 'revision'>, seed: string): Promise<PlayPool> {
  if (config.towers.length > 0 || config.questions.length > 0) {
    const [{ pickedPool }, { cards }] = await Promise.all([import('./playTowers'), lib.cards(seed)]);
    return pickedPool(lib, cards, config);
  }
  const cards = config.revision === '' ? (await lib.cards(seed)).cards : (await planFor(lib, config.revision, null, seed)).plan?.cards ?? [];
  return { cards: cards.filter(contestable), part: new Map() };
}

/** Die Karten gewählter Einträge, in der gewählten Folge — ein Eintrag als Kennung oder bleibender Name (`@name`). */
export function chosenCards(cards: readonly Card[], questions: readonly string[], byRef: (ref: string) => string | undefined): Card[] {
  const out: Card[] = [];
  const seen = new Set<string>();
  for (const q of questions) {
    const id = q.startsWith('@') ? byRef(q.slice(1)) ?? '' : q;
    for (const c of cards) if ((c.question === id || c.entity === id) && contestable(c) && !seen.has(c.key)) { seen.add(c.key); out.push(c); }
  }
  return out;
}

/**
 * Die Fragen EINER Runde: gemischt (oder in ihrer Folge), von jeder Gruppe von Fassungen eine, so viele wie gewählt. Mit mehreren
 * Türmen reihum aus jedem (die einzeln gewählten Fragen zählen zusammen wie einer): ein grosser Turm verdrängt die kleinen nicht.
 */
export function deckOf(pool: PlayPool, pick: Pick<PlayPick, 'count' | 'order'>, random: () => number = Math.random): Card[] {
  const list = pool.cards.slice();
  if (pick.order === 'shuffled') for (let i = list.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
  const wanted = Math.min(pick.count, MAX_QUESTIONS);
  const lanes = new Map<string, Card[]>();
  for (const c of list) { const lane = pool.part.get(c.key) ?? ''; const had = lanes.get(lane); if (had === undefined) lanes.set(lane, [c]); else had.push(c); }
  const groups = new Set<string>();
  const taken = new Set<Card>();
  const at = new Map<string, number>();
  for (let more = true; more && taken.size < wanted;) {
    more = false;
    for (const [lane, cards] of lanes) {
      if (taken.size >= wanted) break;
      let i = at.get(lane) ?? 0;
      while (i < cards.length && cards[i]!.group !== undefined && groups.has(cards[i]!.group!)) i += 1;
      at.set(lane, i + 1);
      const c = cards[i];
      if (c === undefined) continue;
      if (c.group !== undefined) groups.add(c.group);
      taken.add(c);
      more = true;
    }
  }
  return list.filter((c) => taken.has(c));
}

/** Wie viele verschiedene Fragen es gibt (Fassungen derselben zählen einmal). */
export const sizeOf = (pool: PlayPool): number => deckOf(pool, { count: MAX_QUESTIONS, order: 'fixed' }).length;
