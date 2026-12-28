/**
 * DIE FASSUNG DES INHALTS EINER ABSCHRIFT (2026-12-06). Eine Abschrift ist alt, wenn sich ihr Behälter geändert hat
 * (der Stand `mark`, den der Dienst ohne Schlüssel rechnet) — ODER wenn sie mit einer älteren Fassung dessen gebaut
 * wurde, was eine Abschrift enthält (neue Felder der Werke, Stufen, Abschnitte …). Die Fassung reist im gespeicherten
 * Stand mit: hochgeladen wird `<mark>:f<FASSUNG>`; der Dienst vergleicht nur den Teil vor `:f` (`AiAccess.MarkBase`),
 * dieser Browser dazu die Fassung. Eine Abschrift ohne Fassung (vor diesem Tag) gilt als alt und entsteht einmal neu.
 *
 * SNAPSHOT_FORMAT HOCHZÄHLEN, wenn sich die Gestalt einer Abschrift ändert — `scripts/app-ai-snapshot-check.mjs` misst
 * die Gestalt und schlägt fehl, wenn sie sich ohne neue Fassung geändert hat.
 */

/* 7 (2026-12-27): boards, cards and issues of a base (`setup.boards`), what is said when in a sermon (`sermons.spoken`). */
export const SNAPSHOT_FORMAT = 7;

const SUFFIX = /:f(\d+)$/u;

/** Der Stand mit der Fassung, wie er hochgeladen wird. */
export const markWithFormat = (mark: string): string => `${mark}:f${SNAPSHOT_FORMAT}`;

/** Der Stand ohne Fassung. */
export const baseMark = (mark: string): string => mark.replace(SUFFIX, '');

/** Die Fassung einer gespeicherten Abschrift — `0`: ohne Fassung (älter als diese Regel). */
export function formatOf(madeFrom: string | null): number {
  if (madeFrom === null) return 0;
  const m = SUFFIX.exec(madeFrom);
  return m === null ? 0 : Number(m[1]);
}

/** Wie es um eine Abschrift steht. */
export type SnapshotState = 'missing' | 'fresh' | 'changed' | 'oldFormat';

export function snapshotState(part: { readonly mark: string; readonly madeFrom: string | null }): SnapshotState {
  if (part.madeFrom === null) return 'missing';
  if (formatOf(part.madeFrom) < SNAPSHOT_FORMAT) return 'oldFormat';
  return baseMark(part.madeFrom) === baseMark(part.mark) ? 'fresh' : 'changed';
}
