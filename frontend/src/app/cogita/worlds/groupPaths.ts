/**
 * 2026-12-26 — DIE WEGE ZWISCHEN DEN WELTEN EINER GRUPPE (documentation/COGITA-WORLDS.md, 4b), nur Adressen:
 * <code>
 *   groupHash     die Karte der Gruppe: `#/workspace/learn/<baza>/swiaty[/<gruppe>]`, mit dem Weg zurück dorthin, wo man stand (`?z=`)
 *   worldHash     eine Welt, von der Karte aus, sofort offen; × führt wieder auf die Karte. Die eigene genau dort, wo man aus ihr kam
 *   goFrom        dorthin gehen und merken, woher (`cgFrom`: Zurück geht in der Geschichte zurück, `leaveTo.ts`)
 * </code>
 * Die Karte der Gruppe behält von der Welt nur den Weg, nicht was hinter ihrem „?" stand: so wächst keine Adresse. Geprüft in `scripts/app-worlds-map-check.mjs`.
 */

import type { MouseEvent } from 'react';

import { backOf, withBack } from '../../ui/stage/stageModel';
import { cogitaPath } from '../parts';

/** Das Wort der Adresse (`parts.ts`). */
export const GROUP_WORD = 'swiaty';

const bare = (hash: string): string => { const at = hash.indexOf('?'); return at < 0 ? hash : hash.slice(0, at); };
const inWorld = (hash: string, libraryId: string): boolean => { const own = cogitaPath(libraryId, 'swiat'); return bare(hash) === own || bare(hash).startsWith(`${own}/`); };

export function groupHash(libraryId: string, groupId: string | null, from: string): string {
  const to = cogitaPath(libraryId, GROUP_WORD, ...(groupId === null ? [] : [groupId]));
  return inWorld(from, libraryId) ? withBack(to, bare(from)) : to;
}

/** `at`: die Adresse der Karte der Gruppe, auf der man steht. */
export function worldHash(libraryId: string, at: string): string {
  const from = backOf(at);
  return withBack(from !== null && inWorld(from, libraryId) ? bare(from) : cogitaPath(libraryId, 'swiat'), at);
}

export function goFrom(e: Pick<MouseEvent, 'defaultPrevented' | 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'preventDefault'>, target: string): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const was = window.location.hash;
  window.location.hash = target;
  if (window.location.hash !== was) window.history.replaceState({ ...(window.history.state as object | null), cgFrom: was }, '');
}
