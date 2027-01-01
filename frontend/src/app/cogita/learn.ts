/**
 * COGITA — WAS EIN LERNENDER HINTERLÄSST (COGITA.md §7).
 *
 * <b>Jede Antwort wird gespeichert, versiegelt</b> [F16, F22] — mit der Kennung
 * der Frage, der Richtung, wie richtig sie war, wann, und dem Fingerabdruck
 * dessen, was damals als richtig galt [D7]. Dazu je Karte eine
 * Momentaufnahme der Kenntnis (Frage + Richtung). Aus den Antworten lässt sich
 * alles neu rechnen; die Momentaufnahmen sparen das der Kanzlei.
 *
 * <b>Wohin</b> [E10]: in den Speicherbereich, den der Kurs nennt (sonst den
 * eigenen privaten), so wie ein Formular sein Amt erreicht: ein Stapel unter
 * einem Zufallsschlüssel, der zweimal verpackt daliegt — für den Lernenden
 * (seine Person RSA, oder sein Platz P-256) und für die Annahme des Bereichs.
 * Beide Schlüssel sind öffentlich: versiegelt wird auch ohne Netz, und der
 * Stapel wartet in der Ablage, bis er hinaus kann [E9].
 *
 * <b>Wer ohne Konto lernt</b> (ein Link, eine öffentliche Wiederholung),
 * behält seine Antworten in diesem Browser und nimmt sie nach der Anmeldung
 * ins Konto mit [L6, I13].
 */

import { forgetOnLeaving } from '../core/leaving';
import { ahead } from '../core/ahead';
import { callFrom, type From } from '../core/copies';
import { t } from '../core/i18n';
import { aad, Field, fromBase64Url, open, openText, seal, sealText, toBase64Url, unwrapKey, unwrapKeyP256, wrapKey, wrapKeyP256 } from '../core/crypto';
import { idbDelete, idbGet, idbKeys, idbPut, idbUpdate } from '../core/idb';
import { newId } from '../core/ids';
import { step } from '../core/steps';
import { call, Unreachable, WorkspaceError } from '../core/session';
import { noteNothing } from './nothingThere';
import { readParams, readSeed, type Card, type ParamValue, clip } from './cardBasics';
import { askSince, keepLearnerCopy, openLearnerCopy, stale } from './learnerCopy';
import { dueAt, snapshotOf, type Mark, type Snapshot, type Spacing } from './knowness';
import { dueUnits } from './variants';
import { AWARD_PREFIX, withAwards } from './rewards';
import { questionWeight } from './rules';
import { withImpliedOff } from './implied';
import { effectiveSpacing, OWN_PREFIX, ownSpacing, withOwnSpacing, withOwnStack, type AreaSpacing } from './spacing';
import { keepServerRuns, serverRuns } from './worldmap/wmFeatures';
import { readRun, withOwnLevels, withOwnPillar, type LevelRule, type RunRecord } from './worldmap/wmRuns';
import { reviewable, type ReviewScope } from './worldmap/wmState';
import { isObject } from '../core/jsonKit';
import { PICTURE_FLOW } from './worlds/types';
import type { Beside } from './worldmap/play/playModel';

/* -- Was gespeichert wird ---------------------------------------------------------------- */

export interface AnswerRecord {
  readonly id: string;
  /** Unter diesem Schlüssel liegt die Kenntnis: Frage und Richtung (`cardKey`). */
  readonly key: string;
  readonly question: string;
  readonly direction: string;
  readonly fingerprint: string;
  readonly at: number;
  /** 0–1, die Teilrichtigkeit eingeschlossen. */
  readonly correctness: number;
  /** Was gegeben wurde, kurz — für die Lehrerin; nie mehr als 400 Zeichen. */
  readonly given?: string;
  /** Wie lange es dauerte, in Millisekunden. */
  readonly ms?: number;
  /** Woher: eine Wiederholung, eine Sitzung, ein Ablauf. */
  readonly via?: string;
  /** 2026-11-01 — wie viele Podpowiedzi vor der Antwort aufgedeckt waren (die Lehrerin sieht es). */
  readonly hints?: number;
  /** 2026-11-01 — eine Frage mit `params`: welche Werte gezogen waren (welche Fassung gefragt wurde). */
  readonly params?: Readonly<Record<string, ParamValue>>;
  /** 2026-11-03 — der Same der Fassung (eine Aufgabe aus einem Generator): mit ihm entsteht genau diese Aufgabe wieder. */
  readonly seed?: string;
  /**
   * 2026-11-02 — MITGEZÄHLT: diese Antwort kam mit einer anderen (ein Paar einer langen Liste, `answerEvidence`) — ihre
   * Kennung. Für die Kenntnis zählt sie wie jede; Punkte für „eine Antwort" gibt es nur einmal (`rewards.ts`).
   */
  readonly lead?: string;
  /**
   * 2026-11-03 (G) — WOFÜR DIE ANTWORT AUSSERDEM ZÄHLT: die Einträge der Baza, über die eine Frage auf einer Seite ist
   * (ein Baustein „Pytanie" mit „about", ein Labor mit Ziel) — ihre Karte gehört keiner Baza, die Kenntnis dieser
   * Einträge rechnet sie mit (`answeredCards`).
   */
  readonly about?: readonly string[];
  /**
   * 2026-11-20 (adaptive Abläufe) — DER WEG, DEN DIESE ANTWORT IN EINEM ABLAUF NAHM (`<ablauf>|<schritt>|<ausgang>`, "retry": ein
   * weiterer Versuch) und die Fehler-Tags der falschen Teile. Autoren sehen beides nur zusammengezählt (`adaptive.ts` branchInsight).
   */
  readonly branch?: string;
  readonly tags?: readonly string[];
  /**
   * 2026-12-21 — how many times the usual points the question was worth when it was answered (`rules.ts` `questionWeight`; left out: once).
   * Kept with the answer: points once earned do not change when an author marks a question anew. Knowledge never counts it.
   */
  readonly weight?: number;
}

/**
 * 2026-11-03 (G) — KARTEN AUS ANTWORTEN: was auf einer Seite beantwortet wurde und für Einträge der Baza zählt (`about`),
 * aber keine Karte der Baza ist — damit die Kenntnis jener Einträge es mitrechnet (Widoki, Krajobraz, Ścieżka, Tore).
 * Gefragt werden sie nie (`template: '~page'`: sie machen nichts „fragbar").
 */
export function answeredCards(progress: Pick<Progress, 'answers'>, have: ReadonlySet<string>): Card[] {
  const out = new Map<string, Card>();
  for (const a of progress.answers.values()) {
    if (a.about === undefined || a.about.length === 0 || have.has(a.key) || out.has(a.key)) continue;
    out.set(a.key, {
      question: a.question, direction: a.direction, key: a.key, template: '~page', prompt: [], answer: { form: 'flash', back: [] },
      explain: [], fingerprint: a.fingerprint, varies: false, requires: [], about: [...a.about]
    });
  }
  return [...out.values()];
}


/** Wo jemand in einem Ablauf steht [G14] — über Geräte hinweg. */
export interface FlowPosition {
  readonly flow: string;
  readonly step: string;
  readonly visited: readonly string[];
  /** Kapitel, die durch sind: `<auswahl>:<index>` (2026-11-03: gemerkt und beim Wiederkommen zurückgeholt). */
  readonly chapters?: readonly string[];
  readonly at: number;
  /** 2026-11-03 (G) — ein Ende erreicht (bleibt, auch wenn er von vorn beginnt). */
  readonly done?: boolean;
  /** 2026-11-03 (G) — die erreichten Ziele (einmal erreicht bleibt erreicht). */
  readonly goals?: readonly string[];
  /** 2026-11-03 (G) — eine Präsentation (`page:<seite>`): ihr Pfad — so findet der Ablauf der Baza, der auf sie zeigt, ihre Stelle. */
  readonly path?: string;
  /** 2026-11-04 (Prompt 13) — der Lernende setzt die Erzählung ausdrücklich zurück: erst dann fallen „ukończona", Ziele und Kapitel weg. */
  readonly reset?: boolean;
  /** 2026-11-04 (Prompt 13) — der bleibende Name des Ablaufs: bekommt er beim Neu-Einspielen eine neue Kennung, findet er die Stelle hierüber. */
  readonly ref?: string;
  /**
   * 2026-11-04 (Prompt 13, Abstecher) — offene Abstecher dieser Erzählung: ihr `step` ist der Abstecher, und hier steht, in
   * welchen Erzählungen der Lernende darunter war (die äusserste zuerst, `{flow, step}`); deren eigene Stellen stehen unter
   * ihrer Kennung. Wie Schritt und Besuchtes: die jüngere Stelle gilt (fehlt es dort, ist kein Abstecher mehr offen).
   */
  readonly inside?: readonly { readonly flow: string; readonly step: string }[];
  /** 2026-12-10 — der Fingerabdruck des Graphen, zu dem die Stelle gehört (`graphSig`); passt er nicht mehr, beginnt der Lauf am Anfang. */
  readonly sig?: string;
  /**
   * 2026-12-13 (Geschichten, S18) — die gegangenen Wege der Wahlen "once" (`<schritt>:<index>`), und seit wann dieser Durchgang
   * läuft (`tookFrom`, ms). Zwei Stellen desselben Durchgangs: vereinigt; ein jüngerer Durchgang (von vorn) ersetzt die Liste.
   */
  readonly took?: readonly string[];
  readonly tookFrom?: number;
  /** 2026-12-21 — a lab's bench (`benchStore.tsx`, flow `bench:…`): what the learner built — `shot` `null`: emptied. The younger one counts. */
  readonly bench?: { readonly sign: string; readonly shot: unknown };
  /** 2026-12-22 — the calculator's strip (`calc/calcStore.ts`, flow `calc:…`): the learner's lines. The younger one counts. */
  readonly calc?: unknown;
  /** 2026-12-25 — the saved ways of a world view (`worldmap/wmWays.ts`, flow `ways:<view>`): `{ v: 1, list }`. The younger one counts. */
  readonly ways?: unknown;
  /**
   * 2026-12-26 — DAS BILD DER TÜRME (`worlds/picture.ts`, flow `~picture`): nur für den Halter versiegelt (`sealForHolder`) — auch wer
   * die Stapel dieses Bereichs öffnet, liest es nicht. Das jüngere gilt als Ganzes; fehlt es der jüngeren Stelle, bleibt das ältere.
   */
  readonly picture?: string;
}

/** 2026-12-21 — the places of the benches, how large one may be, how much all of them may take of the one batch of places (512 kB, sealed). */
export const BENCH_PREFIX = 'bench:';
export const BENCH_MAX = 60_000;
const BENCHES_MAX = 180_000;
/**
 * 2026-12-22 — the places of the calculator's strips (`calc/calcStore.ts`), how large one may be. 2026-12-23 (WB-CALC-21): a room of
 * their own beside the benches' — a strip never pushes a bench out (the benches keep the whole room they had before strips existed).
 */
export const CALC_PREFIX = 'calc:';
export const CALC_MAX = 40_000;
const CALCS_MAX = 100_000;

/** 2026-12-26 — so gross darf der Stapel der Stellen werden, bevor das Bild der Türme draussen bleibt (der Dienst nimmt 512 kB). */
const PLACES_MAX = 500_000;
const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

/**
 * The places as they go out: every one — of the benches the youngest as many as fit their room, of the strips the same in theirs.
 * 2026-12-26 — a picture of the towers goes only when it is sealed for the holder, and it is the first to stay behind when the batch
 * grows too large: it can be made again, a place cannot.
 */
export function placesToSend(places: readonly FlowPosition[]): FlowPosition[] {
  const youngest = (of: (p: FlowPosition) => unknown, max: number): ReadonlySet<FlowPosition> => {
    let room = max;
    return new Set(places.filter((p) => of(p) !== undefined).sort((a, b) => b.at - a.at).filter((p) => { room -= JSON.stringify(of(p)).length + 200; return room >= 0; }));
  };
  const benches = youngest((p) => p.bench, BENCHES_MAX);
  const strips = youngest((p) => (p.bench === undefined ? p.calc : undefined), CALCS_MAX);
  const out = places.filter((p) => (p.bench === undefined && p.calc === undefined) || benches.has(p) || strips.has(p))
    .filter((p) => p.flow !== PICTURE_FLOW || p.picture?.startsWith(`${FOR_HOLDER}.`) === true)
    .map((p) => (p.visited.length > 400 ? { ...p, visited: p.visited.slice(-400) } : p));
  if (!out.some((p) => p.picture !== undefined) || bytesOf(JSON.stringify(out)) <= PLACES_MAX) return out;
  return out.filter((p) => p.flow !== PICTURE_FLOW);
}

/** Die Stelle eines Ablaufs: unter seiner Kennung — sonst unter seinem bleibenden Namen (ein neu eingespielter Ablauf). */
export function positionFor(positions: ReadonlyMap<string, FlowPosition> | undefined, flow: { readonly id: string; readonly ref?: string }): FlowPosition | undefined {
  if (positions === undefined) return undefined;
  const own = positions.get(flow.id);
  if (own !== undefined || flow.ref === undefined || flow.ref === '') return own;
  let best: FlowPosition | undefined;
  for (const p of positions.values()) if (p.ref === flow.ref) best = best === undefined ? p : mergePosition(best, p);
  return best === undefined ? undefined : { ...best, flow: flow.id };
}

/**
 * 2026-11-04 (Prompt 13) — ZWEI STELLEN EINER ERZÄHLUNG ZUSAMMEN: die jüngere sagt, wo er steht (Schritt, Besuchtes,
 * Pfad); was er erreicht hat, bleibt — ein Ende („ukończona"), die Ziele und die durchlaufenen Kapitel wachsen nur. Nur
 * ein ausdrückliches Zurücksetzen (`reset`) nimmt sie weg.
 */
export function mergePosition(had: FlowPosition | undefined, pos: FlowPosition): FlowPosition {
  if (had === undefined) return pos;
  const [older, newer] = had.at <= pos.at ? [had, pos] : [pos, had];
  if (newer.reset === true) return newer;
  const done = older.done === true || newer.done === true;
  const goals = [...new Set([...(older.goals ?? []), ...(newer.goals ?? [])])];
  const chapters = [...new Set([...(older.chapters ?? []), ...(newer.chapters ?? [])])];
  const { reset: _r, took: _t, tookFrom: _f, ...rest } = newer;
  /* 2026-12-13 (S18) — gegangene Wege: derselbe Durchgang vereinigt, ein jüngerer ersetzt (ein Neubeginn leert sie). */
  const fromOld = older.tookFrom ?? 0;
  const fromNew = newer.tookFrom ?? 0;
  const took = fromOld === fromNew ? [...new Set([...(older.took ?? []), ...(newer.took ?? [])])] : (fromOld > fromNew ? older.took : newer.took) ?? [];
  const tookFrom = Math.max(fromOld, fromNew);
  return {
    ...rest, ...(newer.picture === undefined && older.picture !== undefined ? { picture: older.picture } : {}), ...(done ? { done: true } : {}), ...(goals.length > 0 ? { goals } : {}), ...(chapters.length > 0 ? { chapters } : {}),
    ...(took.length > 0 ? { took } : {}), ...(tookFrom > 0 ? { tookFrom } : {})
  };
}

export interface Progress {
  readonly answers: ReadonlyMap<string, AnswerRecord>;
  readonly snapshots: ReadonlyMap<string, Snapshot>;
  readonly suspended: ReadonlySet<string>;
  readonly positions: ReadonlyMap<string, FlowPosition>;
  /** Die Werte des Lernenden im Kurs (Gestalten, Punkte, Nähe) [H1, H4, H7]. */
  readonly values: Readonly<Record<string, number>>;
  /**
   * 2026-11-09 (Weltkarte, 0140) — DIE DURCHGÄNGE der Orte (`worldmap/wmRuns.ts`): roh behalten, die Stufe wird aus ihnen
   * gerechnet. Nur für den Halter versiegelt (ohne Schlüssel des Bereichs).
   */
  readonly runs: ReadonlyMap<string, RunRecord>;
}

export const EMPTY_PROGRESS: Progress = { answers: new Map(), snapshots: new Map(), suspended: new Set(), positions: new Map(), values: {}, runs: new Map() };

export type BatchKind = 'answers' | 'snapshots' | 'position' | 'values' | 'suspend' | 'run';

interface BatchBody {
  readonly v: 1;
  readonly kind: BatchKind;
  readonly answers?: readonly AnswerRecord[];
  readonly snapshots?: readonly Snapshot[];
  readonly positions?: readonly FlowPosition[];
  readonly values?: Readonly<Record<string, number>>;
  readonly suspended?: readonly string[];
  readonly runs?: readonly RunRecord[];
}

