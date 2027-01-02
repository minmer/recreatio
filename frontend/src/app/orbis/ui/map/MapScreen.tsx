/**
 * ORBIS — THE MAP OF ONE WORLD with its panel. Where one was last appears again (`session.place`); a link to a region or a
 * tower wins over it. From afar the regions say where something needs care; what is chosen offers its one next step.
 */

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { keepLight, keptLight, type MapLight } from '../../../cogita/worldmap/wmDaylight';
import { useT } from '../../../core/i18n';
import { useTrial } from '../../../core/trials';
import { Icon } from '../../../ui/icons';
import { MenuButton } from '../../../ui/Menu';
import { PageHeader } from '../../../ui/PageHeader';
import type { Words } from '../../content/content';
import type { TowerId } from '../../core/types';
import type { PartView } from '../../run/chosen';
import type { Session } from '../../run/session';
import { ByLink } from '../ByLink';
import { useKeeping, VisitLines } from '../Visit';
import { wordsOf } from '../wordsOf';
import type { Cam, Inset } from './camera';
import { shortCount } from './frame';
import { MapCanvas, type MapHandle, type Thing } from './MapCanvas';
import { MapSearch } from './MapSearch';
import { mapIndex, type MapIndex } from './model';
import { levelWord, RegionPanel, RepeatButton, Sign, TowerPanel } from './Panel';

/** A phone: the panel comes from below and leaves the map above it. */
const NARROW = '(max-width: 43.75rem)';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches);
  useEffect(() => {
    const asked = window.matchMedia?.(NARROW);
    if (asked === undefined) return undefined;
    const heard = () => setNarrow(asked.matches);
    asked.addEventListener('change', heard);
    return () => asked.removeEventListener('change', heard);
  }, []);
  return narrow;
}

export interface Kept { readonly cam?: Cam; readonly thing?: Thing }
export function readPlace(place: string | null): Kept {
  if (place === null) return {};
  try {
    const said = JSON.parse(place) as { x?: unknown; y?: unknown; s?: unknown; k?: unknown; id?: unknown };
    const cam = typeof said.x === 'number' && typeof said.y === 'number' && typeof said.s === 'number' && said.s > 0 ? { x: said.x, y: said.y, s: said.s } : undefined;
    const thing = (said.k === 'region' || said.k === 'tower') && typeof said.id === 'string' ? { kind: said.k, id: said.id } as const : undefined;
    return { cam, thing };
  } catch { return {}; }
}
export const writePlace = (cam: Cam, thing: Thing | null): string =>
  JSON.stringify({ x: Math.round(cam.x), y: Math.round(cam.y), s: Number(cam.s.toPrecision(4)), ...(thing === null ? {} : { k: thing.kind, id: thing.id }) });

export interface MapScreenProps {
  readonly session: Session;
  /** What the address points at; it wins over the kept place. */
  readonly linked: Thing | null;
  readonly open: (...trail: readonly string[]) => void;
  /** Keeps the address in step with what is chosen (no new step in the history). */
  readonly mirror: (thing: Thing | null) => void;
  /** Opens the world anew. */
  readonly again?: () => void;
}

/* 3D is loaded only where it is shown. */
const Map3 = lazy(() => import('../map3/Map3').then((m) => ({ default: m.Map3 })));
const Town = lazy(() => import('../town/Town').then((m) => ({ default: m.Town })));
/* On this device: which of the maps. */
const FLAT = 'recreatio.orbis.flat', TOWN = 'recreatio.orbis.town';
const kept = (key: string): boolean => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const keep = (key: string, value: boolean): void => { try { localStorage.setItem(key, value ? '1' : '0'); } catch { /* For now only. */ } };

const Intervals = lazy(() => import('./Intervals'));
const Carry = lazy(() => import('./Carry'));
const CarryLine = lazy(() => import('./Carry').then((m) => ({ default: m.CarryLine })));
const ChoiceLegend = lazy(() => import('../choice/ChoiceLegend'));
const OlderState = lazy(() => import('../OlderState'));

