/**
 * BUILDING BLOCKS IN THE PLAN EDITOR (2026-12-23) — what `PlanEditor.tsx` draws for blocks:
 *
 * <code>
 *   IncludeBox       under an include point: the block (a link to its page), its points — take or leave out each, move the
 *                    top points in this sermon's order —, and the repeat warning for this include
 *   BlockPicker      „use a block" (or change the block of an include): search by title, topic, summary, Cogita link;
 *                    a block that would include this text again (a cycle) cannot be chosen
 *   MakeBlockPanel   „make a block from this": the chosen points become a new block (`blockUsage.ts` `makeBlock`)
 * </code>
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import { ids, str, tagsOf, type LibEntry } from '../../../library/libraryKinds';
import type { LibraryStore } from '../../../library/libraryStore';
import { planOf, pointLine, type PlanPoint } from '../../sermon';
import { isBlock } from '../blocks';
import { cycleWith, insertInclude, moveInOrder, resolveText, topOrder, usedIn, type MakeBlockError, type Repeat } from '../blockUsage';
import { blockPath, sermonPath } from '../modes';
import { shortDate } from './UsageTable';

/* -- the short label of a point ----------------------------------------------------------------------------------------- */

/** `short` (≤ 4 words, the board's middle zoom): typed here as is, stored trimmed — so a space between words survives typing. */
export function ShortField({ value, readOnly, onFocus, onChange }: { value: string; readOnly: boolean; onFocus: () => void; onChange: (short: string) => void }) {
  const t = useT();
  const [local, setLocal] = useState(value);
  const shown = local.trim() === value.trim() ? local : value;
  const words = shown.trim().split(/\s+/).filter(Boolean).length;
  return (
    <label className="sb-short-field">
      <span>{t('sermonBlocks.plan.short')}</span>
      <input value={shown} readOnly={readOnly} placeholder={t('sermonBlocks.plan.shortPlaceholder')} onFocus={onFocus}
        onChange={(e) => { setLocal(e.target.value); onChange(e.target.value.trim()); }} />
      {words > 4 && <span className="wk-warn sb-short-warn">{t('sermonBlocks.plan.shortLong')}</span>}
    </label>
  );
}

/* -- the repeat warning ------------------------------------------------------------------------------------------------ */

