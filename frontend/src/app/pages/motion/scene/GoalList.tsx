/**
 * 2026-12-21 (A4) — THE GOAL AS A CHECKLIST beside a running scene: one line per clause of the task's goal (its top-level `&&`, or
 * the author's list with labels, `goal.ts`), each marked ✓, ✗ or „measuring…" while a word that looks back over time (`period`,
 * `high`, `above` …) has not seen enough of the run yet. The marks are a preview: the answer is graded as before, by a fresh run
 * when it is submitted (`sceneTask.ts`).
 *
 * 2026-12-22 (order §7.3–§7.4) — WITH `lines` (a goal with levels and points, `bench/verdict.ts`) it shows what the bench judged: a
 * line that is measured ticks by itself (`now`), a judgement of a text shows the last Check (`checked`) and goes grey when the bench
 * changed since; levels (bonus, must not happen), points, and the score „7 of 8 · +1" (bonus never in the denominator).
 */

import { useEffect, useMemo, useRef, type ReactElement } from 'react';

import { useT } from '../../../core/i18n';
import { toNum, truth, type Expr } from '../expr';
import type { Program } from '../liveRun';
import type { GoalLine, Verdict } from '../bench/benchTypes';
import { scoreText, shownLines, type Judgement } from '../bench/verdict';
import { clauseOf, looksBack, needsWhole, type Clause, type GoalPart, type Measured } from './goal';
import './goalList.css';
import { partName, quantityOf, readoutIn } from './inspect';
import { quantityText } from './numbers';
import { feel } from './feel';
import { useFresh, type Listeners } from './tools';

export interface GoalListProps {
  readonly program?: Program;
  readonly listeners?: Listeners;
  readonly parts?: readonly GoalPart[];
  /** The graded run: so many seconds, measured from `after` on. */
  readonly run?: number;
  readonly after?: number;
  /** How many lines are met (the sheet's peek on a phone: "✓ 2/3"). */
  readonly onCount?: (ok: number, all: number) => void;
  /** 2026-12-22 — the lines of a goal with levels and points: shown from the judgements below instead of the program. */
  readonly lines?: readonly GoalLine[];
  /** The bench judged now (live lines tick from it) and at the last Check (judgements; grey once `state` differs). */
  readonly now?: Judgement | null;
  readonly checked?: Judgement | null;
  /** The bench's state now (default: `now.state`). */
  readonly state?: string | null;
}

/** The checklist: judged line by line (`lines`), or measured on a running scene as before. */
export function GoalList(props: GoalListProps): ReactElement | null {
  if (props.lines !== undefined) return <JudgedGoal lines={props.lines} now={props.now ?? null} checked={props.checked ?? null} state={props.state ?? props.now?.state ?? null} onCount={props.onCount} />;
  if (props.program === undefined || props.listeners === undefined || props.parts === undefined) return null;
  return <MeasuredGoal program={props.program} listeners={props.listeners} parts={props.parts} run={props.run ?? 0} after={props.after ?? 0} onCount={props.onCount} />;
}

const MARK: Readonly<Record<Verdict, string>> = { right: '✓', close: '≈', wrong: '✗', notYet: '…', notJudged: '○' };
const CLASS: Readonly<Record<Verdict, string>> = { right: 'is-ok', close: 'is-close', wrong: 'is-no', notYet: 'is-open', notJudged: 'is-open' };

interface JudgedProps {
  readonly lines: readonly GoalLine[];
  readonly now: Judgement | null;
  readonly checked: Judgement | null;
  readonly state: string | null;
  readonly onCount: GoalListProps['onCount'];
}

