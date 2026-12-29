/**
 * `#/moje` — ALL MY GROUPS and the switch between them: a signpost each, with what I am there and when the next date is. With a single group
 * the list would only stand in the way, so its entrance is here at once.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { loadAgenda } from '../calendar/agenda';
import { hueOf } from '../calendar/calendarModel';
import { LinkChatsSection } from '../chat/LinkChatJoin';
import { useT } from '../core/i18n';
import { Unreachable, type Who } from '../core/session';
import { useNow } from '../core/useNow';
import { linkChats } from '../links/linkPerson';
import { viewPath } from '../routes';
import { Loading } from '../ui/Loading';
import { splitPath } from '../ui/pathName';
import { farWords } from '../ui/trail/far';
import { Post, Posts, Quiet } from '../ui/trail/Trail';
import { entrancePath } from './arrange';
import { Away } from './bits';
import { myPlaces, type Place, type Places } from './caller';
import { positionsOf } from './people';

/** From this many on one looks for a name instead of reading the list. */
const SEARCH_FROM = 9;

export function MyGroups({ only, onWho }: { readonly only: (areaId: string) => ReactNode; readonly onWho?: (who: Who) => void }) {
  const t = useT();
  const now = useNow();
  const [found, setFound] = useState<Places | 'away' | { readonly why: string } | undefined>(undefined);
  const [nextOf, setNextOf] = useState<ReadonlyMap<string, { readonly at: Date; readonly allDay: boolean }>>(new Map());
  const [looseChats, setLooseChats] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState('');

  const look = useCallback(() => {
    setFound(undefined);
    let alive = true;
    void myPlaces().then((places) => {
      if (!alive) return;
      setFound(places);
      if (places.who !== null) onWho?.(places.who);
      if (places.places.length < 2) return;
      /* What comes next in each: one question for all of them. The list stands without it. */
      const from = new Date();
      if (places.places.some((p) => p.by !== 'seat')) {
        void loadAgenda(from, new Date(from.getTime() + 60 * 86_400_000)).then(({ occurrences }) => {
          const out = new Map<string, { at: Date; allDay: boolean }>();
          for (const o of [...occurrences].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
            const at = new Date(o.startsAt);
            if (at > from && o.status !== 'cancelled' && !out.has(o.areaId.toLowerCase())) out.set(o.areaId.toLowerCase(), { at, allDay: o.allDay });
          }
          if (alive) setNextOf(out);
        }, () => undefined);
      }
      if (places.who === null && places.links.length > 0) {
        void linkChats().then((chats) => {
          const known = new Set(places.places.map((p) => p.areaId.toLowerCase()));
          if (alive) setLooseChats(new Set(chats.filter((c) => !known.has(c.areaId.toLowerCase())).map((c) => c.invitationId)));
        }, () => undefined);
      }
    }, (e: unknown) => { if (alive) setFound(e instanceof Unreachable ? 'away' : { why: e instanceof Error ? e.message : '' }); });
    return () => { alive = false; };
  }, [onWho]);
  useEffect(look, [look]);

  const places = found !== undefined && typeof found === 'object' && 'places' in found ? found : null;
  const shown = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase(t.locale);
    return (places?.places ?? []).filter((p) => p.name.toLocaleLowerCase(t.locale).includes(wanted))
      .sort((a, b) => splitPath(a.name).last.localeCompare(splitPath(b.name).last, t.locale, { sensitivity: 'base', numeric: true }));
  }, [places, query, t.locale]);

  if (found === undefined) return <div className="gs-page gs-plain"><Loading label={t('groupHome.list.loading')} shape="list" rows={4} /></div>;
  if (found === 'away') return <Away onAgain={() => { look(); }} />;
  if (places === null) return <Away onAgain={() => { look(); }} why={(found as { why: string }).why} />;
  if (places.places.length === 1 && looseChats.size === 0) return <>{only(places.places[0]!.areaId)}</>;

  const words = (p: Place): string => {
    if (p.by === 'link') {
      const mine = new Set(places.me?.roles.map((r) => r.id.toLowerCase()));
      const row = p.doc.view?.people.find((x) => (x.linkRoleId !== null && mine.has(x.linkRoleId.toLowerCase())) || (x.links ?? []).some((id) => mine.has(id.toLowerCase())));
      const held = positionsOf(p.doc, t.lang).filter((x) => (x.roleId !== null && mine.has(x.roleId.toLowerCase())) || row?.positions.includes(x.key) === true).map((x) => x.word);
      if (held.length > 0) return held.join(', ');
    }
    return p.level === 'admin' ? t('groupHome.list.lead') : '';
  };

  return (
    <div className="gs-page gs-plain" data-my-units="">
      <h1 className="wk-h1">{t('groupHome.title')}</h1>
      {places.places.length === 0 ? (
        <Quiet action={places.who === null ? <p className="wk-actions"><a className="wk-btn" href={viewPath('areas')}>{t('groupHome.stranger.signIn')}</a></p> : undefined}>
          {t(places.who !== null ? 'groupHome.list.noneAccount' : places.links.length > 0 ? 'groupHome.list.noneLink' : 'groupHome.list.nobody')}
        </Quiet>
      ) : (
        <>
          {places.places.length >= SEARCH_FROM && (
            <label className="wk-field gs-search"><span>{t('groupHome.list.search')}</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          )}
          <Posts>
            {shown.map((p) => {
              const { last, before } = splitPath(p.name);
              const next = nextOf.get(p.areaId.toLowerCase());
              return (
                <div key={p.areaId} data-my-unit={p.areaId}>
                  <Post hue={hueOf(p.areaId)} href={entrancePath(p.areaId)} title={last === '' ? t('groupHome.nameless') : last}
                    sub={[words(p), before].filter((x) => x !== '').join(', ')} far={next === undefined ? undefined : farWords(next.at, now, t.locale, next.allDay)} />
                </div>
              );
            })}
          </Posts>
          {shown.length === 0 && <p className="gs-hint">{t('groupHome.list.noMatch')}</p>}
        </>
      )}
      {places.links.filter((l) => looseChats.has(l.invitationId)).map((l) => <LinkChatsSection key={l.token} invitationId={l.invitationId} />)}
    </div>
  );
}

