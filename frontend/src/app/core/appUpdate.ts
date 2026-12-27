/**
 * EINE NEUE FASSUNG DER APP (2026-12-27) — die Seite zum Baustein `AppUpdate`
 * (`android/app/src/update`, Updates.java). Es gibt ihn nur in den Ausgaben,
 * die als APK aufs Telefon kommen; im Browser und in der App aus Google Play
 * steht hier `null`, und niemand zeigt etwas davon.
 *
 * Nachgesehen wird im Hintergrund zweimal am Tag (das macht Android) und wenn
 * die App nach vorn kommt, höchstens alle drei Stunden. Geladen und eingespielt
 * wird erst auf Tippen, in einem Fenster von Android (`startUpdate`).
 */

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useEffect, useSyncExternalStore } from 'react';

import { appLang } from './i18n';

interface Version { readonly versionName: string; readonly versionCode: number }

export interface AppVersion extends Version {
  /** Wann zuletzt nachgesehen wurde (ms), 0: noch nie. */
  readonly checkedAt: number;
  /** Kam die letzte Nachfrage durch? */
  readonly reached: boolean;
  /** Die neuere Fassung — fehlt, wenn diese die neueste ist. */
  readonly next?: Version & { readonly size: number };
}

interface AppUpdatePlugin {
  state(options: { lang: string; check: '' | 'stale' | 'now' }): Promise<AppVersion>;
  start(): Promise<void>;
  addListener(event: 'changed', fn: () => void): Promise<PluginListenerHandle>;
}

const Plugin = registerPlugin<AppUpdatePlugin>('AppUpdate');

/** Erneuert sich diese App selbst? */
export const updatesItself = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AppUpdate');
  } catch {
    return false;
  }
};

let state: AppVersion | null = null;
let started = false;
const listeners = new Set<() => void>();

async function look(check: '' | 'stale' | 'now'): Promise<AppVersion | null> {
  try {
    state = await Plugin.state({ lang: appLang(), check });
    listeners.forEach((fn) => fn());
  } catch { /* dann bleibt, was bekannt war */ }
  return state;
}

function start(): void {
  if (started || !updatesItself()) return;
  started = true;
  void look('stale');
  void Plugin.addListener('changed', () => void look(''));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void look('stale'); });
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Diese Fassung und die neuere, falls es eine gibt; `null`: hier erneuert sich nichts selbst. */
export function useAppVersion(): AppVersion | null {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => state);
}

/** Gleich nachsehen, von Hand (`shell/updateSearch.ts`). */
export const checkForUpdate = (): Promise<AppVersion | null> => look('now');

/** Laden und einspielen — das Fenster von Android übernimmt. */
export const startUpdate = (): Promise<void> => Plugin.start();

/** Wann eine Fassung gebaut wurde: ihre Zahl sind die Minuten seit 2026-01-01 UTC (build.gradle). */
export const builtAt = (version: Version): Date => new Date(Date.UTC(2026, 0, 1) + version.versionCode * 60_000);
