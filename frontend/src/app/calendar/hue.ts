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
