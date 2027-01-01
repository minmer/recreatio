/**
 * A WHOLE BREVIARY OF INVENTED WORDS, for the checks: every shape a text of Liturgia can have, at every place of every hour, over a whole year. The
 * words are made of syllables and mean nothing. The same seed always gives the same collection.
 *
 *   inventedBreviary({ seed, texts, uses })   the entities of a document `recreatio/liturgy` (version 2); `texts`, `uses`: at least so many
 */
export const HOUR_PLACES = {
  invitatory: ['opening', 'invitatory'],
  readings: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'versicle', 'reading.1', 'responsory.1', 'reading.2', 'responsory.2', 'te_deum', 'prayer', 'conclusion'],
  lauds: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'reading', 'responsory', 'gospel_canticle', 'intercessions', 'lords_prayer', 'prayer', 'conclusion'],
  vespers: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'reading', 'responsory', 'gospel_canticle', 'intercessions', 'lords_prayer', 'prayer', 'conclusion'],
  terce: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'reading', 'versicle', 'prayer', 'conclusion'],
  sext: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'reading', 'versicle', 'prayer', 'conclusion'],
  none: ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'psalmody.3', 'reading', 'versicle', 'prayer', 'conclusion'],
  compline: ['opening', 'examination', 'hymn', 'psalmody.1', 'psalmody.2.optional', 'reading', 'responsory', 'gospel_canticle', 'prayer', 'blessing', 'marian_antiphon']
};
const random = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 4) / 268435456; }; };

