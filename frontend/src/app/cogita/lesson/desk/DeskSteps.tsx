/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F3) — ALL STEPS OF THE LESSON (`deskModel.ts` says which, and their state): ✓ done, ● now,
 * ○ still to come, – left out. A tap goes there; the small button on the right leaves a step out or takes it back in. The ways of a
 * choice stand under it: the one the class took is open, the others open with a tap.
 */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { TexText } from '../../../ui/tex/Tex';
import { shownRows, type DeskBranch, type DeskRow, type DeskState, type DeskStep } from './deskModel';
import './desk.css';

const SIGN: Readonly<Record<DeskState, string>> = { done: '✓', now: '●', next: '○', left: '–' };

export function DeskSteps({ rows, aside = null, onGo, onLeave }: {
  rows: readonly DeskRow[];
  /** The step whose help the class is in (`asideOf`). */
  aside?: string | null;
  /** `null`: the list is only read (the lesson does not run). */
  onGo: ((step: DeskStep) => void) | null;
  onLeave: ((key: string, out: boolean) => void) | null;
}) {
  const t = useT();
  /** What was opened or closed by hand; else the way the class took is open. */
  const [ways, setWays] = useState<ReadonlyMap<string, boolean>>(new Map());
  const isOpen = (b: DeskBranch): boolean => ways.get(b.key) ?? b.taken;
  return (
    <ol className="cg-desk-steps" data-desk-steps="">
      {shownRows(rows, isOpen).map((r) => {
        if (r.row === 'part') return <li key={r.key} className="cg-desk-part"><TexText text={r.name} /></li>;
        const depth = Math.min(4, r.depth);
        if (r.row === 'branch') {
          const open = isOpen(r);
          return (
            <li key={r.key} className="cg-desk-way" data-desk-depth={depth} data-desk-way={r.key} data-desk-taken={r.taken ? '1' : '0'}>
              <button type="button" aria-expanded={open} disabled={r.count === 0} aria-label={t(open ? 'cogitaDesk.desk.closeWay' : 'cogitaDesk.desk.openWay', { name: r.name })}
                onClick={() => setWays((m) => new Map(m).set(r.key, !open))}>
                {r.count > 0 && <Icon name={open ? 'chevron' : 'next'} />}<span className="cg-desk-name"><TexText text={r.name} /></span>
              </button>
            </li>
          );
        }
        const word = r.kind === 'slide' || r.kind === 'other' ? null : t(`cogitaDesk.desk.kind.${r.kind}`);
        const left = r.state === 'left';
        return (
          <li key={r.key} className={`cg-desk-step is-${r.state}`} data-desk-depth={depth} data-desk-step={r.key} data-desk-state={r.state}>
            <button type="button" className="cg-desk-go" disabled={onGo === null} aria-current={r.state === 'now' ? 'step' : undefined} onClick={() => onGo?.(r)}>
              <span className="cg-desk-sign" role="img" aria-label={t(`cogitaDesk.desk.state.${r.state}`)}>{SIGN[r.state]}</span>
              <span className="cg-desk-name">{word !== null && <span className="cg-desk-kind">{word}{r.name === word ? '' : ' · '}</span>}{r.name !== word && <TexText text={r.name} />}
                {left && <> <span className="cg-muted">{t('cogitaDesk.desk.leftOut')}</span></>}
                {aside === r.key && <span className="cg-muted cg-desk-aside">{t('cogitaDesk.desk.help')}</span>}</span>
            </button>
            {onLeave !== null && r.canLeave && (r.state === 'next' || left) && (
              <button type="button" className="cg-desk-leave" aria-pressed={left} aria-label={t(left ? 'cogitaDesk.desk.putBack' : 'cogitaDesk.desk.leaveOut', { name: r.name })}
                title={t(left ? 'cogitaDesk.desk.putBack' : 'cogitaDesk.desk.leaveOut', { name: r.name })} onClick={() => onLeave(r.key, !left)}><Icon name={left ? 'plus' : 'x'} /></button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
