/**
 * 2026-12-26 — „REŻYSERKA”, THE CONTROL ROOM (documentation/CANTORIUM.md "Control room"): the first screen of a voice, which answers one
 * question — what next? The frame holds the voices, who sounds with the voice, and the one Undo; inside it the map with the next step
 * (`HomeView`), the listening pass (`ListenPass`), the marks one by one (`MarkCards`), two versions and one question
 * (`QuestionCards`), and singing again (`RetakeRoom`). Which screen is open is in the address (`…/rezyserka/<voice>/<screen>`),
 * so Back leads to the map and leaving in the middle loses nothing: every step is already written.
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { toast } from '../../../ui/dialogs';
import { ProgressRing } from '../../../ui/ProgressRing';
import { Segment } from '../../../ui/Segment';
import { detectCaps } from '../../engine/caps';
import { sessionTracks } from '../../store/sessions';
import { errorWords } from '../errors';
import { useStudioIndex, type ModeProps } from '../modeProps';
import { sessionPath } from '../paths';
import { rowsOfVoice } from '../../store/sung';
import { SungNotes } from '../record/SungNotes';
import { rowName } from '../rowNames';
import { restore, resume } from '../record/undecided';
import { scoreSeconds, timelineOf, useSessionScore } from '../session/sessionScore';
import { transportOf } from '../session/transport';
import { voiceClass, voiceSlot } from '../voices';
import { useSound } from './Card';
import { HomeView } from './HomeView';
import { ListenPass } from './ListenPass';
import { MarkCards } from './MarkCards';
import { QuestionCards } from './QuestionCards';
import { RetakeRoom } from './RetakeRoom';
import { ControlRoom, type RoomView } from './room';
import { heardSources, useBase } from '../session/baseVoices';
import { RoomSound, type Company } from './roomSound';
import './regie.css';

/** The screens and their address words. */
const SCREENS = { listen: 'odsluch', marks: 'uwagi', questions: 'pytania', retakes: 'powtorki' } as const;
export type Screen = keyof typeof SCREENS | 'home';
const screenOf = (word: string | undefined): Screen => (Object.keys(SCREENS) as (keyof typeof SCREENS)[]).find((k) => SCREENS[k] === word) ?? 'home';

/** What every screen gets. */
export interface ScreenProps {
  readonly room: ControlRoom;
  readonly sound: RoomSound;
  readonly view: RoomView;
  readonly phone: boolean;
  readonly canWrite: boolean;
  readonly go: (screen: Screen) => void;
  /** The editor at a session time; null: not on this device. */
  readonly edit: ((at: number) => void) | null;
  readonly fail: (e: unknown) => void;
  readonly mode: ModeProps;
}

export function RegieMode(props: ModeProps) {
  const { studio, sessionId, trail, canWrite } = props;
  const t = useT();
  const store = studio.store;
  const index = useStudioIndex(store);
  const session = index.sessions.get(sessionId)?.doc ?? null;
  const tracks = sessionTracks(store, sessionId);
  const track = tracks.find((x) => x.id === trail[0]) ?? tracks.find((x) => x.doc.takes.length > 0) ?? tracks[0];
  const trackId = track?.id ?? null;
  const screen = screenOf(trail[1]);
  const load = useSessionScore(store, session);
  const score = load.state === 'ready' ? load.score : null;
  const timeline = useMemo(() => (session === null ? null : timelineOf(session, score)), [session, score]);
  const end = session === null || session.mode === 'free' || score === null || timeline === null ? Number.POSITIVE_INFINITY : scoreSeconds(timeline);
  const phone = useMemo(() => detectCaps().phone, []);
  const a4 = session?.settings.a4 ?? 440;

  const [kit, setKit] = useState<{ readonly room: ControlRoom; readonly sound: RoomSound } | null>(null);
  useEffect(() => {
    if (trackId === null || timeline === null) { setKit(null); return undefined; }
    const room = new ControlRoom(store, sessionId, trackId, timeline, end, canWrite, score), sound = new RoomSound(store, sessionId, trackId, score, a4);
    setKit({ room, sound });
    return () => { room.dispose(); sound.dispose(); };
  }, [store, sessionId, trackId, timeline, end, canWrite, score, a4]);

  /* The others are also the finished voices of the base that are heard here. */
  const base = useBase(), heard = [...base.heard].join(' ');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `heard` names them
  useEffect(() => { kit?.sound.setBase(heardSources(base)); }, [kit, heard]);

  const lib = studio.library.libraryId;
  const go = useCallback((to: Screen) => {
    if (trackId === null) return;
    window.location.hash = to === 'home' ? sessionPath(lib, sessionId, 'regie', trackId) : sessionPath(lib, sessionId, 'regie', trackId, SCREENS[to]);
  }, [lib, sessionId, trackId]);

  if (session === null || track === undefined) return <p className="wk-empty">{t('cantoriumRegie.noVoice')}</p>;
  return (
    <div className="ct-rg" data-ct="regie" data-screen={screen}>
      {screen === 'home' && <SungNotes store={store} trackId={track.id} canWrite={canWrite} />}
      {tracks.length > 1 && screen !== 'home' && rowsOfVoice(index, track.id).length > 1 && <p className="ct-quiet" data-ct="rg-whose">{rowName(t, index, track.id)}</p>}
      {tracks.length > 1 && screen === 'home' && (
        <nav className="ct-rg-voices" aria-label={t('cantoriumRegie.voices')}>
          {tracks.map((x, i) => (
            <a key={x.id} className={`ct-rg-voice ${voiceClass(voiceSlot(x.doc, i))}`} href={sessionPath(lib, sessionId, 'regie', x.id)} aria-current={x.id === trackId ? 'page' : undefined}>
              <span className="ct-swatch" aria-hidden="true" /> {rowName(t, index, x.id)}
            </a>
          ))}
        </nav>
      )}
      {kit === null || kit.room.trackId !== trackId ? <Loading shape="lab" /> : <Inside kit={kit} screen={screen} phone={phone} go={go} mode={props} />}
    </div>
  );
}

