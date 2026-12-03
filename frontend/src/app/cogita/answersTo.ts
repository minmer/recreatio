/**
 * 2026-11-01 — WOHIN DIE ANTWORTEN GEHEN: dorthin, wo gelernt wird.
 *
 * Eine Baza wiedzy steht in vielen Kursen und auf vielen Seiten (auch ohne Kurs) — jeder Ort hat seine Uczący się
 * und seine Lehrerin. Darum nennt der ORT den Bereich (ein Baustein auf der Seite: „Odpowiedzi uczących się do"),
 * sonst die Powtórka, sonst die Baza (Ustawienia — der Vorgabewert, auch für das Lernen in der Nauka). Die Baza selbst
 * ändert dafür kein Kurs.
 *
 * <code>
 *   der Ort nennt einen Bereich     dorthin — der Dienst nimmt ihn, wenn der Lernende ihn liest oder einen Bereich
 *                                   darüber (dann muss er Przyjęcia haben: die Prowadzący eines Kurses in ihrem
 *                                   eigenen Bereich darin); sonst sagt er „area", und es geht zum Ausweichort
 *   niemand nennt einen             Person: ihr privater Bereich; Platz: der Bereich der Baza
 *   Ausweichort                     Person: ihr privater Bereich (es bleibt bei ihr); Platz: der Bereich der Baza
 * </code>
 *
 * So hängt kein Stapel in der Ablage, den der Dienst nie nimmt (vorher: „czeka na internet" für immer).
 */

/** Der erste genannte Bereich — der Ort zuerst, dann die Powtórka, dann die Baza. `null`: keiner nennt einen. */
export function answersArea(...said: readonly unknown[]): string | null {
  for (const one of said) if (typeof one === 'string' && one.trim() !== '') return one.trim();
  return null;
}

interface AnswersPlace {
  readonly areaId: string;
  /** Der eigene private Bereich: dort liest niemand sonst. */
  readonly own: boolean;
}

/** Wohin ein Halter schickt — und wohin, wenn der Dienst den Bereich nicht nimmt (`null`: es gibt nichts anderes). */
/**
 * 2026-12-04 (Eigentümer: „die Antworten gehören in den privaten Bereich der Person — oder einen, den zum Lesen der Leiter des
 * Formulars teilt") — WOHIN EIN MENSCH AUS EINEM FORMULAR (ein Platz) SCHICKT. `minis`: seine Bereiche der Person (je einer
 * eines virtuellen Bereichs seines Formulars, 0120); `formArea`: der Bereich des Formulars.
 * <code>
 *   nichts ausdrücklich genannt     sein Bereich der Person (der erste), sonst der Bereich des Formulars
 *   genannt: einer seiner virtuellen Bereiche    sein Bereich darin
 *   genannt: ein anderer Bereich    der zuerst — nimmt ihn der Dienst nicht, der eigene (wie oben)
 * </code>
 * Der Ausweichort hinter dem Bereich der Person ist der des Formulars: den nimmt der Dienst immer. Der Bereich der Baza ist nie
 * ohne ausdrückliche Wahl das Ziel (`holders.ts` `targetFor`).
 */
export function seatPlaceFor(said: string | null, minis: readonly { readonly areaId: string; readonly virtualAreaId: string }[], formArea: string): {
  readonly place: { readonly areaId: string; readonly mini: boolean };
  readonly fallback: { readonly areaId: string; readonly mini: boolean } | null;
} {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const named = said === null ? undefined : minis.find((m) => same(m.virtualAreaId, said));
  const ownMini = named ?? minis[0];
  const mine = ownMini === undefined ? { areaId: formArea, mini: false } : { areaId: ownMini.areaId, mini: true };
  const backstop = mine.mini ? { areaId: formArea, mini: false } : null;
  if (said === null || named !== undefined) return { place: mine, fallback: backstop };
  return { place: { areaId: said, mini: false }, fallback: same(said, mine.areaId) ? backstop : mine };
}

export function placeFor(holder: 'role' | 'seat', said: string | null, personal: string | null, baseArea: string): { readonly place: AnswersPlace; readonly fallback: AnswersPlace | null } {
  const rest: AnswersPlace = holder === 'role' && personal !== null ? { areaId: personal, own: true } : { areaId: baseArea, own: false };
  if (said === null) return { place: rest, fallback: null };
  return { place: { areaId: said, own: false }, fallback: rest.areaId.toLowerCase() === said.toLowerCase() ? null : rest };
}