export function RepeatNote({ repeats, libraryId, numbers }: { repeats: readonly Repeat[]; libraryId: string; numbers?: (r: Repeat) => string }) {
  const t = useT();
  if (repeats.length === 0) return null;
  return (
    <div className="wk-warn sb-repeat" role="note" data-repeat-warning={repeats.length}>
      <p className="sb-repeat-head">{t('sermonBlocks.repeat.head', { count: repeats.length })}</p>
      <ul className="sb-repeat-list">
        {repeats.map((r) => (
          <li key={`${r.delivery.id}:${r.via}`}>
            {t(`sermonBlocks.repeat.why.${r.why}`, {
              date: shortDate(r.date, t.lang), place: r.place || t('sermonBlocks.repeat.noPlace'),
              points: numbers?.(r) ?? r.points.join(', ')
            })}{' '}
            <a className="wk-link" href={sermonPath(libraryId, r.text.id, null, null, r.delivery.id)}>{str(r.text.data, 'title') || t('common.untitled')}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -- under an include point -------------------------------------------------------------------------------------------- */

export function IncludeBox({ point, store, readOnly, update, onChange, repeats }: {
  point: PlanPoint;
  store: LibraryStore;
  readOnly: boolean;
  update: (patch: Partial<PlanPoint>) => void;
  onChange: () => void;
  repeats: readonly Repeat[];
}) {
  const t = useT();
  const block = resolveText(store, point.include);
  if (block === undefined) {
    return (
      <div className="sb-include is-missing" data-include={point.include}>
        <p className="lib-missing">{t('sermonBlocks.plan.missing', { block: point.include ?? '' })}</p>
        {!readOnly && <button type="button" className="wk-link-btn" onClick={onChange}>{t('sermonBlocks.plan.change')}</button>}
      </div>
    );
  }
  const plan = planOf(block.data);
  const skip = point.skip ?? [];
  const order = topOrder(block, point.order ?? []);
  /* the block's points in this sermon's order: each top point with the points below it */
  const branches = order.map((top) => {
    const at = plan.findIndex((p) => p.id === top);
    const out = [plan[at]!];
    for (let j = at + 1; j < plan.length && plan[j]!.depth > 0; j += 1) out.push(plan[j]!);
    return out;
  });
  const numbers = new Map<string, string>();
  branches.forEach((b, i) => { let sub = 0; b.forEach((p, j) => numbers.set(p.id, j === 0 ? `${i + 1}` : `${i + 1}.${(sub += 1)}`)); });
  const toggle = (id: string) => update({ skip: skip.includes(id) ? skip.filter((x) => x !== id) : [...skip, id] });
  const left = plan.filter((p) => skip.includes(p.id)).length;
  return (
    <div className="sb-include" data-include={block.id}>
      <p className="sb-include-head">
        <a className="wk-link sb-include-title" href={blockPath(store.libraryId, block.id)}>{str(block.data, 'title') || t('common.untitled')}</a>
        <span className="sb-meta">{left > 0 ? t('sermonBlocks.plan.takesSome', { taken: plan.length - left, count: plan.length }) : t('sermonBlocks.plan.takesAll', { count: plan.length })}</span>
        {!readOnly && <button type="button" className="wk-link-btn" onClick={onChange}>{t('sermonBlocks.plan.change')}</button>}
      </p>
      <ol className="sb-include-points">
        {branches.flat().map((p, i, all) => {
          const top = p.depth === 0;
          const under = !top && (() => { for (let j = i - 1; j >= 0; j -= 1) if (all[j]!.depth === 0) return skip.includes(all[j]!.id); return false; })();
          const off = skip.includes(p.id) || under;
          const at = order.indexOf(p.id);
          return (
            <li key={p.id} className="sb-include-point" data-depth={Math.min(p.depth, 2)} data-off={off ? '' : undefined} data-block-point={p.id}>
              <label className="sb-take">
                <input type="checkbox" checked={!off} disabled={readOnly || under} onChange={() => toggle(p.id)}
                  aria-label={t(off ? 'sermonBlocks.plan.takeIt' : 'sermonBlocks.plan.leaveIt', { no: numbers.get(p.id) ?? '' })} />
                <span className="sb-no">{numbers.get(p.id)}</span>
                <span className="sb-point-text">{pointLine(p.text, store, 160) || t('sermonBlocks.page.emptyPoint')}</span>
              </label>
              {top && !readOnly && order.length > 1 && (
                <span className="sb-move">
                  <button type="button" className="wk-icon-btn" disabled={at === 0} aria-label={t('sermonBlocks.plan.earlier', { no: numbers.get(p.id) ?? '' })}
                    onClick={() => update({ order: moveInOrder(block, point.order ?? [], p.id, -1) })}>↑</button>
                  <button type="button" className="wk-icon-btn" disabled={at === order.length - 1} aria-label={t('sermonBlocks.plan.later', { no: numbers.get(p.id) ?? '' })}
                    onClick={() => update({ order: moveInOrder(block, point.order ?? [], p.id, 1) })}>↓</button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <RepeatNote repeats={repeats} libraryId={store.libraryId} numbers={(r) => r.points.map((id) => numbers.get(id.split('/')[0]!) ?? id).join(', ')} />
    </div>
  );
}

/* -- „use a block" ------------------------------------------------------------------------------------------------------- */

const has = (words: string, q: string): boolean => words.toLowerCase().includes(q);

export function BlockPicker({ store, text, plan, after, onPick, onClose }: {
  store: LibraryStore;
  /** The text being written (its id: no cycle through it). */
  text: LibEntry;
  plan: readonly PlanPoint[];
  /** Where the include would go (for the cycle test), -1: at the end. */
  after: number;
  onPick: (block: LibEntry) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const revision = store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blocks = useMemo(() => store.all().filter((e) => isBlock(e) && e.id !== text.id), [store, revision, text.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const counts = useMemo(() => usedIn(store), [store, revision]);
  const q = query.trim().toLowerCase();
  const about = (e: LibEntry): string => ids(e.data, 'about').map((id) => { const x = store.get(id); return x === undefined ? id : store.title(x); }).join(' ');
  const found = blocks
    .filter((e) => q === '' || has(str(e.data, 'title'), q) || has(str(e.data, 'summary'), q) || tagsOf(e.data, 'topics').some((w) => has(w, q)) || has(about(e), q))
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || str(a.data, 'title').localeCompare(str(b.data, 'title')));
  return (
    <div className="sb-picker" role="dialog" aria-label={t('sermonBlocks.picker.title')} data-block-picker="">
      <div className="sb-picker-head">
        <input className="sb-picker-search" type="search" value={query} autoFocus placeholder={t('sermonBlocks.picker.search')} aria-label={t('sermonBlocks.picker.search')}
          onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="wk-icon-btn" aria-label={t('sermonBlocks.picker.close')} onClick={onClose}>×</button>
      </div>
      {blocks.length === 0 ? <p className="wk-empty">{t('sermonBlocks.picker.none')}</p> : found.length === 0 ? <p className="wk-empty">{t('sermonBlocks.picker.nothing')}</p> : (
        <ul className="sb-picker-list">
          {found.slice(0, 40).map((b) => {
            const cycle = cycleWith(text.id, insertInclude(plan, after, b.id, '~new'), store) !== null;
            const topics = tagsOf(b.data, 'topics');
            return (
              <li key={b.id}>
                <button type="button" className="sb-picker-item" disabled={cycle} onClick={() => onPick(b)} data-pick-block={b.id}>
                  <span className="sb-picker-name">{str(b.data, 'title') || t('common.untitled')}</span>
                  <span className="sb-meta">
                    {cycle ? t('sermonBlocks.picker.cycle') : [t('sermonBlocks.picker.points', { count: planOf(b.data).length }), t('sermonBlocks.page.usedIn', { count: counts.get(b.id) ?? 0 }), ...topics].join(' · ')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* -- „make a block from this" ------------------------------------------------------------------------------------------- */

export function MakeBlockPanel({ count, first, problem, busy, onMake, onClose }: {
  /** How many points (with the ones below them) would move. */
  count: number;
  first: string;
  /** `unsaved`: the text was never saved yet. */
  problem: MakeBlockError | 'unsaved' | null;
  busy: boolean;
  onMake: (title: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(first.slice(0, 120));
  return (
    <div className="sb-make" role="dialog" aria-label={t('sermonBlocks.make.title')} data-make-block="">
      <p className="sb-make-head">
        <strong>{t('sermonBlocks.make.title')}</strong>
        <button type="button" className="wk-icon-btn" aria-label={t('sermonBlocks.picker.close')} onClick={onClose}>×</button>
      </p>
      {problem !== null ? <p className="wk-warn">{t(`sermonBlocks.make.${problem}`)}</p> : (
        <>
          <p className="sb-meta">{t('sermonBlocks.make.lead', { count })}</p>
          <label className="wk-field">
            <span>{t('sermonBlocks.make.name')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy || title.trim() === ''} onClick={() => onMake(title)}>{busy ? t('sermonBlocks.make.making') : t('sermonBlocks.make.do')}</button>
          </div>
        </>
      )}
    </div>
  );
}
