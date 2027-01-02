/* i18n-ignore-file: the content of a small world, as an author would write it; English like the guide. */
/**
 * ORBIS IMPORT — ONE SMALL COMPLETE WORLD in the five formats: for the import page, the format list and the guide. World, region and tower together
 * are one import without an error, with one warning (the Lexicon has to be chosen); the filters and the story come on top. `app-orbis-import-check.mjs` runs them.
 */

import { NO_LIBRARY } from '../content/content';
import { FILTER_FORMAT, ORBIS_PART, ORBIS_VERSION, REGION_FORMAT, STORY_FORMAT, TOWER_FORMAT, WORLD_FORMAT } from './formats';

const head = (format: string): Record<string, unknown> => ({ format, version: ORBIS_VERSION, part: ORBIS_PART, collection: 'motion' });

export const exampleWorld = (): Record<string, unknown> => ({
  ...head(WORLD_FORMAT),
  world: {
    title: 'Motion', language: 'en', audience: 'Grade 8, each alone; they know length, time and division.', viewpoint: 'Why things move, and why they stop.',
    shelves: [{ name: 'lex', part: 'lexicon', library: NO_LIBRARY }]
  },
  regions: [
    { name: 'mechanics', in: null, title: 'Mechanics', question: 'What makes things move?' },
    { name: 'newton', in: 'mechanics', title: 'Newton’s laws', question: 'What does a force do?' }
  ]
});

export const exampleRegion = (): Record<string, unknown> => ({
  ...head(REGION_FORMAT),
  region: { name: 'newton' },
  towers: [
    {
      name: 'steady-motion', title: 'Steady motion', minutes: 5,
      slides: [{ name: 'what', text: 'Motion is **steady** when a thing covers equal distances in equal times, along a straight line.\n\nIts speed is the distance divided by the time.' }],
      entrances: [{ name: 'start', needs: [] }],
      groups: [{ name: 'speed', title: 'Finds the speed' }, { name: 'steady', title: 'Recognises steady motion' }],
      questions: [
        {
          name: 'bike', groups: ['speed'], ask: { form: 'number', prompt: 'A bike covers 30 metres in 6 seconds, always equally fast. What is its speed?', answers: ['5'], unit: 'm/s' },
          mistakes: [{ answer: 180, loses: { speed: 80 } }, { answer: 0.2, loses: { speed: 60 } }]
        },
        {
          name: 'which-is-steady', groups: ['steady'],
          ask: { form: 'one', prompt: 'Each covers 20 metres. Which motion is steady?', options: ['10 m in 2 s, then 10 m in 2 s', '10 m in 2 s, then 10 m in 1 s', '10 m in 1 s, then 10 m in 2 s'], correct: 0 },
          mistakes: [{ answer: '10 m in 2 s, then 10 m in 1 s', loses: { steady: 80 } }, { answer: '10 m in 1 s, then 10 m in 2 s', loses: { steady: 80 } }]
        }
      ]
    },
    {
      name: 'friction', title: 'Friction', minutes: 5,
      slides: [{ name: 'what', text: 'Where two surfaces rub, **friction** acts against the motion. The rougher the surfaces, the stronger it is; on ice it is weak.' }],
      entrances: [{ name: 'start', needs: [] }],
      groups: [{ name: 'against', title: 'Knows which way friction acts' }],
      questions: [{
        name: 'sledge', groups: ['against'],
        ask: { form: 'one', prompt: 'A sledge glides to the right over snow. Which way does friction act on it?', options: ['to the left', 'to the right', 'downwards'], correct: 0 },
        mistakes: [{ answer: 'to the right', loses: { against: 90 } }, { answer: 'downwards', loses: { against: 70 } }]
      }]
    }
  ]
});

