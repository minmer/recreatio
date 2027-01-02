/**
 * BUILD UP — whether a board that is explained grows with the words (on, the default) or stands there whole from the beginning. One setting of
 * this device for everything that is told along a board; the button belongs to the controls of whoever tells it, always in sight.
 * Whoever owns the keys hands them to `buildKey`: B, or "." (the "black screen" button of a presenter sends one of them).
 */

import { useSyncExternalStore } from 'react';

import { useT } from '../../../../core/i18n';

const KEY = 'recreatio.boards.build';
const read = (): boolean => { try { return globalThis.localStorage?.getItem(KEY) !== '0'; } catch { return true; } };
let on: boolean | null = null;
const listeners = new Set<() => void>();
const now = (): boolean => (on ??= read());
const tell = (): void => { for (const l of listeners) l(); };
export function setBuildUp(next: boolean): void {
  if (next === now()) return;
  on = next;
  try { globalThis.localStorage?.setItem(KEY, next ? '1' : '0'); } catch { /* without storage: until the page is loaded again */ }
  tell();
}
/* another window of this device */
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { on = read(); tell(); } });

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useBuildUp = (): boolean => useSyncExternalStore(subscribe, now, () => true);

/** True when the key was this one: the setting is changed. */
export function buildKey(e: { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean; readonly repeat?: boolean }): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat === true || (e.key !== 'b' && e.key !== 'B' && e.key !== '.')) return false;
  setBuildUp(!now());
  return true;
}

export function BuildUpButton({ className = 'wk-btn wk-btn-quiet wk-btn-small' }: { readonly className?: string }) {
  const t = useT();
  const pressed = useBuildUp();
  return <button type="button" className={className} aria-pressed={pressed} onClick={() => setBuildUp(!pressed)} title={t('scheme.ui.buildTip')} aria-keyshortcuts="B" data-build-up={pressed ? 'on' : 'off'}>{t('scheme.ui.build')}</button>;
}
