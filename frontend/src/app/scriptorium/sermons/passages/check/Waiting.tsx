/**
 * WHAT WAITS ON THE BOARDS THEMSELVES (2026-12-28) — boards and cards that came without a sermon, on their own page in the base: one yes for
 * the board with what it says, and what nobody said in any sermon asked one by one, as in the check of a sermon. And the count of it for a
 * whole Scriptorium (`useCardsWaiting`).
 */

import { useCallback, useMemo, useState } from 'react';

import { boardWorld } from '../../../../cogita/boards/boardWorld';
import { useBoardBase, useSaid, useWritings, type BoardBase } from '../../../../cogita/boards/bases';
import { proposedState } from '../../../../cogita/boards/proposal';
import type { CogitaLibrary } from '../../../../cogita/store';
import { useT } from '../../../../core/i18n';
import type { EntryData, LibEntry } from '../../../../library/libraryKinds';
import type { LibraryStore } from '../../../../library/libraryStore';
import type { Sermon } from '../../sermonModel';
import { boardsOfText } from '../passages';
import type { SaidAll } from '../said';
import { baseWrites, type Written } from './checkAnswers';
import { cardsWaiting, sermonCheck, type SermonCheck } from './checkModel';
import { sendAnswer, writtenBases } from './send';
import { Mine } from './SermonCheck';
import './check.css';

const page = (board: string): LibEntry => ({ id: '', kind: 'text', data: { boards: [{ id: 'b', board }] } }) as unknown as LibEntry;
const askedOn = (board: string, lib: CogitaLibrary, said: SaidAll | null): SermonCheck => {
  const entry = page(board);
  return sermonCheck({ text: { entry, data: entry.data }, deliveries: [], world: boardWorld(lib), dataOf: (id) => lib.entry(id)?.data, moves: lib.moves(), said });
};

/** Every board that waits, or that holds something nobody said; the ones nobody carries first come first in the list. */
export function boardsWaiting(lib: CogitaLibrary): string[] {
  const world = boardWorld(lib);
  const waits = (id: string | undefined): boolean => id !== undefined && proposedState(lib.entry(id)?.data) !== null;
  return [...world.boards.values()].filter((b) => (waits(b.id) && lib.entry(b.id)?.data._waits !== true) || b.items.some((x) => waits(x.card) && world.card(x.card!)?.gap !== true)).sort((a, b) => a.name.localeCompare(b.name)).map((b) => b.id);
}

export function WaitingBoard({ base, said, board }: { base: BoardBase; said: SaidAll | null; board: string }) {
  const t = useT();
  const { lib } = base;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const asked = useMemo(() => askedOn(board, lib, said), [board, lib, said, lib.revision]);
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const bases = writtenBases();
  const send = useCallback((parts: readonly Written<LibraryStore>[]) => sendAnswer(parts, t('sermonCheck.saved')), [t]);
  if (said === null || !bases.some((s) => s.libraryId === lib.libraryId)) return null;
  const news = [...asked.news.boards, ...asked.news.cards, ...asked.moreIssues];
  const points = asked.mine.filter((x) => !later.has(x.key));
  if (news.length === 0 && points[0] === undefined) return null;
  const fits = () => { setBusy(true); void send(baseWrites(bases, new Map(news.map((id) => [id, { yes: true }])))).finally(() => setBusy(false)); };
  return (
    <section className="sc bd-waiting" data-waiting={news.length + points.length}>
      {news.length > 0 ? (
        <div className="sc-body">
          <h4>{t('sermonCheck.waiting.board')}</h4>
          <p className="sc-answers"><button type="button" className="wk-btn" disabled={busy} onClick={fits} data-check-fits="">{t('sermonCheck.fits')}</button></p>
        </div>
      ) : <Mine key={points[0]!.key} point={points[0]!} n={asked.mine.indexOf(points[0]!) + 1} count={asked.mine.length} base={base} bases={bases} send={send} onLater={() => setLater(new Set([...later, points[0]!.key]))} />}
    </section>
  );
}

const NO_IDS: readonly string[] = [];
const NO_CARDS: ReadonlyMap<string, number> = new Map();
/** Per sermon the cards nobody said that wait on its boards: so a check that was left at its last step is found again. */
export function useCardsWaiting(sermons: readonly Sermon[]): ReadonlyMap<string, number> {
  const texts = useMemo(() => sermons.map((s) => s.text).filter((x) => boardsOfText(x.data).length > 0), [sermons]);
  const ids = useMemo(() => (texts.length === 0 ? NO_IDS : [...new Set(texts.flatMap((x) => boardsOfText(x.data).map((b) => b.board)))]), [texts]);
  const base = useBoardBase(ids);
  const said = useSaid(useWritings(), base?.world ?? null, base?.moves ?? null);
  return useMemo(() => (base == null || said === null ? NO_CARDS : cardsWaiting(texts, base.world, (id): EntryData | undefined => base.lib.entry(id)?.data, base.moves, said)), [base, said, texts]);
}
