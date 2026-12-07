/**
 * 2026-12-03 (Eigentümer: „die Rangliste sehen, wer geantwortet hat, wer zuerst war, wer in Serie ist und wie lange — und mehr
 * Spiel") — DER STAND JEDER PERSON, rein aus dem gelesenen Strom (`readContest`), ohne React (geprüft in
 * `scripts/app-contest-check.mjs`).
 *
 * <code>
 *   Platz        nach der jüngsten Wertung; gleiche Punkte und gleich viele richtige teilen den Platz (1, 2, 2, 4)
 *   vorher       der Platz nach der Runde davor (live) — daraus ▲/▼; NUR solange das Ergebnis der jüngsten Runde gezeigt wird
 *                (die laufende Frage ist aufgedeckt, kein Ende): während einer Frage, im Countdown und am Ende keine Pfeile.
 *                Gereiht wie der Platz jetzt (dieselben Personen, gefaltet, ohne Entfernte).
 *   Serie        richtige Antworten in Folge — wie die Punkte sie zählen (`historyOf`): eine Runde ohne Antwort bricht sie nicht
 *   zuerst       wer in einer Runde am schnellsten RICHTIG antwortete (Reaktionszeit); in der offenen Runde sieht nur die
 *                Leinwand, wer zuerst antwortete (sie allein öffnet die Antworten)
 *   jetzt        offen: wartet / hat geantwortet; aufgedeckt: richtig / falsch / zu spät / keine Antwort
 *   Abzeichen    erste schnellste, Serie 3/5/10, fehlerlos, Blitz (< 2 s), Aufstieg (≥ 3 Plätze in einer Runde); `fresh`: in der
 *                jüngsten Runde neu
 * </code>
 *
 * Im Rennen gibt es keine gemeinsame Runde: Serie und richtige aus den Wertungen (`mark`), kein „zuerst", kein „vorher".
 */

import type { Points } from '../rules';
import { activeEntrants, effectiveReaction, foldScores, pausedBetween, rank, type ContestState, type Reveal, type Score } from './contestModel';

export const BADGES = ['first', 'streak3', 'streak5', 'streak10', 'flawless', 'lightning', 'climber'] as const;
export type BadgeId = (typeof BADGES)[number];

/** Was die Person in der Runde, die gerade läuft oder eben aufgedeckt wurde, tat. */
export type NowState = 'waiting' | 'answered' | 'right' | 'wrong' | 'late' | 'none';

export interface Standing {
  readonly participant: string;
  readonly name: string;
  readonly team: string | null;
  readonly place: number;
  readonly prevPlace: number | null;
  readonly total: number;
  /** Was die jüngste Runde brachte (live) — mit den Teilen (Grundpunkte, zuerst, Tempo, Serie, Abzug). */
  readonly last: Points | null;
  readonly correct: number;
  readonly answered: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly firsts: number;
  /** Schnellste und mittlere Reaktionszeit richtiger Antworten (ms) — `null`: keine (im Rennen nie). */
  readonly fastest: number | null;
  readonly average: number | null;
  readonly now: NowState | null;
  /** In der laufenden (oder eben aufgedeckten) Runde die/der Erste. */
  readonly firstNow: boolean;
  /** Die Serie, die in der jüngsten Runde riss (0: keine). */
  readonly lost: number;
  readonly badges: readonly BadgeId[];
  readonly fresh: readonly BadgeId[];
}

/** Ab wie vielen Runden „fehlerlos" zählt, wie schnell ein „Blitz" ist, wie weit ein „Aufstieg" springt. */
export const FLAWLESS_FROM = 3;
export const LIGHTNING_MS = 2000;
export const CLIMB_PLACES = 3;

