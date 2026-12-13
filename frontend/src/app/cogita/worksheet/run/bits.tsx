/**
 * 2026-12-13 — KLEINE STÜCKE DES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §8 P1), von mehreren Reitern gebraucht:
 * der Name einer Aufgabe, warum etwas noch zu ist (nur, was fehlt) und was zuerst zu tun ist, ein Wert eines Befunds, eine Stelle der
 * Bibliothek als nummerierte Zeilen, eine Folie, ein Eintrag aus Kennung oder `@name`.
 */

import type { ReactNode } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Entity } from '../../schema';
import type { CogitaLibrary } from '../../store';
import { SlideBody } from '../../SlideView';
import { usePassage } from '../../reading/PassageLines';
import { useCtx } from '../../ui';
import { DELIVERABLE, type FindingValue, type PassageRef, type Workspace } from '../../workspace/workspace';
import type { LockReason } from '../../workspace/workspaceGraph';
import { planOf, type WorkspacePlan } from '../../workspace/workspacePlan';
import { findingText, type Grade, type Mark } from '../../workspace/workspaceState';

/** Ein Eintrag der Baza aus seiner Kennung oder seinem bleibenden Namen (`@name`) — `undefined`: gibt es nicht. */
export function entityOf(lib: CogitaLibrary, ref: string): Entity | undefined {
  const r = ref.trim();
  if (r === '') return undefined;
  const direct = lib.entity(r);
  if (direct !== undefined) return direct;
  const id = lib.byImportRef(r.replace(/^@/, ''), 'entity')?.id;
  return id === undefined ? undefined : lib.entity(id);
}

/** „3. Stężenie" — oder der Titel des Ergebnisses. */
export function taskName(t: T, plan: WorkspacePlan, id: string): string {
  if (id === DELIVERABLE) return plan.ws.deliverable?.title || t('cogitaWorkspace.deliverable.title');
  const p = planOf(plan, id);
  if (p === undefined || p.task === null) return id;
  return t('cogitaWorksheet.taskTitle', { n: p.n, title: p.task.title || t('cogitaWorksheet.taskN', { n: p.n }) });
}

const findingName = (ws: Workspace, id: string): string => ws.findings.find((f) => f.id === id)?.name ?? id;
const resourceName = (ws: Workspace, id: string): string => ws.resources.find((r) => r.id === id)?.name ?? id;

/** WARUM NOCH ZU: nur, was fehlt — eine Aufgabe (zum Öffnen, wenn sie offen ist), ein Befund mit seiner Aufgabe, Material mit seinen Gründen. */
export function LockReasons({ reasons, plan, onOpen }: { reasons: readonly LockReason[]; plan: WorkspacePlan; onOpen?: (task: string) => void }) {
  const t = useT();
  if (reasons.length === 0) return null;
  const open = (id: string, label: string): ReactNode => (onOpen === undefined || id === DELIVERABLE ? label
    : <button type="button" className="wk-link-btn" onClick={() => onOpen(id)} data-wsp-open-task={id}>{label}</button>);
  return (
    <ul className="wsp-reasons" data-wsp-reasons={reasons.length}>
      {reasons.map((r, i) => (
        <li key={`${r.kind}:${r.id}:${i}`} data-wsp-reason={r.kind}>
          {r.kind === 'task' && <>{t('cogitaWorkspace.lock.task')} {open(r.id, taskName(t, plan, r.id))}</>}
          {r.kind === 'finding' && <>{t('cogitaWorkspace.lock.finding', { name: findingName(plan.ws, r.id) })} {open(r.task, taskName(t, plan, r.task))}</>}
          {r.kind === 'resource' && (
            <>{t('cogitaWorkspace.lock.resource', { name: resourceName(plan.ws, r.id) })}<LockReasons reasons={r.reasons} plan={plan} {...(onOpen === undefined ? {} : { onOpen })} /></>
          )}
        </li>
      ))}
    </ul>
  );
}

