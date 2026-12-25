/**
 * 2026-11-26 (Eigentümer: „die Weltkarte ist in die Schematy eingebaut — trennt beides: in der Wiedza die Eigenschaften des Schemas,
 * und eine eigene Ansicht der Weltkarte, geöffnet über einen Link; dort alles mit den Klassen") — DIE WELTKARTE ALS EIGENE SEITE der
 * Nauka: <code>#/workspace/learn/&lt;baza&gt;/swiat[/&lt;widok&gt;]</code>.
 *
 * <code>
 *   welche Karte   der Widok aus der Adresse; sonst die Teilwelt der Klasse, die dieser Tab gerade führt; sonst die Weltkarte der Baza
 *   oben          der Name, die anderen Weltkarten (die Teilwelten der Klassen), „Ustawienia widoku" (Wiedza → Schematy, für Autoren)
 *   Na żywo       jede laufende Stunde dieser Baza, wer sie führt, übernehmen, beenden, neu starten (`follow/LivePanel.tsx`)
 *   die Karte     NUR HIER führt sie die Klasse (`hosting`): die Leiste „Na żywo", „Prowadzę / Uczę się", „Prowadź tutaj", „Zadaj"
 * </code>
 * In der Wiedza (Wpisy, Schematy → Sposoby wyświetlania) steht für eine Weltkarte nur ein Link hierher (`EntityList.tsx`).
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Card } from '../cardBasics';
import { baseWorldViewOf, classViewOf } from '../classes/subWorld';
import { LivePanel } from '../follow/LivePanel';
import { useFollowLive } from '../follow/followHost';
import type { Learner } from '../learn';
import { useRunRewards } from '../RewardsEditor';
import { useCtx } from '../ui';
import { readView } from '../views';
import { WorldLandscape } from './WorldLandscape';
import { MapFullLeave, MapStartsFull } from './mapCore';
import { backOf, readWorldTrail } from '../../ui/stage/stageModel';
import { afterStageBack } from '../../ui/stage/stageStore';
import { leaveTo } from '../leaveTo';
import { entriesOf, learnerFactsOf, useOffline, whoseOf, WorldLoading } from './WorldLoading';
import { NO_FACTS, worldScreenLoadId, type LoadFacts } from './worldLoad';
import '../pointsHere/textsHereProvide';
import '../follow/follow.css';

/** Ist dieser Widok eine Weltkarte? */
export const isWorldView = (data: unknown): boolean =>
  typeof data === 'object' && data !== null && ((data as { landscape?: { style?: unknown } }).landscape?.style === 'world');

