/**
 * 2026-12-27 — RECORDINGS OF THIS VOICE THAT WAIT (documentation/CANTORIUM.md "Keep or discard"): what a closed tab left, and what was
 * discarded a moment ago. A few words sung again are heard in their place, and go there when they are kept.
 */

import { useCallback } from 'react';
import { useT } from '../../../core/i18n';
import { toast } from '../../../ui/dialogs';
import { UndecidedBox } from '../record/Decide';
import type { Undecided, UndecidedLane } from '../record/undecided';
import type { ScreenProps } from './RegieMode';

export function Waiting({ room, sound, view, canWrite, fail, mode }: ScreenProps) {
  const t = useT();
  const play = useCallback((g: Undecided, l: UndecidedLane) => {
    const what = `waits:${l.id}`, words = g.about.words, mono = l.channels[0];
    if (sound.what === what) { sound.stop(); return; }
    sound.withOthers(true);
    if (words === undefined || view.words.length === 0) {
      if (mono !== undefined) sound.playPair(what, mono, mono, { sr: g.take.sr, from: l.at, to: l.at + mono.length / g.take.sr }, 0, false).catch(fail);
      return;
    }
    const range = room.wordsAt(words.from, words.to);
    room.withWords(range, l.id).then((c) => c ?? room.alone(range, l.id)).then((c) => room.hear(c, room.around(range))).then((pair) => sound.playPair(what, pair.a, pair.b, pair, 1, true)).catch(fail);
  }, [room, sound, view, fail]);
  const placed = (g: Undecided, ids: readonly string[]) => {
    const words = g.about.words, id = ids[0];
    sound.stop();
    if (words === undefined || id === undefined) return;
    void (async () => {
      await room.judged(id);
      const range = room.wordsAt(words.from, words.to), choice = await room.withWords(range, id);
      if (choice === null) { await room.quietly(room.known()); toast(t('cantoriumRegie.retake.noJoin'), { kind: 'ok' }); return; }
      await room.putWords(room.retakeAt(range), choice, 1);
      toast(t('cantoriumRegie.retake.placed'), { kind: 'ok' });
    })().catch(fail);
  };
  return <UndecidedBox store={mode.studio.store} session={mode.sessionId} track={room.trackId} playing={sound.what?.startsWith('waits:') === true ? sound.what.slice(6) : null} onPlay={play} canWrite={canWrite} onKept={placed} />;
}
