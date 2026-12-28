/** The passages of a sermon on one line, as long as they last (2026-12-28): a tap goes there; what is pointed at on the board lights up. */

import { useT } from '../../../core/i18n';
import { rangeText } from './things';
import type { Range, SaidPassage } from '../../../scriptorium/sermons/passages/passages';

export function WalkLine({ passages, length, at, current, lit, words, onGo }: {
  passages: readonly SaidPassage[];
  length: number;
  /** Seconds; `null`: nothing is running. */
  at: number | null;
  current: string | null;
  lit: readonly Range[];
  words: (p: SaidPassage) => string;
  onGo: (p: SaidPassage) => void;
}) {
  const t = useT();
  const whole = Number.isFinite(length) && length > 0 ? length : Math.max(1, ...passages.map((p) => p.to));
  const pc = (s: number): string => `${Math.min(100, Math.max(0, (s / whole) * 100)).toFixed(3)}%`;
  /** Where on the line a stretch of the recording lies. */
  const spot = (r: Range) => ({ left: pc(r.from), width: `${Math.max(0.4, ((r.to - r.from) / whole) * 100).toFixed(3)}%` });
  const now = { left: pc(at ?? 0) };
  return (
    <div className="bd-line" role="group" aria-label={t('boards.walk.line')}>
      {passages.map((p) => (
        <button key={p.id} type="button" className={`bd-line-piece${p.id === current ? ' is-now' : ''}`} style={spot(p)} onClick={() => onGo(p)} aria-current={p.id === current ? 'step' : undefined}
          aria-label={`${rangeText(p)} ${words(p)}`} title={`${rangeText(p)} ${words(p)}`} data-walk-piece={p.id} />
      ))}
      {lit.map((r) => <i key={r.from} className="bd-line-lit" style={spot(r)} />)}
      {at !== null && <i className="bd-line-at" style={now} />}
    </div>
  );
}