const batchAad = (batchId: string) => aad('cogita', 'learn_batch', batchId, Field.LearnBatch, 1);
const holderAad = (batchId: string) => aad('cogita', 'learn_key', `${batchId}.holder`, Field.LearnKey, 1);
const areaAad = (batchId: string) => aad('cogita', 'learn_key', `${batchId}.area`, Field.LearnKey, 1);

/** What an answer was worth, tolerantly read — nothing for "once". */
export const weightOf = (v: unknown): { readonly weight?: number } => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v !== 1 ? { weight: Math.max(0.01, Math.min(100, v)) } : {});

function readAnswer(raw: unknown): AnswerRecord | null {
  if (!isObject(raw)) return null;
  const { id, key, question, direction, fingerprint, at, correctness } = raw;
  if (typeof id !== 'string' || typeof key !== 'string' || typeof at !== 'number' || typeof correctness !== 'number') return null;
  const params = readParams(raw.params);
  const seed = readSeed(raw.seed);
  return {
    id, key,
    question: typeof question === 'string' ? question : key,
    direction: typeof direction === 'string' ? direction : '',
    fingerprint: typeof fingerprint === 'string' ? fingerprint : '',
    at, correctness: Math.max(0, Math.min(1, correctness)),
    ...(typeof raw.given === 'string' ? { given: clip(raw.given, 400) } : {}),
    ...(typeof raw.ms === 'number' ? { ms: raw.ms } : {}),
    ...(typeof raw.via === 'string' ? { via: raw.via } : {}),
    ...(typeof raw.hints === 'number' && raw.hints > 0 ? { hints: Math.min(20, Math.floor(raw.hints)) } : {}),
    ...(params === undefined ? {} : { params }),
    ...(seed === undefined ? {} : { seed }),
    ...(typeof raw.lead === 'string' && raw.lead !== '' ? { lead: raw.lead } : {}),
    ...weightOf(raw.weight),
    /* 2026-11-03 (G) — wofür eine Antwort auf einer Seite ausserdem zählt. */
    ...(Array.isArray(raw.about) && raw.about.some((x) => typeof x === 'string' && x !== '') ? { about: raw.about.filter((x): x is string => typeof x === 'string' && x !== '').slice(0, 24) } : {}),
    ...(typeof raw.branch === 'string' && raw.branch !== '' ? { branch: clip(raw.branch, 300) } : {}),
    ...(Array.isArray(raw.tags) && raw.tags.some((x) => typeof x === 'string' && x !== '') ? { tags: raw.tags.filter((x): x is string => typeof x === 'string' && x !== '').map((x) => clip(x, 80)).slice(0, 12) } : {})
  };
}

/** Ein geöffneter Stapel in den Fortschritt — doppelte Antworten zählen einmal, die jüngere Momentaufnahme gilt. */
export function absorb(into: Progress, body: unknown): Progress {
  /* 2026-12-29 — a batch of Orbis (`orbis/store/learner.ts`) uses the same way and is none of Cogita's. */
  if (!isObject(body) || body.orbis !== undefined) return into;
  /* 2026-12-20 — kopiert wird nur, was sich ändert (jede Antwort kopierte vorher alle Antworten, Momentaufnahmen und Stellen). */
  const answers = Array.isArray(body.answers) && body.answers.length > 0 ? new Map(into.answers) : into.answers as Map<string, AnswerRecord>;
  const snapshots = Array.isArray(body.snapshots) && body.snapshots.length > 0 ? new Map(into.snapshots) : into.snapshots as Map<string, Snapshot>;
  let suspended = into.suspended;
  const positions = Array.isArray(body.positions) && body.positions.length > 0 ? new Map(into.positions) : into.positions as Map<string, FlowPosition>;
  const came: AnswerRecord[] = [];
  let values = into.values;
  let runs = into.runs;
  if (Array.isArray(body.runs) && body.runs.length > 0) {
    const next = new Map(into.runs);
    for (const raw of body.runs) { const r = readRun(raw); if (r !== null) next.set(r.id, r); }
    runs = next;
  }
  for (const raw of Array.isArray(body.answers) ? body.answers : []) {
    const one = readAnswer(raw);
    if (one !== null) { came.push(one); answers.set(one.id, one); }
  }
  if (answers !== into.answers) carryIndex(into.answers, answers, came);
  for (const raw of Array.isArray(body.snapshots) ? body.snapshots : []) {
    if (!isObject(raw) || typeof raw.question !== 'string' || typeof raw.at !== 'number') continue;
    const snap = raw as unknown as Snapshot;
    const key = snap.direction === '' ? snap.question : `${snap.question}|${snap.direction}`;
    const had = snapshots.get(key);
    if (had === undefined || had.at <= snap.at) snapshots.set(key, snap);
  }
  if (body.kind === 'suspend' && Array.isArray(body.suspended)) suspended = new Set(body.suspended.filter((s): s is string => typeof s === 'string'));
  for (const raw of Array.isArray(body.positions) ? body.positions : []) {
    if (!isObject(raw) || typeof raw.flow !== 'string' || typeof raw.step !== 'string') continue;
    const pos = raw as unknown as FlowPosition;
    positions.set(pos.flow, mergePosition(positions.get(pos.flow), pos));
  }
  if (body.kind === 'values' && isObject(body.values)) {
    const next: Record<string, number> = {};
    for (const [k, v] of Object.entries(body.values)) if (typeof v === 'number' && Number.isFinite(v)) next[k] = v;
    values = next;
  }
  return { answers, snapshots, suspended, positions, values, runs };
}

/**
 * DIE ANTWORTEN EINER KARTE als Marken für die Formel — nur die, deren
 * Fingerabdruck noch gilt [D7]: ändert sich, was als richtig gilt, beginnt
 * die Geschichte der Karte neu. `rename`: zusammengeführte Einträge [B16].
 */
