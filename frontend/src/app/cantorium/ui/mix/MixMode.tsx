/**
 * 2026-12-25 — MIKS, THE MIX MODE OF A SESSION (documentation/CANTORIUM.md "Mix", §6): the transport (play, pause, the place), the
 * loudness of the mix as it plays (integrated LUFS, true peak, what the target did), the target (demo −14 LUFS / −1 dBTP, or master),
 * the "Plik" menu (exports, publishing to the Library, the session as JSON or ZIP, an import), the console — a strip per track and
 * the bus — and, below it, the chain of the chosen strip opened part by part. Every change mixes again in the mix worker and is
 * heard at once, at the same place; the mix document is saved a second after the last change (`useMixer.ts`). The heavy dialogs
 * load when opened. On a phone: play, the faders, mute and solo; the chains wait for a bigger screen (a calm note says so).
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { MenuButton } from '../../../ui/Menu';
import { Segment } from '../../../ui/Segment';
import { useWidth } from '../../../ui/useWidth';
import { fullBus, fullChain } from './chainEdit';
import { BusPanel } from './BusPanel';
import { ChainPanel } from './ChainPanel';
import { Meter, Slider } from './controls';
import { dbText, dbtpText, lufsText, timeText } from './mixWords';
import { Strip } from './Strip';
import { useMixer, type Mixer } from './useMixer';
import { useStudioIndex, type ModeProps } from '../modeProps';
import { rowName } from '../rowNames';
import { useBase } from '../session/baseVoices';
import { baseName, MixGuests } from './MixGuests';
import { sessionPath } from '../paths';
import './mix.css';

const ExportsPanel = lazy(() => import('../exports/ExportsPanel'));
const PublishDialog = lazy(() => import('../exports/PublishDialog'));
const SessionFileDialog = lazy(() => import('../exports/SessionFile'));
const SessionImportDialog = lazy(() => import('../exports/SessionImport').then((m) => ({ default: m.SessionImportDialog })));

type Dialog = 'exports' | 'publish' | 'session' | 'import' | null;

/** Narrower than this (CSS px of the mode's own width): the phone layout. */
const NARROW_PX = 640;

function Transport({ mixer }: { mixer: Mixer }) {
  const t = useT();
  const { player, playing } = mixer;
  const [at, setAt] = useState(0);
  useEffect(() => {
    setAt(player.position);
    if (!playing) return undefined;
    const timer = window.setInterval(() => setAt(player.position), 100);
    return () => window.clearInterval(timer);
  }, [playing, player, mixer.summary]);
  const length = mixer.summary?.seconds ?? 0;
  return (
    <div className="ct-mx-transport">
      <button
        type="button" className="wk-btn ct-mx-play" disabled={length <= 0} data-ct-mx-play={playing ? 'on' : ''}
        aria-label={playing ? t('cantoriumMix.transport.pause') : t('cantoriumMix.transport.play')}
        onClick={() => { if (playing) player.pause(); else void player.play(); }}
      >
        <Icon name={playing ? 'pause' : 'play'} />
        <span>{playing ? t('cantoriumMix.transport.pause') : t('cantoriumMix.transport.play')}</span>
      </button>
      <span className="ct-mx-time" data-ct-mx-time="">{t('cantoriumMix.transport.time', { at: timeText(at), length: timeText(length) })}</span>
      <input
        type="range" className="ct-mx-seek" min={0} max={Math.max(0.1, length)} step={0.1} value={Math.min(at, length)} disabled={length <= 0}
        aria-label={t('cantoriumMix.transport.seek')} aria-valuetext={timeText(at)}
        onChange={(e) => { const v = Number(e.target.value); player.seek(v); setAt(v); }}
      />
    </div>
  );
}

