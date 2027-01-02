/**
 * DAS NAGRANIE EINES WYGŁOSZENIE (2026-12-20) — eine Datei dieses Skryptorium (versiegelt: sie wird erst auf ein Tippen geholt
 * und im Browser geöffnet) oder eine Adresse (Datei im Netz: spielt hier; YouTube, Vimeo: öffnet sich an der Stelle).
 *
 * Die Zeiten — im Transkript, an Berichtigungen — gelten für das erste Nagranie; weitere (ein zweiter Mitschnitt, das Video)
 * stehen darunter. `usePlayer` ist der Griff für alle, die springen oder die Zeit nehmen wollen.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';

import { isPiecedRef } from '../../cogita/media/fileLimit';
import { useRated } from '../../cogita/media/rate';
import { SpeedButton } from '../../cogita/media/SpeedButton';
import { useT } from '../../core/i18n';
import { str, type EntryData } from '../../library/libraryKinds';
import { mediaOf } from '../../library/music';
import { MediaPlayer } from '../SermonParts';
import { mediaFile, timeLink, timeText } from '../sermon';
import { recordingsOf } from './sermonModel';

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;
export type OpenFile = (ref: MediaRef) => Promise<string | null>;

interface Track { readonly key: string; readonly label: string; readonly file: MediaRef | null; readonly url: string; readonly kind: 'audio' | 'video' }

export function tracksOf(data: EntryData): Track[] {
  const out: Track[] = recordingsOf(data).flatMap((r, i) => {
    const file = mediaOf(r.file);
    return file === null ? [] : [{ key: str(r, 'id') || `f${i}`, label: str(r, 'label').trim(), file, url: '', kind: (file.mime ?? '').startsWith('video') ? 'video' as const : 'audio' as const }];
  });
  for (const kind of ['audio', 'video'] as const) {
    const url = str(data, kind).trim();
    if (url !== '') out.push({ key: kind, label: '', file: null, url, kind });
  }
  return out;
}

/** Worin man springen kann: eine Datei, oder eine Seite, die eine Stelle in ihrer Adresse kennt. */
const jumps = (x: Track): boolean => x.file !== null || mediaFile(x.url) !== null || timeLink(x.url, 0) !== null;

export interface PlayerHandle {
  readonly media: MutableRefObject<HTMLMediaElement | null>;
  /** Springen — lädt das Nagranie, wenn es noch nicht da ist. `false`: hier ist nichts, worin man springen könnte. */
  readonly seek: (seconds: number) => boolean;
  /** Wo es gerade steht — `null`: es spielt nichts hier. */
  readonly now: () => number | null;
  /** Eine Stelle, die wartet, bis das Nagranie da ist. */
  readonly wanted: number | null;
  readonly clear: () => void;
}

export function usePlayer(data: EntryData): PlayerHandle {
  const media = useRef<HTMLMediaElement | null>(null);
  const [wanted, setWanted] = useState<number | null>(null);
  const lead = tracksOf(data).find(jumps);
  const url = lead === undefined || lead.file !== null ? '' : lead.url;
  const hosted = lead !== undefined && lead.file !== null;
  const seek = useCallback((seconds: number): boolean => {
    const el = media.current;
    if (el !== null && el.isConnected) {
      el.currentTime = seconds;
      void el.play().catch(() => undefined);
      return true;
    }
    if (hosted) { setWanted(seconds); return true; }
    const link = url === '' ? null : timeLink(url, seconds);
    if (link === null) return false;
    window.open(link, '_blank', 'noopener,noreferrer');
    return true;
  }, [hosted, url]);
  const now = useCallback(() => (media.current === null || !media.current.isConnected ? null : media.current.currentTime), []);
  const clear = useCallback(() => setWanted(null), []);
  return useMemo(() => ({ media, seek, now, wanted, clear }), [seek, now, wanted, clear]);
}

export function SermonPlayer({ data, player, openFile, onTime, onPlaying, from = null }: {
  data: EntryData;
  player: PlayerHandle;
  openFile: OpenFile;
  onTime?: (seconds: number) => void;
  /** 2026-12-23 — the lead recording started or stopped (the page's `PlayerBus` follows it). */
  onPlaying?: (playing: boolean) => void;
  /** 2026-12-26 — where the lead recording begins when it is started here (a sentence that was found); else at its beginning. */
  from?: number | null;
}) {
  const t = useT();
  const tracks = tracksOf(data);
  const lead = tracks.find(jumps);
  if (tracks.length === 0) return null;
  return (
    <div className="sm-player" data-sermon-player="">
      {tracks.map((x) => {
        const first = x === lead || (lead !== undefined && x.key === lead.key);
        const ref = first ? player.media : undefined;
        return (
          <div key={x.key} className="sm-track">
            {x.label !== '' && <span className="sm-track-label">{x.label}</span>}
            {x.file !== null
              ? <FilePlayer key={x.file.file} file={x.file} video={x.kind === 'video'} openFile={openFile} media={ref} start={first ? player.wanted : null} from={first ? from : null} onStarted={player.clear} onTime={first ? onTime : undefined} onPlaying={first ? onPlaying : undefined} />
              : <UrlPlayer url={x.url} kind={x.kind} media={ref} from={first ? from : null} onTime={first ? onTime : undefined} onPlaying={first ? onPlaying : undefined} />}
          </div>
        );
      })}
      {/* an address that opens elsewhere has its own speed there */}
      {tracks.some((x) => x.file !== null || mediaFile(x.url) !== null) && <p className="sm-speed"><SpeedButton /></p>}
      {lead === undefined && <p className="wk-note">{t('sermons.player.external')}</p>}
    </div>
  );
}

