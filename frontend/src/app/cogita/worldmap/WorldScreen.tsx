/**
 * 2026-11-26 (Eigentümer: „die Weltkarte ist in die Schematy eingebaut — trennt beides: in der Wiedza die Eigenschaften des Schemas,
 * und eine eigene Ansicht der Weltkarte, geöffnet über einen Link; dort alles mit den Klassen") — DIE WELTKARTE ALS EIGENE SEITE der
 * Nauka: <code>#/workspace/learn/&lt;baza&gt;/swiat[/&lt;widok&gt;]</code>.
 *
 * <code>
 *   welche Karte   der Widok aus der Adresse; sonst die Teilwelt der Klasse, die dieser Tab gerade führt; sonst die Weltkarte der Baza
 *   oben          der Name, die anderen Weltkarten (die Teilwelten der Klassen), „Ustawienia widoku" (Wiedza → Schematy, für Autoren)
 *   Na żywo       jede laufende Stunde dieser Baza, wer sie führt, übernehmen, beenden, neu starten (`follow/LivePanel.tsx`)
 *   der Eingang   (2026-12-26, owner: "clicking on the Weltkarte shouldn't open the world immediately, because after that I am not able
 *                 to return to the workspace") — a calm card inside the workspace with ONE button that opens the map over the whole page;
 *                 its ×, Esc and Back come back to this card. At once only for an address that names a thing in the world, or one opened
 *                 from a page with its way back (`?z=`: × goes back to that page), or with a task (`?go=`, `learnNext/worldGo.ts`).
 *                 2026-12-26 (COGITA-ORDER D3) — the card says what this world is and the next step (`learnNext/WorldCard.tsx`)
 *   die Karte     NUR HIER führt sie die Klasse (`hosting`): die Leiste „Na żywo", „Prowadzę / Uczę się", „Prowadź tutaj", „Zadaj"
 * </code>
 * In der Wiedza (Wpisy, Schematy → Sposoby wyświetlania) steht für eine Weltkarte nur ein Link hierher (`EntityList.tsx`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { loadEntrance } from './wmTelemetry';
import { afterStepsBack } from '../../chat/backStep';
import { Icon } from '../../ui/icons';
import type { Card } from '../cardBasics';
import { baseWorldViewOf, classViewOf } from '../classes/subWorld';
import { LivePanel } from '../follow/LivePanel';
import { useFollowLive } from '../follow/followHost';
import { parsePath } from '../../routes';
import type { Learner } from '../learn';
import { useRunRewards } from '../RewardsEditor';
import { useCtx } from '../ui';
import { readView, type ViewDoc } from '../views';
import { WorldLandscape } from './WorldLandscape';
import { MapFullLeave, MapPartOf, MapStartsFull } from './mapCore';
import { useFollowView } from '../follow/followView';
import { afterPaint } from '../early/afterPaint';
import { earlyReady, mapBegins, setStage, stageOf, whenAsked } from '../early/earlyStage';
import { buildAhead, stepsAhead } from './mapAhead';
import { WorldCard } from '../learnNext/WorldCard';
import { doneGo, takeGo } from '../learnNext/worldGo';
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

/** The map waits so long at most for the question that stands before it. */
const ASK_MS = 1_200;