export function MapScreen({ session, linked, open, mirror, again }: MapScreenProps) {
  const t = useT();
  const world = session.world;
  const index = useMemo<MapIndex>(() => mapIndex(world), [world]);
  const words = useCallback((w: Words | undefined) => wordsOf(w, t.lang, world.language), [t.lang, world.language]);
  const short = useCallback((n: number) => shortCount(n, t.locale, (said) => t('orbisMap.care.thousands', { n: said })), [t.lang]);
  const known = useCallback((thing: Thing | undefined | null): Thing | null => (thing != null && (thing.kind === 'region' ? index.regions.has(thing.id) : index.at.has(thing.id)) ? thing : null), [index]);

  const [start] = useState<Kept>(() => {
    const kept = readPlace(session.place());
    return known(linked) !== null ? { thing: known(linked)! } : { cam: kept.cam };
  });
  const [selected, setSelected] = useState<Thing | null>(() => known(linked) ?? known(readPlace(session.place()).thing));
  const [light, setLight] = useState<MapLight>(keptLight);
  const [legend, setLegend] = useState(false);
  const [intervals, setIntervals] = useState(false);
  const [carry, setCarry] = useState(false);
  const [due, setDue] = useState(0);
  const map = useRef<MapHandle | null>(null);
  const screen = useRef<HTMLDivElement | null>(null);
  const cam = useRef<Cam | null>(start.cam ?? null);
  const narrow = useNarrow();
  const trial = useTrial('orbis-3d');
  const [flat, setFlat] = useState(() => kept(FLAT));
  /* This device gives no 3D: the flat map by itself. */
  const [lost, setLost] = useState(false);
  const three = trial && !flat && !lost;
  const onLost = useCallback(() => setLost(true), []);
  /* The world as towns: a third way to look, never a third state. */
  const townTrial = useTrial('orbis-town');
  const [town, setTown] = useState(() => kept(TOWN));
  const asTown = townTrial && town && !lost;
  const chooseTown = (value: boolean) => { setTown(value); keep(TOWN, value); };
  /* Opened from a region: there. */
  const into = useRef<Thing | null>(null);
  const choose3 = (value: boolean) => { chooseTown(false); setFlat(!value); keep(FLAT, !value); };
  const groupTitles = useCallback(async (id: TowerId) => (await session.page(id)).groups.map((g) => words(g.title)), [session, words]);

  /* A link followed while the map is open. */
  const linkedKey = linked === null ? '' : `${linked.kind}:${linked.id}`;
  const linkedFirst = useRef(linkedKey);
  useEffect(() => {
    if (linkedKey === linkedFirst.current) return;
    linkedFirst.current = linkedKey;
    const thing = known(linked);
    if (thing !== null) { setSelected(thing); map.current?.go(thing); }
  }, [linkedKey, linked, known]);

  const select = useCallback((thing: Thing | null) => {
    setSelected(thing);
    mirror(thing);
    linkedFirst.current = thing === null ? '' : `${thing.kind}:${thing.id}`;
    if (cam.current !== null) session.keepPlace(writePlace(cam.current, thing));
  }, [session, mirror]);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const rest = useCallback((at: Cam, inSight: readonly TowerId[]) => {
    cam.current = at;
    session.keepPlace(writePlace(at, selectedRef.current));
    /* What is in sight is computed first, if the session takes that. */
    (session as Session & { sight?: (ids: readonly TowerId[]) => void }).sight?.(inSight);
  }, [session]);

  useEffect(() => {
    let alive = true;
    void session.countRepeat(null).then((n) => { if (alive) setDue(n); }, () => undefined);
    return () => { alive = false; };
  }, [session, session.revision]);

  /* The map fills what the frame of the app leaves of the window. */
  useLayoutEffect(() => {
    const at = screen.current;
    if (at === null) return undefined;
    const take = (): void => {
      const bar = document.querySelector<HTMLElement>('.wk-phone-bar');
      const below = bar !== null && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0;
      at.style.setProperty('--orb-taken', `${Math.round(at.getBoundingClientRect().top + window.scrollY + below)}px`);
    };
    take();
    window.addEventListener('resize', take);
    /* What stands above (crumbs, notices) may arrive later and push the map down. */
    const watch = new ResizeObserver(take);
    for (let up = at.parentElement; up !== null && up !== document.body; up = up.parentElement) watch.observe(up);
    watch.observe(document.body);
    return () => { window.removeEventListener('resize', take); watch.disconnect(); };
  }, []);

  const inset: Inset = useMemo(() => {
    if (selected === null) return { right: 0, bottom: 0 };
    return narrow ? { right: 0, bottom: Math.round((screen.current?.clientHeight ?? window.innerHeight) * 0.42) } : { right: 360, bottom: 0 };
  }, [selected, narrow]);

  /* Only a part of the world is chosen: the rest is grey land without its towers. */
  const part = useMemo<PartView | null>(() => session.chosen?.view() ?? null, [session, session.revision]);
  const mayChoose = session.chosen !== undefined && !session.chosen.none;

  const links = useMemo(() => {
    if (selected?.kind !== 'tower') return { needs: [], others: [], above: [] };
    const needs = session.needs(selected.id);
    const there = (id: TowerId): boolean => index.at.has(id) && (part === null || part.there(id));
    return { needs: needs.chosen.filter(there), others: needs.others.filter(there), above: (index.world.above.get(selected.id) ?? []).filter(there) };
  }, [selected, index, session, session.revision, part]);

  const spoken = useCallback((thing: Thing): string => {
    if (thing.kind === 'region') {
      const look = session.region(thing.id);
      if (part?.empty(thing.id) === true) return `${words(index.world.regions.get(thing.id)?.title)}, ${t('orbisChoice.sign.grey')}`;
      return [words(index.world.regions.get(thing.id)?.title), t('orbisMap.panel.won', { won: look.won, count: look.towers }),
        look.due > 0 ? t('orbisMap.care.due', { count: look.due }) : '', look.warn > 0 ? t('orbisMap.care.warn', { count: look.warn }) : '',
        look.fallen > 0 ? t('orbisMap.care.fallen', { count: look.fallen }) : ''].filter((s) => s !== '').join(', ');
    }
    const look = session.look(thing.id), mark = part?.mark(thing.id) ?? null;
    return [words(index.world.towers.get(thing.id)?.title), levelWord(look.level, t),
      mark?.waits === true ? t('orbisChoice.sign.waits') : '', mark?.along === true ? t('orbisChoice.sign.along') : '', mark?.part === true ? t('orbisChoice.sign.part') : '', mark?.grown === true ? t('orbisChoice.sign.grown') : '',
      look.level === 0 && mark?.waits !== true && session.free(thing.id) !== null ? t('orbisMap.canvas.begin') : '',
      look.care === 1 ? t('orbisMap.panel.towerDue') : look.care === 2 ? t('orbisMap.panel.towerWarn') : ''].filter((s) => s !== '').join(', ');
  }, [session, index, words, t, part]);

  const title = words(world.title);
  const keeping = useKeeping(session);
  const choose = (value: MapLight) => { keepLight(value); setLight(value); };
  const close = () => { select(null); map.current?.focus(); };
  const panel = { session, index, words, select, close, open, go: (thing: Thing) => map.current?.go(thing), part };

  const both = {
    index, revision: session.revision, look: (id: TowerId) => session.look(id), free: (id: TowerId) => session.free(id), region: (id: string) => session.region(id),
    part, words, short, beginWords: t('orbisMap.canvas.begin'), light, label: t('orbisMap.canvas.label', { world: title }), selected,
    needs: links.needs, others: links.others, above: links.above, inset, onSelect: select, onRest: rest, spoken, listName: t('orbisMap.canvas.sight')
  };
  const find = (thing: Thing) => { select(thing); map.current?.go(thing); };
  /* Both maps start where the other one was left. */
  const here: Kept = cam.current !== null ? { cam: cam.current } : start;
  const tools = (
    <>
      <div className="orb-tools">
        <button type="button" className="orb-tool" aria-label={t('orbisMap.canvas.nearer')} title={t('orbisMap.canvas.nearer')} onClick={() => map.current?.zoom(1.6)}><Icon name="plus" /></button>
        <button type="button" className="orb-tool" aria-label={t('orbisMap.canvas.further')} title={t('orbisMap.canvas.further')} onClick={() => map.current?.zoom(1 / 1.6)}><Icon name="minus" /></button>
        <button type="button" className="orb-tool" aria-label={t('orbisMap.canvas.whole')} title={t('orbisMap.canvas.whole')} onClick={() => map.current?.whole()}><Icon name="fit" /></button>
        <MapSearch index={index} words={words} part={part} onGo={find} />
      </div>
      {legend && (
        <div className="orb-legend">
          <ul>
            <li><span className="orb-begin" aria-hidden="true" />{t('orbisMap.canvas.begin')}</li>
            <li><Sign kind="due" />{t('orbisMap.legend.due')}</li>
            <li><Sign kind="warn" />{t('orbisMap.legend.warn')}</li>
            <li><Sign kind="fallen" />{t('orbisMap.legend.fallen')}</li>
            <li>{t('orbisMap.legend.steps')}</li>
            {part !== null && <Suspense fallback={null}><ChoiceLegend light={light} /></Suspense>}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="orb-screen" ref={screen}>
      <PageHeader
        title={title}
        badge={mayChoose ? <button type="button" className="wk-btn wk-btn-line orb-head-choice" data-orb-choice="" onClick={() => open('choice')}>{t('orbisChoice.name.word')}</button> : undefined}
        actions={(
          <>
            {due > 0 && selected === null && <RepeatButton count={due} onClick={() => open('repeat')} />}
            <MenuButton
              label={t('orbisMap.head.more')}
              items={[
                { label: t('orbisMap.head.tree'), onSelect: () => open('tree') },
                (session.stories?.list.length ?? 0) > 0 && { label: t('orbisStory.name'), onSelect: () => open('stories') },
                session.writes && { label: t('orbisMap.head.author'), onSelect: () => open('author') },
                keeping !== null && { label: t('orbisVisit.keep'), onSelect: keeping.keep },
                { label: t('orbisSpacing.menu'), onSelect: () => setIntervals(true) },
                session.brought != null && (['offer', 'newer', 'taken'].includes(session.brought.state) || session.brought.notMine > 0) && { label: t('orbisCarry.menu'), onSelect: () => setCarry(true) },
                { label: t('orbisMap.head.legend'), checked: legend, onSelect: () => setLegend((on) => !on) },
                trial && { label: t('orbisMap.three.space'), above: t('orbisMap.three.map'), checked: three && !asTown, disabled: lost, onSelect: () => choose3(true) },
                townTrial && { label: t('orbisTown.towns'), above: trial ? undefined : t('orbisMap.three.map'), checked: asTown, disabled: lost, onSelect: () => { into.current = null; chooseTown(true); } },
                (trial || townTrial) && { label: t('orbisMap.three.flat'), checked: !three && !asTown, onSelect: () => choose3(false) },
                { label: t('orbisMap.head.lightDay'), above: t('orbisMap.head.light'), checked: light === 'day', onSelect: () => choose('day') },
                { label: t('orbisMap.head.lightLight'), checked: light === 'light', onSelect: () => choose('light') },
                { label: t('orbisMap.head.lightDark'), checked: light === 'dark', onSelect: () => choose('dark') }
              ]}
            />
          </>
        )}
      />
      <ByLink session={session} again={again} />
      {again !== undefined && <VisitLines session={session} again={again} keeping={keeping} />}
      {session.here > 0 && <TakeAlong session={session} />}
      {session.brought?.asks === true && !carry && <Suspense fallback={null}><CarryLine session={session} onOpen={() => setCarry(true)} again={again} /></Suspense>}
      {session.older != null && <Suspense fallback={null}><OlderState stack={session.older} reopen={again ?? (() => undefined)} /></Suspense>}
      {session.trouble !== null && <p className="wk-warn orb-trouble" role="status">{session.trouble.text}</p>}
      {session.trouble === null && session.computing && <p className="wk-note orb-trouble" role="status">{t('orbisRun.computing')}</p>}
      {session.unread != null && index.ids.length > 0 && session.trouble === null && <p className="wk-warn orb-trouble" role="status">{t('orbisMap.unread.some')} {session.unread.text}</p>}
      {index.ids.length === 0 && session.unread != null ? (
        <div className="wk-box wk-box-empty" role="alert" data-orb-unread="">
          <p>{t('orbisMap.unread.text')} {session.unread.text}</p>
          {again !== undefined && <button type="button" className="wk-btn" onClick={again}>{t('orbisMap.page.again')}</button>}
        </div>
      ) : index.ids.length === 0 ? (
        <div className="wk-box wk-box-empty">
          <p>{t('orbisMap.empty.text')}</p>
          {session.writes && <button type="button" className="wk-btn" onClick={() => open('author')}>{t('orbisMap.empty.add')}</button>}
        </div>
      ) : (
        <div className="orb-stage">
          {asTown && <Suspense fallback={<p className="wk-note orb-wait" role="status">{t('orbisMap.three.wait')}</p>}><Town ref={map} places={session.town} writes={session.writes} start={into.current === null ? here : { thing: into.current }} index={index} revision={session.revision} look={both.look} free={both.free} group={(id) => session.group(id)} region={both.region} part={part} words={words} short={short} light={light} selected={selected} needs={links.needs} inset={inset} due={due} onDue={() => open('repeat')} onSelect={select} onRest={rest} onLeave={() => chooseTown(false)} onLost={onLost} spoken={spoken}>{tools}</Town></Suspense>}
          {!asTown && (three
            ? <Suspense fallback={<p className="wk-note orb-wait" role="status">{t('orbisMap.three.wait')}</p>}><Map3 ref={map} {...both} start={here} group={(id) => session.group(id)} groupTitles={groupTitles} onLost={onLost}>{tools}</Map3></Suspense>
            : <MapCanvas ref={map} {...both} start={here}>{tools}</MapCanvas>)}
          {lost && (trial || townTrial) && !flat && <p className="wk-note orb-lost" role="status">{t('orbisMap.three.lost')}</p>}
          {selected?.kind === 'region' && <RegionPanel key={selected.id} id={selected.id} {...panel} town={townTrial && !lost && !asTown ? () => { into.current = selected; chooseTown(true); } : undefined} />}
          {selected?.kind === 'tower' && <TowerPanel key={selected.id} id={selected.id} {...panel} />}
        </div>
      )}
      {intervals && <Suspense fallback={null}><Intervals session={session} onClose={() => setIntervals(false)} /></Suspense>}
      {carry && <Suspense fallback={null}><Carry session={session} again={again} onClose={() => setCarry(false)} /></Suspense>}
    </div>
  );
}

/** Answers given in this browser before signing in: offered, never taken without asking (as in the earlier worlds). */
function TakeAlong({ session }: { readonly session: Session }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <p className="wk-warn orb-trouble" role="status" data-orb-along="">
      {t('orbisMap.along.text')}{' '}
      <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setBusy(true); void session.takeAlong().catch(() => undefined).finally(() => setBusy(false)); }}>{t('orbisMap.along.take')}</button>
    </p>
  );
}
