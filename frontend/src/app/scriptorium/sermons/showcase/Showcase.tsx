/**
 * THE GALLERY OF SERMONS (2026-12-28; documentation/SCRIPTORIUM.md „The gallery of sermons") — for whoever comes by and does not search: one sermon
 * large, the others as pictures and titles. A module of a page (`pages/parts/sermonShowcase.tsx`); searching stays the task of the Lektorium.
 *
 * <code>
 *   strip            one line: the title, the day, play
 *   block            the large sermon
 *   tall, whole      the large sermon and the gallery
 * </code>
 *
 * A sermon, a question or a series opens in the same room and under the same address as in the Lektorium (`RoomCard` with `inside`). The gallery
 * stays where it is meanwhile, unseen: back leads to the same place of it, with the same pictures.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { PartSize } from '../../../pages/part';
import { later } from '../../../ui/later';
import { Loading } from '../../../ui/Loading';
import { Swap } from '../../../ui/swap';
import { atHome, HOME, othersHere, useWhere } from '../roomAddress';
import { useRoom, type OpenedRoom, type RoomPreset } from '../roomOpen';
import type { OpenFile } from '../SermonPlayer';
import { Gallery, ToAll } from './Gallery';
import { leadOf, shownIn } from './showcaseModel';
import type { ShowGroup } from './showcaseSettings';
import { Stage } from './Stage';
import { GoContext, type Patch } from './ways';
import './showcase.css';

const RoomCard = later(() => import('../RoomCard').then((m) => m.RoomCard));

export interface ShowcaseProps {
  readonly library: string;
  readonly title: string;
  /** The sermon that stands large; empty: the newest. */
  readonly sermon: string;
  readonly group: ShowGroup;
  /** How many of the others at first; 0: none. */
  readonly count: number;
  readonly preset: RoomPreset;
  readonly size: PartSize;
  readonly whole: boolean;
  readonly prefix: string;
}

const isoToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function Showcase(p: ShowcaseProps) {
  const t = useT();
  const { store, room, state } = useRoom(p.library, p.preset, true);
  const openFile = useCallback<OpenFile>((ref) => (store === null || room === null ? Promise.resolve(null) : store.openFile(room.whole.fileOf(ref))), [store, room]);
  const tall = p.whole || p.size.height === 'tall';
  const waiting = state === 'loading';
  return (
    <div className="ss" data-show={p.size.height === 'strip' && !p.whole ? 'strip' : tall ? 'tall' : 'block'} data-whole={p.whole || undefined}>
      <Swap ready={!waiting} placeholder={<Loading shape={tall ? 'card' : 'lines'} label={t('common.loading')} />}>
        {waiting ? null : room === null ? (
          <Calm title={p.title} says={t('sermonShowcase.closed')}><button type="button" className="wk-btn wk-btn-line" onClick={() => window.location.reload()}>{t('sermonShowcase.again')}</button></Calm>
        ) : <Shown {...p} room={room} openFile={openFile} tall={tall} />}
      </Swap>
    </div>
  );
}

function Calm({ title, says, children }: { title: string; says: string; children?: React.ReactNode }) {
  return <>{title !== '' && <h2 className="ss-head">{title}</h2>}<div className="ss-calm"><p>{says}</p>{children}</div></>;
}

/** What scrolls around an element: the window, or the full screen it stands in. */
function scrollerOf(el: HTMLElement | null): Element {
  for (let at = el?.parentElement ?? null; at !== null; at = at.parentElement) if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  return document.scrollingElement ?? document.documentElement;
}

function Shown({ library, title, sermon: chosen, group, count, preset, size, whole, prefix, room, openFile, tall }: ShowcaseProps & { room: OpenedRoom; openFile: OpenFile; tall: boolean }) {
  const t = useT();
  const [where, setWhere] = useWhere('showcase', prefix, library);
  /* a link to a sermon of another Scriptorium belongs to the module of that one */
  const foreign = where.open !== null && !room.whole.has(where.open) && othersHere(prefix).some((x) => x.library !== library);
  const opened = !atHome(where) && !foreign;

  const list = useMemo(() => shownIn(room.kept.sermons, preset.kind), [room, preset.kind]);
  const lead = useMemo(() => leadOf(list, room.whole.sermons, chosen, isoToday(), room.sourceOf), [list, room, chosen]);
  const rest = useMemo(() => (group === 'new' ? list.filter((s) => s.id !== lead?.id) : list), [group, list, lead]);

  /* -- there and back: the same place, the same thing in the hand of the keyboard -- */
  const top = useRef<HTMLDivElement | null>(null);
  const kept = useRef<{ readonly at: number; readonly from: HTMLElement | null } | null>(null);
  const go = useCallback((patch: Patch) => {
    kept.current = { at: scrollerOf(top.current).scrollTop, from: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setWhere({ ...HOME, ...patch });
  }, [setWhere]);
  const [seen, setSeen] = useState(!opened);
  const was = useRef(opened);
  useLayoutEffect(() => {
    if (!opened) setSeen(true);
    if (was.current === opened) return undefined;
    was.current = opened;
    if (opened) {
      top.current?.focus({ preventScroll: true });
      const frame = window.requestAnimationFrame(() => { const el = top.current; if (el !== null && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); });
      return () => window.cancelAnimationFrame(frame);
    }
    const back = kept.current;
    kept.current = null;
    if (back === null) return undefined;
    back.from?.focus({ preventScroll: true });
    /* the page measures its modules first (`PageParts.tsx`): the place is there some frames later. Whoever moves the page meanwhile is let go. */
    const until = performance.now() + 1500;
    const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    let held = 0;
    let frame = 0;
    const stop = () => { window.cancelAnimationFrame(frame); for (const h of HANDS) window.removeEventListener(h, stop, true); };
    const put = () => {
      const el = scrollerOf(top.current);
      held = Math.abs(el.scrollTop - back.at) <= 1 ? held + 1 : 0;
      if (held === 0) el.scrollTop = back.at;
      if (held < 6 && performance.now() < until) frame = window.requestAnimationFrame(put); else stop();
    };
    for (const h of HANDS) window.addEventListener(h, stop, true);
    put();
    return stop;
  }, [opened]);
  useEffect(() => () => { kept.current = null; }, []);

  const strip = size.height === 'strip' && !whole;
  const level = title === '' || strip ? 'h2' as const : 'h3' as const;
  return (
    <div className="ss-in" ref={top} tabIndex={-1}>
      {opened && <RoomCard library={library} title="" view="" preset={preset} size={size} whole prefix={`${prefix}o-`} inside={prefix} />}
      {(seen || !opened) && (
        <GoContext.Provider value={go}>
          <div className="ss-all-of-it" hidden={opened}>
            {lead === null ? <Calm title={title} says={t('sermonShowcase.empty')} /> : (
              <>
                {title !== '' && !strip && <h2 className="ss-head">{title}</h2>}
                <Stage sermon={lead} room={room.whole} openFile={openFile} strip={strip} newest={lead.id === list[0]?.id} level={level} quiet={opened} />
                {tall && count > 0 && rest.length > 0 && (group !== 'new' ? list.length > 1 : true) && <Gallery sermons={rest} room={room.whole} openFile={openFile} group={group} count={count} level={title === '' ? 'h3' : 'h4'} />}
                {!strip && list.length > 1 && <ToAll count={room.kept.sermons.length} />}
              </>
            )}
          </div>
        </GoContext.Provider>
      )}
    </div>
  );
}