function Loudness({ mixer }: { mixer: Mixer }) {
  const t = useT();
  const s = mixer.summary;
  if (s === null) return <span className="ct-mx-loud" data-ct-mx-loud="">{mixer.ready ? t('cantoriumMix.loud.mixing') : ''}</span>;
  return (
    <span className={`ct-mx-loud${mixer.mixing ? ' is-mixing' : ''}`} aria-busy={mixer.mixing} data-ct-mx-loud="" data-lufs={s.lufs.toFixed(2)} data-tp={s.truePeakDb.toFixed(2)} data-target={s.target}>
      <span className="ct-mx-loud-main">{t('cantoriumMix.loud.line', { lufs: lufsText(t, s.lufs), tp: dbtpText(t, s.truePeakDb) })}</span>
      <span className="ct-mx-quiet">
        {s.target === 'demo'
          ? t('cantoriumMix.loud.demoDid', { gain: dbText(t, s.normalisedDb) })
          : s.peakGainDb < 0 ? t('cantoriumMix.loud.masterDid', { gain: dbText(t, s.peakGainDb) }) : t('cantoriumMix.loud.masterAsIs')}
      </span>
      {/* Mixing again: the figures dim (the bar keeps its height); the words are for screen readers. */}
      <span className="ct-mx-hidden" role="status">{mixer.mixing && <span data-ct-mx-mixing="">{t('cantoriumMix.loud.mixing')}</span>}</span>
    </span>
  );
}

export function MixMode({ me, studio, sessionId, canWrite }: ModeProps) {
  const t = useT();
  const index = useStudioIndex(studio.store);
  const session = index.sessions.get(sessionId);
  if (session === undefined) return <Loading shape="lines" />;
  return <MixScreen key={sessionId} me={me} studio={studio} index={index} sessionId={sessionId} canWrite={canWrite} t={t} />;
}

