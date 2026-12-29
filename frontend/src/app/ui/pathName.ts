/** 2026-12-29 — a name with its way before it ("Parish › Confirmation"): in a short place the last part is the one that tells two of them apart. */

const SIGN = ' › ';

export function splitPath(name: string): { readonly last: string; readonly before: string } {
  const at = name.lastIndexOf(SIGN);
  return at < 0 ? { last: name, before: '' } : { last: name.slice(at + SIGN.length), before: name.slice(0, at) };
}