export function marksOf(progress: Progress, key: string, fingerprint?: string, rename?: (key: string) => string): Mark[] {
  const out: Mark[] = [];
  for (const one of answerIndex(progress.answers, rename).get(key) ?? []) {
    if (fingerprint !== undefined && one.fingerprint !== '' && one.fingerprint !== fingerprint) continue;
    out.push({ at: one.at, correctness: one.correctness });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * 2026-10-30 — DIE ANTWORTEN JE KARTE, einmal je Stand gesammelt: Widoki und Powtórki fragen nach der Kenntnis aller
 * Karten. Ein neuer Stand ist eine neue Map (`absorb`), also gilt der Index, solange sie gilt.
 */
const NO_RENAME = {};
/** Je Stand und je Umbenennung ein Index; die Umbenennungen eines Stands in einer Liste (es sind wenige). */
interface AnswerIndex { readonly of: object; readonly rename: ((key: string) => string) | undefined; readonly index: Map<string, AnswerRecord[]> }
const answerIndexes = new WeakMap<object, AnswerIndex[]>();
/** Höchstens so viele neue Antworten übernimmt ein Index; bei mehr (das Laden) entsteht er bei der nächsten Frage ganz. */
const CARRY_MAX = 64;

/** 2026-12-20 — der Index des alten Stands geht mit den neuen Antworten auf den neuen über (eine Antwort sammelte vorher alle neu). */
function carryIndex(from: ReadonlyMap<string, AnswerRecord>, to: ReadonlyMap<string, AnswerRecord>, came: readonly AnswerRecord[]): void {
  const had = answerIndexes.get(from);
  if (had === undefined || came.length > CARRY_MAX || came.some((a) => from.has(a.id)) || new Set(came.map((a) => a.id)).size !== came.length) return;
  answerIndexes.set(to, had.map(({ of, rename, index }) => {
    const next = new Map(index);
    for (const one of came) {
      const k = rename === undefined ? one.key : rename(one.key);
      next.set(k, [...(next.get(k) ?? []), one]);
    }
    return { of, rename, index: next };
  }));
}

function answerIndex(answers: ReadonlyMap<string, AnswerRecord>, rename?: (key: string) => string): Map<string, AnswerRecord[]> {
  let all = answerIndexes.get(answers);
  if (all === undefined) { all = []; answerIndexes.set(answers, all); }
  const which = rename ?? NO_RENAME;
  let index = all.find((x) => x.of === which)?.index;
  if (index === undefined) {
    index = new Map();
    for (const one of answers.values()) {
      const k = rename === undefined ? one.key : rename(one.key);
      const list = index.get(k);
      if (list === undefined) index.set(k, [one]); else list.push(one);
    }
    /* Eine Umbenennung, die es nicht mehr gibt (jedes Zeichnen eine neue), soll sich nicht sammeln. */
    if (all.length >= 4) all.splice(0, 1);
    all.push({ of: which, rename, index });
  }
  return index;
}

/** Ein Zusammenführen in den Kennungen der Karten: `vorlage:alt[:wert]` wird `vorlage:neu[:wert]`. */
export function renamer(merges: ReadonlyMap<string, string>): ((key: string) => string) | undefined {
  if (merges.size === 0) return undefined;
  /* 2026-12-20 — dieselben Zusammenführungen: dieselbe Funktion (der Index der Antworten hängt an ihr). */
  const pairs = [...merges];
  const sign = JSON.stringify(pairs);
  let found = renamers.get(sign);
  if (found === undefined) {
    found = (key) => {
      let out = key;
      for (const [from, to] of pairs) if (out.includes(from)) out = out.split(from).join(to);
      return out;
    };
    if (renamers.size >= 40) renamers.clear();
    renamers.set(sign, found);
  }
  return found;
}
const renamers = new Map<string, (key: string) => string>();

/* -- Wer lernt ------------------------------------------------------------------------------- */

export type Holder =
  | { readonly kind: 'role'; readonly roleId: string; readonly wrapPublicKey: Uint8Array; readonly wrapPrivate: () => Promise<Uint8Array> }
  /* `seatKey` (2026-11-01): öffnet die Schlüssel der eigenen Bereiche (Kleinbereiche seines Formulars) — siehe `Target.areaKey`. */
  | { readonly kind: 'seat'; readonly token: string; readonly seatId: string; readonly wrapPublicKey: Uint8Array; readonly wrapPrivate: Uint8Array; readonly seatKey?: Uint8Array;
      /* 2026-12-30 — a link that never learned: its identity is made with the first thing to seal, not by looking (`holders.ts`, `seatHere`). */
      readonly made?: () => Promise<void> }
  | { readonly kind: 'local'; readonly id: string };

export const holderKey = (h: Holder): string => (h.kind === 'role' ? `r:${h.roleId}` : h.kind === 'seat' ? `s:${h.seatId}` : `l:${h.id}`);

/** Wohin die Antworten gehen — der Bereich und der öffentliche Schlüssel seiner Annahme (oder keiner). */
export interface Target {
  readonly areaId: string;
  readonly intake: Uint8Array | null;
  /** 2026-11-01 — der eigene private Bereich (`answersTo.ts`): die Antworten liest niemand sonst. */
  readonly own?: boolean;
  /**
   * 2026-11-01 (0136) — STATT DER PRZYJĘCIA DER SCHLÜSSEL DES BEREICHS: die Antworten einer Person in ihrem eigenen
   * Bereich eines Formulars (0120). Öffnen kann sie jeder, der den Bereich liest — die Person selbst und die Rollen,
   * die die Regel des virtuellen Bereichs nennt.
   */
  readonly areaKey?: { readonly epoch: number; readonly key: Uint8Array };
}

const intakes = new Map<string, Promise<Uint8Array | null>>();

/** Die öffentliche Hälfte der Annahme eines Bereichs — ohne Konto, wie ein Formular sie holt. */
export function intakeOf(areaId: string, from: From = 'service'): Promise<Uint8Array | null> {
  /* 2026-12-20 — was dieses Gerät davon behielt; nicht gemerkt: der Dienst sagt es gleich selbst. */
  if (from === 'kept') return callFrom<{ publicKey: string }>('kept', `/intake/${encodeURIComponent(areaId)}`).then((r) => fromBase64Url(r.publicKey));
  let found = intakes.get(areaId);
  if (found === undefined) {
    /* 2026-10-28 — ohne Netz nicht gemerkt: sonst bliebe es für diesen Tab bei „keine Annahme", auch wenn das Netz zurückkommt. */
    found = call<{ publicKey: string }>(`/intake/${encodeURIComponent(areaId)}`)
      .then((r) => fromBase64Url(r.publicKey), (e: unknown) => { if (e instanceof Unreachable) intakes.delete(areaId); return null; });
    intakes.set(areaId, found);
  }
  return found;
}

export async function targetOf(areaId: string, from: From = 'service'): Promise<Target> {
  return { areaId, intake: await intakeOf(areaId, from) };
}

/* -- Stapel -------------------------------------------------------------------------------------- */

export interface SealedBatch {
  readonly batchId: string;
  readonly libraryId: string;
  readonly areaId: string;
  readonly kind: BatchKind;
  readonly holderRoleId?: string;
  readonly sealed: string;
  readonly keyForHolder: string;
  readonly keyForArea?: string;
  /** 0136 — `keyForArea` unter dem Schlüssel dieser Epoche des Bereichs (sonst für seine Przyjęcia). */
  readonly areaEpoch?: number;
}

/** Versiegeln — ohne Geheimnis, ohne Netz: beide Schlüssel sind öffentlich. */
export async function sealBatch(libraryId: string, holder: Exclude<Holder, { kind: 'local' }>, target: Target, body: BatchBody): Promise<SealedBatch> {
  if (holder.kind === 'seat') await holder.made?.();
  const batchId = newId();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const sealed = toBase64Url(await sealText(key, batchAad(batchId), JSON.stringify(body)));
  const forHolder = holder.kind === 'role'
    ? await wrapKey(holder.wrapPublicKey, holderAad(batchId), key)
    : await wrapKeyP256(holder.wrapPublicKey, holderAad(batchId), key);
  const forArea = target.areaKey !== undefined ? await seal(target.areaKey.key, areaAad(batchId), key)
    : target.intake === null ? null : await wrapKey(target.intake, areaAad(batchId), key);
  return {
    batchId, libraryId, areaId: target.areaId, kind: body.kind,
    ...(holder.kind === 'role' ? { holderRoleId: holder.roleId } : {}),
    sealed, keyForHolder: toBase64Url(forHolder),
    ...(forArea === null ? {} : { keyForArea: toBase64Url(forArea) }),
    ...(target.areaKey === undefined || forArea === null ? {} : { areaEpoch: target.areaKey.epoch })
  };
}

export interface StoredBatch {
  readonly batchId: string;
  readonly libraryId: string;
  readonly areaId: string;
  readonly holderRoleId: string | null;
  readonly holderSeatId: string | null;
  readonly kind: string;
  readonly sealed: string;
  readonly key: string | null;
  readonly createdAt: string;
  /** 0136 — `key` liegt unter dem Schlüssel dieser Epoche des Bereichs (nur in Stapeln für die Kanzlei von Belang). */
  readonly areaEpoch?: number | null;
}

/** Einen eigenen Stapel öffnen — mit dem privaten Schlüssel des Halters. `null`: geht nicht auf. */
export async function openOwn(holder: Exclude<Holder, { kind: 'local' }>, batch: StoredBatch): Promise<unknown> {
  if (batch.key === null) return null;
  try {
    const pkcs8 = holder.kind === 'role' ? await holder.wrapPrivate() : holder.wrapPrivate;
    const key = holder.kind === 'role'
      ? await unwrapKey(pkcs8, holderAad(batch.batchId), fromBase64Url(batch.key))
      : await unwrapKeyP256(pkcs8, holderAad(batch.batchId), fromBase64Url(batch.key));
    return JSON.parse(await openText(key, batchAad(batch.batchId), fromBase64Url(batch.sealed))) as unknown;
  } catch {
    return null;
  }
}

/** 2026-11-01 (0136) — ein Stapel im eigenen Bereich einer Person, mit dem Schlüssel des Bereichs (wer ihn liest). */
export async function openWithAreaKey(areaKey: Uint8Array, batch: StoredBatch): Promise<unknown> {
  if (batch.key === null) return null;
  try {
    const key = await open(areaKey, areaAad(batch.batchId), fromBase64Url(batch.key));
    return JSON.parse(await openText(key, batchAad(batch.batchId), fromBase64Url(batch.sealed))) as unknown;
  } catch {
    return null;
  }
}

/** Für die Kanzlei: ein Stapel ihres Bereichs, mit dem privaten Schlüssel der Annahme. */
export async function openForArea(intakePrivate: Uint8Array, batch: StoredBatch): Promise<unknown> {
  if (batch.key === null) return null;
  try {
    const key = await unwrapKey(intakePrivate, areaAad(batch.batchId), fromBase64Url(batch.key));
    return JSON.parse(await openText(key, batchAad(batch.batchId), fromBase64Url(batch.sealed))) as unknown;
  } catch {
    return null;
  }
}

/* -- 2026-12-26: was NUR der Halter liest (das Bild der Türme) ------------------------------------------ */

/*
 * Der Stapel der Stellen hat auch einen Schlüssel für den Bereich — eine Lehrerin sieht, wo jemand steht. Das Bild der Türme sagt mehr:
 * was jemand in ANDEREN Welten kann. Darum liegt es im Stapel noch einmal versiegelt, unter einem eigenen Zufallsschlüssel, der nur für den
 * Halter verpackt ist (dieselben Funktionen wie `key_for_holder`), und auf eine von wenigen Längen aufgefüllt (`LENGTHS`): auch seine Länge sagt fast nichts. Ohne Konto
 * liegt es offen in diesem Browser, wie der Fortschritt selbst.
 */
const FOR_HOLDER = 'h1';
const HERE_ONLY = 'o1';
/** The lengths a sealed picture may have (bytes): few and far apart, so that they do not tell how much is proved elsewhere. Above the last (the limit of `picture.ts`): whole 4 kB. */
const LENGTHS = [16_384, 32_768, 65_536, 86_016];
const padTo = (n: number): number => LENGTHS.find((x) => x >= n) ?? Math.ceil(n / 4096) * 4096;
const pictureAad = (libraryId: string, id: string) => aad('cogita', 'learn_picture', `${libraryId.toLowerCase()}.${id}`, Field.LearnBatch, 1);
const pictureKeyAad = (libraryId: string, id: string) => aad('cogita', 'learn_picture_key', `${libraryId.toLowerCase()}.${id}`, Field.LearnKey, 1);

/** Ein JSON-Text nur für diesen Halter und diese Baza. */
export async function sealForHolder(holder: Holder, libraryId: string, json: string): Promise<string> {
  if (holder.kind === 'local') return `${HERE_ONLY}.${json}`;
  if (holder.kind === 'seat') await holder.made?.();
  const id = newId();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const padded = json + ' '.repeat(padTo(bytesOf(json)) - bytesOf(json));
  const sealed = await sealText(key, pictureAad(libraryId, id), padded);
  const wrapped = holder.kind === 'role'
    ? await wrapKey(holder.wrapPublicKey, pictureKeyAad(libraryId, id), key)
    : await wrapKeyP256(holder.wrapPublicKey, pictureKeyAad(libraryId, id), key);
  return [FOR_HOLDER, id, toBase64Url(wrapped), toBase64Url(sealed)].join('.');
}

/** … und wieder auf. `null`: nicht seines, nicht für diese Baza, oder unlesbar. */
export async function openForHolder(holder: Holder, libraryId: string, text: string): Promise<string | null> {
  if (holder.kind === 'local') return text.startsWith(`${HERE_ONLY}.`) ? text.slice(HERE_ONLY.length + 1) : null;
  const [form, id, wrapped, sealed] = text.split('.');
  if (form !== FOR_HOLDER || !id || !wrapped || !sealed) return null;
  try {
    const pkcs8 = holder.kind === 'role' ? await holder.wrapPrivate() : holder.wrapPrivate;
    const key = holder.kind === 'role'
      ? await unwrapKey(pkcs8, pictureKeyAad(libraryId, id), fromBase64Url(wrapped))
      : await unwrapKeyP256(pkcs8, pictureKeyAad(libraryId, id), fromBase64Url(wrapped));
    return (await openText(key, pictureAad(libraryId, id), fromBase64Url(sealed))).trimEnd();
  } catch {
    return null;
  }
}

/* -- Der Weg zum Dienst ------------------------------------------------------------------------ */

/** 2026-11-01 — der Dienst nimmt den Bereich für diesen Lernenden nicht (er gehört nicht dazu): das Wort `area`. */
export const refusedArea = (e: unknown): boolean => e instanceof Error && (e as Partial<WorkspaceError>).verdict === 'area';

const seatPath = (token: string) => `/seat/${encodeURIComponent(token)}`;

export function postBatches(holder: Exclude<Holder, { kind: 'local' }>, batches: readonly SealedBatch[]): Promise<{ stored: readonly string[] }> {
  const path = holder.kind === 'role' ? '/workspace/learn/batches' : `${seatPath(holder.token)}/learn/batches`;
  return call(path, { method: 'POST', body: JSON.stringify({ batches }) });
}

/**
 * 2026-11-05 (Durchsicht) — EINE SEITE DER STAPEL. Der Dienst gibt höchstens 5000 auf einmal (die Kanzlei 20000); hat er
 * mehr, sagt er `more` und `next` (nach welchem Stapel die nächste Seite beginnt) und als `now` die Zeit des letzten.
 * Vorher schnitt er stumm ab — und es fehlten die JÜNGSTEN Antworten, Werte und Stellen. Ein älterer Dienst sagt es nicht.
 */
export interface BatchPage {
  readonly now: string;
  readonly batches: readonly StoredBatch[];
  readonly more?: boolean;
  readonly next?: string | null;
  /** 2026-11-05 — auf der ersten Seite: wie viele es insgesamt sind (ein älterer Dienst schickt es nicht). */
  readonly total?: number | null;
}

/** Höchstens so viele Seiten nacheinander — ein Dienst, der nicht weiterkommt, hält den Browser nicht fest. */
const MAX_PAGES = 400;

/**
 * 2026-11-05 (Durchsicht) — ALLE SEITEN NACHEINANDER; `take` nimmt jede gleich auf. `complete`: bis zum Ende gelesen.
 * `now`: ab hier fragt das nächste Holen (nach einem Abbruch die Zeit des letzten gelesenen Stapels).
 */
export async function allPages(load: (after: string | null) => Promise<BatchPage>, take: (batches: readonly StoredBatch[]) => Promise<void> | void): Promise<{ readonly now: string; readonly complete: boolean }> {
  let after: string | null = null;
  for (let n = 1; ; n += 1) {
    const page: BatchPage = await load(after);
    await take(Array.isArray(page.batches) ? page.batches : []);
    const next: string | null = page.more === true && typeof page.next === 'string' && page.next !== '' && page.next !== after ? page.next : null;
    if (next === null || n >= MAX_PAGES) return { now: page.now, complete: page.more !== true };
    after = next;
  }
}

/**
 * `kinds` (2026-12-26): nur diese Arten — ein älterer Dienst gibt trotzdem alle, wer fragt, siebt selbst (`readOwn`). Wer so fragt, will wissen,
 * was DIESE Person dort tat: der Dienst gibt die Stapel aller Personen des Kontos, die der anderen fallen hier weg.
 */
export async function loadOwnBatches(holder: Exclude<Holder, { kind: 'local' }>, libraryId: string, since: string | null, after: string | null = null, kinds?: readonly BatchKind[]): Promise<BatchPage> {
  const query = `?libraryId=${encodeURIComponent(libraryId)}${since === null ? '' : `&since=${encodeURIComponent(since)}`}${after === null ? '' : `&after=${encodeURIComponent(after)}`}${kinds === undefined ? '' : `&kinds=${kinds.join(',')}`}`;
  if (holder.kind !== 'role') return call(`${seatPath(holder.token)}/learn/batches${query}`);
  const page: BatchPage = await call(`/workspace/learn/batches${query}`);
  const mine = holder.roleId.toLowerCase();
  return kinds === undefined || !Array.isArray(page.batches) ? page : { ...page, batches: page.batches.filter((b) => b.holderRoleId == null || b.holderRoleId.toLowerCase() === mine) };
}

/** The same of all libraries and of every person of the account, a page of it (`allPages`). */
export const loadEveryBatch = (after: string | null, kinds: readonly BatchKind[]): Promise<BatchPage> =>
  call(`/workspace/learn/batches?kinds=${kinds.join(',')}${after === null ? '' : `&after=${encodeURIComponent(after)}`}`);

/** … and of a place, whatever collection it learned with. */
export const loadEverySeatBatch = (token: string, after: string | null, kinds: readonly BatchKind[]): Promise<BatchPage> =>
  call(`${seatPath(token)}/learn/batches?kinds=${kinds.join(',')}${after === null ? '' : `&after=${encodeURIComponent(after)}`}`);

/** 2026-11-01 — ein Bereich, in den Antworten zu einer Baza gingen (nur Zahlen; nur Bereiche, die ich lese). */
export interface AnswerArea {
  readonly areaId: string;
  /** 2026-12-03 — der Name des Bereichs (auch eines virtuellen); fehlt beim alten Dienst. */
  readonly name?: string | null;
  readonly learners: number;
  readonly batches: number;
  readonly lastAt: string;
}

/** Wohin die Antworten zu dieser Baza gingen — eine Baza steht in vielen Kursen, jeder hat seine Uczący się. */
export const loadAnswerAreas = (libraryId: string): Promise<{ areas: readonly AnswerArea[]; readonly hiddenAreas?: number; readonly hiddenLearners?: number }> =>
  call(`/workspace/learn/library/${encodeURIComponent(libraryId)}/areas`);

export const loadAreaBatches = (areaId: string, libraryId: string | null, since: string | null, after: string | null = null): Promise<BatchPage> =>
  call(`/workspace/learn/area/${encodeURIComponent(areaId)}/batches?${libraryId === null ? '' : `libraryId=${encodeURIComponent(libraryId)}&`}${since === null ? '' : `since=${encodeURIComponent(since)}&`}${after === null ? '' : `after=${encodeURIComponent(after)}`}`);

/** 2026-11-05 (Durchsicht) — der späteste Termin, den der Dienst trägt (datetimeoffset endet mit dem Jahr 9999). */
const DUE_LAST = Date.UTC(9999, 0, 1);

export async function postDue(holder: Exclude<Holder, { kind: 'local' }>, libraryId: string, due: number | null, count: number): Promise<unknown> {
  /* 2026-11-05 (Durchsicht) — nie werfen, bevor es ein Versprechen gibt: ein Termin ausserhalb des Kalenders (NaN, ±∞, nach 9999) wird begrenzt oder fällt weg. */
  const dueAt = due === null || !Number.isFinite(due) ? null : new Date(Math.min(DUE_LAST, Math.max(0, due))).toISOString();
  const body = JSON.stringify({ libraryId, ...(holder.kind === 'role' ? { holderRoleId: holder.roleId } : {}), dueAt, dueCount: Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0 });
  return call(holder.kind === 'role' ? '/workspace/learn/due' : `${seatPath(holder.token)}/learn/due`, { method: 'POST', body });
}

export interface DueRow {
  readonly libraryId: string;
  readonly holderRoleId: string;
  readonly dueAt: string | null;
  readonly dueCount: number;
  readonly updatedAt: string;
  readonly areaId: string;
  readonly epoch: number;
  readonly nameSealed: string;
}

export const loadDue = (from: From = 'service'): Promise<{ now: string; due: readonly DueRow[] }> => callFrom(from, '/workspace/learn/due');

/* -- Die Ablage ohne Netz ------------------------------------------------------------------------- */

const outboxKey = (holder: Holder, batchId: string) => `${holderKey(holder)}:${batchId}`;

/** Ein Stapel aus der Ablage, wie `openOwn` ihn öffnet (sein Schlüssel ist der für den Halter). */
const queuedAsStored = (batch: SealedBatch): StoredBatch => ({ ...batch, holderRoleId: batch.holderRoleId ?? null, holderSeatId: null, key: batch.keyForHolder, createdAt: '' });

/** Was noch hinaus muss — versiegelte Stapel, sicher abgelegt. */
export async function pending(holder: Holder): Promise<SealedBatch[]> {
  const out: SealedBatch[] = [];
  for (const key of await idbKeys('outbox', `${holderKey(holder)}:`)) {
    const one = await idbGet<SealedBatch>('outbox', key);
    if (one !== null) out.push(one);
  }
  return out;
}

/**
 * Hinausschicken, was wartet — was der Dienst angenommen hat, verlässt die Ablage. 2026-11-05 (Durchsicht): nie ein
 * Stapel „nur der jüngste" (Werte, Sperren, Stellen, `LATEST_KINDS`) — so, wie er wartete, ersetzte er beim Dienst, was
 * ein anderes Gerät inzwischen schrieb. Solche (von einer älteren Fassung abgelegt) nimmt der Lernende beim Laden auf.
 */
export async function flushOutbox(holder: Exclude<Holder, { kind: 'local' }>): Promise<number> {
  const all = (await pending(holder)).filter((b) => !LATEST_KINDS.has(b.kind));
  /* 2026-11-09 (Weltkarte) — Durchgänge für sich: ein Dienst vor 0140 lehnt sie ab (409) und hielte sonst die Antworten neben ihnen fest. */
  const waiting = all.filter((b) => b.kind !== 'run');
  let sent = 0;
  for (let at = 0; at < waiting.length; at += 40) {
    const chunk = waiting.slice(at, at + 40);
    const done = await postBatches(holder, chunk);
    for (const id of done.stored) await idbDelete('outbox', outboxKey(holder, id));
    sent += done.stored.length;
  }
  for (const run of all.filter((b) => b.kind === 'run')) {
    try {
      const done = await postBatches(holder, [run]);
      for (const id of done.stored) await idbDelete('outbox', outboxKey(holder, id));
      sent += done.stored.length;
    } catch { /* wartet, bis der Dienst Durchgänge annimmt */ }
  }
  return sent;
}

/*
 * 2026-11-09 (Weltkarte) — WAS DER DIENST SCHON ANNIMMT (`GET /workspace/learn/features`, ohne Anmeldung): Durchgänge erst
 * nach 0140. Einmal je Fenster gefragt; die letzte Antwort bleibt in diesem Browser (ohne Netz gilt sie weiter) —
 * `worldmap/wmFeatures.ts`: bis dahin gibt es für Lernende mit Konto keine Stufen (die Weltkarte zeigt keine Durchgänge).
 */
let features: Promise<{ readonly run: boolean }> | null = null;
export function learnFeatures(): Promise<{ readonly run: boolean }> {
  if (features !== null) return features;
  features = call<{ run?: unknown }>('/workspace/learn/features').then((r) => {
    const run = r.run === true;
    keepServerRuns(run);
    return { run };
  }, () => { features = null; return { run: serverRuns() }; });
  return features;
}

/** Ein Ziel ohne Schlüssel des Bereichs — nur der Halter öffnet, was dorthin geht (die Durchgänge, Entscheidung 9). */
export const holderOnly = (target: Target): Target => ({ areaId: target.areaId, intake: null });

/**
 * 2026-10-28 — NACH DER ZEIT OHNE NETZ: was für Personen in der Ablage wartet, hinaus — gleich, ob dafür noch eine
 * Bibliothek offen ist. Der Dienst nimmt nur, was einer Person dieses Kontos gehört (sonst 403, und es wartet weiter).
 */
export async function flushWaiting(): Promise<number> {
  const roles = new Set<string>();
  for (const key of await idbKeys('outbox', 'r:')) {
    const roleId = key.split(':')[1];
    if (roleId !== undefined && roleId !== '') roles.add(roleId);
  }
  let sent = 0;
  for (const roleId of roles) {
    const holder: Holder = { kind: 'role', roleId, wrapPublicKey: new Uint8Array(0), wrapPrivate: () => Promise.reject(new Error(t('cogitaLearnLogic.learn.notNeeded'))) };
    try { sent += await flushOutbox(holder); } catch { /* später */ }
  }
  return sent;
}

/* -- 2026-11-05 (Durchsicht): was nur in seinem jüngsten Stapel gilt ------------------------------------------ */

/*
 * WERTE, SPERREN, STELLEN: davon behält der Dienst je Halter, Baza und Bereich nur den JÜNGSTEN Stapel (Cogita.cs
 * `Latest`) — jeder ist ein ganzer Stand und ersetzt den vorigen. Vorher schrieb jeder Baustein seinen eigenen, vielleicht
 * alten Stand (eine Erzählung nahm die eben gewählten Abstände weg, die Wahl der Abstände die Punkte der Erzählung), und
 * eine wartende Ablage überschrieb später, was ein anderes Gerät inzwischen schrieb. Jetzt merkt sich der Browser nur,
 * WAS er änderte (je Schlüssel), holt vor dem Senden den Stand des Dienstes, legt seine Änderungen darauf und schickt den
 * ganzen Stand — nur nach einem gelungenen Holen; sonst wartet die Änderung (nie ein alter ganzer Stand in der Ablage).
 */
export const LATEST_KINDS: ReadonlySet<string> = new Set(['position', 'values', 'suspend']);

/** Wie lange nach einem Fehlschlag (kein Netz), bis es noch einmal versucht wird. */
const LATEST_RETRY = 60_000;

/** Was dieser Browser an Werten und Sperren änderte, aber noch nicht beim Dienst ist — je Schlüssel, mit der Zeit der Änderung. */
interface Waiting {
  /** Der neue Wert; `null`: gelöscht. */
  readonly values: Readonly<Record<string, { readonly v: number | null; readonly at: number }>>;
  /** `true`: gesperrt, `false`: wieder gefragt. */
  readonly suspend: Readonly<Record<string, { readonly on: boolean; readonly at: number }>>;
}

const NOTHING_WAITS: Waiting = { values: {}, suspend: {} };
const waits = (w: Waiting): boolean => Object.keys(w.values).length > 0 || Object.keys(w.suspend).length > 0;

/*
 * Ein kleiner Speicher, den alle Lernenden derselben Person und Baza in diesem Browser teilen: `localStorage` (übersteht
 * Neuladen und Schliessen), und geht der nicht, das Gedächtnis dieses Fensters ('' heisst dort: nichts).
 */
const MEMORY = new Map<string, string>();
function keptRead(key: string): string | null {
  if (MEMORY.has(key)) return MEMORY.get(key) ?? null;
  try { return localStorage.getItem(key); } catch { return null; }
}
function keptWrite(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    MEMORY.delete(key);
  } catch {
    MEMORY.set(key, value ?? '');
  }
}

function readWaiting(key: string): Waiting {
  const raw = keptRead(key);
  if (raw === null || raw === '') return NOTHING_WAITS;
  try {
    const d = JSON.parse(raw) as unknown;
    if (!isObject(d)) return NOTHING_WAITS;
    const values: Record<string, { v: number | null; at: number }> = {};
    const suspend: Record<string, { on: boolean; at: number }> = {};
    for (const [k, e] of Object.entries(isObject(d.values) ? d.values : {})) {
      if (isObject(e) && typeof e.at === 'number' && (e.v === null || (typeof e.v === 'number' && Number.isFinite(e.v)))) values[k] = { v: e.v, at: e.at };
    }
    for (const [k, e] of Object.entries(isObject(d.suspend) ? d.suspend : {})) {
      if (isObject(e) && typeof e.at === 'number' && typeof e.on === 'boolean') suspend[k] = { on: e.on, at: e.at };
    }
    return { values, suspend };
  } catch {
    return NOTHING_WAITS;
  }
}

const writeWaiting = (key: string, w: Waiting): void => keptWrite(key, waits(w) ? JSON.stringify(w) : null);

/** Änderungen dazu — je Schlüssel gilt die jüngste. */
function addWaiting(key: string, values: Readonly<Record<string, number | null>>, suspend: Readonly<Record<string, boolean>>, at = Date.now()): void {
  if (Object.keys(values).length === 0 && Object.keys(suspend).length === 0) return;
  const had = readWaiting(key);
  writeWaiting(key, {
    values: { ...had.values, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v, at }])) },
    suspend: { ...had.suspend, ...Object.fromEntries(Object.entries(suspend).map(([k, on]) => [k, { on, at }])) }
  });
}

