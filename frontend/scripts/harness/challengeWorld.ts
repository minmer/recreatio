/**
 * 2026-12-24 (guardians order) — A SMALL SYNTHETIC WORLD for the challenge screens (`app-wm-challenge-screen-check.mjs`, the page
 * `harness/challenge.tsx`): five towers in two regions (one region of two sub-regions), question groups with real-looking questions,
 * two `covers`, one tower with 20 questions, one variant pair. No real data; nothing is stored.
 */
import { buildModel, buildModelWorld, type AnswerIn, type ModelState, type ModelWorld } from '../../src/app/cogita/worldmap/model';
import { challengeWorldOf, type ChallengeWorld } from '../../src/app/cogita/worldmap/model/challenge';

export interface Q { readonly group: string; readonly key: string; readonly text: string; readonly options: readonly string[] }

const ask = (group: string, n: number, text: string, options: readonly string[]): Q => ({ group, key: `${group}/${n}`, text, options });

/** Every question; the first option is the right one (CardFace shows them in its own order). */
export const QUESTIONS: readonly Q[] = [
  ask('g:a1', 1, 'Skąd wyruszył Abraham?', ['Z Ur', 'Z Egiptu', 'Z Niniwy']),
  ask('g:a2', 1, 'Jak miała na imię żona Abrahama?', ['Sara', 'Rebeka', 'Rachela']),
  ask('g:i1', 1, 'Kto był ojcem Izaaka?', ['Abraham', 'Jakub', 'Laban']),
  ask('g:i2', 1, 'Kto był żoną Izaaka?', ['Rebeka', 'Lea', 'Sara']),
  ask('g:j1', 1, 'Kto był ojcem Jakuba?', ['Izaak', 'Abraham', 'Ezaw']),
  ask('g:j1', 2, 'Czyim synem był Jakub?', ['Izaaka', 'Abrahama', 'Labana']),
  ask('g:j2', 1, 'Kto był bratem Jakuba?', ['Ezaw', 'Józef', 'Laban']),
  ask('g:j3', 1, 'Ilu synów miał Jakub?', ['Dwunastu', 'Siedmiu', 'Trzech']),
  ask('g:y1', 1, 'Kim był Józef dla Abrahama?', ['Prawnukiem', 'Wnukiem', 'Synem']),
  ask('g:y2', 1, 'Dokąd sprzedano Józefa?', ['Do Egiptu', 'Do Babilonu', 'Do Moabu']),
  ...Array.from({ length: 20 }, (_, i) => ask(`g:d${i + 1}`, 1, `Pytanie ${i + 1} o Dawidzie`, ['Tak', 'Nie']))
];

export const TOWERS: readonly { readonly id: string; readonly name: string; readonly needs: readonly string[] }[] = [
  { id: 'abraham', name: 'Abraham', needs: [] },
  { id: 'izaak', name: 'Izaak', needs: ['abraham'] },
  { id: 'jakub', name: 'Jakub', needs: ['izaak'] },
  { id: 'jozef', name: 'Józef', needs: ['jakub'] },
  { id: 'dawid', name: 'Dawid', needs: [] }
];

const towerGroups: Readonly<Record<string, readonly string[]>> = {
  abraham: ['g:a1', 'g:a2'], izaak: ['g:i1', 'g:i2'], jakub: ['g:j1', 'g:j2', 'g:j3'], jozef: ['g:y1', 'g:y2'],
  dawid: Array.from({ length: 20 }, (_, i) => `g:d${i + 1}`)
};

export const REGIONS = [
  { key: 'r:ojcowie', name: 'Ojcowie', parent: null, towers: ['abraham', 'izaak', 'jakub', 'jozef'] },
  { key: 'r:pierwsi', name: 'Pierwsi', parent: 'r:ojcowie', towers: ['abraham', 'izaak'] },
  { key: 'r:dalsi', name: 'Dalsi', parent: 'r:ojcowie', towers: ['jakub', 'jozef'] },
  { key: 'r:krol', name: 'Król', parent: null, towers: ['dawid'] }
] as const;

/** Józef's relation to Abraham contains who Jakub's and Izaak's fathers were; Jakub's brother contains nothing more. */
export const COVERS: ReadonlyMap<string, readonly string[]> = new Map([['g:y1', ['g:j1', 'g:i1']], ['g:j2', ['g:i2']]]);

export const NAMES: ReadonlyMap<string, string> = new Map<string, string>([...TOWERS.map((x) => [x.id, x.name] as const), ...REGIONS.map((r) => [r.key, r.name] as const)]);

/** The model world; `covers` false: as if no question had `covers` (like `fromWorld`, the covers live in the model world). */
export function modelWorld(covers = true): ModelWorld {
  return buildModelWorld({
    towers: TOWERS.map((x) => ({ id: x.id, needs: x.needs, groups: towerGroups[x.id]! })),
    regions: REGIONS.map((r) => ({ key: r.key, parent: r.parent, towers: [...r.towers] })),
    cardGroup: new Map(QUESTIONS.map((q) => [q.key, q.group] as const)),
    ...(covers ? { covers: COVERS } : {})
  });
}

export const challengeWorld = (mw: ModelWorld): ChallengeWorld => challengeWorldOf(mw);

/** The learner's state: `known` groups answered right an hour ago (a review). */
export function stateOf(mw: ModelWorld, known: readonly string[], now: number): ModelState {
  const answers: AnswerIn[] = known.map((g, i) => ({ key: QUESTIONS.find((q) => q.group === g)!.key, at: now - 3_600_000 + i, correctness: 1 }));
  return buildModel(mw, answers, now);
}

/** One line of explanation per group (shown under the right answer after a wrong one). */
const WHY: Readonly<Record<string, string>> = {
  'g:a1': 'Abraham wyszedł z Ur chaldejskiego.', 'g:a2': 'Żoną Abrahama była Sara.', 'g:i1': 'Izaak był synem Abrahama i Sary.',
  'g:i2': 'Izaak poślubił Rebekę.', 'g:j1': 'Jakub był synem Izaaka i Rebeki.', 'g:j2': 'Ezaw był bliźniaczym bratem Jakuba.',
  'g:j3': 'Jakub miał dwunastu synów.', 'g:y1': 'Józef był synem Jakuba, wnukiem Izaaka i prawnukiem Abrahama.', 'g:y2': 'Bracia sprzedali Józefa do Egiptu.'
};

/** The cards CardFace asks (form "one", the first option right). */
export function cardsOf(): { readonly key: string; readonly group: string }[] {
  return QUESTIONS.map((q) => ({
    question: q.key, direction: '', key: q.key, group: q.group, prompt: [{ text: q.text }], answer: { form: 'one', options: [...q.options], correct: 0 }, ...(WHY[q.group] === undefined ? {} : { explanation: WHY[q.group] }),
    explain: [], fingerprint: q.key, varies: false, requires: []
  })) as never;
}
