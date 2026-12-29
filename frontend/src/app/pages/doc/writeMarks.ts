/** 2026-12-29 — the few marks of the text field (`ui/richText.tsx` reads them), set and taken away again by a button. Pure. */

export interface Marked { readonly text: string; readonly from: number; readonly to: number }

/** Bold, italic: round the selection, or round the word the cursor stands in. */
export function wrap(text: string, from: number, to: number, mark: string): Marked {
  let [a, b] = [Math.min(from, to), Math.max(from, to)];
  if (a === b) {
    while (a > 0 && /[\p{L}\p{N}]/u.test(text[a - 1])) a -= 1;
    while (b < text.length && /[\p{L}\p{N}]/u.test(text[b])) b += 1;
  }
  /* The mark must touch the words, else it stays a star. */
  while (a < b && /\s/.test(text[a])) a += 1;
  while (b > a && /\s/.test(text[b - 1])) b -= 1;
  const n = mark.length;
  if (text.slice(a - n, a) === mark && text.slice(b, b + n) === mark) return { text: text.slice(0, a - n) + text.slice(a, b) + text.slice(b + n), from: a - n, to: b - n };
  return { text: `${text.slice(0, a)}${mark}${text.slice(a, b)}${mark}${text.slice(b)}`, from: a + n, to: b + n }; // i18n-ignore
}

/** A heading or a list: on every line of the selection, or off when all have it. */
export function lead(text: string, from: number, to: number, mark: '## ' | '- '): Marked {
  const start = text.lastIndexOf('\n', Math.min(from, to) - 1) + 1;
  const stop = text.indexOf('\n', Math.max(from, to));
  const end = stop < 0 ? text.length : stop;
  const lines = text.slice(start, end).split('\n');
  const all = lines.every((l) => l.startsWith(mark) || l.trim() === '') && lines.some((l) => l.trim() !== '');
  const next = lines.map((l) => (all ? (l.startsWith(mark) ? l.slice(mark.length) : l) : l.trim() === '' && lines.length > 1 ? l : `${mark}${l.replace(/^(?:#{1,3}|[-•]|>)\s+/, '')}`)).join('\n');
  return { text: text.slice(0, start) + next + text.slice(end), from: lines.length > 1 ? start : start + next.length, to: start + next.length };
}

/** Enter in a list goes on with the list; in an empty line of it the list ends. */
export function enter(text: string, at: number): Marked | null {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  const m = /^(\s*)(?:([-•])|(\d{1,3})([.)]))\s+(.*)$/.exec(text.slice(start, at));
  if (m === null) return null;
  if (m[5].trim() === '') return { text: text.slice(0, start) + text.slice(at), from: start, to: start };
  const next = `\n${m[1]}${m[2] ?? `${Number(m[3]) + 1}${m[4]}`} `;
  return { text: text.slice(0, at) + next + text.slice(at), from: at + next.length, to: at + next.length };
}

/** "[words](address)" over the selection. An address without "https" gets it. */
export function linkIn(text: string, from: number, to: number, address: string, words: string): Marked {
  const said = address.trim();
  const href = /^(?:https?:|mailto:|tel:|#|\/)/i.test(said) ? said
    : /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(said) ? `mailto:${said}`
      : /^[\w-]+(?:\.[\w-]+)+(?:[/?#]|$)/.test(said) ? `https://${said}` : `#/${said}`;
  const piece = `[${(words.trim() || said).replace(/[[\]]/g, '')}](${href.replace(/\s/g, '%20').replace(/\)/g, '%29')})`;
  return { text: text.slice(0, from) + piece + text.slice(to), from: from + piece.length, to: from + piece.length };
}
