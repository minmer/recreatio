/**
 * 2026-11-09 — EROBERN DURCH DURCHGÄNGE (spec §7, Entscheidungen 7, 8, 9).
 * <code>
 *   Durchgang  fragt jede Karte eines Ortes einmal, gemischt; eine falsche kommt am Ende wieder, bis sie sitzt (höchstens
 *              MAX_ASKS Mal; Entscheidung 7: „one" = richtig beim zweiten Mal, „any" = auch später). Eine Karte, deren
 *              Fakten (was sie fragt) alle schon in Karten sassen, die beim ersten Mal richtig waren — auch verteilt über
 *              verschiedene Kombinationen —, fragt er nicht mehr; sie zählt wie richtig (2026-11-10, Eigentümer: „es reicht,
 *              wenn alle Infos gefragt wurden, nicht jede Kombination").
 *              Jede Antwort ist eine gewöhnliche Antwort (`via: "run:<id>"`); der Durchgang selbst ist ein Stapel `run`,
 *              nur für den Halter versiegelt (ohne Schlüssel des Bereichs, Entscheidung 9)
 *   zählen     „first": richtig beim ersten Mal · „one": dazu richtig nach der einen Korrektur · „any": richtig überhaupt
 *   Stufe      nie gespeichert: aus allen Durchgängen und der Einstellung, die JETZT gilt — ändert sie sich, ändert sich die
 *              Stufe; nichts geht verloren. Ein Durchgang hebt um JEDE Stufe, deren Regel er erfüllt (alles beim ersten Mal
 *              richtig: alle Stufen auf einmal, „Mistrzowsko"); es gibt keinen Mindestabstand mehr (2026-11-09, Eigentümer)
 *   Freigabe   jede Karte ist erschienen (gelernt oder besser) und jede direkte Voraussetzung erobert — als Bedingung der
 *              einen Sprache (`wmConditions.ts`), damit künftige Typen (Gruppe, Ort) dazukommen
 *   Einstellung  Admin: `levelsSetup` in den Ustawienia; Lernender: Werte `~world.*` (nur Zahlen); es gilt: gesperrt beim
 *              Admin > eigene > Admin > Vorgabe (0 Stufen: für bestehende Bazy ändert sich nichts, Entscheidung 8)
 * </code>
 */

import { isObject } from '../../core/jsonKit';
import { register, type LearnerContext } from './wmConditions';
import { fnv1a } from './wmLayout';
import type { WmCondition, World } from './wmTypes';

export const DAY = 24 * 60 * 60 * 1000;
export const MAX_LEVELS = 5;

export type Attempts = 'any' | 'one' | 'first';
export const ATTEMPTS: readonly Attempts[] = ['any', 'one', 'first'];

export interface LevelRule {
  /** Schwelle in Prozent (0–100). */
  readonly pct: number;
  readonly attempts: Attempts;
}

/** Was der Admin in den Ustawienia einstellt. */
export interface LevelsSetup {
  readonly levels: number;
  readonly rules: readonly LevelRule[];
  /** Mit 0 Stufen: welcher Anteil der Karten eines Ortes gekonnt sein muss (0–1). */
  readonly knownShare: number;
  /** Die Breite der Säulen (0,4–1). */
  readonly pillarWidth: number;
  /**
   * 2026-11-10 (Eigentümer) — WANN SICH DIE PFADE EINES TURMS ÖFFNEN: `0` sofort (der Turm muss nicht erobert sein), `k` (1…Stufen)
   * ab Stufe k, fehlt: erst wenn er ganz erobert ist (die Vorgabe). Sie ist Sache des Autors; die Lernenden ändern sie nicht.
   */
  readonly openAt?: number;
  /** Die Lernenden dürfen nichts davon ändern. */
  readonly locked: boolean;
}

/** Die Vorgabe der Stufen (spec §7.1: 75 % beliebig; 85 % eine Korrektur; 95 % erster Versuch …) — ohne Abstand zwischen ihnen. */
const RULE_TABLE: readonly LevelRule[] = [
  { pct: 75, attempts: 'any' },
  { pct: 85, attempts: 'one' },
  { pct: 95, attempts: 'first' },
  { pct: 98, attempts: 'first' },
  { pct: 100, attempts: 'first' }
];
export const defaultRules = (levels: number): LevelRule[] => RULE_TABLE.slice(0, Math.max(0, Math.min(MAX_LEVELS, levels)));

