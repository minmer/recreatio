/**
 * 2026-12-25 — THE SESSION SCREEN (documentation/CANTORIUM.md "Where it lives", order §7): one frame for the modes of a
 * session — Nagrywanie (`record/RecordMode.tsx`), Reżyserka (`regie/RegieMode.tsx`, with its own player), Edycja (`edit/EditMode.tsx`) and Miks (`mix/MixMode.tsx`), each loaded lazily —
 * with the session's head (title, work · number, the score's file and version), a warning when the Library holds a newer version of
 * the score than the one recorded against (`store/refs.ts` `onCurrentScore`, with the choice to switch), the tabs (the M4 marker),
 * the settings, and the transport bar every mode shares (`transport.ts`). On a phone the editor says calmly that it needs a
 * computer; recording rough takes, playing and mixing stay.
 */

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { ask, toast } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { Marker } from '../../../ui/useMarker';
import { detectCaps } from '../../engine/caps';
import type { SessionDoc } from '../../store/model';
import { attachScore, sessionTracks, updateSession } from '../../store/sessions';
import type { OpenStudio } from '../../store/studio';
import { errorWords } from '../errors';
import { libraryLink, scoreFileOf, scoreIsCurrent, type ScoreFileChoice } from '../libraryScores';
import { useStudioIndex, type ModeProps } from '../modeProps';
import { MODES, modeOf, sessionPath, studioPath, type SessionMode } from '../paths';
import { SessionSettingsDialog } from './SessionSettings';
import { scoreSeconds, timelineOf, useSessionScore } from './sessionScore';
import { TransportBar } from './TransportBar';
import { transportOf, useTransport } from './transport';

const RecordMode = lazy(() => import('../record/RecordMode').then((m) => ({ default: m.RecordMode })));
const RegieMode = lazy(() => import('../regie/RegieMode').then((m) => ({ default: m.RegieMode })));
const EditMode = lazy(() => import('../edit/EditMode').then((m) => ({ default: m.EditMode })));
const MixMode = lazy(() => import('../mix/MixMode').then((m) => ({ default: m.MixMode })));

export function SessionScreen({ me, studio, sessionId, modeWord, trail, canWrite }: {
  me: Me;
  studio: OpenStudio;
  sessionId: string;
  modeWord: string | undefined;
  trail: readonly string[];
  canWrite: boolean;
}) {
  const t = useT();
  const index = useStudioIndex(studio.store);
  const session = index.sessions.get(sessionId)?.doc ?? null;
  /* Without a mode in the address: the control room once something was sung, else recording. */
  const sung = sessionTracks(studio.store, sessionId).some((x) => x.doc.takes.length > 0);
  const mode = modeWord === undefined && sung ? 'regie' : modeOf(modeWord);
  const load = useSessionScore(studio.store, session);
  const score = load.state === 'ready' ? load.score : null;
  const timeline = useMemo(() => (session === null ? null : timelineOf(session, score)), [session, score]);
  const tr = transportOf(sessionId);
  const ts = useTransport(tr);
  const [settings, setSettings] = useState(false);
  const phone = useMemo(() => detectCaps().phone, []);

  useEffect(() => {
    if (session === null || timeline === null) return;
    tr.setEnd(session.mode === 'free' || score === null ? Number.POSITIVE_INFINITY : scoreSeconds(timeline));
  }, [tr, session, timeline, score]);
  const clickOn = session?.settings.click.on ?? true;
  useEffect(() => { tr.setMetronome(clickOn); }, [tr, clickOn]);
  /* Leaving the session screen stops what plays. */
  useEffect(() => () => tr.stop(), [tr]);

  if (session === null || timeline === null) {
    return <p className="wk-empty">{t('cantorium.session.missing')} <a href={studioPath(studio.library.libraryId)}>{t('cantorium.session.toStudio')}</a></p>;
  }

  const onMetronome = (on: boolean) => {
    tr.setMetronome(on);
    if (canWrite) {
      void updateSession(studio.store, sessionId, { settings: { ...session.settings, click: { ...session.settings.click, on } } })
        .catch((e: unknown) => toast(errorWords(e, t), { kind: 'error' }));
    }
  };

  const props: ModeProps = { me, studio, sessionId, trail, canWrite };
  const fallback = <Loading shape="lab" />;
  const metaParts = [session.work, session.number].filter((x): x is string => x !== undefined && x.trim() !== '');

  return (
    <div className="ct-session" data-ct="session" data-mode={mode}>
      <PageHeader
        title={session.title || t('cantorium.session.untitled')}
        meta={<SessionMeta session={session} work={metaParts.join(' · ')} />}
        actions={(
          <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setSettings(true)} data-ct="settings">
            <Icon name="settings" /> {t('cantorium.session.settings')}
          </button>
        )}
      />
      {session.score?.from === 'library' && <NewerScore me={me} studio={studio} sessionId={sessionId} session={session} canWrite={canWrite} />}
      {load.state === 'failed' && <p className="wk-error" role="alert">{t('cantorium.session.scoreFailed', { why: errorWords(load.error, t) })}</p>}

      <nav className="wk-tabs mo-bar ct-mode-tabs" aria-label={t('cantorium.session.modesLabel')} data-ct="mode-tabs">
        {MODES.map((m) => (
          <a
            key={m} className={m === mode ? 'wk-tab wk-tab-on' : 'wk-tab'} href={sessionPath(studio.library.libraryId, sessionId, m)}
            aria-current={m === mode ? 'page' : undefined} data-ct={`tab-${m}`}
          >
            {t(`cantorium.session.modes.${m}`)}
          </a>
        ))}
        <Marker on={mode} kind="tabs" />
      </nav>

      {mode !== 'regie' && <TransportBar tr={tr} timeline={timeline} onMetronome={onMetronome} busy={ts.recording} />}

      <div className="ct-mode" data-ct={`mode-${mode}`}>
        <Suspense fallback={fallback}>
          <ModeBody mode={mode} props={props} phone={phone} scoreLoading={load.state === 'loading'} />
        </Suspense>
      </div>

      {settings && <SessionSettingsDialog store={studio.store} sessionId={sessionId} session={session} canWrite={canWrite} onClose={() => setSettings(false)} />}
    </div>
  );
}

