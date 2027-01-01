/** ORBIS — HOW A CHOICE IS CALLED in the person's language: a subject up to a class, an extra by its title. */

import type { T } from '../../../core/i18n';
import type { Rest, Stand } from '../../core/filters';
import type { Chosen } from '../../run/chosen';
import type { World, WorldFilter } from '../../world/world';
import { wordsOf } from '../wordsOf';

export function sayings(chosen: Chosen, world: World, t: T) {
  const words = (w: Parameters<typeof wordsOf>[0]): string => wordsOf(w, t.lang, world.language);
  const one = (test: (f: WorldFilter) => boolean): WorldFilter | undefined => world.filters.find((f) => f.track !== undefined && test(f));
  const subject = (name: string): string => words(one((f) => f.subject === name)?.track?.subject) || name;
  const step = (s: Pick<Stand, 'subject' | 'class'>): string => t('orbisChoice.name.step', { subject: subject(s.subject), class: s.class });
  return {
    words, subject, step,
    /** For a tower that waits. */
    comesWith: (s: Pick<Stand, 'subject' | 'class'>): string => t('orbisChoice.tower.comesWith', { subject: subject(s.subject), class: s.class }),
    /** Of a tower chosen in part: when the rest comes. What nobody chose is not mentioned (rule 11), but then nobody says either that everything is here. */
    rest: ({ coming, silent }: Rest, on: number): string | null => (coming.length > 0 ? t('orbisChoice.tower.comesBy', { on, count: on + coming.length, class: Math.max(...coming.map((c) => c.step.class)) }) : silent.length > 0 ? null : t('orbisChoice.tower.whole')),
    curriculum: (name: string): string => words(one((f) => f.curriculum === name)?.track?.curriculum) || name,
    /** With everything beneath it, as it is taken. */
    upTo: (s: Pick<Stand, 'subject' | 'class'>): string => t('orbisChoice.name.upTo', { subject: subject(s.subject), class: s.class }),
    filter: (f: WorldFilter): string => (f.track === undefined ? words(f.title) : t('orbisChoice.name.upTo', { subject: words(f.track.subject), class: f.class! })),
    /** The subject or the extra itself, without a class. */
    of: (f: WorldFilter): string => words(f.track?.subject ?? f.title),
    extra: (id: string): string | null => { const f = world.filters.find((o) => o.id === id) ?? chosen.now?.own.find((o) => o.id === id); return f === undefined ? null : words(f.title); },
    extraFor: (id: string): string => words((world.filters.find((o) => o.id === id) ?? chosen.now?.own.find((o) => o.id === id))?.for),
    tower: (id: string): string => words(world.towers.get(id)?.title)
  };
}
export type Sayings = ReturnType<typeof sayings>;