function Inside({ kit, screen, phone, go, mode }: { kit: { readonly room: ControlRoom; readonly sound: RoomSound }; screen: Screen; phone: boolean; go: (to: Screen) => void; mode: ModeProps }) {
  const t = useT();
  const { room, sound } = kit;
  useSyncExternalStore(room.subscribe, room.version, room.version);
  useSound(sound);
  const view = room.view();
  /* Recordings that still wait for a word, and kept ones that are not uploaded yet. */
  useEffect(() => {
    const { studio, sessionId, canWrite } = mode;
    void restore(studio.store, sessionId, canWrite);
    const on = () => { if (canWrite) void resume(studio.store, sessionId); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [mode.studio.store, mode.sessionId, mode.canWrite]); // eslint-disable-line react-hooks/exhaustive-deps
  const fail = useCallback((e: unknown) => toast(errorWords(e, t), { kind: 'error' }), [t]);

  /* Another screen: what played stops. */
  useEffect(() => () => sound.stop(), [sound, screen]);

  const last = view?.review.undo[view.review.undo.length - 1];
  const undo = useCallback(() => {
    if (!mode.canWrite) return;
    sound.stop();
    room.undo().then((u) => {
      if (u === null) return;
      const key = u.kept.length === 0 ? 'cantoriumRegie.undo.done' : 'cantoriumRegie.undo.kept';
      toast(t(key, { step: t(`cantoriumRegie.step.${u.label}`) }), { kind: 'ok' });
    }, fail);
  }, [room, sound, mode.canWrite, t, fail]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(e.target.tagName))) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [undo]);

  const { studio, sessionId } = mode;
  const edit = useMemo(() => (phone ? null : (at: number) => {
    transportOf(sessionId).seek(at);
    window.location.hash = sessionPath(studio.library.libraryId, sessionId, 'edit', room.trackId);
  }), [phone, sessionId, studio, room]);

  if (room.failed !== null && view === null) {
    return <p className="wk-error" role="alert">{t('cantoriumRegie.failed', { why: errorWords(room.failed, t) })} <button type="button" className="wk-link-btn" onClick={() => room.again()}>{t('cantoriumRegie.again')}</button></p>;
  }
  if (view === null) {
    const p = room.progress();
    return <div className="ct-rg-wait"><ProgressRing done={Math.round(p.done * 100)} total={Math.max(1, p.total) * 100} label={t('cantoriumRegie.listening')} /></div>;
  }
  const props: ScreenProps = { room, sound, view, phone, canWrite: mode.canWrite, go, edit, fail, mode };
  const companies = [{ value: 'alone' as const, label: t('cantoriumRegie.company.alone') }, { value: 'choir' as const, label: t('cantoriumRegie.company.choir') }];
  return (
    <>
      <div className="ct-rg-bar">
        {screen !== 'home' && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => go('home')} data-ct="rg-map"><Icon name="back" /> {t('cantoriumRegie.toMap')}</button>}
        {sound.hasCompany() && <Segment<Company> busy={false} now={sound.companyNow()} options={companies} onPick={(c) => sound.setCompany(c)} />}
        {mode.canWrite && (
          <button type="button" className="wk-btn wk-btn-quiet ct-rg-undo" disabled={last === undefined} onClick={undo} data-ct="rg-undo">
            <Icon name="undo" /> {last === undefined ? t('cantoriumRegie.undo.none') : t('cantoriumRegie.undo.step', { step: t(`cantoriumRegie.step.${last.label}`) })}
          </button>
        )}
      </div>
      {screen === 'listen' ? <ListenPass {...props} />
        : screen === 'marks' ? <MarkCards {...props} />
          : screen === 'questions' ? <QuestionCards {...props} />
            : screen === 'retakes' ? <RetakeRoom {...props} />
              : <HomeView {...props} />}
    </>
  );
}
