/**
 * 2026-12-25 — THE CANTORIUM (documentation/CANTORIUM.md): the recording studio of an area, the fourth part beside the Library, the
 * Scriptorium and Cogita. This file is the entry of the lazy bundle (`workspace/Workspace.tsx` imports it with `lazy`) and its router
 * (the address words are in `paths.ts`):
 *
 * <code>
 *   cantorium                                   the studios of my areas (one studio: opened at once; `?wszystkie` shows the list)
 *   cantorium/nowa?nuty=<lib>~<entry>~<item>    a new session from a score file of the Library (the studio of the score's area)
 *   cantorium/<studio>                          its sessions, grouped by work and number
 *   cantorium/<studio>/<session>/nagrywanie|edycja|miks[/…]   the session screen (three modes, one transport)
 *   cantorium/<studio>/urzadzenia               devices and calibration, the "everything ready" check
 *   cantorium/<studio>/cwiczenie                practice: sing along, nothing is stored
 *   cantorium/<studio>/licencje                 about / licences (ui/about/AboutPage.tsx)
 * </code>
 *
 * Heavy screens load lazily (the session screen with the engine, the devices wizard, practice, the licences page).
 */

import './cantorium.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import { loadAreas, type AreaRow } from '../../areas/area';
import { useT } from '../../core/i18n';
import { useMe, type Me } from '../../core/me';
import type { Who } from '../../core/session';
import type { OpenLibrary } from '../../library/library';
import { hashQuery } from '../../routes';
import { useCrumbs, type Crumb } from '../../shell/crumbTrail';
import { Loading } from '../../ui/Loading';
import { ModelOffers } from '../models/ModelOffers';
import { setModelAccount } from '../models/studioModels';
import { studioIndex, type StudioIndex } from '../store/docs';
import { readableStudios, type OpenStudio } from '../store/studio';
import { errorWords } from './errors';
import { FromLibrary } from './FromLibrary';
import { ALL_STUDIOS, DEVICES, LICENCES, NEW_FROM_SCORE, PRACTICE, studioPath, studiosPath } from './paths';
import { StudioHome } from './StudioHome';
import { StudioList } from './StudioList';
import { useStudio } from './useStudio';

const SessionScreen = lazy(() => import('./session/SessionScreen').then((m) => ({ default: m.SessionScreen })));
const DevicesPage = lazy(() => import('./devices/DevicesPage').then((m) => ({ default: m.DevicesPage })));
const PracticePage = lazy(() => import('./practice/PracticePage').then((m) => ({ default: m.PracticePage })));
const AboutPage = lazy(() => import('./about/AboutPage').then((m) => ({ default: m.AboutPage })));

export function CantoriumView({ who, trail }: { who: Who; trail: readonly string[] }) {
  const t = useT();
  const me = useMe(who);
  if (me === undefined) return <Loading label={t('common.loading')} />;
  if (me === null) return <p className="wk-note">{t('cantorium.view.noKey')}</p>;
  return <Studios me={me} trail={trail} />;
}

function Studios({ me, trail }: { me: Me; trail: readonly string[] }) {
  const t = useT();
  const [data, setData] = useState<{ readonly studios: readonly OpenLibrary[]; readonly areas: readonly AreaRow[] } | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([readableStudios(me.ring), loadAreas()]).then(
      ([studios, found]) => {
        if (!alive) return;
        /* The model copies of the account are looked for in every studio listed here (`models/studioModels.ts`). */
        setModelAccount(me.ring, studios);
        setData({ studios, areas: found.areas });
        setFailed(null);
      },
      (e: unknown) => { if (alive) setFailed(e); }
    );
    return () => { alive = false; };
  }, [me.ring, tick]);

  const first = trail[0];
  const reload = () => setTick((n) => n + 1);
  const only = data !== null && data.studios.length === 1 ? data.studios[0]! : null;
  const openOnly = first === undefined && only !== null && !hashQuery().has(ALL_STUDIOS);

  useEffect(() => {
    if (openOnly && only !== null) window.location.replace(studioPath(only.libraryId));
  }, [openOnly, only]);

  if (failed !== null && data === null) return <p className="wk-error">{errorWords(failed, t)}</p>;
  if (data === null || openOnly) return <Loading label={t('common.loading')} />;

  if (first === NEW_FROM_SCORE) return <FromLibrary me={me} studios={data.studios} areas={data.areas} onChanged={reload} />;
  if (first === undefined) return <StudioList me={me} studios={data.studios} areas={data.areas} onCreated={reload} />;
  const library = data.studios.find((s) => s.libraryId.toLowerCase() === first.toLowerCase());
  if (library === undefined) {
    return <p className="wk-empty">{t('cantorium.view.missing')} <a href={studiosPath(true)}>{t('cantorium.view.all')}</a></p>;
  }
  return <StudioRoute key={library.libraryId} me={me} library={library} studios={data.studios} areas={data.areas} rest={trail.slice(1)} />;
}

