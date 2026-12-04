/**
 * 2026-12-04 (Eigentümer: „eine große Statistik der Zawody — Punkte über die ganze Sitzung, richtige Antworten, wer die längste
 * Serie hatte … Die Statistik kommt aus den Rohdaten jeder Frage: wann sie kam, wie lange jemand zur Antwort brauchte — nicht
 * aus etwas schon Gerechnetem. Und was ist bei zusammengeführten Geräten?") — DIE STATISTIK DER ZAWODY, rein und ohne Netz
 * (geprüft in `scripts/app-contest-check.mjs`).
 *
 * <b>Die Rohdaten</b> liegen im Strom der Sitzung beim Dienst, Ereignis für Ereignis, und gehen nie verloren: die Frage
 * (`question`: wann sie auf allen Geräten erschien, bis wann sie offen war, welche Karte), jede Antwort (`answer`: was gegeben
 * wurde, wann der Dienst sie annahm, wann die Frage auf DIESEM Gerät erschien, wie lange das Gerät selbst bis zur Antwort maß,
 * seine Laufzeit), dazu Pausen, Entfernen und Wiederaufnehmen, Zusammenführungen. Daraus entsteht hier je Person und Frage eine
 * ROHZEILE (`rawRows`); alles Weitere wird aus diesen Zeilen gerechnet. Was beim Aufdecken vergeben wurde (die Punkte,
 * `reveal`), steht daneben als das, was gezählt wurde — gerechnet, aber festgehalten.
 *
 * <b>Zusammengeführt</b> (ein Mensch auf einem neuen Gerät, vom Gastgeber verbunden): beide Geräte sind EINE Person; zählt die
 * erste Antwort je Frage, gleich von welchem Gerät (`readContest`). Die Zeile nennt das Gerät, das antwortete.
 * <b>Später dazugekommen</b>: Fragen vor dem Beitritt sind „nicht dabei", nicht „keine Antwort".
 * <b>Pausen</b> zählen nie in eine Zeit.
 */

import type { Card } from '../cardBasics';
import { effectiveReaction, foldScores, inTime, answerWindow, pausedBetween, personOf, rank, type ContestState, type Score } from './contestModel';

/** Eine Person und eine Frage — so, wie es geschah. */
export interface RawRow {
  readonly person: string;
  readonly name: string;
  readonly question: number;
  readonly cardKey: string | null;
  readonly form: string;
  /** Wann die Frage auf allen Geräten erschien (Dienstzeit, ms); im Rennen: sein Beginn. */
  readonly startsAt: number;
  /** Bis wann sie offen war (ohne Pausen) — `null`: ohne Uhr. */
  readonly deadline: number | null;
  /** War die Person da (vor der Frage beigetreten)? */
  readonly present: boolean;
  /** Das Gerät, das antwortete (bei einer zusammengeführten Person vielleicht ein anderes). `null`: keine Antwort. */
  readonly device: string | null;
  /** Wann die Frage auf diesem Gerät erschien (Dienstzeit, vom Gerät gemeldet). */
  readonly shownAt: number | null;
  /** Wann der Dienst die Antwort annahm (Dienstzeit). */
  readonly answeredAt: number | null;
  /** Was das Gerät selbst vom Erscheinen bis zur Antwort maß (ms). */
  readonly deviceReaction: number | null;
  /** Die Laufzeit hin und zurück, die das Gerät zuletzt maß (ms). */
  readonly rtt: number | null;
  /** Wie lange zwischen Erscheinen und Annahme pausiert wurde (ms). */
  readonly paused: number;
  /** Die Zeit, die zählt (`effectiveReaction`, ohne Pausen). */
  readonly reaction: number | null;
  readonly given: unknown;
  /** 0…1 nach der Karte; `null`: keine Antwort. */
  readonly correctness: number | null;
  readonly correct: boolean;
  readonly late: boolean;
  /** Was beim Aufdecken vergeben wurde (`null`: noch nicht aufgedeckt, oder nichts). */
  readonly points: number | null;
}

