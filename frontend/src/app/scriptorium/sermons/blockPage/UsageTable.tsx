/**
 * THE USAGE TABLE OF A BUILDING BLOCK (2026-12-23) — rows: each text that includes the block (what its plan takes, in which
 * order), then that text's deliveries; columns: the block's points. A delivery's cell is said / short / skipped / open / left
 * out, with its minute; a cell with a stretch plays exactly it. On a phone the table scrolls sideways in its own frame, the
 * row heads stay.
 */

import { fmtDate, useT, type Lang } from '../../../core/i18n';
import type { Lookup, LibEntry } from '../../../library/libraryKinds';
import { str } from '../../../library/libraryKinds';
import { COVERAGE_SIGN, pointLine, timeText } from '../../sermon';
import { audienceLabel } from '../sermonModel';
import type { BlockColumn, BlockUsage, BlockUse, DeliveryRow, UsageCell } from '../blockUsage';
import { usePlayerNow } from '../playerBus';

/** Outline numbers of the block's points (1, 1.1, 2 …) from their depths. */
export function outlineNumbers(columns: readonly BlockColumn[]): Map<string, string> {
  const out = new Map<string, string>();
  const at = [0, 0, 0];
  for (const c of columns) {
    at[c.depth] = (at[c.depth] ?? 0) + 1;
    for (let d = c.depth + 1; d < at.length; d += 1) at[d] = 0;
    out.set(c.id, at.slice(0, c.depth + 1).map((n) => (n === 0 ? 1 : n)).join('.'));
  }
  return out;
}

export function shortDate(iso: string, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m === null ? iso : fmtDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), { day: 'numeric', month: 'short', year: 'numeric' }, lang);
}

const SIGN: Readonly<Record<UsageCell['state'], string>> = { said: COVERAGE_SIGN.said!, short: COVERAGE_SIGN.short!, skipped: COVERAGE_SIGN.skipped!, open: '·', left: '—' };

function DeliveryCell({ cell, row, no, onPlay }: { cell: UsageCell; row: DeliveryRow; no: string; onPlay: (delivery: string, path: string, from: number, to: number | null) => void }) {
  const t = useT();
  const now = usePlayerNow();
  const s = cell.stretch;
  const here = s !== null && now.delivery === row.delivery.id && now.seconds >= s.from - 0.25 && (s.to === null || now.seconds < s.to);
  const label = t(`sermonBlocks.table.cell.${cell.state}`, { no, at: cell.at });
  const inner = <><span className="sb-sign" aria-hidden="true">{SIGN[cell.state]}</span>{cell.at !== '' && cell.state !== 'skipped' && <span className="sb-at">{cell.at}</span>}</>;
  return (
    <td className="sb-cell" data-state={cell.state} data-cell={cell.path} data-here={here ? '' : undefined}>
      {s === null
        ? <span className="sb-cell-in" title={label}>{inner}</span>
        : <button type="button" className="sb-cell-in sb-play" title={t('sermonBlocks.table.play', { what: label })} aria-label={t('sermonBlocks.table.play', { what: label })} aria-pressed={here}
          onClick={() => onPlay(row.delivery.id, cell.path, s.from, s.to)}>{inner}</button>}
    </td>
  );
}

function useMeta(use: BlockUse): string {
  const t = useT();
  const parts: string[] = [];
  if (use.leftOut) parts.push(t('sermonBlocks.table.wholeLeftOut'));
  const left = use.plan.filter((c) => !c.taken).length;
  if (!use.leftOut && left > 0) parts.push(t('sermonBlocks.table.leavesOut', { count: left }));
  const taken = use.plan.filter((c) => c.taken);
  if (taken.some((c, i) => c.place !== i + 1)) parts.push(t('sermonBlocks.table.ownOrder'));
  if (use.through !== null) parts.push(t('sermonBlocks.table.through', { block: use.through.title || t('common.untitled') }));
  return parts.join(' · ');
}

