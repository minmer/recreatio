/** For `ownLink.tsx`: an account of one person without a real sign-in, and what lies at the place (`?left=`). Everything else is the real module. */
import { newRolePair } from '../../src/app/core/crypto';

export const PERSON = '0a1b2c3d-0000-4000-8000-0000000000aa', ROOT = '0a1b2c3d-0000-4000-8000-0000000000ab';
const said: string[] = [];
(globalThis as any).__said = said;

export interface Pair { wrapPublicKey: Uint8Array; wrapPrivateKey: Uint8Array; signPublicKey: Uint8Array; signPrivateKey: Uint8Array }
/** Made once in this tab: it takes a second or two. */
export async function pairHere(): Promise<Pair> {
  const kept = sessionStorage.getItem('pair');
  if (kept !== null) return Object.fromEntries(Object.entries(JSON.parse(kept) as Record<string, number[]>).map(([k, v]) => [k, Uint8Array.from(v)])) as unknown as Pair;
  const pair = await newRolePair() as unknown as Pair;
  sessionStorage.setItem('pair', JSON.stringify(Object.fromEntries(Object.entries(pair).map(([k, v]) => [k, [...v]]))));
  return pair;
}
const text = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export * from '../../src/app/core/ringOf.ts';
export * from '../../src/app/roles/roleNames.ts';
export * from '../../src/app/orbis/store/placeAlong.ts';
export const keysFor = async () => {
  const pair = await pairHere();
  return {
    graph: { personRoleId: ROOT, roles: [{ id: PERSON, kind: 'person', wrapPublicKey: text(pair.wrapPublicKey) }], edges: [], grants: [] },
    ring: { root: () => ROOT, has: () => true, wrapPrivate: async () => pair.wrapPrivateKey, signKey: async () => pair.signPrivateKey }
  };
};

const names = new Map([[PERSON, 'Nela Harbour']]);
export const useRoleNames = () => names;
export const myRoleNames = async () => names;

export const placeLeft = async () => { said.push('looked'); const left = Number(new URLSearchParams(location.search).get('left') ?? 0); return left < 0 ? null : { answers: left, goals: false }; };
export const sayYes = (_seat: string, role: string) => { said.push(role === '' ? 'yes-taken-back' : 'yes'); };
export const saidYes = async () => '';
export const bringPlace = async () => { said.push('brought'); return 'came'; };
export const bringAgain = async () => undefined;
