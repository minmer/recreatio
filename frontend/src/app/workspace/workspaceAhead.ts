/**
 * 2026-12-20 — WHAT THE WARSZTAT PREPARES while somebody is still looking at its first page (`core/ahead.ts`, all of it `idle`): the
 * light copy of the whole structure — areas, modules, calendars, conversations — and the conversations that will probably be opened
 * (`chat/chatAhead.ts`), each into the copies of this device (`core/copies.ts`); and the parts of the program behind the menu.
 * Where this device may keep no copies only the program is fetched: an answer nobody keeps would be asked for nothing.
 */

import { useEffect } from 'react';

import { loadAgenda } from '../calendar/agenda';
import { loadCalendars } from '../calendar/calendar';
import { loadBookings } from '../calendar/calendarBookings';
import { openingRange } from '../calendar/calendarModel';
import { loadTasks } from '../calendar/tasks';
import { useWorldsAhead } from '../cogita/worldsAhead';
import { ahead, type AheadTask } from '../core/ahead';
import { copiesOf } from '../core/copies';
import { remembered } from '../core/prefs';
import { keysFor } from '../core/ringOf';
import type { Who } from '../core/session';
import { areasNow, chatsNow, modulesNow } from './viewData';

/** First the page that was asked for; the rest a moment later. */
const BREATH_MS = 2500;

const CODE: readonly AheadTask[] = [
  { key: 'code:learn', kind: 'code', when: 'idle', run: () => import('../cogita/LearnView') },
  { key: 'code:event', kind: 'code', when: 'idle', run: () => import('../calendar/EventDialog') }
];

export function useWorkspaceAhead(who: Who): void {
  useWorldsAhead(who);
  useEffect(() => {
    let back: (() => void)[] = [];
    let gone = false;
    const timer = setTimeout(() => {
      back.push(ahead(CODE));
      void keysFor(who, 'kept').catch(() => keysFor(who)).then(({ ring }) => {
        if (gone || ring === null || copiesOf() === null) return;
        back.push(ahead([
          {
            key: 'structure:chats', kind: 'data', when: 'idle',
            run: async () => {
              const chats = await chatsNow();
              const { chatsAhead } = await import('../chat/chatAhead');
              if (!gone) back.push(chatsAhead(ring, chats));
            }
          },
          { key: 'structure:areas', kind: 'data', when: 'idle', run: () => areasNow() },
          { key: 'structure:modules', kind: 'data', when: 'idle', run: () => modulesNow() },
          { key: 'structure:calendars', kind: 'data', when: 'idle', run: () => loadCalendars() },
          {
            /* The days the calendar opens with, as it asks for them. */
            key: 'structure:agenda', kind: 'data', when: 'idle',
            run: async () => {
              const { from, to } = openingRange(await remembered('calendar.view', ''), window.matchMedia?.('(max-width: 40rem)').matches === true);
              await Promise.all([loadAgenda(from, to), loadTasks(from, to), loadBookings(from, to)]);
            }
          }
        ]));
      }, () => undefined);
    }, BREATH_MS);
    return () => { gone = true; clearTimeout(timer); for (const one of back) one(); back = []; };
  }, [who]);
}
