/**
 * DIE FARBE EINER GRUPPE — aus ihrer Kennung, also immer dieselbe, auf jedem
 * Gerät, ohne dass sie irgendwo gespeichert wäre. Nur der Farbton; Helligkeit
 * und Sättigung setzt das Thema (hell oder dunkel).
 */
export function hueOf(areaId: string): number {
  /*
   * FNV-1a, nicht die einfache Summe (0058): Kennungen, die kurz nacheinander
   * entstehen (UUIDv7), unterscheiden sich nur in den letzten Zeichen — mit
   * der Summe bekamen zwei Kalender derselben Gruppe fast dieselbe Farbe.
   */
  let hash = 0x811c9dc5;
  for (let i = 0; i < areaId.length; i++) {
    hash ^= areaId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 360;
}

const SHIFTS = [0, -14, 14, -7, 7];

/**
 * A calendar shows the colour of its GROUP, so that a group looks the same on the start page, in its rooms and in the calendar. A small
 * step to the side, always the same for one calendar, keeps two calendars of one group apart. Without a group: a colour of its own.
 */
export function hueOfCalendar(calendarId: string | null | undefined, areaId: string | null | undefined): number {
  if (areaId === null || areaId === undefined) return hueOf(calendarId ?? '');
  const own = hueOf(areaId);
  return calendarId === null || calendarId === undefined ? own : (own + SHIFTS[hueOf(calendarId) % SHIFTS.length]! + 360) % 360;
}

/* The same colour in two circles: the trail kit counts hues in OKLCH, the calendar's own styles in HSL. Points that belong together. */
const CIRCLE: readonly (readonly [number, number])[] = [[-32, -60], [29, 0], [55, 28], [85, 45], [110, 60], [142, 120], [195, 180], [264, 240], [328, 300], [389, 360]];

/** The number for `--ev-h`, so that a group has the same colour in the calendar as everywhere else. */
export function eventHue(hue: number): number {
  const at = CIRCLE.findIndex(([ok]) => ok > hue);
  const [a, b] = [CIRCLE[at - 1]!, CIRCLE[at]!];
  return Math.round((a[1] + ((hue - a[0]) / (b[0] - a[0])) * (b[1] - a[1]) + 360) % 360);
}
