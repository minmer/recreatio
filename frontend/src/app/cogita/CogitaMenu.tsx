/**
 * 2026-12-26 (documentation/COGITA-ORDER.md B2) — THE MENU OF A BASE ON THE SCREEN. What stands in it says `menu.ts`; here only how.
 *
 * <code>
 *   the bar       `nav.cg-subtabs.cg-parttabs`: the entries of one side (Learn or Write), "More", and the way to the other side
 *   the phone     (the bar narrower than 640 px) three entries and "More"; nothing scrolls sideways
 *   what fits     long words, large text, a tablet: whatever does not fit goes under "More" as well (`useFit`)
 *   "More"        the rest of the bar · teacher mode and what is rarely needed · under its heading what is older
 *   second row    only while the lit entry has tabs (`PlaceTabs`): Import · To do · Look through
 * </code>
 *
 * Teacher mode is the same switch as in the world's ☰ (`setTeachChoice`, `lesson/teachChoice.ts`).
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react';

import type { MenuItem } from '../chat/ChatKit';
import { useT, type T } from '../core/i18n';
import type { Me } from '../core/me';
import { oldEntriesOf } from '../library/OldEntries';
import { useOrbisOn } from '../orbis/flag';
import { partPath, viewPath } from '../routes';
import { MenuButton } from '../ui/Menu';
import { Icon } from '../ui/icons';
import { Marker } from '../ui/useMarker';
import { useWidth } from '../ui/useWidth';
import { baseWorldViewOf } from './classes/subWorld';
import { useLeadAreas } from './lesson/MapClassTools';
import { isPlanSession } from './lesson/lessonApi';
import { setTeachChoice, useTeachChoice } from './lesson/teachChoice';
import { loadSessions } from './live';
import { asksLeads, menuOf, placeOf, standing, tabsOf, type MenuEntry, type MenuFacts, type MenuPlace } from './menu';
import { isOldInBase } from './oldInBase';
import type { CogitaPart } from './parts';
import type { CogitaLibrary } from './store';
import { flowsFor, storiesFor } from './story/storyMode';
import { useCtx } from './ui';

/** Narrower than this, the bar is the phone's. */
const PHONE_WIDTH = 640;
/** So many entries stand in the bar of a phone. */
const ON_PHONE = 3;

const nameOf = (e: MenuEntry, t: T): string => t(`cogitaMenu.menu.${e.name ?? e.id}`);
const stepsOf = (slug: string): string[] => slug.split('/');

/* -- What the menu has to know ------------------------------------------------------------------- */

/** What the base itself says. Whoever only reads: the stories and flows of their mode (`story/storyMode.ts`) — no entry opens an empty list. */
export function baseFacts(lib: CogitaLibrary, writes: boolean, teaching: boolean): Pick<MenuFacts, 'world' | 'rewards' | 'stories' | 'labs' | 'flows' | 'classSessions' | 'landscapes' | 'templates' | 'oldEntries' | 'groups' | 'boards'> {
  const views = lib.docs('view').map((d) => ({ id: d.id, data: d.data as { mode?: unknown; landscape?: { style?: unknown } } }));
  const world = baseWorldViewOf(lib);
  const known = (_kind: string, entry: Parameters<typeof isOldInBase>[0]) => !isOldInBase(entry, (id) => lib.kind(id));
  return {
    /* `baseWorldViewOf` falls back to any view: only a view drawn as a world has towers. */
    world: views.some((v) => v.id === world && v.data.landscape?.style === 'world'),
    rewards: lib.settings().motivation === 'rewards',
    stories: writes ? lib.docs('episode').length : storiesFor(lib, teaching).length,
    labs: lib.docs('worksheet').length,
    flows: writes ? lib.docs('flow').length : flowsFor(lib, teaching).length,
    classSessions: lib.docs('classsession').length,
    landscapes: views.filter((v) => (v.data.mode === 'landscape' || v.data.landscape !== undefined) && v.data.landscape?.style !== 'world').length,
    templates: lib.docs('template').length,
    oldEntries: writes ? oldEntriesOf(lib.store, known).length : 0,
    groups: lib.settings().groups?.length ?? 0,
    /* the kinds alone count for the author only: there is nothing to look at yet */
    boards: lib.docs('board').length + (writes && lib.kinds.some((k) => k.boards !== undefined) ? 1 : 0)
  };
}

/** Asks which areas I lead with this base (two requests) — only while it stands in the page. */
function AskLeads({ lib, me, onKnown }: { lib: CogitaLibrary; me: Me | null; onKnown: (leads: boolean) => void }) {
  const areas = useLeadAreas(lib, me);
  useEffect(() => { if (areas !== null) onKnown(areas.length > 0); }, [areas, onKnown]);
  return null;
}

