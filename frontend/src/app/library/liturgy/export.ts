/** Offline artifacts contain resolved presentation copies; canonical storage stays normalized. */
import type { LitEntity } from './schema';
import { indexOf, resolveText } from './resources';
import { inStanzas, layoutOf, modeOf, resourceLines, unitLines, type Line } from './text';
import type { Composition } from './compose';
import { exportLiturgy } from './liturgyJson';
import { t } from '../../core/i18n';
import { slotTitle } from './slotTitle';
import { headingOf } from './show/source';
import type { ShowDoc, ShowLine, ShowSeg, ShowStep } from './show/steps';
const escape = (text: unknown): string => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Die liturgische Ansicht als HTML: Zeilen mit * † /, Versnummern, K./W., Kreuz; Hinweise eigens. */
const segHtml = (s: ShowSeg) => `${s.cross ? '✠ ' : ''}<span${s.style ? ` class="${s.style}"` : ''}>${escape(s.text)}</span>${s.mark ? `&nbsp;<span class="mark">${escape(s.mark)}</span>` : ''}`;
const linesHtml = (lines: readonly Line[]) => `<div class="lines${lines.some(l => l.role !== undefined) ? ' roles' : ''}">${lines.map(l => l.kind !== 'text'
  ? `<p class="${l.kind}">${escape(l.segs.map(s => s.text).join(' '))}</p>`
  : `<p class="line${l.gap === 'stanza' ? ' stanza' : l.gap === 'line' ? ' verse' : ''}${l.second ? ' second' : ''}">${l.role === undefined ? '' : `<b>${escape(t(`liturgy.roles.${l.role}`))}</b> `}<span class="words">${l.verse === undefined ? '' : `<sup>${escape(l.verse)}</sup> `}${l.segs.map(segHtml).join(' ')}</span></p>`).join('\n')}</div>`;
