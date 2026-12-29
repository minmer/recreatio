/**
 * 2026-12-25 — MOVE TO ANOTHER CIRCLE (order „Circles", package 4), in the editor's side panel. Outwards („make public"): the
 * original goes, the rest stays here as the addition (`movePlan.ts`). Inwards: the way back, the addition joined in. The preview
 * names both sides; the earlier versions stay in the circle they were written in (the service, 0158).
 */

import { useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { ADDITION_KIND, ownAddition } from './additions';
import { behindAddition, leaveLinksOut, planMoveIn, planMoveOut, type MoveOutPlan } from './movePlan';
import { circleName, CircleMark, sayError, useCircles } from './CircleUi';
import { openedLibraryRow, type OpenLibrary } from './library';
import { kindOf, str } from './libraryKinds';
import { loadedStores, type Entry, type LibraryStore } from './libraryStore';
import { pointsAt } from './pointsAt';
import { refsOf } from './refIndex';
import { toast } from '../ui/dialogs';
import { BuildsOnThis } from '../refs/BuildsOnThis';
import { loadVersions, type VersionRow } from '../cogita/versions';

const lower = (id: string) => id.toLowerCase();

/**
 * ONE THING OUTWARDS: what stays behind is saved first as this circle's addition, then the original moves (keeping its id). A move
 * that fails takes a new addition back, so nothing half-done is left.
 */
export async function moveOutWithAddition(store: LibraryStore, to: LibraryStore, e: Entry, plan: MoveOutPlan): Promise<void> {
  const had = ownAddition(store, e.id);
  let made: string | null = null;
  if (plan.behind.length > 0 || Object.keys(plan.fields).length > 0) {
    const saved = await store.save({ ...(had === undefined ? {} : { id: had.id }), kind: ADDITION_KIND, data: behindAddition(e.id, plan, had?.data) });
    if (had === undefined) made = saved.id;
  }
  try { await store.moveTo(e.id, to, { kind: e.kind, data: plan.keep }); } catch (err) { if (made !== null) await store.remove(made).catch(() => undefined); throw err; }
}

/** Links of `data` to things readers of `toId` cannot read (the thing lies narrower and is not public). */
export function unreadableLinks(store: LibraryStore, data: Entry['data'], toId: string, wider: (a: string, b: string) => boolean): string[] {
  const readsThere = (home: string) => home === toId || wider(home, toId) || openedLibraryRow(home)?.areaPublic === true;
  return [...new Set(refsOf({ data }, (k) => store.byKey(k)?.id).map((r) => r.target))]
    .filter((id) => { const h = store.homeOf(id); return h !== undefined && !readsThere(lower(h.libraryId)); });
}

export function CircleMove({ store, library, entry }: { store: LibraryStore; library: OpenLibrary; entry: Entry }) {
  const t = useT();
  const sets = useCircles(store);
  const here = lower(library.libraryId);
  const place = sets.places.get(here);
  const [target, setTarget] = useState('');
  const [along, setAlong] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const choices = place === undefined ? [] : loadedStores().filter((s) => {
    const id = lower(s.libraryId);
    return id !== here && (place.wider.includes(id) || place.narrower.includes(id)) && openedLibraryRow(s.libraryId)?.writes === true;
  });
  const to = choices.find((s) => lower(s.libraryId) === target) ?? choices[0];
  const toId = to === undefined ? '' : lower(to.libraryId);
  const outwards = place !== undefined && place.wider.includes(toId);

  const view = useMemo(() => {
    if (to === undefined) return null;
    const homeOf = (id: string) => { const h = store.homeOf(id); return h === undefined ? undefined : lower(h.libraryId); };
    /* Readers of the target can follow a link when its thing lies there, wider, or in a collection everyone reads. */
    const readsThere = (home: string) => home === toId || sets.wider(home, toId) || openedLibraryRow(home)?.areaPublic === true;
    const editionOf = (slug: string) => store.all().find((e) => str(e.data, 'entity_type') === 'text_edition' && str(e.data, 'id') === slug)?.data;
    if (!outwards) {
      /* the way back: who in a wider circle points at it loses it */
      const lost = pointsAt([entry.id]).hits.filter((h) => { const home = lower(h.store.libraryId); return home !== toId && !sets.wider(toId, home); });
      return { kind: 'in' as const, plan: planMoveIn(entry, ownAddition(to, entry.id)), lost: new Set(lost.map((h) => h.thing.id)).size };
    }
    const flaggedOf = (data: Entry['data']) => [...new Set(refsOf({ data }, (k) => store.byKey(k)?.id).map((r) => r.target))]
      .filter((id) => { const home = homeOf(id); return home !== undefined && !readsThere(home); });
    /* What belongs to it here: its node, its deliveries (they point at it) — offered to go along. */
    const belongs = pointsAt([entry.id]).hits.filter((h) => lower(h.store.libraryId) === here && (h.thing.kind === 'node' || h.thing.kind === 'delivery')).map((h) => h.thing.id);
    const ticked = [...along].filter((id) => store.own(id) !== undefined);
    const plans = new Map<string, MoveOutPlan & { inWords: readonly string[] }>();
    const candidates = new Set<string>(belongs);
    for (const e of [entry, ...ticked.map((id) => store.own(id)!)]) {
      const plan = planMoveOut(e, editionOf);
      const flagged = flaggedOf(plan.keep).filter((id) => !along.has(id) && id !== entry.id);
      for (const id of flaggedOf(plan.keep)) if (homeOf(id) === here && id !== entry.id) candidates.add(id);
      const cut = leaveLinksOut(plan, flagged);
      plans.set(e.id, { ...cut, inWords: [...new Set(refsOf({ data: cut.keep }, (k) => store.byKey(k)?.id).filter((r) => flagged.includes(r.target)).map((r) => r.field))] });
    }
    return { kind: 'out' as const, plans, candidates: [...candidates].filter((id) => store.own(id) !== undefined) };
  }, [to, toId, outwards, entry, store, sets, along, here]);

  if (place === undefined || !library.writes || to === undefined || view === null) return null;
  const label = (kind: string, key: string): string => { const f = kindOf(kind)?.fields.find((x) => x.key === key); return f === undefined ? key : t(f.label); };
  const main = view.kind === 'out' ? view.plans.get(entry.id)! : null;
  const refused = main?.refused ?? null;
  const anyRefused = view.kind === 'out' && [...view.plans.values()].some((p) => p.refused !== null);

  const moveOut = (e: Entry, plan: MoveOutPlan) => moveOutWithAddition(store, to, e, plan);

  const run = async () => {
    setBusy(true);
    try {
      if (view.kind === 'out') {
        for (const id of along) { const e = store.own(id); const plan = view.plans.get(id); if (e !== undefined && plan !== undefined) await moveOut(e, plan); }
        await moveOut(entry, main!);
        toast(t('circles.move.doneOut', { name: circleName(to.libraryId) }));
      } else {
        await store.moveTo(entry.id, to, { kind: entry.kind, data: view.plan.data });
        if (view.plan.joined !== null) await to.remove(view.plan.joined);
        toast(t('circles.move.doneIn', { name: circleName(to.libraryId) }));
      }
      setAlong(new Set());
    } catch (e) { sayError(e); } finally { setBusy(false); }
  };

  return (
    <details className="wk-fold lib-circle-move" data-circle-move={entry.id} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('circles.move.title')}</summary>
      <label className="wk-field"><span className="wk-label">{t('circles.move.to')}</span>
        <select className="wk-input" value={toId} onChange={(e) => { setTarget(e.target.value); setAlong(new Set()); }} data-circle-move-to="">
          {choices.map((s) => <option key={s.libraryId} value={lower(s.libraryId)}>{(place.wider.includes(lower(s.libraryId)) ? '↑ ' : '↓ ') + (circleName(s.libraryId) || t('circles.unnamed'))}</option>)}
        </select></label>
      {view.kind === 'out' && main !== null && (
        <div className="lib-circle-preview" data-circle-preview="out">
          <p>{t('circles.move.goes', { name: circleName(to.libraryId) })}</p>
          {main.behind.length > 0
            ? <p data-circle-behind={main.behind.join(',')}>{t('circles.move.behind', { fields: main.behind.map((k) => label(entry.kind, k)).join(', ') })}</p>
            : <p>{t('circles.move.nothingBehind')}</p>}
          {main.inWords.length > 0 && <p className="wk-warn">{t('circles.move.inWords', { fields: main.inWords.map((k) => label(entry.kind, k)).join(', ') })}</p>}
          {view.candidates.length > 0 && (
            <fieldset className="lib-belongs-list" aria-label={t('circles.move.along')}>
              <p className="wk-note">{t('circles.move.along')}</p>
              {view.candidates.map((id) => {
                const e = store.own(id)!;
                return (
                  <label key={id} className="wk-check">
                    <input type="checkbox" checked={along.has(id)} onChange={(ev) => setAlong((s) => { const n = new Set(s); if (ev.target.checked) n.add(id); else n.delete(id); return n; })} data-circle-along={id} />
                    {' '}{store.title(e)} <CircleMark libraryId={store.libraryId} />
                  </label>
                );
              })}
            </fieldset>
          )}
          <p className="wk-note">{t('circles.move.history')}</p>
          {open && <BuildsOnThis targets={[entry.id, ...along]} />}
          {refused !== null && <p className="wk-warn" data-circle-refused={refused}>{refused === 'quoted' ? t('circles.move.refused.quoted') : t('circles.move.refused.privateEdition')}</p>}
          {refused === null && anyRefused && <p className="wk-warn">{t('circles.move.alongRefused')}</p>}
        </div>
      )}
      {view.kind === 'in' && (
        <div className="lib-circle-preview" data-circle-preview="in">
          <p>{t('circles.move.goesIn', { name: circleName(to.libraryId) })}</p>
          {view.plan.joined !== null && <p>{t('circles.move.joined', { count: view.plan.filled })}</p>}
          <p className="wk-warn">{t('circles.move.honest')}</p>
          {view.lost > 0 && <p className="wk-warn">{t('circles.move.lost', { count: view.lost })}</p>}
          {open && <BuildsOnThis targets={[entry.id]} />}
        </div>
      )}
      <button type="button" className="wk-btn" disabled={busy || anyRefused} onClick={() => void run()} data-circle-move-run="">
        {t(outwards ? 'circles.move.runOut' : 'circles.move.runIn', { name: circleName(to.libraryId) })}
      </button>
    </details>
  );
}

