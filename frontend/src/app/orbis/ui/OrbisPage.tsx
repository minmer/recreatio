/**
 * ORBIS — ONE OPENED WORLD and the addresses below it, `#/workspace/cogita/orbis/<world>/…`:
 *
 *   ``                  the map            `region/<id>`, `at/<tower>`   the map with that one chosen
 *   `tower/<id>`        the tower's page   `tower/<id>/ask`              its questions
 *   `arena/<region>`    the arena          `repeat[/<tower or region>]`  repetition
 *   `tree`              goals              `author/…`                    the author's side
 *   `stories`           all stories        `story/<id>`                  one of them
 *   `choice[/change]`   which part of the world concerns me (only where something can be chosen)
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import { partPath } from '../../routes';
import { useCrumbs } from '../../shell/crumbTrail';
import { Loading } from '../../ui/Loading';
import type { LayerId } from '../core/types';
import type { Session } from '../run/session';
import { useSession } from '../run/useSession';
import { ByLink, WhoIsIt } from './ByLink';
import { ClosedWorld, useKeeping, VisitLines } from './Visit';
import { VISIT_TAKEN } from './visitTaken';
import { MapScreen } from './map/MapScreen';
import type { Thing } from './map/MapCanvas';
import { worldOpened } from './opened';
import { wordsOf } from './wordsOf';
import './orbis.css';

const TowerPageView = lazy(() => import('./learn/TowerPageView'));
const RunView = lazy(() => import('./learn/RunView'));
const StoryPage = lazy(() => import('./story/StoryPage'));
const StoriesPage = lazy(() => import('./story/StoryRows'));
const TreeView = lazy(() => import('./tree/TreeView'));
const AuthorView = lazy(() => import('./author/AuthorView'));
const Choosing = lazy(() => import('./choice/Choosing'));
const ChoicePage = lazy(() => import('./choice/ChoicePage'));
const OnlyHere = lazy(() => import('./OnlyHere'));

/** Whose progress grows here, above the pages of learning; the map has the same lines (`MapScreen.tsx`). */
function Above({ session, again }: { readonly session: Session; readonly again: () => void }) {
  return <><ByLink session={session} again={again} /><VisitLines session={session} again={again} keeping={useKeeping(session)} /></>;
}

export default function OrbisPage({ layer, trail }: { readonly layer: LayerId; readonly trail: readonly string[] }) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  /* `undefined` while it is looked up; `null`: nobody, or a closed key — what is public still opens. */
  const ring = who === undefined || me === undefined ? undefined : me?.ring ?? null;
  const { session, trouble, again, whose, choose } = useSession(ring, layer);

  const title = session === null ? null : wordsOf(session.world.title, t.lang, session.world.language);
  useCrumbs(title === null ? [] : [{ label: title, href: trail.length === 0 || trail[0] === 'region' || trail[0] === 'at' ? null : partPath('orbis', layer) }]);
  /* A visit leaves no note in this browser, also not which world it was. */
  useEffect(() => { if (session !== null && session.guest == null) worldOpened(layer); }, [session, layer]);
  useEffect(() => { window.addEventListener(VISIT_TAKEN, again); return () => window.removeEventListener(VISIT_TAKEN, again); }, [again]);

  /** An address below this world: `tower/<id>`, `tree`, `` (the map). */
  const go = useCallback((path: string) => { window.location.hash = partPath('orbis', layer, ...path.split('/')); }, [layer]);
  const open = useCallback((...steps: readonly string[]) => { window.location.hash = partPath('orbis', layer, ...steps); }, [layer]);
  /* What is chosen on the map stands in the address, without a step of its own in the history. */
  const mirror = useCallback((thing: Thing | null) => {
    const to = thing === null ? partPath('orbis', layer) : partPath('orbis', layer, thing.kind === 'region' ? 'region' : 'at', thing.id);
    window.history.replaceState(window.history.state, '', to);
  }, [layer]);

  /* The choice is made: the map is shown, although nobody hears of a new revision here. */
  const [settled, setSettled] = useState(false);
  if (session === null) {
    return (
      <div className="wk-narrow ui-page">
        {who === null && trouble?.closed === true ? <ClosedWorld /> : whose !== null ? <WhoIsIt whose={whose} choose={choose} /> : trouble === null ? (
          <>
            <p className="wk-note" role="status">{t('orbisMap.page.opening')}</p>
            <Loading />
          </>
        ) : (
          <>
            <p className="wk-error" role="alert">{trouble.text}</p>
            {!trouble.again && ring != null && <Suspense fallback={null}><OnlyHere ring={ring} layer={layer} onGone={() => { window.location.hash = partPath('orbis'); }} /></Suspense>}
            <div className="wk-actions">
              {trouble.again && <button type="button" className="wk-btn orb-main-action" onClick={again}>{t('orbisMap.page.again')}</button>}
              <a className="wk-link-btn orb-back" href={partPath('orbis')}>{t('orbisMap.page.back')}</a>
            </div>
          </>
        )}
      </div>
    );
  }

  const [first, second, third] = trail;
  /* Before a world opens for the first time one says what concerns one; an address of something in it opens that. */
  const { chosen } = session, may = chosen !== undefined && !chosen.none;
  const view = may && (first === undefined || first === '') && chosen.now === null && !settled ? <Choosing session={session} onDone={() => setSettled(true)} />
    : may && first === 'choice' ? second === 'change' ? <Choosing session={session} onDone={() => open()} onBack={() => open('choice')} />
      : <ChoicePage session={session} onBack={() => open()} onChange={() => open('choice', 'change')} toTower={(id) => open('at', id)} />
    : first === 'tower' && second !== undefined
    ? third === 'ask' ? <RunView session={session} run={{ kind: 'tower', at: second }} go={go} /> : <TowerPageView session={session} tower={second} go={go} />
    : first === 'arena' && second !== undefined ? <RunView session={session} run={{ kind: 'arena', at: second }} go={go} />
    : first === 'repeat' ? <RunView session={session} run={{ kind: 'repeat', at: third ?? null, of: second === 'tower' ? 'tower' : 'region' }} go={go} />
    : first === 'story' && second !== undefined ? <StoryPage session={session} id={second} go={go} />
    : first === 'stories' ? <StoriesPage session={session} go={go} />
    : first === 'tree' ? <TreeView session={session} go={go} />
    : first === 'author' ? <AuthorView session={session} trail={trail.slice(1)} go={go} />
    : null;
  if (view !== null) return <Suspense fallback={<Loading />}>{first !== 'author' && <Above session={session} again={again} />}{view}</Suspense>;

  const linked: Thing | null = (first === 'region' || first === 'at') && second !== undefined ? { kind: first === 'region' ? 'region' : 'tower', id: second } : null;
  return <MapScreen session={session} linked={linked} open={open} mirror={mirror} again={again} />;
}
