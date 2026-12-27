/**
 * 2026-12-27 — THE TEXT AS A PAGE (documentation/LITURGY.md, „Together"): the leader's page, on which a tap marks a line, and the page of everybody who
 * follows. It draws a `ShowDoc` with the lines of the Liturgia page (`liturgy.css`) and knows the place; who scrolls away stays there.
 */
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { headingOf } from './source';
import type { Place, ShowDoc, ShowLine, ShowStep } from './steps';
import '../liturgy.css';
import './together.css';

export function DocView({ doc, place, mark, onLine, explain = false }: { doc: ShowDoc; place: Place | null; mark: boolean; onLine?: (p: Place) => void; explain?: boolean }) {
  const t = useT();
  const box = useRef<HTMLDivElement | null>(null);
  const [away, setAway] = useState(false);
  const at = place === null ? '' : `${place.part}.${place.step}.${place.line}`;
  const go = () => box.current?.querySelector('[data-here]')?.scrollIntoView({ block: 'center' });
  useEffect(() => {
    if (onLine !== undefined) return undefined;
    /* Only the reader's own movement counts as leaving: a finger, a wheel, a key — not what the app scrolls. */
    const left = () => setAway(true);
    const key = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !(e.target instanceof HTMLButtonElement)) left(); };
    window.addEventListener('wheel', left, { passive: true }); window.addEventListener('touchmove', left, { passive: true }); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('wheel', left); window.removeEventListener('touchmove', left); window.removeEventListener('keydown', key); };
  }, [onLine]);
  useEffect(() => {
    if (away || at === '') return;
    const here = box.current?.querySelector('[data-here]')?.getBoundingClientRect();
    /* The leader's page moves only when the place would leave the window. */
    if (onLine !== undefined && here !== undefined && here.top > 140 && here.bottom < window.innerHeight - 90) return;
    go();
  }, [at, away, doc, onLine]);
  return (
    <div ref={box} className={`lit-doc${onLine === undefined ? '' : ' is-led'}`} lang={doc.language} data-together-doc="">
      {doc.parts.map((p, i) => {
        const roles = p.steps.some((s) => s.lines.some((l) => l.role !== undefined));
        return (
          <section key={i} className="lit-slot">
            <h3>{p.number !== undefined && <span className="lit-doc-number">{p.number}</span>}{headingOf(p, t)}</h3>
            {explain && p.explanation !== undefined && <p className="lit-doc-explain">{p.explanation}</p>}
            <div className={roles ? 'lit-lines has-roles' : 'lit-lines'}>
              {p.steps.map((s, k) => <StepLines key={k} step={s} here={place?.part === i && place.step === k ? place.line : null} mark={mark} explain={explain} onLine={onLine === undefined ? undefined : (line) => onLine({ part: i, step: k, line })} />)}
            </div>
          </section>
        );
      })}
      {away && place !== null && <button type="button" className="wk-btn lit-doc-back" data-together-back="" onClick={() => setAway(false)}>{t('liturgy.together.back')}</button>}
    </div>
  );
}

function StepLines({ step, here, mark, explain, onLine }: { step: ShowStep; here: number | null; mark: boolean; explain: boolean; onLine?: (line: number) => void }) {
  const t = useT();
  const label = step.refrain ? step.label ?? t('liturgy.show.refrain') : step.antiphon ? t('liturgy.view.ant') : step.label;
  /* A paragraph of a reading is one block; its sentences are the lines one can mark. */
  const rows: { line: number; pieces: { n: number; l: ShowLine }[] }[] = [];
  step.lines.forEach((l, n) => { if (l.flow && rows.length > 0) rows[rows.length - 1].pieces.push({ n, l }); else rows.push({ line: n, pieces: [{ n, l }] }); });
  return (
    <>
      {step.notes?.map((n, i) => <p key={`n${i}`} className="lit-note is-heading">{n}</p>)}
      {rows.map((row, r) => (
        <p key={r} className={`lit-line${r === 0 ? ' is-stanza' : ''}${row.pieces[0].l.second ? ' is-second' : ''}${step.refrain ? ' is-refrain' : ''}${here !== null ? ' is-here' : ''}`}>
          {row.pieces[0].l.role !== undefined && <span className="lit-role">{t(`liturgy.${explain ? 'rolesFull' : 'roles'}.${row.pieces[0].l.role}`)} </span>}
          <span className="lit-words">
            {r === 0 && label !== undefined && <span className={step.refrain || step.antiphon ? 'lit-ant-label' : 'lit-verse'}>{label} </span>}
            {row.pieces.map(({ n, l }) => {
              const on = here !== null && here === n, words = l.segs.map((s, k) => <span key={k} className={s.style === undefined ? undefined : `is-${s.style}`}>{k > 0 ? ' ' : ''}{s.cross && <span className="lit-cross" aria-label={t('liturgy.view.cross')}>{'✠ '}</span>}{s.text}{s.mark !== undefined && <span className="lit-mark">{'\u00a0'}{s.mark}</span>}</span>);
              const more = { className: `lit-doc-line${on && mark ? ' is-marked' : ''}`, 'data-here': on ? '' : undefined, 'data-line': n };
              return onLine === undefined ? <span key={n} {...more}>{words} </span>
                : <span key={n} {...more} role="button" tabIndex={0} aria-pressed={on && mark} onClick={() => onLine(n)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onLine(n); } }}>{words} </span>;
            })}
          </span>
        </p>
      ))}
    </>
  );
}
