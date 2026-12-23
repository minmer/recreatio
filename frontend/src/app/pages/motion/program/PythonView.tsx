/**
 * 2026-12-22 — A PYTHON QUESTION ON THE BENCH: the task, the editor of `CodeAnswer` (one field for code, the same everywhere), and
 * its cases as goal lines that tick after a run (✓/✗ with a word, never colour alone). After a run the case table of `CodeResult`
 * stands under it. It fills its place and scrolls by itself.
 *
 * 2026-12-23 — typing goes through the bench (`typing.ts`): every key shows at once, the code is committed by the bench's `onDirect`
 * (one entry of undo, saved) after a pause, when the field is left, a tap lands outside this view, the page is hidden and the view goes.
 */

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { CodeEditor, CodeResult } from '../../../cogita/CodeAnswer';
import { Markup } from '../../../cogita/ui';
import type { ObjectViewProps } from '../bench/benchTypes';
import type { PythonBenchObject } from '../bench/objects/pythonObject';
import { typingOn } from './typing';
import './program.css';

export function PythonView({ object: raw, locked, size, onDirect }: ObjectViewProps) {
  const t = useT();
  const object = raw as PythonBenchObject;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => object.subscribe(redraw), [object]);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.style.setProperty('--pg-h', `${Math.max(120, size.height)}px`); }, [size.height]);
  /* typing: through the bench of the moment (its `onDirect`), committed at the latest when the page is hidden or this view goes */
  const direct = useRef(onDirect);
  direct.current = onDirect;
  const typing = useMemo(() => typingOn(object, () => direct.current), [object]);
  useEffect(() => {
    const hidden = (): void => { if (document.visibilityState === 'hidden') typing.flush(); };
    const away = (): void => typing.flush();
    /* a tap outside this view (a tool, undo, run, another object) acts after what was typed */
    const elsewhere = (e: PointerEvent): void => { if (box.current !== null && e.target instanceof Node && !box.current.contains(e.target)) typing.flush(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', away);
    document.addEventListener('pointerdown', elsewhere, true);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', away);
      document.removeEventListener('pointerdown', elsewhere, true);
      typing.flush();
    };
  }, [typing]);
  const last = object.last();
  const goals = object.goalLines();
  const env = object.env({ groups: [], members: [] });
  const caseFn = env.functions.get('case') as { run: (a: readonly unknown[]) => unknown } | undefined;
  const hiddenFn = env.functions.get('hidden') as { run: (a: readonly unknown[]) => unknown } | undefined;
  const holds = (id: string): boolean => (id === 'hidden' ? hiddenFn?.run([]) === 1 : caseFn?.run([id]) === 1);

  return (
    <div ref={box} className="pg-object pg-python" data-py-object={object.id} onBlur={() => typing.flush()}>
      {object.answer.task !== '' && <Markup text={object.answer.task} />}
      <CodeEditor value={object.text()} onChange={(c) => typing.type(c)} disabled={locked || object.running()} label={t('program.python.editor')} />
      <ul className="pg-goals-list">
        {goals.map((g) => {
          const state = object.running() || last === null ? 'wait' : holds(g.id) ? 'ok' : 'no';
          return (
            <li key={g.id} className={`pg-goal is-${state}`} data-py-goal={g.id} data-py-goal-state={state}>
              <span className="pg-goal-mark" aria-hidden>{state === 'ok' ? '✓' : state === 'no' ? '✗' : '…'}</span>
              <code>{g.label}</code>
              <span className="pg-sr">{t(`program.goals.${state}`)}</span>
            </li>
          );
        })}
      </ul>
      {last !== null && <CodeResult given={last} />}
    </div>
  );
}
