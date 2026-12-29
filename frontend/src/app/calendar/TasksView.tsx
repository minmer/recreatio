/**
 * ZADANIA (0054) — was zu tun ist, geordnet danach, wann.
 *
 * <code>
 *   Teraz        ein Fenster ist offen, oder eine Aufgabe mit Abstand ist fällig
 *   Zaległe      versäumt (heute oder gestern) — zum Nachholen, nicht zum Vergessen
 *   Dziś później
 *   Wkrótce      die nächsten sieben Tage
 *   Co pewien czas   die Aufgaben mit Abstand, jede mit ihrer laufenden Uhr
 *   Zrobione dziś
 * </code>
 *
 * Abgehakt wird mit einem Klick; ein Häkchen aus Versehen nimmt ein zweiter
 * Klick zurück. In einer Gruppe steht dabei, WER es erledigt hat. Daneben steht
 * „Pomiń" — dieses eine Mal nicht: das Vorkommen ist entschieden und drängt
 * nicht mehr, aber es behauptet niemand, es sei getan.
 *
 * Wie sehr etwas drängt, ist keine Frage der Uhrzeit allein, sondern der
 * DRINGLICHKEIT (urgency.ts): sie beginnt bei 0, wenn das Fenster aufgeht, ist
 * 1, wenn es zugeht, und wächst danach weiter — einen Punkt je Fensterlänge.
 * Darum überholt eine verpasste Viertelstunde binnen einer Stunde eine
 * versäumte Monatsaufgabe: wer die enge Zeit gesetzt hat, meinte sie. Innerhalb
 * jeder Gruppe steht das Dringlichste oben, der Balken unter dem Titel zeigt
 * den Stand, und nach dem Ende sagt das Abzeichen, um wie viel es zu spät ist.
 */

import { useCallback, useEffect, useState, type CSSProperties } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { eventHue, hueOf } from './calendarModel';
import { addDays, startOfDay } from '../core/dayMath';
import { useNow } from '../masses/MassParts';
import { viewPath } from '../routes';
import { useHeld } from '../importPage/held';
import { useMe, type Me } from '../core/me';
import type { Who } from '../core/session';
import { WorkspaceError } from '../core/session';
import { TaskDialog } from './TaskDialog';
import {
  afterState, everyWords, howLong, spanWord, loadTasks, markDone, markSkipped, markUndone, openTasks,
  taskLevel, taskUrgency, windowState, type OpenTask, type TaskOccurrence
} from './tasks';
import { DUE } from '../core/urgency';
import { groupName } from '../areas/WhoSees';
import { keptFirst } from '../core/copies';
import { Loading } from '../ui/Loading';
import { later } from '../ui/later';
import { MenuButton } from '../ui/Menu';
import { Modal } from '../ui/Modal';
import { fmtDate, useT, type Lang, type T } from '../core/i18n';

/* 2026-10-29 — das JSON der Zadania (Fach, Plan, Beschreibung) lädt erst, wenn es geöffnet wird. */
const TasksJson = later(() => import('./TasksJsonPanel').then((m) => m.TasksJson));

export function TasksView({ who, open }: { who: Who; open?: string }) {
  const t = useT();
  const me = useMe(who);
  if (me === undefined) return <Loading label={t('common.loading')} />;
  if (me === null) return <p className="wk-note">{t('calendarApp.tasks.noKey')}</p>;
  return <Tasks me={me} open={open} />;
}

interface Row {
  readonly key: string;
  readonly task: OpenTask;
  readonly occurrence: TaskOccurrence | null;
  readonly at: Date;
}

const REPEATS = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

const clock = (at: Date, lang: Lang) => fmtDate(at, { hour: '2-digit', minute: '2-digit' }, lang);
const dayWord = (at: Date, now: Date, t: T) => {
  const d = startOfDay(at).getTime();
  const n = startOfDay(now).getTime();
  if (d === n) return t('calendarApp.tasks.today');
  if (d === addDays(startOfDay(now), 1).getTime()) return t('calendarApp.tasks.tomorrow');
  if (d === addDays(startOfDay(now), -1).getTime()) return t('calendarApp.tasks.yesterday');
  return fmtDate(at, { weekday: 'short', day: 'numeric', month: 'numeric' }, t.lang);
};

