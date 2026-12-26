/**
 * 2026-12-25 — THE CANTORIUM'S ADDRESSES (documentation/CANTORIUM.md "Where it lives"): the words after `#/workspace/cantorium`, in
 * one place — the router (`CantoriumView.tsx`) reads them, every link is made here. Pure.
 */

import { viewPath } from '../../routes';

/** The modes of the session screen, in the order of its tabs, with their address words. */
export type SessionMode = 'record' | 'regie' | 'edit' | 'mix';
export const MODE_WORDS: Readonly<Record<SessionMode, string>> = { record: 'nagrywanie', regie: 'rezyserka', edit: 'edycja', mix: 'miks' };
export const MODES: readonly SessionMode[] = ['record', 'regie', 'edit', 'mix'];

/** The mode an address word names (anything else: recording). */
export const modeOf = (word: string | undefined): SessionMode => MODES.find((m) => MODE_WORDS[m] === word) ?? 'record';

/** The studio's own pages. */
export const DEVICES = 'urzadzenia';
export const PRACTICE = 'cwiczenie';
export const LICENCES = 'licencje';
/** A new session from a Library score: `cantorium/nowa?nuty=<library>~<entry>~<item>`. */
export const NEW_FROM_SCORE = 'nowa';
/** The studio list even when there is only one studio. */
export const ALL_STUDIOS = 'wszystkie';

export const studiosPath = (all = false): string => `${viewPath('cantorium')}${all ? `?${ALL_STUDIOS}` : ''}`;
export const studioPath = (studioId: string, ...rest: readonly string[]): string => viewPath('cantorium', studioId, ...rest);
export const sessionPath = (studioId: string, sessionId: string, mode: SessionMode = 'record', ...rest: readonly string[]): string =>
  viewPath('cantorium', studioId, sessionId, MODE_WORDS[mode], ...rest);