function UrlPlayer({ url, kind, media, onTime, onPlaying, from }: { url: string; from: number | null; kind: 'audio' | 'video'; media?: MutableRefObject<HTMLMediaElement | null>; onTime?: (seconds: number) => void; onPlaying?: (playing: boolean) => void }) {
  useEffect(() => {
    const el = media?.current;
    if (el === null || el === undefined || (onTime === undefined && onPlaying === undefined)) return undefined;
    const tick = () => onTime?.(el.currentTime);
    const on = () => onPlaying?.(true);
    const off = () => onPlaying?.(false);
    el.addEventListener('timeupdate', tick);
    el.addEventListener('play', on);
    el.addEventListener('pause', off);
    el.addEventListener('ended', off);
    return () => { el.removeEventListener('timeupdate', tick); el.removeEventListener('play', on); el.removeEventListener('pause', off); el.removeEventListener('ended', off); };
  }, [media, onTime, onPlaying, url]);
  useEffect(() => {
    const el = media?.current;
    if (el === null || el === undefined || from === null) return undefined;
    const go = () => { if (el.currentTime < 0.5) el.currentTime = from; };
    if (el.readyState >= 1) go();
    el.addEventListener('loadedmetadata', go);
    return () => el.removeEventListener('loadedmetadata', go);
  }, [media, from, url]);
  return <MediaPlayer url={from === null ? url : timeLink(url, from) ?? url} kind={kind} media={media} />;
}

/** Eine versiegelte Datei: geholt auf ein Tippen (ein Nagranie hat leicht 30 MB), dann spielt sie und springt. */
function FilePlayer({ file, video, openFile, media, start, from, onStarted, onTime, onPlaying }: {
  file: MediaRef;
  video: boolean;
  openFile: OpenFile;
  media?: MutableRefObject<HTMLMediaElement | null>;
  start: number | null;
  from: number | null;
  onStarted: () => void;
  onTime?: (seconds: number) => void;
  onPlaying?: (playing: boolean) => void;
}) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const at = useRef<number | null>(null);
  const keep = useRated<HTMLMediaElement>(media);
  const load = useCallback((from: number | null) => {
    at.current = from;
    setState('loading');
    openFile(file).then((found) => { if (found === null) setState('failed'); else { setUrl(found); setState('idle'); } }, () => setState('failed'));
  }, [file, openFile]);
  /*
   * 2026-12-23 — ein langes Nagranie (in Stücken) spielt über den Service Worker in Bereichen: springen holt nur die Stücke an der
   * Stelle. Schliesst der Spieler, wird der Strom freigegeben.
   */
  const pieced = isPiecedRef(file);
  useEffect(() => {
    if (url === null || !pieced) return undefined;
    return () => { void import('../../cogita/media/mediaStore').then((m) => m.releaseSource(url), () => undefined); };
  }, [url, pieced]);
  useEffect(() => {
    if (start === null || url !== null || state === 'loading') return;
    load(start);
    onStarted();
  }, [start, url, state, load, onStarted]);

  if (url === null) {
    return (
      <p className="sm-load">
        <button type="button" className="wk-btn" disabled={state === 'loading'} onClick={() => load(from ?? 0)} data-sermon-play="">
          {state === 'loading' ? t('sermons.player.loading') : from !== null && from > 0 ? t('sentence.listenFrom', { time: timeText(from) }) : video ? t('sermons.player.watch') : t('sermons.player.listen')}
        </button>
        {state === 'failed' && <span className="wk-error">{t('sermons.player.failed')}</span>}
      </p>
    );
  }
  const shared = {
    controls: true, preload: 'auto' as const, src: url,
    onLoadedMetadata: (e: { currentTarget: HTMLMediaElement }) => {
      const el = e.currentTarget;
      if (at.current !== null && at.current > 0) el.currentTime = at.current;
      at.current = null;
      void el.play().catch(() => undefined);
    },
    onTimeUpdate: (e: { currentTarget: HTMLMediaElement }) => onTime?.(e.currentTarget.currentTime),
    onPlay: () => onPlaying?.(true),
    onPause: () => onPlaying?.(false),
    onEnded: () => onPlaying?.(false)
  };
  return video ? <video ref={keep} className="lib-video" {...shared} /> : <audio ref={keep} className="lib-audio" {...shared} />;
}
