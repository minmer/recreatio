/** When this browser last opened the conversation of a group: what a link reads as "new" (an account and a seat are told by the service). */

const SEEN = 'recreatio:moje:seen:v1';

const all = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '{}') as Record<string, string>; } catch { return {}; } };
export const seenAt = (areaId: string): string | null => all()[areaId.toLowerCase()] ?? all()[areaId] ?? null;
export function markSeen(areaId: string): void {
  try { localStorage.setItem(SEEN, JSON.stringify({ ...all(), [areaId.toLowerCase()]: new Date().toISOString() })); } catch { /* without a memory nothing is new */ }
}
