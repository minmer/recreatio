/**
 * DIE KAZANIA EINES SKRYPTORIUM FÜR DIE KI (2026-12-20, MCP `get_sermons`) — was sie wissen muss, bevor sie etwas vorschlägt: die
 * Strukturen mit ihrem Gemeinsamen und den Plätzen (frei oder besetzt), jedes Kazanie mit Tags, Tag, Czytania und dem, was ihm
 * fehlt, die schon gebrauchten Worte — und in einem öffentlichen Skryptorium, was daraus veröffentlicht ist. Mit derselben
 * Rechnung wie die App; der Dienst liest nur.
 *
 * 2026-12-23 — THE WHOLE ARCHIVE (MCP `get_writings`, `get_block_usage`): every writing of any kind (place or the station derived
 * from its date, origin, fiction, lang, strands, picture, companions, counts), every project with its strands, the places of
 * service, and each building block with its uses (per sermon: include point, skip, order; per delivery: each block point said /
 * short / skipped with its stretch in seconds) and repeat hints. Bounded by `BRIEF_LIMITS`; notes to improve only as a count.
 */

import { ids, itemsOf, PUBLICATION_KIND, str, tagsOf, type LibEntry } from '../../library/libraryKinds';
import { coverageOf, planOf } from '../sermon';
import { readWork, type WorkModel } from '../work/workModel';
import { flatPlan, isBlock } from './blocks';
import { notesOf } from './boardData';
import { companionsOf } from './companions';
import { litDayName } from './litDay';
import { pictureOfText, readPicture, type Picture, type PictureAt } from './picture';
import { uncheckedOf } from './proposals';
import { missingIn } from './publish';
import { correctionsOf, hasRecording, isSermon, placesOf, positionOf, sermonDeliveries, sermonOf, sermonsIn, sharedAt, stepOf, structuresOf, variantName, type DayOf, type Place, type SermonLook, type SharedPart } from './sermonModel';
import { stationName, stationOverlaps, stationsIn, whereOf, type Station } from './stations';
import { strandKeysIn, strandsOf } from './strands';
import { stretchesOf } from './stretch';
import { slotsOf } from './structure';
import { fictionOf, langOf, originOf } from './textFacts';

type Json = Record<string, unknown>;
/** Nur, was etwas sagt — eine leere Angabe kostet die KI nur Platz. */
const said = (o: Json): Json => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null && v !== 0 && v !== false && !(Array.isArray(v) && v.length === 0)));

export interface SermonBrief {
  readonly sermons: readonly Json[];
  readonly structures: readonly Json[];
  readonly vocabulary: { readonly kinds: readonly Json[]; readonly audience: readonly Json[]; readonly topics: readonly Json[] };
  readonly published: readonly { readonly of: string; readonly source: string; readonly title: string; readonly at: string }[];
  /** 2026-12-23 (MCP `get_writings`) — EVERY text of the Scriptorium except building blocks: sermons, articles, devotions, booklet days … */
  readonly writings?: readonly Json[];
  /** Every project (structure, booklet, work) with its strands and picture — what `writings[].in` and `strand` filters name. */
  readonly projects?: readonly Json[];
  /** Places of service, the earliest first; `overlaps`: pairs whose times overlap. */
  readonly stations?: readonly Json[];
  readonly stationOverlaps?: readonly (readonly [string, string])[];
  /** 2026-12-23 (MCP `get_block_usage`) — building blocks with every sermon that includes them and what each delivery said. */
  readonly blocks?: readonly Json[];
}

/* -- 2026-12-23: the whole archive (writings, projects, stations, blocks) ---------------------------------------------------- */

/** Bounds of the archive part: the snapshot stays small whatever the archive holds (texts are read in full with get_entry). */
export const BRIEF_LIMITS = { writings: 3000, summary: 300, source: 300, point: 160, blocks: 500, uses: 200, deliveries: 20, repeats: 30, companions: 12, projects: 500 } as const;