/** Was mit `sent` beim Dienst ankam, wartet nicht mehr — ausser es änderte sich inzwischen noch einmal. */
function dropWaiting(key: string, sent: Waiting): void {
  if (!waits(sent)) return;
  const had = readWaiting(key);
  const values = { ...had.values };
  const suspend = { ...had.suspend };
  for (const [k, e] of Object.entries(sent.values)) if (values[k]?.at === e.at && values[k]?.v === e.v) delete values[k];
  for (const [k, e] of Object.entries(sent.suspend)) if (suspend[k]?.at === e.at && suspend[k]?.on === e.on) delete suspend[k];
  writeWaiting(key, { values, suspend });
}

/**
 * 2026-12-23 (order C.8: "What has been built stays built") — the building stage of a laboratory (`~labstage.<lab>`, written by
 * `keepModelValues`) only ever rises, wherever it comes from: a stale device's lower stage never replaces a higher one.
 */
const LAB_STAGE_PREFIX = '~labstage.';

/** Änderungen auf einen Stand: `null` löscht; das Datum eines Abzeichens (`~award.…`) bleibt das früheste, woher es auch kommt. */
function withChanges(p: Progress, values: Readonly<Record<string, number | null>>, suspend: Readonly<Record<string, boolean>>): Progress {
  const valueKeys = Object.keys(values);
  const suspendKeys = Object.keys(suspend);
  if (valueKeys.length === 0 && suspendKeys.length === 0) return p;
  let nextValues = p.values;
  if (valueKeys.length > 0) {
    const next: Record<string, number> = { ...p.values };
    for (const [k, v] of Object.entries(values)) {
      if (v === null) { delete next[k]; continue; }
      const had = next[k];
      const known = had !== undefined && Number.isFinite(had);
      next[k] = known && (k.startsWith(AWARD_PREFIX) || k.startsWith('~chapter.') || k.startsWith('~gave.') || k.startsWith('~rules.')) ? Math.min(had, v) : known && k.startsWith(LAB_STAGE_PREFIX) ? Math.max(had, v) : v;
    }
    nextValues = next;
  }
  let nextSuspended = p.suspended;
  if (suspendKeys.length > 0) {
    const next = new Set(p.suspended);
    for (const [k, on] of Object.entries(suspend)) if (on) next.add(k); else next.delete(k);
    nextSuspended = next;
  }
  return { ...p, values: nextValues, suspended: nextSuspended };
}

const withWaiting = (p: Progress, w: Waiting): Progress => (!waits(w) ? p : withChanges(p,
  Object.fromEntries(Object.entries(w.values).map(([k, e]) => [k, e.v])),
  Object.fromEntries(Object.entries(w.suspend).map(([k, e]) => [k, e.on]))));

/** Was sich von `was` zu `next` änderte: neue und andere Werte, `null` für weggefallene. */
function valueChanges(was: Readonly<Record<string, number>>, next: Readonly<Record<string, number>>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(next)) if (was[k] !== v) out[k] = v;
  for (const k of Object.keys(was)) if (!(k in next)) out[k] = null;
  return out;
}

/** Wann eine Kennung entstand (UUIDv7: die ersten 48 Bit, ms) — 0, wenn sie es nicht sagt. */
function idTime(id: string): number {
  const n = Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16);
  return Number.isFinite(n) ? n : 0;
}

/*
 * Je Person und Baza schreibt in diesem Fenster immer nur einer (holen, zusammenlegen, senden; ohne Konto: lesen,
 * zusammenlegen, schreiben) — zwei zugleich gingen vom selben Stand aus, und der später ankommende ersetzte den anderen.
 */
const IN_TURN = new Map<string, Promise<void>>();
function inTurn(key: string, work: () => Promise<void>): Promise<void> {
  const run = (IN_TURN.get(key) ?? Promise.resolve()).then(work, work);
  const tail = run.catch(() => undefined);
  IN_TURN.set(key, tail);
  void tail.then(() => { if (IN_TURN.get(key) === tail) IN_TURN.delete(key); });
  return run;
}

/** Parts that each fit one batch (the service takes 512 KiB sealed). */
function inParts<X>(list: readonly X[], most = 300 * 1024): X[][] {
  const out: X[][] = [];
  let size = most + 1;
  for (const one of list) {
    const bytes = JSON.stringify(one).length * 2;
    if (size + bytes > most) { out.push([]); size = 0; }
    out[out.length - 1]!.push(one);
    size += bytes;
  }
  return out;
}

/** Several batches of answers as one, in their order (`absorb` reads each part alone). */
function joined(bodies: readonly unknown[]): unknown {
  if (bodies.length === 1) return bodies[0];
  const all = (key: string): unknown[] => bodies.flatMap((b) => (isObject(b) && Array.isArray(b[key]) ? b[key] as unknown[] : []));
  return { kind: 'answers', answers: all('answers'), snapshots: all('snapshots'), positions: all('positions'), runs: all('runs') };
}

/** Was ein Browser ohne Konto behält (Ablage `progress`). */
interface LocalKept {
  readonly answers?: AnswerRecord[];
  readonly snapshots?: Snapshot[];
  readonly positions?: FlowPosition[];
  readonly values?: Record<string, number>;
  readonly suspended?: string[];
  readonly runs?: RunRecord[];
}

/** Das Behaltene in einen Stand: Antworten, Momentaufnahmen und Stellen kommen dazu; Werte und Sperren sind die behaltenen. */
function withKept(p: Progress, kept: LocalKept): Progress {
  let out = absorb(p, { kind: 'answers', answers: kept.answers ?? [], snapshots: kept.snapshots ?? [], positions: kept.positions ?? [], runs: kept.runs ?? [] });
  if (kept.values !== undefined) out = absorb(out, { kind: 'values', values: kept.values });
  if (kept.suspended !== undefined) out = absorb(out, { kind: 'suspend', suspended: kept.suspended });
  return out;
}

/** Ein Stand, wie er abgelegt wird. */
const keptOf = (p: Progress): LocalKept => ({
  answers: [...p.answers.values()], snapshots: [...p.snapshots.values()],
  positions: [...p.positions.values()], values: p.values, suspended: [...p.suspended], runs: [...p.runs.values()]
});

/** 2026-12-20 — so lange wartet das Laden über einer Abschrift noch auf das Neue vom Dienst (ms). */
const COPY_WAIT = 1200;

/* -- 2026-11-02: dieselbe Person, mehrere Bausteine — live ----------------------------------------- */

/*
 * AUF EINER SEITE HAT JEDER BAUSTEIN SEINEN EIGENEN LERNENDEN (`useLearner`): die Powtórka, die Punkte, die Statystyki.
 * Was einer festhält, hören die anderen derselben Person in derselben Baza sofort — in diesem Fenster direkt, in anderen
 * Tabs dieses Browsers über einen BroadcastChannel. Sie nehmen es nur in ihren Fortschritt auf (nie noch einmal
 * gesendet). Ohne das hätten zwei Bausteine ohne Konto einander beim Ablegen auch die Antworten überschrieben.
 */
const LIVE = new Map<string, Set<Learner>>();
const LIVE_CHANNEL = 'recreatio-cogita-learn';

/*
 * 2026-11-03 (G) — WAS IN DIESEM FENSTER FESTGEHALTEN WURDE, je Person und Baza (Antworten, Momentaufnahmen, Stellen):
 * ein Lernender, der erst später entsteht — Nauka nach einer Erzählung auf einer Seite —, sieht es beim Laden sofort,
 * auch wenn es noch nicht hinaus ist (der Lernende der Seite schickt beim Gehen, der neue lädt vielleicht schon).
 */
const SESSION = new Map<string, { answers: AnswerRecord[]; snapshots: Snapshot[]; positions: FlowPosition[]; runs: RunRecord[] }>();
function remember(key: string, add: { answers?: readonly AnswerRecord[]; snapshots?: readonly Snapshot[]; positions?: readonly FlowPosition[]; runs?: readonly RunRecord[] }): void {
  const s = SESSION.get(key) ?? { answers: [], snapshots: [], positions: [], runs: [] };
  s.answers.push(...(add.answers ?? []));
  s.runs.push(...(add.runs ?? []));
  s.snapshots.push(...(add.snapshots ?? []));
  s.positions.push(...(add.positions ?? []));
  if (s.answers.length > 4000) s.answers.splice(0, s.answers.length - 4000);
  if (s.snapshots.length > 4000) s.snapshots.splice(0, s.snapshots.length - 4000);
  if (s.positions.length > 400) s.positions.splice(0, s.positions.length - 400);
  SESSION.set(key, s);
}
let channel: BroadcastChannel | null | undefined;

function liveChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  try {
    channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(LIVE_CHANNEL) : null;
  } catch {
    channel = null;
  }
  channel?.addEventListener('message', (e: MessageEvent) => {
    const d: unknown = e.data;
    if (!isObject(d) || typeof d.who !== 'string' || !Array.isArray(d.answers)) return;
    for (const one of LIVE.get(d.who) ?? []) one.hear(d.answers, Array.isArray(d.snapshots) ? d.snapshots : [], Array.isArray(d.positions) ? d.positions : [], d.values, d.suspended, Array.isArray(d.runs) ? d.runs : []);
  });
  return channel;
}

/* -- 2026-12-26: der eigene Fortschritt in einer ANDEREN Baza, ohne sie zu laden ------------------------------------- */

export interface OwnRead {
  /** Eigene Antworten (vielleicht auch ältere als gefragt, und doppelte: wer zählt, zählt jede einmal). */
  readonly answers: readonly AnswerRecord[];
  /** Die Stellen, soweit gefragt (`position`) — zusammengeführt. */
  readonly places: ReadonlyMap<string, FlowPosition>;
  /** 2026-12-26 — Werte (auch die Zeichen gewonnener Türme) und Sperren, soweit gefragt (`values`, `suspend`). */
  readonly values: Readonly<Record<string, number>>;
  readonly suspended: ReadonlySet<string>;
  /** Bis hierher gelesen — ab hier fragt das nächste Mal (`''`: hier gibt es keine Zeit, immer alles). */
  readonly now: string;
  /** Der jüngste Stapel je Art, den der Dienst gab (seine Zeit). */
  readonly newest: ReadonlyMap<string, string>;
  /** Der Halter hat dort irgendetwas (soweit gefragt). */
  readonly any: boolean;
}

/** Beim Dienst noch einmal ab so viel früher: Stapel desselben Augenblicks (wie `learnerCopy.ts`). */
const readFrom = (since: string): string => { const at = Date.parse(since); return Number.isFinite(at) ? askSince({ since }) : since; };

/**
 * WAS EIN HALTER IN EINER BAZA HAT, OHNE SIE ZU LADEN — für das, was eine andere Welt beweist, und für die Bilder der Türme. Nur gelesen:
 * nichts wird gemerkt, nichts verlässt die Ablage. Von Anfang an (`since` null) zuerst die Abschrift dieses Geräts, dann nur, was seither
 * kam; dazu, was hier noch wartet. Geöffnet wird nur, was gefragt ist (jedes Öffnen kostet eine Rechnung mit dem privaten Schlüssel).
 * `null`: der Dienst war nicht zu erreichen, oder `going` sagte unterwegs nein — dann gilt, was vorher galt.
 */
export async function readOwn(holder: Holder, libraryId: string, kinds: readonly BatchKind[], since: string | null, going: () => boolean = () => true): Promise<OwnRead | null> {
  const want = new Set<string>(kinds);
  const answers: AnswerRecord[] = [];
  let places: ReadonlyMap<string, FlowPosition> = new Map();
  let latest: Progress = EMPTY_PROGRESS;
  let any = false;
  const take = (body: unknown) => {
    if (!isObject(body) || body.orbis !== undefined) return;
    if (want.has('answers')) for (const raw of Array.isArray(body.answers) ? body.answers : []) { const one = readAnswer(raw); if (one !== null) answers.push(one); }
    if (want.has('position')) places = absorb({ ...EMPTY_PROGRESS, positions: places }, { kind: 'position', positions: body.positions }).positions;
    if (want.has('values')) latest = absorb(latest, { kind: 'values', values: body.values });
    if (want.has('suspend')) latest = absorb(latest, { kind: 'suspend', suspended: body.suspended });
    any ||= ['answers', 'runs', 'positions', 'suspended'].some((k) => Array.isArray(body[k]) && (body[k] as unknown[]).length > 0) || (isObject(body.values) && Object.keys(body.values).length > 0);
  };
  const here = SESSION.get(`${libraryId}|${holderKey(holder)}`);
  if (holder.kind === 'local') {
    take(await idbGet<LocalKept>('progress', `local:${libraryId}:${holderKey(holder)}`));
    if (here !== undefined) take(here);
    return { answers, places, values: latest.values, suspended: latest.suspended, now: '', newest: new Map(), any };
  }
  let from = since;
  /* Die Abschrift ist geöffnet: aus ihr kostet eine Antwort nichts. Stellen gibt es beim Dienst nur in einem Stapel — die holt man ganz. */
  if (from === null && want.has('answers') && holder.kind === 'role') {
    const copy = await openLearnerCopy<LocalKept>(libraryId, holderKey(holder));
    if (copy !== null) { take({ ...copy.kept, positions: [] }); from = copy.since; }
  }
  const newest = new Map<string, string>();
  let now: string;
  try {
    const read = await allPages((after) => { if (!going()) throw new Unasked(); return loadOwnBatches(holder, libraryId, from === null ? null : readFrom(from), after, kinds); }, async (batches) => {
      for (const batch of batches) {
        if (!want.has(batch.kind)) continue;
        any = true;
        if (batch.createdAt > (newest.get(batch.kind) ?? '')) newest.set(batch.kind, batch.createdAt);
        if (batch.kind !== 'answers' && batch.kind !== 'position' && batch.kind !== 'values' && batch.kind !== 'suspend') continue;
        if (!going()) throw new Unasked();
        const body = await openOwn(holder, batch);
        if (body !== null) take(body);
      }
    });
    if (!read.complete) return null;
    now = read.now;
  } catch (e) {
    if (e instanceof WorkspaceError || e instanceof Unasked) return null;
    throw e;
  }
  for (const batch of await pending(holder)) {
    if (batch.libraryId !== libraryId || !want.has(batch.kind)) continue;
    any = true;
    if (batch.kind !== 'answers') continue;
    const body = await openOwn(holder, queuedAsStored(batch));
    if (body !== null) take(body);
  }
  if (here !== undefined) take(here);
  return { answers, places, values: latest.values, suspended: latest.suspended, now, newest, any };
}
class Unasked extends Error {}

