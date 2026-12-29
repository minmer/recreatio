/**
 * AN INVENTED BIG EARLIER WORLD for `app-orbis-transfer-size-check.mjs`: `towers` towers in regions of 50, ten questions each, a path with two
 * slides to every tower, needs, proofs, links in the texts, wrong answers with a sentence. Always the same for the same numbers; stored nowhere.
 */
export function earlierBig(towers = 2000, perTower = 10) {
  const entities = [], flows = [], regions = [];
  const add = (ref, kind, data) => { entities.push({ ref: `@b/${ref}`, kind, data }); };
  const line = (key, label) => ({ key, label, type: 'line' });
  const kinds = [
    { ref: '@b/k/topic', name: 'Topic', label: '{name}', fields: [line('name', 'Name'), { key: 'requires', label: 'Requires', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'area', label: 'Area', type: 'ref', part: 'up' }, { key: 'text', label: 'Text', type: 'markup' }] },
    { ref: '@b/k/area', name: 'Area', label: '{name}', fields: [line('name', 'Name')] },
    { ref: '@b/k/slide', name: 'Slide', label: '{title}', fields: [line('title', 'Title'), { key: 'text', label: 'Text', type: 'markup' }, { key: 'about', label: 'About', type: 'ref', to: ['@b/k/topic'], multi: true }] },
    { ref: '@b/k/unit', name: 'Unit', label: '{name}', fields: [line('name', 'Name'), { key: 'leads', label: 'Leads to', type: 'ref', to: ['@b/k/topic'] }] }
  ];
  const PER_REGION = 50;
  for (let r = 0; r * PER_REGION < towers; r += 1) {
    add(`a/${r}`, '@b/k/area', { name: `Valley ${r}` });
    regions.push({ name: `Valley ${r}`, question: `What lies in valley ${r}?`, areas: [`@b/a/${r}`] });
  }
  const node = (id, type, config) => ({ id, type, config });
  const edge = (id, from, out, to) => ({ id, from, out, to, in: 'in' });
  for (let i = 0; i < towers; i += 1) {
    const before = i === 0 ? [] : i % PER_REGION === 0 ? [i - PER_REGION] : i % 7 === 3 ? [i - 1, i - 3] : [i - 1];
    add(`t/${i}`, '@b/k/topic', { name: `Stone ${i}`, area: `@b/a/${Math.floor(i / PER_REGION)}`, ...(before.length === 0 ? {} : { requires: before.map((x) => `@b/t/${x}`) }) });
    add(`u/${i}`, '@b/k/unit', { name: `To stone ${i}`, leads: `@b/t/${i}` });
    for (const s of [1, 2]) {
      const beside = i === 0 ? '' : ` It lies beside [[the one before|@b/t/${i - 1}]].`;
      add(`s/${i}-${s}`, '@b/k/slide', { title: `Stone ${i}, look ${s}`, text: `Stone number ${i} weighs $${i} + ${s}$ grams.${beside} Look at it from side ${s}: the grain runs along the river, and **the edge is worn**.`, about: [`@b/t/${i}`] });
    }
    for (let q = 0; q < perTower; q += 1) {
      const all = { about: [`@b/t/${i}`], group: `b/${i}/${q % 4}`, time: 1, difficulty: 1 + (q % 3) };
      const proves = q === 9 ? { covers: [`@b/q/${i}-0`] } : q === 8 && i > 0 ? { covers: [`@b/q/${i - 1}-1`] } : {};
      let own;
      if (q % 5 === 0) own = { form: 'one', prompt: `What does stone ${i} weigh on side ${q}?`, options: [`${i + q} g`, `${i + q + 1} g`, `${i + q + 2} g`], correct: [0], feedback: ['', 'That is the next one.', ''] };
      else if (q % 5 === 1) own = { form: 'truefalse', prompt: `Stone ${i} has ${q} sides worn.`, value: q % 2 === 0 };
      else if (q % 5 === 2) own = { form: 'number', prompt: `How many grams are ${i} and ${q}?`, answers: [String(i + q)] };
      else own = { form: 'text', prompt: `The name of stone ${i}, letter ${q}?`, answers: [`stone${i}x${q}`] };
      add(`q/${i}-${q}`, 'question', { ...all, ...own, ...proves });
    }
    flows.push({
      ref: `@b/f/${i}`, name: `The way to stone ${i}`, look: 'reading', unit: `@b/u/${i}`, start: 's1',
      graph: {
        nodes: [node('s1', 'show', { of: `@b/s/${i}-1` }), node('q1', 'question', { of: `@b/q/${i}-0` }), node('s2', 'show', { of: `@b/s/${i}-2` }), node('q2', 'question', { of: `@b/q/${i}-2` }), node('end', 'end', {})],
        edges: [edge('e1', 's1', 'next', 'q1'), edge('e2', 'q1', 'right', 's2'), edge('e3', 'q1', 'wrong', 's2'), edge('e4', 's2', 'next', 'q2'), edge('e5', 'q2', 'right', 'end'), edge('e6', 'q2', 'wrong', 'end')]
      }
    });
  }
  return { format: 'recreatio.cogita.course', version: 1, name: 'Many stones', kinds, entities, flows, settings: { handle: 'many-stones', language: 'en', audience: 'Nobody: invented for a check.', mapHints: { regions } } };
}
