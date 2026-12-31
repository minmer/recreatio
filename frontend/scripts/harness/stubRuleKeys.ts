/** For `contactRules.tsx`: the keys of a made-up account; `window.__persons`: how many persons it has. Everything else is the real module. */
export * from '../../src/app/core/ringOf.ts';
const ACCOUNT = '0a1b2c3d-0000-4000-8000-0000000000e0';
const persons = Array.from({ length: Number((globalThis as any).__persons ?? 1) }, (_, i) => ({ id: `0a1b2c3d-0000-4000-8000-0000000000e${i + 1}`, kind: 'person', createdAt: `2026-01-0${i + 1}` }));
export const keysFor = async () => ({
  ring: { keyOf: () => new Uint8Array(32).fill(7), has: () => false, maySign: () => false },
  graph: { personRoleId: ACCOUNT, roles: persons, edges: persons.map((p) => ({ fromRoleId: ACCOUNT, toRoleId: p.id, edgeKind: 'holds' })) }
});
