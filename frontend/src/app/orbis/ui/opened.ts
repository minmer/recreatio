/** ORBIS — which worlds were opened last, on this device, newest first: the order of the start page. */

const KEY = 'recreatio.orbis.opened';

export function openedWorlds(): readonly string[] {
  try {
    const said: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]');
    return Array.isArray(said) ? said.filter((s): s is string => typeof s === 'string') : [];
  } catch { return []; }
}

export function worldOpened(id: string): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify([id, ...openedWorlds().filter((o) => o !== id)].slice(0, 30))); } catch { /* A locked storage keeps no order. */ }
}
