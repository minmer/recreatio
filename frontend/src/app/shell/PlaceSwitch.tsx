/** The choice between the views of one place (`places.ts`), under the head of the app. */

import { useEffect, useRef } from 'react';

import { useT } from '../core/i18n';
import { viewPath, type View } from '../routes';
import { Marker } from '../ui/useMarker';
import { placeNameOf } from './places';

const WORDS: Partial<Record<View, string>> = {
  calendar: 'calendar', tasks: 'tasks', bookings: 'bookings', masses: 'masses', chat: 'chat', sms: 'sms',
  people: 'everybody', contacts: 'phone', registry: 'register', areas: 'all', wspolnoty: 'communities', roles: 'roles'
};

/* No numbers here: they stand once, in the menu. */
export function PlaceSwitch({ at, choices }: { at: View; choices: readonly View[] }) {
  const t = useT();
  const bar = useRef<HTMLElement>(null);
  /* On a narrow phone the strip scrolls: the chosen one is brought into sight. Only the strip moves, never the page. */
  useEffect(() => {
    const strip = bar.current;
    const on = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (strip && on) strip.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth - strip.clientWidth);
  }, [at, choices.length]);
  /* A view that fills the screen (the conversations) takes the strip's height off its own. */
  useEffect(() => {
    const strip = bar.current;
    if (strip === null) return;
    const taken = strip.offsetHeight + parseFloat(getComputedStyle(strip).marginBottom) + (parseFloat(getComputedStyle(strip.parentElement!).rowGap) || 0);
    document.documentElement.style.setProperty('--wk-places-h', `${Math.ceil(taken)}px`);
    return () => { document.documentElement.style.removeProperty('--wk-places-h'); };
  }, [at, choices.length]);
  const place = placeNameOf(at);
  if (choices.length === 0 || place === null) return null;
  return (
    <nav ref={bar} className="wk-tabs mo-bar wk-places" aria-label={t(`connected.place.nav.${place}`)} data-places={place}>
      {choices.map((view) => (
        <a key={view} className={at === view ? 'wk-tab wk-tab-on' : 'wk-tab'} aria-current={at === view ? 'page' : undefined} href={viewPath(view)} data-place={view}>
          {t(`connected.place.${WORDS[view]}`)}
        </a>
      ))}
      <Marker on={at} />
    </nav>
  );
}