/** Plätze mit Gleichstand: gleiche Punkte und gleich viele richtige teilen sich den Platz. `scores` sind schon gereiht. */
export function placesOf(scores: readonly Score[]): Map<string, number> {
  const out = new Map<string, number>();
  scores.forEach((s, i) => {
    const before = i === 0 ? null : scores[i - 1]!;
    out.set(s.participant, before !== null && before.total === s.total && before.correct === s.correct ? out.get(before.participant)! : i + 1);
  });
  return out;
}

/** Wer in einer aufgedeckten Runde am schnellsten richtig war (`null`: niemand richtig). */
export function firstCorrect(r: Reveal): string | null {
  const right = r.results.filter((x) => x.correct && !x.late);
  if (right.length === 0) return null;
  return right.reduce((a, b) => (b.reaction < a.reaction ? b : a)).participant;
}

interface Run { streak: number; best: number; correct: number; answered: number; wrong: number; firsts: number; reactions: number[]; badges: Set<BadgeId>; place: number | null }

const freshRun = (): Run => ({ streak: 0, best: 0, correct: 0, answered: 0, wrong: 0, firsts: 0, reactions: [], badges: new Set(), place: null });

function award(run: Run): void {
  if (run.firsts > 0) run.badges.add('first');
  if (run.best >= 3) run.badges.add('streak3');
  if (run.best >= 5) run.badges.add('streak5');
  if (run.best >= 10) run.badges.add('streak10');
  if (run.answered >= FLAWLESS_FROM && run.wrong === 0) run.badges.add('flawless');
  if (run.reactions.some((ms) => ms < LIGHTNING_MS)) run.badges.add('lightning');
}

/** Ein Durchgang durch die aufgedeckten Runden (live), Runde für Runde: Serien, Erste, Abzeichen, Plätze. */
function replayLive(reveals: readonly Reveal[]): { runs: Map<string, Run>; fresh: Map<string, BadgeId[]>; lost: Map<string, number> } {
  const runs = new Map<string, Run>();
  const runOf = (p: string) => { const had = runs.get(p); if (had !== undefined) return had; const made = freshRun(); runs.set(p, made); return made; };
  let fresh = new Map<string, BadgeId[]>();
  let lost = new Map<string, number>();
  for (const r of reveals) {
    lost = new Map();
    const before = new Map([...runs].map(([p, run]) => [p, new Set(run.badges)] as const));
    const first = firstCorrect(r);
    for (const res of r.results) {
      if (res.late) continue;
      const run = runOf(res.participant);
      run.answered += 1;
      if (res.correct) {
        run.correct += 1;
        run.streak += 1;
        run.best = Math.max(run.best, run.streak);
        if (res.reaction < Number.MAX_SAFE_INTEGER) run.reactions.push(res.reaction);
      } else {
        run.wrong += 1;
        if (run.streak >= 2) lost.set(res.participant, run.streak);
        run.streak = 0;
      }
      if (res.participant === first) run.firsts += 1;
    }
    const places = placesOf(r.scores);
    for (const [p, place] of places) {
      const run = runOf(p);
      if (run.place !== null && run.place - place >= CLIMB_PLACES) run.badges.add('climber');
      run.place = place;
    }
    for (const run of runs.values()) award(run);
    fresh = new Map([...runs].map(([p, run]) => [p, [...run.badges].filter((b) => !(before.get(p)?.has(b) ?? false))] as const));
  }
  return { runs, fresh, lost };
}

/** Das Rennen: je Person ihre Wertungen in der Folge der Fragen. */
function replayRace(s: ContestState): Map<string, Run> {
  const runs = new Map<string, Run>();
  for (const m of [...s.marks].sort((a, b) => a.index - b.index)) {
    const run = runs.get(m.participant) ?? freshRun();
    runs.set(m.participant, run);
    run.answered += 1;
    if (m.correct) { run.correct += 1; run.streak += 1; run.best = Math.max(run.best, run.streak); } else { run.wrong += 1; run.streak = 0; }
  }
  for (const run of runs.values()) award(run);
  return runs;
}

