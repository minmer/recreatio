/** 2026-12-26 — the classes of `lessonPrepare.tsx`: 5a with twelve pupils, and an empty one; everything else is the real module. */
export * from '../../src/app/cogita/classes/classes';

const CLASSES = [{ areaId: 'class-5a', name: 'Class 5a', parentAreaId: null }, { areaId: 'class-empty', name: 'Class 6b', parentAreaId: null }];
export const myClasses = async () => CLASSES;
export const countStudents = async (_me: unknown, _library: string, areaId: string) => (areaId === 'class-5a' ? 12 : 0);