function StudioRoute({ me, library, studios, areas, rest }: {
  me: Me; library: OpenLibrary; studios: readonly OpenLibrary[]; areas: readonly AreaRow[]; rest: readonly string[];
}) {
  const t = useT();
  const { studio, failed } = useStudio(me.ring, library);
  const page = rest[0];
  const areaName = (areaId: string): string => {
    const a = areas.find((x) => x.areaId.toLowerCase() === areaId.toLowerCase());
    return a?.personal === true ? t('cantorium.studios.onlyYou') : a?.name ?? t('cantorium.studios.area');
  };

  const crumbs: Crumb[] = [{
    label: library.name || t('app.view.cantorium'),
    href: studioPath(library.libraryId),
    beside: studios.filter((s) => s.libraryId !== library.libraryId).map((s) => ({ label: t('cantorium.view.beside', { name: s.name, area: areaName(s.areaId) }), href: studioPath(s.libraryId) }))
  }];
  const session = page === undefined || studio === null ? undefined : studioIndex(studio.store).sessions.get(page);
  if (page === DEVICES) crumbs.push({ label: t('cantoriumRecord.devices.title'), href: null });
  else if (page === PRACTICE) crumbs.push({ label: t('cantoriumRecord.practice.title'), href: null });
  else if (page === LICENCES) crumbs.push({ label: t('cantorium.home.licences'), href: null });
  else if (session !== undefined) crumbs.push({ label: session.doc.title || t('cantorium.session.untitled'), href: null });
  useCrumbs(crumbs);

  if (studio === null) return failed !== null ? <p className="wk-error">{errorWords(failed, t)}</p> : <Loading label={t('common.loading')} />;
  return <><ModelOffers /><StudioPage me={me} studio={studio} library={library} page={page} session={session} areaName={areaName(library.areaId)} rest={rest} /></>;
}

function StudioPage({ me, studio, library, page, session, areaName, rest }: {
  me: Me; studio: OpenStudio; library: OpenLibrary; page: string | undefined; session: ReturnType<StudioIndex['sessions']['get']>; areaName: string; rest: readonly string[];
}) {
  const t = useT();
  const canWrite = library.writes;
  const fallback = <Loading label={t('common.loading')} />;

  if (page === undefined) return <StudioHome me={me} studio={studio} areaName={areaName} canWrite={canWrite} />;
  if (page === DEVICES) return <Suspense fallback={fallback}><DevicesPage studio={studio} /></Suspense>;
  if (page === PRACTICE) return <Suspense fallback={fallback}><PracticePage studio={studio} /></Suspense>;
  if (page === LICENCES) return <Suspense fallback={fallback}><AboutPage me={me} studio={studio} /></Suspense>;
  if (session === undefined) {
    return <p className="wk-empty">{t('cantorium.session.missing')} <a href={studioPath(library.libraryId)}>{t('cantorium.session.toStudio')}</a></p>;
  }
  return (
    <Suspense fallback={fallback}>
      <SessionScreen key={session.id} me={me} studio={studio} sessionId={session.id} modeWord={rest[1]} trail={rest.slice(2)} canWrite={canWrite} />
    </Suspense>
  );
}
