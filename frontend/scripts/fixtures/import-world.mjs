/* i18n-ignore-file — a made-up world for checks. */
/**
 * 2026-12-26 (COGITA-ORDER.md C) — A WORLD OF ANY SIZE for the import page (`app-import-page-check.mjs`, `harness/importPage.tsx`):
 * regions of towers, each tower with what comes before it, three questions, one slide, and a path for every fifth. `importWorld(n)`: the
 * course with n towers (about 5 entries each: 2 000 towers = 10 000 entries). Every name is lasting, so the same course again changes
 * nothing. Names are made up; nothing here is real.
 */

const FORMAT = 'recreatio.cogita.course';
const REGION = 20;

export const tower = (i) => `@demo/t/${i}`;
export const question = (i, k) => `@demo/q/${i}-${k}`;
export const slide = (i) => `@demo/s/${i}`;
export const path = (i) => `@demo/p/${i}`;

const WORDS = ['Light', 'Sound', 'Water', 'Heat', 'Motion', 'Force', 'Mass', 'Energy', 'Field', 'Wave'];
const nameOf = (i) => `${WORDS[i % WORDS.length]} ${Math.floor(i / WORDS.length) + 1}`;

/** The kinds and the view that make it a world. */
export const KINDS = [
  { ref: '@demo/region', name: 'Region', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] },
  {
    ref: '@demo/tower', name: 'Tower', label: '{name}', fields: [
      { key: 'name', label: 'Name', type: 'line' }, { key: 'summary', label: 'Summary', type: 'markup' },
      { key: 'needs', label: 'First', type: 'ref', multi: true, to: ['@demo/tower'], prerequisite: 'up' },
      { key: 'region', label: 'Region', type: 'ref', multi: true, to: ['@demo/region'] },
      { key: 'topics', label: 'Topics', type: 'line', multi: true }
    ]
  },
  { ref: '@demo/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'blocks' }, { key: 'about', label: 'About', type: 'ref', multi: true, to: ['@demo/tower'] }] }
];
export const VIEW = {
  ref: '@demo/view', name: 'The world', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@demo/tower' } }],
  group: { by: 'axis', kind: '@demo/region', via: ['region'] }, landscape: { style: 'world', budget: 60 }
};

export function towerEntry(i) {
  const needs = i % REGION === 0 ? (i === 0 ? [] : [tower(i - REGION)]) : [tower(i - 1)];
  return {
    ref: tower(i), kinds: ['@demo/tower'],
    data: { name: nameOf(i), summary: `What ${nameOf(i)} is, in one sentence.`, ...(needs.length === 0 ? {} : { needs }), region: [`@demo/r/${Math.floor(i / REGION)}`], topics: ['physics', WORDS[i % WORDS.length].toLowerCase()] }
  };
}
export function questionEntry(i, k) {
  return {
    ref: question(i, k), kinds: ['question'],
    data: {
      form: 'one', prompt: `${nameOf(i)}: which sentence number ${k} is right?`, about: [tower(i)], explain: [slide(i)],
      options: [`It carries ${k + 1} units of it`, `It stops after ${k + 2} short steps`, `It turns ${k + 3} times and rests`],
      correct: [(i + k) % 3], feedback: ['It carries nothing here.', 'It does not stop.', 'It does not turn.']
    }
  };
}
export const slideEntry = (i) => ({
  ref: slide(i), kinds: ['@demo/slide'],
  data: { title: `About ${nameOf(i)}`, text: [{ type: 'paragraph', text: `${nameOf(i)} is explained here in two short sentences. This is the second one.` }], about: [tower(i)] }
});
export const pathDoc = (i) => ({
  ref: path(i), name: `The way to ${nameOf(i)}`, look: 'reading', start: 'a',
  graph: {
    nodes: [
      { id: 'a', type: 'show', x: 0, y: 0, config: { of: slide(i) } }, { id: 'b', type: 'question', x: 0, y: 100, config: { of: question(i, 0) } },
      { id: 'c', type: 'question', x: 0, y: 200, config: { of: question(i, 1) } }, { id: 'z', type: 'end', x: 0, y: 300, config: {} }
    ],
    edges: [
      { id: 'e1', from: 'a', out: 'next', to: 'b', in: 'in' }, { id: 'e2', from: 'b', out: 'right', to: 'c', in: 'in' }, { id: 'e3', from: 'b', out: 'wrong', to: 'c', in: 'in' },
      { id: 'e4', from: 'c', out: 'right', to: 'z', in: 'in' }, { id: 'e5', from: 'c', out: 'wrong', to: 'z', in: 'in' }
    ]
  }
});

export function importWorld(towers, extra = {}) {
  const entities = [];
  for (let r = 0; r * REGION < towers; r += 1) entities.push({ ref: `@demo/r/${r}`, kinds: ['@demo/region'], data: { name: `Region ${r + 1}` } });
  const flows = [];
  for (let i = 0; i < towers; i += 1) {
    entities.push(towerEntry(i), questionEntry(i, 0), questionEntry(i, 1), questionEntry(i, 2), slideEntry(i));
    if (i % 5 === 0) flows.push(pathDoc(i));
  }
  return { format: FORMAT, version: 1, name: 'A made-up world', kinds: KINDS, entities, flows, views: [VIEW], ...extra };
}
/** A course that names only these things (it adds to the base, changes it, or deletes from it). */
export const importFile = (rest) => ({ format: FORMAT, version: 1, name: 'A made-up world', ...rest });
