/** Pure — the school year a day lies in. On its own, so that a part that only needs the date does not load the whole school (`school.ts`). */

const two = (n: number): string => String(n).padStart(2, '0');

/** Der Rok szkolny, in dem dieser Tag liegt: 1. September bis zum letzten Freitag im Juni. */
export function schoolYear(today: Date): { from: string; until: string } {
  const start = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
  const end = new Date(start + 1, 5, 30);
  while (end.getDay() !== 5) end.setDate(end.getDate() - 1);
  return { from: `${start}-09-01`, until: `${end.getFullYear()}-${two(end.getMonth() + 1)}-${two(end.getDate())}` };
}