/** Kam in dieser Baza seither etwas dazu, wovon Türme abhängen (Antworten, Durchgänge, Werte, Sperren)? `null`: nicht zu erfahren. */
export async function newerThere(holder: Exclude<Holder, { kind: 'local' }>, libraryId: string, since: string): Promise<boolean | null> {
  const kinds = ['answers', 'run', 'values', 'suspend'] as const;
  try {
    const page = await loadOwnBatches(holder, libraryId, since === '' ? null : since, null, kinds);
    /* Mehr als eine Seite: etwas kam dazu (oder eine andere Person lernte viel — dann wird einmal zu oft gerechnet). */
    return page.more === true || (page.batches ?? []).some((b) => (kinds as readonly string[]).includes(b.kind) && b.createdAt > since);
  } catch (e) {
    if (e instanceof WorkspaceError) return null;
    throw e;
  }
}

/**
 * EIN BILD DER TÜRME ABLEGEN, OHNE DASS DIE WELT OFFEN IST (`worlds/run.ts`) — in den eigenen Bereich, nie in den einer Klasse: dort sähe
 * es aus, als hätte der Lernende eben gelernt. Der Dienst behält je Bereich nur den jüngsten Stapel der Stellen: was in DIESEM Bereich schon
 * liegt, geht unverändert wieder mit. `false`: es ging nicht; das alte Bild gilt weiter.
 */
export function keepPictureIn(holder: Exclude<Holder, { kind: 'local' }>, libraryId: string, target: Target, picture: string): Promise<boolean> {
  let went = false;
  return inTurn(`${libraryId}|${holderKey(holder)}`, async () => {
    let places = EMPTY_PROGRESS;
    /* Jünger als jedes, das irgendwo liegt (die Uhr eines anderen Geräts geht vielleicht vor). */
    let at = Date.now();
    try {
      const read = await allPages((after) => loadOwnBatches(holder, libraryId, null, after, ['position']), async (batches) => {
        for (const batch of batches) {
          if (batch.kind !== 'position') continue;
          const mine = batch.areaId.toLowerCase() === target.areaId.toLowerCase();
          const body = await openOwn(holder, batch);
          /* Was hier liegt und nicht aufgeht, darf nicht ersetzt werden. */
          if (body === null) { if (mine) throw new Unasked(); continue; }
          at = Math.max(at, (absorb(EMPTY_PROGRESS, body).positions.get(PICTURE_FLOW)?.at ?? 0) + 1);
          if (mine) places = absorb(places, body);
        }
      });
      if (!read.complete) return;
      places = absorb(places, { kind: 'position', positions: [{ flow: PICTURE_FLOW, step: '', visited: [], at, picture }] });
      const body: BatchBody = { v: 1, kind: 'position', positions: placesToSend([...places.positions.values()]) };
      went = (await postBatches(holder, [await sealBatch(libraryId, holder, target, body)])).stored.length > 0;
    } catch (e) {
      if (!(e instanceof WorkspaceError || e instanceof Unasked)) throw e;
    }
  }).then(() => went);
}

/**
 * HAT DIESER HALTER DORT JE ETWAS GETAN? (`null`: nicht zu erfahren.) Zuerst die Arten, von denen es wenige gibt (wer eine Karte je öffnete,
 * hat Werte), erst dann die Antworten; geöffnet wird nichts.
 */
export async function answeredThere(holder: Holder, libraryId: string): Promise<boolean | null> {
  if (holder.kind === 'local') return (await readOwn(holder, libraryId, ['answers', 'position', 'run', 'values', 'suspend'], null))?.any ?? null;
  if (SESSION.has(`${libraryId}|${holderKey(holder)}`) || (await pending(holder)).some((b) => b.libraryId === libraryId)) return true;
  try {
    for (const kinds of [['values', 'suspend', 'position', 'run'], ['answers', 'snapshots']] as const) {
      const page = await loadOwnBatches(holder, libraryId, null, null, kinds);
      if (Array.isArray(page.batches) && page.batches.length > 0) return true;
      /* Eine ganze Seite nur von anderen Personen des Kontos: nicht zu sagen — das hält niemanden auf. */
      if (page.more === true) return null;
    }
    return false;
  } catch (e) {
    if (e instanceof WorkspaceError) return null;
    throw e;
  }
}

/** Wie lange frische Antworten höchstens warten, bis sie hinausgehen (die Lehrerin, ein anderes Gerät sehen sie dann). */
const IDLE_FLUSH = 20_000;
/** 2026-12-26 — so oft geht ein Bild der Türme höchstens hinaus, wenn weder ein Turm gewonnen noch gefallen ist. */
const PICTURE_EVERY = 5 * 60_000;

/* -- Ein Lernender in einer Bibliothek ------------------------------------------------------------ */

/** 2026-12-26 (4d) — WAS EIN LERNENDER AUS ANDEREN WELTEN MITBRINGT (`worlds/cut/fromLearner.ts`; die Regeln: `worlds/cut/from.ts`). */
export interface Brings {
  /** Das Eigene hier und das von dort, zusammen — dasselbe Objekt, solange sich nichts geändert hat. */
  readonly view: (mine: Progress) => Progress;
  /** Das Eigene wuchs um diesen Stapel. */
  readonly grew: (had: Progress, now: Progress, body: unknown) => void;
  /** Was zu diesen Änderungen dazugehört, damit das Alte von dort sie nicht wieder aufhebt. */
  readonly marks: (next: Progress, values: Readonly<Record<string, number | null>>, suspend: Readonly<Record<string, boolean>>) => Readonly<Record<string, number>>;
  /** Laden, was dort liegt; wirft, wenn es nicht zu erfahren ist. `target`: wohin, was dort noch wartet. */
  readonly load: (target: Target | null) => Promise<void>;
  /** … bis zum Ende geholt? */
  readonly loadWhole: () => Promise<boolean>;
  /** … und auf diesem Gerät abgelegt? */
  readonly keepHere: () => Promise<boolean>;
  /** Bis wohin alles zusammen gelesen ist. */
  readonly seen: (here: string) => string;
  readonly listen: (changed: (() => void) | null) => void;
}

/**
 * DER LERNENDE — sein Fortschritt in einer Bibliothek, wie er im Browser
 * offen liegt, und was noch hinaus muss. Antworten werden gesammelt und in
 * Stapeln versiegelt (`flush`); geht das Netz nicht, warten sie in der Ablage.
 */
export class Learner {
  /** Was in DIESER Baza liegt: nur das wird je gesendet, abgelegt und mit dem Dienst verglichen. */
  private stored: Progress = EMPTY_PROGRESS;
  /**
   * SEIN FORTSCHRITT. 2026-12-26 (4d) — in einer Welt, die aus einer anderen kam: dazu, was er dort beantwortet hat (`brings`). Das ist nur
   * eine Ansicht: nie geht sie hinaus, und nie in die Abschrift.
   */
  get progress(): Progress { return this.brings === null ? this.stored : this.brings.view(this.stored); }
  set progress(p: Progress) { this.stored = p; }
  /** Was er aus den Welten mitbringt, aus denen diese kam (`worlds/cut/fromLearner.ts` bringAlong; vor dem Laden gesetzt). */
  brings: Brings | null = null;
  /** Woran das letzte Holen scheiterte (`null`: es gelang). */
  missed: WorkspaceError | null = null;
  /** Dazu, was eben kam — auch in die Ansicht, ohne sie ganz neu zu rechnen (jede Antwort). */
  private takeIn(body: unknown): void {
    const had = this.stored;
    this.stored = absorb(had, body);
    this.brings?.grew(had, this.stored, body);
  }
  /** 2026-11-05 — während `load`: wie viele Stapel schon geöffnet sind und wie viele es sind (`null`: noch unbekannt). */
  onLoad?: (done: number, total: number | null) => void;
  private since: string | null = null;
  private fresh: AnswerRecord[] = [];
  private freshSnapshots = new Map<string, Snapshot>();
  private readonly listeners = new Set<() => void>();
  /** Wie viele Antworten nicht hinaus konnten und in der Ablage warten. */
  waiting = 0;
  /**
   * 2026-12-03 (Eigentümer: „die Fortschritte werden nicht gespeichert") — DER DIENST NIMMT DIE ANTWORTEN NICHT (ein Nein, nicht
   * fehlendes Netz) und kein Ausweichort half: sein Grund. Dann warten sie nur in diesem Browser — das soll man sehen
   * (`LearnerLine`), statt es auf einem anderen Gerät zu merken. `null`: zuletzt ging es (oder es fehlte nur das Netz).
   */
  problem: string | null = null;

  /** Nach einem Fehlschlag beim Senden: ein Nein des Dienstes merken (fehlendes Netz nicht). */
  private refused(e: unknown): void {
    if (e instanceof WorkspaceError && !(e instanceof Unreachable)) this.problem = e.message;
  }

  /**
   * `target`: wohin die Antworten gehen. 2026-11-01 — `fallback`: wohin, wenn der Dienst den Bereich nicht nimmt
   * (`answersTo.ts`) — dann wechselt `target` dorthin, und was schon für den alten Bereich wartete, wird neu
   * versiegelt (`retarget`).
   */
  constructor(readonly libraryId: string, readonly holder: Holder, public target: Target | null, private fallback: Target | null = null) {}

  /**
   * 2026-12-20 — WOHIN DIE ANTWORTEN GEHEN, wird gefragt, während der Fortschritt lädt (`useLearner`): gelernt wird schon, hinaus geht
   * nichts, bevor es feststeht (`known`) — der Dienst sagt es, ohne Netz die Abschrift. `early`: was die Abschrift sofort sagt; es gilt
   * nur, wenn der Tab vorher verschwindet (`flush(true)`), damit keine Antwort verloren geht.
   */
  private aimed: Promise<void> = Promise.resolve();
  known = true;
  aim(where: Promise<{ readonly target: Target | null; readonly fallback: Target | null }>, early?: Promise<{ readonly target: Target | null; readonly fallback: Target | null }>): Promise<void> {
    this.known = false;
    const set = (to: { readonly target: Target | null; readonly fallback: Target | null }) => { this.target = to.target; this.fallback = to.fallback; };
    early?.then((to) => { if (!this.known) set(to); }, () => undefined);
    this.aimed = where.then((to) => { set(to); this.known = true; this.changed(); });
    return this.aimed;
  }

  /**
   * 2026-11-01 — DER DIENST NIMMT DEN BEREICH NICHT („area"): der Lernende gehört nicht dazu. Die Antworten gehen
   * an den Ausweichort, auch die schon wartenden — der Halter öffnet seine eigenen Stapel und versiegelt sie neu.
   */
  private async retarget(): Promise<boolean> {
    const fallback = this.fallback;
    if (this.holder.kind === 'local' || this.target === null || fallback === null) return false;
    const holder = this.holder;
    const from = this.target.areaId;
    this.target = fallback;
    this.fallback = null;
    for (const batch of await pending(holder)) {
      if (batch.areaId !== from) continue;
      const body = await openOwn(holder, queuedAsStored(batch));
      if (body !== null) {
        const again = await sealBatch(batch.libraryId, holder, batch.kind === 'run' ? holderOnly(fallback) : fallback, body as BatchBody);
        await idbPut('outbox', outboxKey(holder, again.batchId), again);
      }
      await idbDelete('outbox', outboxKey(holder, batch.batchId));
    }
    try { await flushOutbox(holder); } catch { /* später */ }
    this.waiting = (await pending(holder)).length;
    this.changed();
    return true;
  }

  /** Wer zuhört, gehört zu den Lernenden dieser Person in dieser Baza, die einander live hören. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.brings?.listen(() => this.changed());
      const key = this.liveKey();
      const set = LIVE.get(key) ?? new Set<Learner>();
      set.add(this);
      LIVE.set(key, set);
      liveChannel();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.brings?.listen(null);
      const set = LIVE.get(this.liveKey());
      set?.delete(this);
      if (set !== undefined && set.size === 0) LIVE.delete(this.liveKey());
    };
  }

  private changed(): void {
    if (this.depth > 0) { this.dirty = true; return; }
    for (const one of this.listeners) one();
  }

  private depth = 0;
  private dirty = false;
  private said: { answers: AnswerRecord[]; snapshots: Snapshot[] } = { answers: [], snapshots: [] };

  /**
   * 2026-12-20 — MEHRERES ALS EINES: eine Antwort zählt oft für mehrere Karten (`answerEvidence`). Wer zuhört, hört es einmal, die
   * anderen Bausteine und Tabs bekommen eine Nachricht.
   */
  together<T>(work: () => T): T {
    this.depth += 1;
    try { return work(); } finally {
      this.depth -= 1;
      if (this.depth === 0) {
        const { answers, snapshots } = this.said;
        this.said = { answers: [], snapshots: [] };
        if (this.dirty) { this.dirty = false; this.changed(); }
        this.tell(answers, snapshots);
      }
    }
  }

  private liveKey(): string { return `${this.libraryId}|${holderKey(this.holder)}`; }

  /**
   * 2026-11-02 — den anderen Lernenden derselben Person sagen, was eben dazukam (2026-11-03: auch eine neue Stelle;
   * 2026-11-05 (Durchsicht): auch geänderte Werte und Sperren — `null`: gelöscht).
   */
  private tell(answers: readonly AnswerRecord[], snapshots: readonly Snapshot[], positions: readonly FlowPosition[] = [],
    values: Readonly<Record<string, number | null>> = {}, suspended: Readonly<Record<string, boolean>> = {}, runs: readonly RunRecord[] = []): void {
    const changes = Object.keys(values).length > 0 || Object.keys(suspended).length > 0;
    if (this.depth > 0 && positions.length === 0 && runs.length === 0 && !changes) { this.said.answers.push(...answers); this.said.snapshots.push(...snapshots); return; }
    if (answers.length === 0 && positions.length === 0 && runs.length === 0 && !changes) return;
    remember(this.liveKey(), { answers, snapshots, positions, runs });
    for (const other of LIVE.get(this.liveKey()) ?? []) if (other !== this) other.hear(answers, snapshots, positions, values, suspended, runs);
    try { liveChannel()?.postMessage({ who: this.liveKey(), answers, snapshots, positions, ...(runs.length > 0 ? { runs } : {}), ...(changes ? { values, suspended } : {}) }); } catch { /* ein anderer Tab hört es beim nächsten Laden */ }
  }

  /** 2026-11-02 — was ein anderer Lernender derselben Person festhielt: nur aufnehmen, nicht senden. */
  hear(answers: readonly unknown[], snapshots: readonly unknown[], positions: readonly unknown[] = [], values?: unknown, suspended?: unknown, runs: readonly unknown[] = []): void {
    /* 2026-11-09 (Weltkarte) — ein Durchgang, den ein anderer Baustein derselben Person eben festhielt. */
    const newRuns = runs.filter((r) => isObject(r) && typeof r.id === 'string' && !this.stored.runs.has(r.id));
    if (newRuns.length > 0) { this.takeIn({ kind: 'run', runs: newRuns }); this.changed(); }
    const fresh = answers.filter((a) => isObject(a) && typeof a.id === 'string' && !this.stored.answers.has(a.id));
    const moved = positions.filter((p) => isObject(p) && typeof p.flow === 'string' && typeof p.at === 'number' && (this.stored.positions.get(p.flow)?.at ?? -1) < p.at);
    /* 2026-11-05 (Durchsicht) — auch Werte und Sperren: sonst schriebe dieser Baustein beim nächsten Mal seinen alten Stand. */
    const vals: Record<string, number | null> = {};
    if (isObject(values)) for (const [k, v] of Object.entries(values)) if (v === null || (typeof v === 'number' && Number.isFinite(v))) vals[k] = v;
    const sus: Record<string, boolean> = {};
    if (isObject(suspended)) for (const [k, on] of Object.entries(suspended)) if (typeof on === 'boolean') sus[k] = on;
    const next = withChanges(this.stored, vals, sus);
    const changes = Object.keys(vals).some((k) => next.values[k] !== this.stored.values[k]) || Object.keys(sus).some((k) => next.suspended.has(k) !== this.stored.suspended.has(k));
    if (fresh.length === 0 && moved.length === 0 && !changes) return;
    if (changes) this.stored = next;
    if (fresh.length > 0 || moved.length > 0) this.takeIn({ kind: 'answers', answers: fresh, snapshots, positions: moved });
    this.changed();
  }