const page = (title: string, body: string, size: 'A4' | 'A5') => `<!doctype html><html lang="${escape(t('liturgy.htmlLang'))}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:"><title>${escape(title)}</title><style>@page{size:${size};margin:16mm}body{max-width:48rem;margin:2rem auto;padding:0 1rem;font:18px/1.65 Georgia,serif;color:#222}h1,h2,h3{line-height:1.25;break-after:avoid}h1{font-size:1.8rem}h2{font-size:1.4rem}p{margin:.65em 0;white-space:normal}sup{font-size:.7em;color:#666}.rubric,.status{color:#97412e}.response,.bold{font-weight:bold}.italic{font-style:italic}.line{margin:.15em 0;break-inside:avoid}.words{display:block;min-width:0;padding-left:1em;text-indent:-1em}.line.second .words{padding-left:3em}.line.verse{margin-top:.3em}.lines{flex:1;min-width:0}.roles{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:.6em}.roles>p{grid-column:1/-1}.roles>.line{display:grid;grid-template-columns:5em minmax(0,1fr);grid-template-columns:subgrid;align-items:baseline}.roles>.line>.words{grid-column:2}.line.stanza{margin-top:1.4em}.mark{color:#97412e}.heading,.subtitle,.part{font-weight:bold}.sentence{font-style:italic}.antiphon,.antiphon_repeat{margin:.8em 0;display:flex;gap:.4em;align-items:baseline}.meta{font:13px/1.5 system-ui;overflow-wrap:anywhere;color:#555}pre{white-space:pre-wrap;font:12px/1.5 monospace;overflow-wrap:anywhere}article{margin:2rem 0}a{color:inherit}details{margin:1rem 0}.song{margin:2.2rem 0}.song h2{break-after:avoid;margin:0 0 .5rem}.stanza{margin:.9em 0;break-inside:avoid;page-break-inside:avoid}.stanza.long{break-inside:auto;page-break-inside:auto}.refrain{font-style:italic}.contents ol{list-style:none;padding:0}@media print{.controls{display:none}.contents{break-after:page}article{break-before:page}article:first-of-type{break-before:auto}p{orphans:3;widows:3}}</style><body><div class="controls"><button onclick="window.print()">${escape(t('liturgy.printPdf'))}</button></div><h1>${escape(title)}</h1>${body}</body></html>`;
export function printDocument(compositions: readonly Composition[], size: 'A4' | 'A5'): string {
  return page(t('liturgy.name'), compositions.map(c => `<article><h2>${escape(c.requestedDate)} · ${escape(t(`liturgy.hours.${c.hour}`))}</h2><h3>${escape(c.day.selected.title)}</h3>${c.complete ? '' : `<p class="status">${escape(t('liturgy.incomplete'))}</p>`}${c.slots.map(s => s.status === 'omitted' || !s.required && s.status === 'missing' ? '' : `<section><h3>${escape(slotTitle(s.label))}</h3>${s.status === 'ready' ? '' : `<p class="status">${escape(t(`liturgy.status.${s.status}`))}</p>`}${s.parts.map(p => `<div class="${p.kind}">${p.kind.startsWith('antiphon') ? `<b>${escape(t('liturgy.view.ant'))}</b> ` : ''}${linesHtml(p.lines)}</div>`).join('')}<p class="meta">${escape([s.resourceId, s.editionId, s.assignmentId, s.ruleId, s.authority].filter(Boolean).join(' · '))}</p></section>`).join('')}</article>`).join(''), size);
}
/** 2026-12-27 — a booklet of a selection (a songbook, an evening): a list of its songs by number, then each one after the other; a stanza is never cut in two. */
export function printBooklet(doc: ShowDoc, size: 'A4' | 'A5'): string {
  const head = (p: ShowDoc['parts'][number]) => `${p.number === undefined ? '' : `<b>${escape(p.number)}</b> `}${escape(headingOf(p, t))}`;
  const step = (s: ShowStep) => {
    const label = s.refrain ? s.label ?? t('liturgy.show.refrain') : s.antiphon ? t('liturgy.view.ant') : s.label;
    const rows: ShowLine[][] = [];
    for (const l of s.lines) if (l.flow && rows.length > 0) rows[rows.length - 1].push(l); else rows.push([l]);
    return `<div class="stanza${s.refrain ? ' refrain' : ''}${s.lines.some(l => l.flow) ? ' long' : ''}">${(s.notes ?? []).map(n => `<p class="heading">${escape(n)}</p>`).join('')}${rows.map((row, i) => `<p class="line${row[0].second ? ' second' : ''}"><span class="words">${i === 0 && label !== undefined ? `<b>${escape(label)}</b> ` : ''}${row[0].role === undefined ? '' : `<b>${escape(t(`liturgy.roles.${row[0].role}`))}</b> `}${row.map(l => l.segs.map(segHtml).join(' ')).join(' ')}</span></p>`).join('')}</div>`;
  };
  return page(doc.title, `${doc.parts.length > 1 ? `<nav class="contents"><ol>${doc.parts.map((p, i) => `<li><a href="#p${i}">${head(p)}</a></li>`).join('')}</ol></nav>` : ''}${doc.parts.map((p, i) => `<section class="song" id="p${i}"><h2>${head(p)}</h2>${p.steps.map(step).join('')}</section>`).join('')}`, size);
}
export function offlineDocument(title: string, entities: readonly LitEntity[]): string {
  const index = indexOf(entities);
  return page(title, `<p>${escape(t('liturgy.offlineHint'))}</p><nav><ul>${entities.map(e => `<li><a href="#${escape(e.id)}">${escape(e.title)}</a></li>`).join('')}</ul></nav>${entities.map(e => `<article id="${escape(e.id)}"><h2>${escape(e.title)}</h2><p class="meta">${escape(e.id)} · ${escape(t(`liturgy.types.${e.entity_type}`))} · ${escape(e.status)}</p>${(() => { const r = resolveText(e.id, index); return r === null ? '' : linesHtml(r.passage === undefined ? resourceLines(r.resource) : unitLines(r.resource.text, r.units, modeOf(r.resource.resource_type), inStanzas(layoutOf(r.resource)) ? { choir: 'none' } : {})); })()}<details><summary>${escape(t('liturgy.metadata'))}</summary><pre>${escape(JSON.stringify(e, null, 2))}</pre></details></article>`).join('')}<details><summary>JSON</summary><pre>${escape(JSON.stringify(exportLiturgy(title, entities), null, 2))}</pre></details>`, 'A4');
}
export function download(name: string, body: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([body], { type })), link = document.createElement('a');
  link.href = url; link.download = name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function openPrint(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })), link = document.createElement('a');
  link.href = url; link.target = '_blank'; link.rel = 'noopener'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
