/**
 * 2026-12-07 (Eigentümer: „Kuriositäten am Ende, beim Podest — nur wenn etwas Interessantes geschah; wenn nichts, dann nichts";
 * zweite Runde: „etwas über eine Person, etwas über Ähnlichkeiten zwischen Personen, und über das ganze Spiel") — DIE
 * KURIOSITÄTEN DER ZAWODY, rein und ohne Netz (geprüft in `scripts/app-contest-check.mjs`).
 *
 * Drei Gruppen: PERSON (eine Person), PAAR (zwei Personen, die sich ähneln oder sich bekämpfen), SPIEL (das ganze Feld). Jede Art
 * hat eine Schwelle: unter ihr erscheint sie nicht; über ihr ein Gewicht (1 = gerade an der Schwelle). Gezeigt werden je Gruppe
 * die gewichtigsten (`LIMITS`), höchstens zwei je Person. Was ein Gerät nicht kennt (die Antworten der anderen), lässt die Art nur
 * nicht erscheinen.
 */

import type { RawRow, SessionStats } from './contestStats';

export type CuriosityGroup = 'person' | 'pair' | 'game';

export const CURIOSITIES = {
  person: ['tooQuick', 'streakGuard', 'samePlace', 'onlyUp', 'slowWhenWrong', 'hastyWhenWrong', 'comeback', 'lastToPodium', 'lostLead', 'wireToWire', 'lateLead', 'metronome',
    'warmUp', 'fadeOut', 'bigJump', 'bigDrop', 'bigHaul', 'quietThenBack', 'onlyRight', 'eternalSecond', 'patient', 'underdogFirst', 'hardOnes'],
  pair: ['battleBelow', 'twins', 'opposites', 'sameWrong', 'sameTempo', 'neckAndNeck', 'swaps'],
  game: ['photoFinish', 'leadChaos']
} as const;
export type CuriosityId = typeof CURIOSITIES[CuriosityGroup][number];
export const LIMITS: Record<CuriosityGroup, number> = { person: 5, pair: 3, game: 2 };

export interface Curiosity {
  readonly id: CuriosityId;
  readonly group: CuriosityGroup;
  /** Die Personen, um die es geht (keine, eine oder zwei). */
  readonly people: readonly string[];
  /** Werte für den Text: `name`, `other`, `n`, `of`, `q` (Nummer ab 1), `a`, `b` … */
  readonly vars: Readonly<Record<string, string | number>>;
  readonly weight: number;
}