const DEFAULT_PILLAR = 1;
export const PILLAR_MIN = 0.4;

export const DEFAULT_SETUP: LevelsSetup = { levels: 0, rules: [], knownShare: 1, pillarWidth: DEFAULT_PILLAR, locked: false };

/**
 * 2026-11-22 (guide-good-world §1.3, I7) — DIE EMPFEHLUNG für jede neue Baza („der beste Welt"-Standard): Stufe 1 = 75 % richtig,
 * gleich nach wie vielen Versuchen; Stufe 2 = 90 %, jede Frage darf einmal falsch und beim nächsten Mal richtig sein; die Pfade
 * öffnen sich ab Stufe 1. Neue Bazy bekommen sie beim Anlegen (`cogita/baseDefaults.ts`); bestehende behalten ihre Einstellung.
 */
export const RECOMMENDED_LEVELS = { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], knownShare: 1, openAt: 1 } as const;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function readRule(raw: unknown, fallback: LevelRule): LevelRule {
  if (!isObject(raw)) return fallback;
  return {
    pct: finite(raw.pct) ? clamp(Math.round(raw.pct), 1, 100) : fallback.pct,
    attempts: (ATTEMPTS as readonly string[]).includes(String(raw.attempts)) ? (raw.attempts as Attempts) : fallback.attempts
  };
}

/** Duldsam gelesen (Ustawienia `levelsSetup`): fehlende Regeln aus der Vorgabe. */
export function readLevelsSetup(raw: unknown): LevelsSetup | undefined {
  if (!isObject(raw)) return undefined;
  const levels = finite(raw.levels) ? clamp(Math.round(raw.levels), 0, MAX_LEVELS) : 0;
  const given = Array.isArray(raw.rules) ? raw.rules : [];
  const rules = defaultRules(levels).map((d, i) => readRule(given[i], d));
  return {
    levels, rules,
    knownShare: finite(raw.knownShare) ? clamp(raw.knownShare > 1 ? raw.knownShare / 100 : raw.knownShare, 0.1, 1) : 1,
    pillarWidth: finite(raw.pillarWidth) ? clamp(raw.pillarWidth > 1 ? raw.pillarWidth / 100 : raw.pillarWidth, PILLAR_MIN, 1) : DEFAULT_PILLAR,
    /* Ab der letzten Stufe ist es die Eroberung selbst: dann gilt die Vorgabe (kein Wert). */
    ...(finite(raw.openAt) && Math.round(raw.openAt) >= 0 && (levels === 0 ? Math.round(raw.openAt) === 0 : Math.round(raw.openAt) < levels) ? { openAt: Math.round(raw.openAt) } : {}),
    locked: raw.locked === true
  };
}

/** Für das JSON der Ustawienia. */
export const levelsSetupDoc = (s: LevelsSetup): Record<string, unknown> => ({
  levels: s.levels, rules: s.rules.slice(0, s.levels).map((r) => ({ pct: r.pct, attempts: r.attempts })),
  knownShare: s.knownShare, pillarWidth: s.pillarWidth, ...(s.openAt !== undefined && (s.levels === 0 ? s.openAt === 0 : s.openAt < s.levels) ? { openAt: s.openAt } : {}), ...(s.locked ? { locked: true } : {})
});

/* -- Die eigene Einstellung des Lernenden, in seinen Werten (nur Zahlen) ---------------------------------------------- */

const OWN_LEVELS = '~world.levels';
const OWN_PILLAR = '~world.pillar';
const ownKey = (i: number, what: 'pct' | 'attempts') => `~world.l${i + 1}.${what}`;

interface OwnWorld {
  readonly levels?: number;
  readonly rules?: readonly LevelRule[];
  readonly pillarWidth?: number;
}

