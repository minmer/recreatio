/** ORBIS STORE — which places were linked with an account in this browser and still have something to bring along (`placeAlong.ts`). Small: asked at every signing in. */

const NOTE = 'recreatio.orbis.place-along:';
const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export const notePlace = (token: string, roleId: string): void => { try { store()?.setItem(NOTE + token, roleId); } catch { /* then only now */ } };
export const placeBrought = (token: string): void => { try { store()?.removeItem(NOTE + token); } catch { /* locked */ } };
export function placesToBring(): { readonly token: string; readonly roleId: string }[] {
  try {
    const at = store(), keys = Array.from({ length: at?.length ?? 0 }, (_, i) => at!.key(i) ?? '').filter((k) => k.startsWith(NOTE));
    return keys.map((k) => ({ token: k.slice(NOTE.length), roleId: at!.getItem(k) ?? '' })).filter((one) => one.roleId !== '');
  } catch { return []; }
}
