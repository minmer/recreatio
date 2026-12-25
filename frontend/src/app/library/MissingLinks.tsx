/**
 * 2026-12-25 — LINKS WITHOUT A TARGET, BEFORE ANYTHING IS SAVED (Common goal, Library & Scriptorium package 2). Every import
 * panel of the Library and the Scriptorium shows the links of its plan that found no target (`LibraryImportPlan.missing`,
 * `findName.ts`), each with its place, and saving waits for one tick: „import without these 12 links". Links into a base that
 * is not open here are only said („not checked"), they need no tick.
 * <code>
 *   const gate = useMissingGate();
 *   <JsonPanel … options={(doc) => gate.options(plan(doc))} onImport={async (doc) => { const p = plan(doc); gate.guard(p); … }} />
 * </code>
 */

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import type { MissingLink } from './findName';

type WithMissing = { readonly missing?: readonly MissingLink[] } | { readonly error: string };

const missingOf = (plan: WithMissing | null | undefined): readonly MissingLink[] =>
  plan === null || plan === undefined || 'error' in plan ? [] : plan.missing ?? [];

/** What the tick is given for: the real links without a target, in order. Another list needs another tick. */
const printOf = (missing: readonly MissingLink[]): string =>
  missing.filter((m) => m.unchecked !== true).map((m) => `${m.where}\u0000${m.ref}`).join('\u0001');

export function MissingLinks({ missing, ticked, onTick }: { missing: readonly MissingLink[]; ticked: boolean; onTick: (on: boolean) => void }) {
  const t = useT();
  if (missing.length === 0) return null;
  const real = missing.filter((m) => m.unchecked !== true);
  return (
    <details className="wk-json-group" open data-missing-links="">
      <summary>{t('libraryData.missing.title')} ({missing.length})</summary>
      <ul>
        {missing.map((m, i) => (
          <li key={i}>{t(m.unchecked === true ? 'libraryData.missing.unchecked' : 'libraryData.missing.line', { where: m.where, ref: m.ref })}</li>
        ))}
      </ul>
      {real.length > 0 && (
        <label className="pe-check">
          <input type="checkbox" checked={ticked} onChange={(e) => onTick(e.target.checked)} data-missing-tick="" />
          <span>{t('libraryData.missing.tick', { count: real.length })}</span>
        </label>
      )}
    </details>
  );
}

/** The tick of one panel: `options` shows the list, `guard` refuses to save while a list without its tick stands. */
export function useMissingGate(): { readonly options: (plan: WithMissing | null | undefined) => ReactNode; readonly guard: (plan: WithMissing) => void } {
  const t = useT();
  const [ticked, setTicked] = useState('');
  const now = useRef('');
  now.current = ticked;
  const options = useCallback((plan: WithMissing | null | undefined): ReactNode => {
    const missing = missingOf(plan);
    if (missing.length === 0) return null;
    const print = printOf(missing);
    return <MissingLinks missing={missing} ticked={print !== '' && ticked === print} onTick={(on) => setTicked(on ? print : '')} />;
  }, [ticked]);
  const guard = useCallback((plan: WithMissing): void => {
    const print = printOf(missingOf(plan));
    if (print !== '' && now.current !== print) throw new WorkspaceError(t('libraryData.missing.needsTick'));
  }, [t]);
  return { options, guard };
}

/** One plan per document (the panel asks for the preview and for the list in the same render). */
export function usePlanOnce<P>(plan: (doc: unknown) => P): (doc: unknown) => P {
  const last = useRef<{ doc: unknown; plan: (doc: unknown) => P; out: P } | null>(null);
  return useCallback((doc: unknown): P => {
    const had = last.current;
    if (had !== null && had.doc === doc && had.plan === plan) return had.out;
    const out = plan(doc);
    last.current = { doc, plan, out };
    return out;
  }, [plan]);
}
