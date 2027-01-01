/**
 * FETCHING — THE REQUEST OF THE SYSTEM, in the app on the phone (2026-12-31: written from the documents of Capacitor; nobody has tried it on a phone yet).
 * It sends nothing of the person: no cookies, no language, no kind of phone. What the website wants to keep on this device is thrown away.
 * It reads the whole answer before we see its size: the size is judged afterwards, only the time is limited.
 */
import { CapacitorCookies, CapacitorHttp } from '@capacitor/core';

import { native } from '../../core/platform';
import type { Wire } from './request';

const header = (all: Readonly<Record<string, string>>, name: string): string => Object.entries(all).find(([k]) => k.toLowerCase() === name)?.[1] ?? '';

/** Nothing of the website stays: neither with it nor under our own address, where the shell may put a copy. */
async function forget(url: string, cookies: string): Promise<void> {
  await CapacitorCookies.clearCookies({ url }).catch(() => undefined);
  for (const m of cookies.matchAll(/(?:^|[,\n]\s*)([\w!#$%&'*+.^`|~-]{1,80})=/g)) for (const at of [url, window.location.origin]) await CapacitorCookies.deleteCookie({ url: at, key: m[1]! }).catch(() => undefined);
}

export const appWire: Wire = async (url, { bytes: most, ms, signal }) => {
  if (!native) return 'device';
  await CapacitorCookies.clearCookies({ url }).catch(() => undefined);
  if (signal.aborted) return 'net';
  const res = await CapacitorHttp.get({
    url, responseType: 'arraybuffer', connectTimeout: Math.min(ms, 8_000), readTimeout: Math.min(ms, 8_000), disableRedirects: true,
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html,application/json', 'Accept-Language': 'pl' }
  });
  const cookies = header(res.headers, 'set-cookie');
  await forget(url, cookies);
  const to = header(res.headers, 'location');
  if (res.status >= 300 && res.status < 400) return to === '' ? 'refused' : { status: res.status, type: '', moved: to, bytes: new Uint8Array(0), cookies };
  if (typeof res.data !== 'string') return 'net';
  if (res.data.length > most * 1.4) return 'big';
  const raw = atob(res.data.replace(/\s+/g, '')), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return { status: res.status, type: header(res.headers, 'content-type'), bytes, cookies };
};