export function ownWorld(values: Readonly<Record<string, number>> | undefined): OwnWorld {
  if (values === undefined) return {};
  const out: { levels?: number; rules?: LevelRule[]; pillarWidth?: number } = {};
  if (finite(values[OWN_LEVELS])) {
    const levels = clamp(Math.round(values[OWN_LEVELS]), 0, MAX_LEVELS);
    out.levels = levels;
    out.rules = defaultRules(levels).map((d, i) => ({
      pct: finite(values[ownKey(i, 'pct')]) ? clamp(Math.round(values[ownKey(i, 'pct')]), 1, 100) : d.pct,
      attempts: finite(values[ownKey(i, 'attempts')]) ? ATTEMPTS[clamp(Math.round(values[ownKey(i, 'attempts')]), 0, 2)] : d.attempts
    }));
  }
  if (finite(values[OWN_PILLAR])) out.pillarWidth = clamp(values[OWN_PILLAR] / 100, PILLAR_MIN, 1);
  return out;
}

/** Die Werte mit (oder, `null`, ohne) eigener Einstellung der Stufen; die Breite der Säulen bleibt. */
export function withOwnLevels(values: Readonly<Record<string, number>>, own: { readonly levels: number; readonly rules: readonly LevelRule[] } | null): Record<string, number> {
  const rest: Record<string, number> = {};
  for (const [k, v] of Object.entries(values)) if (k !== OWN_LEVELS && !/^~world\.l\d+\./.test(k)) rest[k] = v;
  if (own === null) return rest;
  const levels = clamp(Math.round(own.levels), 0, MAX_LEVELS);
  rest[OWN_LEVELS] = levels;
  own.rules.slice(0, levels).forEach((r, i) => {
    rest[ownKey(i, 'pct')] = r.pct;
    rest[ownKey(i, 'attempts')] = ATTEMPTS.indexOf(r.attempts);
  });
  return rest;
}

/** Die Werte mit (oder, `null`, ohne) eigener Breite der Säulen (in Prozent gespeichert). */
export function withOwnPillar(values: Readonly<Record<string, number>>, width: number | null): Record<string, number> {
  const { [OWN_PILLAR]: _p, ...rest } = values;
  return width === null ? rest : { ...rest, [OWN_PILLAR]: Math.round(clamp(width, PILLAR_MIN, 1) * 100) };
}

export interface EffectiveWorld {
  readonly levels: number;
  readonly rules: readonly LevelRule[];
  readonly knownShare: number;
  readonly pillarWidth: number;
  /** Ab wann sich die Pfade eines Turms öffnen (`LevelsSetup.openAt`); `null`: erst bei der Eroberung. */
  readonly openAt: number | null;
  /** Woher die Stufen kommen. */
  readonly from: 'own' | 'area' | 'default';
  readonly changeable: boolean;
  /** Stufen sind eingestellt, aber der Dienst speichert noch keine Durchgänge (vor 0140): sie gelten als 0 (`wmFeatures.ts`). */
  readonly serverOld?: boolean;
}

/** GESPERRT BEIM ADMIN — SONST DAS EIGENE — SONST DAS DES ADMINS — SONST DIE VORGABE (0 Stufen). */
export function effectiveWorld(area: LevelsSetup | undefined, own: OwnWorld): EffectiveWorld {
  const share = area?.knownShare ?? 1;
  /* Die Breite der Säulen darf jeder für sich ändern (§4.7) — gesperrt sind nur die Stufen. */
  const pillarWidth = own.pillarWidth ?? area?.pillarWidth ?? DEFAULT_PILLAR;
  const openAt = area?.openAt ?? null;
  if (area?.locked === true) return { levels: area.levels, rules: area.rules, knownShare: share, pillarWidth, openAt, from: 'area', changeable: false };
  /* Eigene Stufen: gelten nur, wenn `openAt` noch hineinpasst (mehr als die eigenen Stufen heisst: erst die Eroberung). */
  if (own.levels !== undefined) return { levels: own.levels, rules: own.rules ?? defaultRules(own.levels), knownShare: share, pillarWidth, openAt: openAt !== null && openAt < own.levels ? openAt : openAt === 0 ? 0 : null, from: 'own', changeable: true };
  if (area !== undefined) return { levels: area.levels, rules: area.rules, knownShare: share, pillarWidth, openAt, from: 'area', changeable: true };
  return { levels: 0, rules: [], knownShare: 1, pillarWidth, openAt: null, from: 'default', changeable: true };
}

