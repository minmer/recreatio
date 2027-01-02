/** ORBIS — a `Run` going on: one question after the other until there is none. Used by `RunView` and by the tree's repetition. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Given, Outcome, Run, Session, Turn } from '../../run/session';
import { ArenaPicture } from './ArenaPicture';
import { guardiansOf, momentOf, reachOf } from './arenaData';
import type { ArenaMoment } from '../../../cogita/worldmap/play/arena/arenaModel';
import { Trouble, useNames, Wait, Waiting } from './common';
import { Gains } from './Gains';
import { QuestionStage, STRAIGHT_MS } from './QuestionStage';

export function Running({ session, run, onDone }: { readonly session: Session; readonly run: Run; readonly onDone: (won: Outcome['won']) => void }) {
  const t = useT();
  const names = useNames(session);
  const arena = run.kind === 'arena';
  const [turn, setTurn] = useState<{ readonly turn: Turn; readonly number: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [left, setLeft] = useState(run.left);
  const [moment, setMoment] = useState<ArenaMoment | null>(null);
  const [standing, setStanding] = useState(() => (arena ? run.standing() : []));
  const won = useRef<Outcome['won'][number][]>([]);
  const count = useRef(0);
  const pending = useRef<Promise<Turn | null> | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const alive = useRef(true);

  const next = useCallback(() => {
    setFailed(false);
    /* Never two calls at once: a run counts what it hands out. */
    pending.current ??= run.next();
    pending.current.then(
      (found) => {
        if (!alive.current) return;
        pending.current = null;
        if (found === null) { done.current(won.current); return; }
        setTurn({ turn: found, number: count.current });
        count.current += 1;
        if (arena) setStanding(run.standing());
        setLeft(run.left);
      },
      () => { pending.current = null; if (alive.current) setFailed(true); });
  }, [run, arena]);
  const started = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!started.current) { started.current = true; next(); }
    return () => { alive.current = false; };
  }, [next]);

  const guardians = useMemo(() => guardiansOf(standing, names.tower), [standing, t.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <Trouble session={session} retry={next} />;
  if (turn === null) return <Wait shape="question" />;
  const answer = async (given: Given) => {
    const before = arena ? guardiansOf(run.standing(), names.tower) : [];
    const got = await run.answer(turn.turn, given);
    if (!alive.current) return;
    won.current.push(...got.won);
    setOutcome(got);
    setLeft(run.left);
    if (arena) {
      const now = run.standing();
      setStanding(now);
      setMoment(momentOf(before, guardiansOf(now, names.tower), turn.turn.groups[0]?.tower ?? '', given.right >= 0.9, performance.now()));
    }
  };
  const reach = reachOf(turn.turn.groups);
  return (
    <div className="orl-run" data-orl-running={run.kind}>
      {arena && <ArenaPicture guardians={guardians} asking={turn.turn.groups[0]?.tower ?? null} moment={moment} />}
      {arena ? (
        <p className="orl-influence" data-orl-influence="">
          {t('orbisLearn.arena.strengthens', { groups: t('orbisLearn.arena.groups', { count: reach.groups }), towers: t('orbisLearn.arena.towers', { count: reach.towers }) })}
        </p>
      ) : (
        <p className="orl-left" data-orl-left="">{t('orbisLearn.run.left', { count: Math.max(1, left) })}</p>
      )}
      <Gains session={session} outcome={outcome} />
      <QuestionStage explainRight={run.kind === 'tower'} key={turn.number} session={session} turn={turn.turn} number={turn.number} onAnswer={answer} onNext={next} onSkip={(sound) => { run.skip(turn.turn, sound); next(); }}
        straightMs={arena ? STRAIGHT_MS + 500 : STRAIGHT_MS} />
      <Waiting session={session} />
    </div>
  );
}