function Tasks({ me, open }: { me: Me; open: string | undefined }) {
  const t = useT();
  const now = useNow();
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [tasks, setTasks] = useState<readonly OpenTask[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ task: OpenTask | null } | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [json, setJson] = useState(false);
  const held = useHeld();
  useEffect(() => { if (held?.id === 'tasks') setJson(true); }, [held]);
  /* `tasks/nowy` opens a new task, `tasks/<task>` that task; then the plain address, so that closing leaves the list. */
  useEffect(() => {
    if (open === undefined || tasks === null) return;
    const task = open === 'nowy' ? null : tasks.find((x) => x.taskId === open);
    if (task !== undefined) setDialog({ task });
    window.location.replace(viewPath('tasks'));
  }, [open, tasks]);

  const today = startOfDay(now).getTime();

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const from = addDays(new Date(today), -2);
        const to = addDays(new Date(today), 8);
        await keptFirst(async (source) => {
          const [found, list] = await Promise.all([loadAreas(source), loadTasks(from, to, undefined, source)]);
          return { areas: found.areas, tasks: await openTasks(me.ring, list.tasks) };
        }, (got) => {
          if (!alive) return;
          setAreas(got.areas);
          setTasks(got.tasks);
        });
        if (alive) setFailed(null);
      } catch (e) {
        if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('calendarApp.tasks.loadFailed'));
      }
    })();
    return () => { alive = false; };
  }, [me.ring, today, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => setTick((n) => n + 1), []);

  /* Eine Handlung am Dienst: die Zeile mit `key` ist beschäftigt, danach wird neu geladen. */
  const act = async (key: string, todo: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await todo();
      reload();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('calendarApp.failed'));
    } finally {
      setBusy(null);
    }
  };

  const toggle = (task: OpenTask, occurrence: TaskOccurrence | null) =>
    act(`${task.taskId}:${occurrence?.at ?? 'now'}`, () => (occurrence !== null && occurrence.doneAt !== null
      ? markUndone(task.taskId, occurrence.at)
      : markDone(task.taskId, me.person.id, occurrence?.at)));

  const skip = (task: OpenTask, occurrence: TaskOccurrence | null) =>
    act(`${task.taskId}:${occurrence?.at ?? 'now'}`, () => (occurrence !== null && occurrence.skippedAt !== null
      ? markUndone(task.taskId, occurrence.at)
      : markSkipped(task.taskId, me.person.id, occurrence?.at)));

  const undoAfter = async (task: OpenTask) => {
    const settled = task.lastSettledAt;
    if (settled === null) return;
    await act(task.taskId, () => markUndone(task.taskId, settled));
  };

  if (tasks === null) {
    return failed !== null ? <p className="wk-error">{failed}</p> : <Loading label={t('common.loading')} />;
  }

  /* Die Fenster, sortiert nach dem, was sie gerade sind. */
  /* 0066 — ein Zeitraum (`period`) ist ein Fenster mit freiem Abstand: dieselben Zeilen. */
  const windows: Row[] = tasks.filter((one) => one.kind !== 'after')
    .flatMap((task) => [...(task.overdue ?? []), ...task.occurrences]
      .map((occurrence) => ({ key: `${task.taskId}:${occurrence.at}`, task, occurrence, at: new Date(occurrence.at) })))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  /*
     Was offen ist, steht nach Dringlichkeit — das Überfälligste zuoberst, und
     unter dem Überfälligen zuerst, was am längsten wartet. Nach der Uhrzeit zu
     ordnen setzte das, was heute früh fällig war, unter das von vorgestern.
  */
  const byUrgency = (a: Row, b: Row) =>
    taskUrgency(b.task, b.occurrence, now) - taskUrgency(a.task, a.occurrence, now);

  const endOfToday = addDays(new Date(today), 1);
  const state = (row: Row) => windowState(row.occurrence!, now);

  const openNow = windows.filter((r) => state(r) === 'open').sort(byUrgency);
  /* 0088 — alles Liegengebliebene, gleich wie alt: es bleibt, bis jemand es abhakt oder auslässt. */
  const missed = windows.filter((r) => state(r) === 'missed').sort(byUrgency);
  const later = windows.filter((r) => state(r) === 'upcoming' && r.at < endOfToday);
  const soon = windows.filter((r) => state(r) === 'upcoming' && r.at >= endOfToday && r.at < addDays(new Date(today), 7));
  /*
     Heute entschieden — erledigt oder abgesagt. Auch was man für morgen früh
     schon abgehakt hat, sonst verschwände es aus jeder Gruppe; und das Abgesagte
     steht eigens da, damit ein „Pomiń" aus Versehen nicht spurlos verschwindet.
  */
  const doneToday = windows.filter((r) => state(r) === 'done'
    && ((r.at >= new Date(today) && r.at < endOfToday) || new Date(r.occurrence!.doneAt!) >= new Date(today)));
  const skippedToday = windows.filter((r) => state(r) === 'skipped'
    && ((r.at >= new Date(today) && r.at < endOfToday) || new Date(r.occurrence!.skippedAt!) >= new Date(today)));

  const afters = tasks.filter((one) => one.kind === 'after')
    .map((task) => ({ task, ...afterState(task, now), urge: taskUrgency(task, null, now) }))
    .sort((a, b) => b.urge - a.urge);
  const dueAfters = afters.filter((a) => a.late || a.due < endOfToday);

  const line = (row: Row) => (
    <WindowLine key={row.key} row={row} now={now} areas={areas} busy={busy === row.key}
      onToggle={() => void toggle(row.task, row.occurrence)} onSkip={() => void skip(row.task, row.occurrence)}
      onOpen={() => setDialog({ task: row.task })} />
  );

  return (
    <div className="wk-tasks">
      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={() => setDialog({ task: null })}>{t('calendarApp.tasks.new')}</button>
        {/* 2026-10-29 — was selten gebraucht wird, steht hinter „⋯": die Zadania als JSON (Export, Import, Beschreibung). */}
        <MenuButton label={t('calendarApp.tasks.more')} items={[
          { label: t('calendarApp.tasks.json'), icon: 'braces', onSelect: () => setJson(true) }
        ]} />
      </div>

      {failed !== null && <p className="wk-error">{failed}</p>}

      {tasks.length === 0 && (
        <p className="wk-empty">
          {t('calendarApp.tasks.empty')}
        </p>
      )}

      {(openNow.length > 0 || dueAfters.length > 0) && (
        <section className="wk-tasks-group is-now">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupNow')}</h2>
          {openNow.map(line)}
          {dueAfters.map((a) => (
            <AfterLine key={a.task.taskId} task={a.task} now={now} areas={areas} busy={busy !== null}
              onDone={() => void toggle(a.task, null)} onSkip={() => void skip(a.task, null)}
              onUndo={() => void undoAfter(a.task)} onOpen={() => setDialog({ task: a.task })} />
          ))}
        </section>
      )}

      {missed.length > 0 && (
        <section className="wk-tasks-group is-missed">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupMissed')}</h2>
          {missed.map(line)}
        </section>
      )}

      {later.length > 0 && (
        <section className="wk-tasks-group">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupLater')}</h2>
          {later.map(line)}
        </section>
      )}

      {soon.length > 0 && (
        <section className="wk-tasks-group">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupSoon')}</h2>
          {soon.map(line)}
        </section>
      )}

      {afters.length > 0 && (
        <section className="wk-tasks-group">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupAfter')}</h2>
          {afters.filter((a) => !dueAfters.includes(a)).map((a) => (
            <AfterLine key={a.task.taskId} task={a.task} now={now} areas={areas} busy={busy !== null}
              onDone={() => void toggle(a.task, null)} onSkip={() => void skip(a.task, null)}
              onUndo={() => void undoAfter(a.task)} onOpen={() => setDialog({ task: a.task })} />
          ))}
          {afters.every((a) => dueAfters.includes(a)) && <p className="wk-hint">{t('calendarApp.tasks.allDueAbove')}</p>}
        </section>
      )}

      {doneToday.length > 0 && (
        <section className="wk-tasks-group is-done">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupDone')}</h2>
          {doneToday.map(line)}
        </section>
      )}

      {skippedToday.length > 0 && (
        <section className="wk-tasks-group is-done">
          <h2 className="wk-h2">{t('calendarApp.tasks.groupSkipped')}</h2>
          {skippedToday.map(line)}
        </section>
      )}

      {dialog !== null && (
        <TaskDialog me={me} areas={areas} task={dialog.task} onClose={() => setDialog(null)} onSaved={reload} />
      )}

      {json && (
        <Modal title={t('calendarApp.tasks.jsonTitle')} onClose={() => setJson(false)} wide>
          <TasksJson me={me} areas={areas} tasks={tasks} onChanged={reload} />
        </Modal>
      )}
    </div>
  );
}