const median = (list: readonly number[]): number | null => {
  if (list.length === 0) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};
const mean = (list: readonly number[]): number | null => (list.length === 0 ? null : Math.round(list.reduce((a, b) => a + b, 0) / list.length));

/**
 * Die Personen der Zawody (zusammengeführte Geräte zählen nicht extra) — auch Entfernte: ihre Antworten bleiben Statistik.
 * 2026-12-04 — ein GERÄT sieht keine Beitritte (sie sind an den Gastgeber versiegelt): dort kommen die Personen aus dem, was
 * alle sehen — den Ergebnissen und Ständen jedes Aufdeckens, den Punkten im Rennen.
 */
function people(s: ContestState): { id: string; name: string; team: string | null }[] {
  const out = new Map<string, { id: string; name: string; team: string | null }>();
  for (const e of [...s.entrants.values()].sort((a, b) => a.seq - b.seq)) if (e.mergedInto === null) out.set(e.id, { id: e.id, name: e.name, team: e.team });
  const seen = (participant: string, name?: string, team?: string | null) => {
    const id = personOf(s, participant);
    const had = out.get(id);
    if (had === undefined) out.set(id, { id, name: name ?? '', team: team ?? null });
    else if (had.name === '' && name !== undefined && name !== '') out.set(id, { ...had, name, team: had.team ?? team ?? null });
  };
  for (const r of [...s.reveals.values()].sort((a, b) => a.index - b.index)) {
    for (const sc of r.scores) seen(sc.participant, sc.name, sc.team);
    for (const x of r.results) seen(x.participant);
  }
  for (const sc of s.scores) seen(sc.participant, sc.name, sc.team);
  for (const m of s.marks) seen(m.participant);
  return [...out.values()];
}

/** Wann eine Person zuerst da war: der früheste Beitritt ihrer Geräte (Stelle im Strom). */
function joinedSeq(s: ContestState, person: string): number {
  let seq = Number.POSITIVE_INFINITY;
  for (const e of s.entrants.values()) if (e.id === person || e.mergedInto === person) seq = Math.min(seq, e.seq);
  return seq;
}

/**
 * DIE ROHZEILEN — je Person und gestellter Frage eine (live: jede Frage, die erschien; im Rennen: jede Karte). `check`: wie
 * richtig eine Antwort ist (0…1, nach der Karte). `cardOf`: die GANZE Karte einer Frage nach Schlüssel und Stelle (die Frage im
 * Strom trägt sie ohne Antwort; aufgedeckt zählt die Karte des Aufdeckens).
 *
 * 2026-12-04 — AUF EINEM GERÄT (oder der Leinwand ohne Schlüssel des Gastgebers) fehlen die Antworten der anderen: dann ist die
 * Zeile das, was das Aufdecken allen sagte (richtig, Zeit, zu spät, Punkte; im Rennen die Punkte je Karte) — ohne `given`,
 * ausser der eigenen Antwort (`own`, was dieses Gerät schickte). Dabei war, wer im Stand dieses Aufdeckens steht.
 */
