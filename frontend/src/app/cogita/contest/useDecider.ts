/**
 * 2026-12-02 — DIE LEINWAND ENTSCHEIDET (Zawody). Nur der Tab, dessen Meldung `decider` die jüngste ist, führt dies aus — die
 * anderen zeigen nur. Viermal je Sekunde fragt er das Modell (`autoDecision`, `commandDecision`), was jetzt geschieht, und tut
 * es genau einmal (je Entscheidung ein Schlüssel: `ask:3`, `reveal:3`, …): fragen, die Uhr der ersten Antwort, aufdecken mit
 * Punkten, die nächste Frage, Ende. Dazu gibt er Geräten, die mit dem Code kamen, den Schlüssel (`grant`), und meldet alle 15 s,
 * dass er lebt (`beat`).
 *
 * Nach der Durchsicht (2026-12-02): entschieden wird erst, wenn der ganze Strom da und geöffnet ist und die Karten der Baza
 * geladen sind (`ready`); gezählt wird mit der Karte, deren Schlüssel die Frage nennt; ein misslungenes Senden wird nach 3 s
 * wiederholt, nicht viermal je Sekunde.
 */

import { useEffect, useRef, useState } from 'react';

import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { setSessionState, stripCard, type Credentials } from '../live';
import { grantKey, postHost } from './contestApi';
import { serverNow } from './clock';
import {
  activeEntrants, autoDecision, CALL_WAIT, callDecision, commandDecision, leadTime, liveDevices, memberAliases, raceEnd, rank, revealGrace, roundDeadlineOf, rttsOf, scoreLive, scoreRace, tallyOf,
  type ContestState, type Decision
} from './contestModel';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;

/** So viele Bytes (JSON, UTF-8) gehen höchstens in einen Teil des Rennens — der Dienst nimmt 64 KiB versiegelt. */
const RACE_PART_BYTES = 45_000;
const utf8 = new TextEncoder();
const bytesOf = (value: unknown): number => utf8.encode(JSON.stringify(value)).length;

/** Nach einem misslungenen Senden: so lange warten (ms), bevor dieselbe Entscheidung wieder versucht wird. */
const RETRY_AFTER = 3000;

export interface DeciderInput {
  readonly sessionId: string;
  readonly state: ContestState;
  /** Die Karten der Fragen in ihrer Folge (aus der Konfiguration, wie die Baza sie hat). */
  readonly deck: readonly Card[];
  /** Jede Karte der Baza nach Schlüssel. */
  readonly byKey: ReadonlyMap<string, Card>;
  /** Strom ganz da und geöffnet, Karten geladen. */
  readonly ready: boolean;
  readonly key: Uint8Array | undefined;
  readonly epoch: number;
  readonly tab: string;
  readonly sessionState: string | null;
  readonly poke: () => void;
  /** Womit sich der Gastgeber ausweist — nur bei einer vorübergehenden Sitzung (`temporary.ts`); sonst das Konto. */
  readonly cred?: Credentials;
}

