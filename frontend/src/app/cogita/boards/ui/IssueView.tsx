/**
 * THE PAGE OF A QUESTION, AND OF ONE CARD (2026-12-28): the question with its smaller and larger ones, its boards by depth, and every answer
 * given to it beside the others (`Answers.tsx`). In a base, in the Scriptorium and in a public room it is the same page.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Lookup } from '../../../library/libraryKinds';
import type { PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import type { SaidAll } from '../../../scriptorium/sermons/passages/said';
import { Segment } from '../../../ui/Segment';
import { TexText } from '../../../ui/tex/Tex';
import type { BoardWorld, IssueInfo } from '../boardWorld';
import type { Board } from '../boardModel';
import { answersAbout, answersTo, Answers } from './Answers';
import { BoardPlace, type BoardWays } from './BoardPlace';
import { useOwnTrail } from './ownTrail';
import { depthWord } from './words';

export interface LearnWay { readonly name: string; readonly href: string }
export interface AboutProps {
  readonly world: BoardWorld;
  readonly said: SaidAll | null;
  readonly play: (pieces: readonly PlayedPiece[]) => void;
  readonly ways: BoardWays;
  readonly look: Lookup;
  /** Where a thing that can be learned stands (`IssueInfo.learn`). */
  readonly learn?: (token: string) => LearnWay | null;
}

export function IssueView({ issue, ...p }: AboutProps & { readonly issue: string }) {
  const t = useT();
  const { world, said, ways } = p;
  const i = world.issues.get(issue);
  const answers = useMemo(() => (said === null ? [] : answersTo(said, issue)), [said, issue]);
  if (i === undefined) return <p className="wk-empty">{t('boards.issue.missing')}</p>;
  const larger = i.within.flatMap((id) => { const x = world.issues.get(id); return x === undefined ? [] : [x]; });
  const smaller = world.smaller(issue);
  const learn = i.learn.flatMap((x) => { const w = p.learn?.(x) ?? null; return w === null ? [] : [w]; });
  return (
    <article className="bd-about" data-issue={issue}>
      {larger.length > 0 && <Chips label={t('boards.issue.larger')} list={larger} ways={ways} />}
      <h2 className="wk-h2"><TexText text={i.name} /></h2>
      {i.mark !== undefined && <p className="bd-muted">{t('boards.said.waits')}</p>}
      {i.explains !== '' && i.explains.split('\n\n').map((x, n) => <p key={n}><TexText text={x} /></p>)}
      {i.aliases.length > 0 && <p className="bd-muted">{t('boards.issue.aliases')} {i.aliases.join(', ')}</p>}
      {smaller.length > 0 && <Chips label={t('boards.issue.smaller')} list={smaller} ways={ways} />}
      {learn.length > 0 && <p className="bd-chips"><span className="bd-muted">{t('boards.issue.learn')}</span>{learn.map((w) => <a key={w.href} className="ui-tag" href={w.href}>{w.name}</a>)}</p>}
      <BoardsOf boards={world.boardsAbout(issue)} {...p} />
      <Answers answers={answers} world={world} look={p.look} play={p.play} ways={ways} />
    </article>
  );
}

export function CardView({ card, ...p }: AboutProps & { readonly card: string }) {
  const t = useT();
  const { world, said } = p;
  const c = world.card(card);
  const answers = useMemo(() => (said === null ? [] : answersAbout(said, card)), [said, card]);
  const stands = useMemo(() => [...new Set(world.standsOn(card).map((s) => s.board))].flatMap((id) => { const b = world.board(id); return b === undefined ? [] : [b]; }), [world, card]);
  if (c === undefined) return <p className="wk-empty">{t('boards.card.missing')}</p>;
  const behind = c.stands === '' ? undefined : world.card(c.stands);
  return (
    <article className="bd-about" data-card={card}>
      {(c.role !== undefined || c.gap) && <p className="bd-role">{c.gap ? t('scheme.mark.gap') : c.role}</p>}
      <h2 className="wk-h2"><TexText text={c.text} /></h2>
      {c.mark !== undefined && c.mark !== 'gap' && <p className="bd-muted">{t('boards.said.waits')}</p>}
      {c.source !== undefined && <p className="bd-muted">{c.source}</p>}
      {c.explains !== '' && c.explains.split('\n\n').map((x, n) => <p key={n}><TexText text={x} /></p>)}
      {behind !== undefined && <p>{t('boards.box.stands')} <b>{behind.text}</b></p>}
      <BoardsOf boards={stands} mark={card} {...p} />
      <Answers answers={answers} world={world} look={p.look} play={p.play} ways={p.ways} />
    </article>
  );
}

function Chips({ label, list, ways }: { label: string; list: readonly IssueInfo[]; ways: BoardWays }) {
  return (
    <p className="bd-chips"><span className="bd-muted">{label}</span>
      {list.map((x) => { const href = ways.issue?.(x.id) ?? null; return href === null ? <span key={x.id} className="ui-tag">{x.name}</span> : <a key={x.id} className="ui-tag" href={href}>{x.name}</a>; })}
    </p>
  );
}

/** The boards of a question by depth, one of them open; `mark`: this card is marked on it. */
function BoardsOf({ boards, mark, world, said, play, ways }: AboutProps & { boards: readonly Board[]; mark?: string }) {
  const t = useT();
  const depths = [...new Set(boards.map((b) => Math.min(3, Math.max(1, b.depth))))].sort();
  const [chosen, setChosen] = useState<string | null>(null);
  const [trail, onTrail] = useOwnTrail();
  const [marked, setMarked] = useState<string | null>(null);
  const first = boards[0]?.id;
  useEffect(() => { setChosen(null); }, [first]);
  const at = boards.find((b) => b.id === chosen) ?? boards[0];
  if (at === undefined) return null;
  const depth = String(Math.min(3, Math.max(1, at.depth)));
  const beside = boards.filter((b) => String(Math.min(3, Math.max(1, b.depth))) === depth);
  const pick = (id: string) => { setChosen(id); setMarked(null); onTrail(null, 'walk'); };
  const itemOf = (board: string): string | null => (mark === undefined ? null : world.standsOn(mark).find((s) => s.board === board)?.item ?? null);
  return (
    <section className="bd-of" aria-label={t('boards.list.boards')}>
      {depths.length > 1 && <Segment now={depth} busy={false} options={depths.map((d) => ({ value: String(d), label: depthWord(d) }))} onPick={(d) => pick(boards.find((b) => String(Math.min(3, Math.max(1, b.depth))) === d)!.id)} />}
      {beside.length > 1 && <p className="bd-chips">{beside.map((b) => <button key={b.id} type="button" className="ui-tag" aria-pressed={b.id === at.id} onClick={() => pick(b.id)}>{b.name}</button>)}</p>}
      <BoardPlace world={world} said={said} trail={trail ?? [{ board: at.id }]} onTrail={(next, by, m) => { setMarked(m ?? null); onTrail(next, by); }} mark={trail === null ? itemOf(at.id) : marked} play={play} ways={ways} />
    </section>
  );
}