/**
 * 2026-12-26 — AB WELCHER STUFE EIN TURM GEWONNEN IST: ab der, die seine Pfade öffnet (`openAt`; „gewonnen", „die nächsten Türme öffnen
 * sich" und „sein Wächter hält das Banner" sind eins). Ohne `openAt` öffnet erst die letzte Stufe (so stellte es der Autor ein); mit
 * `openAt` 0 stehen die Pfade ohnehin offen: die erste. Ohne Stufen gibt es nur die eine Regel (`knownShare`): 1.
 */
export const winLevelOf = (e: { readonly levels: number; readonly openAt?: number | null }): number =>
  (e.levels <= 0 ? 1 : e.openAt === null || e.openAt === undefined ? e.levels : Math.max(1, Math.min(e.openAt, e.levels)));

/**
 * 2026-12-26 — DIE REGELN, WIE SIE ZÄHLEN: bis zur Stufe, ab der ein Turm gewonnen ist, zählt nur, wie viele Fragen zugleich bekannt sind
 * („attempts" erst darüber; `model/towers.ts` levelAt). Für alles, was eine Stufe in Worten sagt, und für den Durchgang.
 */
export const rulesInForce = (e: { readonly levels: number; readonly rules: readonly LevelRule[]; readonly openAt?: number | null }): readonly LevelRule[] =>
  e.rules.map((r, i) => (i < winLevelOf(e) && r.attempts !== 'any' ? { ...r, attempts: 'any' as const } : r));

/* -- Der Durchgang als Stapel ------------------------------------------------------------------------------------------- */

export interface RunRecord {
  readonly id: string;
  readonly place: string;
  /** Wer ihn ging — heute immer genau einer (§10.3: später eine Gruppe). */
  readonly participants: readonly string[];
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly cards: number;
  /** Richtig beim ersten Mal. */
  readonly firstTry: number;
  /** Beim ersten Mal falsch, bei der einen Wiederholung am Ende richtig. */
  readonly afterCorrection: number;
  /** Erst nach mehr als einer Korrektur richtig (zählt nur für „beliebig"). */
  readonly laterRight?: number;
  /** Alle Antworten des Durchgangs. */
  readonly attempts: number;
}

export function readRun(raw: unknown): RunRecord | null {
  if (!isObject(raw)) return null;
  const { id, place, startedAt, finishedAt, cards, firstTry, afterCorrection, attempts } = raw;
  if (typeof id !== 'string' || id === '' || typeof place !== 'string' || place === '') return null;
  if (!finite(startedAt) || !finite(finishedAt) || !finite(cards) || !finite(firstTry) || !finite(afterCorrection) || !finite(attempts)) return null;
  const n = Math.max(0, Math.round(cards));
  const first = clamp(Math.round(firstTry), 0, n);
  const after = clamp(Math.round(afterCorrection), 0, n - first);
  const later = finite(raw.laterRight) ? clamp(Math.round(raw.laterRight), 0, n - first - after) : 0;
  return {
    id, place,
    participants: (Array.isArray(raw.participants) ? raw.participants : []).filter((p): p is string => typeof p === 'string' && p !== '').slice(0, 12),
    startedAt, finishedAt: Math.max(startedAt, finishedAt), cards: n, firstTry: first, afterCorrection: after,
    ...(later > 0 ? { laterRight: later } : {}),
    attempts: Math.max(0, Math.round(attempts))
  };
}

/** „Mistrzowsko": jede Karte beim ersten Mal richtig — die höchste Auszeichnung, immer erreichbar. */
export const perfectRun = (run: RunRecord): boolean => run.cards > 0 && run.firstTry === run.cards;

/** Der Anteil, der nach einer Regel zählt (0–1). */
export function runScore(run: RunRecord, attempts: Attempts): number {
  if (run.cards <= 0) return 0;
  const right = attempts === 'first' ? run.firstTry : attempts === 'one' ? run.firstTry + run.afterCorrection : run.firstTry + run.afterCorrection + (run.laterRight ?? 0);
  return right / run.cards;
}

