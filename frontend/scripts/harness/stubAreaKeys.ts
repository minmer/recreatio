/** 2026-12-26 — the areas of `lessonPrepare.tsx`: every area has one key that this page makes up; everything else is the real module. */
export * from '../../src/app/areas/area';

export const BASE_AREA = 'podglad-obszaru';
export const myEpochKeys = async (_ring: unknown, areaId: string): Promise<Map<number, Uint8Array>> =>
  new Map([[1, Uint8Array.from({ length: 32 }, (_x, i) => (areaId.charCodeAt(i % areaId.length) * 7 + i * 31) % 256)]]);
export const loadAreas = async () => ({ areas: (window as unknown as { __reads?: boolean }).__reads === true ? [] : [{ areaId: BASE_AREA, name: 'The base', myLevel: 'admin' }] });
