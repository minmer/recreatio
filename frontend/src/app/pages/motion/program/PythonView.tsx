/**
 * 2026-12-22 — A PYTHON QUESTION ON THE BENCH: the task, the editor of `CodeAnswer` (one field for code, the same everywhere), and
 * its cases as goal lines that tick after a run (✓/✗ with a word, never colour alone). After a run the case table of `CodeResult`
 * stands under it. It fills its place and scrolls by itself.
 */

import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { CodeEditor, CodeResult } from '../../../cogita/CodeAnswer';
import { Markup } from '../../../cogita/ui';
import type { ObjectViewProps } from '../bench/benchTypes';
import type { PythonBenchObject } from '../bench/objects/pythonObject';
import './program.css';

export function PythonView({ object: raw, locked, size }: ObjectViewProps) {
  const t = useT();
  const object = raw as PythonBenchObject;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => object.subscribe(redraw), [object]);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.style.setProperty('--pg-h', `${Math.max(120, size.height)}px`); }, [size.height]);
  const last = object.last();
  const goals = object.goalLines();
  const env = object.env({ groups: [], members: [] });
  const caseFn = env.functions.get('case') as { run: (a: readonly unknown[]) => unknown } | undefined;
  const hiddenFn = env.functions.get('hidden') as { run: (a: readonly unknown[]) => unknown } | undefined;
  const holds = (id: string): boolean => (id === 'hidden' ? hiddenFn?.run([]) === 1 : caseFn?.run([id]) === 1);

  return (
    <div ref={box} className="pg-object pg-python" data-py-object={object.id}>
      {object.answer.task !== '' && <Markup text={object.answer.task} />}
      <CodeEditor value={object.code()} onChange={(c) => object.setCode(c)} disabled={locked || object.running()} label={t('program.python.editor')} />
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
