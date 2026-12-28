/**
 * THE ADDRESS OF THE PUBLIC ROOM (2026-12-20; on its own since 2026-12-28) — what stands behind `?` for a sermon, a second in it, a question and a
 * filtered list (`room.ts` names the keys). Two modules read and write it: the Lektorium (`RoomCard.tsx`) and the gallery (`showcase/`), so a
 * link of one opens in the other, and „back" of the browser is the way back in both.
 *
 * WHOSE TURN (`useWhere`): both may stand on one page, also over the same Scriptorium, but a sermon opens once.
 *
 * <code>
 *   a step inside a module    its key rides in the history (`smRoom`): this module answers, also after back and forward
 *   a link from outside       a sermon and a question: the gallery, where there is one; a list, a search, „a sentence": the Lektorium, where there is one
 *   one module alone          it answers everything, as before
 * </code>
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { hashParam } from '../archive';
import { secondsOf } from '../sermon';
import { FILTER_PARAMS, NO_FILTER, viewOf, viewWord, type RoomFilter, type RoomMode } from './room';

const ISSUE = 'lzg';

export interface Where { readonly open: string | null; readonly moment: number | null; readonly delivery: string | null; readonly view: RoomMode | null; readonly issue: string | null; readonly filter: RoomFilter }

/** Nothing opened, nothing chosen. */
export const HOME: Where = { open: null, moment: null, delivery: null, view: null, issue: null, filter: NO_FILTER };

/** „6:12" aus einer Adresse oder Sekunden. */
const momentOf = (raw: string | null): number | null => (raw === null || raw === '' ? null : /^\d+$/.test(raw) ? Number(raw) : secondsOf(raw));

export function readWhere(): Where {
  const filter = Object.fromEntries((Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]).map((k) => [k, hashParam(FILTER_PARAMS[k]) ?? ''])) as unknown as RoomFilter;
  return { open: hashParam('lo'), moment: momentOf(hashParam('lm')), delivery: hashParam('lw'), view: viewOf(hashParam('lv')), issue: hashParam(ISSUE), filter };
}

/** Die Adresse dieser Seite mit diesem Zustand. */
export function addressOf(w: Where): string {
  const [base, query = ''] = window.location.hash.split('?');
  const params = new URLSearchParams(query);
  const put = (key: string, value: string | null) => { if (value === null || value === '') params.delete(key); else params.set(key, value); };
  put('lo', w.open);
  put('lm', w.moment === null ? null : String(w.moment));
  put('lw', w.delivery);
  put(ISSUE, w.issue);
  put('lv', w.view === null ? null : viewWord(w.view));
  for (const key of Object.keys(FILTER_PARAMS) as (keyof RoomFilter)[]) put(FILTER_PARAMS[key], w.filter[key]);
  const next = params.toString();
  /* a page opened without `#…`: what follows a bare "?" would belong to the server, and nobody would read it */
  return `${window.location.pathname}${window.location.search}${base === '' && next !== '' ? '#/' : base}${next === '' ? '' : `?${next}`}`;
}

/** 2026-12-26 — the words of a link to „a sentence": put there by „Copy link", taken out as soon as somebody writes. */
export const WORDS = 'lz';
export const WORDS_DAY = 'lzd';
export const withWords = (address: string, text: string, when: string): string => {
  /* the part behind `#`: what stands before it („?fbclid=…“) is not ours */
  const at = address.indexOf('?', Math.max(0, address.indexOf('#')));
  const [base, query] = at < 0 || !address.includes('#') ? [address, ''] : [address.slice(0, at), address.slice(at + 1)];
  const params = new URLSearchParams(query);
  if (text === '') params.delete(WORDS); else params.set(WORDS, text);
  if (text === '' || when === '') params.delete(WORDS_DAY); else params.set(WORDS_DAY, when);
  const next = params.toString();
  return next === '' ? base : `${base}?${next}`;
};

/* -- Whose turn --------------------------------------------------------------------------------------------------------------------- */

export type RoomKind = 'room' | 'showcase';
export interface RoomHere { readonly key: string; readonly kind: RoomKind; readonly library: string }

const listed = (w: Where): boolean => w.view !== null || Object.values(w.filter).some((x) => x !== '');
export const atHome = (w: Where): boolean => w.open === null && w.issue === null && !listed(w);

/** `owner`: the module whose step this was, `null`: a link. `here`: the modules on the page. */
export function hasTurn(me: RoomHere, w: Where, owner: string | null, here: readonly RoomHere[]): boolean {
  if (atHome(w)) return true;
  if (owner !== null && here.some((x) => x.key === owner)) return owner === me.key;
  const wanted: RoomKind = w.open !== null || w.issue !== null ? 'showcase' : 'room';
  return me.kind === wanted || !here.some((x) => x.kind === wanted && x.library === me.library);
}

const here = new Map<object, RoomHere>();
const listeners = new Set<() => void>();
const tell = (but?: () => void): void => { for (const l of [...listeners]) if (l !== but) l(); };
const ownerNow = (): string | null => { const s = (window.history.state as { smRoom?: unknown } | null)?.smRoom; return typeof s === 'string' ? s : null; };
/** The other modules on the page. */
export const othersHere = (key: string): readonly RoomHere[] => [...here.values()].filter((x) => x.key !== key);

/**
 * Der Zustand in der Adresse. Ein anderes Kazanie ist ein Schritt, ein Filter keiner. `inside`: this room stands inside the gallery `key` — it is
 * that module, not another one.
 */
export function useWhere(kind: RoomKind, key: string, library: string, inside = false): [Where, (patch: Partial<Where>) => void] {
  const me = useRef<RoomHere>({ key, kind, library });
  me.current = { key, kind, library };
  const mine = useCallback((): Where => {
    const w = readWhere();
    return inside || hasTurn(me.current, w, ownerNow(), [...here.values()]) ? w : HOME;
  }, [inside]);
  const [where, setWhere] = useState<Where>(mine);
  const back = useCallback(() => setWhere(mine()), [mine]);
  useEffect(() => {
    if (!inside) here.set(me, me.current);
    listeners.add(back);
    window.addEventListener('popstate', back);
    window.addEventListener('hashchange', back);
    /* a module came or went: the turn may be another */
    if (inside) back(); else tell();
    return () => {
      here.delete(me);
      listeners.delete(back);
      window.removeEventListener('popstate', back);
      window.removeEventListener('hashchange', back);
      if (!inside) tell();
    };
  }, [back, inside, key, library]);
  const go = useCallback((patch: Partial<Where>) => {
    const was = mine();
    const next = { ...was, ...patch };
    const step = next.open !== was.open || next.issue !== was.issue || (next.view === 'sentence') !== (was.view === 'sentence') || (inside || kind === 'showcase' ? atHome(next) !== atHome(was) : false);
    window.history[step ? 'pushState' : 'replaceState']({ ...(window.history.state as object | null), smRoom: me.current.key }, '', addressOf(next));
    setWhere(next);
    tell(back);
  }, [back, mine, inside, kind]);
  return [where, go];
}
