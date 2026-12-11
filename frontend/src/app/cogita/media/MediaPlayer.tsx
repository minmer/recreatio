/**
 * 2026-12-11 — DER SPIELER EINES MEDIUMS (Ton und Film, documentation/cogita-layers/DESIGN.md §4.2, §5; D22).
 *
 * Die Datei kommt versiegelt in Stücken (`mediaStore.ts` → Service Worker `media-sw.js`, sonst ein Blob). Für das Telefon:
 * - <b>Fortsetzen</b>: `startAt` (der Odcinek kennt seinen Platz); ohne `startAt` merkt sich das Gerät die Stelle je Datei;
 * - <b>Geschwindigkeit</b> 0,75–2 (`rate`/`onRate`; ohne `rate` die zuletzt gewählte des Geräts);
 * - <b>Media Session</b>: Titel auf dem Sperrbildschirm, ▶/⏸, ±Sekunden, Springen — Ton läuft weiter, wenn der Bildschirm
 *   ausgeht, soweit der Browser es erlaubt (kein eigenes Plugin der App, D22);
 * - <b>ohne Netz</b>: was das Gerät hält (`mediaOffline.ts`), spielt der Worker aus dem Cache.
 * Die Baza (Schlüssel, Platz) kommt aus `CogitaContext`.
 */

