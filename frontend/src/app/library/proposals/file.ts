/** PROPOSALS — THE LIST AS A FILE, to go through it with somebody or with an AI outside. It is made on this device and goes nowhere by itself. */
import { t } from '../../core/i18n';
import { onlyAnswers, type Marks } from './marks';
import type { Proposal, Shelf } from './model';
import type { Found } from './run';
import { PARTS, saysOf, titleOf, wayWords } from './words';

const FORMAT = 'recreatio/proposals';

export interface FileFrom { readonly found: readonly Found[]; readonly marks: Marks; readonly nameOf: (library: string) => string; readonly leads: (library: string) => boolean; readonly closed: Shelf['closed']; readonly made: Date }

export function asJson({ found, marks, nameOf, leads, closed, made }: FileFrom): string {
  return JSON.stringify({
    format: FORMAT, version: 1, about: t('proposals.file.forAi'), made: made.toISOString(), ...(closed.length === 0 ? {} : { notLookedAt: closed }),
    groups: found.map((f) => ({
      group: f.group, title: t(`proposals.group.${f.group}.title`), says: t(`proposals.group.${f.group}.says`), complete: f.whole,
      ideas: f.list.map((p) => ({
        id: p.id, kind: p.kind, title: titleOf(p), says: saysOf(p), certain: p.sure, answer: marks[p.id] ?? '',
        entries: p.members.map((m) => ({ id: m.id, kind: m.kind, title: m.title, collection: nameOf(m.library), ...(leads(m.library) ? {} : { mine: false }), ...(m.place === undefined ? {} : { place: m.place }), ...(m.words === undefined ? {} : { begins: m.words }), ...(m.count === undefined ? {} : { count: m.count }) })),
        ways: p.ways.map((w) => wayWords(w, p))
      }))
    }))
  }, null, 1);
}

/** The ways are said once for each kind: with thousands of ideas they would hide everything else. */
export function asText({ found, marks, nameOf, leads, closed, made }: FileFrom): string {
  const out: string[] = [t('proposals.title'), made.toISOString().slice(0, 10), '', t('proposals.lead')];
  if (closed.length > 0) out.push('', t('proposals.closed', { names: closed.join(', ') }));
  for (const f of found) {
    const title = t(`proposals.group.${f.group}.title`), said = new Set<Proposal['kind']>();
    out.push('', '', title.toUpperCase(), t(`proposals.group.${f.group}.says`));
    if (!f.whole) out.push(t('proposals.partly'));
    if (f.list.length === 0) out.push(t('proposals.nothing'));
    for (const [i, p] of f.list.entries()) {
      const mark = marks[p.id];
      out.push('', `${i + 1}. ${titleOf(p)}${p.sure ? '' : ` (${t('proposals.guess')})`}${mark === undefined ? '' : ` [${t(`proposals.answer.${mark}`)}]`}`);
      if (saysOf(p) !== '') out.push(`   ${saysOf(p)}`);
      for (const m of p.members) out.push(`   - ${[m.title, m.place, m.words === undefined ? '' : `“${m.words}”`, nameOf(m.library), m.count === undefined ? '' : String(m.count), leads(m.library) ? '' : t('proposals.theirs')].filter(Boolean).join(' · ')}`); // i18n-ignore
      if (said.has(p.kind)) continue;
      said.add(p.kind);
      for (const w of p.ways) { const x = wayWords(w, p); out.push(`   > ${x.name}`, ...PARTS.map((part) => `     ${t(`proposals.part.${part}`)}: ${x[part]}`)); }
    }
  }
  return `${out.join('\n')}\n`;
}

/** The answers of such a file, for this device; `null`: it is another file. Whatever else somebody changed in it is not looked at. */
export function answersIn(text: string): Marks | null {
  try {
    const doc = JSON.parse(text) as { format?: unknown; groups?: { ideas?: { id?: unknown; answer?: unknown }[] }[] } | null;
    if (doc?.format !== FORMAT || !Array.isArray(doc.groups)) return null;
    return onlyAnswers(Object.fromEntries(doc.groups.flatMap((g) => (Array.isArray(g?.ideas) ? g.ideas : []).map((p) => [String(p?.id), p?.answer]))));
  } catch { return null; }
}