export function inventedBreviary({ seed = 5, texts = 0, uses = 0 } = {}) {
  const rnd = random(seed), int = (n) => Math.floor(rnd() * n), one = (list) => list[int(list.length)], chance = (p) => rnd() < p;
  const syllable = () => `${one(['b', 'dz', 'k', 'l', 'ł', 'm', 'n', 'p', 'r', 'sz', 't', 'w', 'ż', 'św'])}${one(['a', 'e', 'i', 'o', 'u', 'y', 'ą', 'ę'])}`;
  const word = () => Array.from({ length: 1 + int(3) }, syllable).join('');
  const words = (n) => { const s = Array.from({ length: n }, word).join(' '); return s[0].toUpperCase() + s.slice(1); };
  const all = [], pool = {};
  const add = (e, name) => { all.push(e); if (name !== undefined) (pool[name] ??= []).push(e); return e; };
  let n = 0;
  const id = (kind) => `inv.${kind}.${n += 1}`;
  const text = (name, resource_type, more) => add({ entity_type: 'text_resource', id: id(name), title: `${name} ${n}`, resource_type, edition_id: 'inv.ed', language: 'pl-PL', complete: true, status: 'approved', ...more }, name);
  const unit = (t, more = {}) => ({ text: t, ...more });

  add({ entity_type: 'text_edition', id: 'inv.ed', title: 'Zmyślony brewiarz', language: 'pl-PL', license: 'test', permitted_usage: ['private', 'print'], status: 'approved' });
  add({ entity_type: 'text_edition', id: 'inv.ed2', title: 'Zmyślony brewiarz drugi', language: 'pl-PL', license: 'test', permitted_usage: ['private'], status: 'approved' });
  const profile = (name, scopes, country) => add({ entity_type: 'calendar_profile', id: `inv.profile.${name}`, title: `Kalendarz ${name}`, scopes, country, time_zone: 'Europe/Warsaw', language: 'pl-PL', coverage: 'partial', authority_reference: 'made up', status: 'approved' });
  profile('roman', ['roman'], 'roman'); profile('house', ['roman', 'PL', 'house'], 'PL');
  const day = (name, precedence_class, liturgical_rank, date_rule, more = {}) => add({ entity_type: 'calendar_observance', id: `inv.${name}`, title: `Dzień ${name}`, precedence_class, liturgical_rank, date_rule, calendar_scope: 'roman', liturgical_color: 'red', authority_reference: 'made up', status: 'approved', ...more }).id;
  const saints = [day('harbour', 4, 'solemnity', { r: 'fixed', month: 7, day: 9 }, { first_vespers: true, calendar_scope: 'house' }), day('lantern', 7, 'feast', { r: 'fixed', month: 10, day: 14 }, { common_type: 'inv-common' }),
    ...Array.from({ length: 12 }, (_, m) => day(`memorial-${m + 1}`, 10, 'memorial', { r: 'fixed', month: m + 1, day: 11 }, { common_type: 'inv-common' })), ...Array.from({ length: 24 }, (_, m) => day(`optional-${m + 1}`, 12, 'optional', { r: 'fixed', month: 1 + (m >> 1), day: 5 + (m % 2) * 13 }, { common_type: 'inv-common', liturgical_color: 'white' }))];

  /* -- texts of every shape -- */
  const verses = (count, { ids = false, numbers = true, stanza = 0, part = 0, flex = 0.25 } = {}) => Array.from({ length: count }, (_, v) => {
    const k = v + 1, lines = chance(flex) ? ['flex', 'mediant', 'verse'] : chance(0.1) ? ['mediant', 'line', 'verse'] : ['mediant', 'verse'];
    return lines.map((end, i) => unit(`${words(2 + int(4))}${i === lines.length - 1 ? '.' : ','}`, { ...(ids ? { id: `v${k}${'abc'[i]}` } : {}), ...(numbers ? { verse: k } : {}), ...(numbers && i === 0 ? { label: chance(0.1) ? `${k}a` : String(k) } : {}), end: i < lines.length - 1 ? end : stanza > 0 && k % stanza === 0 ? 'stanza' : part > 0 && k % part === 0 ? 'part' : end, ...(chance(0.02) ? { cross: true } : {}) }));
  }).flat();
  add({ entity_type: 'canonical_work', id: 'inv.w.dox', title: 'Chwała', work_type: 'prayer' });
  text('doxology', 'doxology', { layout: [unit('Chwała latarni i falom,', { end: 'mediant' }), unit('i wiatrowi nad portem.', { end: 'verse' }), unit('Jak była na początku, dziś i zawsze,', { end: 'mediant' }), unit('i na wieki wieków. Amen.', { end: 'verse' })] });
  text('doxology', 'doxology', { edition_id: 'inv.ed2', layout: [unit('Sława morzu,', { end: 'mediant' }), unit('sława brzegom. Amen.', { end: 'verse' })] });
  const psalm = (i) => {
    const w = add({ entity_type: 'canonical_work', id: `inv.w.ps${i}`, title: `Psalm zmyślony ${i}`, work_type: 'psalm', numbering_systems: { hebrew: i } }), count = 3 + int(9);
    const shape = i % 6, layout = verses(count, { ids: shape === 1, stanza: shape === 2 ? 2 : 0, part: shape === 3 ? 3 : 0, numbers: shape !== 4 });
    const e = text('psalm', i % 9 === 0 ? 'canticle' : 'psalm', { work_id: w.id, layout, edition_id: i % 7 === 0 ? 'inv.ed2' : 'inv.ed', ...(shape === 4 ? {} : { expected_verses: count }), ...(i % 11 === 0 ? { doxology: 'none' } : {}), ...(i % 13 === 0 ? { doxology_ref: pool.doxology[1].id } : {}), ...(shape === 4 ? { status: 'draft', complete: false } : i % 5 === 0 ? { status: 'draft' } : {}),
      ...(i % 4 === 0 ? { notes: [{ type: 'heading', text: words(3) }, { type: 'sentence', text: words(5), source: 'Ps 1, 1' }, ...(shape === 1 ? [{ type: 'rubric', text: words(2), at: 'v2a' }, { type: 'rubric', text: words(2), at: 'end' }] : [])] } : {}) });
    if (shape === 5) e.layouts = [{ id: 'inny', title: 'inna', units: layout.map((u, k) => ({ ...u, end: k === layout.length - 1 ? 'verse' : u.end === 'flex' ? 'mediant' : k % 4 === 3 ? 'stanza' : u.end })) }];
    if (shape !== 4 && count > 4) {
      const half = count >> 1, cut = (a, b, part) => add({ entity_type: 'passage_definition', id: id('part'), title: `część ${n}`, work_id: w.id, edition_id: e.edition_id, resource_id: e.id, ranges: [{ start_verse: a, end_verse: b }], ...(part === undefined ? {} : { division: 'dwie', part, order: a }), status: 'approved', ...(chance(0.2) ? { omitted_verses: [a + 1] } : {}) }, 'psalmPart');
      cut(1, half, 'I'); cut(half + 1, count, 'II'); if (i % 3 === 0) cut(2, half + 1);
    }
  };
  for (let i = 1; i <= 60; i += 1) psalm(i);
  const antiphon = (i) => {
    const pieces = [unit(`${words(2)},`, { ...(i % 3 === 0 ? { end: 'pause' } : { end: 'mediant' }) }), unit(`${words(3)},`, i % 4 === 0 ? { end: 'mediant' } : {}), unit(`${words(2)}.`)];
    text('antiphon', 'antiphon', { layout: i % 8 === 0 ? undefined : pieces, ...(i % 8 === 0 ? { text: pieces.map((p) => p.text).join(' ') } : {}), ...(i % 5 === 0 ? { layouts: [{ id: 'a2', title: 'inna', units: [{ ...pieces[0], end: 'mediant' }, { ...pieces[1], end: 'pause' }, pieces[2]] }] } : {}), ...(i % 17 === 0 ? { complete: false, status: 'incomplete' } : {}) });
  };
  for (let i = 1; i <= 90; i += 1) antiphon(i);
  const hymn = (i) => {
    const refrain = i % 3 === 0, stanza = (k, kind) => Array.from({ length: 4 }, (_, l) => unit(`${words(3)}${l === 3 ? '.' : ','}`, { ...(l === 0 ? { id: `${kind ?? 's'}${k}`, ...(kind === undefined ? { verse: k, label: String(k) } : { kind }) } : { ...(kind === undefined ? { verse: k } : { kind }) }), end: l === 3 ? 'stanza' : 'line' }));
    const layout = [...stanza(1), ...(refrain ? stanza(9, 'response') : []), ...stanza(2), ...stanza(3).map((u, l) => ({ ...u, kind: 'conclusion', ...(l === 0 ? { id: 'ending' } : {}) }))];
    text('hymn', 'hymn', { layout, ...(i % 4 === 0 ? { variants: [{ id: 'other-end', replaces: 'ending', text: `${words(3)},\n${words(3)},\n${words(2)}. Amen.`, when: { hours: ['vespers', 'compline'] } }] } : {}), ...(i % 5 === 0 ? { notes: [{ type: 'rubric', text: words(3), at: 's2' }] } : {}), ...(i % 7 === 0 ? { performance: [{ say: ['s1'], role: 'cantor' }, { say: ['s2'], role: 'all' }, { rubric: words(3) }, { say: ['s1'], role: 'all' }] } : {}) });
  };
  for (let i = 1; i <= 40; i += 1) hymn(i);
  for (let i = 1; i <= 40; i += 1) text('reading', 'reading', { text: Array.from({ length: 1 + int(4) }, () => `${words(12 + int(20))}. ${words(10)}.`).join('\n\n'), reference: `Księga Portu ${i}, 1-${3 + int(5)}`, origin: 'Z Księgi Portu', ...(i % 2 === 0 ? { notes: [{ type: 'heading', text: words(4) }, { type: 'source', text: `Port ${i}` }] } : {}), ...(i % 9 === 0 ? { status: 'draft' } : {}) });
  const answer = Array.from({ length: 6 }, () => text('answer', 'response', { text: `${words(3)}.` }));
  for (let i = 1; i <= 30; i += 1) text('responsory', 'responsory', { layout: [unit(`${words(3)},`, { id: 'r1', role: 'cantor', end: 'mediant' }), unit(`${words(3)}.`, { id: 'r2', role: 'cantor', end: 'line' }), unit(`${words(4)}.`, { id: 'v', role: 'cantor', end: 'line' }), unit('Chwała latarni.', { id: 'g', role: 'cantor', end: 'line' })],
    ...(i % 5 === 0 ? {} : { performance: [{ say: ['r1', 'r2'], role: 'cantor' }, { say: ['r1', 'r2'], role: 'all' }, { say: ['v'], role: 'cantor' }, { say: ['r2'], role: 'all' }, { say: ['g'], role: 'cantor' }, { say: ['r1', 'r2'], role: 'all' }] }) });
  for (let i = 1; i <= 16; i += 1) text('versicle', 'versicle', { layout: [unit(`${words(3)}.`, { role: 'cantor', end: 'line' }), unit(`${words(3)}.`, { role: 'all', end: 'line' })] });
  for (let i = 1; i <= 24; i += 1) {
    const asks = [1, 2, 3, 4].flatMap((k) => [unit(`${words(4)},`, { id: `p${k}`, role: 'cantor', kind: 'petition' }), unit(`${words(3)}.`, { id: `q${k}`, role: 'cantor_or_all', kind: 'petition_response', end: 'line' })]);
    text('intercessions', 'intercessions', { layout: [unit(`${words(6)}:`, { id: 'intro', role: 'cantor', kind: 'intro', end: 'line' }), ...asks], ...(i % 4 === 0 ? {} : { response_ref: answer[i % 6].id, performance: [{ say: ['intro'] }, { resource: answer[i % 6].id, role: 'all' }, ...[1, 2, 3, 4].flatMap((k) => [{ say: [`p${k}`, `q${k}`] }, { resource: answer[i % 6].id, role: 'all' }])] }) });
  }
  for (let i = 1; i <= 40; i += 1) text('prayer', 'prayer', { layout: [unit(`${words(10)}.`, { id: 'body', role: 'presider', kind: 'body' }), unit(`${words(8)}.`, { id: 'end', role: 'presider', kind: 'conclusion', end: 'line' }), unit('Amen.', { id: 'amen', role: 'all', end: 'line' })], ...(i % 3 === 0 ? {} : { intro_formula: 'Módlmy się.' }), variants: [{ id: 'short', replaces: 'end', text: 'Przez krótkie zakończenie.', when: { hours: ['terce', 'sext', 'none', 'compline'] } }] });
  for (let i = 1; i <= 8; i += 1) text('dialog', 'dialog', { layout: [unit(`${words(3)}.`, { role: 'presider', cross: true, end: 'line' }), unit(`${words(3)}.`, { role: 'all', end: 'line' }), unit(`${words(2)}.`, { role: 'all', style: i % 2 === 0 ? 'italic' : 'bold', end: 'line' })] });
  for (let i = 1; i <= 6; i += 1) text('blessing', 'blessing', { text: `${words(9)}. Amen.` });
  add({ entity_type: 'text_edition', id: 'inv.edla', title: 'Liber fictus', language: 'la', license: 'test', permitted_usage: ['private'], status: 'draft' });
  text('foreign', 'reading', { edition_id: 'inv.edla', language: 'la', text: 'Verba ficta portus.' });
  for (let i = 0; all.filter((e) => e.entity_type === 'text_resource').length < texts; i += 1) [antiphon, antiphon, psalm, hymn, antiphon][i % 5](i + 61);

  /* -- what stands where -- */
  const fits = (slot) => (slot.startsWith('psalmody') ? (chance(0.35) ? 'psalmPart' : 'psalm') : slot === 'invitatory' || slot === 'gospel_canticle' ? 'psalm' : slot.startsWith('reading') || slot === 'examination' ? 'reading' : slot.startsWith('responsory') ? 'responsory' : slot === 'marian_antiphon' || slot === 'te_deum' || slot === 'hymn' ? 'hymn' : slot === 'opening' || slot === 'conclusion' ? 'dialog' : slot === 'lords_prayer' || slot === 'blessing' ? 'blessing' : slot);
  const use = (hour, slot_name, source_layer, target_context, priority = 0) => {
    const kind = fits(slot_name), main = one(pool[kind]), psalms = kind === 'psalm' || kind === 'psalmPart', ant = psalms && chance(0.95) ? one(pool.antiphon) : undefined;
    add({ entity_type: 'liturgical_assignment', id: id('use'), title: `użycie ${n}`, slot_name, resource_ref: { id: main.id }, source_layer, priority, authority_reference: 'made up', status: chance(0.93) ? 'approved' : 'draft', target_context: { hours: [hour], ...target_context },
      ...(ant === undefined ? {} : { antiphon_ref: ant.id, ...(ant.layouts !== undefined && chance(0.6) ? { antiphon_layout: 'a2' } : {}) }),
      ...(psalms && slot_name !== 'invitatory' && chance(0.35) ? { antiphon_repeat: one(['before', 'after', 'none', 'strophes', 'around']) } : {}), ...(psalms && chance(0.1) ? { doxology: false } : {}), ...(main.layouts !== undefined && kind === 'psalm' && chance(0.7) ? { main_layout: 'inny' } : {}),
      ...(chance(0.12) && kind !== 'psalmPart' ? { alternatives: [{ id: one(pool[kind]).id, label: 'inny tekst' }].filter((a) => a.id !== main.id) } : ant !== undefined && chance(0.1) ? { alternatives: [{ antiphon_ref: one(pool.antiphon).id }].filter((a) => a.antiphon_ref !== ant.id) } : {}) });
  };
  for (const [hour, slots] of Object.entries(HOUR_PLACES)) for (const slot of slots) {
    if (slot === 'examination' && hour === 'compline') { use(hour, slot, 'ordinary', { weekdays: [5] }); continue; }
    if (slot === 'psalmody.2.optional') { use(hour, slot, 'psalter', { weekdays: [6] }); continue; }
    use(hour, slot, 'ordinary', {});
    if (['opening', 'lords_prayer', 'conclusion', 'blessing'].includes(slot)) continue;
    for (const week of [1, 2, 3, 4]) for (let weekday = 1; weekday <= 7; weekday += 1) if (chance(slot.startsWith('psalmody') ? 0.95 : 0.6)) use(hour, slot, 'psalter', { psalter_weeks: [week], weekdays: [weekday] });
    if (['terce', 'sext', 'none'].includes(hour) && slot.startsWith('psalmody')) use(hour, slot, 'psalter', { psalmody: 'complementary' });
    for (const seasons of [['advent'], ['christmas'], ['lent'], ['holy_week', 'triduum'], ['easter', 'easter_octave']]) if (chance(0.5)) use(hour, slot, 'time', { seasons, ...(chance(0.5) ? { weekdays: [1 + int(7)] } : {}) });
    use(hour, slot, 'common', { common: 'inv-common' });
    for (const observance of saints) if (chance(0.25)) use(hour, slot, 'saints', { observances: [observance] });
  }
  const entry = (action, conditions, name) => add({ entity_type: 'liturgical_rule', id: `inv.rule.${name}`, title: name, status: 'approved', applicable_calendar: 'roman', authority_reference: 'made up', priority: 5, conditions, action });
  entry({ type: 'omit', slot_name: 'hymn' }, { hours: ['none'], weekdays: [5] }, 'no-hymn');
  entry({ type: 'replace', slot_name: 'reading', resource_ref: { id: pool.reading[3].id } }, { hours: ['lauds'], seasons: ['lent'], weekdays: [3] }, 'other-reading');
  entry({ type: 'replace', slot_name: 'reading', resource_ref: { id: pool.foreign[0].id } }, { hours: ['terce'], weekdays: [2], seasons: ['advent'] }, 'foreign');
  /* the rest of a big collection: proper texts of days nobody asks for today */
  const hours = Object.keys(HOUR_PLACES);
  for (let count = all.filter((e) => e.entity_type === 'liturgical_assignment').length; count < uses; count += 1) { const hour = one(hours), slot = one(HOUR_PLACES[hour]); use(hour, slot, chance(0.5) ? 'time' : 'lectionary', { dates: [`20${40 + int(50)}-0${1 + int(9)}-1${int(10)}`] }); }
  return all.map((e) => ({ ...(e.status === 'approved' ? { source_reference: 'made up' } : {}), ...(e.omitted_verses === undefined ? {} : { authority_reference: 'made up' }), ...e })).map((e) => Object.fromEntries(Object.entries(e).filter(([k, v]) => v !== undefined && !(k === 'alternatives' && v.length === 0))));
}