export function rawRows(s: ContestState, check: (card: Card, given: unknown) => number, cardOf: (key: string | null, index: number) => Card | undefined,
  own?: { readonly person: string; readonly given: (index: number) => unknown }): RawRow[] {
  const out: RawRow[] = [];
  const who = people(s);
  const live = s.config?.mode !== 'race';
  const asked = live
    ? s.questions.map((q) => ({ index: q.index, card: s.reveals.get(q.index)?.card ?? cardOf(q.key, q.index), key: q.key, startsAt: q.startsAt, deadline: q.deadline, seq: q.seq, window: answerWindow(q, s.timers.get(q.index)) }))
    : s.race === null ? [] : s.race.keys.map((key, index) => ({ index, card: cardOf(key, index) ?? s.race!.cards[index], key, startsAt: s.race!.startsAt, deadline: s.race!.endsAt, seq: 0, window: null as number | null }));
  for (const q of asked) {
    const reveal = s.reveals.get(q.index);
    const answers = s.answers.get(q.index);
    const inScores = new Set((reveal?.scores ?? []).map((sc) => personOf(s, sc.participant)));
    for (const p of who) {
      const a = answers?.get(p.id);
      const joined = joinedSeq(s, p.id);
      const present = !live || (Number.isFinite(joined) ? joined < q.seq : inScores.has(p.id));
      /* Das Ergebnis des Geräts, das antwortete (vor einer Zusammenführung trägt es dessen Kennung), sonst das der Person. */
      const result = reveal?.results.find((r) => r.participant === a?.device) ?? reveal?.results.find((r) => personOf(s, r.participant) === p.id);
      const mark = live ? undefined : s.marks.find((m) => personOf(s, m.participant) === p.id && m.index === q.index);
      if (a === undefined && (result !== undefined || mark !== undefined)) {
        /* Nur aus dem Aufdecken (ein Gerät sieht die Antworten der anderen nie). */
        const given = own !== undefined && own.person === p.id ? own.given(q.index) : undefined;
        const correct = result?.correct ?? mark?.correct ?? false;
        const late = result?.late ?? false;
        out.push({
          person: p.id, name: p.name, question: q.index, cardKey: q.key, form: q.card?.answer.form ?? '', startsAt: q.startsAt, deadline: q.deadline, present: true,
          device: result?.participant ?? mark?.participant ?? p.id, shownAt: null, answeredAt: null, deviceReaction: null, rtt: null, paused: 0,
          reaction: result === undefined || result.reaction >= Number.MAX_SAFE_INTEGER ? null : result.reaction, given,
          correctness: given !== undefined && q.card !== undefined ? check(q.card, given) : late ? null : correct ? 1 : 0,
          correct, late, points: result?.points?.total ?? mark?.points ?? null
        });
        continue;
      }
      if (a === undefined) {
        out.push({ person: p.id, name: p.name, question: q.index, cardKey: q.key, form: q.card?.answer.form ?? '', startsAt: q.startsAt, deadline: q.deadline, present: present || s.answered.get(q.index)?.has(p.id) === true,
          device: null, shownAt: null, answeredAt: null, deviceReaction: null, rtt: null, paused: 0, reaction: null, given: undefined, correctness: null, correct: false, late: false, points: null });
        continue;
      }
      const paused = pausedBetween(s.pauses, q.startsAt, a.at);
      const reaction = live ? effectiveReaction(a, q.startsAt, a.at, paused) : Math.max(0, a.reaction);
      const correctness = q.card === undefined ? null : check(q.card, a.given);
      const late = result?.late ?? (live ? !inTime(reaction, q.window) : false);
      out.push({
        person: p.id, name: p.name, question: q.index, cardKey: q.key, form: q.card?.answer.form ?? '', startsAt: q.startsAt, deadline: q.deadline, present: true,
        device: a.device, shownAt: a.shownAt, answeredAt: a.at, deviceReaction: a.reaction >= Number.MAX_SAFE_INTEGER ? null : a.reaction, rtt: a.rtt, paused,
        reaction: reaction >= Number.MAX_SAFE_INTEGER ? null : reaction, given: a.given, correctness,
        correct: !late && correctness !== null && correctness >= 0.999, late,
        points: result?.points?.total ?? (live ? null : s.marks.find((m) => m.participant === p.id && m.index === q.index)?.points ?? null)
      });
    }
  }
  return out;
}

/* -- Daraus gerechnet ------------------------------------------------------------------------------------------------- */