/** Asks what of my classes is open now with this base: a session, homework, a competition I do not lead. */
function AskOpen({ libraryId, onKnown }: { libraryId: string; onKnown: (count: number) => void }) {
  useEffect(() => {
    let alive = true;
    void loadSessions(undefined, libraryId).then((r) => {
      if (alive) onKnown(r.sessions.filter((s) => !s.host && !isPlanSession(s) && s.state !== 'closed' && s.state !== 'finished').length);
    }, () => undefined);
    return () => { alive = false; };
  }, [libraryId, onKnown]);
  return null;
}

export interface BaseMenuNow {
  readonly facts: MenuFacts;
  readonly place: MenuPlace;
  /** Whether this page may be opened is still being asked (a class page, opened by somebody who only reads). */
  readonly waiting: boolean;
  readonly onMore: () => void;
  /** What is asked for the menu — put anywhere in the page. */
  readonly asks: { readonly leads: boolean; readonly open: boolean; readonly onLeads: (leads: boolean) => void; readonly onOpen: (count: number) => void };
}

/** The facts, and which page the address opens. `joined`: an addition shown with its home (`worlds/useJoined.ts`) — what there is to learn is of both. */
export function useBaseMenu(part: CogitaPart, trail: readonly string[], joined: CogitaLibrary | null = null): BaseMenuNow {
  const { lib, writes } = useCtx();
  const choice = useTeachChoice(lib.libraryId);
  const [opened, setOpened] = useState(false);
  const [leads, setLeads] = useState<boolean | null>(null);
  const [openForMe, setOpenForMe] = useState(0);
  const base = useMemo(() => {
    const own = baseFacts(lib, writes, choice === 'lead');
    if (joined === null) return own;
    const { world, rewards, stories, labs, flows, boards } = baseFacts(joined, false, false);
    return { ...own, world, rewards, stories, labs, flows, boards: Math.max(own.boards, boards) };
  }, [lib, lib.revision, joined, joined?.revision, writes, choice]); // eslint-disable-line react-hooks/exhaustive-deps
  const needs = !writes && asksLeads(trail);
  const facts = useMemo<MenuFacts>(() => ({
    ...base, writes, openForMe, leads: leads === true,
    /* Who switched it on could lead then: it holds until the answer says otherwise (the role was taken away) — the menu does not jump at every opening. */
    teaching: choice === 'lead' && leads !== false
  }), [base, writes, openForMe, leads, choice]);
  const place = useMemo(() => placeOf(part, trail, facts), [part, trail, facts]);
  return {
    facts, place, waiting: needs && leads === null,
    onMore: useCallback(() => setOpened(true), []),
    asks: {
      /* A writer is asked for at once: their "More" may hold nothing but this switch. */
      leads: writes || opened || needs || choice === 'lead',
      open: !writes && (opened || trail[0] === 'sesje' || trail[0] === 'zawody'),
      onLeads: setLeads, onOpen: setOpenForMe
    }
  };
}

/* -- What fits ----------------------------------------------------------------------------------- */

/**
 * How many entries to take out of the bar so that nothing scrolls sideways: measured before the browser paints, one less each time. `key`
 * names everything that changes the widths (words, language, the lit entry, the bar's own width): a new one begins again with all.
 */
function useFit(bar: RefObject<HTMLElement | null>, key: string, most: number): number {
  const [out, setOut] = useState<{ readonly key: string; readonly n: number }>({ key, n: 0 });
  const n = out.key === key ? out.n : 0;
  useLayoutEffect(() => {
    const el = bar.current;
    if (el === null || n >= most) return;
    const parts = [...el.children].filter((c) => !c.classList.contains('mo-marker')).map((c) => c.getBoundingClientRect());
    if (parts.length === 0) return;
    if (parts[parts.length - 1]!.right - parts[0]!.left > el.clientWidth + 1) setOut({ key, n: n + 1 });
  }, [bar, key, n, most]);
  return n;
}

/* -- The bar -------------------------------------------------------------------------------------- */

export function BaseMenu({ now, ofWork, go }: { now: BaseMenuNow; ofWork: boolean; go: (...tail: string[]) => void }) {
  const { lib, me } = useCtx();
  const { asks, place } = now;
  return (
    <>
      {asks.leads && <AskLeads lib={lib} me={me} onKnown={asks.onLeads} />}
      {asks.open && <AskOpen libraryId={lib.libraryId} onKnown={asks.onOpen} />}
      {/* The other side is another bar: its line under the lit entry stands there, it does not glide across. */}
      <Bar key={place.side} now={now} ofWork={ofWork} go={go} />
      <PlaceTabs place={place} facts={now.facts} />
    </>
  );
}