function UseRows({ use, numbers, link, onPlay }: {
  use: BlockUse;
  numbers: ReadonlyMap<string, string>;
  link: (text: LibEntry, point?: string | null, delivery?: string | null) => string;
  onPlay: (delivery: string, path: string, from: number, to: number | null) => void;
}) {
  const t = useT();
  const meta = useMeta(use);
  const taken = use.plan.filter((c) => c.taken);
  return (
    <>
      <tr className="sb-use-row" data-use={`${use.text.id}:${use.via}`}>
        <th scope="row" className="sb-rowhead">
          <a className="wk-link sb-use-title" href={link(use.text, use.via)}>{str(use.text.data, 'title') || t('common.untitled')}</a>
          {meta !== '' && <span className="sb-meta">{meta}</span>}
        </th>
        {use.plan.map((c) => {
          const natural = taken.indexOf(c) + 1;
          const moved = c.taken && c.place !== natural;
          const no = numbers.get(c.column) ?? '';
          return (
            <td key={c.column} className="sb-cell" data-state={c.taken ? 'taken' : 'left'} data-cell={c.path}>
              <span className="sb-cell-in" title={c.taken ? (moved ? t('sermonBlocks.table.takenAt', { no, place: c.place ?? 0 }) : t('sermonBlocks.table.taken', { no })) : t('sermonBlocks.table.left', { no })}>
                {c.taken ? (moved ? <span className="sb-place">{c.place}</span> : <span className="sb-sign" aria-hidden="true">✓</span>) : <span className="sb-sign" aria-hidden="true">—</span>}
              </span>
            </td>
          );
        })}
      </tr>
      {use.deliveries.map((d) => {
        const who = [d.place, ...d.audience.map(audienceLabel)].filter((x) => x !== '').join(' · ');
        return (
          <tr key={d.delivery.id} className="sb-delivery-row" data-delivery={d.delivery.id}>
            <th scope="row" className="sb-rowhead">
              <span className="sb-delivery-head">
                <a className="wk-link" href={link(use.text, use.via, d.delivery.id)}>{d.date === '' ? t('sermonBlocks.table.noDate') : shortDate(d.date, t.lang)}</a>
                {d.whole !== null && (
                  <button type="button" className="wk-icon-btn sb-whole" title={t('sermonBlocks.table.playWhole')} aria-label={t('sermonBlocks.table.playWhole')}
                    onClick={() => onPlay(d.delivery.id, use.via, d.whole!.from, d.whole!.to)}>▶</button>
                )}
              </span>
              {who !== '' && <span className="sb-meta">{who}</span>}
            </th>
            {d.cells.map((c) => <DeliveryCell key={c.column} cell={c} row={d} no={numbers.get(c.column) ?? ''} onPlay={onPlay} />)}
          </tr>
        );
      })}
    </>
  );
}

export function UsageTable({ usage, uses, numbers, look, link, onPlay }: {
  usage: BlockUsage;
  uses: readonly BlockUse[];
  numbers: ReadonlyMap<string, string>;
  look: Lookup;
  link: (text: LibEntry, point?: string | null, delivery?: string | null) => string;
  onPlay: (delivery: string, path: string, from: number, to: number | null) => void;
}) {
  const t = useT();
  return (
    <div className="sb-scroll" data-usage-table="">
      <table className="sb-table">
        <caption className="sb-caption">{t('sermonBlocks.table.caption')}</caption>
        <thead>
          <tr>
            <th scope="col" className="sb-rowhead">{t('sermonBlocks.table.rows')}</th>
            {usage.columns.map((c) => (
              <th key={c.id} scope="col" className="sb-colhead" title={pointLine(c.text, look, 200)}>
                <span className="sb-no">{numbers.get(c.id)}</span>
                {c.short !== '' && <span className="sb-short">{c.short}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {uses.map((u) => <UseRows key={`${u.text.id}:${u.via}`} use={u} numbers={numbers} link={link} onPlay={onPlay} />)}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sb-rowhead">{t('sermonBlocks.table.saidRow')}</th>
            {usage.columns.map((c) => <td key={c.id} className="sb-cell sb-count">{usage.saidTimes.get(c.id) ?? 0}×</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
