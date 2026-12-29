/** For `groupHome.tsx`: the keys of a made-up account (`__keys`; none needed: an empty graph); everything else is the real module. */
export * from '../../src/app/core/ringOf.ts';
export const keysFor = async () => (window as any).__keys ?? { graph: { roles: [], edges: [] } };