function MixScreen({ me, studio, index, sessionId, canWrite, t }: Pick<ModeProps, 'me' | 'studio' | 'sessionId' | 'canWrite'> & { index: ReturnType<typeof useStudioIndex>; t: ReturnType<typeof useT> }) {
  const session = index.sessions.get(sessionId)!;
  const tracks = index.tracksOf.get(sessionId) ?? [];
  /* Outside the mixer a row goes by its whole name: voice, singer, octave. */
  const named = tracks.map((tr) => ({ ...tr, doc: { ...tr.doc, name: rowName(t, index, tr.id) } }));
  const mixDoc = index.mixes.get(sessionId)?.doc;
  const mixer = useMixer({ store: studio.store, session, tracks, takes: index.takes, mixDoc, base: useBase(), canWrite, t });
  const [boxRef, width] = useWidth();
  const narrow = width > 0 && width < NARROW_PX;
  const [selected, setSelected] = useState<string>(() => tracks[0]?.id ?? 'bus');
  const [dialog, setDialog] = useState<Dialog>(null);
  /* My tracks and the finished voices of the base beside them. */
  const strips = [...tracks.map((tr) => ({ track: tr, name: rowName(t, index, tr.id) })), ...mixer.guests.map((g) => ({ track: g.track, name: g.now.voice === undefined ? g.track.doc.name : baseName(t, g.now.voice) }))];
  const chosen = strips.find((x) => x.track.id === selected) ?? null;
  const states = mixer.states;
  const unrendered = tracks.filter((tr) => states[tr.id] === 'unrendered' || states[tr.id] === 'rendering').length;

  const menu = [
    { label: t('cantoriumMix.file.exports'), icon: 'download' as const, onSelect: () => setDialog('exports'), disabled: !mixer.ready },
    { label: t('cantoriumMix.file.publish'), icon: 'share' as const, onSelect: () => setDialog('publish'), disabled: !mixer.ready || !canWrite },
    { label: t('cantoriumMix.file.session'), icon: 'archive' as const, onSelect: () => setDialog('session') },
    canWrite && { label: t('cantoriumMix.file.import'), icon: 'upload' as const, onSelect: () => setDialog('import') }
  ];

  return (
    <div className={`ct-mx${narrow ? ' is-narrow' : ''}`} ref={boxRef} data-ct-mx="">
      <div className="ct-mx-bar">
        <Transport mixer={mixer} />
        <Loudness mixer={mixer} />
        <span className="ct-mx-bar-end">
          <Segment
            now={mixer.bus.target} busy={false} onPick={(v) => mixer.setBus({ ...mixer.bus, target: v })}
            options={[{ value: 'demo', label: t('cantoriumMix.target.demo') }, { value: 'master', label: t('cantoriumMix.target.master') }]}
          />
          <MenuButton label={t('cantoriumMix.file.title')} text={t('cantoriumMix.file.title')} icon="file" items={menu} />
        </span>
      </div>

      {mixer.error !== null && <p className="wk-error" role="alert">{mixer.error}</p>}
      {!canWrite && <p className="ct-mx-quiet">{t('cantoriumMix.readOnly')}</p>}
      {unrendered > 0 && <p className="ct-mx-quiet" data-ct-mx-unrendered={unrendered}>{t('cantoriumMix.unrendered', { count: unrendered })}</p>}
      <MixGuests mixer={mixer} tracks={tracks} canWrite={canWrite} />
      {strips.length === 0 && <p className="wk-note">{t('cantoriumMix.noTracks')}</p>}

      {!mixer.ready && strips.length > 0
        ? <Loading shape="list" rows={Math.min(6, strips.length)} />
        : (
          <div className="ct-mx-console" role="group" aria-label={t('cantoriumMix.console')}>
            {strips.map(({ track: tr, name }) => {
              const chain = mixer.chainOf(tr);
              return (
                <Strip
                  key={tr.id} id={tr.id} name={name} role={tr.doc.role} chain={chain} fallbackGain={fullChain(tr.doc.role).gainDb}
                  state={mixer.guests.some((g) => g.track.id === tr.id) && states[tr.id] === 'empty' ? 'silent' : states[tr.id] ?? 'loading'} peakDb={mixer.summary?.tracks[tr.id]?.peakDb ?? null} selected={selected === tr.id} narrow={narrow}
                  meterRef={mixer.meterRef(tr.id)} onChange={(c) => mixer.setChain(tr.id, c)} onSelect={() => setSelected(tr.id)}
                />
              );
            })}
            <div className={`ct-mx-strip is-bus${selected === 'bus' ? ' is-selected' : ''}${narrow ? ' is-row' : ''}`} data-ct-mx-strip="bus" role="group" aria-label={t('cantoriumMix.bus.title')}>
              <button type="button" className="ct-mx-strip-name" onClick={() => setSelected('bus')} aria-pressed={selected === 'bus'} disabled={narrow}>
                <span className="ct-mx-strip-title">{t('cantoriumMix.bus.title')}</span>
                <span className="ct-mx-strip-role">{t(`cantoriumMix.target.${mixer.bus.target}`)}</span>
              </button>
              <span className="ct-mx-state-slot" />
              <div className="ct-mx-strip-body">
                <Meter label={t('cantoriumMix.bus.meter')} refTo={mixer.meterRef('bus')} stereo />
                <Slider
                  label={t('cantoriumMix.strip.gain')} value={mixer.bus.gainDb} min={-12} max={12} step={0.5} shown={dbText(t, mixer.bus.gainDb)}
                  fallback={fullBus().gainDb} vertical={!narrow} onChange={(v) => mixer.setBus({ ...mixer.bus, gainDb: v })}
                />
              </div>
            </div>
          </div>
        )}

      {narrow
        ? <p className="ct-mx-quiet ct-mx-narrow" data-ct-mx-narrow="">{t('cantoriumMix.narrow')}</p>
        : mixer.ready && (selected === 'bus' || chosen === null
          ? <BusPanel bus={mixer.bus} defaults={fullBus()} last={mixer.summary} onChange={mixer.setBus} onReset={mixer.resetBus} />
          : (
            <ChainPanel
              key={chosen.track.id} name={chosen.name} chain={mixer.chainOf(chosen.track)} stats={mixer.summary?.tracks[chosen.track.id]?.stats ?? null}
              defaults={fullChain(chosen.track.doc.role)} hasGrid={session.doc.score !== undefined} onChange={(c) => mixer.setChain(chosen.track.id, c)} onReset={() => mixer.resetChain(chosen.track)}
              model={mixer.modelOf(chosen.track.id)} onModel={(on) => mixer.setModel(chosen.track, on)} onPreview={(k) => { void mixer.preview(chosen.track, k); }}
            />
          ))}

      <Suspense fallback={null}>
        {dialog === 'exports' && <ExportsPanel studio={studio} session={session} tracks={named} takes={index.takes} mixer={mixer} onClose={() => setDialog(null)} />}
        {dialog === 'publish' && <PublishDialog me={me} studio={studio} session={session} tracks={tracks} mixer={mixer} onClose={() => setDialog(null)} />}
        {dialog === 'session' && <SessionFileDialog studio={studio} session={session} onClose={() => setDialog(null)} />}
        {dialog === 'import' && <SessionImportDialog studio={studio} onClose={() => setDialog(null)} onImported={(id) => { setDialog(null); window.location.hash = sessionPath(studio.library.libraryId, id, 'mix'); }} />}
      </Suspense>
    </div>
  );
}
