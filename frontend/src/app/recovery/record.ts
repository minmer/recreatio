/** The record of getting back into an account: every line carries the hash of the one before, so a missing or changed line shows. */
import { fromBase64Url, sameBytes, sha256 } from '../core/crypto';

export interface RecordLine {
  readonly sequence: number;
  readonly kind: 'set' | 'set-ended' | 'asked' | 'agreed' | 'objected' | 'finished' | 'password' | 'withdrawn' | 'expired' | 'accepted' | 'left' | 'dropped' | 'opened' | 'blocked';
  readonly byHelperId: string | null;
  readonly requestId: string | null;
  readonly atMs: number;
  readonly previousHash: string;
  readonly hash: string;
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** The same bytes as `RecordHash` in `backend/Api/Identity/Recovery.cs`. */
export const recordHash = (personId: string, line: RecordLine): Promise<Uint8Array> =>
  sha256(['recreatio:recovery:1', personId, line.sequence, line.kind, line.byHelperId ?? '', line.requestId ?? '', line.atMs, hex(fromBase64Url(line.previousHash))].join('|'));

const slot = (personId: string): string => `recreatio:recovery-record:${personId}`;

/** Is it whole, and does it still hold the last line this browser saw? Then this browser remembers the newest one. */
export async function recordIsWhole(personId: string, lines: readonly RecordLine[]): Promise<boolean> {
  let previous = new Uint8Array(32);
  for (const [i, line] of lines.entries()) {
    const own = fromBase64Url(line.hash);
    if (line.sequence !== i + 1 || !sameBytes(fromBase64Url(line.previousHash), previous) || !sameBytes(own, await recordHash(personId, line))) return false;
    previous = new Uint8Array(own);
  }
  try {
    const seen = localStorage.getItem(slot(personId));
    if (seen !== null) {
      const [sequence, hash] = seen.split('|');
      if (lines[Number(sequence) - 1]?.hash !== hash) return false;
    }
    const last = lines[lines.length - 1];
    if (last !== undefined) localStorage.setItem(slot(personId), `${last.sequence}|${last.hash}`);
  } catch { /* this browser keeps nothing: then only the chain itself is checked */ }
  return true;
}
