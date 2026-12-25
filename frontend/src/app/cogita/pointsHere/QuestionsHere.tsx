/**
 * 2026-12-25 — „IN MY QUESTIONS" (Common goal, Cogita package 4): in a tower's „More", one quiet line with the questions of my index
 * that this tower belongs to (`questionsHereModel.ts`), each a link to its page on the Library's shelf — the page whose „Ucz się"
 * leads here. Computed when asked, never stored; only from an index open in this tab: closed, it says nothing (the line of joint 3
 * under „Where I spoke about this" names the Scriptoria that are not open). Loaded and computed like that list (`TextsHere.tsx`): after
 * what moves around it has settled and a frame is painted, again when a store of this tab changes.
 */

import { useEffect, useId, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import type { QuestionHere } from './questionsHereModel';
import { afterSettled, loadLoader, writingInReach } from './TextsHere';
import { textsHereSource } from './textsHereSource';
import './pointsHere.css';

type Loader = typeof import('./textsHereLoad');

const LOOK_MS = 2000;

export function QuestionsHere({ targets }: { readonly targets: readonly string[] }) {
  const t = useT();
  const head = useId();
  const root = useRef<HTMLParagraphElement | null>(null);
  const [rows, setRows] = useState<readonly QuestionHere[]>([]);
  const mod = useRef<Loader | null>(null);
  const stamp = useRef('');
  const key = targets.join('\u0000');
  const reach = textsHereSource() !== null && writingInReach();
  const compute = (): void => {
    const m = mod.current;
    if (m === null) return;
    stamp.current = m.storesStamp();
    setRows(m.questionsHereNow(targets));
  };
  const computeRef = useRef(compute);
  computeRef.current = compute;

  useEffect(() => {
    if (!reach) return undefined;
    let alive = true;
    setRows([]);
    const stop = afterSettled(root.current, () => {
      void loadLoader()?.then((m) => { if (!alive) return; mod.current = m; computeRef.current(); }, () => undefined);
    });
    const look = window.setInterval(() => {
      const m = mod.current;
      if (m !== null && document.visibilityState === 'visible' && m.storesStamp() !== stamp.current) computeRef.current();
    }, LOOK_MS);
    return () => { alive = false; stop(); window.clearInterval(look); };
  }, [key, reach]);

  if (!reach) return null;
  /* Nothing to say: an empty marker keeps the place where the line will stand (no height, nothing read out). */
  if (rows.length === 0) return <p ref={root} className="cg-ph-ask" hidden data-questions-here="0" />;
  return (
    <p ref={root} className="cg-ph-ask" data-questions-here={rows.length}>
      <span id={head} className="cg-ph-ask-title">{t('cogitaPoints.questions.title')}</span>
      {rows.map((r, i) => (
        <span key={r.key}>
          {i > 0 && <span aria-hidden="true">{' · '}</span>}
          <a className="cg-ph-ask-link" href={r.href} aria-describedby={head} data-question-here={r.nodeId}>{r.title === '' ? t('cogitaPoints.questions.untitled') : r.title}</a>
        </span>
      ))}
    </p>
  );
}
