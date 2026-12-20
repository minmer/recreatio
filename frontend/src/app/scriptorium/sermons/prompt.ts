/**
 * DAS POLECENIE ZU EINEM KAZANIE (2026-12-20) — für den eigenen Chat des Autors (die KI bleibt draussen): das Transkript (oder das
 * Nagranie daneben) wird Konspekt, Berichtigungen mit Zeit, Materialien, Paralleles, Tags, die Stelle in einer Struktur — und,
 * wo nichts vorbereitet war, ein Plan. Zurück kommt ein gewöhnlicher Import des Skryptorium; alles Neue ist ein Vorschlag, bis
 * der Autor es prüft (`proposals.ts`).
 *
 * Damit die KI nichts erfindet, steht hier, was es schon gibt: Themen, Strukturen mit freien Plätzen, andere Kazania zur
 * selben Stelle der Schrift.
 */

import { t } from '../../core/i18n';
import { AUDIENCES, CORRECTION_KINDS, PARALLEL_KINDS, SERMON_KINDS, str, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { fieldLines, planLines, planOf } from '../sermon';
import type { WorkModel } from '../work/workModel';
import { litDayName } from './litDay';
import { sameReading, variantName, type Sermon } from './sermonModel';
import { slotsOf } from './structure';

const codes = (list: readonly { readonly value: string; readonly label: string }[]): string => list.map((o) => `"${o.value}" (${o.label})`).join(', ');
const titleOf = (data: LibEntry['data']): string => str(data, 'title').trim() || t('common.untitled');

/** Die Plätze einer Struktur, jeder mit der Kennung seines Knotens — freie zuerst. */
export function slotLines(model: WorkModel, look: Lookup): string {
  const head = `- ${titleOf(model.project.data)} (project ${model.project.id})`;
  const rows = slotsOf(model).map((s) => {
    const path = s.path.map((n, i) => {
      const order = i === 0 ? `${model.levels[0]?.name || t('sermons.page.part')} ${model.roots.indexOf(n) + 1}` : '';
      return [order, n.variant !== '' ? variantName({ model, node: n }) : n.title].filter((x) => x !== '').join(': ');
    }).join(' › ');
    const held = s.node.text === null ? undefined : look.get(s.node.text);
    return `  - ${path} — node ${s.node.id}${held === undefined ? ` — ${t('sermons.prompt.free')}` : ` — ${t('sermons.prompt.taken', { title: titleOf(held.data) })}`}`;
  });
  return [head, ...rows].join('\n');
}

export interface PromptContext {
  readonly sermons: readonly Sermon[];
  readonly structures: readonly WorkModel[];
  readonly topics: readonly string[];
  readonly look: Lookup;
}

export function sermonPrompt(sermon: Sermon, delivery: LibEntry | null, ctx: PromptContext): string {
  const d = sermon.text.data;
  const said = delivery?.data ?? {};
  const plan = planOf(d);
  const transcript = str(said, 'transcript').trim();
  const free = ctx.structures.slice(0, 12);
  const near = sameReading(sermon, ctx.sermons).slice(0, 12);
  const example = {
    format: 'recreatio/scriptorium', version: 1,
    entries: [
      { id: sermon.id, kind: 'text', data: {
        konspekt: t('sermons.prompt.example.konspekt'), kinds: ['sunday'], audience: ['adults'], topics: [t('sermons.prompt.example.topic')], readings: 'J 6,24-35', // i18n-ignore
        materials: [{ kind: 'link', label: t('sermons.prompt.example.material'), url: 'https://…' }], parallels: [{ ref: near[0]?.id ?? '<id>', relation: 'reading' }],
        ...(plan.length === 0 ? { plan: [{ text: t('sermons.prompt.example.point'), depth: 0 }] } : {})
      } },
      ...(delivery === null ? [] : [{ id: delivery.id, kind: 'delivery', data: {
        summary: t('sermons.prompt.example.summary'), ...(transcript === '' ? { transcript: t('sermons.prompt.example.transcript') } : {}),
        corrections: [{ at: '6:12', quote: t('sermons.prompt.example.quote'), was: t('sermons.prompt.example.was'), right: t('sermons.prompt.example.right'), kind: 'error' }],
        ...(plan.length === 0 ? {} : { coverage: [{ point: plan[0]!.id, state: 'said', at: '0:40' }] })
      } }]),
      ...(free.length === 0 || sermon.places.length > 0 ? [] : [{ id: '<node>', kind: 'node', data: { text: sermon.id } }])
    ]
  };
  const about = [
    `${t('common.title')}: ${titleOf(d)}`,
    ...[str(said, 'date') || str(d, 'date'), str(said, 'occasion'), str(said, 'place')].filter((x) => x !== ''),
    ...(sermon.litDay === '' ? [] : [`${litDayName(sermon.litDay, sermon.litTitle)}${sermon.litCycle === '' ? '' : ` (${sermon.litCycle})`}`]),
    ...(sermon.readings === '' ? [] : [sermon.readings])
  ].join(' · ');
  const blocks = [
    t('sermons.prompt.intro', { about }),
    t('sermons.prompt.tasks', { kinds: codes(SERMON_KINDS), audiences: codes(AUDIENCES), corrections: codes(CORRECTION_KINDS), relations: codes(PARALLEL_KINDS) }),
    ...(plan.length === 0 ? [t('sermons.prompt.noPlan')] : [`${t('sermons.prompt.hasPlan')}\n${planLines(plan, ctx.look)}`]),
    ...(ctx.topics.length === 0 ? [] : [t('sermons.prompt.topics', { topics: ctx.topics.slice(0, 80).join(', ') })]),
    ...(sermon.places.length > 0 || free.length === 0 ? [] : [`${t('sermons.prompt.structures')}\n${free.map((m) => slotLines(m, ctx.look)).join('\n')}`]),
    ...(near.length === 0 ? [] : [`${t('sermons.prompt.near')}\n${near.map((s) => `- ${s.title || t('common.untitled')}${s.date === '' ? '' : ` (${s.date})`} — ${s.id}`).join('\n')}`]),
    `${t('sermons.prompt.shape')}\n${JSON.stringify(example, null, 2)}`,
    `${t('sermons.prompt.fields')}\n"text":\n${fieldLines('text', ['konspekt', 'kinds', 'audience', 'topics', 'readings', 'litDay', 'litCycle', 'materials', 'parallels', ...(plan.length === 0 ? ['plan'] : [])])}\n"delivery":\n${fieldLines('delivery', ['summary', 'corrections', ...(plan.length === 0 ? [] : ['coverage', 'added']), ...(transcript === '' ? ['transcript'] : [])])}`,
    transcript === '' ? t('sermons.prompt.noTranscript') : `${t('sermons.prompt.transcript')}\n\n${transcript}`
  ];
  return blocks.join('\n\n');
}