export const exampleTower = (): Record<string, unknown> => ({
  ...head(TOWER_FORMAT),
  region: 'newton',
  tower: {
    name: 'inertia', title: 'Inertia', minutes: 6,
    slides: [{ name: 'law', text: 'As long as no net force acts on a thing, it keeps its motion: at rest it stays at rest, moving it goes on **straight ahead and equally fast**.' }],
    entrances: [
      { name: 'from-motion', title: 'From steady motion', needs: ['steady-motion'], slides: [{ name: 'no-cause', text: 'You know steady motion. What keeps it going? Nothing has to.' }] },
      { name: 'from-friction', title: 'From friction', needs: ['friction'], slides: [{ name: 'less-and-less', text: 'The smoother the ice, the farther the puck glides. Think friction away altogether: why should it ever stop?' }] }
    ],
    groups: [{ name: 'law', title: 'States the law of inertia' }, { name: 'everyday', title: 'Finds inertia in everyday life' }],
    questions: [
      {
        name: 'no-force', groups: ['law'],
        ask: {
          form: 'one', prompt: 'A probe flies through empty space with its engine off, and nothing pulls on it. What does it do?',
          options: ['It keeps its speed', 'It slowly stops', 'It gets faster'], correct: 0
        },
        mistakes: [{ answer: 'It slowly stops', loses: { law: 90 } }, { answer: 'It gets faster', loses: { law: 70 } }]
      },
      {
        name: 'bus', groups: ['everyday'],
        ask: {
          form: 'one', prompt: 'A bus brakes hard and the people standing in it tip forwards. Why?',
          options: ['Their bodies keep moving', 'A force pushes them on', 'The bus rolls backwards'], correct: 0
        },
        mistakes: [{ answer: 'A force pushes them on', loses: { everyday: 80 } }, { answer: 'The bus rolls backwards', loses: { everyday: 50 } }]
      },
      {
        name: 'puck', groups: ['law', 'everyday'], covers: { 'steady-motion/speed': 60, 'friction/against': 50 },
        ask: {
          form: 'one', prompt: 'A puck slides over rough ice, 12 metres in 2 seconds. At that moment the ice becomes perfectly smooth. How far does it slide in the next 3 seconds?',
          options: ['less than 18 m', 'exactly 18 m', 'more than 18 m', 'no metre at all'], correct: 0, explanation: 'Friction acted against the motion, so after 2 seconds the puck is slower than its average of 6 m/s. From then on it keeps that lower speed.'
        },
        mistakes: [{ answer: 'exactly 18 m', loses: { everyday: 40 } }, { answer: 'more than 18 m', loses: { law: 50 } }, { answer: 'no metre at all', loses: { law: 90, everyday: 60 } }]
      }
    ],
    bridges: [{ name: 'to-friction', to: 'friction', slides: [{ name: 'why-it-stops', text: 'In everyday life everything stops at last. That is friction, not a missing push.' }] }],
    rests: [{ on: 'lex:inertia', role: 'explains' }]
  }
});

/** Two classes of one subject, and an extra. In class 7 only one group of “inertia” is on; with class 8 the connecting question comes too. */
export const exampleFilters = (): Record<string, unknown> => ({
  ...head(FILTER_FORMAT),
  filters: [
    {
      name: 'physics-7', title: 'Physics, class 7', for: 'Class 7, at the beginning of physics.',
      curriculum: { name: 'pl-2017', title: 'Core curriculum 2017' }, subject: { name: 'physics', title: 'Physics' }, class: 7, since: 2017,
      towers: ['steady-motion', 'friction'], groups: ['inertia/law']
    },
    { name: 'physics-8', title: 'Physics, class 8', for: 'Class 8.', curriculum: 'pl-2017', subject: 'physics', class: 8, since: 2017, regions: ['newton'] },
    { name: 'on-ice', title: 'On ice', for: 'Everybody who likes skating and hockey.', regions: ['newton'], except: { groups: ['inertia/law'] } }
  ]
});

/**
 * A story over two towers: slides with a voice each, two questions with what happens after a right and a wrong answer, a choice with a way that only
 * leads back, and everything together again at the end. The sounds lie in the ZIP under `media/`; without them it is read.
 */
