/**
 * 2026-12-26 — WHAT THE CHECKS SAY (documentation/COGITA-ORDER.md §3, step 3), serious things first: what stops the import; what this file
 * makes worse in the world (`must`, then `should`) together with the warnings about the file itself; notes about the file; what it repairs;
 * and, folded, what was there before. The world is checked as it will be, in memory (`useWorldAfter.ts`); nothing here is on the way of
 * the button.
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { MessageList } from '../../ui/MessageList';
import type { ReviewState } from '../ImportReviewPanel';
import { KitReviewSection } from '../KitReviewSection';
import type { CogitaLibrary } from '../store';
import { FindingRow, Weight } from '../WorldChecksPanel';
import type { CheckWeight, WorldFinding } from '../worldChecks';
import type { WorldAfter } from './useWorldAfter';
import { fileWarnings } from './warnWeight';

/** So many findings of one check are listed. */
const SHOWN = 40;

/** What the button has to know: how many serious things this import brings. */
export function seriousOf(at: ReviewState, world: WorldAfter | null): number {
  const change = world !== null && 'change' in world ? world.change : null;
  /* The same number as the heading below: what stood there before is none that this file brings. */
  return (change?.worse.filter((f) => f.weight === 'must').length ?? 0)
    + fileWarnings(at.plan, new Set([...at.blocked, ...(change === null ? [] : [...change.worse, ...change.same].map((f) => f.message))])).must.length;
}

export function ChecksStep({ lib, at, world, syncProblems, stopped, onOpen }: {
  lib: CogitaLibrary; at: ReviewState; world: WorldAfter | null;
  /** Subtitles that do not fit, in words. */
  syncProblems: readonly string[];
  /** Everything that stops the import as it is decided now. */
  stopped: readonly string[];
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const change = world !== null && 'change' in world ? world.change : null;
  /* A warning of the plan that the world check says too stands once, with its place and what helps. */
  const file = useMemo(() => fileWarnings(at.plan, new Set([...stopped, ...(change === null ? [] : [...change.worse, ...change.same].map((f) => f.message))])), [at.plan, stopped, change]);
  const should = [...syncProblems, ...file.should, ...at.alsoWarn];
  const info = [...file.info, ...at.advice];
  const open = (id: string) => (lib.entity(id) !== undefined ? () => onOpen(id) : null);
  const worse = (weight: CheckWeight) => change?.worse.filter((f) => f.weight === weight) ?? [];
  const must = worse('must');
  const mustAll = must.length + file.must.length;
  const shouldAll = worse('should').length + should.length;
  const calm = stopped.length === 0 && mustAll === 0 && shouldAll === 0;

  return (
    <div className="ip-checks" data-import-checks={world?.state ?? ''}>
      {stopped.length > 0 && (
        <div className="wk-error" role="alert" data-review-blocked={stopped.length}>
          <p>{t('cogitaImport.checks.blocked')}</p>
          <MessageList lines={stopped} />
        </div>
      )}
      {world?.state === 'running' && <div data-import-checking=""><Loading label={t('cogitaImport.checks.running')} lines={2} /></div>}
      {world?.state === 'waiting' && <p className="ip-line">{t('cogitaImport.checks.waiting')}</p>}
      {world?.state === 'blocked' && <p className="ip-line">{t('cogitaImport.checks.later')}</p>}
      {world?.state === 'failed' && <p className="wk-note">{t('cogitaImport.checks.failed', { error: world.error })}</p>}
      {at.checkingWorlds && <p className="ip-line">{t('cogitaData.reviewPanel.checkingWorlds')}</p>}

      {mustAll > 0 && (
        <section className="ip-look is-must" data-checks-must={mustAll}>
          <h4 className="ip-h">{t('cogitaImport.checks.must', { count: mustAll })}</h4>
          <Findings list={must} open={open} />
          <MessageList lines={file.must} className="ip-list" />
        </section>
      )}
      {shouldAll > 0 && (
        <section className="ip-look" data-checks-should={shouldAll}>
          <h4 className="ip-h">{t('cogitaImport.checks.should', { count: shouldAll })}</h4>
          <Findings list={worse('should')} open={open} />
          <MessageList lines={should} className="ip-list" />
        </section>
      )}
      {calm && world?.state === 'ready' && <p className="ip-good" data-checks-calm="">{t('cogitaImport.checks.calm')}</p>}
      <KitReviewSection lib={lib} plan={at.plan} />
      {change !== null && change.better.length > 0 && (
        <details className="ip-more is-good" data-checks-better={change.better.length}>
          <summary>{t('cogitaImport.checks.better', { count: change.better.length })}</summary>
          <Findings list={change.better} open={open} fixed />
        </details>
      )}
      {(info.length > 0 || worse('info').length > 0) && (
        <details className="ip-more" data-checks-info={info.length + worse('info').length}>
          <summary>{t('cogitaImport.checks.info', { count: info.length + worse('info').length })}</summary>
          <MessageList lines={info} className="ip-list" />
          <Findings list={worse('info')} open={open} />
        </details>
      )}
      {change !== null && change.same.length > 0 && (
        <details className="ip-more" data-checks-same={change.same.length}>
          <summary>{t('cogitaImport.checks.same', { count: change.same.length })}</summary>
          <p className="ip-line">{t('cogitaImport.checks.sameSays')}</p>
          {(['must', 'should', 'info'] as const).map((w) => {
            const list = change.same.filter((f) => f.weight === w);
            return list.length === 0 ? null : <div key={w}><p className="ip-line"><Weight weight={w} /></p><Findings list={list} open={open} /></div>;
          })}
        </details>
      )}
    </div>
  );
}

/** Findings of one weight: a check that found one thing is that line; one that found many is its first line with the number, to open. */
function Findings({ list, open, fixed = false }: { list: readonly WorldFinding[]; open: (id: string) => (() => void) | null; fixed?: boolean }) {
  const t = useT();
  if (list.length === 0) return null;
  const by = new Map<string, WorldFinding[]>();
  for (const f of list) { const had = by.get(f.code); if (had === undefined) by.set(f.code, [f]); else had.push(f); }
  /* What was repaired needs no advice any more. */
  const row = (f: WorldFinding, i: number) => (fixed ? <li key={i} className="cg-worldcheck-row"><span>{f.message}</span></li> : <FindingRow key={i} f={f} open={open} />);
  return (
    <ul className="ip-list">
      {[...by].map(([code, some]) => (some.length <= 2 ? some.map(row) : (
        <li key={code} data-check-code={code}>
          <details className="ip-more">
            <summary>{some[0]!.message} <strong>{t('cogitaImport.checks.more', { count: some.length - 1 })}</strong></summary>
            <ul className="ip-list">
              {some.slice(0, SHOWN).map(row)}
              {some.length > SHOWN && <li className="cg-muted">{t('worldChecks.panel.more', { count: some.length - SHOWN })}</li>}
            </ul>
          </details>
        </li>
      )))}
    </ul>
  );
}
