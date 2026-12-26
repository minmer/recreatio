/**
 * 2026-12-26 — THE SMALL WORLD of `app-lesson-desk-check.mjs` and `app-teacher-notes-check.mjs`: one story for teaching with ten steps — a
 * picture, a vote before the answer is known, a fork with two ways, a question of a tower ("choose several"), a question bound to this
 * story, a step somebody may leave out — and a second story after it. Every note for the teacher contains the marker word, and nothing
 * else in the file does: wherever it turns up outside the desk, a note got out.
 */
export const MARKER = 'Zwitscherzahl';

const step = (id, type, config = {}, x = 0) => ({ id, type, x, y: 0, config });
const edge = (from, to, out = 'next') => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const slide = (ref, title, text) => ({ ref, kinds: ['@m/k/slide'], data: { title, text } });
const question = (ref, data) => ({ ref, kind: 'question', data: { feedback: [], about: ['@m/t1'], ...data } });

/** `marker`: the word every note begins with (`''`: none, for pictures). */
export const lessonWorld = (marker = MARKER) => world(marker === '' ? '' : `${marker} `);
const world = (word) => ({
  format: 'recreatio.cogita.course',
  kinds: [
    { ref: '@m/k/tower', name: 'Tower', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] },
    { ref: '@m/k/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'markup' }] }
  ],
  media: [{ ref: '@m/m-letter', name: 'letter', mime: 'image/png', duration: null, package: 'media/letter.png' }],
  entities: [
    { ref: '@m/t1', kinds: ['@m/k/tower'], data: { name: 'Giving' } },
    { ref: '@m/s-book', kinds: ['@m/k/tower'], data: { name: 'O. Henry, The Gift of the Magi' } },
    slide('@m/s-letter', 'The letter', 'Della has **one dollar and eighty-seven cents**. Tomorrow is Christmas.'),
    slide('@m/s-comb', 'The comb', 'She sells her hair and buys a chain for his watch.'),
    slide('@m/s-shop', 'The shop', 'Madame Sofronie. Hair goods of all kinds.'),
    slide('@m/s-della', 'What Della lost', 'Her hair will grow again.'),
    slide('@m/s-jim', 'What Jim lost', 'The watch of his father and grandfather.'),
    slide('@m/s-end', 'The wisest', 'Of all who give gifts, these two were the wisest.'),
    question('@m/q-give', { form: 'one', prompt: 'What would you give away for the person you love?', options: ['Something I can buy again', 'The dearest thing I have', 'Nothing, words are enough', 'My time'], correct: [1] }),
    question('@m/q-lost', { form: 'many', prompt: 'What did the two of them really lose?', options: ['The hair', 'The watch', 'Their love', 'The flat'], correct: [0, 1], group: 'magi' }),
    question('@m/q-own', { form: 'one', prompt: 'Why does Jim laugh when he sees the combs?', options: ['He does not like them', 'He sold the watch to buy them', 'He is tired'], correct: [1], scope: 'narrative', owner: '@m/ep', group: 'magi' })
  ],
  episodes: [{ ref: '@m/ep', name: 'The gift of the Magi', kind: 'story', towers: ['@m/t1'], flow: '@m/f' }],
  flows: [
    {
      ref: '@m/f', name: 'The gift of the Magi', start: 'letter', teacher: `${word}The whole lesson: about giving.`,
      graph: {
        nodes: [
          step('letter', 'show', { of: '@m/s-letter', image: '@m/m-letter', teacher: `${word}Read the letter aloud, slowly.` }),
          step('vote', 'question', { of: '@m/q-give', predict: true, teacher: {
            say: `${word}Ask first why the watch is worth more than its price.`, expect: [`${word}Something small`, `${word}Nothing`],
            misconceptions: [{ when: `${word}A gift must cost a lot`, meet: `${word}Ask what Della had in her purse.` }], background: `${word}Written in 1905.`, sources: ['@m/s-book', `${word}my own notes`]
          } }),
          step('comb', 'show', { of: '@m/s-comb', teacher: { say: `${word}Pause here.` } }),
          step('shop', 'show', { of: '@m/s-shop' }),
          step('way', 'choice', { title: 'Whose loss do we look at?', options: [{ label: 'Della' }, { label: 'Jim' }], teacher: `${word}Both ways are short.` }),
          step('della', 'show', { of: '@m/s-della', teacher: `${word}Hair grows.` }),
          step('jim', 'show', { of: '@m/s-jim', teacher: `${word}The watch does not come back.` }),
          step('tower', 'question', { of: '@m/q-lost', teacher: { expect: `${word}the flat` } }),
          step('own', 'question', { of: '@m/q-own', teacher: `${word}Only for this story.` }),
          step('end', 'show', { of: '@m/s-end', teacher: `${word}Let it be quiet.` }), step('stop', 'end')
        ],
        edges: [
          edge('letter', 'vote'), edge('vote', 'comb', 'right'), edge('vote', 'comb', 'wrong'), edge('comb', 'shop'), edge('shop', 'way'),
          edge('way', 'della', 'o0'), edge('way', 'jim', 'o1'), edge('della', 'tower'), edge('jim', 'tower'),
          edge('tower', 'own', 'right'), edge('tower', 'own', 'wrong'), edge('own', 'end', 'right'), edge('own', 'end', 'wrong'), edge('end', 'stop')
        ]
      }
    },
    { ref: '@m/f2', name: 'After the story', use: 'lesson', start: 'talk', graph: { nodes: [step('talk', 'show', { of: '@m/s-letter', title: 'Your own gift', teacher: `${word}Everybody writes one line.` }), step('stop', 'end')], edges: [edge('talk', 'stop')] } }
  ],
  views: [{ ref: '@m/v', name: 'The world', landscape: { style: 'world' } }]
});

/**
 * The same world with a laboratory of two tasks, both about the tower, and two more questions of the tower: for a class on its own
 * (`app-own-together-check.mjs`).
 */
export const ownWorld = () => {
  const w = lessonWorld('');
  const task = (id, title, text, final) => ({ id, title, text, towers: ['@m/t1'], groups: ['magi'], steps: [], final });
  const inLab = (ref, data) => question(ref, { group: 'magi', scope: 'worksheet', owner: '@m/lab', ...data });
  return {
    ...w,
    entities: [
      ...w.entities,
      question('@m/q-year', { form: 'one', prompt: 'When was the story printed?', options: ['1805', '1905', '2005'], correct: [1], group: 'magi' }),
      question('@m/q-wise', { form: 'truefalse', prompt: 'The writer calls these two the wisest.', correct: true, group: 'magi' }),
      inLab('@m/q-purse', { form: 'one', prompt: 'How much money does Della have?', options: ['$1.87', '$18.70', '$187'], correct: [0] }),
      inLab('@m/q-chain', { form: 'one', prompt: 'The chain costs $21. How much is missing?', options: ['$19.13', '$20.13', '$22.87'], correct: [0] })
    ],
    worksheets: [{
      ref: '@m/lab', name: 'The purse', story: 'One dollar and eighty-seven cents, and a gift to buy.',
      phases: [{ id: 'p1', name: 'The money', purpose: 'core', tasks: [task('t1', 'Count the money', 'Look into the purse.', '@m/q-purse'), task('t2', 'What is missing', 'The chain is dear.', '@m/q-chain')] }]
    }]
  };
};
