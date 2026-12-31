/** For `groupHome.tsx`: the account of somebody the made-up group does not know; everything else is the real module. */
export * from '../../src/app/core/me.ts';
const person = { id: '0a1b2c3d-0000-4000-8000-000000000051', kind: 'person' };
export const loadMe = async () => ({ ring: { maySign: () => true, has: () => false }, person, roles: [person], names: new Map([[person.id, 'Wanda Przykład']]) });
export const loadMeNow = loadMe;