function ModeBody({ mode, props, phone, scoreLoading }: { mode: SessionMode; props: ModeProps; phone: boolean; scoreLoading: boolean }) {
  const t = useT();
  if (scoreLoading) return <Loading shape="lab" label={t('cantorium.session.scoreLoading')} />;
  if (mode === 'edit' && phone) return <p className="wk-note ct-calm" data-ct="needs-computer">{t('cantorium.session.editNeedsComputer')}</p>;
  if (mode === 'regie') return <RegieMode {...props} />;
  if (mode === 'edit') return <EditMode {...props} />;
  if (mode === 'mix') return <MixMode {...props} />;
  return <RecordMode {...props} />;
}

function SessionMeta({ session, work }: { session: SessionDoc; work: string }) {
  const t = useT();
  const src = session.score;
  const scoreWords = src === undefined
    ? t('cantorium.session.freeMode')
    : src.library?.version !== undefined && src.library.version !== ''
      ? t('cantorium.session.scoreVersion', { name: src.fileName, version: src.library.version })
      : src.fileName;
  return (
    <span className="ct-session-meta">
      {work !== '' && <span>{work}</span>}
      <span className="ct-quiet"><Icon name="music" /> {scoreWords}</span>
    </span>
  );
}

/** "The Library has a newer version" — and the switch to it (the takes stay where they are on the time line). */
function NewerScore({ me, studio, sessionId, session, canWrite }: { me: Me; studio: OpenStudio; sessionId: string; session: SessionDoc; canWrite: boolean }) {
  const t = useT();
  const [current, setCurrent] = useState<ScoreFileChoice | null>(null);
  const source = session.score;
  const key = source === undefined ? '' : `${source.sha256}:${source.library?.entryId ?? ''}`;

  useEffect(() => {
    if (source === undefined) return undefined;
    let alive = true;
    scoreIsCurrent(me.ring, source).then(
      (r) => { if (alive) setCurrent(r !== null && !r.same ? r.current : null); },
      () => { if (alive) setCurrent(null); }
    );
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.ring, key]);

  if (current === null) return null;
  const take = async () => {
    const yes = await ask({
      title: t('cantorium.session.useNewerTitle'), body: t('cantorium.session.useNewerBody', { label: current.label || current.fileName }),
      confirm: t('cantorium.session.useNewer')
    });
    if (!yes) return;
    try {
      await attachScore(studio.store, sessionId, await scoreFileOf(me.ring, current), { from: 'library', library: libraryLink(current) });
      toast(t('cantorium.session.usedNewer'));
    } catch (e) {
      toast(errorWords(e, t), { kind: 'error' });
    }
  };
  return (
    <p className="wk-note ct-warn" role="status" data-ct="score-newer">
      <Icon name="alert" /> {t('cantorium.session.scoreNewer', { label: current.label || current.fileName })}
      {canWrite && <> <button type="button" className="wk-link-btn" onClick={() => void take()}>{t('cantorium.session.useNewer')}</button></>}
    </p>
  );
}
