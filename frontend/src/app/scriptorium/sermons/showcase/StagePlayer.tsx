/**
 * THE PLAYER OF THE LARGE SERMON (2026-12-28): one button, one line, the time. It fulfils the same handle as the player of the sermon page
 * (`usePageBus`), so the board that is opened below it follows the recording. The recording is fetched at the first press; its length is known
 * before, where the file or the delivery names it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { isPiecedRef } from '../../../cogita/media/fileLimit';
import { useRated } from '../../../cogita/media/rate';
import { SpeedButton } from '../../../cogita/media/SpeedButton';
import { useT } from '../../../core/i18n';
import type { EntryData } from '../../../library/libraryKinds';
import { Icon } from '../../../ui/icons';
import { mediaFile, timeText } from '../../sermon';
import type { PageBus } from '../page/pagePlayer';
import { tracksOf, type OpenFile } from '../SermonPlayer';

export type Lead = ReturnType<typeof tracksOf>[number];

/** What one press can start here: `sound` — in place; `picture` — a film, on the page of the sermon; `outside` — a page of its own. */
export function leadOfRecording(data: EntryData): { readonly kind: 'sound' | 'picture' | 'outside'; readonly track: Lead } | null {
  const tracks = tracksOf(data);
  const here = tracks.filter((x) => x.file !== null || mediaFile(x.url) !== null);
  const sound = here.find((x) => (x.file !== null ? x.kind === 'audio' : mediaFile(x.url) === 'audio'));
  /* the times of a sermon belong to its first recording: another one is not played in its place */
  if (sound !== undefined && sound === here[0]) return { kind: 'sound', track: sound };
  if (here[0] !== undefined) return { kind: 'picture', track: here[0] };
  return tracks[0] === undefined ? null : { kind: 'outside', track: tracks[0] };
}

export function StagePlayer({ track, page, openFile, length, title, quiet }: {
  track: Lead;
  page: PageBus;
  openFile: OpenFile;
  /** Seconds, where they are known before the recording is there. */
  length: number | null;
  title: string;
  /** The gallery is not seen (a sermon is open): nothing plays behind it. */
  quiet: boolean;
}) {
  const t = useT();
  const { player, onTime, onPlaying } = page;
  const { file } = track;
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [real, setReal] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const begin = useRef(0);
  const whole = real ?? length;

  const load = useCallback((from: number) => {
    begin.current = from;
    setSeconds(from);
    setState('loading');
    if (file === null) { setUrl(track.url); return; }
    openFile(file).then((found) => { if (found === null) setState('failed'); else setUrl(found); }, () => setState('failed'));
  }, [file, track.url, openFile]);

  /* a long recording comes in pieces through the service worker: let its stream go when the player goes */
  const pieced = file !== null && isPiecedRef(file);
  useEffect(() => {
    if (url === null || !pieced) return undefined;
    return () => { void import('../../../cogita/media/mediaStore').then((m) => m.releaseSource(url), () => undefined); };
  }, [url, pieced]);

  /* a place on the board asks for a second before the recording is there */
  const { wanted, clear, media } = player;
  const keep = useRated<HTMLAudioElement>(media);
  useEffect(() => { if (wanted === null || url !== null || state === 'loading') return; load(wanted); clear(); }, [wanted, url, state, load, clear]);
  useEffect(() => { if (quiet) media.current?.pause(); }, [quiet, media]);

  const press = () => {
    const el = media.current;
    if (state === 'loading') return;
    if (url === null || el === null || state === 'failed') { setRound((n) => n + 1); load(seconds); return; }
    if (el.paused) void el.play().catch(() => undefined); else el.pause();
  };
  const move = (to: number) => {
    setSeconds(to);
    if (url !== null && media.current !== null && state === 'idle') { media.current.currentTime = to; onTime(to); } else begin.current = to;
  };

  const loading = state === 'loading';
  return (
    <div className="ss-player" role="group" aria-label={t('sermonShowcase.player.label', { title })} data-show-player={loading ? 'loading' : state === 'failed' ? 'failed' : playing ? 'playing' : 'idle'}>
      <button type="button" className="wk-btn ss-play" onClick={press} aria-busy={loading || undefined} data-show-play=""
        aria-label={loading ? t('sermonShowcase.player.loading') : playing ? t('sermonShowcase.player.pause') : t('sermonShowcase.player.play')}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <div className="ss-line">
        <input type="range" min={0} max={Math.max(1, Math.round(whole ?? 1))} step={1} value={Math.min(Math.round(seconds), Math.round(whole ?? 1))} disabled={whole === null}
          aria-label={t('sermonShowcase.player.position')} aria-valuetext={whole === null ? undefined : t('sermonShowcase.player.at', { time: timeText(seconds), length: timeText(whole) })}
          onKeyDown={(e) => { const by = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10 }[e.key]; if (by === undefined || whole === null) return; e.preventDefault(); move(Math.max(0, Math.min(whole, seconds + by))); }}
          onChange={(e) => move(Number(e.target.value))} />
        <div className="ss-foot"><p className="ss-time" role="status">
          {state === 'failed' ? t('sermonShowcase.player.failed') : loading ? t('sermonShowcase.player.loading')
            : whole === null ? t('sermonShowcase.player.listen') : <span aria-hidden="true">{playing || seconds > 0 ? `${timeText(seconds)} / ${timeText(whole)}` : timeText(whole)}</span>}
        </p><SpeedButton /></div>
      </div>
      {url !== null && (
        <audio key={round} ref={keep} src={url} preload="auto"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration)) setReal(el.duration);
            if (begin.current > 0) el.currentTime = begin.current;
            setState('idle');
            if (!quiet) void el.play().catch(() => undefined);
          }}
          onDurationChange={(e) => { if (Number.isFinite(e.currentTarget.duration)) setReal(e.currentTarget.duration); }}
          onTimeUpdate={(e) => { setSeconds(e.currentTarget.currentTime); onTime(e.currentTarget.currentTime); }}
          onPlay={() => { setPlaying(true); onPlaying(true); }} onPause={() => { setPlaying(false); onPlaying(false); }} onEnded={() => { setPlaying(false); onPlaying(false); }}
          onError={() => { setState('failed'); setPlaying(false); onPlaying(false); }} />
      )}
    </div>
  );
}
