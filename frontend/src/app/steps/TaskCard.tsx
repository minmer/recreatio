/**
 * EINE AUFGABE (0098) — beim Menschen und bei der Kanzlei dieselbe Karte.
 *
 * <b>0100 — NUR DER KALENDER</b> (Wunsch der Kanzlei): die Tage der Aufgabe
 * im Monatsblatt, und ein Klick auf einen Tag sagt etwas dazu — einmal tak,
 * zweimal nie, dreimal jeszcze nie wiem, ein viertes Mal nichts. Vorher
 * standen hier Przyjmuję / Pomijam / Odmawiam für das Ganze und darunter die
 * Tage zum Abhaken; jetzt stellt man sich zu jedem Tag.
 *
 * <code>
 *   Różaniec                                            tak 5 · nie 2
 *   1–31 października · codziennie · 18:00, 30 min
 *   Kliknij dzień: raz — tak, dwa razy — nie, trzy razy — jeszcze nie wiem, cztery razy — bez odpowiedzi.
 *   ‹  październik 2026  ›
 *   pn wt śr czw pt sob ndz
 *          1  2  3   4   5 …          (ein Tag, der nicht dazugehört, ist nur eine Zahl)
 * </code>
 *
 * Ein „tak" an einem vergangenen Tag zählt als getan. Bei Terminen mit Fragen
 * vorher (0099) antwortet der Mensch bis zum Beginn; ob er da war, trägt danach
 * die Liste ein (ein Punkt im Tag), und unter dem Blatt wählt, wer „tak" sagt,
 * seine Funktion. Bei der Kanzlei steht für solche Termine je Termin eine Zeile
 * mit der Liste (obecność / nieobecność / usprawiedliwiona).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  answerOpen, ATTENDANCE_WORD, attendanceOn, chipText, datesOf, dateOf, dayText, dutyRoom, hoursOf,
  neededText, nextDay, planText, PRESENCE_THEY, PRESENCE_WORD, presenceOn, reportsUntil, taskDays, timeText, WEEKDAYS
} from './candidateTasks';
import { WorkspaceError } from '../core/session';
import { fmtDate, rich, useT } from '../core/i18n';
import { takenKey, type TakenMap } from './taskTaken';
import type { PresenceAnswer, PresenceChange, StepState, TaskDate, TaskDuty } from './steps';
import { keyOf } from '../core/dayMath';

type Task = NonNullable<StepState['task']>;

/** Ein Klick weiter: nichts → tak → nie → jeszcze nie wiem → nichts. */
const NEXT: Record<PresenceAnswer | 'none', PresenceAnswer | 'none'> = { none: 'yes', yes: 'no', no: 'maybe', maybe: 'none' };

const WORD: Record<PresenceAnswer | 'none', string> = { yes: 'steps.word.yes', no: 'steps.word.no', maybe: 'steps.word.maybe', none: 'steps.word.none' };
const MARK: Record<PresenceAnswer, string> = { yes: '✓', no: '✕', maybe: '?' };