import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { timeText, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { CogitaContext } from '../ui';
import { mediaSource, rememberMediaAccess } from './mediaStore';
import './media.css';

/** Was der Spieler von aussen steuern lässt (`onReady`) — der Odcinek hält an für eine Frage, springt für „Posłuchaj jeszcze raz". */
export interface MediaControls {
  play(): void;
  pause(): void;
  /** Zu dieser Zeit springen (Sekunden). */
  seek(seconds: number): void;
  /** Die Zeit jetzt (Sekunden). */
  readonly time: () => number;
}

export interface MediaPlayerProps {
  readonly media: MediaDoc;
  readonly kind: 'audio' | 'video';
  /** Wo er beginnt (Sekunden; Fortsetzen). */
  readonly startAt?: number;
  /** Die Geschwindigkeit (0,75–2). */
  readonly rate?: number;
  /** Die Zeit, während er spielt (Sekunden; etwa viermal je Sekunde). */
  readonly onTime: (seconds: number) => void;
  readonly onEnded: () => void;
  /** Der Lernende änderte die Geschwindigkeit. */
  readonly onRate?: (rate: number) => void;
  /** Die Steuerung, sobald das Medium bereit ist. */
  readonly onReady?: (controls: MediaControls) => void;
  /** Titel und Künstler für die Media Session (Sperrbildschirm). */
  readonly title?: string;
  readonly artist?: string;
  /** Gleich spielen (sonst wartet er auf „▶"). */
  readonly autoPlay?: boolean;
}

/** Die Geschwindigkeiten zur Wahl. */
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const BACK = 15;
const AHEAD = 30;

const RATE_KEY = 'recreatio.media.rate';
const posKey = (fileId: string) => `recreatio.media.pos.${fileId}`;

const readStored = (key: string): number | null => {
  try {
    const v = Number(globalThis.localStorage?.getItem(key) ?? '');
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
};
const writeStored = (key: string, v: number | null): void => {
  try {
    if (v === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, String(v));
  } catch { /* ohne Speicher: nur bis zum Neuladen */ }
};

const clampRate = (r: number): number => Math.min(2, Math.max(0.75, r));

/** Den Zugang zu den Schlüsseln aus dem Zusammenhang der Baza anmelden (`mediaStore.ts`) — Spieler und Hochladen tun es. */
export function useMediaAccess(lib: CogitaLibrary | null): void {
  const ctx = useContext(CogitaContext);
  const target = lib ?? ctx?.lib ?? null;
  if (target !== null && ctx !== null) {
    /* Gleich beim Zeichnen (nicht erst im Effekt): der Effekt, der die Datei öffnet, läuft vor dem eines Elternteils. */
    rememberMediaAccess(target, {
      keyOf: target === ctx.lib ? ctx.keyOf : async () => undefined,
      keyIn: ctx.keyIn,
      ...(ctx.seat === undefined ? {} : { seat: ctx.seat }),
      keeps: ctx.who !== null && ctx.who.keyKeeping === 'kept'
    });
  }
}

type MediaSessionish = {
  metadata: unknown;
  playbackState: string;
  setActionHandler(action: string, handler: ((details: { seekTime?: number; seekOffset?: number }) => void) | null): void;
  setPositionState?(state: { duration: number; playbackRate: number; position: number }): void;
};
const session = (): MediaSessionish | null => (typeof navigator !== 'undefined' && 'mediaSession' in navigator ? (navigator as unknown as { mediaSession: MediaSessionish }).mediaSession : null);

export function MediaPlayer({ media, kind, startAt, rate, onTime, onEnded, onRate, onReady, title, artist, autoPlay }: MediaPlayerProps) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const lib = ctx?.lib ?? null;
  useMediaAccess(lib);

  const el = useRef<HTMLMediaElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(media.duration);
  const [ownRate, setOwnRate] = useState<number>(() => clampRate(readStored(RATE_KEY) ?? 1));
  const [waiting, setWaiting] = useState(false);
  const shownRate = clampRate(rate ?? ownRate);
  const fileId = media.file?.file ?? '';

  /* Die letzten Rückrufe — die Ereignisse des Elements hängen nicht an jedem Zeichnen neu. */
  const calls = useRef({ onTime, onEnded, onReady });
  calls.current = { onTime, onEnded, onReady };
  const started = useRef(false);
  const lastSaved = useRef(0);

  /* Die Datei öffnen (Service Worker oder Blob) — und freigeben, wenn ein anderes Medium kommt. */
  useEffect(() => {
    if (lib === null) return undefined;
    let alive = true;
    let release: (() => void) | null = null;
    setUrl(null);
    setFailed(null);
    started.current = false;
    mediaSource(lib, media).then((s) => {
      if (!alive) { s.release(); return; }
      release = () => s.release();
      setUrl(s.url);
    }, (error: unknown) => {
      if (alive) setFailed(error instanceof Error && error.message !== '' ? error.message : t('cogitaMedia.player.failed'));
    });
    return () => { alive = false; release?.(); };
  }, [lib, fileId, media.file?.library]);

  const controls = useCallback((): MediaControls => ({
    play: () => { void el.current?.play().catch(() => undefined); },
    pause: () => el.current?.pause(),
    seek: (seconds: number) => {
      const m = el.current;
      if (m === null) return;
      const end = Number.isFinite(m.duration) ? m.duration : Infinity;
      m.currentTime = Math.max(0, Math.min(seconds, end));
    },
    time: () => el.current?.currentTime ?? 0
  }), []);

  useEffect(() => { if (el.current !== null) el.current.playbackRate = shownRate; }, [shownRate, url]);

  const remember = (seconds: number, force = false) => {
    if (startAt !== undefined || fileId === '') return;
    if (!force && Math.abs(seconds - lastSaved.current) < 5) return;
    lastSaved.current = seconds;
    writeStored(posKey(fileId), seconds > 3 ? seconds : null);
  };

  const onLoaded = () => {
    const m = el.current;
    if (m === null || started.current) return;
    started.current = true;
    if (Number.isFinite(m.duration)) setDuration(m.duration);
    m.playbackRate = shownRate;
    const from = startAt ?? readStored(posKey(fileId)) ?? 0;
    if (from > 0 && (!Number.isFinite(m.duration) || from < m.duration - 1)) m.currentTime = from;
    calls.current.onReady?.(controls());
    if (autoPlay === true) void m.play().catch(() => undefined);
  };

  const positionState = () => {
    const m = el.current;
    const ms = session();
    if (m === null || ms?.setPositionState === undefined || !Number.isFinite(m.duration) || m.duration <= 0) return;
    try { ms.setPositionState({ duration: m.duration, playbackRate: m.playbackRate, position: Math.min(m.currentTime, m.duration) }); } catch { /* ältere Browser */ }
  };

  /* Media Session: der Sperrbildschirm und die Tasten am Kopfhörer. */
  useEffect(() => {
    const ms = session();
    if (ms === null || url === null) return undefined;
    const Meta = (globalThis as { MediaMetadata?: new (init: Record<string, unknown>) => unknown }).MediaMetadata;
    if (Meta !== undefined) ms.metadata = new Meta({ title: title ?? media.name, artist: artist ?? '', album: '' });
    const c = controls();
    const handlers: [string, (d: { seekTime?: number; seekOffset?: number }) => void][] = [
      ['play', () => c.play()],
      ['pause', () => c.pause()],
      ['seekbackward', (d) => c.seek(c.time() - (d.seekOffset ?? BACK))],
      ['seekforward', (d) => c.seek(c.time() + (d.seekOffset ?? AHEAD))],
      ['seekto', (d) => { if (typeof d.seekTime === 'number') c.seek(d.seekTime); }]
    ];
    for (const [action, fn] of handlers) { try { ms.setActionHandler(action, fn); } catch { /* nicht jede Aktion überall */ } }
    return () => {
      for (const [action] of handlers) { try { ms.setActionHandler(action, null); } catch { /* s. o. */ } }
      ms.playbackState = 'none';
    };
  }, [url, title, artist, media.name, controls]);

  const changeRate = (r: number) => {
    const next = clampRate(r);
    if (rate === undefined) setOwnRate(next);
    writeStored(RATE_KEY, next);
    if (el.current !== null) el.current.playbackRate = next;
    onRate?.(next);
  };

  const toggle = () => {
    const m = el.current;
    if (m === null) return;
    if (m.paused) void m.play().catch(() => undefined); else m.pause();
  };

  const elementProps = {
    src: url ?? undefined,
    preload: 'metadata' as const,
    onLoadedMetadata: onLoaded,
    onDurationChange: () => { const m = el.current; if (m !== null && Number.isFinite(m.duration)) setDuration(m.duration); },
    onTimeUpdate: () => {
      const m = el.current;
      if (m === null) return;
      setTime(m.currentTime);
      calls.current.onTime(m.currentTime);
      remember(m.currentTime);
      positionState();
    },
    onPlay: () => { setPlaying(true); const ms = session(); if (ms !== null) ms.playbackState = 'playing'; },
    onPause: () => { setPlaying(false); remember(el.current?.currentTime ?? 0, true); const ms = session(); if (ms !== null) ms.playbackState = 'paused'; },
    onWaiting: () => setWaiting(true),
    onPlaying: () => setWaiting(false),
    onCanPlay: () => setWaiting(false),
    onEnded: () => { setPlaying(false); remember(0, true); calls.current.onEnded(); },
    onError: () => setFailed(t('cogitaMedia.player.failed'))
  };

  if (lib === null) return <div className="cg-media-player is-failed" role="status">{t('cogitaMedia.player.noBase')}</div>;
  if (media.file === undefined) return <div className="cg-media-player is-failed" role="status">{t('cogitaMedia.player.noFile', { name: media.name })}</div>;

  const end = duration ?? media.duration ?? 0;
  return (
    <div className={`cg-media-player is-${kind}`} data-media-player={media.id} data-media-kind={kind} data-playing={playing ? '' : undefined}>
      {kind === 'video'
        ? <video ref={(n) => { el.current = n; }} className="cg-media-video" playsInline {...elementProps} />
        : <audio ref={(n) => { el.current = n; }} {...elementProps} />}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {url === null && failed === null && <p className="cg-media-status" role="status">{t('cogitaMedia.player.opening')}</p>}
      <div className="cg-media-bar">
        <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={url === null} onClick={() => { const c = controls(); c.seek(c.time() - BACK); }}
          aria-label={t('cogitaMedia.player.back', { n: BACK })} title={t('cogitaMedia.player.back', { n: BACK })}>
          <Icon name="undo" /><span className="cg-media-step">{BACK}</span>
        </button>
        <button type="button" className="wk-btn cg-media-play" disabled={url === null} onClick={toggle} aria-label={t(playing ? 'cogitaMedia.player.pause' : 'cogitaMedia.player.play')}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={url === null} onClick={() => { const c = controls(); c.seek(c.time() + AHEAD); }}
          aria-label={t('cogitaMedia.player.ahead', { n: AHEAD })} title={t('cogitaMedia.player.ahead', { n: AHEAD })}>
          <span className="cg-media-step">{AHEAD}</span><Icon name="redo" />
        </button>
        <input type="range" className="cg-media-seek" min={0} max={Math.max(1, end)} step={1} value={Math.min(time, Math.max(1, end))} disabled={url === null || end <= 0}
          onChange={(e) => controls().seek(Number(e.target.value))} aria-label={t('cogitaMedia.player.position')}
          aria-valuetext={t('cogitaMedia.player.timeOf', { time: timeText(Math.floor(time)), end: timeText(Math.floor(end)) })} />
        <span className="cg-media-time" aria-hidden="true">{timeText(Math.floor(time))}{end > 0 ? ` / ${timeText(Math.floor(end))}` : ''}</span>
        <select className="cg-media-rate" value={String(shownRate)} onChange={(e) => changeRate(Number(e.target.value))} aria-label={t('cogitaMedia.player.rate')}>
          {RATES.map((r) => <option key={r} value={String(r)}>{t('cogitaMedia.player.rateValue', { rate: r.toLocaleString(t.locale) })}</option>)}
        </select>
        {kind === 'video' && (
          <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" disabled={url === null} onClick={() => { void (el.current as HTMLVideoElement | null)?.requestFullscreen?.().catch(() => undefined); }}
            aria-label={t('cogitaMedia.player.fullscreen')} title={t('cogitaMedia.player.fullscreen')}>
            <Icon name="fit" />
          </button>
        )}
      </div>
      {waiting && playing && <p className="cg-media-status" role="status">{t('cogitaMedia.player.buffering')}</p>}
    </div>
  );
}
