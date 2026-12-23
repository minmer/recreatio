/**
 * 2026-12-23 (WORKSHEET) — A SMALL SYNTHETIC WORLD FOR THE BENCH OF A WORKSHEET (`scripts/app-bench-tasks-check.mjs` and the pictures
 * of the package). Two laboratories, each on one bench: a text (the TEST WORDING of `text-lab.json`, a paraphrase written for the
 * checks, no edition) and a circuit (the blinker of `scenes/blinker.json`). Around them: a questionnaire, a gate (`pass`), a free
 * task, a task done alone, a recommendation (`requires`), tower questions used in place and lab questions with and without a group.
 * Nothing here is a real course; nothing is imported into a base.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (name) => JSON.parse(readFileSync(join(import.meta.dirname, name), 'utf8'));
const clone = (x) => JSON.parse(JSON.stringify(x));

/** A true/false question of the base (a tower's question): `group` names its tower. */
const tf = (ref, prompt, value, group) => ({ ref, kinds: ['question'], data: { form: 'truefalse', prompt, value, group } });

/** A question of a laboratory, bound to its worksheet; `group` left out: linked with nothing (a note in the import, never a must). */
function labQuestion(ref, question, owner, group) {
  const data = { ...clone(question), scope: 'worksheet', owner };
  delete data.group;
  return { ref, kinds: ['question'], data: group === undefined ? data : { ...data, group } };
}

/** THE COURSE: `recreatio.cogita.course`, as the import reads it. */
export function benchTasksCourse() {
  const text = read('text-lab.json');
  const blink = read('scenes/blinker.json');
  const [lk1, lk2] = text.questions;
  const [led1, led2] = blink.questions;
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Stół: zadania i pytania (test)',
    kits: clone(text.kits),
    entities: [
      tf('@bt/q/tower', 'Tekst testowy: czy ktoś w nim czyta na głos?', true, 'bt/tower'),
      tf('@bt/q/g1', 'Tydzień ma siedem dni.', true, 'bt/gate'),
      tf('@bt/q/g2', 'Trójkąt ma cztery boki.', false, 'bt/gate'),
      tf('@bt/q/g3', 'Woda zamarza w 0 °C pod normalnym ciśnieniem.', true, 'bt/gate'),
      tf('@bt/q/g4', 'Dwanaście to liczba nieparzysta.', false, 'bt/gate'),
      tf('@bt/q/lk-base', 'Czynność to coś, co ktoś robi.', true, 'bt/lk'),
      tf('@bt/q/led-base', 'Dioda świeci, gdy płynie przez nią prąd w kierunku przewodzenia.', true, 'bt/led'),
      { ref: '@bt/q/ohm', kinds: ['question'], data: { form: 'number', prompt: 'Jaki opornik (w omach) da 20 mA przy 9 V, gdy na diodzie spada 2 V?', answers: ['350'], tolerance: 5, group: 'bt/ohm' } },
      labQuestion('@bt/q/lk-1', lk1, '@bt/ws/text', 'bt/lk'),
      labQuestion('@bt/q/lk-2', lk2, '@bt/ws/text'),
      labQuestion('@bt/q/led-1', led1, '@bt/ws/circuit', 'bt/led'),
      labQuestion('@bt/q/led-2', led2, '@bt/ws/circuit', 'bt/led')
    ],
    worksheets: [
      {
        ref: '@bt/ws/text', name: 'Tekst na stole (test)', subject: 'Test',
        brief: { objective: 'Zaznacz, kto co robi w tekście testowym, i połącz cytaty z ich źródłem.', context: 'Tekst testowy to parafraza napisana dla tego sprawdzenia.' },
        resources: [{ id: 'r-note', name: 'Notatka o tekście', kind: 'document', text: 'Tekst testowy nie jest żadnym wydaniem; to parafraza napisana dla tego sprawdzenia.' }],
        methods: [{ id: 'm-mark', name: 'Zaznaczanie', text: 'Najpierw przeczytaj cały fragment, potem zaznaczaj po jednym zdaniu.' }],
        phases: [{
          id: 'p1', name: 'Na tekście', tasks: [
            { id: 't-mark', title: 'Czynności i cytat', methods: ['m-mark'], uses: ['r-note'], content: [{ question: '@bt/q/lk-1' }] },
            { id: 't-link', title: 'Cytaty i ich źródła', needs: ['t-mark'], content: [{ question: '@bt/q/lk-2' }] },
            { id: 't-gate', title: 'Pytania kontrolne', pass: 3, content: ['@bt/q/g1', '@bt/q/g2', '@bt/q/g3', '@bt/q/g4'].map((question) => ({ question })) },
            { id: 't-tower', title: 'Pytanie z wieży', content: [{ question: '@bt/q/tower' }] },
            { id: 't-alone', title: 'Sam: słuchacze', needs: ['t-gate'], alone: true, goal: "count(segments(lk, 'Łk 4,22-30'), it.cat == 'hear') >= 3", help: { find: 'wszyscy' } }
          ]
        }],
        deliverable: { title: 'Wniosek', text: 'Napisz jednym zdaniem, co zauważyłeś w tekście.', write: true, needs: ['t-alone'] }
      },
      {
        ref: '@bt/ws/circuit', name: 'Obwód na stole (test)', subject: 'Test', requires: ['@bt/ws/text'], calculator: true,
        brief: { objective: 'Zbuduj obwód, w którym dioda świeci i się nie przepala.' },
        phases: [{
          id: 'p1', name: 'Na stole', tasks: [
            { id: 't-led', title: 'Dioda świeci', content: [{ question: '@bt/q/led-1' }] },
            { id: 't-bright', title: 'Jaśniej', needs: ['t-led'], content: [{ question: '@bt/q/led-2' }] },
            { id: 't-ohm', title: 'Opornik policzony', content: [{ question: '@bt/q/ohm' }] }
          ]
        }]
      }
    ]
  };
}