export interface LevelProgress {
  readonly level: number;
  /** Wann jede erreichte Stufe erreicht wurde (Index 0 = Stufe 1). */
  readonly reachedAt: readonly number[];
  /** Ein Durchgang dieses Ortes war „Mistrzowsko" (alles beim ersten Mal richtig). */
  readonly perfect: boolean;
}

/** DIE STUFE AUS DEN DURCHGÄNGEN eines Ortes und der Einstellung, die jetzt gilt. */
export function levelOf(runs: readonly RunRecord[], rules: readonly LevelRule[], levels: number): LevelProgress {
  const n = Math.max(0, Math.min(MAX_LEVELS, levels, rules.length));
  const reachedAt: number[] = [];
  let perfect = false;
  for (const run of runs.slice().sort((a, b) => a.finishedAt - b.finishedAt || (a.id < b.id ? -1 : 1))) {
    perfect ||= perfectRun(run);
    /* Jede Stufe, deren Regel dieser Durchgang erfüllt — der Reihe nach, ohne Abstand. */
    while (reachedAt.length < n && runScore(run, rules[reachedAt.length].attempts) * 100 >= rules[reachedAt.length].pct - 1e-9) reachedAt.push(run.finishedAt);
  }
  return { level: reachedAt.length, reachedAt, perfect };
}

/** Die Stufen aller Orte aus allen Durchgängen. */
export function levelsByPlace(runs: Iterable<RunRecord>, rules: readonly LevelRule[], levels: number): Map<string, LevelProgress> {
  const by = new Map<string, RunRecord[]>();
  for (const r of runs) { const l = by.get(r.place) ?? []; l.push(r); by.set(r.place, l); }
  const out = new Map<string, LevelProgress>();
  for (const [place, list] of by) out.set(place, levelOf(list, rules, levels));
  return out;
}

/* -- Die Freigabe: eine Bedingung der einen Sprache --------------------------------------------------------------------- */

/** „Dieser Ort ist erobert" — für die Freigabe eines Durchgangs (und für Fahrkarten, wenn ein Autor es will). */
register({
  type: 'conquered',
  symbol: 'knowledge',
  evaluate: (c, ctx) => { const met = typeof c.of === 'string' && ctx.conquered?.(c.of) === true; return { met, progress: met ? 1 : 0 }; },
  cost: (c, ctx, r) => (r.met ? 0 : 4 * (typeof c.of === 'string' ? ctx.world.places.get(c.of)?.cards.length ?? 1 : 1)),
  describe: (c, ctx, r) => ({ symbol: 'knowledge', key: 'cogitaWorld.condition.conquered', params: { name: typeof c.of === 'string' ? ctx.world.places.get(c.of)?.label ?? c.of : '' }, action: r.met ? 'none' : 'learn' })
});

/**
 * Die Freigabe eines Durchgangs: jede direkte Voraussetzung erobert. 2026-11-10 (Eigentümer: „es heisst immer noch, man müsse vor
 * dem Erobern alle unbekannten Fragen wiederholen") — die Karten des Turms müssen NICHT erschienen sein: man darf ihn jederzeit zu
 * erobern versuchen (der Durchgang fragt alle Karten; wie viele nie gefragt wurden, steht dabei) oder vorher wiederholen.
 */
export function runUnlock(world: World, place: string): WmCondition {
  const needs = world.places.get(place)?.needs ?? [];
  return { type: 'and', items: needs.map((n) => ({ type: 'conquered', of: n })) };
}

type RunGate =
  | { readonly kind: 'none' }
  | { readonly kind: 'conquered' }
  | { readonly kind: 'ready'; readonly level: number }
  | { readonly kind: 'locked'; readonly level: number; readonly needs: readonly string[] };

/** KANN EIN DURCHGANG BEGINNEN — und für welche Stufe; sonst warum nicht (eine Voraussetzung ist nicht erobert). */
export function runGate(ctx: LearnerContext, place: string, progress: LevelProgress, levels: number): RunGate {
  if (levels <= 0) return { kind: 'none' };
  if (progress.level >= levels) return { kind: 'conquered' };
  const level = progress.level + 1;
  const needs = (ctx.world.places.get(place)?.needs ?? []).filter((n) => ctx.conquered?.(n) !== true);
  if (needs.length > 0) return { kind: 'locked', level, needs };
  return { kind: 'ready', level };
}