  private idle: ReturnType<typeof setTimeout> | null = null;

  /** 2026-11-02 — frische Antworten gehen spätestens nach `IDLE_FLUSH` hinaus, nicht erst nach zwanzig. */
  private flushSoon(): void {
    if (this.idle !== null) return;
    const timer = setTimeout(() => { this.idle = null; void this.flush().catch(() => undefined); }, IDLE_FLUSH);
    (timer as unknown as { unref?: () => void }).unref?.();
    this.idle = timer;
  }

  private localKey(): string { return `local:${this.libraryId}:${holderKey(this.holder)}`; }

  /** 2026-11-05 (Durchsicht) — wo die geänderten Werte und Sperren warten (alle Lernenden dieser Person und Baza hier). */
  private waitKey(): string { return `cg-wait:${this.libraryId}:${holderKey(this.holder)}`; }

  /** 2026-11-05 (Durchsicht) — je Art „nur der jüngste": die Zeit des jüngsten Stapels, den das Holen sah (ms). */
  private readonly latestAt = new Map<string, number>();

  /**
   * Was der Dienst seit dem letzten Holen hat (alle Arten), in den Fortschritt. 2026-11-05 (Durchsicht): ALLE SEITEN; Stapel
   * für Stapel in den JETZIGEN Stand (eine Antwort, die während des Holens kam, bleibt), und auf Werte und Sperren des
   * Dienstes gleich wieder, was hier noch wartet. `true`: bis zum Ende gelesen.
   */
  private async pull(): Promise<boolean> {
    if (this.holder.kind === 'local') return true;
    const holder = this.holder;
    /* 2026-11-05 — wie weit das Laden ist (der Kreis über dem Krajobraz): geöffnet / insgesamt (sonst unbekannt). */
    let total: number | null = null;
    let opened = 0;
    this.onLoad?.(0, null);
    const { now, complete } = await allPages(async (after) => { const page = await loadOwnBatches(holder, this.libraryId, this.since, after); if (after === null && typeof page.total === 'number') total = page.total; return page; }, async (batches) => {
      /* 2026-12-27 — the answers of a page go in at once: every batch alone copied all answers again (thousands of batches, thousands of answers). */
      let many: unknown[] = [];
      const takeMany = () => { if (many.length > 0) this.stored = step('answers-in', () => absorb(this.stored, joined(many))); many = []; };
      for (const batch of batches) {
        opened += 1;
        if (opened % 25 === 0) this.onLoad?.(opened, total);
        const body = await openOwn(holder, batch);
        if (body === null) continue;
        if (!LATEST_KINDS.has(batch.kind)) { many.push(body); continue; }
        takeMany();
        this.stored = absorb(this.stored, body);
        const at = Date.parse(batch.createdAt);
        if (Number.isFinite(at) && at > (this.latestAt.get(batch.kind) ?? 0)) this.latestAt.set(batch.kind, at);
        if (batch.kind !== 'position') this.stored = withWaiting(this.stored, readWaiting(this.waitKey()));
      }
      takeMany();
    });
    if (this.since === null && complete) this.wholeAt = Date.now();
    this.since = now;
    this.onLoad?.(opened, total ?? opened);
    return complete;
  }

  /** Laden: was dieser Browser hat, dann was der Dienst seither hat, dann was noch wartet. Mit `brings` auch dies, und nur beides zusammen. */
  async load(): Promise<void> { await Promise.all([this.loadMine(), this.brings?.load(this.target)]); }

  private async loadMine(): Promise<void> {
    if (this.holder.kind === 'local') {
      /* 2026-11-05 (Durchsicht) — in den jetzigen Stand (was ein anderer Baustein schon sagte, bleibt), dazu, was noch nicht abgelegt ist. */
      const kept = await idbGet<LocalKept>('progress', this.localKey());
      if (kept !== null) this.stored = withKept(this.stored, kept);
      const places = this.pendingPositions();
      if (places.length > 0) { this.stored = absorb(this.stored, { kind: 'position', positions: places }); this.positionsDirty = true; }
      this.stored = withWaiting(this.stored, readWaiting(this.waitKey()));
      this.changed();
      if (this.latestWaits()) void this.syncLatest().catch(() => undefined);
      return;
    }
    /*
     * 2026-12-20 — ZUERST DIE ABSCHRIFT (`learnerCopy.ts`): der geöffnete Fortschritt von zuletzt, dazu, was hier noch wartet. Der Dienst
     * sagt zugleich, was seither kam; darauf wird nur kurz gewartet (`COPY_WAIT`) — kommt es später (ein schwaches Netz, keines), kommt
     * es eben in den laufenden Stand.
     */
    const copy = this.since !== null || this.holder.kind !== 'role' ? null : await openLearnerCopy<LocalKept>(this.libraryId, holderKey(this.holder));
    if (copy === null) { await this.settle(await this.pullQuietly(), false); return; }
    this.stored = withKept(this.stored, copy.kept);
    for (const [kind, at] of Object.entries(copy.latest)) this.latestAt.set(kind, at);
    this.since = askSince(copy);
    this.wholeAt = copy.wholeAt;
    await this.settle(false, true);
    const rest = this.pullQuietly().then((pulled) => this.settle(pulled, false));
    rest.catch(() => undefined);
    await Promise.race([rest, new Promise((done) => setTimeout(done, COPY_WAIT))]);
  }

  /**
   * 2026-12-20 — DER GANZE FORTSCHRITT JETZT AUF DIESES GERÄT (`worldOffline.ts`): geholt, was fehlt, und abgelegt; was hier noch wartete,
   * geht dabei hinaus. `false`: er ist nicht ganz geholt (kein Netz) oder darf hier nicht liegen.
   */
  async keepHere(): Promise<boolean> {
    const holder = this.holder;
    if (holder.kind !== 'role') return false;
    if (!await this.loadWhole() || this.since === null || !(await this.brings?.keepHere() ?? true)) return false;
    const who = holderKey(holder);
    await keepLearnerCopy<LocalKept>(this.libraryId, who, { v: 1, since: this.since, wholeAt: this.wholeAt, latest: Object.fromEntries(this.latestAt), kept: keptOf(this.stored) });
    return await openLearnerCopy<LocalKept>(this.libraryId, who) !== null;
  }

  /** 2026-12-26 — DER GANZE FORTSCHRITT, bis zum Ende geholt; `false`: der Dienst war nicht zu erreichen, es gilt, was dieses Gerät hat. */
  async loadWhole(): Promise<boolean> {
    if (this.since === null) await this.load();
    const pulled = await this.pullQuietly();
    await this.settle(pulled, false);
    return pulled && (await this.brings?.loadWhole() ?? true);
  }

  /** Holen; ohne Netz bleibt, was schon da ist (`false`). */
  private async pullQuietly(): Promise<boolean> {
    try {
      const whole = await this.pull();
      this.missed = null;
      return whole;
    } catch (e) {
      if (!(e instanceof WorkspaceError)) throw e;
      this.missed = e;
      return false;
    }
  }

  /** 2026-12-20 — wann der ganze Fortschritt zuletzt geholt war (ms), und ob seit der letzten Abschrift etwas kam. */
  private wholeAt = 0;

  /** Die Abschrift dieses Standes ablegen, in einem ruhigen Augenblick; alle zwei Wochen der ganze Fortschritt neu, für das nächste Mal. */
  private keepCopySoon(): void {
    const { holder, since } = this;
    if (holder.kind !== 'role' || since === null) return;
    const who = holderKey(holder);
    ahead([{
      key: `learner-copy:${this.libraryId}:${who}:${since}`, kind: 'work', when: 'idle',
      run: async () => {
        await keepLearnerCopy<LocalKept>(this.libraryId, who, { v: 1, since, wholeAt: this.wholeAt, latest: Object.fromEntries(this.latestAt), kept: keptOf(this.stored) });
        if (!stale({ wholeAt: this.wholeAt })) return;
        const again = new Learner(this.libraryId, holder, null);
        if (!await again.pull()) return;
        again.wholeAt = Date.now();
        this.wholeAt = again.wholeAt;
        await keepLearnerCopy<LocalKept>(this.libraryId, who, { v: 1, since: again.since ?? since, wholeAt: again.wholeAt, latest: Object.fromEntries(again.latestAt), kept: keptOf(again.progress) });
      }
    }]);
  }

  /**
   * Nach dem Holen (`pulled`: es gelang): was hier noch wartet, in den Stand. `early` — über der Abschrift, bevor der Dienst geantwortet
   * hat: nur gerechnet, nichts verlässt die Ablage, nichts geht hinaus.
   */
  private async settle(pulled: boolean, early: boolean): Promise<void> {
    const holder = this.holder;
    if (holder.kind === 'local') return;
    if (pulled) this.keepCopySoon();
    for (const batch of await pending(holder)) {
      /* 2026-11-05 (Durchsicht) — nur, was zu dieser Baza gehört: die Ablage hält die Stapel des Halters in allen Bazy. */
      if (batch.libraryId !== this.libraryId) continue;
      if (early && LATEST_KINDS.has(batch.kind)) continue;
      const body = await openOwn(holder, queuedAsStored(batch));
      if (body === null) continue;
      if (!LATEST_KINDS.has(batch.kind)) { this.stored = absorb(this.stored, body); continue; }
      this.adoptQueued(batch, body, pulled);
      if (pulled) await idbDelete('outbox', outboxKey(holder, batch.batchId));
    }
    /* 2026-11-04 (Prompt 13) — Stellen, die dieser Browser festhielt, aber vielleicht noch nicht hinausgingen (Neuladen, Tab zu). */
    const kept = this.pendingPositions();
    if (kept.length > 0) { this.stored = absorb(this.stored, { kind: 'position', positions: kept }); this.positionsDirty = true; }
    /* 2026-11-03 (G) — was in diesem Fenster schon festgehalten wurde (auch noch nicht hinaus). */
    const here = SESSION.get(this.liveKey());
    if (here !== undefined) this.stored = absorb(this.stored, { kind: 'answers', answers: here.answers, snapshots: here.snapshots, positions: here.positions, runs: here.runs });
    this.stored = withWaiting(this.stored, readWaiting(this.waitKey()));
    this.waiting = (await pending(holder)).length;
    this.changed();
    if (!early) void this.flush().catch(() => undefined);
  }

  /**
   * 2026-11-05 (Durchsicht) — EIN ALTER STAPEL „NUR DER JÜNGSTE" IN DER ABLAGE (eine ältere Fassung legte ihn ab, als das
   * Netz fehlte): er geht nie so hinaus. Was er änderte, wird zur wartenden Änderung — `pulled`: nach einem gelungenen
   * Holen (dann verlässt er die Ablage); sonst nur hier gerechnet, und er wartet weiter. Stellen wachsen nur
   * (`mergePosition`); Werte kommen dazu, andere ändert er nur, wenn er jünger ist als der Stand des Dienstes (ein
   * Abzeichen: das früheste Datum); Sperren nur, wenn er jünger ist; gelöscht wird nichts.
   */
  private adoptQueued(batch: SealedBatch, body: unknown, pulled: boolean): void {
    if (!isObject(body)) return;
    const newer = !pulled || idTime(batch.batchId) > (this.latestAt.get(batch.kind) ?? 0);
    if (batch.kind === 'position') {
      const list = (Array.isArray(body.positions) ? body.positions : [])
        .filter((p): p is FlowPosition => isObject(p) && typeof p.flow === 'string' && typeof p.step === 'string' && typeof p.at === 'number');
      if (list.length === 0) return;
      this.stored = absorb(this.stored, { kind: 'position', positions: list });
      if (pulled) { for (const p of list) this.keepPending(p); this.positionsDirty = true; }
      return;
    }
    const values: Record<string, number> = {};
    const suspend: Record<string, boolean> = {};
    /* 2026-12-23 — a laboratory's stage the service holds lower than this device: sent again, so that it rises there too. */
    const higher: Record<string, number> = {};
    if (batch.kind === 'values' && isObject(body.values)) {
      for (const [k, v] of Object.entries(body.values)) {
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        const had = this.stored.values[k];
        if (k.startsWith(LAB_STAGE_PREFIX)) {
          if (had === undefined || v > had) values[k] = v;
          else if (pulled && v < had) higher[k] = had;
          continue;
        }
        if (had !== v && (had === undefined || newer || (k.startsWith(AWARD_PREFIX) && v < had))) values[k] = v;
      }
    }
    if (batch.kind === 'suspend' && newer && Array.isArray(body.suspended)) {
      for (const k of body.suspended) if (typeof k === 'string' && !this.stored.suspended.has(k)) suspend[k] = true;
    }
    if (pulled && Object.keys(higher).length > 0) addWaiting(this.waitKey(), higher, {}, Date.now());
    if (pulled) addWaiting(this.waitKey(), values, suspend, idTime(batch.batchId) || Date.now());
    this.stored = withChanges(this.stored, values, suspend);
  }

  /**
   * 2026-11-02 — WAS ANDERE GERÄTE INZWISCHEN SANDTEN (eine Anzeige auf dem Fernseher, gelernt wird am Telefon): nur
   * mit Konto oder Platz — im Browser ohne Konto gibt es nichts anderswo, und `load` ersetzte dort den Stand.
   */
  async refresh(): Promise<void> {
    if (this.holder.kind === 'local') return;
    await this.load();
  }

  /**
   * 2026-10-27 — OHNE NETZ: die Antworten, die eine Abschrift für die Zeit ohne Netz mitbrachte (`offline.ts`). Sie
   * liegen schon beim Dienst — hier nur zum Rechnen (Sperre, Kenntnis), nie noch einmal gesendet; dieselbe Kennung
   * aus dem Dienst ersetzt sie später.
   */
  remember(answers: readonly AnswerRecord[]): void {
    if (answers.length === 0) return;
    this.stored = absorb(this.stored, { kind: 'answers', answers, snapshots: [] });
    this.changed();
  }

  /**
   * 2026-10-29 — ANTWORTEN AUS DEM EIGENEN JSON (`progressJson.ts`): ein Stapel wie jeder andere — versiegelt
   * für diesen Halter (und die Annahme des Kurses), über die Ablage, wenn das Netz fehlt. Nur in den eigenen
   * Fortschritt: der Lernende ist der, der importiert; was schon da war, hat der Plan vorher ausgelassen.
   */
  async adopt(answers: readonly AnswerRecord[]): Promise<void> {
    if (answers.length === 0) return;
    this.stored = absorb(this.stored, { kind: 'answers', answers, snapshots: [] });
    this.changed();
    this.tell(answers, []);
    await this.send({ v: 1, kind: 'answers', answers, snapshots: [] });
  }

  marks(key: string, fingerprint?: string, rename?: (key: string) => string): Mark[] {
    return marksOf(this.progress, key, fingerprint, rename);
  }

  /** Eine Antwort festhalten — sofort im Fortschritt, hinaus mit dem nächsten Stapel. */
  record(card: Card, correctness: number, extras: { given?: string; ms?: number; via?: string; hints?: number; params?: Readonly<Record<string, ParamValue>>; lead?: string; seed?: string; about?: readonly string[]; branch?: string; tags?: readonly string[] } = {}, at = Date.now()): { answer: AnswerRecord; snapshot: Snapshot } {
    const params = readParams(extras.params);
    const seed = readSeed(extras.seed);
    const answer: AnswerRecord = {
      id: newId(), key: card.key, question: card.question, direction: card.direction, fingerprint: card.fingerprint,
      at, correctness: Math.max(0, Math.min(1, correctness)),
      ...(extras.given === undefined ? {} : { given: clip(extras.given, 400) }),
      ...(extras.ms === undefined ? {} : { ms: Math.round(extras.ms) }),
      ...(extras.via === undefined ? {} : { via: extras.via }),
      ...(extras.hints === undefined || extras.hints <= 0 ? {} : { hints: Math.floor(extras.hints) }),
      ...(params === undefined ? {} : { params }),
      ...(extras.lead === undefined || extras.lead === '' ? weightOf(questionWeight(card)) : { lead: extras.lead }),
      ...(seed === undefined ? {} : { seed }),
      ...(extras.about === undefined || extras.about.length === 0 ? {} : { about: [...new Set(extras.about)].slice(0, 24) }),
      ...(extras.branch === undefined || extras.branch === '' ? {} : { branch: clip(extras.branch, 300) }),
      ...(extras.tags === undefined || extras.tags.length === 0 ? {} : { tags: [...new Set(extras.tags)].map((x) => clip(x, 80)).slice(0, 12) })
    };
    const marks = [...this.marks(card.key, card.fingerprint), { at, correctness: answer.correctness }];
    const snapshot = snapshotOf(card.question, card.direction, marks, at, this.spacing);
    this.takeIn({ kind: 'answers', answers: [answer], snapshots: [snapshot] });
    this.fresh.push(answer);
    this.freshSnapshots.set(card.key, snapshot);
    this.changed();
    this.tell([answer], [snapshot]);
    if (this.fresh.length >= 20) void this.flush().catch(() => undefined);
    else this.flushSoon();
    return { answer, snapshot };
  }