export function TaskCard({ label, help, task, office = false, taken, onPresence }: {
  label: string;
  help: string | null;
  task: Task;
  /** Die Kanzlei sagt für den Menschen — auch nach „zaznaczać do". */
  office?: boolean;
  /** 0099 — wie voll die Funktionen sind (beim Menschen vom Dienst gezählt). */
  taken?: TakenMap;
  /** Zu einem Tag: Antwort, Funktion, Liste. */
  onPresence?: (change: PresenceChange) => Promise<void>;
}) {
  const t = useT();
  const { plan, phase, state } = task;
  const today = keyOf(new Date());
  const days = useMemo(() => taskDays(plan), [plan]);
  const item = plan.schedule === 'item';
  const asked = plan.presence === true;

  const coming = phase === 'upcoming' || phase === 'active' ? nextDay(plan, today) : null;
  const at = item
    ? (() => { const d = datesOf(plan).find((one) => one.day === coming); return d === undefined ? null : hoursOf(d); })()
    : timeText(plan);
  const need = neededText(plan);

  /* Das Schild: erledigt (mit einer Zahl), sonst was zu den Tagen gesagt ist. */
  const said = days.map((d) => presenceOn(state, d)?.answer ?? null);
  const yes = said.filter((a) => a === 'yes').length;
  const no = said.filter((a) => a === 'no').length;
  const maybe = said.filter((a) => a === 'maybe').length;
  const counted = task.needed !== null;
  const words = office ? PRESENCE_THEY : PRESENCE_WORD;
  /*
   * 0101 — ERFÜLLT IST GRÜN: mit einer Zahl „wykonane"; ohne, wenn zu jedem Tag
   * bis heute etwas gesagt ist, „na bieżąco" — und nach dem letzten Tag
   * „wykonane". (`is-fulfilled`, nicht `is-done`: das ist die durchgestrichene,
   * blasse Aufgabe der eigenen Liste.)
   */
  const over = phase === 'reporting' || phase === 'over' || coming === null;
  /* 0141 — je Woche / Monat: verpasste zählen; sonst, ob es diese Woche (diesen Monat) schon getan ist. */
  const units = task.units ?? null;
  const week = units?.unit === 'week';
  const status = units !== null && !task.fulfilled
    ? (units.missed > 0 ? t(week ? 'steps.card.missedWeeks' : 'steps.card.missedMonths', { count: units.missed })
      : units.current !== null ? t(week ? 'steps.card.weekNot' : 'steps.card.monthNot')
      : t('steps.card.waiting'))
    : task.fulfilled ? (counted || over ? t('steps.card.done') : t('steps.chat.upToDate'))
    : days.length === 1 ? (said[0] === null ? t('steps.card.waiting') : asked ? words[said[0]] : t(WORD[said[0]]))
    : yes + no + maybe === 0 ? t('steps.card.waiting')
    : [yes > 0 && t('steps.card.yesN', { count: yes }), no > 0 && t('steps.card.noN', { count: no }), maybe > 0 && `? ${maybe}`].filter(Boolean).join(' · ');
  const tone = task.fulfilled ? 'fulfilled' : (units?.missed ?? 0) > 0 ? 'refused' : yes > 0 ? 'accepted' : no > 0 ? 'refused' : maybe > 0 ? 'passed' : 'open';
  /* „W tym tygodniu: 1 z 2. Zaliczone tygodnie: 3 z 9." */
  const unitLine = units === null ? null : [
    units.current !== null && !over && (units.current.done >= units.current.need
      ? t(week ? 'steps.card.weekDone' : 'steps.card.monthDone')
      : t(week ? 'steps.card.weekNow' : 'steps.card.monthNow', { done: units.current.done, need: units.current.need })),
    units.total > 1 && (units.ended > 0 || units.done > 0) && t(week ? 'steps.card.weeksOf' : 'steps.card.monthsOf', { done: units.done, total: units.total })
  ].filter(Boolean).join(' ');

  /* 0101 — zugeklappt am Anfang: erst die Karte, der Kalender auf einen Klick. */
  const [open, setOpen] = useState(false);
  const rows = office && asked;

  /*
   * 0101 — EINE SCHMALE ZEILE: links ○ oder ✓, der Name, daneben klein und
   * blass der Zeitraum, rechts das Schild und ein Pfeil. Erst aufgeklappt die
   * Beschreibung, wann es ist, und der Kalender. (`wk-ptask`, nicht `wk-task`:
   * so heissen die eigenen Aufgaben im Kalender — dieselben Klassen hatten
   * deren Liste mitgestaltet.)
   */
  return (
    <div className={`wk-ptask is-${tone}${open ? ' is-open' : ''}`} data-task={state?.stepId ?? ''}>
      <button type="button" className="wk-ptask-row" aria-expanded={open} data-task-open="" onClick={() => setOpen(!open)}>
        <span className={`wk-ptask-dot${task.fulfilled ? ' is-ok' : ''}`} aria-hidden="true">
          {task.fulfilled && (
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          )}
        </span>
        <span className="wk-ptask-name">
          <strong className="wk-ptask-title">{label}</strong>
          <span className="wk-ptask-plan">{planText(plan)}{need !== null && ` · ${t('steps.card.need', { need })}`}</span>
        </span>
        <span className={`wk-ptask-status is-${tone}`}>{status}</span>
        <span className="wk-ptask-chev" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </button>

      {/* Zugeklappt nur versteckt, nicht fort: was eben geklickt wurde, wird trotzdem gespeichert. */}
      <div hidden={!open} className="wk-ptask-body">
        {help !== null && help.trim() !== '' && <p className="wk-hint" style={{ whiteSpace: 'pre-wrap' }}>{help}</p>}
        <p className="wk-ptask-when">
          {phase === 'upcoming' && (at === null ? t('steps.card.starts', { day: dayText(coming ?? plan.startsOn) }) : t('steps.card.startsAt', { day: dayText(coming ?? plan.startsOn), at }))}
          {coming !== null && phase === 'active' && at !== null && (coming === today ? t('steps.card.today', { at }) : t('steps.card.next', { day: dayText(coming), at }))}
          {phase === 'reporting' && t('steps.card.reporting', { day: dayText(reportsUntil(plan)) })}
          {phase === 'over' && t('steps.card.over')}
          {unitLine !== null ? (unitLine !== '' && ` ${unitLine}`) : task.done > 0 && ` ${t(item ? (task.needed !== null && task.needed > 1 ? 'steps.card.presentOf' : 'steps.card.present') : (task.needed !== null && task.needed > 1 ? 'steps.card.doneOf' : 'steps.card.doneN'), { done: task.done, needed: task.needed ?? 0 })}`}
        </p>
        {onPresence !== undefined && (rows
          /* Bei der Kanzlei, für Termine mit Fragen vorher: je Termin eine Zeile, mit der Liste. */
          ? <PresenceDates task={task} taken={taken} onPresence={onPresence} />
          : <TaskCalendar task={task} days={days} office={office} taken={taken} onPresence={onPresence} />)}
      </div>
    </div>
  );
}