/** The address names a thing of a world (`…/swiat[/<view>]/wieza/<id>`). */
const thingIn = (hash: string): boolean => {
  const tail = parsePath(hash.split('?')[0]!).tail;
  const at = tail.indexOf('swiat');
  return at >= 0 && readWorldTrail(tail.slice(at + 1)).focus !== null;
};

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
  const viewNow = useRef<ViewDoc | null>(null);
  /* 2026-12-26 — the map is open: asked for with the card's button, by the address (a thing, a page's way back), or led by a teacher. */
  const { view: wantedView, focus } = readWorldTrail(trail);
  const [asked, setAsked] = useState(() => { const at = typeof window === 'undefined' ? '' : window.location.hash; return takeGo() !== null || focus !== null || backOf(at) !== null; });
  /* A task given on this very page (the card's own button) changes nothing but what stands after "?". */
  const gone = useRef(0);
  useEffect(() => {
    window.clearTimeout(gone.current);
    const look = () => { if (takeGo() !== null) setAsked(true); };
    window.addEventListener('hashchange', look);
    /* Away before the map could do it: forgotten (a moment later, so mounting twice in development does not lose it). */
    return () => { window.removeEventListener('hashchange', look); gone.current = window.setTimeout(doneGo, 0); };
  }, []);
  const focusKey = focus === null ? '' : `${focus.kind}:${focus.id}`;
  useEffect(() => { if (focusKey !== '') setAsked(true); }, [focusKey]);
  const followed = useFollowView() !== null;
  const open = asked || followed;
  useEffect(() => {
    if (!open || cards === null || mountMap) return undefined;
    /*
      2026-12-27 (the owner: "the whole loading process should be done during answering") — a map that takes long here: first the question
      stands (or there is none, or `ASK_MS` are over), then its data are built in steps with a painted frame between them (`mapAhead.ts`),
      then the map mounts and finds them made. A quick one as before.
    */
    let gone = false, stop: () => void = () => undefined;
    const mount = () => { stop = afterPaint(() => afterStepsBack(() => { if (!gone) setMountMap(true); })); };
    if (!mapBegins(loadId, cards.length)) mount();
    else {
      const build = () => { const seen = viewNow.current; if (seen === null) mount(); else stop = buildAhead(stepsAhead(lib, seen, cards), mount); };
      if (stageOf(loadId).there) setStage(loadId, { first: true });
      stop = whenAsked(loadId, ASK_MS, build);
    }
    return () => { gone = true; stop(); };
  }, [open, cards, mountMap]); // eslint-disable-line react-hooks/exhaustive-deps -- the view and the base of this opening
  const loadingFacts = (map: 'wait' | 'busy'): LoadFacts => ({
    ...NO_FACTS, store: { loaded: true, opening: null, failed: null, entries: entriesOf(lib.store) },
    cards: cards !== null ? cards.length : cardsFailed ? 'failed' : 'busy', code: 'done', map, learner: learnerFactsOf(learnerStatus, learnerLoading, learner), offline
  });
  const loadRetry = { ...(retryCards === undefined ? {} : { world: retryCards }), ...(learnerStatus?.retry == null ? {} : { progress: learnerStatus.retry }) };
  const { live } = useFollowLive();
  const views = lib.docs('view');
  const worlds = views.filter((d) => isWorldView(d.data));
  /* 2026-12-22 (STAGE, W16) — the world's own address: the view and a thing in it (`…/swiat/<view>/wieza/<id>`), read above. */
  const wanted = wantedView ?? undefined;
  const liveHere = live !== null && live.libraryId.toLowerCase() === lib.libraryId.toLowerCase() ? live.areaId : null;
  const id = wanted !== undefined && views.some((d) => d.id === wanted) ? wanted : liveHere !== null ? classViewOf(lib, liveHere) : baseWorldViewOf(lib);
  const doc = id === null ? undefined : views.find((d) => d.id === id);
  const view = useMemo(() => (doc === undefined ? null : readView(doc.data)), [doc?.id, doc?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  viewNow.current = view;
  const rewards = useRunRewards();
  const world = doc !== undefined && isWorldView(doc.data);
  /* 2026-12-26 — nothing loads here any more: the entrance stands (or there is no map). A question asked meanwhile hears it. */
  const stands = !open || view === null || !world;
  useEffect(() => { if (stands) { earlyReady(loadId); loadEntrance(loadId, entriesOf(lib.store), cards === null ? null : cards.length); } }, [stands, loadId]); // eslint-disable-line react-hooks/exhaustive-deps -- told once
  /*
    2026-12-25 (Cogita package 4) — out of the world: opened from a page with its address as the way back (`?z=`, „Ucz się" of a question
    of the Library) — back to exactly that page, once the stage's own step is out of the history. 2026-12-26 (owner) — else back to the
    calm card of this tab, the hand on its button (it was: to the Nauka of the base).
  */
  const go = useRef<HTMLButtonElement | null>(null);
  const [left, setLeft] = useState(0);
  /*
    2026-12-26 — a link inside the world that leads to another thing of it (the card "next" at the end of a laboratory): to the stage a new
    address is a way out, so the map opens again there instead of leaving the learner before the entrance. First the old map goes, with its
    steps in the history (`afterStepsBack` above), then the new one lays its own: else the late step back would take the new map away.
  */
  const [round, setRound] = useState(0);
  const mapAt = useRef('');
  /* Also when the world changes under it (a tower's door into another base keeps this screen): its × is no link to another thing. */
  const worldKey = `${lib.libraryId}:${doc?.id ?? ''}`;
  useEffect(() => { if (open) mapAt.current = window.location.hash; }, [open, round, worldKey]);
  const leaveWorld = useCallback(() => {
    const now = window.location.hash;
    if (takeGo() !== null || (now !== mapAt.current && thingIn(now))) { setMountMap(false); setRound((n) => n + 1); return; }
    const back = backOf(now);
    if (back !== null) { afterStageBack(() => leaveTo(back, back)); return; }
    setAsked(false);
    setLeft((n) => n + 1);
  }, []);
  useEffect(() => { if (left > 0) go.current?.focus({ preventScroll: true }); }, [left]);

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
      ) : !open ? (
        <WorldCard title={view.name} learner={learner} cards={cards} failed={cardsFailed} button={go} onOpen={() => setAsked(true)} />
      ) : cards === null || !mountMap ? (
        /* 2026-12-19 — the questions are being made, or the map is about to be built: the world's loading layer. */
        <WorldLoading id={loadId} mode="inline" whose={whoseOf(learner)} facts={loadingFacts(cards === null ? 'wait' : 'busy')} retry={loadRetry} />
      ) : (
        /*
          2026-12-22 (WORKBENCH-ORDER.md M5, STAGE) — once asked for, the world opens on the stage (no grey veil); × on the map is the one
          step out of the world (to the card above).
        */
        <MapStartsFull.Provider value>
          <MapFullLeave.Provider value={leaveWorld}>
            <MapPartOf.Provider value={t('stage.backWorkspace')}>
              <WorldLandscape key={`${doc.id}:${round}`} view={view} cards={cards} learner={learner} viewKey={doc.id} rewards={rewards} hosting loadId={loadId} focus={focus}
                onOpen={(entry) => { window.location.hash = href('wpisy', entry); }} />
            </MapPartOf.Provider>
          </MapFullLeave.Provider>
        </MapStartsFull.Provider>
      )}
    </div>
  );
}
