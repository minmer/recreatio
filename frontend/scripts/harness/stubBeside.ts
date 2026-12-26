/** 2026-12-26 — the pictures of `window.__worlds` instead of `cogita/worlds/beside.ts` (see `stubNear.ts`): `undefined` — not looked up yet. */
export * from '../../src/app/cogita/worlds/beside.ts';
const of = (id: string): unknown => (globalThis as never as { __worlds: { libraryId: string; picture?: unknown }[] }).__worlds.find((w) => w.libraryId === id)?.picture;
export const pictureNow = (_holder: unknown, id: string) => of(id);
export const pictureThere = async (_holder: unknown, id: string) => of(id) ?? null;
export const onPicture = () => () => undefined;