/**
 * DIE RANGLISTE MIT ALLEM, WAS SIE ZEIGT. Wer zählt: die Wertung (`scores`, gereiht) — die Leinwand kennt dazu alle Beigetretenen
 * (auch ohne Punkte, am Ende); ein Gerät kennt Namen nur aus den Wertungen.
 */
export function standings(s: ContestState): Standing[] {
  const live = s.config?.mode !== 'race';
  const reveals = [...s.reveals.values()].sort((a, b) => a.index - b.index);
  const { runs, fresh, lost } = live ? replayLive(reveals) : { runs: replayRace(s), fresh: new Map<string, BadgeId[]>(), lost: new Map<string, number>() };
  const people = activeEntrants(s);
  const gone = new Set([...s.entrants.values()].filter((e) => e.kicked).map((e) => e.id));
  /* 2026-12-04 — die Punkte eines zusammengeführten Geräts zählen für seine Person. */
  const scored = foldScores(s, s.scores).filter((x) => !gone.has(x.participant));
  const known = new Set(scored.map((x) => x.participant));
  const rows: Score[] = [...scored, ...people.filter((p) => !known.has(p.id)).map((p): Score => ({ participant: p.id, name: p.name, team: p.team, total: 0, correct: 0, answered: 0, last: null }))];
  const places = placesOf(rows);
  const names = new Map(people.map((p) => [p.id, p] as const));

  const q = live ? s.current : null;
  const reveal = q === null ? undefined : s.reveals.get(q.index);
  const answeredNow = q === null ? undefined : s.answered.get(q.index);
  /* Offen: die Leinwand allein sieht die Antworten — die/der Erste nach der Reaktionszeit (so zählen auch die Punkte). */
  const openFirst = q === null || reveal !== undefined ? null : [...(s.answers.get(q.index)?.values() ?? [])].filter((a) => !gone.has(a.participant)).reduce<{ p: string; ms: number } | null>((best, a) => {
    const ms = effectiveReaction(a, q.startsAt, a.at, pausedBetween(s.pauses, q.startsAt, a.at));
    return best === null || ms < best.ms ? { p: a.participant, ms } : best;
  }, null)?.p ?? null;
  const revealFirst = reveal === undefined ? null : firstCorrect(reveal);
  /*
   * 2026-12-07 (Eigentümer: „die Pfeile kommen zu früh") — ▲/▼ nur, solange das Ergebnis der jüngsten Runde gezeigt wird: die
   * laufende Frage ist aufgedeckt und die jüngste aufgedeckte, das Spiel nicht zu Ende. Vorher stand der Vergleich der letzten
   * beiden Runden auch während der nächsten Frage (bei „weiter" schon im Countdown) — die Pfeile standen da, bevor deren Ergebnis
   * gezeigt war; und die Plätze davor waren aus den rohen Wertungen gereiht (ungefaltet, mit Entfernten, ohne Spätere) — Pfeile,
   * wo niemand sich bewegte.
   */
  const shownNow = reveal !== undefined && !s.final && reveals[reveals.length - 1]?.index === reveal.index;
  const before = shownNow && reveals.length >= 2 ? reveals[reveals.length - 2]! : null;
  const prev = before === null ? null : prevPlaces(s, before, rows, gone);

  return rows.map((row): Standing => {
    const run = runs.get(row.participant) ?? freshRun();
    const who = names.get(row.participant);
    let now: NowState | null = null;
    if (q !== null) {
      if (reveal !== undefined) {
        const res = reveal.results.find((x) => x.participant === row.participant);
        now = res === undefined ? 'none' : res.late ? 'late' : res.correct ? 'right' : 'wrong';
      } else {
        now = answeredNow?.has(row.participant) === true ? 'answered' : 'waiting';
      }
    }
    const reactions = run.reactions;
    return {
      participant: row.participant,
      name: who?.name || row.name,
      team: who?.team ?? row.team,
      place: places.get(row.participant) ?? rows.length,
      prevPlace: prev?.get(row.participant) ?? null,
      total: row.total,
      last: live ? row.last : null,
      correct: live ? run.correct : row.correct,
      answered: live ? run.answered : row.answered,
      streak: run.streak,
      bestStreak: run.best,
      firsts: run.firsts,
      fastest: reactions.length === 0 ? null : Math.min(...reactions),
      average: reactions.length === 0 ? null : Math.round(reactions.reduce((a, b) => a + b, 0) / reactions.length),
      now,
      firstNow: row.participant === (reveal !== undefined ? revealFirst : openFirst),
      lost: shownNow ? lost.get(row.participant) ?? 0 : 0,
      badges: BADGES.filter((b) => run.badges.has(b)),
      fresh: fresh.get(row.participant) ?? []
    };
  });
}

