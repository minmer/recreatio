/**
 * ALLES EXPORTIEREN — alles, was an jedem Menschen eines Formulars hängt, in
 * zwei Dateien aus demselben Stand:
 *
 * <code>
 *   JSON  recreatio/form-export v1 — je Mensch: Antworten, Unterformulare (alle
 *         Zeiträume), Schritte mit Stand, Aufgaben mit jedem Termin
 *   CSV   „lang": eine Zeile je Wert — Mensch; Teil; Zeitraum/Tag; Frage; Antwort
 * </code>
 *
 * <b>Erst auf einen Klick geladen</b>, wie die Liste als JSON — und mit
 * demselben Laden (`loadListData`). Was dieser Browser nicht aufmacht, fehlt
 * und wird gezählt.
 */

import { useState } from 'react';

import { loadListData } from './ListJsonPanel';
import { exportEntries } from './entriesJson';
import { deskRows, openStepInfo, type StepInfo } from './entryDesk';
import { keysFor } from '../core/ringOf';
import { keyOf } from '../core/dayMath';
import { saveBlob } from '../core/platform';
import { appLang, localeOf, t, texts, useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import {
  ATTENDANCE_WORD, PRESENCE_THEY, attendanceOn, datesOf, doneDays, hoursOf, perPeriod, presenceOn, taskDays, unitsOf
} from '../steps/candidateTasks';
import type { ExtensionInfo, StepState, TaskDuty, TaskPlan, TaskState } from '../steps/steps';

export const FORM_EXPORT_FORMAT = 'recreatio/form-export';

type OccState = 'done' | 'not' | 'missed' | 'waiting' | 'upcoming';

const OCC_WORD: Readonly<Record<OccState, string>> = texts({
  done: 'formsData.export.occ.done', not: 'formsData.export.occ.not', missed: 'formsData.export.occ.missed',
  waiting: 'formsData.export.occ.waiting', upcoming: 'formsData.export.occ.upcoming'
});

const STATUS_WORD: Readonly<Record<StepState['status'], string>> = texts({
  done: 'steps.status.done', todo: 'steps.status.todo', overdue: 'steps.status.overdue'
});

const PART_WORD = texts({
  form: 'formsData.export.part.form', sub: 'formsData.export.part.sub',
  step: 'formsData.export.part.step', task: 'formsData.export.part.task'
});

interface Occurrence {
  readonly date?: string;
  readonly period?: string;
  readonly state: OccState;
  readonly stateText: string;
  readonly answer: string;
}

/** Jeder Termin (jeder Tag, jede Woche, jeder Monat) einer Aufgabe — und wie es dort steht. */
function occurrencesOf(plan: TaskPlan, state: TaskState | undefined, duties: readonly TaskDuty[], today: string): Occurrence[] {
  const done = new Set(doneDays(plan, state, today));
  const occ = (base: { date?: string; period?: string }, s: OccState, answer: string): Occurrence =>
    ({ ...base, state: s, stateText: OCC_WORD[s], answer });

  if (perPeriod(plan)) {
    const need = Math.max(1, plan.needed ?? 1);
    return unitsOf(plan).map((u) => {
      const days = [...done].filter((d) => d >= u.first && d <= u.last);
      const ok = days.length >= Math.min(need, u.length);
      const s: OccState = ok ? 'done' : u.last < today ? 'missed' : u.first > today ? 'upcoming' : 'waiting';
      return occ({ period: u.first === u.last ? u.first : `${u.first}..${u.last}` }, s, days.join(', '));
    });
  }

  const hours = new Map(datesOf(plan).map((d) => [d.day, hoursOf(d)]));
  const all = plan.schedule === 'any'
    ? [...new Set([...done, ...(state?.presence ?? []).map((p) => p.day)])].sort()
    : taskDays(plan);

  return all.map((day) => {
    const said = presenceOn(state, day);
    const att = attendanceOn(state, day);
    const duty = said?.dutyId != null ? duties.find((d) => d.dutyId === said.dutyId)?.label ?? null : null;
    const answer = [
      hours.get(day) ?? null,
      said?.answer != null ? PRESENCE_THEY[said.answer] : null,
      duty,
      att !== null ? ATTENDANCE_WORD[att] : null
    ].filter((x): x is string => x !== null && x !== '').join(' · ');
    const s: OccState = done.has(day) ? 'done'
      : said?.answer === 'no' || said?.absence === 'excused' ? 'not'
      : said?.absence === 'absent' ? 'missed'
      : day > today ? 'upcoming' : 'waiting';
    return occ({ date: day }, s, answer);
  });
}

interface Built {
  readonly doc: Record<string, unknown>;
  readonly rows: readonly (readonly string[])[];
  readonly skipped: { readonly people: number; readonly subforms: number; readonly steps: number };
}

const shown = (v: string | boolean): string => (typeof v === 'boolean' ? (v ? t('common.yes') : t('common.no')) : v);

async function build(
  who: Who, formId: string, formName: string, extensions: readonly ExtensionInfo[], stage: (what: string) => void
): Promise<Built> {
  const loaded = await loadListData(who, formId, formName, extensions, stage);
  const { ring } = await keysFor(who);
  if (ring === null) throw new WorkspaceError(t('formsData.list.noPassword'));
  stage(t('formsData.export.readingSteps'));
  const info: StepInfo | null = await openStepInfo(formId, ring).catch(() => null);

  const entries = exportEntries(loaded.ctx).entries as readonly {
    id: string; answers: Record<string, string | boolean>; records?: Record<string, Record<string, Record<string, string | boolean>>>;
  }[];
  const byId = new Map(entries.map((e) => [e.id, e]));
  const people = deskRows(loaded.base, info).filter((r) => byId.has(r.s.registrationId));
  const today = keyOf(new Date());

  const rows: string[][] = [];
  const out: Record<string, unknown>[] = [];
  let sealedPeople = 0;
  let sealedSteps = 0;

  for (const [i, row] of people.entries()) {
    if (i % 10 === 0) {
      stage(t('formsData.export.person', { at: i + 1, of: people.length }));
      await new Promise((r) => setTimeout(r, 0));
    }
    const e = byId.get(row.s.registrationId)!;
    if (row.values === undefined) sealedPeople += 1;
    const name = row.name;

    for (const [q, v] of Object.entries(e.answers)) rows.push([name, PART_WORD.form, '', q, shown(v)]);
    for (const [sub, rounds] of Object.entries(e.records ?? {})) {
      for (const [round, values] of Object.entries(rounds)) {
        for (const [q, v] of Object.entries(values)) rows.push([name, `${PART_WORD.sub}: ${sub}`, round, q, shown(v)]);
      }
    }

    const steps: Record<string, unknown>[] = [];
    const tasks: Record<string, unknown>[] = [];
    for (const s of row.states) {
      if (s.stepId !== null && info?.steps.find((x) => x.stepId === s.stepId)?.label === null) sealedSteps += 1;
      steps.push({
        key: s.key, name: s.label, status: s.status, statusText: STATUS_WORD[s.status],
        source: s.source, doneBy: s.doneBy, doneAt: s.doneAt, dueAt: s.dueAt
      });
      rows.push([name, PART_WORD.step, s.doneAt?.slice(0, 10) ?? s.dueAt?.slice(0, 10) ?? '', s.label,
        `${STATUS_WORD[s.status]}${s.source === 'auto' ? ` (${t('formsData.export.automatic')})` : ''}`]);

      if (s.task === undefined) continue;
      const k = s.task;
      const occurrences = occurrencesOf(k.plan, k.state, k.duties, today);
      const counts: Record<string, number | boolean | string | null> = {
        done: 0, not: 0, missed: 0, waiting: 0, upcoming: 0,
        fulfilled: k.fulfilled, needed: k.needed, answer: k.state?.answer ?? null
      };
      for (const o of occurrences) counts[o.state] = (counts[o.state] as number) + 1;
      if (k.units !== null) {
        counts.unitsTotal = k.units.total;
        counts.unitsDone = k.units.done;
        counts.unitsMissed = k.units.missed;
      }
      tasks.push({ name: s.label, from: k.plan.startsOn, to: k.plan.endsOn, schedule: k.plan.schedule, status: s.status, occurrences, counts });
      for (const o of occurrences) {
        rows.push([name, `${PART_WORD.task}: ${s.label}`, o.date ?? o.period ?? '', o.stateText, o.answer]);
      }
      rows.push([name, `${PART_WORD.task}: ${s.label}`, '', t('formsData.export.summary'),
        t('formsData.export.counts', {
          done: counts.done as number, not: counts.not as number, missed: counts.missed as number,
          waiting: counts.waiting as number, upcoming: counts.upcoming as number
        })]);
    }

    out.push({ id: row.s.registrationId, name, answers: e.answers, subforms: e.records ?? {}, steps, tasks });
  }

  const skipped = {
    people: sealedPeople,
    subforms: extensions.length - loaded.ctx.extensions.length,
    steps: sealedSteps + (info === null ? 1 : 0)
  };

  return {
    doc: {
      format: FORM_EXPORT_FORMAT, version: 1, form: formId, name: formName,
      exportedAt: new Date().toISOString(), skipped, people: out
    },
    rows,
    skipped
  };
}

const fileBase = (name: string): string =>
  name.trim().toLocaleLowerCase(localeOf(appLang()))
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l') // i18n-ignore
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || t('formsOffice.fileName');

/** Semikolon und BOM — wie die CSV der Tabelle, damit Excel sie ohne Nachfrage richtig öffnet. */
function csvOf(rows: readonly (readonly string[])[]): Blob {
  const quote = (v: string) => (/[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = [
    t('formsData.export.col.person'), t('formsData.export.col.part'), t('formsData.export.col.when'),
    t('formsData.export.col.item'), t('formsData.export.col.answer')
  ];
  const lines = [head, ...rows].map((r) => r.map(quote).join(';'));
  return new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

export function FormExportButton({ who, formId, formName, extensions }: {
  who: Who;
  formId: string;
  formName: string;
  extensions: readonly ExtensionInfo[];
}) {
  const [stage, setStage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const tr = useT();

  const run = async () => {
    setFailed(null);
    setNote(null);
    setStage(tr('formsData.export.starting'));
    try {
      const built = await build(who, formId, formName, extensions, setStage);
      const base = `${fileBase(formName)}-${new Date().toISOString().slice(0, 10)}`;
      const json = new Blob([JSON.stringify(built.doc, null, 2)], { type: 'application/json' });
      await saveBlob(json, `${base}.json`);
      await saveBlob(csvOf(built.rows), `${base}.csv`);
      const { people, subforms, steps } = built.skipped;
      if (people + subforms + steps > 0) setNote(tr('formsData.export.skipped', { people, subforms, steps }));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : tr('formsData.export.failed'));
    } finally {
      setStage(null);
    }
  };

  return (
    <div className="wk-actions">
      <button type="button" className="wk-btn" disabled={stage !== null} onClick={() => void run()}>
        {tr('formsData.export.button')}
      </button>
      {stage !== null && <span className="wk-card-muted">{stage}</span>}
      {note !== null && <span className="wk-card-muted">{note}</span>}
      {failed !== null && <span className="wk-error">{failed}</span>}
    </div>
  );
}
