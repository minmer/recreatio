/**
 * 2026-12-28 — BLACK AND WHITE SCANS (CCITT group 3 and 4, ITU-T T.4 and T.6): most scanned sheet music in PDF files is packed like this. Gives one bit per dot,
 * rows filled up to whole bytes, 1 = white, as PDF wants it (`black` turns that round). Pure.
 */
const WHITE = '00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101 101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010 00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010 00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100'.split(' ');
const WHITE_64 = '11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101 011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011'.split(' ');
const BLACK = '0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000 0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001 000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111 000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111'.split(' ');
const BLACK_64 = '0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100 0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101'.split(' ');
const LONG = '00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111'.split(' ');
const codes = (short: readonly string[], long: readonly string[]): ReadonlyMap<number, number> => new Map([...short.map((s, i) => [s, i] as const), ...long.map((s, i) => [s, 64 * (i + 1)] as const), ...LONG.map((s, i) => [s, 1792 + 64 * i] as const)].map(([s, n]) => [parseInt(`1${s}`, 2), n]));
const RUN = [codes(WHITE, WHITE_64), codes(BLACK, BLACK_64)] as const;

export interface FaxShape { readonly k: number; readonly columns: number; readonly rows: number; readonly align: boolean; readonly black: boolean }
/** null = not readable. A page that breaks off after most of its rows is given white to its end. */
export function unfax(b: Uint8Array, s: FaxShape): Uint8Array | null {
  const bits = b.length * 8, row = (s.columns + 7) >> 3, lines: Uint8Array[] = [];
  let at = 0;
  const bit = (): number => { if (at >= bits) throw new Error('end'); const v = (b[at >> 3] >> (7 - (at & 7))) & 1; at += 1; return v; };
  const peek = (n: number): number => { let v = 0; for (let i = 0; i < n; i += 1) v = (v << 1) | (at + i < bits ? (b[(at + i) >> 3] >> (7 - ((at + i) & 7))) & 1 : 0); return v; };
  const run = (colour: 0 | 1): number => { for (let all = 0; ;) { let code = 1, n: number | undefined; for (let l = 0; l < 13 && n === undefined; l += 1) { code = (code << 1) | bit(); n = RUN[colour].get(code); } if (n === undefined) throw new Error('run'); all += n; if (n < 64) return all; } };
  /** Skips fill and the end-of-line mark; true = there was one. */
  const eol = (): boolean => { const from = at; let zeros = 0; while (at < bits && peek(1) === 0) { at += 1; zeros += 1; } if (zeros >= 11 && at < bits) { at += 1; return true; } at = from; return false; };
  let ref: number[] = [s.columns];
  try {
    while (s.rows === 0 || lines.length < s.rows) {
      if (s.align && s.k < 0) at = (at + 7) & ~7;
      let flat = s.k === 0;
      if (s.k < 0) { if (peek(24) === 0x001001) break; } else { let marks = 0; while (eol()) { marks += 1; if (s.k > 0) flat = bit() === 1; if (marks > 1) break; } if (marks > 1) break; if (s.align && marks === 0) at = (at + 7) & ~7; }
      const line: number[] = [];
      let a = 0, colour: 0 | 1 = 0, begun = false;
      while (a < s.columns) {
        if (flat) { a = Math.min(s.columns, a + run(colour)); line.push(a); colour = colour === 0 ? 1 : 0; continue; }
        /* The next change on the line above, of the other colour and to the right of here. */
        let i = 0;
        while (i < ref.length && (begun ? ref[i] <= a : ref[i] < a)) i += 1;
        if (i % 2 !== colour) i += 1;
        const b1 = ref[i] ?? s.columns, b2 = ref[i + 1] ?? s.columns;
        const vertical = (d: number) => { a = Math.max(0, Math.min(s.columns, b1 + d)); line.push(a); colour = colour === 0 ? 1 : 0; begun = true; };
        if (bit() === 1) vertical(0);
        else if (bit() === 1) vertical(bit() === 1 ? 1 : -1);
        else if (bit() === 1) { const one = run(colour), two = run(colour === 0 ? 1 : 0); line.push(Math.min(s.columns, a + one), a = Math.min(s.columns, a + one + two)); begun = true; }
        else if (bit() === 1) { a = b2; begun = true; }
        else if (bit() === 1) vertical(bit() === 1 ? 2 : -2);
        else if (bit() === 1) vertical(bit() === 1 ? 3 : -3);
        else throw new Error('mode');
      }
      const out = new Uint8Array(row).fill(s.black ? 0 : 255);
      for (let i = 0; i < line.length; i += 2) for (let x = line[i]; x < (line[i + 1] ?? s.columns); x += 1) out[x >> 3] ^= 128 >> (x & 7);
      lines.push(out); ref = line;
    }
  } catch { if (s.rows === 0 ? lines.length === 0 : lines.length < s.rows * 0.98) return null; }
  const rows = s.rows || lines.length, all = new Uint8Array(rows * row).fill(s.black ? 0 : 255);
  lines.slice(0, rows).forEach((l, i) => all.set(l, i * row));
  return all;
}
