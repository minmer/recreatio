/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F6) — WRITING THE NOTES FOR THE TEACHER, step by step, in the editor of a story
 * (`ModeEditor.tsx`), and for the whole lesson: what to say, which answers to expect, typical mistakes, background, sources. Stored in
 * the shortest form (`teacherNotes.ts`); the fields keep what is being typed (an unfinished line keeps its space).
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Graph, GraphNode } from '../graph';
import { readTeacherNotes, TEACHER_KEY, writeTeacherNotes, type Misconception, type TeacherNotes } from './teacherNotes';
import './desk/desk.css';

interface Draft { readonly say: string; readonly expect: string; readonly mistakes: readonly Misconception[]; readonly background: string; readonly sources: string }

const draftOf = (n: TeacherNotes | null): Draft => ({
  say: n?.say ?? '', expect: (n?.expect ?? []).join('\n'), mistakes: n?.misconceptions ?? [], background: n?.background ?? '', sources: (n?.sources ?? []).join('\n')
});
const lines = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter((x) => x !== '');
const notesOf = (d: Draft): TeacherNotes => ({ say: d.say, expect: lines(d.expect), misconceptions: d.mistakes, background: d.background, sources: lines(d.sources) });

/** The notes of one step (or of a whole lesson): `value` as it is stored; `onChange(undefined)` takes the key away. */
export function NotesForm({ value, writes, id, onChange }: { value: unknown; writes: boolean; id: string; onChange: (next: unknown) => void }) {
  const t = useT();
  const stored = JSON.stringify(writeTeacherNotes(readTeacherNotes(value)) ?? null);
  const [draft, setDraft] = useState<Draft>(() => draftOf(readTeacherNotes(value)));
  const said = useRef(stored);
  /* Changed elsewhere (undo, another version): what is stored holds. What this form wrote itself changes nothing here. */
  useEffect(() => { if (stored !== said.current) { said.current = stored; setDraft(draftOf(readTeacherNotes(value))); } }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (next: Draft) => {
    setDraft(next);
    const made = writeTeacherNotes(notesOf(next));
    const key = JSON.stringify(made ?? null);
    if (key === said.current) return;
    said.current = key;
    onChange(made);
  };
  const area = (key: 'say' | 'expect' | 'background' | 'sources', label: string, rows: number) => (
    <label className="wk-field"><span>{label}</span>
      <textarea rows={rows} value={draft[key]} disabled={!writes} data-notes-field={`${id}:${key}`} onChange={(e) => put({ ...draft, [key]: e.target.value })} /></label>
  );
  const mistake = (i: number, change: Partial<Misconception>) => put({ ...draft, mistakes: draft.mistakes.map((m, j) => (j === i ? { ...m, ...change } : m)) });
  return (
    <div className="cg-notes-edit" data-notes-form={id}>
      {area('say', t('cogitaDesk.edit.say'), 3)}
      {area('expect', t('cogitaDesk.edit.expect'), 2)}
      {(draft.mistakes.length > 0 || writes) && <strong>{t('cogitaDesk.edit.mistakes')}</strong>}
      {draft.mistakes.map((m, i) => (
        <div key={i} className="cg-notes-mistake">
          <label className="wk-field"><span>{t('cogitaDesk.edit.when')}</span>
            <input value={m.when} disabled={!writes} data-notes-field={`${id}:when:${i}`} onChange={(e) => mistake(i, { when: e.target.value })} /></label>
          <label className="wk-field"><span>{t('cogitaDesk.edit.meet')}</span>
            <textarea rows={2} value={m.meet} disabled={!writes} data-notes-field={`${id}:meet:${i}`} onChange={(e) => mistake(i, { meet: e.target.value })} /></label>
          {writes && <button type="button" className="wk-link-btn" onClick={() => put({ ...draft, mistakes: draft.mistakes.filter((_m, j) => j !== i) })}>{t('cogitaDesk.edit.remove')}</button>}
        </div>
      ))}
      {writes && <p><button type="button" className="wk-link-btn" data-notes-add={id} onClick={() => setDraft({ ...draft, mistakes: [...draft.mistakes, { when: '', meet: '' }] })}>{t('cogitaDesk.edit.add')}</button></p>}
      {area('background', t('cogitaDesk.edit.background'), 2)}
      {area('sources', t('cogitaDesk.edit.sources'), 2)}
    </div>
  );
}

/** The notes of all steps of a story: one line each, open to write. */
export function NotesEditor({ graph, steps, nameOf, writes, onChange, whole, onWhole }: {
  graph: Graph; steps: readonly GraphNode[]; nameOf: (n: GraphNode) => string; writes: boolean; onChange: (g: Graph) => void;
  /** The notes for the whole lesson (the key at the top of the flow). */
  whole?: unknown; onWhole?: (next: unknown) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const noted = new Set(steps.filter((n) => readTeacherNotes(n.config[TEACHER_KEY]) !== null).map((n) => n.id));
  const patch = (node: GraphNode, next: unknown) => onChange({
    nodes: graph.nodes.map((n) => {
      if (n.id !== node.id) return n;
      const { [TEACHER_KEY]: _was, ...config } = n.config;
      return { ...n, config: next === undefined ? config : { ...config, [TEACHER_KEY]: next } };
    }),
    edges: graph.edges
  });
  const count = noted.size + (readTeacherNotes(whole) === null ? 0 : 1);
  if (steps.length === 0 || (!writes && count === 0)) return null;
  return (
    <details className="cg-adaptive" data-notes-editor={count}>
      <summary>{t('cogitaDesk.edit.title')} {count > 0 ? `(${count})` : ''}</summary>
      <p className="cg-muted">{t('cogitaDesk.edit.says')}</p>
      <ul className="cg-adaptive-list">
        {onWhole !== undefined && (writes || readTeacherNotes(whole) !== null) && (
          <li data-notes-step="">
            <button type="button" className="wk-link-btn" aria-expanded={open === ''} onClick={() => setOpen(open === '' ? null : '')}>{readTeacherNotes(whole) !== null ? '✎ ' : ''}{t('cogitaDesk.notes.whole')}</button>
            {open === '' && <NotesForm id="" value={whole} writes={writes} onChange={onWhole} />}
          </li>
        )}
        {steps.filter((n) => writes || noted.has(n.id)).map((n) => (
          <li key={n.id} data-notes-step={n.id}>
            <button type="button" className="wk-link-btn" aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}>{noted.has(n.id) ? '✎ ' : ''}{nameOf(n)}</button>
            {open === n.id && <NotesForm key={n.id} id={n.id} value={n.config[TEACHER_KEY]} writes={writes} onChange={(next) => patch(n, next)} />}
          </li>
        ))}
      </ul>
    </details>
  );
}
