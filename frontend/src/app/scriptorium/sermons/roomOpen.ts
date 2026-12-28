/**
 * THE PUBLIC ROOM OF A SCRIPTORIUM, OPENED (2026-12-20; on its own since 2026-12-28) — the one way in for the modules of a page (`RoomCard.tsx`,
 * `showcase/`): what the area shows its visitors (`library/libraryOpen.ts`), the published sermons and structures as a room (`room.ts`), and in it
 * what the page chose.
 */

import { useMemo } from 'react';

import { AUDIENCES, SERMON_KINDS, str } from '../../library/libraryKinds';
import { usePageLibrary } from '../../library/libraryOpen';
import type { LibraryStore } from '../../library/libraryStore';
import { visitorData } from '../../library/visitorSees';
import { publicationsIn } from './publish';
import { filterSermons, NO_FILTER, roomOf, type Room } from './room';

/** Was die Seite fest wählt (im Seiteneditor) — der Besucher filtert darin weiter. */
export interface RoomPreset {
  readonly kind: string; readonly audience: string; readonly topic: string; readonly series: string;
  /** 2026-12-23 — only texts in this language (`de`), only days written in this strand. */
  readonly lang?: string; readonly strand?: string;
}

export interface OpenedRoom {
  /** Everything published here. */
  readonly whole: Room;
  /** What the page chose. */
  readonly kept: Room;
  /** The text a published copy was made of, by the id of the copy. */
  readonly sourceOf: ReadonlyMap<string, string>;
}

const sameWord = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The preset over a room: words as a person writes them („Roraty“ like „roraty“, a structure by its title). */
export function presetOf(all: Room, preset: RoomPreset): Room {
  const value = (list: readonly { readonly value: string; readonly label: string }[], word: string) => list.find((o) => sameWord(o.value, word) || sameWord(o.label, word))?.value ?? word.trim();
  const series = all.structures.find((m) => m.project.id === preset.series || sameWord(str(m.project.data, 'title'), preset.series))?.project.id ?? preset.series;
  const kept = filterSermons(all.sermons, { ...NO_FILTER, kind: value(SERMON_KINDS, preset.kind), audience: value(AUDIENCES, preset.audience), topic: preset.topic, series, lang: (preset.lang ?? '').trim().toLowerCase(), strand: (preset.strand ?? '').trim() });
  return kept.length === all.sermons.length ? all : { ...all, sermons: kept };
}

/**
 * `dressed`: also a member of the area sees here what a visitor sees (a visitor's store comes dressed already) — nothing proposed, no private work.
 */
export function useRoom(library: string, preset: RoomPreset, dressed = false): { readonly store: LibraryStore | null; readonly room: OpenedRoom | null; readonly state: 'loading' | 'ready' | 'closed' } {
  const { store, revision, state } = usePageLibrary(library === '' ? null : library);
  const whole = useMemo(() => {
    if (store === null) return null;
    const publications = [...publicationsIn([{ libraryId: library, all: () => store.all() }]).values()];
    const originals = dressed ? store.all().map((e) => ({ ...e, data: visitorData(e.kind, e.data) })) : store.all();
    return { room: roomOf(publications, store, originals), sourceOf: new Map(publications.map((p) => [p.entry.id, p.source])) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision, library, dressed]);
  const room = useMemo(() => (whole === null ? null : { whole: whole.room, kept: presetOf(whole.room, preset), sourceOf: whole.sourceOf }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [whole, preset.kind, preset.audience, preset.topic, preset.series, preset.lang, preset.strand]);
  return { store, room, state };
}