/* -- Ein Durchgang, Schritt für Schritt (rein; der Bildschirm ist `WorldRun.tsx`) -------------------------------------- */

export interface RunSession {
  readonly id: string;
  readonly place: string;
  readonly startedAt: number;
  /** Die Karten in der gemischten Reihenfolge. */
  readonly order: readonly string[];
  /** Was noch dran ist (vorn: jetzt). */
  readonly queue: readonly string[];
  /** Je Karte: die erste, die zweite und die letzte spätere Antwort (Richtigkeit 0–1). */
  readonly first: Readonly<Record<string, number>>;
  readonly second: Readonly<Record<string, number>>;
  readonly later: Readonly<Record<string, number>>;
  /** Wie oft jede Karte gefragt wurde. */
  readonly asked: Readonly<Record<string, number>>;
  /** Je Karte: was sie fragt (ihre Fakten). */
  readonly facts: Readonly<Record<string, readonly string[]>>;
  /** Fakten, die schon in einer Karte sassen (beim ersten Mal richtig). */
  readonly known: readonly string[];
  /** Karten, die nicht mehr gefragt wurden, weil alles, was sie fragen, schon sass. */
  readonly covered: readonly string[];
  readonly attempts: number;
  /** Ab hier kommen die Wiederholungen der falschen Karten. */
  readonly retrying: boolean;
  /** 2026-12-19 (Pomiń) — how often each card was skipped in this run. */
  readonly skipped?: Readonly<Record<string, number>>;
  /** 2026-12-19 (Pomiń) — cards skipped twice before any answer: they left the run and do not count (`counted`). */
  readonly left?: readonly string[];
}