/**
 * THE HISTORY THAT STAYED HERE: the versions a thing had in this circle before it moved to another one (0158). Only for those who
 * write here; the circle it moved to never receives them.
 */
export function LeftHistory({ store, entryId }: { store: LibraryStore; entryId: string }) {
  const t = useT();
  const [rows, setRows] = useState<readonly VersionRow[] | null>(null);
  const [shown, setShown] = useState<{ readonly version: number; readonly text: string } | null>(null);
  const load = async () => {
    try { setRows((await loadVersions(store.libraryId, entryId)).versions); } catch { setRows([]); }
  };
  return (
    <details className="wk-fold" data-circle-left-history={entryId} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && rows === null) void load(); }}>
      <summary>{t('circles.move.leftHistory')}</summary>
      {rows !== null && rows.length === 0 && <p className="wk-note">{t('circles.move.leftNone')}</p>}
      {rows !== null && rows.length > 0 && (
        <ul className="wk-list">
          {rows.map((r) => (
            <li key={r.version}>
              <button type="button" className="wk-btn wk-btn-quiet" onClick={async () => {
                try {
                  const doc = await store.versionLeft(entryId, r);
                  setShown(doc === null ? null : { version: r.version, text: [str(doc.data, 'title'), str(doc.data, 'body') || str(doc.data, 'transcript') || str(doc.data, 'text')].filter((x) => x !== '').join('\n\n') });
                } catch (e) { sayError(e); }
              }}>{new Date(r.writtenAt).toLocaleString()}</button>
            </li>
          ))}
        </ul>
      )}
      {shown !== null && <pre className="lib-left-version" data-circle-left-version={shown.version}>{shown.text}</pre>}
    </details>
  );
}
