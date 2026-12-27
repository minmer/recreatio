/**
 * 2026-12-27 — WHEN A TAKE AND ITS ROW SAY DIFFERENT THINGS (documentation/CANTORIUM.md "Rows"): one sentence and one button, nothing by
 * itself. `SungNotes`: takes that lie an octave away from what was chosen, and takes sung as something else than the row says now (they
 * are not compared with the others). `OctaveNote`: the same sentence for a recording that is not kept yet.
 */

import { useT } from '../../../core/i18n';
import type { LibraryStore } from '../../../library/libraryStore';
import { toast } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { studioIndex, type Doc } from '../../store/docs';
import type { TakeDoc } from '../../store/model';
import { belongs, OCTAVE, sungAs, sungOf, tellTakes } from '../../store/sung';
import { errorWords } from '../errors';
import { sungWords, whereWords } from '../rowNames';

/** `octaves` away from `transpose`: the sentence and the one button. */
export function OctaveNote({ octaves, transpose, count = 1, onTell }: { octaves: number; transpose: number; count?: number; onTell: ((transpose: number) => void) | null }) {
  const t = useT(), next = transpose + OCTAVE * octaves;
  return (
    <p className="wk-note ct-sung-note" data-ct="octave-note">
      <Icon name="info" /> {t('cantorium.row.lies', { count, where: whereWords(t, OCTAVE * octaves) })}
      {onTell !== null && <> <button type="button" className="wk-btn wk-btn-line" onClick={() => onTell(next)} data-ct="octave-tell">{t('cantorium.row.tell', { where: whereWords(t, next) })}</button></>}
    </p>
  );
}

export function SungNotes({ store, trackId, canWrite }: { store: LibraryStore; trackId: string; canWrite: boolean }) {
  const t = useT();
  const index = studioIndex(store), track = index.tracks.get(trackId)?.doc, takes = index.takesOf.get(trackId) ?? [];
  if (track === undefined || takes.length === 0) return null;
  const fail = (e: unknown) => toast(errorWords(e, t), { kind: 'error' });
  const group = (list: readonly Doc<TakeDoc>[], key: (x: Doc<TakeDoc>) => string): Doc<TakeDoc>[][] => {
    const by = new Map<string, Doc<TakeDoc>[]>();
    for (const x of list) by.set(key(x), [...(by.get(key(x)) ?? []), x]);
    return [...by.values()];
  };
  const away = group(takes.filter((x) => (x.doc.analysis?.octave ?? 0) !== 0), (x) => `${x.doc.analysis!.octave}|${sungOf(x.doc, track).transpose ?? 0}`);
  const others = group(takes.filter((x) => !belongs(x.doc, track)), (x) => JSON.stringify(sungOf(x.doc, track)));
  return (
    <>
      {away.map((list) => {
        const first = list[0]!.doc, from = sungOf(first, track).transpose ?? 0, ids = list.map((x) => x.id);
        /* All that belong to the row lie there: then the row itself was chosen wrong, and it follows. */
        const all = from === (track.transpose ?? 0) && takes.filter((x) => belongs(x.doc, track)).every((x) => ids.includes(x.id));
        return <OctaveNote key={ids[0]} octaves={first.analysis!.octave!} transpose={from} count={ids.length} onTell={canWrite ? (transpose) => { void tellTakes(store, trackId, ids, { transpose }, all).catch(fail); } : null} />;
      })}
      {others.map((list) => (
        <p key={list[0]!.id} className="wk-note ct-sung-note" data-ct="sung-otherwise">
          <Icon name="info" /> {t('cantorium.row.otherwise', { count: list.length, as: sungWords(t, index, sungOf(list[0]!.doc, track)) })}
          {canWrite && <> <button type="button" className="wk-btn wk-btn-line" onClick={() => { void tellTakes(store, trackId, list.map((x) => x.id), sungAs(track)).catch(fail); }} data-ct="sung-tell">{t('cantorium.row.tellAll', { count: list.length, as: sungWords(t, index, sungAs(track)) })}</button></>}
        </p>
      ))}
    </>
  );
}