export interface PersonStats {
  readonly person: string;
  readonly name: string;
  readonly team: string | null;
  readonly removed: boolean;
  readonly place: number | null;
  readonly points: number;
  readonly present: number;
  readonly answered: number;
  readonly correct: number;
  readonly wrong: number;
  readonly late: number;
  readonly missed: number;
  /** Anteil richtiger an beantworteten (0…1); `null`: nichts beantwortet. */
  readonly accuracy: number | null;
  readonly bestStreak: number;
  readonly firsts: number;
  /** Mittlere und schnellste Zeit richtiger Antworten (ms). */
  readonly avgCorrect: number | null;
  readonly fastest: number | null;
  /** Mittlere Zeit aller Antworten (ms). */
  readonly avgAll: number | null;
  /** Geräte, von denen geantwortet wurde (mehr als eines: zusammengeführt). */
  readonly devices: number;
}

export interface QuestionStats {
  readonly index: number;
  readonly cardKey: string | null;
  readonly form: string;
  readonly present: number;
  readonly answered: number;
  readonly correct: number;
  readonly late: number;
  readonly share: number | null;
  readonly avg: number | null;
  readonly median: number | null;
  /** Wer am schnellsten richtig war, und wie schnell. */
  readonly fastest: { readonly person: string; readonly name: string; readonly ms: number } | null;
  readonly avgPoints: number | null;
  /** 2026-12-04 — die meisten Punkte, die jemand für diese Frage bekam (und wer). */
  readonly best: { readonly person: string; readonly name: string; readonly points: number } | null;
  /** 2026-12-04 — wie lange die Frage offen war: vom Erscheinen bis zum Aufdecken, ohne Pausen (ms); `null`: nicht aufgedeckt / Rennen. */
  readonly open: number | null;
  /** 2026-12-04 — die Rundenuhr dieser Frage (ms); `null`: ohne Uhr. */
  readonly limit: number | null;
  /** 2026-12-04 — die langsamste Antwort (ms). */
  readonly slowest: number | null;
  /** Die gegebenen Antworten, gezählt (als JSON gleich), die häufigste zuerst. */
  readonly given: readonly { readonly given: unknown; readonly count: number; readonly correct: boolean }[];
}

/** Nach einer Frage: die Summe, der Platz und was diese Frage brachte (`gained`). */
export interface TimelinePoint { readonly question: number; readonly total: number; readonly place: number; readonly gained: number }

export interface SessionStats {
  readonly people: readonly PersonStats[];
  readonly questions: readonly QuestionStats[];
  /** Je Person ihre Punkte und ihr Platz nach jeder aufgedeckten Frage (live) — aus den beim Aufdecken vergebenen Punkten. */
  readonly timeline: ReadonlyMap<string, readonly TimelinePoint[]>;
  readonly totals: { readonly answers: number; readonly correct: number; readonly share: number | null; readonly avg: number | null; readonly questions: number; readonly people: number };
  /** Die Höhepunkte: längste Serie, am schnellsten, am genauesten, am häufigsten zuerst, die schwerste und die leichteste Frage. */
  readonly highlights: {
    readonly streak: PersonStats | null;
    readonly fastest: PersonStats | null;
    readonly accurate: PersonStats | null;
    readonly firsts: PersonStats | null;
    readonly hardest: QuestionStats | null;
    readonly easiest: QuestionStats | null;
  };
}