const s1 = (ms: number): string => (ms / 1000).toFixed(1);
const median = (list: readonly number[]): number | null => {
  if (list.length === 0) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const answered = (r: RawRow) => r.device !== null;
const wrong = (r: RawRow) => answered(r) && !r.correct && !r.late;
const groupOf = (id: CuriosityId): CuriosityGroup => ((CURIOSITIES.pair as readonly string[]).includes(id) ? 'pair' : (CURIOSITIES.game as readonly string[]).includes(id) ? 'game' : 'person');

export function curiosities(stats: SessionStats, rows: readonly RawRow[]): Curiosity[] {
  const out: Curiosity[] = [];
  const nameOf = (id: string) => stats.people.find((p) => p.person === id)?.name ?? '';
  const add = (id: CuriosityId, people: readonly string[], weight: number, vars: Record<string, string | number> = {}) => {
    if (weight < 1) return;
    const named: Record<string, string | number> = { ...vars };
    if (people[0] !== undefined) named.name = nameOf(people[0]);
    if (people[1] !== undefined) named.other = nameOf(people[1]);
    out.push({ id, group: groupOf(id), people, weight, vars: named });
  };
  const best = <T,>(list: readonly T[], weight: (x: T) => number): T | undefined => list.reduce<T | undefined>((m, x) => (m === undefined || weight(x) > weight(m) ? x : m), undefined);

  const mine = new Map<string, RawRow[]>();
  for (const r of [...rows].sort((a, b) => a.question - b.question)) { const l = mine.get(r.person) ?? []; l.push(r); mine.set(r.person, l); }
  const people = stats.people.filter((p) => p.answered > 0);
  const qs = stats.questions;
  const nq = qs.length;
  const finalPlace = (id: string) => stats.people.find((p) => p.person === id)?.place ?? null;
  const tl = stats.timeline;
  const steps = [...new Set([...tl.values()].flatMap((l) => l.map((p) => p.question)))].sort((a, b) => a - b);
  const placeAt = (id: string, q: number) => tl.get(id)?.find((p) => p.question === q)?.place ?? null;
  const leaderAt = (q: number) => [...tl.entries()].find(([, l]) => l.some((p) => p.question === q && p.place === 1))?.[0] ?? null;
  const fieldAt = (q: number) => [...tl.values()].filter((l) => l.some((p) => p.question === q)).length;
  const winner = stats.people.find((p) => p.place === 1)?.person ?? null;
  const ranked = stats.people.filter((p) => p.place !== null).sort((a, b) => a.place! - b.place!);
  const byQ = new Map<number, RawRow[]>();
  for (const r of rows) { const l = byQ.get(r.question) ?? []; l.push(r); byQ.set(r.question, l); }

  /* ---- PERSON ------------------------------------------------------------------------------------------------------- */

  /* Zu schnell: war die Antwort die ERSTE überhaupt, war sie meist falsch (ab 3-mal zuerst, davon mindestens zwei Drittel falsch). */
  const firstAny = new Map<string, { n: number; wrong: number }>();
  for (const q of qs) {
    const first = (byQ.get(q.index) ?? []).filter((r) => answered(r) && r.reaction !== null).reduce<RawRow | null>((m, r) => (m === null || r.reaction! < m.reaction! ? r : m), null);
    if (first === null) continue;
    const had = firstAny.get(first.person) ?? { n: 0, wrong: 0 };
    firstAny.set(first.person, { n: had.n + 1, wrong: had.wrong + (first.correct ? 0 : 1) });
  }
  const tooQuick = best([...firstAny.entries()].filter(([, x]) => x.n >= 3 && x.wrong >= (x.n * 2) / 3), ([, x]) => x.wrong);
  if (tooQuick !== undefined) add('tooQuick', [tooQuick[0]], (tooQuick[1].wrong / tooQuick[1].n) * 1.5, { n: tooQuick[1].n, k: tooQuick[1].wrong });

  /* Die Serie schützen: lieber keine Antwort als eine falsche — mitten in einer Serie ausgelassen (ab 2-mal, öfter als falsch). */
  const guards = people.flatMap((p) => {
    let run = 0;
    let skips = 0;
    for (const r of mine.get(p.person) ?? []) {
      if (r.correct) run += 1;
      else if (wrong(r)) run = 0;
      else if (r.present && !answered(r) && run >= 2) skips += 1;
    }
    return skips >= 2 && skips > p.wrong ? [{ person: p.person, skips, best: p.bestStreak }] : [];
  });
  const guard = best(guards, (x) => x.skips);
  if (guard !== undefined) add('streakGuard', [guard.person], guard.skips / 2 + 0.2, { n: guard.skips, k: guard.best });

  /* Wie festgewachsen: auf demselben Platz nach mindestens drei Vierteln der Fragen (ab 6; nicht die durchgehende Erste). */
  const stuck = best([...tl.entries()].flatMap(([person, l]) => {
    if (l.length < 6) return [];
    const count = new Map<number, number>();
    for (const p of l) count.set(p.place, (count.get(p.place) ?? 0) + 1);
    const [place, n] = [...count.entries()].reduce((m, x) => (x[1] > m[1] ? x : m));
    return n >= l.length * 0.75 && !(place === 1 && n === l.length) ? [{ person, place, n, of: l.length }] : [];
  }), (x) => x.n / x.of);
  if (stuck !== undefined) add('samePlace', [stuck.person], stuck.n / (stuck.of * 0.75), { a: stuck.place, n: stuck.n, of: stuck.of });


  /* Nur bergauf: nie einen Platz verloren (ab 6 Schritten), dabei mindestens 3 Plätze gewonnen. */
  const climber = best([...tl.entries()].flatMap(([person, l]) => {
    if (l.length < 6 || l.slice(1).some((p, i) => p.place > l[i]!.place)) return [];
    const gain = l[0]!.place - l[l.length - 1]!.place;
    return gain >= 3 ? [{ person, gain, from: l[0]!.place, to: l[l.length - 1]!.place }] : [];
  }), (x) => x.gain);
  if (climber !== undefined) add('onlyUp', [climber.person], climber.gain / 3, { a: climber.from, b: climber.to });

  /* Zeit richtig gegen falsch (Mediane, je ab 3 Antworten). */
  const gaps = people.flatMap((p) => {
    const list = mine.get(p.person) ?? [];
    const rt = list.filter((x) => x.correct && x.reaction !== null).map((x) => x.reaction!);
    const wt = list.filter((x) => wrong(x) && x.reaction !== null).map((x) => x.reaction!);
    return rt.length < 3 || wt.length < 3 ? [] : [{ person: p.person, r: median(rt)!, w: median(wt)! }];
  });
  const slow = best(gaps.filter((g) => g.w >= g.r * 1.6 && g.w - g.r >= 3000), (g) => g.w / g.r);
  if (slow !== undefined) add('slowWhenWrong', [slow.person], slow.w / slow.r / 1.6, { a: s1(slow.r), b: s1(slow.w) });
  const hasty = best(gaps.filter((g) => g.r >= g.w * 1.6 && g.r - g.w >= 2000), (g) => g.r / g.w);
  if (hasty !== undefined) add('hastyWhenWrong', [hasty.person], hasty.r / hasty.w / 1.6, { a: s1(hasty.r), b: s1(hasty.w) });

  /* Aufholjagden. */
  const climbs = [...tl.entries()].flatMap(([person, l]) => {
    const end = finalPlace(person);
    if (l.length < 3 || end === null) return [];
    const worst = l.reduce((m, p) => (p.place > m.place ? p : m));
    return [{ person, from: worst.place, to: end, last: worst.place === fieldAt(worst.question) && fieldAt(worst.question) >= 4 }];
  });
  const podium = best(climbs.filter((c) => c.last && c.to <= 3), (c) => c.from - c.to);
  if (podium !== undefined) add('lastToPodium', [podium.person], 1 + (podium.from - podium.to) / 10, { a: podium.from, b: podium.to });
  /* Eine Aufholjagd zählt nur, wenn sie aufs Podest führte. */
  const climb = best(climbs.filter((c) => c.person !== podium?.person && c.to <= 3 && c.from - c.to >= 3), (c) => c.from - c.to);
  if (climb !== undefined) add('comeback', [climb.person], (climb.from - climb.to) / 3, { a: climb.from, b: climb.to });

  /* Die Führung (Person) und das Durcheinander an der Spitze (Spiel). */
  if (steps.length >= 4 && winner !== null) {
    const leaders = steps.map(leaderAt);
    const led = new Map<string, number>();
    for (const l of leaders) if (l !== null) led.set(l, (led.get(l) ?? 0) + 1);
    if (steps.length >= 5 && leaders.every((l) => l === winner)) add('wireToWire', [winner], 1 + steps.length / 10, { n: steps.length });
    const loser = best([...led.entries()].filter(([p, n]) => p !== winner && n >= Math.max(3, steps.length / 3)), ([, n]) => n);
    if (loser !== undefined) add('lostLead', [loser[0]], loser[1] / Math.max(3, steps.length / 3), { n: loser[1], end: finalPlace(loser[0]) ?? '–' });
    let since = leaders.length;
    while (since > 0 && leaders[since - 1] === winner) since -= 1;
    if (since > 0 && leaders.length - since <= 2) add('lateLead', [winner], 1.5, { q: steps[since]! + 1 });
    /* Niemand führte länger als zweimal hintereinander. */
    let longest = 0;
    let run = 0;
    let changes = 0;
    leaders.forEach((l, i) => { run = i > 0 && l === leaders[i - 1] ? run + 1 : 1; longest = Math.max(longest, run); if (i > 0 && l !== leaders[i - 1]) changes += 1; });
    if (steps.length >= 5 && longest <= 2 && changes >= 3) add('leadChaos', [], 1 + changes / 5, { n: changes, k: led.size });
  }

  /* Wie ein Metronom. */
  const steady = best(people.flatMap((p) => {
    const t = (mine.get(p.person) ?? []).filter((r) => r.correct && r.reaction !== null).map((r) => r.reaction!);
    if (t.length < 5) return [];
    const m = t.reduce((a, b) => a + b, 0) / t.length;
    const sd = Math.sqrt(t.reduce((a, b) => a + (b - m) ** 2, 0) / t.length);
    return m <= 0 ? [] : [{ person: p.person, cv: sd / m, m }];
  }).filter((x) => x.cv < 0.2), (x) => -x.cv);
  if (steady !== undefined) add('metronome', [steady.person], 0.2 / Math.max(0.05, steady.cv), { a: s1(steady.m) });

  /* Warm werden, nachlassen. */
  if (nq >= 6) {
    const half = qs[Math.floor(nq / 2)]!.index;
    const halves = people.flatMap((p) => {
      const list = (mine.get(p.person) ?? []).filter(answered);
      const a = list.filter((r) => r.question < half);
      const b = list.filter((r) => r.question >= half);
      return a.length < 3 || b.length < 3 ? [] : [{ person: p.person, a: a.filter((r) => r.correct).length / a.length, b: b.filter((r) => r.correct).length / b.length }];
    });
    const up = best(halves.filter((h) => h.a <= 0.4 && h.b >= 0.8), (h) => h.b - h.a);
    if (up !== undefined) add('warmUp', [up.person], (up.b - up.a) / 0.4, { a: Math.round(up.a * 100), b: Math.round(up.b * 100) });
    const down = best(halves.filter((h) => h.a >= 0.8 && h.b <= 0.4), (h) => h.a - h.b);
    if (down !== undefined) add('fadeOut', [down.person], (down.a - down.b) / 0.4, { a: Math.round(down.a * 100), b: Math.round(down.b * 100) });
  }

  /* Ein Schritt im Verlauf. */
  const moves = [...tl.entries()].flatMap(([person, l]) => l.slice(1).map((p, i) => ({ person, q: p.question, d: l[i]!.place - p.place })));
  const jump = best(moves.filter((m) => m.d >= 4), (m) => m.d);
  if (jump !== undefined) add('bigJump', [jump.person], jump.d / 4, { n: jump.d, q: jump.q + 1 });
  const drop = best(moves.filter((m) => -m.d >= 4), (m) => -m.d);
  if (drop !== undefined) add('bigDrop', [drop.person], -drop.d / 4, { n: -drop.d, q: drop.q + 1 });
  const bests = qs.map((q) => q.best?.points ?? 0).filter((x) => x > 0);
  const typical = median(bests);
  const haul = best([...tl.entries()].flatMap(([person, l]) => l.map((p) => ({ person, q: p.question, gained: p.gained }))), (x) => x.gained);
  if (haul !== undefined && typical !== null && bests.length >= 4 && haul.gained >= typical * 1.5) add('bigHaul', [haul.person], haul.gained / (typical * 1.5), { n: haul.gained, q: haul.q + 1 });

  /* Still, dann zurück. */
  const quiet = best([...mine.entries()].flatMap(([person, list]) => {
    let gap = 0;
    const found: { person: string; n: number; q: number }[] = [];
    for (const r of list) {
      if (r.present && !answered(r)) { gap += 1; continue; }
      if (r.correct && gap >= 3) found.push({ person, n: gap, q: r.question });
      if (answered(r)) gap = 0;
    }
    return found;
  }), (x) => x.n);
  if (quiet !== undefined) add('quietThenBack', [quiet.person], quiet.n / 3, { n: quiet.n, q: quiet.q + 1 });

  /* Mehrmals als Einzige(r) richtig (ab 3 Anwesenden). */
  const alone = new Map<string, number>();
  for (const q of qs) {
    if (q.correct !== 1 || q.present < 3) continue;
    const who = byQ.get(q.index)?.find((r) => r.correct)?.person;
    if (who !== undefined) alone.set(who, (alone.get(who) ?? 0) + 1);
  }
  const lonely = best([...alone.entries()].filter(([, n]) => n >= 2), ([, n]) => n);
  if (lonely !== undefined) add('onlyRight', [lonely[0]], lonely[1] / 2 + 0.5, { n: lonely[1] });

  /* Am häufigsten Zweite(r) (nicht die Siegerin). */
  if (steps.length >= 4) {
    const second = best(stats.people.filter((p) => p.person !== winner).map((p) => ({ person: p.person, n: steps.filter((q) => placeAt(p.person, q) === 2).length }))
      .filter((x) => x.n >= Math.max(3, steps.length / 3)), (x) => x.n);
    if (second !== undefined) add('eternalSecond', [second.person], second.n / Math.max(3, steps.length / 3), { n: second.n, of: steps.length });
  }

  /* Geduldig: nicht die erste Antwort, aber die erste richtige — andere waren schneller, aber falsch (ab 2-mal). */
  const patience = new Map<string, number>();
  for (const q of qs) {
    if (q.fastest === null) continue;
    const earlierWrong = (byQ.get(q.index) ?? []).some((r) => wrong(r) && r.reaction !== null && r.reaction < q.fastest!.ms);
    if (earlierWrong) patience.set(q.fastest.person, (patience.get(q.fastest.person) ?? 0) + 1);
  }
  const patient = best([...patience.entries()].filter(([, n]) => n >= 2), ([, n]) => n);
  if (patient !== undefined) add('patient', [patient[0]], patient[1] / 2, { n: patient[1] });

  /* Unterschätzt: untere Hälfte am Ende, aber einmal die schnellste richtige Antwort. */
  if (ranked.length >= 4) {
    const low = ranked.slice(Math.ceil(ranked.length / 2)).map((p) => p.person);
    const under = best(people.filter((p) => low.includes(p.person) && p.firsts >= 1), (p) => (finalPlace(p.person) ?? 0) + p.firsts);
    if (under !== undefined) { const q = qs.find((x) => x.fastest?.person === under.person)!; add('underdogFirst', [under.person], 1, { q: q.index + 1, a: s1(q.fastest!.ms) }); }
  }

  /* Die schweren Fragen: höchstens ein Drittel richtig (ab 3 Anwesenden); wer die meisten davon richtig hatte (ab 2). */
  const hard = qs.filter((q) => q.present >= 3 && (q.share ?? 1) <= 1 / 3).map((q) => q.index);
  if (hard.length >= 2) {
    const ace = best(people.map((p) => ({ person: p.person, n: (mine.get(p.person) ?? []).filter((r) => r.correct && hard.includes(r.question)).length })).filter((x) => x.n >= 2), (x) => x.n);
    if (ace !== undefined) add('hardOnes', [ace.person], ace.n / 2 + 0.3, { n: ace.n, of: hard.length });
  }

  /* ---- PAAR --------------------------------------------------------------------------------------------------------- */

  const pairs: [string, string][] = [];
  for (let i = 0; i < people.length; i += 1) for (let j = i + 1; j < people.length; j += 1) pairs.push([people[i]!.person, people[j]!.person]);
  const both = (a: string, b: string) => {
    const mb = new Map((mine.get(b) ?? []).filter(answered).map((r) => [r.question, r] as const));
    return (mine.get(a) ?? []).filter(answered).flatMap((r) => { const o = mb.get(r.question); return o === undefined ? [] : [[r, o] as const]; });
  };
  const shared = pairs.map(([a, b]) => ({ a, b, list: both(a, b) })).filter((x) => x.list.length >= 6);

  /* Zwillinge: dasselbe richtig und dasselbe falsch (ab 85 %, mit mindestens 2 gemeinsamen Fehlern). */
  const twins = best(shared.flatMap((x) => {
    const same = x.list.filter(([r, o]) => r.correct === o.correct).length / x.list.length;
    const bothWrong = x.list.filter(([r, o]) => !r.correct && !o.correct).length;
    return same >= 0.85 && bothWrong >= 2 ? [{ ...x, same, bothWrong }] : [];
  }), (x) => x.same + x.bothWrong / 100);
  if (twins !== undefined) add('twins', [twins.a, twins.b], twins.same / 0.85 + 0.1, { n: Math.round(twins.same * 100), of: twins.list.length });

  /* Gegensätze: wo die eine richtig lag, lag die andere falsch (ab 75 %). */
  const opp = best(shared.flatMap((x) => {
    const diff = x.list.filter(([r, o]) => r.correct !== o.correct).length / x.list.length;
    return diff >= 0.75 ? [{ ...x, diff }] : [];
  }), (x) => x.diff);
  if (opp !== undefined) add('opposites', [opp.a, opp.b], opp.diff / 0.75, { n: Math.round(opp.diff * 100), of: opp.list.length });

  /* Dieselbe falsche Antwort, mehrmals (nur, wo die Antworten bekannt sind). */
  const sameWrong = best(pairs.flatMap(([a, b]) => {
    const n = both(a, b).filter(([r, o]) => wrong(r) && wrong(o) && r.given !== undefined && JSON.stringify(r.given) === JSON.stringify(o.given)).length;
    return n >= 2 ? [{ a, b, n }] : [];
  }), (x) => x.n);
  if (sameWrong !== undefined) add('sameWrong', [sameWrong.a, sameWrong.b], sameWrong.n / 2 + 0.2, { n: sameWrong.n });

  /* Im selben Takt: fast dieselbe mittlere Zeit richtiger Antworten (Unterschied ≤ 0,15 s, je ab 4 richtigen). */
  const tempo = best(pairs.flatMap(([a, b]) => {
    const pa = stats.people.find((p) => p.person === a)!;
    const pb = stats.people.find((p) => p.person === b)!;
    if (pa.avgCorrect === null || pb.avgCorrect === null || pa.correct < 4 || pb.correct < 4) return [];
    const d = Math.abs(pa.avgCorrect - pb.avgCorrect);
    return d <= 150 ? [{ a, b, d, m: (pa.avgCorrect + pb.avgCorrect) / 2 }] : [];
  }), (x) => -x.d);
  if (tempo !== undefined) add('sameTempo', [tempo.a, tempo.b], 1 + (150 - tempo.d) / 300, { a: s1(tempo.m) });

  /* Kopf an Kopf: auf benachbarten Plätzen nach mindestens 70 % der Fragen (ab 5); und wer am häufigsten die Plätze tauschte. */
  if (steps.length >= 5) {
    const near = best(pairs.flatMap(([a, b]) => {
      const n = steps.filter((q) => { const pa = placeAt(a, q); const pb = placeAt(b, q); return pa !== null && pb !== null && Math.abs(pa - pb) === 1; }).length;
      return n >= steps.length * 0.7 ? [{ a, b, n }] : [];
    }), (x) => x.n);
    if (near !== undefined) add('neckAndNeck', [near.a, near.b], near.n / (steps.length * 0.7), { n: near.n, of: steps.length });
    const swaps = best(pairs.flatMap(([a, b]) => {
      let n = 0;
      let was: boolean | null = null;
      for (const q of steps) {
        const pa = placeAt(a, q); const pb = placeAt(b, q);
        if (pa === null || pb === null || pa === pb) continue;
        const ahead = pa < pb;
        if (was !== null && ahead !== was) n += 1;
        was = ahead;
      }
      return n >= 3 ? [{ a, b, n }] : [];
    }), (x) => x.n);
    if (swaps !== undefined) add('swaps', [swaps.a, swaps.b], swaps.n / 3, { n: swaps.n });
  }

  /* Der Kampf unter dem Podest: 2 oder 3 Personen, am Ende alle hinter Platz 3, nach mindestens 70 % der Fragen auf
     aufeinanderfolgenden Plätzen, mindestens einmal getauscht, und im Mittel kaum Punkte auseinander (≤ die übliche Bestpunktzahl
     einer Frage). Drei schlagen zwei. */
  if (steps.length >= 5 && typical !== null) {
    const below = ranked.filter((p) => p.place! > 3).map((p) => p.person);
    const at = (id: string, q: number) => tl.get(id)?.find((p) => p.question === q);
    const fights: { group: string[]; n: number; gap: number }[] = [];
    const consider = (group: string[]) => {
      let n = 0;
      let gapSum = 0;
      let order = '';
      let swaps = 0;
      for (const q of steps) {
        const pts = group.map((id) => at(id, q));
        if (pts.some((p) => p === undefined)) continue;
        const places = pts.map((p) => p!.place).sort((a, b) => a - b);
        if (places.every((pl, i) => i === 0 || pl === places[i - 1]! + 1)) {
          n += 1;
          const totals = pts.map((p) => p!.total);
          gapSum += Math.max(...totals) - Math.min(...totals);
        }
        const now = [...group].sort((a, b) => at(a, q)!.place - at(b, q)!.place).join('|');
        if (order !== '' && now !== order) swaps += 1;
        order = now;
      }
      if (n >= steps.length * 0.7 && swaps >= 1 && gapSum / Math.max(1, n) <= typical) fights.push({ group, n, gap: gapSum / Math.max(1, n) });
    };
    for (let i = 0; i < below.length; i += 1) for (let j = i + 1; j < below.length; j += 1) {
      consider([below[i]!, below[j]!]);
      for (let k = j + 1; k < below.length; k += 1) consider([below[i]!, below[j]!, below[k]!]);
    }
    const fight = best(fights, (x) => x.group.length * 100 + x.n - x.gap / 1000);
    if (fight !== undefined) {
      const names = fight.group.map(nameOf);
      add('battleBelow', fight.group, 1.3 + fight.group.length / 10, { names: names.join(', '), n: fight.n, of: steps.length, a: Math.round(fight.gap) });
    }
  }

  /* ---- SPIEL -------------------------------------------------------------------------------------------------------- */

  if (ranked.length >= 2 && ranked[0]!.points > 0) {
    const gap = ranked[0]!.points - ranked[1]!.points;
    const share = gap / ranked[0]!.points;
    if (share <= 0.03) add('photoFinish', [ranked[0]!.person, ranked[1]!.person], 1 + (0.03 - share) * 30, { n: gap });
  }

  /* Je Gruppe die gewichtigsten; eine Person höchstens zweimal. */
  const per = new Map<string, number>();
  const taken = new Map<CuriosityGroup, number>();
  return out.sort((a, b) => b.weight - a.weight).filter((c) => {
    if (c.people.some((p) => (per.get(p) ?? 0) >= 2) || (taken.get(c.group) ?? 0) >= LIMITS[c.group]) return false;
    for (const p of c.people) per.set(p, (per.get(p) ?? 0) + 1);
    taken.set(c.group, (taken.get(c.group) ?? 0) + 1);
    return true;
  });
}
