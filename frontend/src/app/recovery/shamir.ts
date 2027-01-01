/**
 * SPLITTING A KEY SO THAT ANY TWO PARTS GIVE IT BACK (Shamir over GF(2^8), the field of AES). Only here, in the browser: the service never splits and never
 * puts together (CLAUDE.md, "No superior over an account").
 *
 * For every byte `s` a random straight line `s + a·x`; the part of place `x` is the value there. One part says nothing about `s`; two give the line.
 * WRONG PARTS GIVE A WRONG KEY WITHOUT ANY SIGN: whoever combines must prove the result by really opening something with it (`flow.ts`).
 */

/** Without tables and without branches that depend on the secret. */
function times(a: number, b: number): number {
  let out = 0, x = a;
  for (let bit = 0; bit < 8; bit += 1) {
    out ^= x & -((b >> bit) & 1);
    x = ((x << 1) ^ (0x11b & -((x >> 7) & 1))) & 0xff;
  }
  return out & 0xff;
}

/** a^254 is the inverse in this field; 0 has none. */
function inverse(a: number): number {
  let out = 1, power = a;
  for (let bit = 0; bit < 8; bit += 1) {
    if (((254 >> bit) & 1) === 1) out = times(out, power);
    power = times(power, power);
  }
  return out;
}

export interface Part { readonly place: number; readonly bytes: Uint8Array }

const goodPlace = (place: number): boolean => Number.isInteger(place) && place >= 1 && place <= 255;

export function split(secret: Uint8Array, places: readonly number[]): readonly Part[] {
  if (secret.length === 0 || places.length < 2 || places.length > 255) throw new Error('shamir: at least two parts');
  if (!places.every(goodPlace) || new Set(places).size !== places.length) throw new Error('shamir: every part needs its own place from 1 to 255');
  const slope = crypto.getRandomValues(new Uint8Array(secret.length));
  const parts = places.map((place) => ({ place, bytes: secret.map((s, i) => s ^ times(slope[i], place)) }));
  slope.fill(0);
  return parts;
}

export function combine(parts: readonly Part[]): Uint8Array {
  if (parts.length !== 2) throw new Error('shamir: exactly two parts');
  const [a, b] = parts;
  if (!goodPlace(a.place) || !goodPlace(b.place) || a.place === b.place) throw new Error('shamir: two different places');
  if (a.bytes.length === 0 || a.bytes.length !== b.bytes.length) throw new Error('shamir: the parts do not belong together');
  /* The value of the line at 0: (ya·xb + yb·xa) / (xa + xb). */
  const under = inverse(a.place ^ b.place), wa = times(b.place, under), wb = times(a.place, under);
  return a.bytes.map((ya, i) => times(ya, wa) ^ times(b.bytes[i], wb));
}
