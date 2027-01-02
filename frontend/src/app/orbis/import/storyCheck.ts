/** ORBIS IMPORT — WHAT IS WRONG WITH A STORY, once all its references are looked up: ways that lead nowhere, and what a learner would miss. */

import { syncIssues } from '../../cogita/story/sync';
import type { StoryEntry, StoryFile, StoryStep, StoryWhen, Words } from '../content/content';
import { after, ANSWERED, exitsOf, stepOf, troubles } from '../content/story';
import { towerOf } from '../core/ids';
import type { Apply, Said } from './apply';
import { said } from './changes';
import type { DocStory } from './shape';
import { unspoken } from './stories';

const short = (list: readonly string[]): string => list.slice(0, 12).join(', ') + (list.length > 12 ? ' …' : '');
const blank = (w: Words | undefined): boolean => w === undefined || (typeof w === 'string' ? w.trim() === '' : Object.values(w).every((x) => x.trim() === ''));
const every = (list: readonly StoryWhen[] | undefined): StoryWhen[] => (list ?? []).flatMap((w) => ('any' in w ? every(w.any) : 'not' in w ? every(w.not) : [w]));

export function reviewStory(a: Apply, { doc, d }: Said<DocStory>, s: StoryEntry, file: StoryFile, waits: readonly string[]): void {
  const { error, warn } = a.say(doc), alone = a.unseen !== null;
  /* Only a part of a story that nobody can see whole: what it leads to may be there. */
  const part = alone && d.title === undefined;
  const at = (name: string): string => d.steps?.find((x) => x.name === name)?.at ?? d.at;
  const has = (name: string): boolean => stepOf(file, name) !== undefined;

  if (file.steps.length === 0) { if (!part) error(`${d.at}.steps`, 'missing', { field: 'steps' }); return; }
  if (!has(file.start) && !part) error(`${d.at}.start`, 'storyStep', { name: file.start });
  const values = new Set(file.steps.flatMap((x) => [x, ...x.options ?? []].flatMap((y) => [...Object.keys(y.set ?? {}), ...Object.keys(y.add ?? {})])));

  for (const x of file.steps) {
    const here = at(x.name);
    const need = (field: keyof StoryStep): void => { if (!a.report.has(doc, `${here}.${field}`)) error(`${here}.${field}`, 'missing', { field }); };
    if (x.type === 'question' && x.question === undefined && !alone) need('question');
    if (x.type === 'choice' && (x.options ?? []).length === 0) need('options');
    if (x.type === 'condition' && (x.when ?? []).length === 0 && !alone) need('when');
    if (x.type === 'set' && x.set === undefined && x.add === undefined) need('set');
    if ((x.type === 'show' || x.type === 'line') && blank(x.text) && x.drawing === undefined && x.image === undefined && x.video === undefined) need('text');
    if (!part) {
      const exits = exitsOf(x);
      const said = (exit: string): string => (x.type === 'choice' ? `${here}.options[${x.options!.findIndex((o) => o.name === exit)}].to` : x[exit as 'next'] === undefined ? `${here}.next` : `${here}.${exit}`);
      for (const [exit, to] of exits) if (to !== null && !has(to)) error(said(exit), 'storyStep', { name: to });
      for (const w of every([...x.when ?? [], ...(x.options ?? []).flatMap((o) => o.when ?? [])])) {
        if ('visited' in w && !has(w.visited)) error(here, 'storyStep', { name: w.visited });
        if ('value' in w && !values.has(w.value)) warn(here, 'storyValue', { name: w.value });
        if (!('step' in w)) continue;
        const asked = stepOf(file, w.step);
        if (asked === undefined) error(here, 'storyStep', { name: w.step });
        else if (!(asked.type === 'question' ? (ANSWERED as readonly string[]).includes(w.is) : asked.type === 'choice' && asked.options?.some((o) => o.name === w.is) === true)) error(here, 'storyResult', { name: w.step, is: w.is });
      }
    }
    if (x.image !== undefined && blank(x.alt)) warn(here, 'storyNoAlt', { name: x.name });
    if (x.sync !== undefined) {
      const m = s.media.find((y) => y.name === x.audio);
      if (x.audio === undefined) warn(here, 'syncSilent', { name: x.name });
      const lost = unspoken(typeof x.text === 'string' ? x.text : x.text?.[a.world.language] ?? '', x.sync);
      if (lost.length > 0) warn(here, 'syncMatch', { name: x.name, list: short(lost.map((t) => `„${t.slice(0, 40)}”`)) });
      if (syncIssues(x.sync, m?.duration ?? null).length > 0) warn(here, 'syncOrder', { name: x.name });
    }
  }
  if (part) return;
  if (!a.report.errors.some((e) => e.document === doc && e.code === 'storyStep')) {
    const { unreachable, endless } = troubles(file);
    if (endless.length > 0) error(at(endless[0]!), 'storyEndless', { list: short(endless) });
    if (unreachable.length > 0) warn(at(unreachable[0]!), 'storyUnreachable', { list: short(unreachable) });
    /* Asked twice on one way, the second answer is only remembered from the first. */
    const asked = new Map<string, string[]>();
    for (const x of file.steps) if (x.question !== undefined && x.predict !== true) asked.set(x.question, [...asked.get(x.question) ?? [], x.name]);
    for (const names of asked.values()) for (const one of names) { const then = after(file, one), two = names.find((n) => n !== one && then.has(n)); if (two !== undefined) { warn(at(two), 'storyTwice', { name: two, first: one }); break; } }
  }
  if (s.regions.length + s.towers.length + s.groups.length === 0 && !alone) warn(d.at, 'storyLoose', { name: s.name });
  const both = [...s.needs.towers.filter((t) => s.introduces.towers.includes(t)).map((t) => a.names.towerName(t)), ...s.needs.groups.filter((g) => s.introduces.groups.includes(g)).map((g) => a.names.towerName(towerOf(g)))];
  if (both.length > 0) warn(`${d.at}.needs`, 'storyBoth', { list: short([...new Set(both)]) });
  if (waits.length > 0 && !(alone && a.media.left.length === 0 && a.media.used.size === 0)) warn(d.at, 'mediaWaits', { name: said(s.title, a.world.language) || s.name, count: waits.length, list: short(waits) });
  const used = new Set(file.steps.flatMap((x) => [x.image, x.audio, x.video, x.music])), idle = s.media.filter((m) => !used.has(m.name)).map((m) => m.name);
  if (idle.length > 0) warn(d.at, 'mediaIdle', { name: s.name, list: short(idle) });
}
