/**
 * AFTER AN IMPORT: what was waiting for it is offered to be marked as imported — never by itself, somebody else's work may be among it. Shows
 * nothing while nothing waits, when the service has no review log, or when it cannot be read.
 */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { useMe, useWho } from '../core/me';
import { WorkspaceError } from '../core/session';
import { openLog, slotsOf } from './openLog';
import { changeHolds } from './reviewKeys';
import './review.css';

interface Waiting { readonly slot: string; readonly name: string | null; readonly touched: boolean }

/** `names`: what the import brought or changed, if the import knows it: only these are ticked then. */
export function AfterImport({ libraryId, names, onDone }: { readonly libraryId: string; readonly names?: readonly string[]; readonly onDone?: () => void }) {
  const t = useT();
  const me = useMe(useWho());
  const ring = me?.ring;
  const [waiting, setWaiting] = useState<readonly Waiting[]>([]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [state, setState] = useState<'open' | 'busy' | 'done'>('open');
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (ring === undefined) return undefined;
    let alive = true;
    void (async () => {
      const got = await openLog(ring, libraryId, 500);
      if (!('log' in got) || !got.log.writes) return;
      const { log } = got;
      const holds = log.holds.filter((h) => h.state === 'waiting' && (h.until === null || Date.parse(h.until) > log.now));
      if (holds.length === 0) return;
      /* A slot says nothing about its target; the records about what waits do. */
      const called = new Map<string, string>();
      for (const { record } of log.notes) (record.targets ?? []).forEach((id, at) => { if (!called.has(id)) called.set(id, record.names?.[at] ?? id); });
      const ids = [...called.keys()];
      const bySlot = new Map((await slotsOf(log.keys, ids)).map((slot, at) => [slot, called.get(ids[at]!)!]));
      const rows = holds.map((h): Waiting => { const name = bySlot.get(h.slot) ?? null; return { slot: h.slot, name, touched: names === undefined || (name !== null && names.includes(name)) }; });
      if (alive) { setWaiting(rows); setChosen(new Set(rows.filter((r) => r.touched).map((r) => r.slot))); }
    })().catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ring, libraryId]);

  if (waiting.length === 0) return null;
  if (state === 'done') return <p className="wk-note" role="status">{t('review.markedImported', { count: chosen.size })}</p>;
  const flip = (slot: string) => setChosen((was) => { const next = new Set(was); if (!next.delete(slot)) next.add(slot); return next; });
  return (
    <section className="rvl wk-panel" data-review="after-import">
      <h2 className="wk-h3">{t('review.after.title')}</h2>
      <p>{t('review.after.body')}</p>
      {waiting.map((w) => (
        <label key={w.slot} className="wk-check">
          <input type="checkbox" checked={chosen.has(w.slot)} disabled={state === 'busy'} onChange={() => flip(w.slot)} />
          <span>{w.name ?? t('review.after.unnamed')}</span>
        </label>
      ))}
      <div className="wk-actions">
        <button type="button" className="wk-btn rvl-tap" disabled={state === 'busy' || chosen.size === 0} onClick={() => void (async () => {
          setState('busy');
          setFailed(null);
          try { await changeHolds(libraryId, 'imported', [...chosen]); setState('done'); onDone?.(); } catch (e) { setState('open'); setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')); }
        })()}>{t('review.after.mark')}</button>
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}

export default AfterImport;
