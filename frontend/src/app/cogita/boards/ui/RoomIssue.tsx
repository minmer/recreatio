/** The page of a question in a public room (2026-12-28): the same page as in the base, over the sermons that are public there. */

import { useCallback, useMemo } from 'react';

import { useT } from '../../../core/i18n';
import type { Lookup } from '../../../library/libraryKinds';
import { usePieces, type PieceHome } from '../../../scriptorium/sermons/passages/PieceBar';
import type { SaidGiven, SaidSermon } from '../../../scriptorium/sermons/passages/said';
import type { OpenFile } from '../../../scriptorium/sermons/SermonPlayer';
import { Loading } from '../../../ui/Loading';
import { useBoardBase, useSaid } from '../bases';
import type { BoardWays } from './BoardPlace';
import { IssueView } from './IssueView';

export default function RoomIssue({ issue, given, look, openFile, sermon, issueWay }: { issue: string; given: readonly SaidGiven[]; look: Lookup; openFile: OpenFile; sermon: (of: SaidSermon, at: number) => string | null; issueWay: (id: string) => string | null }) {
  const t = useT();
  const ids = useMemo(() => [issue], [issue]);
  const base = useBoardBase(ids, 'room');
  const said = useSaid(NONE, base?.world ?? null, base?.moves ?? null, given);
  const files = useCallback(() => openFile, [openFile]);
  const home = useMemo<PieceHome>(() => ({ openFile: files, look, sermon }), [files, look, sermon]);
  const ways = useMemo<BoardWays>(() => ({ sermon, issue: issueWay }), [sermon, issueWay]);
  const { play, bar } = usePieces(said, home);
  if (base === undefined) return <Loading label={t('common.loading')} />;
  if (base === null) return <p className="wk-empty">{t('boards.issue.missing')}</p>;
  return <><IssueView issue={base.moves.id(issue)} world={base.world} said={said} play={play} ways={ways} look={look} />{bar}</>;
}
const NONE: readonly never[] = [];
