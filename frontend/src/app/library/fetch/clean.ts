/**
 * FETCHING — FOREIGN TEXT IS ONLY EVER TEXT. What a page of somebody else hands over becomes a plain string without signs that nobody sees and that
 * turn, hide or join what stands around them. The words themselves are never changed: a passage with signs that say its letters were lost is refused.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`.
 */

/** Direction marks, joiners, fillers, tags, private and non-characters, control characters. Tab and line ends become blanks later. */
const UNSEEN = new RegExp([
  '[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\u00ad\\u034f\\u061c\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180f\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\u3164\\ufe00-\\ufe0f\\ufeff\\uffa0\\ufff0-\\ufffb]',
  '[\\ue000-\\uf8ff\\ufdd0-\\ufdef\\ufffe\\uffff]', '[\\ud800-\\udfff]', '[\\u{e0000}-\\u{e0fff}\\u{f0000}-\\u{10ffff}]'
].join('|'), 'gu');

export const plainText = (raw: string): string => raw.replace(UNSEEN, '');
/** One line of words: every kind of blank counts as one. */
export const oneLine = (raw: string): string => plainText(raw).replace(/\s+/gu, ' ');

/** Letters that were lost on the way, a reference that was not resolved, marks piled up on one letter: this is not the text any more. */
export const spoiled = (text: string): boolean => /\ufffd|&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]{1,30});|\p{M}{5}/iu.test(text);

/** Only what was really put in: a word of a page such as "constructor" is no entry of a list. */
export const owns = (list: object, key: string): boolean => Object.prototype.hasOwnProperty.call(list, key);