/**
 * Eine Zeile mit Fenster.
 *
 * Die Dringlichkeit steht zweimal da: als Balken, der sich über das Fenster
 * füllt, und als Abzeichen. Der Balken kann nur voll werden — was DANACH
 * geschieht, sagt das Abzeichen („2 dni po czasie"), denn dort wächst die
 * Dringlichkeit weiter, und nur so ist zu sehen, wie weit.
 */
function WindowLine({ row, now, areas, busy, onToggle, onSkip, onOpen }: {
  row: Row;
  now: Date;
  areas: readonly AreaRow[];
  busy: boolean;
  onToggle: () => void;
  onSkip: () => void;
  onOpen: () => void;
}) {
  const t = useT();
  const occurrence = row.occurrence!;
  const done = occurrence.doneAt !== null;
  const skipped = occurrence.skippedAt !== null;
  const state = windowState(occurrence, now);
  const end = new Date(occurrence.endsAt);
  const task = row.task;

  const urge = taskUrgency(task, occurrence, now);
  const level = taskLevel(urge);
  /* Was übermorgen ist, lässt sich weder abhaken noch absagen — der Dienst nimmt es nicht an. */
  const far = state === 'upcoming' && row.at.getTime() - now.getTime() > 86400_000;

  const badge = state === 'open' ? (end.getTime() - now.getTime() > 60_000 ? t('calendarApp.tasks.left', { span: spanWord(end, now) }) : t('calendarApp.span.now'))
    : state === 'upcoming' ? howLong(row.at, now)
    : state === 'missed' ? t('calendarApp.tasks.overdueBy', { span: spanWord(end, now) })
    : state === 'skipped' ? t('calendarApp.tasks.skippedAt', { time: clock(new Date(occurrence.skippedAt!), t.lang) })
    : t('calendarApp.taskDay.doneAt', { time: clock(new Date(occurrence.doneAt!), t.lang) });

  return (
    <div className={`wk-task is-${state} is-urge-${level}`} style={{ '--ev-h': eventHue(hueOf(task.areaId)) } as CSSProperties}>
      <button type="button" role="checkbox" aria-checked={done} disabled={busy || far}
        className={`wk-task-tick${done ? ' is-done' : ''}`} aria-label={done ? t('calendarApp.taskDay.undo', { title: task.title }) : t('calendarApp.taskDay.markDone', { title: task.title })}
        onClick={onToggle}>
        {done ? '✓' : ''}
      </button>
      <button type="button" className="wk-task-main" onClick={onOpen}>
        <span className="wk-task-title">{task.title}</span>
        <span className="wk-task-when">
          {dayWord(row.at, now, t)} {clock(row.at, t.lang)}
          {task.windowMinutes > 0 && `–${clock(end, t.lang)}`}
          {' · '}{task.kind === 'period' ? everyWords(task.everyMinutes ?? 0) : REPEATS.includes(task.repeatKind) ? t(`calendarApp.repeatLabel.${task.repeatKind}`) : ''}
          {task.chatId != null && ` · ${t('calendarApp.tasks.fromChat')}`}
          {(task.remind ?? 0) !== 0 && ` · ${t('calendarApp.tasks.withReminder')}`}
          {' · '}{groupName(areas, task.areaId)}
        </span>
        {!done && !skipped && (
          <span className="wk-task-meter" aria-hidden="true">
            <span className={`wk-task-fill is-${level}`} style={{ width: `${bar(urge)}%` }} />
          </span>
        )}
      </button>
      <span className={`wk-task-badge is-${state}`}>{badge}</span>
      {!done && !far && (
        <button type="button" className="wk-link-btn wk-task-skip" disabled={busy}
          aria-label={skipped ? t('calendarApp.tasks.unskipLabel', { title: task.title }) : t('calendarApp.tasks.skipLabel', { title: task.title })} onClick={onSkip}>
          {skipped ? t('calendarApp.tasks.undo') : t('calendarApp.tasks.skip')}
        </button>
      )}
    </div>
  );
}