export function WorldScreen({ trail, learner, cards, cardsFailed = false, retryCards }: { trail: readonly string[]; learner: Learner | null; cards: readonly Card[] | null; cardsFailed?: boolean; retryCards?: () => void }) {
  const t = useT();
  const { lib, me, writes, href, learnerStatus, learnerLoading } = useCtx();
  const offline = useOffline();
  const loadId = worldScreenLoadId(lib.libraryId);
  /*
    2026-12-19 — the map's build is one synchronous block (the island above all: ~0.1 s for 117 towers, ~0.7 s for 600): the layer
    first says so in a painted frame („Układanie wież na wyspie"), then the map mounts and builds behind it.
  */
  const [mountMap, setMountMap] = useState(false);
  useEffect(() => {
    if (cards === null || mountMap) return undefined;
    let tm = 0;
    const id = window.requestAnimationFrame(() => { tm = window.setTimeout(() => setMountMap(true), 0); });
    return () => { window.cancelAnimationFrame(id); window.clearTimeout(tm); };
  }, [cards, mountMap]);
  const loadingFacts = (map: 'wait' | 'busy'): LoadFacts => ({
    ...NO_FACTS, store: { loaded: true, opening: null, failed: null, entries: entriesOf(lib.store) },
    cards: cards !== null ? cards.length : cardsFailed ? 'failed' : 'busy', code: 'done', map, learner: learnerFactsOf(learnerStatus, learnerLoading, learner), offline
  });
  const loadRetry = { ...(retryCards === undefined ? {} : { world: retryCards }), ...(learnerStatus?.retry == null ? {} : { progress: learnerStatus.retry }) };
  const { live } = useFollowLive();
  const views = lib.docs('view');
  const worlds = views.filter((d) => isWorldView(d.data));
  /* 2026-12-22 (STAGE, W16) — the world's own address: the view and a thing in it (`…/swiat/<view>/wieza/<id>`). */
  const { view: wantedView, focus } = readWorldTrail(trail);
  const wanted = wantedView ?? undefined;
  const liveHere = live !== null && live.libraryId.toLowerCase() === lib.libraryId.toLowerCase() ? live.areaId : null;
  const id = wanted !== undefined && views.some((d) => d.id === wanted) ? wanted : liveHere !== null ? classViewOf(lib, liveHere) : baseWorldViewOf(lib);
  const doc = id === null ? undefined : views.find((d) => d.id === id);
  const view = useMemo(() => (doc === undefined ? null : readView(doc.data)), [doc?.id, doc?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const rewards = useRunRewards();
  const world = doc !== undefined && isWorldView(doc.data);
  /*
    2026-12-25 (Cogita package 4) — out of the world: to the Nauka of the base, or — opened from a page with its address as the way
    back (`?z=`, „Ucz się" of a question of the Library) — back to exactly that page, once the stage's own step is out of the history.
  */
  const leaveWorld = useMemo(() => () => {
    const back = backOf(window.location.hash);
    if (back === null) { window.location.hash = href(); return; }
    afterStageBack(() => leaveTo(back, back));
  }, [href]);

  return (
    <div className="cg cg-world-screen" data-world-screen={id ?? ''}>
      <div className="cg-world-screen-head">
        <h2 className="wk-h2">{view?.name ?? t('cogitaWorld.screen.title')}</h2>
        {worlds.length > 1 && (
          <nav className="cg-world-screen-views" aria-label={t('cogitaWorld.screen.others')}>
            {worlds.map((w) => (
              <a key={w.id} className={`wk-btn is-small${w.id === id ? '' : ' wk-btn-line'}`} aria-current={w.id === id ? 'page' : undefined} href={href('swiat', w.id)} data-world-screen-view={w.id}>
                {String((w.data as { name?: unknown }).name ?? t('cogitaWorld.screen.title'))}
              </a>
            ))}
          </nav>
        )}
        <span className="cg-world-screen-more">
          {writes && id !== null && <a className="wk-link-btn" href={href('schematy', 'wyswietlanie', id)} data-world-screen-settings=""><Icon name="branch" />{t('cogitaWorld.screen.settings')}</a>}
        </span>
      </div>
      {me !== null && <LivePanel lib={lib} me={me} />}
      {doc === undefined || view === null ? (
        <p className="wk-empty" data-world-screen-none="">
          {t('cogitaWorld.screen.none')}{' '}
          {writes && <a className="wk-link-btn" href={href('schematy', 'wyswietlanie', 'nowy')}>{t('cogitaWorld.screen.make')}</a>}
        </p>
      ) : !world ? (
        <p className="wk-note" data-world-screen-not-world="">
          {t('cogitaWorld.screen.notWorld')} <a className="wk-link-btn" href={href('wpisy', 'widok', doc.id)}>{t('cogitaWorld.screen.inEntries')}</a>
        </p>
      ) : cards === null || !mountMap ? (
        /* 2026-12-19 — the questions are being made, or the map is about to be built: the world's loading layer. */
        <WorldLoading id={loadId} mode="inline" whose={whoseOf(learner)} facts={loadingFacts(cards === null ? 'wait' : 'busy')} retry={loadRetry} />
      ) : (
        /*
          2026-12-22 (WORKBENCH-ORDER.md M5, STAGE) — the world opens on the stage at once (no question, no grey veil); ‹ from the map is
          the one step out of the world (to the Nauka of the base).
        */
        <MapStartsFull.Provider value>
          <MapFullLeave.Provider value={leaveWorld}>
            <WorldLandscape key={doc.id} view={view} cards={cards} learner={learner} viewKey={doc.id} rewards={rewards} hosting loadId={loadId} focus={focus}
              onOpen={(entry) => { window.location.hash = href('wpisy', entry); }} />
          </MapFullLeave.Provider>
        </MapStartsFull.Provider>
      )}
    </div>
  );
}