  /** 2026-11-05 (Durchsicht) — eine Karte nicht mehr fragen (oder wieder): als wartende Änderung, wie die Werte (`change`). */
  async suspend(key: string, on: boolean): Promise<void> {
    if (this.progress.suspended.has(key) === on) return;
    await this.change({}, { [key]: on });
  }

  /*
    2026-11-04 (Prompt 13) — DIE STELLEN IN DEN ERZÄHLUNGEN: der Dienst behält je Halter, Baza und Bereich nur den JÜNGSTEN
    Stapel „position" — früher ging je Schritt ein Stapel mit EINER Stelle hinaus, und die vorige Erzählung (auch eine
    „ukończona") war beim nächsten Laden weg; dazu fielen nach 400 Stapeln am Tag die übrigen Schritte aus. Jetzt: jede
    Stelle sofort in diesen Browser (überlebt Neuladen und Schliessen), und hinaus geht EIN Stapel mit ALLEN Stellen —
    nachdem geholt ist, was andere Geräte seither schrieben (zusammengeführt mit `mergePosition`): höchstens einmal je
    Minute, gleich bei einem Ende oder einem Ziel, und wenn der Tab verschwindet (`flush`).
    2026-11-05 (Durchsicht) — und nur nach einem GELUNGENEN Holen (`syncLatest`); vorher ging der Stapel auch ohne Netz in
    die Ablage und ersetzte später beim Dienst, was ein anderes Gerät inzwischen erreichte. Ohne `localStorage`: im
    Gedächtnis dieses Fensters.
  */
  private positionsDirty = false;
  private positionKey(): string { return `cg-pos:${this.libraryId}:${holderKey(this.holder)}`; }
  private pendingPositions(): FlowPosition[] {
    try {
      const raw = keptRead(this.positionKey());
      const list = raw === null || raw === '' ? [] : JSON.parse(raw) as unknown;
      return Array.isArray(list) ? list.filter((p): p is FlowPosition => isObject(p) && typeof p.flow === 'string' && typeof p.step === 'string' && typeof p.at === 'number') : [];
    } catch { return []; }
  }
  private keepPending(position: FlowPosition): void {
    const all = this.pendingPositions();
    const merged = mergePosition(all.find((p) => p.flow === position.flow), position);
    keptWrite(this.positionKey(), JSON.stringify([...all.filter((p) => p.flow !== position.flow), merged].slice(-300)));
  }

  async keepPosition(position: FlowPosition): Promise<void> {
    const had = this.progress.positions.get(position.flow);
    this.takeIn({ kind: 'position', positions: [position] });
    this.changed();
    /* 2026-11-03 (G) — die anderen Lernenden derselben Person hören die neue Stelle gleich (eine Erzählung „ukończona"). */
    this.tell([], [], [position]);
    this.keepPending(position);
    this.positionsDirty = true;
    const now = this.progress.positions.get(position.flow);
    const won = (now?.done === true && had?.done !== true) || (now?.goals?.length ?? 0) > (had?.goals?.length ?? 0) || position.reset === true;
    this.latestSoon(won ? 0 : 60_000);
  }

  private latestTimer: ReturnType<typeof setTimeout> | null = null;
  /** 2026-12-26 — der Zeitgeber wartet nur auf ein Bild der Türme: eine Stelle danach wartet nicht so lange mit. */
  private latestLazy = false;

  private latestSoon(ms: number, lazy = false): void {
    if (this.latestTimer !== null) { if (ms > 0 && (lazy || !this.latestLazy)) return; clearTimeout(this.latestTimer); }
    const timer = setTimeout(() => { this.latestTimer = null; void this.syncLatest().catch(() => undefined); }, ms);
    (timer as unknown as { unref?: () => void }).unref?.();
    this.latestTimer = timer;
    this.latestLazy = lazy;
  }

  /*
    2026-12-26 (documentation/COGITA-WORLDS.md) — DAS BILD DER TÜRME dieses Lernenden in dieser Baza: eine Stelle wie die anderen
    (`~picture`), aber ein eigener Weg. Nicht in den `localStorage` (es ist gross und lässt sich neu rechnen), keine Nachricht an andere
    Bausteine, und kein neuer Fortschritt: die Karte, die es eben schrieb, soll davon nicht noch einmal rechnen. Hinaus geht es mit allen
    Stellen, nach dem Holen — `soon`: gleich (ein Turm gewonnen oder gefallen), sonst höchstens alle fünf Minuten und beim Gehen.
  */
  private ownPicture: FlowPosition | null = null;
  private withPicture(positions: ReadonlyMap<string, FlowPosition>): ReadonlyMap<string, FlowPosition> {
    return this.ownPicture === null ? positions : new Map([...positions, [PICTURE_FLOW, mergePosition(positions.get(PICTURE_FLOW), this.ownPicture)]]);
  }

  /** Das jüngste Bild, versiegelt (`openForHolder`) — `null`: noch keines. */
  get picture(): string | null { return this.withPicture(this.stored.positions).get(PICTURE_FLOW)?.picture ?? null; }

  /** Was andere Welten über diesen Lernenden hier sagen (`worlds/beside.ts` trägt es zusammen; Karte und `learnerTowers` lesen es). */
  beside: Beside | null = null;
  sayBeside(beside: Beside | null): void { this.beside = beside; this.changed(); }

  /** Bis hierher ist der Fortschritt beim Dienst gelesen (`TowerPicture.seen`; `''`: noch nicht, oder ohne Konto). */
  get seen(): string { const here = this.since ?? ''; return this.brings === null ? here : this.brings.seen(here); }

  keepPicture(picture: string, soon = false): void {
    const at = Math.max(Date.now(), (this.withPicture(this.stored.positions).get(PICTURE_FLOW)?.at ?? 0) + 1);
    this.ownPicture = { flow: PICTURE_FLOW, step: '', visited: [], at, picture };
    this.positionsDirty = true;
    this.latestSoon(soon ? 0 : PICTURE_EVERY, true);
  }

  /** Alle Stellen in einem Stapel hinaus (und was sonst wartet) — erst holen, was andere Geräte schrieben (der Stapel ersetzt den vorigen beim Dienst). */
  async sendPositions(): Promise<void> {
    if (this.latestTimer !== null) { clearTimeout(this.latestTimer); this.latestTimer = null; }
    await this.syncLatest();
  }

  /** 2026-11-05 (Durchsicht) — was hinausging, wartet nicht mehr: eine Stelle, deren gesendete Fassung mindestens so jung ist. */
  private clearPendingSent(sent: Iterable<FlowPosition>): void {
    const at = new Map<string, number>();
    for (const p of sent) at.set(p.flow, p.at);
    const left = this.pendingPositions().filter((p) => (at.get(p.flow) ?? Number.NEGATIVE_INFINITY) < p.at);
    keptWrite(this.positionKey(), left.length === 0 ? null : JSON.stringify(left));
  }

  /** Wartet etwas, das nur in seinem jüngsten Stapel gilt (Werte, Sperren, Stellen)? */
  private latestWaits(): boolean { return this.positionsDirty || waits(readWaiting(this.waitKey())); }

  /** Werte, Sperren und Stellen hinaus — je Person und Baza in diesem Fenster einer nach dem anderen. */
  private syncLatest(): Promise<void> {
    return inTurn(this.liveKey(), () => this.syncOnce());
  }

  /**
   * 2026-11-05 (Durchsicht) — ERST HOLEN, DANN DIE EIGENEN ÄNDERUNGEN DARAUF, DANN DER GANZE STAND HINAUS (ohne Konto: in
   * diesen Browser, `writeLocal`). Gelingt das Holen nicht ganz, geht nichts hinaus — es wartet, und ein Zeitgeber
   * versucht es wieder. Was der Dienst annahm, wartet nicht mehr.
   */
  private async syncOnce(): Promise<void> {
    if (!this.latestWaits()) return;
    if (this.holder.kind === 'local') { await this.writeLocal(); return; }
    if (!this.known) await this.aimed;
    if (this.target === null) return;
    const holder = this.holder;
    const before = this.stored;
    const complete = await this.pull().catch(() => false);
    /* Was andere Geräte inzwischen schrieben, zeigt sich gleich (nicht erst beim nächsten Neuzeichnen). */
    if (this.stored !== before) this.changed();
    if (!complete) { this.retryLater(); return; }
    const waiting = readWaiting(this.waitKey());
    this.stored = withWaiting(this.stored, waiting);
    const bodies: BatchBody[] = [];
    if (Object.keys(waiting.values).length > 0) bodies.push({ v: 1, kind: 'values', values: this.stored.values });
    if (Object.keys(waiting.suspend).length > 0) bodies.push({ v: 1, kind: 'suspend', suspended: [...this.stored.suspended] });
    const places = this.positionsDirty ? placesToSend([...this.withPicture(this.stored.positions).values()]) : null;
    if (places !== null) { this.positionsDirty = false; bodies.push({ v: 1, kind: 'position', positions: places }); }
    if (bodies.length === 0) return;
    const target = this.target;
    const batches: SealedBatch[] = [];
    for (const body of bodies) batches.push(await sealBatch(this.libraryId, holder, target, body));
    try {
      const done = await postBatches(holder, batches);
      const stored = new Set(done.stored);
      const went = (kind: BatchKind) => batches.some((b) => b.kind === kind && stored.has(b.batchId));
      dropWaiting(this.waitKey(), { values: went('values') ? waiting.values : {}, suspend: went('suspend') ? waiting.suspend : {} });
      if (places !== null) { if (went('position')) this.clearPendingSent(places); else this.positionsDirty = true; }
      this.retry = LATEST_RETRY;
      if (stored.size > 0) this.problem = null;
    } catch (e) {
      if (places !== null) this.positionsDirty = true;
      /* Der Dienst nimmt den Bereich nicht: zum Ausweichort — und gleich noch einmal dorthin. */
      if (refusedArea(e) && await this.retarget()) { await this.syncOnce(); return; }
      this.refused(e);
      this.retryLater();
    }
  }

  /** Nach einem Fehlschlag später noch einmal — jedes Mal doppelt so spät, höchstens alle halbe Stunde (ein Tag am Limit fragt nicht jede Minute). */
  private retry = LATEST_RETRY;
  private retryLater(): void {
    this.latestSoon(this.retry);
    this.retry = Math.min(30 * 60_000, this.retry * 2);
  }

  /*
    2026-11-05 (Durchsicht) — WERTE UND SPERREN ÄNDERN: nur, was sich ändert, wartet in diesem Browser (`addWaiting`), gilt
    sofort hier und bei den anderen Lernenden derselben Person (`tell`) und geht nach dem Holen mit dem ganzen Stand hinaus
    (`syncLatest`). Vorher schrieb jeder Baustein seinen eigenen ganzen Stand: eine Erzählung nahm die eben gewählten
    Abstände weg, die Wahl der Abstände die Punkte der Erzählung.
  */
  private async change(values: Readonly<Record<string, number | null>>, suspend: Readonly<Record<string, boolean>> = {}): Promise<void> {
    if (Object.keys(values).length === 0 && Object.keys(suspend).length === 0) return;
    const all = this.brings === null ? values : { ...values, ...this.brings.marks(withChanges(this.stored, values, suspend), values, suspend) };
    addWaiting(this.waitKey(), all, suspend);
    this.stored = withChanges(this.stored, all, suspend);
    this.changed();
    this.tell([], [], [], all, suspend);
    await this.syncLatest();
  }

  async keepValues(values: Readonly<Record<string, number>>): Promise<void> {
    /*
     * 2026-11-04 (Prompt 15) — die Werte der Anwendung (`~…`, die eigenen Abstände) bleiben, wie sie HIER stehen: eine
     * Erzählung, die ihre Werte beim Öffnen las, schreibt sonst eine alte Einstellung zurück. 2026-11-05 (Durchsicht): von
     * ihren eigenen Werten nur die, die anders sind als hier (und auf den Stand des Dienstes gelegt); gelöscht wird nichts.
     */
    const changes: Record<string, number> = {};
    for (const [k, v] of Object.entries(values)) {
      if (!k.startsWith(OWN_PREFIX) && typeof v === 'number' && Number.isFinite(v) && this.progress.values[k] !== v) changes[k] = v;
    }
    await this.change(changes);
  }

  /**
   * 2026-11-04 (Prompt 15) — DIE EIGENEN ABSTÄNDE DER WIEDERHOLUNGEN in dieser Baza (`spacing.ts`); `null`: keine eigenen
   * (dann die des Bereichs, sonst die Vorgabe). Mit den übrigen Werten in einem Stapel `values`.
   */
  async keepSpacing(sp: Spacing | null): Promise<void> {
    await this.change(valueChanges(this.progress.values, withOwnSpacing(this.progress.values, sp)));
  }

  /**
   * 2026-11-05 (Prompt 17) — WANN EIN ABZEICHEN DER KARTE ZUERST KAM (`rewards.ts` `withAwards`, unter `~award.<id>`: das
   * früheste Datum bleibt) — mit den übrigen Werten in einem Stapel `values`; nichts Neues: nichts.
   */
  async keepAwards(add: Readonly<Record<string, number>>): Promise<void> {
    await this.change(valueChanges(this.progress.values, withAwards(this.progress.values, add)));
  }

  /** 2026-12-04 (Mitgewusst, `implied.ts`) — der Lernende schaltet es für sich aus (`~implied.off` = 1) oder wieder an (0). */
  async keepImpliedOff(off: boolean): Promise<void> {
    await this.change(withImpliedOff(off));
  }

  /** 2026-11-05 — die eigene Grösse des Stapels (wie viele Karten eine Wiederholung zugleich hat); `null`: keine eigene. */
  async keepStack(size: number | null): Promise<void> {
    await this.change(valueChanges(this.progress.values, withOwnStack(this.progress.values, size)));
  }

  /**
   * 2026-11-09 (Weltkarte) — EIN DURCHGANG IST ZU ENDE: sofort im Fortschritt (die Stufe rechnet sich neu), bei den anderen
   * Lernenden derselben Person, und hinaus als Stapel `run` — nur für den Halter versiegelt (Entscheidung 9). Ohne Netz oder
   * vor 0140 wartet er in der Ablage (für sich, `flushOutbox`).
   */
  async keepRun(run: RunRecord): Promise<void> {
    this.takeIn({ kind: 'run', runs: [run] });
    this.changed();
    this.tell([], [], [], {}, {}, [run]);
    await this.send({ v: 1, kind: 'run', runs: [run] });
  }

  /** 2026-11-09 (Weltkarte) — die eigenen Stufen (`~world.*`); `null`: keine eigenen (die des Admins, sonst 0). */
  async keepLevels(own: { readonly levels: number; readonly rules: readonly LevelRule[] } | null): Promise<void> {
    await this.change(valueChanges(this.progress.values, withOwnLevels(this.progress.values, own)));
  }

  /**
   * 2026-11-12 (Einstufung) — Gutschriften als Werte `~placed.<turm>`: der Zeitpunkt, 0 = zurückgenommen. Privat wie alle Werte,
   * geräteübergreifend, ohne Antwort (die Antworten der Einstufung gehen als gewöhnliche Antworten mit `via: "placement"` hinaus).
   */
  async keepPlaced(changes: Readonly<Record<string, number>>): Promise<void> {
    const out: Record<string, number> = {};
    for (const [place, at] of Object.entries(changes)) if (Number.isFinite(at)) out[`~placed.${place}`] = Math.max(0, at);
    await this.change(out);
  }