export const exampleStory = (): Record<string, unknown> => ({
  ...head(STORY_FORMAT),
  stories: [{
    name: 'night-rink', title: 'Night at the rink', says: 'Lena’s puck will not stop where it should. Her grandfather knows why.', minutes: 4,
    regions: ['newton'], towers: ['inertia'], needs: { towers: ['friction'] }, introduces: { towers: ['inertia'] }, start: 'rink', pause: 1,
    media: [
      { name: 'rink-noise', title: 'The rink at night', package: 'media/rink.mp3', duration: 90 },
      { name: 'rink-picture', package: 'media/rink.png' }
    ],
    steps: [
      { name: 'rink', title: 'After closing time', text: 'The rink is empty. The ice has just been smoothed.', audio: 'media/01-rink.mp3', sync: [{ t: [0, 1.4], text: 'The rink is empty.' }, { t: [1.4, 3.2], text: 'The ice has just been smoothed.' }], music: 'rink-noise', image: 'rink-picture', alt: 'An empty ice rink at night, one lamp above the goal.' },
      { name: 'lena', text: '**Lena:** I only touched the puck. Why does it not stop?', audio: 'media/02-lena.mp3' },
      { name: 'ask-probe', question: 'inertia/no-force', text: '**Grandfather:** First think of something without any ice at all.', audio: 'media/03-grandfather.mp3', right: 'yes', wrong: 'no' },
      { name: 'yes', text: '**Grandfather:** Exactly. Nothing has to push it on.', next: 'what-now' },
      { name: 'no', text: '**Grandfather:** What should slow it down out there? There is nothing that rubs.', next: 'what-now' },
      {
        name: 'what-now', type: 'choice', text: '**Lena:** And how do I get it to stop?', once: true,
        options: [
          { name: 'wait', text: 'Just wait', to: 'waiting', add: { patience: 1 } },
          { name: 'rough', text: 'Roughen the ice', to: 'guess', set: { rough: true } }
        ]
      },
      { name: 'waiting', text: 'They wait. The puck glides to the boards, bounces back and glides on.', next: 'what-now' },
      { name: 'guess', question: 'friction/sledge', text: '**Grandfather:** Then tell me first which way the rough snow acts.' },
      { name: 'patient', type: 'condition', when: { value: 'patience', atLeast: 1 }, yes: 'long-night', no: 'end-slide' },
      { name: 'long-night', text: '**Lena:** So waiting was no help at all.' },
      { name: 'end-slide', text: 'Lena scratches the ice with her skate. The puck runs into the rough patch, becomes slower and lies still.', music: null, rest: 'The puck lies still' },
      { name: 'end', type: 'end' }
    ]
  }]
});

/** One layer above it: an own tower beside those of the base, and one more entrance to a tower of the base. */
export const exampleAddition = (): Record<string, unknown> => ({
  format: REGION_FORMAT, version: ORBIS_VERSION, part: ORBIS_PART, collection: 'motion-at-sea',
  region: { name: 'motion:newton' },
  towers: [
    {
      name: 'drifting', title: 'Drifting ships', minutes: 5,
      entrances: [{ name: 'start', needs: [], slides: [{ name: 'engine-off', text: 'A tanker switches its engine off and still travels for kilometres.' }] }],
      groups: [{ name: 'why', title: 'Explains why a ship goes on' }],
      questions: [{
        name: 'tanker', groups: ['why'],
        ask: { form: 'one', prompt: 'The engine is off, and the tanker goes on. Why?', options: ['It keeps its motion', 'The water pulls it', 'The engine still acts'], correct: 0 },
        mistakes: [{ answer: 'The water pulls it', loses: { why: 80 } }, { answer: 'The engine still acts', loses: { why: 60 } }]
      }]
    },
    { name: 'motion:inertia', entrances: [{ name: 'from-ships', title: 'From drifting ships', needs: ['drifting'], slides: [{ name: 'the-tanker', text: 'You have seen the tanker go on. Now for the law behind it.' }] }] }
  ]
});
