/**
 * 2026-12-31 — FOR THE CHECKS OF THE CHOICE: an invented world with four subjects in the classes 4 to 8, two curricula, "Małopolska", "How planes fly"
 * and "Knots" (documentation/orbis/ORBIS-FILTERS.md section 8). A row: tower, title, region, what it needs, and to what each of its groups belongs.
 */
export const SUBJECTS = { M: 'maths', H: 'history', G: 'geography', P: 'physics' };
export const EXTRAS = { mal: 'malopolska', fly: 'planes', knot: 'knots' };
const REGIONS = [
  ['numbers-shapes', null, 'Numbers and shapes', 'How many, how big, how far?'], ['numbers', 'numbers-shapes', 'Numbers', ''], ['shapes', 'numbers-shapes', 'Shapes', ''],
  ['earth', null, 'The Earth', 'What is it like there?'], ['maps', 'earth', 'Maps and countries', ''], ['krakow', 'earth', 'Around Kraków', ''],
  ['forces', null, 'Forces', 'Why does something move?'], ['motion', 'forces', 'Motion', ''], ['flying', 'forces', 'Flying', ''], ['light', 'forces', 'Current and light', ''],
  ['past', null, 'The past', 'How did it come about?'], ['long-ago', 'past', 'Long ago', ''], ['recent', 'past', 'The last 250 years', ''], ['ropes', null, 'Knots', 'Why does a knot hold?']
];
export const ROWS = `m1|Large numbers|numbers||M4 M4 M4
m2|Written sums|numbers|m1|M4 M4 M4
m3|Divisors and multiples|numbers|m2|M5 M5 M5
m4|Fractions|numbers|m2|M4 M4 M5 M6 M6
m5|Decimals|numbers|m4|M5 M5 M5
m6|Percent|numbers|m5|M6 M6 M7 M7 M7
m7|Below zero|numbers|m2|M6 M6 M6
m8|Letters for numbers|numbers|m7|M6 M7 M7
m9|Equations|numbers|m8|M7 M7 M7
m10|Powers|numbers|m2|M7 M7 M7
m11|Roots|numbers|m10|M8 M8 M8
m12|Reading curves|numbers|m9|M8 M8 M8
f1|Lines|shapes||M4 M4 M4
f2|Angles|shapes|f1|M5 M5 M5
f3|Triangles|shapes|f2|M5 M5 M7
f4|Areas|shapes|f1|M5 M5 M5
f5|Scale|shapes|f1|M5 M5 M5
f6|Volume|shapes|f4|M6 M6 M6
f7|Circles|shapes|f4|M8 M8 M8
f8|Pythagoras|shapes|f3 m11|M8 M8 M8
g1|Directions|maps||G5 G5 G5
g2|Reading a map|maps|g1 f5|G5 G5 G5
g3|Landscapes|maps|g2|G5 G5 G5 mal
g4|Weather|maps|g1|G5 G5 G6 G6
g5|The grid|maps|g2 f2|G6 G6 G6
g6|Time zones|maps|g5|G6 G6 G6
g7|Countries|maps|g3|G6 G6 G7
g8|Rivers and seas|maps|g3|G7 G7 G7
g9|Cities|maps|g7|G8 G8 G8
k1|The Tatras|krakow|g1|mal mal mal
k2|The Vistula|krakow|k1|mal mal mal
k3|Salt|krakow|k2|mal mal mal
k4|The dragon|krakow|h2|mal mal mal
k5|Wooden houses|krakow|k1|mal mal mal
p1|Speed|motion|m5|P7 P7 P7 M8
p2|What forces do|motion||P7 P7 P7
p3|Inertia|motion|p2|P7 P7 P7
p4|Pressure|motion|p2 f4|P7 P7 P7
p5|Air has weight|motion|p4|P7 P7 P7
p6|Energy|motion|p3|P7 P7 P8 P8
p7|How far does a stone fall?|motion|p1 m12|P7 P7 P7
p8|Circuits|light||P8 P8 P8
p9|Light and shadow|light|f2|P8 P8 P8
p10|Oscillations|light|p3|P8 P8 P8
x1|The wing|flying|p5|fly fly fly
x2|Steering|flying|x1 f2|fly fly fly
x3|Thrust|flying|p2|fly fly fly
x4|Take-off and landing|flying|x1 x3 p1|fly fly fly
h1|Measuring time|long-ago||H4 H4 H4
h2|Mieszko|long-ago|h1|H4 H4 H5
h3|Egypt|long-ago|h1|H5 H5 H5
h4|Greeks and Romans|long-ago|h3|H5 H5 H5 H6
h5|Knights|long-ago|h2|H5 H5 H5
h6|Kings|long-ago|h5|H5 H5 H6
h7|Explorers|long-ago|h4 g5|H6 H6 H6
h8|The partitions|recent|h6|H6 H6 H7
h9|The risings|recent|h8|H7 H7 H7
h10|The First World War|recent|h9|H7 H7 H7
h11|The Second World War|recent|h10|H7 H8 H8
h12|Solidarity|recent|h11|H8 H8 H8
s1|The reef knot|ropes||knot knot knot
s2|The bowline|ropes|s1|knot knot knot
s3|Joining two ropes|ropes|s1|knot knot knot
s4|A climbing knot|ropes|s2|knot knot knot
s5|Undoing knots|ropes|s1|knot knot knot`.split('\n').map((line) => { const [name, title, region, needs, parts] = line.split('|'); return { name, title, region, needs: needs === '' ? [] : needs.split(' '), parts: parts.split(' ') }; });
export const ROW = new Map(ROWS.map((r) => [r.name, r]));

