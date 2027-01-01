/** FOOTNOTES — the kinds of copy somebody can have had in hand, and what never stands in the place of one without pages. Pure. */
export type CopyKind = 'print' | 'ebook' | 'web' | 'recording';
export const COPY_KINDS: readonly CopyKind[] = ['print', 'ebook', 'web', 'recording'];
export const readCopyKind = (v: unknown): CopyKind | undefined => COPY_KINDS.find((k) => k === v);

/* A position of a reading device, a percentage. */
const DEVICE = /[,;]?\s*(?:(?:kindle|loc|lok|poz|pos|location|position|pozycja|lokalizacja)\.?\s*(?:loc\.?\s*)?\d[\d\s–-]*|\(?\d+(?:[.,]\d+)?\s*%\)?)/giu;
/** What belongs to a device is left out of a footnote. */
export const withoutDevice = (locator: string): string => locator.replace(DEVICE, '').replace(/^[\s,;]+|[\s,;]+$/g, '');