/* -- 0100: das Monatsblatt ----------------------------------------------------------------------- */


/** Die Monate von … bis, als `YYYY-MM`. */
function monthsOf(first: string, last: string): string[] {
  const out: string[] = [];
  const d = new Date(`${first.slice(0, 7)}-01T12:00:00`);
  while (keyOf(d).slice(0, 7) <= last.slice(0, 7)) {
    out.push(keyOf(d).slice(0, 7));
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}

function TaskCalendar({ task, days, office, taken, onPresence }: {
  task: Task;
  days: readonly string[];
  office: boolean;
  taken?: TakenMap;
  onPresence: (change: PresenceChange) => Promise<void>;
}) {
  const t = useT();
  const { plan, phase, state } = task;
  const today = keyOf(new Date());
  const inPlan = useMemo(() => new Set(days), [days]);
  const dates = useMemo(() => new Map(datesOf(plan).map((d) => [d.day, d] as const)), [plan]);
  const months = useMemo(() => (days.length === 0 ? [] : monthsOf(days[0], days[days.length - 1])), [days]);
  /* Das Blatt des heutigen Monats — vorher das erste, danach das letzte. */
  const [month, setMonth] = useState(() => {
    const here = months.indexOf(today.slice(0, 7));
    return here >= 0 ? here : months.length > 0 && months[0] > today.slice(0, 7) ? 0 : Math.max(0, months.length - 1);
  });
  const shown = months[Math.min(month, months.length - 1)] ?? null;

  /*
   * SOFORT sichtbar, kurz danach gespeichert: wer viermal klickt, um zu
   * „nichts" zurückzukommen, soll nicht vier Anfragen abwarten. Je Tag wartet
   * die letzte Wahl einen Augenblick; gespeichert wird der Reihe nach.
   */
  const [local, setLocal] = useState<ReadonlyMap<string, PresenceAnswer | null>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(0);
  const timers = useRef(new Map<string, number>());
  const chain = useRef<Promise<void>>(Promise.resolve());

  const server = (day: string) => presenceOn(state, day)?.answer ?? null;
  const shownAnswer = (day: string) => (local.has(day) ? local.get(day)! : server(day));

  /* Was der Dienst inzwischen genauso hat, braucht keinen Vorrang mehr. */
  useEffect(() => {
    setLocal((was) => {
      let changed = false;
      const next = new Map(was);
      for (const [day, answer] of was) {
        if (!timers.current.has(day) && server(day) === answer) { next.delete(day); changed = true; }
      }
      return changed ? next : was;
    });
  }, [state]);

  /*
   * Wer die Karte verlässt, während eine Wahl noch wartet, soll sie nicht
   * verlieren: beim Abbau wird sie sofort gespeichert (ohne Anzeige — die
   * Karte ist dann weg).
   */
  const pending = useRef(new Map<string, PresenceAnswer | 'none'>());
  const presenceNow = useRef(onPresence);
  presenceNow.current = onPresence;
  useEffect(() => () => {
    for (const [day, tm] of timers.current) {
      window.clearTimeout(tm);
      const answer = pending.current.get(day);
      /* In der Reihe der Speicherungen: eine ältere Wahl desselben Tages, die noch unterwegs ist, darf diese nicht überholen. */
      if (answer !== undefined) chain.current = chain.current.then(() => presenceNow.current({ day, answer })).then(() => undefined, () => undefined);
    }
  }, []);

  /* Wer hier noch etwas sagen darf: die Kanzlei immer; der Mensch bis zum Beginn (Termine mit Fragen vorher) bzw. bis „zaznaczać do". */
  const locked = (day: string): boolean => {
    if (office) return false;
    if (phase === 'over') return true;
    const date = dates.get(day);
    return plan.presence === true && date !== undefined && !answerOpen(date);
  };

  const click = (day: string) => {
    if (locked(day)) return;
    const next = NEXT[shownAnswer(day) ?? 'none'];
    const value = next === 'none' ? null : next;
    setFailed(null);
    setLocal((was) => new Map(was).set(day, value));

    const before = timers.current.get(day);
    if (before !== undefined) window.clearTimeout(before);
    pending.current.set(day, value ?? 'none');
    timers.current.set(day, window.setTimeout(() => {
      timers.current.delete(day);
      pending.current.delete(day);
      setSaving((n) => n + 1);
      chain.current = chain.current
        .then(() => onPresence({ day, answer: value ?? 'none' }))
        .catch((e: unknown) => {
          setFailed(e instanceof WorkspaceError ? e.message : t('steps.saveFailed'));
          setLocal((was) => { const n = new Map(was); n.delete(day); return n; });
        })
        .finally(() => setSaving((n) => n - 1));
    }, 700));
  };

  if (days.length === 0 || shown === null) {
    return <p className="wk-hint">{t('steps.card.noDays')}</p>;
  }

  const first = dateOf(`${shown}-01`);
  const lead = (first.getDay() + 6) % 7;
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const monthName = fmtDate(first, { month: 'long', year: 'numeric' }, t.lang);
  const cells: (string | null)[] = [...Array<null>(lead).fill(null)];
  for (let n = 1; n <= length; n += 1) cells.push(`${shown}-${String(n).padStart(2, '0')}`);

  /* Unter dem Blatt: wer an einem Termin „tak" sagt, wählt seine Funktion. */
  const choosing = task.duties.length > 0 && plan.presence === true
    ? datesOf(plan).filter((d) => shownAnswer(d.day) === 'yes' && (office || answerOpen(d)))
    : [];

  return (
    <div className="wk-taskcal" data-task-calendar="">
      <p className="wk-taskcal-how">
        {rich(t('steps.card.how'), {
          yes: (s, k) => <span key={k} className="wk-taskcal-word is-yes">{s}</span>,
          no: (s, k) => <span key={k} className="wk-taskcal-word is-no">{s}</span>,
          maybe: (s, k) => <span key={k} className="wk-taskcal-word is-maybe">{s}</span>
        })}
      </p>

      <div className="wk-taskcal-sheet">
        <div className="wk-taskcal-head">
          <button type="button" className="wk-taskcal-nav" disabled={month <= 0} aria-label={t('steps.card.prevMonth')} onClick={() => setMonth(month - 1)}>‹</button>
          <strong>{monthName}</strong>
          <button type="button" className="wk-taskcal-nav" disabled={month >= months.length - 1} aria-label={t('steps.card.nextMonth')} onClick={() => setMonth(month + 1)}>›</button>
        </div>
        <div className="wk-taskcal-grid" role="group" aria-label={monthName}>
          {WEEKDAYS.map((w) => <span key={w.bit} className="wk-taskcal-dow" aria-hidden="true">{w.short}</span>)}
          {cells.map((day, i) => {
            if (day === null) return <span key={`gap-${i}`} className="wk-taskcal-gap" aria-hidden="true" />;
            const number = Number(day.slice(8));
            if (!inPlan.has(day)) return <span key={day} className="wk-taskcal-off" aria-hidden="true">{number}</span>;
            const answer = shownAnswer(day);
            const was = attendanceOn(state, day);
            const date = dates.get(day);
            const shut = locked(day);
            const name = `${chipText(day)}${date !== undefined ? `, ${hoursOf(date)}` : ''}: ${t(WORD[answer ?? 'none'])}${was !== null ? ` · ${ATTENDANCE_WORD[was]}` : ''}`;
            return (
              <button key={day} type="button" data-task-cal-day={day} data-answer={answer ?? 'none'}
                className={`wk-taskcal-day is-${answer ?? 'none'}${day === today ? ' is-today' : ''}${shut ? ' is-shut' : ''}`}
                aria-label={name} title={name} disabled={shut} onClick={() => click(day)}>
                <span className="wk-taskcal-num">{number}</span>
                {answer !== null && <span className="wk-taskcal-mark" aria-hidden="true">{MARK[answer]}</span>}
                {was !== null && <span className={`wk-taskcal-was is-${was}`} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {choosing.map((d) => (
        <div key={d.day} className="wk-duties" role="group" aria-label={t('steps.card.dutyOf', { day: chipText(d.day) })} data-duties-day={d.day}>
          <span className="wk-hint">{chipText(d.day)} — {office ? t('steps.card.dutyColon') : t('steps.card.whatDo')}</span>
          <DutyChips day={d.day} task={task} taken={taken} onPresence={onPresence} onFailed={setFailed} />
        </div>
      ))}

      {saving > 0 && <p className="wk-hint" role="status">{t('common.saving')}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

/** Die Funktionen eines Termins — volle sind zu, ausser der eigenen. */
function DutyChips({ day, task, taken, onPresence, onFailed }: {
  day: string;
  task: Task;
  taken?: TakenMap;
  onPresence: (change: PresenceChange) => Promise<void>;
  onFailed: (message: string | null) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const said = presenceOn(task.state, day);

  const pick = async (dutyId: string) => {
    setBusy(true);
    onFailed(null);
    try {
      await onPresence({ day, answer: 'yes', dutyId });
    } catch (e) {
      onFailed(e instanceof WorkspaceError ? e.message : t('steps.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {task.duties.map((d: TaskDuty) => {
        const mine = said?.dutyId === d.dutyId;
        const count = taken?.get(takenKey(day, d.dutyId)) ?? 0;
        const room = dutyRoom(d.capacity, count);
        return (
          <button key={d.dutyId} type="button" className={mine ? 'wk-duty is-on' : 'wk-duty'} aria-pressed={mine}
            disabled={busy || (room.full && !mine)} data-duty={d.dutyId}
            onClick={() => void pick(mine ? '' : d.dutyId)}>
            {d.label ?? t('steps.duty')}
            {mine ? ' ✓' : taken !== undefined && room.free !== null && (
              <span className="wk-duty-room">{room.full ? ` · ${t('steps.card.full')}` : ` · ${t('steps.card.free', { count: room.free })}`}</span>
            )}
          </button>
        );
      })}
    </>
  );
}

/* -- 0099: bei der Kanzlei je Termin eine Zeile (Termine mit Fragen vorher) ------------------------- */

function PresenceDates({ task, taken, onPresence }: {
  task: Task;
  taken?: TakenMap;
  onPresence: (change: PresenceChange) => Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const dates = datesOf(task.plan);
  const now = new Date();
  const ahead = dates.filter((d) => answerOpen(d, now));
  const behind = dates.filter((d) => !answerOpen(d, now)).reverse();

  if (dates.length === 0) return <p className="wk-hint">{t('steps.card.noDates')}</p>;

  const act = (change: PresenceChange) => {
    setBusy(true);
    setFailed(null);
    void onPresence(change)
      .catch((e: unknown) => setFailed(e instanceof WorkspaceError ? e.message : t('steps.saveFailed')))
      .finally(() => setBusy(false));
  };

  const row = (date: TaskDate) => <DateRow key={date.day} date={date} task={task} taken={taken} busy={busy} onPresence={act} />;

  return (
    <div className="wk-task-dates" data-presence-dates="">
      {ahead.length > 0 && <ul className="wk-date-list">{ahead.map(row)}</ul>}
      {behind.length > 0 && <ul className="wk-date-list">{behind.map(row)}</ul>}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

function DateRow({ date, task, taken, busy, onPresence }: {
  date: TaskDate;
  task: Task;
  taken?: TakenMap;
  busy: boolean;
  onPresence: (change: PresenceChange) => void;
}) {
  const t = useT();
  const said = presenceOn(task.state, date.day);
  const answer = said?.answer ?? null;
  const markable = date.day <= keyOf(new Date());
  const attendance = attendanceOn(task.state, date.day);

  return (
    <li className={`wk-date is-${attendance ?? answer ?? 'open'}`} data-presence-day={date.day}>
      <div className="wk-date-head">
        <span className="wk-date-when">{chipText(date.day)} · {hoursOf(date)}</span>
        <span className="wk-seg" role="group" aria-label={t('steps.card.answerOf', { day: chipText(date.day) })}>
          {(['yes', 'maybe', 'no'] as const).map((a) => (
            <button key={a} type="button" className={answer === a ? 'wk-seg-opt is-on' : 'wk-seg-opt'} aria-pressed={answer === a}
              disabled={busy} data-presence-answer={a} onClick={() => onPresence({ day: date.day, answer: answer === a ? 'none' : a })}>
              {a === 'yes' ? t('steps.sheet.yes') : a === 'maybe' ? t('steps.sheet.maybe') : t('steps.sheet.no')}
            </button>
          ))}
        </span>
      </div>

      {answer === 'yes' && task.duties.length > 0 && (
        <div className="wk-duties" role="group" aria-label={t('steps.card.duty')}>
          <span className="wk-hint">{t('steps.card.dutyLabel')}</span>
          {task.duties.map((d: TaskDuty) => {
            const mine = said?.dutyId === d.dutyId;
            const room = dutyRoom(d.capacity, taken?.get(takenKey(date.day, d.dutyId)) ?? 0);
            return (
              <button key={d.dutyId} type="button" className={mine ? 'wk-duty is-on' : 'wk-duty'} aria-pressed={mine}
                disabled={busy || (room.full && !mine)} data-duty={d.dutyId}
                onClick={() => onPresence({ day: date.day, dutyId: mine ? '' : d.dutyId })}>
                {d.label ?? t('steps.duty')}{mine && ' ✓'}
              </button>
            );
          })}
        </div>
      )}

      {/* NACHHER: da gewesen? */}
      {markable && (
        <span className="wk-seg" role="group" aria-label={t('steps.card.attendanceOf', { day: chipText(date.day) })}>
          {(['present', 'absent', 'excused'] as const).map((a) => (
            <button key={a} type="button" className={attendance === a ? 'wk-seg-opt is-on' : 'wk-seg-opt'} aria-pressed={attendance === a}
              disabled={busy} data-attendance={a} onClick={() => onPresence({ day: date.day, attendance: attendance === a ? 'none' : a })}>
              {a === 'present' ? t('steps.sheet.present') : a === 'absent' ? t('steps.sheet.absent') : t('steps.sheet.excused')}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}