/** Like `said`, but a 0 (a stretch from the first second) stays. */
const kept = (o: Json): Json => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
const cut = (s: string, n: number): string => { const v = s.trim(); return v.length <= n ? v : `${v.slice(0, n - 1).trimEnd()}…`; };
const wordsOf = (s: string): number => s.split(/\s+/).filter(Boolean).length;
/** A picture in one line for the AI: where it hangs, and whether its file is still only a package path. */
const pictureDoc = (p: Picture | null): Json | undefined => (p === null ? undefined : said({ file: p.file !== null, package: p.file === null ? p.package : '', alt: p.alt, accent: p.accent }));
const pictureAtDoc = (p: PictureAt | null): Json | undefined => (p === null ? undefined : said({ level: p.level, of: p.owner, file: p.picture.file !== null, package: p.picture.file === null ? p.picture.package : '', alt: p.picture.alt }));
const stationRef = (s: Station | null): Json | undefined => (s === null ? undefined : { id: s.id, name: stationName(s), role: s.role || undefined });
/** The project a place stands in: id, title, node, position („Dzień 3/20"). */
const placeDoc = (p: Place, look: SermonLook): Json => {
  const at = positionOf(p, look);
  return said({ project: p.model.project.id, structure: str(p.model.project.data, 'title'), node: p.node.id, nodeTitle: p.node.title, position: at === null ? '' : `${at.level === '' ? '' : `${at.level} `}${at.index}/${at.count}` });
};

/** Every writing (text that is not a block) with the facts the archive shows: place or station, origin, fiction, lang, strands, picture. */
function writingsOf(look: SermonLook, stations: readonly Station[], updated: (e: LibEntry) => string): Json[] {
  const texts = look.all().filter((e) => e.kind === 'text' && !isBlock(e)).slice(0, BRIEF_LIMITS.writings);
  return texts.map((text) => {
    const d = text.data;
    const places = placesOf(text.id, look);
    const deliveries = sermonDeliveries(text, look);
    const first = deliveries[0]?.data ?? {};
    const own = look.get(str(d, 'project'));
    const project = own !== undefined && own.kind === 'project' ? own : undefined;
    const structureLang = places.map((p) => str(look.get(p.model.project.id)?.data ?? p.model.project.data, 'lang')).find((l) => l !== '') ?? (project === undefined ? '' : str(project.data, 'lang'));
    const where = whereOf(d, stations, { place: str(first, 'place'), date: str(first, 'date') || str(d, 'date') });
    const origin = originOf(d);
    const fiction = fictionOf(d);
    const type = look.get(str(d, 'textType'));
    const notes = notesOf(d);
    return said({
      id: text.id, key: text.key, title: str(d, 'title').trim(), kinds: tagsOf(d, 'kinds'), textType: type === undefined ? '' : str(type.data, 'name').trim() || type.key || type.id,
      sermon: isSermon(text, look), date: str(d, 'date') || str(first, 'date'),
      place: where.place, placeDerived: where.derived, station: stationRef(where.station),
      origin: origin === 'own' ? '' : origin, source: origin === 'own' ? '' : cut(str(d, 'source'), BRIEF_LIMITS.source),
      fiction: fiction?.kind, fictionNote: fiction?.note, lang: langOf(d, structureLang),
      project: project === undefined ? undefined : { id: project.id, title: str(project.data, 'title') },
      in: places.map((p) => placeDoc(p, look)),
      strands: strandKeysIn(str(d, 'body')), picture: pictureAtDoc(pictureOfText(text, places, look)),
      summary: cut(str(d, 'summary'), BRIEF_LIMITS.summary),
      companions: companionsOf(text, places[0] ?? null, look).slice(0, BRIEF_LIMITS.companions).map((c) => said({ role: c.role, label: c.label, text: c.textId ?? '', url: c.url, file: c.file !== null, at: c.ownerLevel })),
      parallels: itemsOf(d, 'parallels').flatMap((p) => ids(p, 'ref').map((ref) => said({ ref, relation: str(p, 'relation') }))),
      includes: [...new Set(planOf(d).flatMap((p) => (p.include === undefined ? [] : [p.include])))],
      counts: said({ planPoints: planOf(d).length, bodyWords: wordsOf(str(d, 'body')), deliveries: deliveries.length, materials: itemsOf(d, 'materials').length, improveOpen: notes.filter((n) => n.state === 'open').length }),
      updatedAt: [text, ...deliveries].map(updated).sort().pop()
    });
  });
}