/** WAS ZUERST: die offenen Aufgaben, die zu einem zu Ziel führen (`unlockFrontier`), je ein Knopf. */
export function DoFirst({ tasks, plan, onOpen }: { tasks: readonly string[]; plan: WorkspacePlan; onOpen: (task: string) => void }) {
  const t = useT();
  if (tasks.length === 0) return null;
  return (
    <div className="wsp-first" data-wsp-do-first={tasks.join(',')}>
      <span className="wsp-first-label">{t('cogitaWorkspace.lock.doFirst')}</span>
      {tasks.map((id) => <button key={id} type="button" className="wk-btn wk-btn-line" onClick={() => onOpen(id)} data-wsp-first={id}>{taskName(t, plan, id)}</button>)}
    </div>
  );
}

/** Ein Wert eines Befunds in Worten (Zahl + Einheit, Wahl, Text, Beleg mit Stelle und Zeilen). */
export function ValueText({ value }: { value: FindingValue }) {
  return <span className="wsp-value" data-wsp-value-type={value.type}>{findingText(value)}</span>;
}

/** Die Bewertung einer Eingabe (richtig · teils · falsch · ohne Schlüssel). */
export function GradeChip({ grade }: { grade: Grade }) {
  const t = useT();
  return <span className={`wsp-chip is-${grade}`} data-wsp-grade={grade}>{t(`cogitaWorkspace.grade.${grade}`)}</span>;
}

/** Wie eine Frage ausging (selbständig · mit Hilfe · falsch). */
export function MarkChip({ mark }: { mark: Mark }) {
  const t = useT();
  return <span className={`wsp-chip is-${mark}`} data-wsp-mark={mark}>{t(`cogitaWorkspace.mark.${mark}`)}</span>;
}

/** Eine Stelle eines Werks der Bibliothek: nummerierte Zeilen (wie eine Lektüre-Frage); fehlt das Werk, sagt sie es. */
export function PassageView({ passage }: { passage: PassageRef }) {
  const t = useT();
  const state = usePassage({ work: passage.work, locator: passage.locator });
  return (
    <figure className="wsp-passage" data-wsp-passage={passage.work}>
      {passage.locator !== '' && <figcaption className="cg-muted">{passage.locator}</figcaption>}
      {state.status === 'loading' && <p className="cg-muted">{t('cogitaWorkspace.passage.loading')}</p>}
      {state.status === 'missing' && <p className="cg-muted" data-wsp-passage-missing="">{t('cogitaWorkspace.passage.missing', { work: passage.work })}</p>}
      {state.status === 'ready' && <ol className="wsp-lines">{state.lines.map((line, i) => <li key={i}>{line}</li>)}</ol>}
    </figure>
  );
}

/** Folien der Baza (Kennung oder `@name`), je mit Titel. */
export function SlidesView({ slides }: { slides: readonly string[] }) {
  const t = useT();
  const { lib } = useCtx();
  return (
    <div className="wsp-slides">
      {slides.map((ref) => {
        const e = entityOf(lib, ref);
        return e === undefined
          ? <p key={ref} className="cg-muted" data-wsp-slide-missing={ref}>{t('cogitaWorkspace.missing', { ref })}</p>
          : <article key={ref} className="cg-card wsp-slide" data-wsp-slide={e.id}><h4>{lib.label(e)}</h4><SlideBody lib={lib} entity={e} /></article>;
      })}
    </div>
  );
}

/** 2026-12-13 (U) — der Zustand einer Zeile als EIN Zeichen (nicht nur Farbe: jedes hat seine Form, der Satz steht vorgelesen daneben). */
export type GlyphState = 'done' | 'progress' | 'ready' | 'locked';

export function StateGlyph({ state, label }: { state: GlyphState; label: string }) {
  return (
    <span className={`wsp-glyph is-${state}`} data-wsp-glyph={state} title={label}>
      {state === 'done' && <Icon name="check" />}
      {state === 'locked' && <Icon name="lock" />}
      <span className="wsp-sr">{label}</span>
    </span>
  );
}
