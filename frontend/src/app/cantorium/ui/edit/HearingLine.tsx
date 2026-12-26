/**
 * 2026-12-26 — "YOU HEAR NOW" (documentation/CANTORIUM.md "Editor", decision 49): the line beside Play that says what the selected
 * voice really plays where the playhead stands — which take, and whether its original, the quick version of the corrections or their
 * final quality — and how far the other voices are. It follows the playhead over the comp's cuts. View.
 */

import { useEffect, useState } from 'react';
import { useT } from '../../../core/i18n';
import { usePlayhead, type SessionTransport } from '../session/transport';
import { heardOf, pieceAt, takesIn, type Heard, type TakeSound } from './hearing';
import type { PlayTrack } from './player';

interface HearingProps {
  readonly transport: SessionTransport;
  readonly tracks: readonly PlayTrack[];
  readonly selected: string | null;
  readonly edited: string | null;
  readonly bypass: boolean;
  /** One take alone is played to compare it. */
  readonly trying: boolean;
  readonly soundOf: (take: string) => TakeSound;
  /** The number of a take in its track's lanes. */
  readonly numberOf: (take: string) => number;
  readonly onEdit: (take: string) => void;
}

/** Final quality first; what the ear should know about last. */
const OTHERS: readonly Heard[] = ['final', 'untouched', 'original', 'quick', 'quickOnly', 'loading', 'failed'];

export function HearingLine(p: HearingProps) {
  const t = useT();
  const mine = p.tracks.find((x) => x.id === p.selected) ?? null;
  const [at, setAt] = useState<string | null>(null);
  const look = (time: number) => setAt(mine === null ? null : (pieceAt(mine.pieces, time)?.take ?? null));
  usePlayhead(p.transport, look);
  /* Other pieces under a playhead that stands still. */
  useEffect(() => look(p.transport.now()), [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  if (mine === null || mine.pieces.length === 0) return null;
  const takes = takesIn(mine.pieces);
  /* The playhead moved into a comp that changed since: only a take that still plays. */
  const take = at !== null && takes.includes(at) ? at : null;
  const sound = take === null ? null : p.soundOf(take);
  const heard = sound === null ? null : heardOf(sound, p.bypass);
  const others = p.trying ? [] : p.tracks.filter((x) => x.id !== p.selected && x.audible).flatMap((x) => takesIn(x.pieces)).map((id) => heardOf(p.soundOf(id), p.bypass));
  const counts = OTHERS.map((h) => ({ h, n: others.filter((x) => x === h).length })).filter((x) => x.n > 0);
  return (
    <p className="ct-ed-hear" data-hear={!mine.audible ? 'muted' : heard ?? 'nothing'}>
      <strong>{t('cantoriumEdit.hear.title')}</strong>{' '}
      {!mine.audible ? t('cantoriumEdit.hear.muted') : take === null || heard === null ? t('cantoriumEdit.hear.nothing') : (
        <>
          {t(`cantoriumEdit.hear.${heard}`, { n: p.numberOf(take), tier: sound?.tier ?? '' })}
          {p.trying && <> {t('cantoriumEdit.hear.trying')}</>}
          {!p.trying && takes.length > 1 && <> {t('cantoriumEdit.hear.comp', { takes: takes.map(p.numberOf).sort((a, b) => a - b).join(', ') })}</>}
          {!p.trying && p.edited !== null && take !== p.edited && (
            <> {t('cantoriumEdit.hear.elsewhere', { n: p.numberOf(p.edited) })}{' '}
              <button type="button" className="wk-link-btn" onClick={() => p.onEdit(take)}>{t('cantoriumEdit.hear.editThis', { n: p.numberOf(take) })}</button></>
          )}
        </>
      )}
      {counts.length > 0 && <span className="ct-ed-hear-others">{t('cantoriumEdit.hear.others')} {counts.map(({ h, n }) => t(`cantoriumEdit.hear.other.${h}`, { count: n })).join(', ')}</span>}
    </p>
  );
}