  /**
   * 2026-12-18 (world model, `worldmap/model/`) — its stored values: `~rank.` and `~streak.` keys (the `write` of rankStep /
   * streakStep). Any other key is left out; like `keepPlaced`, numbers only, never below 0. (2026-12-24: the old self-rating `~self.`
   * and attack results `~attack.` are no longer written — the guardians' challenge replaced them; stored ones are simply not read.)
   * 2026-12-22 — and `~labstage.`: the building stage a laboratory reached (kept so a stage never falls back on another device).
   * 2026-12-24 (guardians order) — and `~gave.<run>.<tower>` (a guardian gave way in a challenge run: his tower is won at that moment);
   * 2026-12-26 — and `~rules.measure` (the learner's day of the change to knowness; `~rules.since` before it); the earliest moment stays;
   * the host's marks of won towers (also `~gave.`; `null` deletes one of them) and `~spacing.used` (`worldmap/model/marks.ts`).
   */
  async keepModelValues(changes: Readonly<Record<string, number | null>>): Promise<void> {
    const out: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) { if (k.startsWith('~gave.')) out[k] = null; continue; }
      if (Number.isFinite(v) && ['~rank.', '~streak.', '~labstage.', '~chapter.', '~gave.', '~rules.', '~spacing.used'].some((p) => k.startsWith(p))) out[k] = Math.max(0, v);
    }
    if (Object.keys(out).length > 0) await this.change(out);
  }

  /**
   * 2026-12-26 — THE VALUES OF ANOTHER PROGRESS OF THE SAME PERSON (this browser's before the account, `adoptLocal`), merged as between two
   * devices: what is missing here comes along; the earliest badge, chapter and mark and the highest stage of a laboratory stay; any other
   * value stays as it is here. The day of the change (`~rules.`) stays this one's own: an earlier one would end the 24 hours of what the
   * account had won before. Marks older than that day are read at it (`worldmap/model/towers.ts`).
   */
  async takeValues(values: Readonly<Record<string, number>>): Promise<void> {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(values)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || k.startsWith('~rules.')) continue;
      const had = this.progress.values[k];
      const better = k.startsWith(LAB_STAGE_PREFIX) ? v > (had ?? v) : [AWARD_PREFIX, '~chapter.', '~gave.'].some((p) => k.startsWith(p)) && v < (had ?? v);
      if (had === undefined || better) out[k] = v;
    }
    if (Object.keys(out).length > 0) await this.change(out);
  }

  /**
   * 2026-12-31 (0171, DECISIONS.md R35) — WHAT A PLACE OF THE SAME PERSON LEARNED HERE (`placeBases.ts`), under the same ids: so it may be done again and
   * again, and no answer counts twice. Only what is missing is sealed for this person. The place keeps its own. `whole`: all of it is at the service.
   */
  async takeFrom(other: Progress): Promise<{ readonly came: number; readonly whole: boolean }> {
    const holder = this.holder, target = this.target;
    if (holder.kind === 'local' || target === null) return { came: 0, whole: false };
    const mine = this.stored;
    const answers = [...other.answers.values()].filter((a) => !mine.answers.has(a.id));
    const runs = [...other.runs.values()].filter((r) => !mine.runs.has(r.id));
    const snapshots = [...other.snapshots].filter(([key, s]) => (mine.snapshots.get(key)?.at ?? Number.NEGATIVE_INFINITY) < s.at).map(([, s]) => s);
    /* What was put aside there counts once: whoever takes it back here is not asked again. */
    const first = answers.length > 0 && other.answers.size === answers.length;
    let came = 0;
    try {
      const post = async (body: BatchBody): Promise<void> => {
        await postBatches(holder, [await sealBatch(this.libraryId, holder, body.kind === 'run' ? holderOnly(target) : target, body)]);
        this.takeIn(body);
      };
      const marks = inParts(snapshots);
      for (const part of inParts(answers)) { await post({ v: 1, kind: 'answers', answers: part, snapshots: marks.shift() ?? [] }); came += part.length; }
      for (const part of marks) await post({ v: 1, kind: 'answers', answers: [], snapshots: part });
      for (const part of inParts(runs)) await post({ v: 1, kind: 'run', runs: part });
    } catch (e) {
      if (e instanceof WorkspaceError) { this.changed(); return { came, whole: false }; }
      throw e;
    }
    for (const p of other.positions.values()) {
      /* The picture of the towers is sealed for the place alone, and it is made anew. */
      if (p.flow !== PICTURE_FLOW && (mine.positions.get(p.flow)?.at ?? Number.NEGATIVE_INFINITY) < p.at) await this.keepPosition(p);
    }
    if (first) await this.change({}, Object.fromEntries([...other.suspended].filter((key) => !mine.suspended.has(key)).map((key) => [key, true])));
    await this.takeValues(other.values);
    await this.sendPositions();
    this.changed();
    return { came, whole: !this.latestWaits() };
  }

  /** 2026-11-22 (Homer) — Items einer Klassensitzung fertig (`~unit.<sitzung>.<item>` = Zeitpunkt; `unit/unitModel.ts` `doneValueKey`). */
  async keepUnitDone(keys: readonly string[], at: number): Promise<void> {
    const out: Record<string, number> = {};
    for (const k of keys) if (k.startsWith('~unit.') && (this.progress.values[k] ?? 0) <= 0) out[k] = Math.max(1, at);
    if (Object.keys(out).length > 0) await this.change(out);
  }

  /** 2026-11-09 (Weltkarte) — die eigene Breite der Säulen (0,4–1); `null`: die des Admins. */
  async keepPillar(width: number | null): Promise<void> {
    await this.change(valueChanges(this.progress.values, withOwnPillar(this.progress.values, width)));
  }

  /** 2026-11-04 (Prompt 15) — was der Bereich (die Baza) einstellt; setzt `useLearner` aus den Ustawienia der Baza. */
  areaSpacing: AreaSpacing | undefined;

  /** 2026-11-04 (Prompt 15) — die Abstände, die für diesen Lernenden gelten (für Momentaufnahmen und den Termin). */
  get spacing(): Spacing { return effectiveSpacing(this.areaSpacing, ownSpacing(this.progress.values)).spacing; }

  /**
   * Ohne Konto: der ganze Fortschritt in diesen Browser. 2026-11-05 (Durchsicht) — erst lesen, was dort liegt (ein anderer
   * Baustein derselben Person schrieb vielleicht eben), zusammenlegen, dann schreiben, einer nach dem anderen; vorher
   * schrieb jeder seinen eigenen Stand, auch alte Werte.
   */
  private keepLocal(): Promise<void> {
    return inTurn(this.liveKey(), () => this.writeLocal());
  }

  private async writeLocal(): Promise<void> {
    const waiting = readWaiting(this.waitKey());
    let p = this.stored;
    /* 2026-12-29 — read, joined and written in ONE transaction: two tabs that close together keep the answers of both. */
    const ok = await idbUpdate('progress', this.localKey(), (had) => {
      const kept = had as LocalKept | null;
      p = withWaiting(kept === null ? this.stored : withKept(this.stored, kept), waiting);
      return keptOf({ ...p, positions: this.withPicture(p.positions) });
    });
    if (!ok) p = withWaiting(this.stored, waiting);
    this.stored = p;
    if (!ok) return;
    dropWaiting(this.waitKey(), waiting);
    this.clearPendingSent(p.positions.values());
    this.positionsDirty = this.pendingPositions().length > 0;
  }

  /** Einen Stapel versiegeln und hinaus — sonst in die Ablage. */
  private async send(body: BatchBody, leaving = false): Promise<void> {
    if (this.holder.kind === 'local') { await this.keepLocal(); return; }
    if (!this.known && !leaving) await this.aimed;
    if (this.target === null) return;
    const holder = this.holder;
    const batch = await sealBatch(this.libraryId, holder, body.kind === 'run' ? holderOnly(this.target) : this.target, body);
    await idbPut('outbox', outboxKey(holder, batch.batchId), batch);
    try {
      const done = await postBatches(holder, [batch]);
      for (const id of done.stored) await idbDelete('outbox', outboxKey(holder, id));
      if (done.stored.length > 0) this.problem = null;
    } catch (e) {
      /* Wartet in der Ablage — ausser der Dienst nimmt den Bereich nicht: dann zum Ausweichort. */
      if (refusedArea(e) && await this.retarget()) return;
      this.refused(e);
    }
    this.waiting = (await pending(holder)).length;
    this.changed();
  }

  /** Die gesammelten Antworten als Stapel hinaus (und was noch wartete). `leaving`: der Tab verschwindet — auf nichts mehr warten. */
  async flush(leaving = false): Promise<void> {
    if (this.idle !== null) { clearTimeout(this.idle); this.idle = null; }
    if (!this.known && this.holder.kind !== 'local') {
      if (!leaving) await this.aimed;
      else if (this.target === null) return;
    }
    const answers = this.fresh;
    if (answers.length > 0) noteNothing(this.libraryId, holderKey(this.holder), null);
    const snapshots = [...this.freshSnapshots.values()];
    this.fresh = [];
    this.freshSnapshots = new Map();
    if (this.holder.kind === 'local') { await this.keepLocal(); return; }
    /* 2026-11-05 (Durchsicht) — Werte, Sperren und Stellen nach dem Holen (nie aus der Ablage, `syncLatest`). */
    if (this.latestWaits()) void this.syncLatest().catch(() => undefined);
    if (answers.length > 0) await this.send({ v: 1, kind: 'answers', answers, snapshots }, leaving);
    else {
      try { await flushOutbox(this.holder); } catch (e) { if (refusedArea(e) && await this.retarget()) return; this.refused(e); /* sonst später */ }
      this.waiting = (await pending(this.holder)).length;
      this.changed();
    }
  }

  /** Wann wieder dran — die eine offene Zeit [E8]; dazu, wie viele Karten jetzt dran sind. */
  async reportDue(cards: readonly Card[], rename?: (key: string) => string, now = Date.now(), scope?: ReviewScope | null): Promise<{ next: number | null; count: number }> {
    /* 2026-12-06 (Fassungen, variants.ts) — eine Gruppe zählt einmal, fällig nach den Antworten der ganzen Gruppe. */
    const fp = new Map(cards.map((c) => [c.key, c.fingerprint] as const));
    /* 2026-11-09 (Weltkarte, Korrektur 5) — mit Stufen nur Karten eroberter Orte: die Erinnerung des Dienstes zählt dasselbe. */
    const { next, count } = dueUnits(cards, (key) => this.marks(key, fp.get(key), rename), (m) => dueAt(m, this.spacing), now,
      (card) => !this.progress.suspended.has(card.key) && reviewable(card.key, scope));
    if (this.holder.kind !== 'local') await postDue(this.holder, this.libraryId, next, count).catch(() => undefined);
    return { next, count };
  }
}

/** Was in diesem Browser ohne Konto gelernt wurde — zum Mitnehmen nach der Anmeldung. */
export async function localProgress(libraryId: string): Promise<{ key: string; answers: number }[]> {
  const out: { key: string; answers: number }[] = [];
  for (const key of await idbKeys('progress', `local:${libraryId}:l:`)) {
    const kept = await idbGet<{ answers: unknown[] }>('progress', key);
    if (kept !== null && Array.isArray(kept.answers) && kept.answers.length > 0) out.push({ key, answers: kept.answers.length });
  }
  return out;
}

/** Den Fortschritt ohne Konto in den des Kontos übernehmen — als ein Stapel, dann aus diesem Browser weg. */
export async function adoptLocal(key: string, into: Learner): Promise<number> {
  const kept = await idbGet<LocalKept>('progress', key);
  if (kept === null || into.holder.kind === 'local') return 0;
  const answers = (kept.answers ?? []).map(readAnswer).filter((a): a is AnswerRecord => a !== null);
  if (answers.length === 0) return 0;
  if (into.target === null) return 0;
  const batch = await sealBatch(into.libraryId, into.holder, into.target, { v: 1, kind: 'answers', answers, snapshots: kept.snapshots ?? [] });
  await postBatches(into.holder, [batch]);
  into.progress = absorb(into.progress, { kind: 'answers', answers, snapshots: kept.snapshots ?? [] });
  /* 2026-12-26 — and the values: marks of won towers, credits of a placement, badges … (they wait in this browser until they went out). */
  await into.takeValues(kept.values ?? {});
  await idbDelete('progress', key);
  return answers.length;
}

/* -- Für die Kanzlei: alle Lernenden eines Bereichs [E10] ------------------------------------------ */

export interface LearnerProgress {
  /** `r:<rolle>` oder `s:<platz>`. */
  readonly holder: string;
  readonly roleId: string | null;
  readonly seatId: string | null;
  readonly progress: Progress;
  readonly lastAt: string;
}

/**
 * Die Fortschritte im Bereich, je Lernendem — geöffnet mit dem privaten Schlüssel der Annahme. 2026-11-01: dazu, bei
 * einem virtuellen Bereich eines Formulars, die Stapel in den Bereichen der Personen (`areaEpoch`) — geöffnet mit dem
 * Schlüssel jenes Bereichs (`keyOf`: wer ihn liest, hat ihn). Ohne Przyjęcia (`intakePrivate` null) nur diese.
 */
export async function areaProgress(
  areaId: string, libraryId: string | null, intakePrivate: Uint8Array | null,
  keyOf: (areaId: string, epoch: number) => Promise<Uint8Array | undefined> = () => Promise.resolve(undefined)
): Promise<LearnerProgress[]> {
  const by = new Map<string, { roleId: string | null; seatId: string | null; progress: Progress; lastAt: string }>();
  /* 2026-11-05 (Durchsicht) — alle Seiten (vorher nach 20000 Stapeln abgeschnitten: die jüngsten fehlten). */
  await allPages((after) => loadAreaBatches(areaId, libraryId, null, after), async (batches) => {
    for (const batch of batches) {
      const epoch = batch.areaEpoch ?? null;
      let body: unknown = null;
      if (epoch !== null) {
        const key = await keyOf(batch.areaId, epoch).catch(() => undefined);
        body = key === undefined ? null : await openWithAreaKey(key, batch);
      } else if (intakePrivate !== null) {
        body = await openForArea(intakePrivate, batch);
      }
      if (body === null) continue;
      const holder = batch.holderRoleId !== null ? `r:${batch.holderRoleId}` : `s:${batch.holderSeatId ?? '?'}`;
      const had = by.get(holder) ?? { roleId: batch.holderRoleId, seatId: batch.holderSeatId, progress: EMPTY_PROGRESS, lastAt: batch.createdAt };
      by.set(holder, { ...had, progress: absorb(had.progress, body), lastAt: batch.createdAt > had.lastAt ? batch.createdAt : had.lastAt });
    }
  });
  return [...by.entries()].map(([holder, one]) => ({ holder, ...one }));
}

/* -- Hinweise an die Autoren, ohne Namen [K4, D12] ------------------------------------------------ */

export interface Report {
  /** `bench` (2026-12-21, `benchShare.ts`): a learner's bench they let be shown; for the service a remark like `flags`. */
  readonly kind: 'flags' | 'counts' | 'bench';
  readonly body: unknown;
  readonly createdAt: string;
}

/**
 * EINE KARTE MELDEN oder ZAHLEN schicken — versiegelt für die Annahme des
 * Bereichs der Bibliothek, ohne Halter. Ohne Annahme dort geht nichts hinaus.
 */
export async function sendReport(libraryId: string, libraryAreaId: string, kind: Report['kind'], body: unknown, seat?: string): Promise<boolean> {
  const intake = await intakeOf(libraryAreaId);
  if (intake === null) return false;
  const batchId = newId();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const sealed = toBase64Url(await sealText(key, batchAad(batchId), JSON.stringify({ v: 1, kind, body })));
  const keyForArea = toBase64Url(await wrapKey(intake, areaAad(batchId), key));
  const path = seat === undefined
    ? `/workspace/learn/library/${encodeURIComponent(libraryId)}/report`
    : `${seatPath(seat)}/learn/library/${encodeURIComponent(libraryId)}/report`;
  await call(path, { method: 'POST', body: JSON.stringify({ batchId, kind: kind === 'bench' ? 'flags' : kind, sealed, keyForArea }) });
  return true;
}

/** Die Hinweise einer Bibliothek — für die Autoren, mit dem privaten Schlüssel der Annahme. */
export async function loadReports(libraryId: string, intakePrivate: Uint8Array): Promise<Report[]> {
  const out: Report[] = [];
  /* 2026-11-05 (Durchsicht) — alle Seiten (vorher nach 10000 abgeschnitten: die jüngsten Hinweise fehlten). */
  await allPages((after) => call<BatchPage>(`/workspace/learn/library/${encodeURIComponent(libraryId)}/reports${after === null ? '' : `?after=${encodeURIComponent(after)}`}`), async (batches) => {
    for (const batch of batches) {
      const opened = await openForArea(intakePrivate, batch);
      if (isObject(opened) && (opened.kind === 'flags' || opened.kind === 'counts' || opened.kind === 'bench')) out.push({ kind: opened.kind, body: opened.body, createdAt: batch.createdAt });
    }
  });
  return out;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  renamers.clear(); intakes.clear();
});
