/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — A LESSON ON PAPER, in two kinds: FOR THE TEACHER (every step with the right answers and all
 * notes) and FOR THE PUPILS (what the class sees: the slides, the questions with room to answer — no note, no mark at a right answer).
 * Both have the same numbers and the same letters. A step left out is on neither.
 */

import type { ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { TexText } from '../../../ui/tex/Tex';
import type { Card } from '../../cardBasics';
import { answerText, CardPrompt } from '../../CardFace';
import { EntityView, episodeScoped, type FlowContent } from '../../FlowPlayer';
import type { CogitaLibrary } from '../../store';
import { mediaDocOf, readStepMedia, shownSlideOf } from '../../story/storyCore';
import { MediaImage } from '../../media/MediaImage';
import { Markup, useCtx } from '../../ui';
import { sourceName } from '../desk/DeskNotes';
import type { DeskRow, DeskStep } from '../desk/deskModel';
import { isFlowPart } from '../lessonTally';
import { notesOfLesson, type TeacherNotes } from '../teacherNotes';
import { pickOf } from '../together';
import type { Prep } from './prepModel';
import './prepare.css';

export type SheetFor = 'teacher' | 'pupils';

/** The options in an order drawn from the question itself: the same on both sheets and on every device, and the first is not the right one by habit. */
export function sheetOrder(card: Pick<Card, 'key'>, n: number): number[] {
  const rest = Array.from({ length: n }, (_x, i) => i);
  const out: number[] = [];
  while (rest.length > 0) out.push(...rest.splice(pickOf(`${card.key}:${out.length}`, rest.length), 1));
  return out;
}

export function LessonSheet({ of, title, whom, prep, rows, content, notesAt, onBack }: {
  of: SheetFor; title: string; whom: string; prep: Prep; rows: readonly DeskRow[]; content: FlowContent;
  notesAt: (flow: string, step: string) => TeacherNotes | null; onBack: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const forTeacher = of === 'teacher';
  const left = new Set(prep.skipped);
  const whole = !forTeacher ? [] : prep.parts.flatMap((p) => { const n = isFlowPart(p) ? notesOfLesson(lib.docs('flow').find((d) => d.id === p.flow)?.data) : null; return n === null ? [] : [n]; });
  let count = 0;
  return (
    <div className="cg cg-sheet-page">
      <div className="wk-actions cg-sheet-tools">
        <button type="button" className="wk-btn wk-btn-line" onClick={onBack} data-sheet-back="">{t('cogitaLessons.sheet.back')}</button>
        <button type="button" className="wk-btn" onClick={() => window.print()} data-sheet-print="">{t('cogitaLessons.sheet.print')}</button>
      </div>
      {/* Paper is light, whatever the app is (`ui/schemes.css`: the colours hold for this element). */}
      <article className="cg-sheet" data-sheet={of} data-scheme="sand" data-mode="light">
        <header>
          <p className="cg-sheet-kind">{forTeacher ? t('cogitaLessons.sheet.forTeacher') : t('cogitaLessons.sheet.name')}{forTeacher && whom !== '' && <> · {whom}</>}</p>
          <h1><TexText text={title} /></h1>
          {whole.map((n, i) => <Notes key={i} notes={n} lib={lib} title={t('cogitaDesk.notes.whole')} />)}
        </header>
        {rows.map((r): ReactNode => {
          if (r.row === 'part') return <h2 key={r.key}><TexText text={r.name} /></h2>;
          if (r.row === 'branch') return r.count === 0 ? null : <h3 key={r.key} className="cg-sheet-way"><Icon name="next" /><TexText text={r.name} /></h3>;
          if (left.has(r.key)) return null;
          count += 1;
          return <Step key={r.key} n={count} row={r} content={episodeScoped(content, lib, r.flow)} notes={forTeacher ? notesAt(r.flow, r.step) : null} forTeacher={forTeacher} />;
        })}
      </article>
    </div>
  );
}

const textOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function Step({ n, row, content, notes, forTeacher }: { n: number; row: DeskStep; content: FlowContent; notes: TeacherNotes | null; forTeacher: boolean }) {
  const t = useT();
  const { lib } = useCtx();
  const node = content.flow(row.flow)?.graph.nodes.find((x) => x.id === row.step);
  const card = node?.type === 'question' ? content.card(textOf(node.config.of) || textOf(node.config.card)) : null;
  const slide = node === undefined ? null : shownSlideOf(node);
  const image = node === undefined ? null : mediaDocOf(lib, readStepMedia(node.config, slide === null ? null : lib.entity(slide)?.data ?? null).image);
  return (
    <section className="cg-sheet-step" data-sheet-step={row.key}>
      <h3><span className="cg-sheet-n">{n}</span> {card === null ? <TexText text={row.name} /> : t(`cogitaDesk.desk.kind.${row.kind === 'vote' ? 'vote' : 'question'}`)}</h3>
      {image?.file !== undefined && <MediaImage media={image} alt="" className="cg-sheet-image" />}
      {slide !== null && <div className="cg-sheet-slide"><EntityView entity={content.entity(slide)} /></div>}
      {card !== null && <Question card={card} forTeacher={forTeacher} />}
      {notes !== null && <Notes notes={notes} lib={lib} title={t('cogitaDesk.notes.say')} />}
    </section>
  );
}

function Question({ card, forTeacher }: { card: Card; forTeacher: boolean }) {
  const t = useT();
  const a = card.answer;
  const right = (i: number): boolean => (a.form === 'one' ? a.correct === i : a.form === 'many' && a.correct.includes(i));
  return (
    <>
      <CardPrompt parts={card.prompt} />
      {a.form === 'one' || a.form === 'many' ? (
        <ol className="cg-sheet-options" type="A">
          {sheetOrder(card, a.options.length).map((i) => <li key={i}><TexText text={a.options[i]!} />{forTeacher && right(i) && <span className="cg-sheet-right" role="img" aria-label={t('cogitaLessons.sheet.right')}> ✓</span>}</li>)}
        </ol>
      ) : a.form === 'truefalse' ? <p>{t('cogitaViewsStats.sess.true')} · {t('cogitaViewsStats.sess.false')}</p>
        : !forTeacher && <div className="cg-sheet-lines"><span /><span /></div>}
      {forTeacher && <p className="cg-sheet-answer">{t('cogitaLesson.host.correctIs')} <TexText text={answerText(card)} /></p>}
    </>
  );
}

/** All notes open: paper has nothing to unfold. */
function Notes({ notes, lib, title }: { notes: TeacherNotes; lib: CogitaLibrary; title: string }) {
  const t = useT();
  return (
    <aside className="cg-sheet-notes" data-sheet-notes="">
      <h4>{title}</h4>
      {notes.say !== '' && <Markup text={notes.say} lib={lib} />}
      {notes.expect.length > 0 && <><h4>{t('cogitaDesk.notes.expect')}</h4><ul>{notes.expect.map((x, i) => <li key={i}><Markup text={x} lib={lib} /></li>)}</ul></>}
      {notes.misconceptions.length > 0 && <><h4>{t('cogitaDesk.notes.mistakes')}</h4><ul>{notes.misconceptions.map((m, i) => <li key={i}><strong><TexText text={m.when} /></strong><Markup text={m.meet} lib={lib} /></li>)}</ul></>}
      {notes.background !== '' && <><h4>{t('cogitaDesk.notes.background')}</h4><Markup text={notes.background} lib={lib} /></>}
      {notes.sources.length > 0 && <><h4>{t('cogitaDesk.notes.sources')}</h4><ul>{notes.sources.map((s, i) => <li key={i}><TexText text={sourceName(lib, s)} /></li>)}</ul></>}
    </aside>
  );
}