function Bar({ now, ofWork, go }: { now: BaseMenuNow; ofWork: boolean; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, href } = useCtx();
  const { facts, place, onMore } = now;
  const orbis = useOrbisOn();
  const [ref, width] = useWidth();
  const menu = menuOf(place.side, facts);
  const lit = place.entry;
  /* Before the first measure: the window's width (the first paint is already right on a phone). */
  const phone = (width > 0 ? width : typeof window === 'undefined' ? PHONE_WIDTH : window.innerWidth) < PHONE_WIDTH;
  const most = phone ? Math.min(ON_PHONE, menu.bar.length) : menu.bar.length;
  const out = useFit(ref, [t.lang, width, most, lit?.id ?? '', facts.teaching, facts.leads, ...menu.bar.map((e) => e.id)].join(' '), most - 1);
  const { shown, rest } = standing(menu, facts, most - out);

  const under = lit !== null && !shown.includes(lit) ? lit : null;
  /* The way to the other side: beside the bar; on the phone, and in the base of a work (its bar pushes no learning), under "More". */
  const other = facts.writes
    ? menu.side === 'write' ? { to: viewPath('learn', lib.libraryId), label: t('cogitaMenu.toLearn'), icon: 'cap' as const }
      : { to: viewPath('knowledge', lib.libraryId), label: t('cogitaMenu.toWrite'), icon: 'edit' as const }
    : null;
  const beside = other !== null && !phone && !(ofWork && menu.side === 'write');

  const item = (e: MenuEntry): MenuItem => ({ label: nameOf(e, t), ...(e === lit ? { checked: true } : {}), onSelect: () => go(...stepsOf(e.slug)) });
  const second: MenuItem[] = [
    ...(menu.side === 'learn' && facts.leads ? [{ label: t('cogitaMenu.teacherMode'), checked: facts.teaching, onSelect: () => setTeachChoice(lib.libraryId, facts.teaching ? 'learn' : 'lead') }] : []),
    ...menu.more.map(item),
    ...(orbis && facts.writes && facts.world ? [{ label: t('orbisTransfer.enter'), onSelect: () => { window.location.hash = partPath('orbis', 'transfer', lib.libraryId); } }] : []),
    ...(other !== null && !beside ? [{ label: other.label, icon: other.icon, onSelect: () => { window.location.hash = other.to; } }] : [])
  ];
  const group = (items: readonly MenuItem[], above: string): MenuItem[] => items.map((one, i) => (i === 0 ? { ...one, above } : one));
  const first = rest.map(item);
  const items: MenuItem[] = [...first, ...(first.length > 0 ? group(second, '') : second), ...group(menu.older.map(item), t('cogitaMenu.older'))];

  return (
    <nav ref={ref} className="cg-subtabs cg-parttabs mo-bar" aria-label={menu.side === 'write' ? t('cogitaMenu.toWrite') : t('cogitaMenu.toLearn')} data-menu-side={menu.side}>
      {shown.map((e) => (
        <a key={e.id} className={e === lit ? 'is-on' : ''} aria-current={e === lit ? 'page' : undefined} href={href(...stepsOf(e.slug))} data-menu={e.id}>{nameOf(e, t)}</a>
      ))}
      {items.length > 0 && (
        <MenuButton
          label={t('cogitaMenu.moreLabel')}
          className={under === null ? 'cg-subtabs-more' : 'cg-subtabs-more is-on'}
          trigger={<>{under === null ? t('cogitaMenu.more') : nameOf(under, t)}<Icon name="chevron" /></>}
          items={items}
          onOpen={onMore}
        />
      )}
      {beside && other !== null && <a className="cg-other-part" href={other.to} data-menu-other=""><Icon name={other.icon} />{other.label}</a>}
      <Marker on={lit?.id ?? ''} kind="subtabs" />
    </nav>
  );
}

/** The second row: the tabs of the lit entry, when it has more than one now. */
function PlaceTabs({ place, facts }: { place: MenuPlace; facts: MenuFacts }) {
  const t = useT();
  const { href } = useCtx();
  const found = tabsOf(place.entry, place.trail, facts);
  if (found === null || place.entry === null) return null;
  return (
    <nav key={place.entry.id} className="cg-subtabs cg-placetabs mo-bar" aria-label={nameOf(place.entry, t)}>
      {found.tabs.map((x) => (
        <a key={x.slug} className={x.slug === found.on ? 'is-on' : ''} aria-current={x.slug === found.on ? 'page' : undefined} href={href(...stepsOf(x.slug))} data-menu-tab={x.key}>{t(`cogitaMenu.tabs.${x.key}`)}</a>
      ))}
      <Marker on={found.on} kind="subtabs" />
    </nav>
  );
}
