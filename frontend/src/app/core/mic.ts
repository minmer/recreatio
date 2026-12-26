/**
 * 2026-12-26 — THE MICROPHONE, OPENED ONE WAY FOR EVERY PART (voice messages in the chat, the Cantorium). In a browser this is
 * `getUserMedia`; in the Android app four things are missing around it, and each looked like "the microphone sometimes does not work":
 *
 *   one question at a time   the app's shell remembers only the LAST permission question: a second request while the first is open
 *                            leaves the first waiting for ever. `openMic` puts requests in a row.
 *   refused for good         after two refusals Android never asks again; only the phone's settings help (`micSettings`).
 *   screen and background    a phone whose screen goes dark, or an app behind another one, records silence. `watchMic` keeps the
 *                            screen on while the microphone is open and says when the app was left (`left`).
 *   silenced                 switched off in the quick settings, or taken by a call: the recording runs on with silence. `watchMic`
 *                            asks the phone once a second and says so (`silenced`).
 *
 * The native half is `MicPlugin.java`; an app built before it simply has no plugin, and everything else still works.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';

interface MicPlugin {
  status(): Promise<{ readonly granted: boolean; readonly silenced: boolean }>;
  keepOn(options: { readonly on: boolean }): Promise<void>;
  openSettings(): Promise<void>;
}

const Mic = registerPlugin<MicPlugin>('Mic');
const app = (): boolean => Capacitor.isNativePlatform();
const plugin = (): boolean => app() && Capacitor.isPluginAvailable('Mic');

let row: Promise<unknown> = Promise.resolve();

/** `getUserMedia`, one request after the other. In the app a chosen input that is gone (a headset unplugged) falls back to the phone's own. */
export function openMic(audio: MediaTrackConstraints | true): Promise<MediaStream> {
  const ask = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio });
    } catch (e) {
      const gone = e instanceof DOMException && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError');
      if (!gone || !app() || audio === true || audio.deviceId === undefined) throw e;
      return navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: undefined } });
    }
  };
  const next = row.then(ask, ask);
  row = next.catch(() => undefined);
  return next;
}

/** Opens the phone's settings of this app; null where there are none to open (a browser, an older app). */
export const micSettings = (): (() => void) | null => (plugin() ? () => { void Mic.openSettings().catch(() => undefined); } : null);

let holders = 0;

/** Watch an open microphone until the returned function is called. Only the app calls back; in a browser nothing happens. */
export function watchMic(on: { readonly left?: () => void; readonly silenced?: (now: boolean) => void }): () => void {
  if (!app()) return () => undefined;
  const has = plugin();
  let over = false, was = false;
  const hidden = () => { if (document.visibilityState === 'hidden' && !over) on.left?.(); };
  document.addEventListener('visibilitychange', hidden);
  holders += 1;
  if (has && holders === 1) void Mic.keepOn({ on: true }).catch(() => undefined);
  const timer = has && on.silenced !== undefined ? window.setInterval(() => {
    Mic.status().then((s) => { if (!over && s.silenced !== was) { was = s.silenced; on.silenced?.(was); } }, () => undefined);
  }, 1000) : undefined;
  return () => {
    if (over) return;
    over = true;
    document.removeEventListener('visibilitychange', hidden);
    window.clearInterval(timer);
    holders -= 1;
    if (has && holders === 0) void Mic.keepOn({ on: false }).catch(() => undefined);
  };
}