export function sessionStats(s: ContestState, rows: readonly RawRow[]): SessionStats {
  const persons = people(s);
  const scoreOf = new Map((s.scores.length > 0 ? s.scores : []).map((x) => [x.participant, x] as const));
  const placeOf = new Map(rank(s.scores).map((x, i) => [x.participant, i + 1] as const));
  const byQuestion = new Map<number, RawRow[]>();
  for (const r of rows) { const l = byQuestion.get(r.question) ?? []; l.push(r); byQuestion.set(r.question, l); }
  const order = [...byQuestion.keys()].sort((a, b) => a - b);

  /* Erste je Frage: die schnellste richtige Antwort (nach der Zeit, die zählt). */
  const firstOf = new Map<number, string>();
  for (const q of order) {
    const right = (byQuestion.get(q) ?? []).filter((r) => r.correct && r.reaction !== null);
    if (right.length > 0) firstOf.set(q, right.reduce((a, b) => (b.reaction! < a.reaction! ? b : a)).person);
  }

  const peopleStats: PersonStats[] = persons.map((p) => {
    const mine = rows.filter((r) => r.person === p.id).sort((a, b) => a.question - b.question);
    const answeredRows = mine.filter((r) => r.device !== null);
    const correctRows = answeredRows.filter((r) => r.correct);
    let streak = 0;
    let best = 0;
    for (const r of mine) {
      if (r.device === null) continue;
      if (r.correct) { streak += 1; best = Math.max(best, streak); } else if (!r.late) streak = 0;
    }
    const sc: Score | undefined = scoreOf.get(p.id);
    const correctTimes = correctRows.map((r) => r.reaction).filter((x): x is number => x !== null);
    return {
      person: p.id, name: p.name, team: p.team, removed: s.removed.has(p.id), place: placeOf.get(p.id) ?? null,
      points: sc?.total ?? answeredRows.reduce((sum, r) => sum + (r.points ?? 0), 0),
      present: mine.filter((r) => r.present).length,
      answered: answeredRows.length,
      correct: correctRows.length,
      wrong: answeredRows.filter((r) => !r.correct && !r.late).length,
      late: answeredRows.filter((r) => r.late).length,
      missed: mine.filter((r) => r.present && r.device === null).length,
      accuracy: answeredRows.length === 0 ? null : correctRows.length / answeredRows.length,
      bestStreak: best,
      firsts: order.filter((q) => firstOf.get(q) === p.id).length,
      avgCorrect: mean(correctTimes),
      fastest: correctTimes.length === 0 ? null : Math.min(...correctTimes),
      avgAll: mean(answeredRows.map((r) => r.reaction).filter((x): x is number => x !== null)),
      devices: new Set(answeredRows.map((r) => r.device)).size
    };
  });

  const nameOf = new Map(persons.map((p) => [p.id, p.name] as const));

  const questionStats: QuestionStats[] = order.map((q) => {
    const list = byQuestion.get(q) ?? [];
    const answered = list.filter((r) => r.device !== null);
    const times = answered.map((r) => r.reaction).filter((x): x is number => x !== null);
    const fastest = firstOf.get(q);
    const fastRow = fastest === undefined ? undefined : list.find((r) => r.person === fastest);
    const counts = new Map<string, { given: unknown; count: number; correct: boolean }>();
    for (const r of answered) {
      const key = JSON.stringify(r.given ?? null);
      const had = counts.get(key);
      if (had === undefined) counts.set(key, { given: r.given, count: 1, correct: r.correctness !== null && r.correctness >= 0.999 }); else had.count += 1;
    }
    const pts = answered.map((r) => r.points).filter((x): x is number => x !== null);
    const top = answered.reduce<RawRow | null>((m, r) => (r.points !== null && r.points > 0 && (m === null || r.points > (m.points ?? 0)) ? r : m), null);
    const qq = s.questions.find((x) => x.index === q);
    const rv = s.reveals.get(q);
    return {
      index: q, cardKey: list[0]?.cardKey ?? null, form: list[0]?.form ?? '',
      present: list.filter((r) => r.present).length,
      answered: answered.length,
      correct: answered.filter((r) => r.correct).length,
      late: answered.filter((r) => r.late).length,
      share: answered.length === 0 ? null : answered.filter((r) => r.correct).length / Math.max(1, list.filter((r) => r.present).length),
      avg: mean(times),
      median: median(times),
      fastest: fastest === undefined || fastRow?.reaction == null ? null : { person: fastest, name: nameOf.get(fastest) ?? '', ms: fastRow.reaction },
      avgPoints: mean(pts),
      best: top === null ? null : { person: top.person, name: nameOf.get(top.person) ?? top.name, points: top.points ?? 0 },
      open: qq === undefined || rv === undefined ? null : Math.max(0, rv.at - qq.startsAt - pausedBetween(s.pauses, qq.startsAt, rv.at)),
      limit: qq?.deadline == null ? null : Math.max(0, qq.deadline - qq.startsAt),
      slowest: times.length === 0 ? null : Math.max(...times),
      given: [...counts.values()].sort((a, b) => b.count - a.count)
    };
  });

  /* Der Verlauf: nach jeder aufgedeckten Frage die Summen und Plätze, wie das Aufdecken sie festhielt. */
  const timeline = new Map<string, TimelinePoint[]>();
  for (const r of [...s.reveals.values()].sort((a, b) => a.index - b.index)) {
    const ranked = rank(foldScores(s, r.scores));
    ranked.forEach((sc, i) => {
      const l = timeline.get(sc.participant) ?? [];
      const before = l.length === 0 ? 0 : l[l.length - 1]!.total;
      l.push({ question: r.index, total: sc.total, place: i + 1, gained: sc.total - before });
      timeline.set(sc.participant, l);
    });
  }

  const answeredAll = rows.filter((r) => r.device !== null);
  const pick = <T,>(list: readonly T[], better: (a: T, b: T) => boolean): T | null => list.reduce<T | null>((m, x) => (m === null || better(x, m) ? x : m), null);
  const withAnswers = peopleStats.filter((p) => p.answered > 0);
  const asked = questionStats.filter((q) => q.answered > 0);
  return {
    people: [...peopleStats].sort((a, b) => (a.place ?? 999) - (b.place ?? 999) || b.points - a.points || a.name.localeCompare(b.name)),
    questions: questionStats,
    timeline,
    totals: {
      answers: answeredAll.length,
      correct: answeredAll.filter((r) => r.correct).length,
      share: answeredAll.length === 0 ? null : answeredAll.filter((r) => r.correct).length / answeredAll.length,
      avg: mean(answeredAll.map((r) => r.reaction).filter((x): x is number => x !== null)),
      questions: order.length,
      people: persons.length
    },
    highlights: {
      streak: pick(withAnswers.filter((p) => p.bestStreak >= 2), (a, b) => a.bestStreak > b.bestStreak),
      fastest: pick(withAnswers.filter((p) => p.avgCorrect !== null && p.correct >= 2), (a, b) => a.avgCorrect! < b.avgCorrect!),
      accurate: pick(withAnswers.filter((p) => p.answered >= 3), (a, b) => (a.accuracy ?? 0) > (b.accuracy ?? 0) || ((a.accuracy ?? 0) === (b.accuracy ?? 0) && a.correct > b.correct)),
      firsts: pick(withAnswers.filter((p) => p.firsts > 0), (a, b) => a.firsts > b.firsts),
      hardest: pick(asked, (a, b) => (a.share ?? 1) < (b.share ?? 1)),
      easiest: pick(asked, (a, b) => (a.share ?? 0) > (b.share ?? 0))
    }
  };
}

/** Die Rohzeilen als CSV (Semikolon, für Tabellen in Polen und Deutschland): Kopf `head`, Werte, wie sie sind; `given` als JSON. */
export function rawCsv(rows: readonly RawRow[], head: readonly string[], givenText: (r: RawRow) => string): string {
  const cell = (v: unknown): string => {
    const text = v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v);
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const iso = (ms: number | null) => (ms === null ? '' : new Date(ms).toISOString());
  const lines = rows.map((r) => [
    r.question + 1, r.cardKey ?? '', r.form, r.name, r.person, r.device ?? '', r.present ? 1 : 0, iso(r.startsAt), iso(r.deadline), iso(r.shownAt), iso(r.answeredAt),
    r.deviceReaction ?? '', r.rtt ?? '', r.paused, r.reaction ?? '', givenText(r), r.given === undefined ? '' : JSON.stringify(r.given), r.correctness ?? '', r.correct ? 1 : 0, r.late ? 1 : 0, r.points ?? ''
  ].map(cell).join(';'));
  return [head.map(cell).join(';'), ...lines].join('\n');
}
