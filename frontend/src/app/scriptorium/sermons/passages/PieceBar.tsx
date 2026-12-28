/**
 * PLACES PLAYED ONE AFTER ANOTHER (2026-12-28) — "Hear the answer", a place of a card in another sermon: a small bar with one player for as
 * many recordings as it takes. It says which sermon speaks, marks each jump, shows the context note of what is heard, and leads into the
 * whole sermon at the same second.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import type { LibEntry, Lookup } from '../../../library/libraryKinds';
import { Icon } from '../../../ui/icons';
import { dateWords, timeText } from '../../sermon';
import { isContext } from '../context';
import { ContextNow } from '../page/ContextNote';
import { deliveryAt } from '../page/pageModel';
import { usePageBus } from '../page/pagePlayer';
import { PlayerBusContext, usePlayerNow, type PlayedPiece, type PlayerBus } from '../playerBus';
import { correctionsOf } from '../sermonModel';
import { SermonPlayer, tracksOf, type OpenFile } from '../SermonPlayer';
import type { SaidAll, SaidSermon } from './said';

export interface PieceHome {
  /** The files of a delivery, and what its notes may point at. */
  readonly openFile: (of: LibEntry) => OpenFile;
  readonly look: Lookup;
  readonly sermon?: (of: SaidSermon, at: number) => string | null;
}

/** `play` starts a bar, `bar` is the bar (nothing while nothing was asked for). */
export function usePieces(said: SaidAll | null, home: PieceHome): { readonly play: (pieces: readonly PlayedPiece[]) => void; readonly bar: ReactNode } {
  const [asked, setAsked] = useState<{ readonly pieces: readonly PlayedPiece[]; readonly n: number } | null>(null);
  const play = useCallback((pieces: readonly PlayedPiece[]) => { if (pieces.length > 0) setAsked((a) => ({ pieces, n: (a?.n ?? 0) + 1 })); }, []);
  const bar = asked === null || said === null ? null : <PieceBar key={asked.n} pieces={asked.pieces} said={said} home={home} onClose={() => setAsked(null)} />;
  return { play, bar };
}

function PieceBar({ pieces, said, home, onClose }: { pieces: readonly PlayedPiece[]; said: SaidAll; home: PieceHome; onClose: () => void }) {
  const deliveries = useMemo(() => [...new Set(pieces.map((p) => p.delivery))].flatMap((id) => { const s = said.get(id); return s === undefined ? [] : [s.delivery]; }), [pieces, said]);
  const [chosen, setChosen] = useState<string | null>(pieces[0]!.delivery);
  const pb = usePageBus(deliveries, chosen, setChosen);
  const started = useRef(false);
  const seen = useRef(false);
  useEffect(() => { if (started.current) return; started.current = true; pb.bus.playAll(pieces); }, [pb.bus, pieces]);
  const openFile = useMemo<OpenFile>(() => (pb.delivery === null ? () => Promise.resolve(null) : home.openFile(pb.delivery)), [home, pb.delivery]);
  if (pb.delivery === null) return null;
  return (
    <PlayerBusContext.Provider value={pb.bus}>
      <div className="bd-bar" ref={(e) => { if (e !== null && !seen.current) { seen.current = true; e.scrollIntoView({ block: 'nearest' }); } }} role="region" aria-label={said.get(pb.delivery.id)?.title ?? ''} data-pieces={pieces.length}>
        <BarWords bus={pb.bus} pieces={pieces} said={said} current={pb.delivery} home={home} onClose={onClose} />
        {tracksOf(pb.delivery.data).length > 0 && <SermonPlayer key={pb.delivery.id} data={pb.delivery.data} player={pb.player} openFile={openFile} onTime={pb.onTime} onPlaying={pb.onPlaying} />}
      </div>
    </PlayerBusContext.Provider>
  );
}

function BarWords({ bus, pieces, said, current, home, onClose }: { bus: PlayerBus; pieces: readonly PlayedPiece[]; said: SaidAll; current: LibEntry; home: PieceHome; onClose: () => void }) {
  const t = useT();
  const now = usePlayerNow();
  const [last, setLast] = useState(0);
  useEffect(() => { if (now.piece !== undefined) setLast(now.piece); }, [now.piece]);
  const at = Math.min(now.piece ?? last, pieces.length - 1);
  const piece = pieces[at]!;
  const before = pieces[at - 1];
  const of = said.get(current.id);
  const d = useMemo(() => deliveryAt(current, []), [current]);
  const notes = useMemo(() => correctionsOf(current.data).filter(isContext), [current]);
  const seconds = now.delivery === current.id && now.seconds > 0 ? now.seconds : piece.from;
  const href = of === undefined ? null : home.sermon?.(of, seconds) ?? null;
  const jump = before === undefined ? null : before.delivery === piece.delivery ? t('boards.bar.jump', { from: timeText(before.to), to: timeText(piece.from) }) : t('boards.bar.other');
  return (
    <>
      <div className="bd-bar-head">
        <p>
          <b>{of?.title ?? ''}</b>
          <span className="bd-muted">{[of?.date === '' || of === undefined ? '' : dateWords(of.date, t.lang), of?.occasion ?? ''].filter((x) => x !== '').join(', ')}</span>
        </p>
        {pieces.length > 1 && (
          <span className="bd-bar-steps">
            <button type="button" className="wk-icon-btn" disabled={at === 0} onClick={() => bus.playAll(pieces, at - 1)} aria-label={t('boards.bar.previous')}><Icon name="prev" /></button>
            <span className="bd-muted" aria-live="polite" data-piece={at}>{t('boards.bar.piece', { n: at + 1, count: pieces.length })}</span>
            <button type="button" className="wk-icon-btn" disabled={at >= pieces.length - 1} onClick={() => bus.playAll(pieces, at + 1)} aria-label={t('boards.bar.next')}><Icon name="next" /></button>
          </span>
        )}
        <button type="button" className="wk-icon-btn bd-bar-close" onClick={() => { bus.pause(); onClose(); }} aria-label={t('common.close')}><Icon name="x" /></button>
      </div>
      {jump !== null && <p className="bd-jump" key={at} data-piece-jump=""><Icon name="forward" /> {jump}</p>}
      <ContextNow d={d} notes={notes} passage={null} look={home.look} prefix={`pb-${current.id}-`} />
      {href !== null && <p><a className="wk-link" href={href}>{t('boards.bar.whole', { time: timeText(seconds) })}</a></p>}
    </>
  );
}