/** Every project with what a writing filter names: type, lang, strands, picture, how many texts stand in it. */
function projectsOf(look: SermonLook): Json[] {
  return look.all().filter((e) => e.kind === 'project').slice(0, BRIEF_LIMITS.projects).map((project) => {
    const model = readWork(project, look);
    const placed = new Set([...model.nodes.values()].flatMap((n) => (n.text === null ? [] : [n.text])));
    for (const e of look.all()) if (e.kind === 'text' && str(e.data, 'project') === project.id) placed.add(e.id);
    return said({
      id: project.id, key: project.key, title: str(project.data, 'title'), type: str(project.data, 'projectType'), lang: str(project.data, 'lang'),
      strands: strandsOf(project.data).map((s) => said({ ...s })), picture: pictureDoc(readPicture(project.data)), nodes: model.nodes.size, texts: placed.size
    });
  });
}

/**
 * A BLOCK WITH ITS USES — per sermon that includes it (directly or through another block): the include point, what it skips and
 * reorders; per delivery of that sermon: every point of the block as said / short / skipped with its stretch in seconds
 * (stretch.ts), or `planSkipped` when the sermon leaves it out. `repeats`: two sermons that took it for the same place or audience
 * (deliveries of one sermon and audience variants of one day are not repeats).
 */
