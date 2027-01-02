/**
 * ORBIS IMPORT — IS A SLIDE THAT IS TOLD RIGHT? Its picture and its sentences together (`content/says.ts`): every name has to stand in the picture,
 * and what can hardly be followed is said. One finding for each mistake, at the sentence, with its number and its first words.
 */

import { t } from '../../core/i18n';
import { checkScheme, type Scheme } from '../../pages/motion/scene/scheme/scheme';
import { builtInBook } from '../../pages/motion/scene/scheme/templates';
import type { Saying, Words } from '../content/content';
import { isEmpty, standsAt } from '../../pages/motion/scene/scheme/standing';
import { AT_ONCE, boardOf, goneAtEnd, namesIn, SENTENCE_MAX, thingsIn, TOUCHES } from '../content/says';
import type { Say } from './shape';

/** As it is read: the address behind a word does not count. */
const plain = (w: Words): string => (typeof w === 'string' ? [w] : Object.values(w)).map((s) => s.replace(/!?\[\[?([^|\]]*)\|[^\]]*\]\]?/g, '$1').replace(/[*_]/g, '').trim()).reduce((a, b) => (b.length > a.length ? b : a), '');
const firstWords = (w: Words): string => { const s = plain(w); return s.length > 40 ? `${s.slice(0, 38).trimEnd()} …` : s; };
const listed = (names: readonly string[]): string => names.slice(0, 12).join(', ') + (names.length > 12 ? ' …' : '');

/** The board of a picture, with what is wrong with it said at `path`. */
export function readPicture(board: unknown, path: string, name: string, say: Say): Scheme | null {
  const made = boardOf(board);
  if (made === null) { say.error(path, 'pictureBoard', { name, what: t('scheme.check.empty', { where: name }) }); return null; }
  const words = new Map(made.items.map((x) => [x.id, x.text])), inner = new Map(made.items.map((x) => [x.id, (x.child?.items ?? []).map((k) => k.id)]));
  for (const p of checkScheme(made, builtInBook, (id) => words.get(id) ?? '', (id) => inner.get(id) ?? [])) {
    const what = t(`scheme.check.${p.key}`, { where: name, ...p.values });
    if (p.stop === true) say.error(path, 'pictureBoard', { name, what }); else say.warn(path, 'pictureHint', { name, what });
  }
  return made;
}

/** `before`: the sentences of the slides before this one in which the same picture stands already; `ends`: no slide after it goes on in it. `at`: the path of a sentence; where the sentences are not in the document, the place of the picture that has changed. */
export function checkTold(slide: string, says: readonly Saying[], before: readonly Saying[], ends: boolean, board: Scheme | null, at: (i: number) => string, whole: string, say: Say): void {
  const things = board === null ? null : thingsIn(board), there = things === null ? null : namesIn(things), steps = [...before, ...says];
  says.forEach((s, i) => {
    const which = { slide, n: i + 1, words: firstWords(s.text) }, touched = new Set<string>();
    for (const how of TOUCHES) for (const thing of s[how] ?? []) {
      touched.add(thing);
      if (there !== null && !there.has(thing)) say.error(at(i), 'saysThing', { ...which, item: thing, known: listed([...there]) });
    }
    if (there === null && touched.size > 0) say.error(at(i), 'saysNoPicture', which);
    const was = things === null ? null : standsAt(things, steps, before.length + i - 1);
    for (const thing of s.hide ?? []) if (there?.has(thing) === true && isEmpty(was?.get(thing))) say.warn(at(i), 'saysHidesEarly', { ...which, item: thing });
    if (touched.size > AT_ONCE) say.warn(at(i), 'saysMany', { ...which, count: touched.size, max: AT_ONCE });
    const long = plain(s.text).length; if (long > SENTENCE_MAX) say.warn(at(i), 'saysLong', { ...which, count: long, max: SENTENCE_MAX });
  });
  if (board === null || things === null || !ends) return;
  /* a picture no sentence touches stands there whole, and is meant so */
  const named = new Set(steps.flatMap((s) => TOUCHES.flatMap((how) => s[how] ?? [])).map((x) => x.split('/')[0]!));
  const never = named.size === 0 ? [] : board.items.map((x) => x.id).filter((id) => !named.has(id) && !things.bones.has(id));
  if (never.length > 0) say.warn(whole, 'saysNeverShown', { slide, list: listed(never) });
  const gone = goneAtEnd(things, steps), went = board.items.filter((x) => gone.has(x.id)).length;
  if (went > board.items.length - went) say.warn(whole, 'saysHidesMost', { slide, gone: went, stays: board.items.length - went });
}
