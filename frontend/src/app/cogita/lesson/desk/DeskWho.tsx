/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — WHERE EACH PUPIL IS while the class works on its own: one quiet line per pupil — the name
 * (as the teacher sees it everywhere), the step, how far; not begun first, then who is furthest back, the finished ones last. Folded it says
 * only how many. A tap on the name of a step shows this step, so the teacher sees what the pupil is looking at; from there it can be shown
 * at the front; below it stands what is still open. No answer is seen here: none was sent (`follow/pupilWhere.ts`).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import { answerText } from '../../CardFace';
import { EntityView, type FlowContent } from '../../FlowPlayer';
import type { Flow } from '../../flow';
import type { OwnThing } from '../../follow/followModel';
import { lastHeard, ownCounts, ownRows, type OwnRow } from '../../follow/pupilWhere';
import { publicEntity } from '../../publish';
import { shownSlideOf } from '../../story/storyCore';
import type { Opened, RoomPulse } from '../../sessionEvents';
import { useCtx } from '../../ui';
import type { OwnSteps } from './ownThings';
import './desk.css';

export function DeskWho({ opened, pulse, thing, steps, content, onFront }: {
  opened: readonly Opened[];
  /** The room: who was heard when (`null`: this session has none — nobody counts as away). */
  pulse: RoomPulse | null;
  thing: OwnThing;
  steps: OwnSteps;
  /** The questions of the story, for a step that asks one. */
  content: FlowContent | null;
  /** Show this step on the big screen; `null`: the lesson does not contain it. */
  onFront: ((step: string) => void) | null;
}) {
  const t = useT();
  const [, setTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setTick((n) => n + 1), 5000); return () => window.clearInterval(id); }, []);
  /* The room names only who was there in the last half minute: when somebody was heard last is kept here. */
  const room = pulse?.pulse ?? null;
  const clock = room === null ? Date.now() : room.now + (Date.now() - pulse!.at);
  const heard = useRef<ReadonlyMap<string, number>>(new Map());
  heard.current = lastHeard(opened, room?.present ?? null, clock, heard.current);
  const rows = ownRows(opened, thing, room === null ? null : heard.current, clock);
  const counts = ownCounts(rows);
  const [open, setOpen] = useState<{ readonly who: string; readonly step: string } | null>(null);
  /* While a step is looked at, no line runs away from under the finger. */
  const still = useRef<readonly string[]>([]);
  const shown = useMemo(() => {
    if (open === null) return rows;
    const at = new Map(still.current.map((who, i) => [who, i] as const));
    return [...rows].sort((a, b) => (at.get(a.participant) ?? Infinity) - (at.get(b.participant) ?? Infinity));
  }, [rows, open]);
  still.current = shown.map((r) => r.participant);

  return (
    <details className="cg-who" open data-desk-own-list="" data-own-done={counts.done} data-own-here={counts.here} data-own-none={counts.none} data-own-away={counts.away}>
      <summary><strong>{t('cogitaFollow.desk.counts', { done: counts.done, here: counts.here, none: counts.none })}</strong></summary>
      {rows.length === 0 ? <p className="cg-muted">{t('cogitaFollow.desk.nobody')}</p> : (
        <ul>
          {shown.map((r) => {
            const on = open?.who === r.participant && r.step !== '';
            return (
              <li key={r.participant} className={`is-${r.group}${r.away ? ' is-away' : ''}`} data-own-row={r.participant} data-own-group={r.group} data-own-step={r.step}>
                <span className="cg-who-sign" aria-hidden="true">{r.group === 'done' ? '✓' : r.group === 'here' ? '●' : '○'}</span>
                <span className="cg-who-name">{r.name}</span>
                <span className="cg-who-far">{farOf(r, t)}{r.away && r.group !== 'done' && <> · {t('cogitaFollow.desk.away')}</>}</span>
                {r.group === 'here' && r.step !== '' && steps.nameOf(r.step) !== '' && (
                  <button type="button" className="cg-who-step" aria-expanded={on} title={t(on ? 'cogitaFollow.desk.hideStep' : 'cogitaFollow.desk.showStep', { name: steps.nameOf(r.step) })}
                    onClick={() => setOpen(on ? null : { who: r.participant, step: r.step })} data-own-show={r.step}>
                    <span className="cg-desk-name"><TexText text={steps.nameOf(r.step)} /></span>
                  </button>
                )}
                {on && <StepLook step={r.step} flow={steps.flow} content={content} onFront={onFront === null ? null : () => onFront(r.step)} />}
                {on && <StillOpen left={r.left} nameOf={steps.nameOf} />}
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}

/** What is still missing, by name; many: the first ones and how many more. */
const OPEN_MOST = 8;
function StillOpen({ left, nameOf }: { left: readonly string[]; nameOf: (step: string) => string }) {
  const t = useT();
  const names = left.map(nameOf).filter((n) => n !== '');
  if (names.length === 0) return null;
  const more = names.length - OPEN_MOST;
  return <p className="cg-who-left" data-own-left={names.length}><TexText text={t('cogitaFollow.desk.left', { names: [...names.slice(0, OPEN_MOST), ...(more > 0 ? [`+${more}`] : [])].join(' · ') })} /></p>;
}

const farOf = (r: OwnRow, t: ReturnType<typeof useT>): string =>
  (r.group === 'done' ? t('cogitaFollow.desk.finished') : r.group === 'none' ? t('cogitaFollow.desk.notBegun') : r.total > 0 ? t('cogitaFollow.desk.ofSteps', { done: r.done, total: r.total }) : t('cogitaFollow.desk.step'));

/** What the pupil has before them: the slide, or the question with its right answer. A laboratory: only its task by name. */
function StepLook({ step, flow, content, onFront }: { step: string; flow: Flow | null; content: FlowContent | null; onFront: (() => void) | null }) {
  const t = useT();
  const { lib } = useCtx();
  const node = flow?.graph.nodes.find((n) => n.id === step);
  if (node === undefined) return null;
  const ref = node.type === 'question' ? [node.config.of, node.config.card].find((x): x is string => typeof x === 'string' && x !== '') : undefined;
  const card = ref === undefined ? null : content?.card(ref) ?? null;
  const slide = shownSlideOf(node);
  const id = slide === null ? null : slide.startsWith('@') ? lib.byImportRef(slide.slice(1), 'entity')?.id ?? null : slide;
  const entity = id === null ? undefined : lib.entity(id);
  return (
    <div className="cg-who-look" data-own-look={step}>
      {card !== null && <><p><TexText text={card.prompt.map((p) => p.text).join(' ')} /></p><p>{t('cogitaFollow.desk.answer')} <strong><TexText text={answerText(card)} /></strong></p></>}
      {card === null && entity !== undefined && <EntityView entity={publicEntity(lib, entity)} />}
      {onFront !== null && <button type="button" className="wk-btn wk-btn-line" onClick={onFront} data-own-to-front={step}>{t('cogitaFollow.desk.toFront')}</button>}
    </div>
  );
}