function blocksOf(look: SermonLook, stations: readonly Station[]): Json[] {
  const blocks = look.all().filter((e) => isBlock(e)).slice(0, BRIEF_LIMITS.blocks);
  if (blocks.length === 0) return [];
  /* Every text whose plan takes any block, with its plan opened once. */
  const takers = look.all().filter((e) => e.kind === 'text' && planOf(e.data).some((p) => p.include !== undefined))
    .map((text) => ({ text, flat: flatPlan(text, look, { keepSkipped: true }) }));
  return blocks.map((block) => {
    const points = flatPlan(block, look).map((p) => said({ id: p.id, text: cut(p.short || p.text, BRIEF_LIMITS.point), depth: p.depth, block: p.include ?? '' }));
    const uses: Json[] = [];
    const facts: { text: string; place: string; shown: string; audience: readonly string[]; step: string }[] = [];
    for (const { text, flat } of takers) {
      if (text.id === block.id) continue;
      for (const at of flat.filter((p) => p.include === block.id)) {
        if (uses.length >= BRIEF_LIMITS.uses) break;
        const raw = planOf(look.get(at.from)?.data ?? {}).find((p) => p.id === at.own);
        const inside = flat.filter((p) => p.id.startsWith(`${at.id}/`));
        const sermon = isSermon(text, look) ? sermonOf(text, look) : null;
        const place = sermon?.places[0];
        const step = place === undefined ? null : stepOf(place, look);
        const deliveries = sermonDeliveries(text, look);
        const where = whereOf(text.data, stations, { place: str(deliveries[0]?.data ?? {}, 'place'), date: str(deliveries[0]?.data ?? {}, 'date') || str(text.data, 'date') });
        facts.push({ text: text.id, place: where.place.toLowerCase(), shown: where.place, audience: sermon?.audience ?? [], step: step === null || place === undefined ? '' : `${place.model.project.id}:${step.id}` });
        uses.push(said({
          text: text.id, title: str(text.data, 'title'), date: str(text.data, 'date') || str(deliveries[0]?.data ?? {}, 'date'), point: at.id, sermon: sermon !== null,
          place: where.place, placeDerived: where.derived, audience: sermon?.audience ?? [], in: place === undefined ? undefined : placeDoc(place, look),
          skip: raw?.skip ?? [], order: raw?.order ?? [], via: at.block === null ? '' : at.block.id,
          deliveries: deliveries.slice(0, BRIEF_LIMITS.deliveries).map((dl) => {
            const coverage = new Map(coverageOf(dl.data).map((c) => [c.point, c]));
            const stretches = new Map(stretchesOf(dl.data).map((s) => [s.point, s]));
            const dw = whereOf(dl.data, stations, { date: str(text.data, 'date') });
            const cell = (id: string, planSkipped: boolean): Json => {
              const c = coverage.get(id);
              const s = stretches.get(id);
              return kept({ point: id.slice(at.id.length + 1) || id, state: planSkipped ? 'planSkipped' : c?.state || 'unknown', from: s?.from, to: s?.to ?? undefined, n: s?.n });
            };
            const whole = coverage.get(at.id);
            const wholeStretch = stretches.get(at.id);
            return said({
              id: dl.id, date: str(dl.data, 'date'), time: str(dl.data, 'time'), occasion: str(dl.data, 'occasion'), place: dw.place, placeDerived: dw.derived, lang: langOf(dl.data),
              whole: whole === undefined ? undefined : kept({ state: whole.state || 'unknown', from: wholeStretch?.from, to: wholeStretch?.to ?? undefined }),
              points: inside.map((p) => cell(p.id, p.skipped))
            });
          })
        }));
      }
    }
    /* A repeat: two different sermons that took this block for the same place or audience — not two variants of one day. */
    const repeats: Json[] = [];
    for (let i = 0; i < facts.length && repeats.length < BRIEF_LIMITS.repeats; i += 1) {
      for (let j = i + 1; j < facts.length && repeats.length < BRIEF_LIMITS.repeats; j += 1) {
        const [a, b] = [facts[i]!, facts[j]!];
        if (a.text === b.text || (a.step !== '' && a.step === b.step)) continue;
        const shared = a.audience.filter((x) => b.audience.some((y) => y.toLowerCase() === x.toLowerCase()));
        if (a.place !== '' && a.place === b.place) repeats.push({ texts: [a.text, b.text], same: 'place', value: a.shown });
        else if (shared.length > 0) repeats.push({ texts: [a.text, b.text], same: 'audience', value: shared.join(', ') });
      }
    }
    const spoken = uses.reduce((n, u) => n + ((u.deliveries as Json[] | undefined)?.length ?? 0), 0);
    return said({
      id: block.id, key: block.key, title: str(block.data, 'title'), summary: cut(str(block.data, 'summary'), BRIEF_LIMITS.summary), topics: tagsOf(block.data, 'topics'),
      about: ids(block.data, 'about'), lang: langOf(block.data), points, usedIn: uses.length, deliveries: spoken, uses, repeats,
      lastUsed: uses.map((u) => String(u.date ?? '')).sort().pop()
    });
  }).sort((a, b) => Number(b.usedIn ?? 0) - Number(a.usedIn ?? 0) || String(a.title ?? '').localeCompare(String(b.title ?? '')));
}

/** The places of service, each with how many writings fall into it (by its own place or derived from the date). */
function stationsDoc(stations: readonly Station[], writings: readonly Json[]): Json[] {
  return stations.map((s) => said({
    id: s.id, place: s.place, parish: s.parish, from: s.from, to: s.to, role: s.role, note: cut(s.note, BRIEF_LIMITS.summary), picture: pictureDoc(s.picture),
    writings: writings.filter((w) => (w.station as Json | undefined)?.id === s.id).length
  }));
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
  const updated = (e: LibEntry): string => { const at = (e as { updatedAt?: unknown }).updatedAt; return typeof at === 'string' ? at : ''; };
  /* 2026-12-23 — the whole archive: every writing, the projects, places of service and building blocks. */
  const stations = stationsIn(look);
  const writings = writingsOf(look, stations, updated);
  const blocks = blocksOf(look, stations);
  if (sermons.length === 0 && structures.length === 0 && published.length === 0 && writings.length === 0 && blocks.length === 0 && stations.length === 0) return null;
  const archive = {
    writings, projects: projectsOf(look), stations: stationsDoc(stations, writings), blocks,
    ...(stations.length < 2 ? {} : (() => { const o = stationOverlaps(stations).map(([a, b]) => [a.id, b.id] as const); return o.length === 0 ? {} : { stationOverlaps: o }; })())
  };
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
    published,
    ...archive
  };
}
