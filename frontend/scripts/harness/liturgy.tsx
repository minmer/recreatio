/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-27 — THE HARNESS PAGE of `app-liturgy-page-check.mjs`: an invented hour (psalm with a doxology, an antiphon with pauses, intercessions with
 * three kinds of speakers) as the Liturgia page shows it, as it is printed and as the offline file has it. Query: view=page|print|offline · lang · dark=1.
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { setAppLang } from '../../src/app/core/i18n';
import { CompositionView, ResourceText } from '../../src/app/library/liturgy/LiturgyHome';
import { composeOffice } from '../../src/app/library/liturgy/compose';
import { effectiveEntities } from '../../src/app/library/liturgy/defaults';
import { offlineDocument, printDocument } from '../../src/app/library/liturgy/export';
import { planLiturgyImport } from '../../src/app/library/liturgy/liturgyJson';
import { DEFAULT_CONTEXT, type TextResource } from '../../src/app/library/liturgy/schema';

const q = new URLSearchParams(location.search);
setAppLang((q.get('lang') ?? 'pl') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';

const text = (id: string, resource_type: string, layout: unknown[], more = {}) => ({ entity_type: 'text_resource', id, title: id, resource_type, edition_id: 'ed', language: 'pl-PL', complete: true, layout, ...more });
const put = (slot: string, id: string, more = {}) => ({ entity_type: 'liturgical_assignment', id: `a.${slot}`, title: slot, slot_name: slot, resource_ref: { id }, source_layer: 'ordinary', authority_reference: 'made up', target_context: { hours: ['lauds'] }, ...more });
const waves = ['Morze podnosi swój głos,|a port otwiera ramiona.', 'Rybacy wracają przed świtem, z sieciami pełnymi światła i z pieśnią, której uczyli ich ojcowie,|a dzieci biegną im naprzeciw po mokrym piasku i wołają każdego po imieniu.', 'Latarnia nie pyta, kto płynie;|świeci każdemu.', 'Wiatr ucichł nad zatoką,|noc odchodzi.'];
const doc = { format: 'recreatio/liturgy', version: 2, entities: [
  { entity_type: 'text_edition', id: 'ed', title: 'Made up', language: 'pl-PL', license: 'test', permitted_usage: ['private', 'print', 'share'] },
  { entity_type: 'canonical_work', id: 'w', title: 'Psalm portu', work_type: 'psalm' },
  text('ant', 'antiphon', [{ text: 'Latarnia świeci,', end: 'pause' }, { text: 'port jeszcze śpi,', end: 'mediant' }, { text: 'a łodzie czekają na wiatr.' }]),
  text('ps', 'psalm', waves.flatMap((w, i) => { const [a, b] = w.split('|'); return [{ text: a, verse: i + 1, label: String(i + 1), end: 'mediant' }, { text: b, verse: i + 1, end: 'verse' }]; }), { work_id: 'w', doxology_ref: 'dox', expected_verses: 4 }),
  text('dox', 'doxology', [{ text: 'Chwała przykładowa morzu', end: 'mediant' }, { text: 'i niebu nad nim.', end: 'verse' }, { text: 'Jak było na początku, teraz', end: 'mediant' }, { text: 'i po wszystkie dni. Amen.', end: 'verse' }]),
  text('call', 'response', [{ text: 'Usłysz nas, wietrze.' }]),
  text('preces', 'intercessions', [
    { text: 'Prośmy o dobry wiatr dla wszystkich, którzy dziś wypływają na morze, i wołajmy:', role: 'cantor', kind: 'intro', end: 'line', id: 'i' },
    { text: 'Strzeż naszych łodzi,', role: 'cantor', kind: 'petition', id: 'p1' }, { text: 'niech wszystkie, także te najmniejsze, wrócą przed nocą do portu.', role: 'cantor_or_all', kind: 'petition_response', end: 'line', id: 'q1' },
    { text: 'Daj światło latarni,', role: 'cantor', kind: 'petition', id: 'p2' }, { text: 'niech nikt nie zostanie w ciemności.', role: 'cantor_or_all', kind: 'petition_response', end: 'line', id: 'q2' }],
  { response_ref: 'call', performance: [{ say: ['i'] }, { resource: 'call', role: 'all' }, { say: ['p1'] }, { say: ['q1'] }, { resource: 'call', role: 'all' }, { say: ['p2'] }, { say: ['q2'] }, { resource: 'call', role: 'all' }] }),
  put('psalmody.1', 'ps', { antiphon_ref: 'ant' }), put('psalmody.2', 'ps', { antiphon_ref: 'ant', antiphon_repeat: 'after' }), put('intercessions', 'preces')
] };
const plan = planLiturgyImport(doc, effectiveEntities([]), []);
if (plan.problems.length > 0) console.error(JSON.stringify(plan.problems));
const own = plan.create;
const all = effectiveEntities(own);
const hour = composeOffice('2026-11-16', 'lauds', DEFAULT_CONTEXT, all);
const view = q.get('view') ?? 'page';
if (view === 'page') {
  createRoot(document.getElementById('root')!).render(
    <main className="wk-main" id="ready">
      <CompositionView composition={{ ...hour, slots: hour.slots.filter((s) => s.parts.length > 0) }} libraryId="x" details={false} view="liturgical" />
      <ResourceText resource={own.find((e) => e.id === 'ps') as TextResource} entities={all} />
    </main>
  );
} else {
  const html = view === 'print' ? printDocument([{ ...hour, slots: hour.slots.filter((s) => s.parts.length > 0) }], 'A5') : offlineDocument('Offline', own);
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.head.querySelectorAll('style, link').forEach((x) => x.remove());
  document.head.append(...page.head.querySelectorAll('style'));
  document.body.replaceChildren(...page.body.childNodes);
  document.body.id = 'ready';
}
