/* Kleine Helfer für die Leser von JSON-Dokumenten (Import, gespeicherte Daten) — was viele Module gleich brauchen.
   Ohne jede Abhängigkeit, damit jedes Modul sie laden kann: auch die Prüfungen ohne Browser (`importCheck/`)
   und die Leser, die ohne Schlüsselbund laden. Hier steht nur, was für jede Eingabe dasselbe tut wie die
   Abschriften, die es ersetzt. */

/** Ein Objekt mit Schlüsseln — kein `null`, keine Liste. */
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Das Objekt — oder ein leeres, wenn da keines steht. */
export const record = (value: unknown): Record<string, unknown> => (isObject(value) ? value : {});

/** Der Text, wie er dasteht — oder „", wenn da kein Text steht. */
export const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Der Text ohne Leerraum an den Enden — oder „". */
export const trimmed = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Eine Tabelle, deren Texte erst beim Lesen geholt werden (in der Sprache der Anwendung zu diesem Zeitpunkt). */
export function lazy(table: Readonly<Record<string, () => string>>): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(table)) Object.defineProperty(out, key, { get: text, enumerable: true });
  return out;
}

/** Ein freier Schlüssel: `base`, sonst `base-2`, `base-3` … — und gleich als vergeben vermerkt. */
export function freeKey(base: string, taken: Set<string>): string {
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}-${n}`;
  taken.add(key);
  return key;
}

/** Ein Tag, den es gibt („2026-02-30" gibt es nicht). */
export function validDay(y: number, m: number, d: number): Date | null {
  const at = new Date(y, m - 1, d);
  return at.getFullYear() === y && at.getMonth() === m - 1 && at.getDate() === d ? at : null;
}

/** Die Wanduhr eines Tages — auch an den Tagen der Zeitumstellung die Stunde, die man liest. */
export const wall = (day: Date, minute: number): Date =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minute / 60), minute % 60);