export function useDecider({ sessionId, state, deck, byKey, ready, key, epoch, tab, sessionState, poke, cred }: DeciderInput): { deciding: boolean; claim: () => Promise<void>; problem: string | null } {
  const deciding = state.decider?.tab === tab;
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(new Set<string>());
  const failedAt = useRef(new Map<string, number>());
  const busy = useRef(false);
  const handled = useRef(new Set<number>());
  const lastBeat = useRef(0);
  const lastScores = useRef(0);
  /* Antworten, deren offene Hälfte schon da ist, die aber noch geöffnet werden: seit wann (ms) — vor dem Aufdecken kurz warten. */
  const pendingSince = useRef(new Map<string, number>());
  const [tick, setTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setTick((n) => n + 1), 250); return () => window.clearInterval(id); }, []);

  const send = async (list: readonly { kind: string; body?: unknown; plain?: unknown }[]) => {
    if (key === undefined || list.length === 0) return;
    await postHost(sessionId, key, epoch, list, cred);
    poke();
  };

  const claim = async () => {
    if (key === undefined) return;
    await send([{ kind: 'decider', plain: { tab } }]);
  };

  /** Die Karte, mit der eine Frage gestellt wurde — nach ihrem Schlüssel, sonst (ältere Fragen) nach ihrer Stelle. */
  const cardOf = (questionKey: string | null, index: number): Card | undefined => (questionKey !== null ? byKey.get(questionKey) : deck[index]);

  /* Was Entscheidungen bedeuten. */
  const execute = async (d: Decision): Promise<void> => {
    const config = state.config;
    if (config === null || d.kind === 'none') return;
    const now = serverNow();
    if (d.kind === 'ask') {
      if (config.mode === 'race') {
        const startsAt = now + leadTime(rttsOf(state));
        const endsAt = startsAt + config.raceSeconds * 1000;
        const keys = config.cards.filter((k) => byKey.has(k));
        const parts: { from: number; cards: Card[]; keys: string[] }[] = [];
        let size = 0;
        keys.forEach((k, i) => {
          const stripped = stripCard(byKey.get(k)!);
          const bytes = bytesOf(stripped);
          if (bytes > RACE_PART_BYTES) throw new Error(`card too large: ${k}`); // i18n-ignore
          if (parts.length === 0 || size + bytes > RACE_PART_BYTES) { parts.push({ from: i, cards: [], keys: [] }); size = 0; }
          parts[parts.length - 1]!.cards.push(stripped);
          parts[parts.length - 1]!.keys.push(k);
          size += bytes;
        });
        await send(parts.map((p) => ({ kind: 'race', body: { from: p.from, keys: p.keys, total: keys.length, cards: p.cards, startsAt, endsAt } })));
      } else {
        const card = deck[d.index];
        if (card === undefined) return;
        const startsAt = now + leadTime(rttsOf(state));
        /* 2026-12-07 — die Rundenuhr mit dem Zeitfaktor der Frage (`"time"`). */
        const deadline = roundDeadlineOf(config.rules, card, startsAt);
        const ready = state.deck.get(d.index)?.key === card.key;
        await send([{ kind: 'question', body: { index: d.index, key: card.key, total: deck.length, ...(ready ? {} : { card: stripCard(card) }), startsAt, deadline } }]);
      }
      if (sessionState === 'lobby') await setSessionState(sessionId, 'running', cred).catch(() => undefined);
      return;
    }
    /* 2026-12-07 — der Aufruf vor dem Start: jedes Gerät bestätigt, dann beginnt es (`callDecision`). */
    if (d.kind === 'call') {
      /* 2026-12-07 — mit dem Aufruf DER VORRAT (live): alle Karten ganz, in Teilen; die Geräte bestätigen erst, wenn sie ihn haben.
         Danach tragen Frage und Aufdecken keine Karte mehr — nur noch den Moment. */
      const parts: { from: number; cards: Card[] }[] = [];
      if (config.mode === 'live') {
        let size = 0;
        deck.forEach((card, i) => {
          const bytes = bytesOf(card);
          if (bytes > RACE_PART_BYTES) throw new Error(`card too large: ${card.key}`); // i18n-ignore
          if (parts.length === 0 || size + bytes > RACE_PART_BYTES) { parts.push({ from: i, cards: [] }); size = 0; }
          parts[parts.length - 1]!.cards.push(card);
          size += bytes;
        });
      }
      await send([...parts.map((p) => ({ kind: 'deck', body: p })), { kind: 'call', plain: { until: serverNow() + CALL_WAIT, deck: parts.length > 0 } }]);
      return;
    }
    if (d.kind === 'timer') { await send([{ kind: 'timer', body: { index: d.index, deadline: d.deadline } }]); return; }
    if (d.kind === 'reveal') {
      const q = state.current;
      const card = q === null ? undefined : cardOf(q.key, q.index);
      if (q === null || q.index !== d.index) return;
      if (card === undefined) throw new Error(`card missing: ${q.key ?? q.index}`); // i18n-ignore
      const { results, scores } = scoreLive(state, q, card, check);
      const counted = new Set(activeEntrants(state).map((e) => e.id));
      const tally = tallyOf([...(state.answers.get(q.index)?.values() ?? [])].filter((a) => counted.has(a.participant)));
      await send([{ kind: 'reveal', body: { index: q.index, ...(state.deck.get(q.index)?.key === card.key ? {} : { card }), upto: state.lastSeq, at: now, then: d.then, results, scores, tally } }]);
      return;
    }
    if (d.kind === 'final') {
      const raceCards = state.race === null ? [] : state.race.keys.map((k, i) => byKey.get(k) ?? deck[i]!);
      const scores = config.mode === 'race' && state.race !== null ? scoreRace(state, raceCards, check, raceEnd(state, now) ?? state.race.endsAt).scores : rank(state.scores);
      await send([{ kind: 'scores', body: { final: true, scores } }]);
      await setSessionState(sessionId, 'finished', cred).catch(() => undefined);
    }
  };

  /** Genau einmal; misslingt es, nach `RETRY_AFTER` wieder. `after`: was erst nach dem Gelingen als erledigt gilt. */
  const once = async (keyOf: string, work: () => Promise<void>, after: readonly string[] = []) => {
    if (done.current.has(keyOf) || busy.current) return;
    if (Date.now() - (failedAt.current.get(keyOf) ?? 0) < RETRY_AFTER) return;
    done.current.add(keyOf);
    busy.current = true;
    try {
      await work();
      for (const k of after) done.current.add(k);
      failedAt.current.delete(keyOf);
      setProblem(null);
    } catch (e) {
      done.current.delete(keyOf);
      failedAt.current.set(keyOf, Date.now());
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
    }
  };

  /**
   * Gibt es Antworten dieser Frage, die angekommen, aber noch nicht geöffnet sind (das Öffnen läuft nebenher)? Dann wartet das
   * Aufdecken — höchstens 3 s je Antwort (eine, die sich nie öffnen lässt, hält die Runde nicht auf).
   */
  const unopened = (index: number, now: number): boolean => {
    const people = new Set(activeEntrants(state).map((e) => e.id));
    const opened = state.answers.get(index);
    const waiting = [...(state.answered.get(index) ?? [])].filter((p) => people.has(p) && !(opened?.has(p) ?? false));
    return waiting.some((p) => {
      const slot = `${index}:${p}`;
      const since = pendingSince.current.get(slot) ?? now;
      pendingSince.current.set(slot, since);
      return now - since < 3000;
    });
  };

  const decisionKey = (d: Decision): string => (d.kind === 'none' ? '' : d.kind === 'final' ? 'final' : d.kind === 'call' ? 'call' : `${d.kind}:${d.index}`);

  useEffect(() => {
    if (!deciding || !ready || key === undefined || state.config === null || deck.length === 0 || busy.current) return;
    const decider = state.decider!;
    const now = serverNow();

    /* 1. Wer mit dem Code kam, bekommt den Schlüssel. */
    /* 2026-12-04 — jedes mitspielende Gerät, auch ein zusammengeführtes (es spielt für eine andere Person weiter). */
    const waiting = liveDevices(state).filter((e) => !e.hasKey && e.publicKey !== '' && !state.granted.has(e.id) && !done.current.has(`grant:${e.id}`));
    if (waiting.length > 0) {
      void once(`grants:${waiting.map((e) => e.id).join(',')}`, async () => {
        const list = [];
        for (const e of waiting) {
          try { list.push({ kind: 'grant', plain: { participant: e.id, epoch, key: await grantKey(sessionId, e.id, e.publicKey, epoch, key) } }); } catch { /* ein kaputter Schlüssel: nächstes Gerät */ }
        }
        await send(list);
      }, waiting.map((e) => `grant:${e.id}`));
      return;
    }

    /* 1b. 2026-12-06 — dieselbe Person der Klasse auf einem zweiten Gerät: mit ihrem ersten zusammengeführt (`memberAliases`). */
    const merges = memberAliases(state).filter((m) => !done.current.has(`alias:${m.from}`));
    if (merges.length > 0) {
      void once(`aliases:${merges.map((m) => m.from).join(',')}`, () => send(merges.map((m) => ({ kind: 'alias', plain: { from: m.from, to: m.to } }))), merges.map((m) => `alias:${m.from}`));
      return;
    }

    /* 2. Die Befehle des Pults, die nach meiner Meldung kamen — der Reihe nach. */
    const cmd = state.cmds.find((c) => c.seq > decider.seq && !handled.current.has(c.seq));
    if (cmd !== undefined) {
      handled.current.add(cmd.seq);
      const d = commandDecision(state, cmd);
      if (d.kind === 'reveal' && unopened(d.index, now)) { handled.current.delete(cmd.seq); return; }
      if (d.kind !== 'none') void once(decisionKey(d), () => execute(d));
      return;
    }

    if (state.final) return;

    /* 3. Was die Regeln verlangen — zuerst: alle haben den Aufruf bestätigt (oder die Wartezeit ist um). */
    const started = callDecision(state, now);
    if (started.kind !== 'none') { void once(decisionKey(started), () => execute(started)); return; }
    if (state.config.mode === 'live') {
      const d = autoDecision(state, now, revealGrace(rttsOf(state)));
      if (d.kind === 'reveal' && unopened(d.index, now)) return;
      /* Über die letzte Karte hinaus wird nicht gefragt — dann ist es zu Ende. */
      const go: Decision = d.kind === 'ask' && d.index >= deck.length ? { kind: 'final' } : d;
      if (go.kind !== 'none') { void once(decisionKey(go), () => execute(go)); return; }
    } else if (state.race !== null) {
      /* Im Rennen: jede Antwort gleich gewertet (sichtbar für die Person), die Summen alle 2 s, das Ende. */
      const raceCards = state.race.keys.map((k, i) => byKey.get(k) ?? deck[i]!);
      const { marks, scores } = scoreRace(state, raceCards, check, raceEnd(state, now) ?? state.race.endsAt);
      const posted = new Set(state.marks.map((m) => `${m.participant}:${m.index}`));
      const fresh = marks.filter((m) => !posted.has(`${m.participant}:${m.index}`) && !done.current.has(`mark:${m.participant}:${m.index}`)).slice(0, 120);
      if (fresh.length > 0) {
        void once(`marks:${fresh.map((m) => `${m.participant}:${m.index}`).join(',')}`, () => send(fresh.map((m) => ({ kind: 'mark', body: m }))), fresh.map((m) => `mark:${m.participant}:${m.index}`));
        return;
      }
      const people = activeEntrants(state);
      const allDone = people.length > 0 && raceCards.length > 0 && people.every((p) => raceCards.every((_, i) => state.answered.get(i)?.has(p.id) ?? false));
      if (!state.paused && (now >= (raceEnd(state, now) ?? state.race.endsAt) + revealGrace(rttsOf(state)) || allDone)) { void once('final', () => execute({ kind: 'final' })); return; }
      if (now - lastScores.current > 2000 && JSON.stringify(scores.map((s) => [s.participant, s.total])) !== JSON.stringify(state.scores.map((s) => [s.participant, s.total]))) {
        lastScores.current = now;
        void once(`scores:${state.lastSeq}`, () => send([{ kind: 'scores', body: { final: false, scores } }]));
        return;
      }
    }

    /* 4. Ich lebe (für das Pult). */
    if (now - lastBeat.current > 15_000 && now - (state.beat ?? 0) > 14_000) {
      lastBeat.current = now;
      void once(`beat:${Math.floor(now / 15_000)}`, () => send([{ kind: 'beat', plain: { tab } }]));
    }
  }, [tick, state, deciding, key, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Meine Meldung: Befehle davor gelten als erledigt (ein Tab-Kennzeichen ist neu bei jedem Laden — nie werden alte Befehle nachgeholt). */
  useEffect(() => { if (deciding) for (const c of state.cmds) if (c.seq < (state.decider?.seq ?? 0)) handled.current.add(c.seq); }, [deciding, state.decider?.seq, state.cmds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return { deciding, claim, problem };
}