/** Der Balken: der Anteil des Fensters, der um ist — voll, sobald es fällig ist. */
const bar = (urge: number) => Math.min(100, Math.max(2, (urge / DUE) * 100));

/** Eine Aufgabe mit Abstand: die laufende Uhr als Balken, und wann sie wieder dran ist. */
function AfterLine({ task, now, areas, busy, onDone, onSkip, onUndo, onOpen }: {
  task: OpenTask;
  now: Date;
  areas: readonly AreaRow[];
  busy: boolean;
  onDone: () => void;
  onSkip: () => void;
  onUndo: () => void;
  onOpen: () => void;
}) {
  const t = useT();
  const { due, late } = afterState(task, now);
  const urge = taskUrgency(task, null, now);
  const level = taskLevel(urge);
  const doneRecently = task.lastDoneAt !== null && now.getTime() - new Date(task.lastDoneAt).getTime() < 10 * 60_000;
  const skippedRecently = task.skippedAt !== null && now.getTime() - new Date(task.skippedAt).getTime() < 10 * 60_000;

  return (
    <div className={`wk-task is-after is-urge-${level}${late ? ' is-late' : ''}`} style={{ '--ev-h': eventHue(hueOf(task.areaId)) } as CSSProperties}>
      <button type="button" className={`wk-task-tick${doneRecently ? ' is-done' : ''}`} disabled={busy}
        aria-label={t('calendarApp.taskDay.markDone', { title: task.title })} onClick={onDone}>
        {doneRecently ? '✓' : ''}
      </button>
      <button type="button" className="wk-task-main" onClick={onOpen}>
        <span className="wk-task-title">{task.title}</span>
        <span className="wk-task-when">
          {everyWords(task.everyMinutes ?? 0)}
          {' · '}{task.lastDoneAt === null ? t('calendarApp.tasks.never') : t('calendarApp.tasks.last', { when: howLong(new Date(task.lastDoneAt), now) })}
          {skippedRecently && ` · ${t('calendarApp.taskDay.skipped')}`}
          {' · '}{groupName(areas, task.areaId)}
        </span>
        <span className="wk-task-meter" aria-hidden="true">
          <span className={`wk-task-fill is-${level}`} style={{ width: `${bar(urge)}%` }} />
        </span>
      </button>
      <span className={`wk-task-badge${late ? ' is-missed' : ''}`}>
        {late ? t('calendarApp.taskDay.lateFor', { span: spanWord(due, now) }) : t('calendarApp.tasks.next', { when: howLong(due, now) })}
      </span>
      {doneRecently || skippedRecently
        ? <button type="button" className="wk-link-btn wk-task-skip" disabled={busy} onClick={onUndo}>{t('calendarApp.tasks.undo')}</button>
        : <button type="button" className="wk-link-btn wk-task-skip" disabled={busy}
            aria-label={t('calendarApp.tasks.skipOnce', { title: task.title })} onClick={onSkip}>{t('calendarApp.tasks.skip')}</button>}
    </div>
  );
}

