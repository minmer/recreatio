/** Harness: somebody is signed in and holds no real key; everything else is the real module. */
export * from '../../src/app/core/me.ts';
const person = { id: '0a1b2c3d-0000-4000-8000-000000000052', kind: 'person' }, me = { ring: { maySign: () => true, has: () => false, get: () => undefined }, person, roles: [person], names: new Map([[person.id, 'Jan Przykład']]) };
export const useMe = () => me;