/** Die Plätze nach einer früheren Runde — unter denselben Personen wie jetzt (`rows`), gefaltet, ohne Entfernte, Fehlende mit 0. */
function prevPlaces(s: ContestState, r: Reveal, rows: readonly Score[], gone: ReadonlySet<string>): Map<string, number> {
  const now = new Set(rows.map((x) => x.participant));
  const then = foldScores(s, r.scores).filter((x) => !gone.has(x.participant) && now.has(x.participant));
  const had = new Set(then.map((x) => x.participant));
  return placesOf(rank([...then, ...rows.filter((x) => !had.has(x.participant)).map((x): Score => ({ ...x, total: 0, correct: 0, answered: 0, last: null }))]));
}

/* -- Auszeichnungen am Ende ---------------------------------------------------------------------------------------------- */

export type AwardId = 'fastest' | 'streak' | 'firsts' | 'accurate';

export interface Award {
  readonly id: AwardId;
  /** Die erste (bester Platz) — und `ties`: alle mit genau demselben Ergebnis (2026-12-07), sie selbst eingeschlossen. */
  readonly participant: string;
  readonly name: string;
  readonly value: number;
  readonly ties: readonly { readonly participant: string; readonly name: string }[];
}

/**
 * AUSZEICHNUNGEN AM ENDE (neben dem Podest): am schnellsten (mittlere Zeit richtiger Antworten, ab 2 richtigen; gleich = dieselbe
 * Zehntelsekunde), längste Serie (ab 2), am häufigsten zuerst (ab 1), am genauesten (Anteil richtiger, ab 3 Antworten). Bei
 * gleichem Ergebnis stehen ALLE darunter (`ties`), nach Platz.
 */
export function awards(rows: readonly Standing[]): Award[] {
  const out: Award[] = [];
  const byPlace = rows.slice().sort((a, b) => a.place - b.place);
  const give = (id: AwardId, list: readonly Standing[], score: (r: Standing) => number, higher: boolean, value: (r: Standing) => number) => {
    if (list.length === 0) return;
    const top = list.reduce((m, r) => (higher ? Math.max(m, score(r)) : Math.min(m, score(r))), higher ? -Infinity : Infinity);
    const all = list.filter((r) => score(r) === top);
    out.push({ id, participant: all[0]!.participant, name: all[0]!.name, value: value(all[0]!), ties: all.map((r) => ({ participant: r.participant, name: r.name })) });
  };
  give('fastest', byPlace.filter((r) => r.average !== null && r.correct >= 2), (r) => Math.round(r.average! / 100), false, (r) => r.average!);
  give('streak', byPlace.filter((r) => r.bestStreak >= 2), (r) => r.bestStreak, true, (r) => r.bestStreak);
  give('firsts', byPlace.filter((r) => r.firsts >= 1), (r) => r.firsts, true, (r) => r.firsts);
  const share = (r: Standing) => Math.round((r.correct / Math.max(1, r.answered)) * 100);
  give('accurate', byPlace.filter((r) => r.answered >= 3), share, true, share);
  return out;
}
