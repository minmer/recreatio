/**
 * 2026-12-06 — DIE KLASSE IN IHRER SITZUNG, für die Lehrerin (`Sessions.tsx`, `SessionHost`): jede Person der Klasse mit
 * „angemeldet", „jetzt da" (der Raum), „hat geantwortet" (die jetzige Frage einer Live-Sitzung) und wie viele Antworten — die Schüler
 * melden sich auf der Seite ihrer Klasse von selbst an (`ClassSessions.tsx`). Gerechnet in `classSessionModel.ts`.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import type { SessionKind } from '../live';
import { bodies, lastOf, type Opened, type RoomPulse } from '../sessionEvents';
import type { ClassOf } from './classModel';
import { rosterCounts, rosterOf, type RosterLine } from './classSessionModel';
import { useStudents } from './TeacherConsole';

/** 2026-12-06 — was die Liste braucht, gleich für jede Art (die Zawody rechnen es aus ihrem Strom, `contestRosterFacts`). */
export interface RosterFacts {
  readonly joins: readonly { participant: string; name: string }[];
  readonly answers: readonly { participant: string; index: number; correctness?: number }[];
  readonly present: readonly string[];
  /** Die jetzige Frage (live) — `null`: keine. */
  readonly current: number | null;
  /** Die Punkte je Person (nach dem letzten Aufdecken). */
  readonly scores: ReadonlyMap<string, number>;
}

/** Aus dem Strom einer gewöhnlichen Sitzung (live, async, story, Stunde): Anmeldungen, Antworten, der Raum. */
export function sessionRosterFacts(kind: SessionKind, opened: readonly Opened[], pulse: RoomPulse | null): RosterFacts {
  return {
    joins: bodies<{ participant: string; name: string }>(opened, 'join').map((j) => j.body),
    answers: bodies<{ participant: string; index: number; correctness?: number }>(opened, 'answer').map((a) => a.body),
    current: kind === 'live' ? lastOf(bodies<{ index: number }>(opened, 'question'))?.body.index ?? null : null,
    present: (pulse?.pulse?.present ?? []).map((p) => p.participant),
    /* Live: richtig oder nicht sagt erst das Aufdecken — die Punkte des letzten. */
    scores: new Map((lastOf(bodies<{ scores: readonly { participant: string; total: number }[] }>(opened, 'reveal'))?.body.scores ?? []).map((s) => [s.participant.toLowerCase(), s.total]))
  };
}

export function ClassRoster({ klass, live, facts }: { klass: ClassOf; live: boolean; facts: RosterFacts }) {
  const t = useT();
  /* Wer eben beitritt, steht nach höchstens 20 s auf der Liste. */
  const [tick, setTick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setTick((n) => n + 1), 20_000); return () => window.clearInterval(timer); }, []);
  const { list } = useStudents(klass, tick);
  const { current, scores } = facts;
  const lines = rosterOf((list ?? []).map((s) => ({ id: s.key.slice(2), name: s.name, kind: s.kind })), facts.joins, facts.answers, facts.present, current);
  const n = rosterCounts(lines);
  return (
    <details className="cg-card cl-roster" open data-class-roster={klass.areaId} data-class-roster-joined={n.joined} data-class-roster-present={n.present} data-class-roster-answered={n.answered}>
      <summary>
        <strong>{t('cogitaClass.session.roster', { name: klass.name })}</strong>
        <span className="cg-muted"> · {t('cogitaClass.session.counts', { joined: n.joined, total: n.total, present: n.present })}{current !== null ? ` · ${t('cogitaClass.session.answeredNow', { count: n.answered, total: n.joined })}` : ''}</span>
      </summary>
      <p className="cl-note">{t('cogitaClass.session.rosterSays')}</p>
      {list === null ? <Loading lines={2} /> : lines.length === 0 ? <p className="wk-empty">{t('cogitaClass.roster.none')}</p> : (
        <ul className="cl-roster-list">
          {lines.map((l) => <RosterRow key={l.id} line={l} live={live} points={scores.get(l.id.toLowerCase()) ?? null} />)}
        </ul>
      )}
    </details>
  );
}

function RosterRow({ line, live, points }: { line: RosterLine; live: boolean; points: number | null }) {
  const t = useT();
  const state = line.present ? 'present' : line.joined ? 'joined' : 'away';
  return (
    <li className={`cl-roster-row is-${state}`} data-class-roster-row={line.id.toLowerCase()} data-class-roster-state={state} data-class-roster-answers={line.answers}>
      <span className="cl-roster-dot" aria-hidden="true" />
      <span className="cl-roster-name">
        <strong>{line.name}</strong>
        <span className="cl-note">{line.kind === 'seat' ? t('cogitaClass.roster.kindSeat') : line.kind === 'account' ? t('cogitaClass.roster.kindAccount') : t('cogitaClass.session.other')} · {t(`cogitaClass.session.state.${state}`)}</span>
      </span>
      <span className="cl-roster-score">
        {live && line.answeredNow && <span className="cg-tag is-ok" data-class-roster-now=""><Icon name="check" />{t('cogitaClass.session.answered')}</span>}
        {live && points !== null && <span className="cg-muted" data-class-roster-points={points}>{t('cogitaClass.session.points', { count: points })}</span>}
        {!live && line.answers > 0 && <span className="cg-muted">{t('cogitaClass.session.answers', { count: line.answers, right: line.right })}</span>}
      </span>
    </li>
  );
}