const LETTERS = 'abcde';
/** Every group has two questions of its own; the second covers the group of the same place in what the tower needs first. */
const towerOf = (r) => ({
  name: r.name, title: r.title, minutes: 5, entrances: [{ name: 'in', needs: r.needs, slides: [{ name: 'why', text: `Why ${r.title}?` }] }],
  slides: [{ name: 'all', text: `About ${r.title}.` }, ...r.parts.map((p, i) => ({ name: `s-${LETTERS[i]}`, text: `Part ${LETTERS[i]} of ${r.title}.`, groups: [LETTERS[i]] }))],
  groups: r.parts.map((_, i) => ({ name: LETTERS[i], title: `Part ${LETTERS[i]}` })),
  questions: r.parts.flatMap((_, i) => [1, 2].map((k) => {
    const below = k === 2 ? ROW.get(r.needs[0]) : undefined;
    return {
      name: `q-${LETTERS[i]}${k}`, groups: [LETTERS[i]], ...(below === undefined ? {} : { covers: { [`${below.name}/${LETTERS[i % Math.min(2, below.parts.length)]}`]: 60 } }),
      ask: { form: 'one', prompt: `${r.title}, part ${LETTERS[i]}, ${k}?`, options: ['This', 'That', 'Nothing'], correct: 0 }, mistakes: [{ answer: 'That', loses: { [LETTERS[i]]: 80 } }]
    };
  }))
});
const HEAD = (kind, handle) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection: handle });
export const world = (handle = 'school') => [
  { ...HEAD('world', handle), world: { title: 'The world', language: 'en', audience: 'x', viewpoint: 'y' }, regions: REGIONS.map(([name, inside, title, question]) => ({ name, title, question, ...(inside === null ? {} : { in: inside }) })) },
  ...REGIONS.filter(([name]) => ROWS.some((r) => r.region === name)).map(([name]) => ({ ...HEAD('region', handle), region: { name }, towers: ROWS.filter((r) => r.region === name).map(towerOf) }))
];
/** What belongs to a tag: towers named whole where every group has it, else the groups. */
const lists = (has) => {
  const towers = [], groups = [];
  for (const r of ROWS) { const its = r.parts.map((p, i) => [p, i]).filter(([p]) => has(p)); if (its.length === r.parts.length) towers.push(r.name); else groups.push(...its.map(([, i]) => `${r.name}/${LETTERS[i]}`)); }
  return { ...(towers.length > 0 ? { towers } : {}), ...(groups.length > 0 ? { groups } : {}) };
};
const CLASS = 'For class';
/** The reform begins in class 4 in 2026 and goes up year by year; in it everything in maths comes one class later, and there is no geography of its own. */
export const filters = (handle = 'school') => ({
  ...HEAD('filter', handle),
  filters: [
    ...Object.entries(SUBJECTS).flatMap(([letter, subject]) => [4, 5, 6, 7, 8].filter((k) => ROWS.some((r) => r.parts.includes(`${letter}${k}`))).map((k) => ({
      name: `${subject}-${k}`, title: `${subject}, class ${k}`, for: `${CLASS} ${k}`, curriculum: { name: 'pl-2017', title: 'Curriculum 2017' }, subject: { name: subject, title: subject[0].toUpperCase() + subject.slice(1) }, class: k, since: 2017,
      ...lists((p) => p === `${letter}${k}`)
    }))),
    ...[5, 6, 7, 8].map((k) => ({
      name: `new-maths-${k}`, title: `Maths, class ${k} (new)`, for: `${CLASS} ${k}`, curriculum: { name: 'pl-2026', title: 'Curriculum 2026' }, subject: 'maths', class: k, since: 2026 + k - 4,
      ...lists((p) => (k === 8 ? p === 'M7' || p === 'M8' : p === `M${k - 1}`))
    })),
    { name: 'new-history-4', title: 'History, class 4 (new)', for: `${CLASS} 4`, curriculum: 'pl-2026', subject: 'history', class: 4, since: 2026, ...lists((p) => p === 'H4') },
    { name: 'malopolska', title: 'Małopolska', for: 'Everybody around Kraków', ...lists((p) => p === 'mal') },
    { name: 'planes', title: 'How planes fly', for: 'Everybody', regions: ['flying'] },
    { name: 'knots', title: 'Knots', for: 'Everybody', regions: ['ropes'] }
  ]
});
export const letterOf = (i) => LETTERS[i];
export const upTo = (k, subjects = Object.values(SUBJECTS), curriculum = 'pl-2017') => subjects.filter((s) => ROWS.some((r) => r.parts.some((p) => /^[A-Z]\d$/.test(p) && SUBJECTS[p[0]] === s && Number(p[1]) <= k)))
  .map((subject) => ({ curriculum, subject, class: k }));