/** Gemischt mit Samen (dieselbe Kennung, dieselbe Reihenfolge — nach Neuladen geht es gleich weiter). */
export function shuffled<T>(list: readonly T[], seed: string): T[] {
  let a = fnv1a(seed);
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Wie oft eine Karte höchstens gefragt wird (danach gilt sie als falsch). */
export const MAX_ASKS = 4;

/**
 * Was eine Karte fragt: ihre Fakten (`Card.facts` — eine Kombination fragt mehrere, z. B. vier von sechs Paaren), sonst ihr
 * Eintrag mit ihrer Vorlage (eine Vorlage, die mehrere Karten aus einem Eintrag macht), sonst nur sie selbst.
 */
export function factsOfCard(card: { readonly key: string; readonly facts?: readonly string[]; readonly entity?: string; readonly template?: string }): string[] {
  if (card.facts !== undefined && card.facts.length > 0) return [...new Set(card.facts)];
  if (card.entity !== undefined && card.template !== undefined) return [`e:${card.entity}|${card.template}`];
  return [`k:${card.key}`];
}

export function startRun(id: string, place: string, cards: readonly string[], now: number, facts: Readonly<Record<string, readonly string[]>> = {}): RunSession {
  const order = shuffled(cards, id);
  return { id, place, startedAt: now, order, queue: order, first: {}, second: {}, later: {}, asked: {}, facts, known: [], covered: [], attempts: 0, retrying: false };
}

export const runCard = (s: RunSession): string | null => s.queue[0] ?? null;

/**
 * Eine Antwort: falsch → am Ende noch einmal, bis sie sitzt (höchstens MAX_ASKS Mal; Entscheidung 7).
 * 2026-11-20 (Eigentümer: „zehn Fassungen derselben Karte muss man einzeln erobern — was sich wiederholt, zählt einmal; bei acht
 * Paaren fragt eine Karte vier, die nächste die anderen vier, beide richtig: nichts mehr") — `factsRight`: JEDER Fakt, den diese
 * Antwort richtig gab (auch die anderen gezeigten Paare, Sätze, Lücken — `answerFacts`), sitzt jetzt; jede noch nicht gefragte
 * Karte, deren Fakten alle sitzen, fällt weg — auch wenn die Karte selbst nicht ganz richtig war.
 */
export function runAnswer(s: RunSession, card: string, correctness: number, factsRight: readonly string[] = []): RunSession {
  if (s.queue[0] !== card) return s;
  const right = correctness >= 0.999;
  let rest = s.queue.slice(1);
  const n = (s.asked[card] ?? 0) + 1;
  const asked = { ...s.asked, [card]: n };
  let first = s.first;
  let covered = s.covered;
  let known = s.known;
  let second = s.second;
  let later = s.later;
  if (n === 1) first = { ...first, [card]: correctness };
  else if (n === 2) second = { ...second, [card]: correctness };
  else later = { ...later, [card]: correctness };
  {
    /* Was sitzt: die Fakten dieser Karte, wenn sie ganz richtig war, und jeder Fakt, den die Antwort richtig gab. */
    const mine = right ? s.facts[card] ?? [] : [];
    const fresh = [...mine, ...factsRight].filter((f) => !known.includes(f));
    if (fresh.length > 0) {
      const have = new Set([...known, ...fresh]);
      known = [...have];
      const done = rest.filter((k) => k !== card && first[k] === undefined && (s.facts[k]?.length ?? 0) > 0 && s.facts[k]!.every((f) => have.has(f)));
      if (done.length > 0) {
        rest = rest.filter((k) => !done.includes(k));
        first = { ...first, ...Object.fromEntries(done.map((k) => [k, 1])) };
        covered = [...covered, ...done];
      }
    }
  }
  const queue = right || n >= MAX_ASKS ? rest : [...rest, card];
  /* Die erste Runde ist vorbei, sobald keine Karte der gemischten Reihenfolge mehr vorn wartet. */
  const retrying = queue.length > 0 && queue.every((k) => first[k] !== undefined);
  return { ...s, first, second, later, asked, known, covered, queue, attempts: s.attempts + 1, retrying };
}

export const runDone = (s: RunSession): boolean => s.queue.length === 0;

/**
 * 2026-12-19 (owner: "skip a question without any bad consequences") — „POMIŃ” in a conquest run: never an answer, never a failure.
 * First skip: the card goes to the end of the queue (no ask counted, no first answer). Second skip: it leaves the run — a card never
 * answered in this run then leaves the denominator (`counted`), so neither the level share nor the star is hurt; a card that was
 * already answered keeps its result (the skip only ends its corrections — a wrong answer cannot be skipped away).
 */
export function runSkip(s: RunSession, card: string): RunSession {
  if (s.queue[0] !== card) return s;
  const before = s.skipped?.[card] ?? 0;
  const skipped = { ...(s.skipped ?? {}), [card]: before + 1 };
  const rest = s.queue.slice(1);
  const leave = before >= 1;
  const queue = leave ? rest : [...rest, card];
  const left = leave && s.first[card] === undefined ? [...(s.left ?? []), card] : s.left ?? [];
  const retrying = queue.length > 0 && queue.every((k) => s.first[k] !== undefined);
  return { ...s, skipped, queue, left, retrying };
}

/** 2026-12-19 — the cards that count in this run: all, without those that left unanswered after two skips. */
export const counted = (s: RunSession): readonly string[] => (s.left === undefined || s.left.length === 0 ? s.order : s.order.filter((k) => !s.left!.includes(k) || s.first[k] !== undefined));

/** 2026-12-19 — how many skips this run had (each press of „Pomiń”). */
export const runSkips = (s: RunSession): number => Object.values(s.skipped ?? {}).reduce((a, b) => a + b, 0);

/** Der Durchgang als Stapel (`kind: "run"`). */
export function finishRun(s: RunSession, now: number, participants: readonly string[]): RunRecord {
  const order = counted(s);
  const cards = order.length;
  const firstTry = order.filter((k) => (s.first[k] ?? 0) >= 0.999).length;
  const afterCorrection = order.filter((k) => (s.first[k] ?? 0) < 0.999 && (s.second[k] ?? 0) >= 0.999).length;
  const laterRight = order.filter((k) => (s.first[k] ?? 0) < 0.999 && (s.second[k] ?? 0) < 0.999 && (s.later[k] ?? 0) >= 0.999).length;
  return { id: s.id, place: s.place, participants, startedAt: s.startedAt, finishedAt: Math.max(s.startedAt, now), cards, firstTry, afterCorrection, ...(laterRight > 0 ? { laterRight } : {}), attempts: s.attempts };
}
