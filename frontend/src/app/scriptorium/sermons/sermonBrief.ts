/**
 * DIE KAZANIA EINES SKRYPTORIUM FÜR DIE KI (2026-12-20, MCP `get_sermons`) — was sie wissen muss, bevor sie etwas vorschlägt: die
 * Strukturen mit ihrem Gemeinsamen und den Plätzen (frei oder besetzt), jedes Kazanie mit Tags, Tag, Czytania und dem, was ihm
 * fehlt, die schon gebrauchten Worte — und in einem öffentlichen Skryptorium, was daraus veröffentlicht ist. Mit derselben
 * Rechnung wie die App; der Dienst liest nur.
 */

import { ids, itemsOf, PUBLICATION_KIND, str, type LibEntry } from '../../library/libraryKinds';
import type { WorkModel } from '../work/workModel';
import { litDayName } from './litDay';
import { uncheckedOf } from './proposals';
import { missingIn } from './publish';
import { correctionsOf, hasRecording, positionOf, sermonsIn, sharedAt, structuresOf, variantName, type DayOf, type Place, type SermonLook, type SharedPart } from './sermonModel';
import { slotsOf } from './structure';

type Json = Record<string, unknown>;
/** Nur, was etwas sagt — eine leere Angabe kostet die KI nur Platz. */
const said = (o: Json): Json => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null && v !== 0 && v !== false && !(Array.isArray(v) && v.length === 0)));

export interface SermonBrief {
  readonly sermons: readonly Json[];
  readonly structures: readonly Json[];
  readonly vocabulary: { readonly kinds: readonly Json[]; readonly audience: readonly Json[]; readonly topics: readonly Json[] };
  readonly published: readonly { readonly of: string; readonly source: string; readonly title: string; readonly at: string }[];
}

const counted = (lists: readonly (readonly string[])[]): Json[] => {
  const out = new Map<string, { word: string; count: number }>();
  for (const word of lists.flat()) { const at = word.toLowerCase(); const was = out.get(at); if (was === undefined) out.set(at, { word, count: 1 }); else was.count += 1; }
  return [...out.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).map((x) => ({ ...x }));
};

const sharedDoc = (s: SharedPart): Json => said({ id: s.id, at: s.kind, title: s.title, intro: s.intro, konspekt: s.konspekt, readings: s.readings, terms: s.terms.map((x) => ({ ...x })), materials: s.materials.map((m) => str(m, 'label') || str(m, 'url')) });

/** Jeder Ort einer Struktur, an dem Gemeinsames steht — das Ganze zuerst, jeder einmal. */
function sharedIn(m: WorkModel, look: SermonLook): SharedPart[] {
  return [...sharedAt({ model: m, path: [] }, look), ...[...m.nodes.values()].flatMap((node) => sharedAt({ model: m, path: [node] }, look).filter((s) => s.kind === 'node'))];
}

/** `look`: die Einträge dieses Skryptorium (mit `updatedAt`, wo der Dienst es kennt). `null`: hier gibt es keine Kazania. */
export function sermonBrief(look: SermonLook, dayOf: DayOf, nameOf: (id: string) => string | null): SermonBrief | null {
  const sermons = sermonsIn(look, dayOf);
  const published = look.all().filter((e) => e.kind === PUBLICATION_KIND).map((e) => ({ of: str(e.data, 'of'), source: str(e.data, 'source'), title: str(e.data, 'title'), at: str(e.data, 'publishedAt') }));
  const structures = structuresOf(look);
  if (sermons.length === 0 && structures.length === 0 && published.length === 0) return null;

  const updated = (e: LibEntry): string => { const at = (e as { updatedAt?: unknown }).updatedAt; return typeof at === 'string' ? at : ''; };
  const where = (p: Place): Json => {
    const at = positionOf(p, look);
    return said({ project: p.model.project.id, structure: str(p.model.project.data, 'title'), node: p.node.id, position: at === null ? '' : `${at.level === '' ? '' : `${at.level} `}${at.index}/${at.count}`, variant: p.node.variant === '' ? '' : variantName(p) });
  };
  const pending = (e: LibEntry): string[] => { const u = uncheckedOf(e.kind, e.data); return [...u.fields, ...u.items.map((i) => `${i.list}:${i.id}`)]; };
  return {
    sermons: sermons.map((s) => said({
      id: s.id, key: s.text.key, title: s.title, date: s.date, occasion: s.occasion, place: s.where, kinds: s.kinds, audience: s.audience, topics: s.topics,
      about: ids(s.text.data, 'about').flatMap((id) => { const name = nameOf(id); return name === null ? [] : [{ id, name }]; }),
      litDay: s.litDay, litDayName: s.litDay === '' ? '' : litDayName(s.litDay, s.litTitle), litCycle: s.litCycle, readings: s.readings,
      in: s.places.map(where), konspekt: str(s.text.data, 'konspekt') !== '', prepared: itemsOf(s.text.data, 'plan').length > 0 || str(s.text.data, 'body') !== '',
      materials: itemsOf(s.text.data, 'materials').length, parallels: itemsOf(s.text.data, 'parallels').flatMap((p) => ids(p, 'ref')),
      deliveries: s.deliveries.map((d) => said({
        id: d.id, date: str(d.data, 'date'), occasion: str(d.data, 'occasion'), recording: hasRecording(d), transcriptWords: str(d.data, 'transcript').split(/\s+/).filter(Boolean).length,
        corrections: correctionsOf(d.data).length, unchecked: pending(d)
      })),
      unchecked: pending(s.text), missing: missingIn(s, look),
      updatedAt: [s.text, ...s.deliveries].map(updated).sort().pop()
    })),
    structures: structures.map((m) => said({
      id: m.project.id, key: m.project.key, title: str(m.project.data, 'title'), type: str(m.project.data, 'projectType'), updatedAt: updated(m.project),
      audiences: m.dimensions.flatMap((d) => d.values.map((v) => ({ dimension: d.key, value: v.key, name: v.name }))),
      /* Das Gemeinsame einmal je Ort — genau so, wie es gespeichert ist. */
      shared: sharedIn(m, look).map(sharedDoc),
      places: slotsOf(m).map((slot) => said({ ...where(slot), project: undefined, structure: undefined, path: slot.path.map((n) => n.title).filter((x) => x !== ''), sermon: slot.node.text ?? '', free: slot.node.text === null }))
    })),
    vocabulary: { kinds: counted(sermons.map((s) => s.kinds)), audience: counted(sermons.map((s) => s.audience)), topics: counted(sermons.map((s) => s.topics)).slice(0, 300) },
    published
  };
}
