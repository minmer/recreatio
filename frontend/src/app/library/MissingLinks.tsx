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

/**
 * 2026-12-25 (package 4) — A PUBLIC AREA shows everything to everyone at once: the panel says so before anything is saved and
 * asks for its own tick.
 */
export function PublicTick({ ticked, onTick }: { ticked: boolean; onTick: (on: boolean) => void }) {
  const t = useT();
  return (
    <div className="wk-warn" data-public-import="">
      <p>{t('libraryData.publicImport.says')}</p>
      <label className="pe-check">
        <input type="checkbox" checked={ticked} onChange={(e) => onTick(e.target.checked)} data-public-tick="" />
        <span>{t('libraryData.publicImport.tick')}</span>
      </label>
    </div>
  );
}

/**
 * The ticks of one panel: `options` shows the list (and, in a public area, the public warning), `guard` refuses to save while a
 * list without its tick stands, or the public tick is missing.
 */
export function useMissingGate(publicArea = false): { readonly options: (plan: WithMissing | null | undefined) => ReactNode; readonly guard: (plan: WithMissing) => void } {
  const t = useT();
  const [ticked, setTicked] = useState('');
  const [publicTicked, setPublicTicked] = useState(false);
  const now = useRef({ ticked: '', publicTicked: false });
  now.current = { ticked, publicTicked };
  const options = useCallback((plan: WithMissing | null | undefined): ReactNode => {
    const missing = missingOf(plan);
    const print = printOf(missing);
    const shownPublic = publicArea && plan !== null && plan !== undefined && !('error' in plan);
    if (missing.length === 0 && !shownPublic) return null;
    return (
      <>
        {shownPublic && <PublicTick ticked={publicTicked} onTick={setPublicTicked} />}
        {missing.length > 0 && <MissingLinks missing={missing} ticked={print !== '' && ticked === print} onTick={(on) => setTicked(on ? print : '')} />}
      </>
    );
  }, [ticked, publicTicked, publicArea]);
  const guard = useCallback((plan: WithMissing): void => {
    if (publicArea && !now.current.publicTicked) throw new WorkspaceError(t('libraryData.publicImport.needsTick'));
    const print = printOf(missingOf(plan));
    if (print !== '' && now.current.ticked !== print) throw new WorkspaceError(t('libraryData.missing.needsTick'));
  }, [t, publicArea]);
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