function JudgedGoal({ lines, now, checked, state, onCount }: JudgedProps) {
  const t = useT();
  const shown = shownLines(lines, now, checked, state);
  const counted = shown.lines.filter((l) => l.line.level === 'must' || l.line.level === 'should');
  const ok = counted.filter((l) => l.verdict === 'right' && !l.stale).length;
  useEffect(() => { onCount?.(ok, counted.length); });
  if (lines.length === 0) return null;
  return (
    <section className="sc-goal" aria-label={t('scene.goal.title')} data-sc-goal={lines.length} data-goal-score={`${shown.score.points}/${shown.score.of}+${shown.score.bonus}`}>
      <h4 className="sc-goal-title">
        {t('scene.goal.title')}
        {shown.score.of > 0 && <span className="sc-goal-score">{scoreText(shown.score)}</span>}
      </h4>
      <ul className="sc-goal-list">
        {shown.lines.map((l) => {
          const v = l.verdict;
          const cls = v === null ? 'is-open' : l.stale ? 'is-stale' : CLASS[v];
          const said = v === null ? t('benchVerdict.goal.notChecked') : t(`benchVerdict.goal.verdict.${v}`);
          /* 2026-12-26 — the place is right, its group is not: said instead of an empty line (as the bench is now) */
          const stray = l.stray !== null && (v !== 'right' || l.stale) ? t(`benchVerdict.stray.${l.stray}`) : null;
          const note = stray !== null ? stray : l.stale ? t('benchVerdict.goal.changed') : v === null && !l.live ? t('benchVerdict.goal.notChecked') : l.live ? t('benchVerdict.goal.live') : '';
          return (
            <li key={l.line.id} className={`sc-goal-line ${cls} is-${l.line.level}`} data-sc-goal-line={v ?? 'open'} data-goal-stale={l.stale ? 'yes' : 'no'} data-goal-line={l.line.id} {...(stray === null ? {} : { 'data-goal-stray': l.stray! })}>
              <span className="sc-goal-mark" role="img" aria-label={said}>{v === null ? '○' : MARK[v]}</span>
              <span className="sc-goal-text">
                {l.line.label === '' ? <code>{l.line.when}</code> : l.line.label}
                <span className="sc-goal-measuring">
                  {l.line.level !== 'must' && <span className="sc-goal-level">{t(`benchVerdict.goal.level.${l.line.level}`)}</span>}
                  {l.of > 0 && <span className="sc-goal-points">{t('benchVerdict.goal.points', { count: l.of })}</span>}
                  {note !== '' && <span>{note}</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Mark = 'ok' | 'no' | 'measuring';
const TIMES: ReadonlySet<string> = new Set(['period', 'high', 'low', 'above', 'since']);

interface Line {
  readonly part: GoalPart;
  readonly clause: Clause;
  readonly cond: Expr | null;
  readonly what: Measured | null;
  readonly now: Expr | null;
}

function MeasuredGoal({ program, listeners, parts, run, after, onCount }: { readonly program: Program; readonly listeners: Listeners; readonly parts: readonly GoalPart[]; readonly run: number; readonly after: number; readonly onCount: GoalListProps['onCount'] }) {
  const t = useT();
  useFresh(listeners, 250);
  /* the lines met now: told to the bench, and a line newly met is felt (a pulse, a click) */
  const shownMarks = useRef<readonly Mark[]>([]);
  const metBefore = useRef<readonly boolean[] | null>(null);
  useEffect(() => {
    const marks = shownMarks.current;
    const met = marks.map((m) => m === 'ok');
    const was = metBefore.current;
    if (was !== null && was.length === met.length && met.some((m, i) => m && !was[i])) feel('goal');
    metBefore.current = met;
    onCount?.(met.filter(Boolean).length, met.length);
  });
  /* Compiled once for this run of the scene: the words that look back follow it from here on. */
  const lines = useMemo((): Line[] => parts.map((part, i) => {
    const clause = clauseOf(part.when);
    const what = clause.kind === 'range' || clause.kind === 'compare' || clause.kind === 'near' ? clause.what : null;
    return { part, clause, what, cond: program.compile(part.when, `sceneTask.goal[${i}]`, [], true), now: what === null ? null : program.compile(what.source, `sceneTask.goal[${i}]`, [], true) };
  }), [program, parts]);
  const scene = program.world?.scene ?? null;
  if (lines.length === 0 || scene === null) return null;

  const tNow = toNum(program.env.t);
  const enough = Math.max(1, run - after);
  const timed = program.sim !== null;
  const markOf = (l: Line): Mark => {
    const early = timed && l.clause.kind !== 'noDamage' && tNow - program.measuredSince() < enough;
    if (early && needsWhole(l.part.when)) return 'measuring';
    const holds = l.cond !== null && truth(l.cond.run(program.env));
    if (holds) return 'ok';
    if (early && looksBack(l.part.when)) return 'measuring';
    return 'no';
  };
  const unitOf = (w: Measured): string => {
    if (w.measure !== null && TIMES.has(w.measure)) return 's';
    if (w.measure === 'freq') return 'Hz';
    if (w.measure === 'times') return '';
    const th = w.thing === null ? undefined : scene.world.get(w.thing);
    if (th === undefined || w.name === null) return readoutIn(scene, w.inner)?.unit ?? '';
    return quantityOf(scene, th.kind.spec, w.name).unit;
  };
  const whatText = (w: Measured): string => {
    const th = w.thing === null ? undefined : scene.world.get(w.thing);
    const r = th === undefined || w.name === null ? readoutIn(scene, w.inner) : null;
    const base = r !== null ? t('scene.goal.quantity', { quantity: r.label.toLocaleLowerCase(), part: partName(scene, r.thing) })
      : th === undefined || w.name === null ? w.inner : t('scene.goal.quantity', { quantity: quantityOf(scene, th.kind.spec, w.name).label.toLocaleLowerCase(), part: partName(scene, w.thing!) });
    if (w.measure === null) return base;
    const inner = r !== null ? r.unit : th === undefined || w.name === null ? '' : quantityOf(scene, th.kind.spec, w.name).unit;
    return t(`scene.goal.m.${w.measure}`, { what: base, level: w.level === null ? '' : quantityText(w.level, inner) });
  };
  const range = (lo: number, hi: number, unit: string): string => {
    const a = quantityText(lo, unit);
    const b = quantityText(hi, unit);
    const ua = a.split('\u00a0')[1];
    return ua !== undefined && ua === b.split('\u00a0')[1] ? `${a.split('\u00a0')[0]}–${b}` : `${a} – ${b}`;
  };
  const SHOWN: Readonly<Record<string, string>> = { '<': '<', '<=': '≤', '>': '>', '>=': '≥', '==': '=', '!=': '≠' };
  const textOf = (l: Line): string => {
    const c = l.clause;
    switch (c.kind) {
      case 'range': return t('scene.goal.range', { what: whatText(c.what), range: range(c.lo, c.hi, unitOf(c.what)) });
      case 'compare': return `${whatText(c.what)} ${SHOWN[c.op]} ${quantityText(c.value, unitOf(c.what))}`;
      case 'near': return `${whatText(c.what)} ≈ ${quantityText(c.value, unitOf(c.what))} ± ${quantityText(c.tolerance, unitOf(c.what))}`;
      case 'noDamage': {
        if (c.who === null) return t('scene.goal.noDamage');
        const kind = scene.world.kinds.get(c.who)?.spec.label;
        return t('scene.goal.notDamaged', { part: kind ?? partName(scene, c.who) });
      }
      case 'raw': return l.part.when;
    }
  };

  shownMarks.current = lines.map(markOf);
  return (
    <section className="sc-goal" aria-label={t('scene.goal.title')} data-sc-goal={lines.length}>
      <h4 className="sc-goal-title">{t('scene.goal.title')}</h4>
      <ul className="sc-goal-list">
        {lines.map((l, i) => {
          const mark = shownMarks.current[i]!;
          const now = l.now === null || l.what === null ? null : toNum(l.now.run(program.env));
          const raw = l.part.label === '' && l.clause.kind === 'raw';
          return (
            <li key={i} className={`sc-goal-line is-${mark}`} data-sc-goal-line={mark}>
              <span className="sc-goal-mark" role="img" aria-label={t(`scene.goal.mark.${mark}`)}>{mark === 'ok' ? '✓' : mark === 'no' ? '✗' : '…'}</span>
              <span className="sc-goal-text">
                {raw ? <code>{textOf(l)}</code> : l.part.label || textOf(l)}
                {mark === 'measuring' && <span className="sc-goal-measuring">{t('scene.goal.measuring')}</span>}
                {now !== null && Number.isFinite(now) && <span className="sc-goal-now">{t('scene.goal.now', { value: quantityText(now, unitOf(l.what!)) })}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="sc-goal-note">{t('scene.goal.preview')}</p>
    </section>
  );
}
