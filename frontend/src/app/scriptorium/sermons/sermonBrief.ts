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

import { ids, itemsOf, PUBLICATION_KIND, str, tagsOf, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { planOf } from '../sermon';
import { readWork, type WorkModel } from '../work/workModel';
import { isBlock } from './blocks';
import { blockUsage, derivationsOf, listenersOfText, repeatsFor, usedIn } from './blockUsage';
import { notesOf } from './boardData';
import { companionsOf } from './companions';
import { litDayName } from './litDay';
import type { PassageMoves } from './passages/passages';
import { passagesForAi } from './passages/passagesForAi';
import { pictureOfText, readPicture, type Picture, type PictureAt } from './picture';
import { uncheckedOf } from './proposals';
import { missingIn } from './publish';
import { isContext } from './context';
import { correctionsOf, hasRecording, isSermon, placesOf, positionOf, sermonDeliveries, sermonOf, sermonsIn, sharedAt, structuresOf, variantName, type DayOf, type Place, type SermonLook, type SharedPart } from './sermonModel';
import { stationName, stationOverlaps, stationsIn, whereOf, type Station } from './stations';
import { strandKeysIn, strandsOf } from './strands';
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
  /** How many writings / blocks the Scriptorium has — more than the lists hold when the archive was cut to its budget. */
  readonly writingsTotal?: number;
  readonly blocksTotal?: number;
  /** 2026-12-27 (MCP `get_boards`) — per delivery what is said when, on which card and for which issue (`passages/passagesForAi.ts`). */
  readonly spoken?: readonly Json[];
  /** Something was cut to the bounds (`BRIEF_LIMITS`): a list, or a long list inside a writing or block. */
  readonly truncated?: boolean;
}

/* -- 2026-12-23: the whole archive (writings, projects, stations, blocks) ---------------------------------------------------- */

/** Bounds of the archive part: the snapshot stays small whatever the archive holds (texts are read in full with get_entry). */
export const BRIEF_LIMITS = {
  writings: 3000, summary: 300, source: 300, point: 160, blocks: 500, uses: 100, deliveries: 10, points: 60, repeats: 30, companions: 12, places: 12, refs: 40, strands: 40, projects: 500,
  /** JSON characters for the writings and for the blocks: about 4 MB together, far below the 32 MiB a snapshot may have. */
  writingsBytes: 2_000_000, blocksBytes: 2_000_000
} as const;

/** Whether anything was cut — the snapshot says so (`truncated`), and the MCP result note tells the AI. */
interface Cut { cut: boolean }
const capped = <T,>(list: readonly T[], n: number, c: Cut): T[] => { if (list.length > n) c.cut = true; return list.slice(0, n); };
/** Rows in order until the JSON budget is spent: the first rows (newest, most used) are the ones kept. */
function withinBudget(rows: Iterable<Json>, bytes: number, c: Cut): Json[] {
  const out: Json[] = [];
  let used = 0;
  for (const row of rows) {
    used += JSON.stringify(row).length + 1;
    if (used > bytes) { c.cut = true; break; }
    out.push(row);
  }
  return out;
}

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
function writingsOf(look: SermonLook, stations: readonly Station[], updated: (e: LibEntry) => string, c: Cut): { rows: Json[]; total: number } {
  /* The newest first (own date, else the newest delivery's), so a cut keeps the recent archive. */
  const dated = look.all().filter((e) => e.kind === 'text' && !isBlock(e)).map((text) => ({
    text, date: str(text.data, 'date') || sermonDeliveries(text, look).map((d) => str(d.data, 'date')).sort().pop() || '', at: updated(text)
  })).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || a.text.id.localeCompare(b.text.id));
  const texts = capped(dated, BRIEF_LIMITS.writings, c).map((x) => x.text);
  const rows = function* (): Generator<Json> { for (const text of texts) yield writingOf(text); };
  return { rows: withinBudget(rows(), BRIEF_LIMITS.writingsBytes, c), total: dated.length };
  function writingOf(text: LibEntry): Json {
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
      in: capped(places, BRIEF_LIMITS.places, c).map((p) => placeDoc(p, look)),
      strands: capped(strandKeysIn(str(d, 'body')), BRIEF_LIMITS.strands, c), picture: pictureAtDoc(pictureOfText(text, places, look)),
      summary: cut(str(d, 'summary'), BRIEF_LIMITS.summary),
      companions: capped(companionsOf(text, places[0] ?? null, look), BRIEF_LIMITS.companions, c).map((m) => said({ role: m.role, label: m.label, text: m.textId ?? '', url: m.url, file: m.file !== null, at: m.ownerLevel })),
      parallels: capped(itemsOf(d, 'parallels').flatMap((p) => ids(p, 'ref').map((ref) => said({ ref, relation: str(p, 'relation') }))), BRIEF_LIMITS.refs, c),
      includes: capped([...new Set(planOf(d).flatMap((p) => (p.include === undefined ? [] : [p.include])))], BRIEF_LIMITS.refs, c),
      counts: said({ planPoints: planOf(d).length, bodyWords: wordsOf(str(d, 'body')), deliveries: deliveries.length, materials: itemsOf(d, 'materials').length, improveOpen: notes.filter((n) => n.state === 'open').length }),
      updatedAt: [text, ...deliveries].map(updated).sort().pop()
    });
  }
}

/** Every project with what a writing filter names: type, lang, strands, picture, how many texts stand in it. */
function projectsOf(look: SermonLook, c: Cut): Json[] {
  return capped(look.all().filter((e) => e.kind === 'project'), BRIEF_LIMITS.projects, c).map((project) => {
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
 * A BLOCK WITH ITS USES, from the app's own table (`blockUsage.ts`, the same as the block page): per text that includes it (also
 * through another block) the include point, what it skips and reorders; per delivery of that text each block point said /
 * short / skipped / open (no coverage) / left (left out by the plan) with its stretch in seconds. `repeats`: the app's repeat
 * warning (`repeatsFor`) — an earlier delivery of another text said the same points to the same listeners (deliveries of one
 * sermon and audience variants of one day are not repeats). `derivations`: texts it grew from (basis) or into (derived).
 */
function blocksOf(look: SermonLook, stations: readonly Station[], c: Cut): { rows: Json[]; total: number } {
  /* The most used first (the cheap count of the Bloki list), so a cut keeps the blocks that matter. */
  const counts = usedIn(look);
  const all = look.all().filter((e) => isBlock(e))
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || str(a.data, 'title').localeCompare(str(b.data, 'title')) || a.id.localeCompare(b.id));
  const blocks = capped(all, BRIEF_LIMITS.blocks, c);
  const rows = function* (): Generator<Json> { for (const block of blocks) yield blockOf(block); };
  return { rows: withinBudget(rows(), BRIEF_LIMITS.blocksBytes, c), total: all.length };
  function blockOf(block: LibEntry): Json {
    const usage = blockUsage(block, look, stations);
    /* The first points of the block (with them the cells of every delivery); the rest is counted, and read with get_entry. */
    const columns = capped(usage.columns, BRIEF_LIMITS.points, c);
    const shownPoint = new Set(columns.map((col) => col.id));
    const uses = capped(usage.uses, BRIEF_LIMITS.uses, c).map((u) => {
      const sermon = u.inBlock || !isSermon(u.text, look) ? null : sermonOf(u.text, look);
      const place = sermon?.places[0] ?? placesOf(u.text.id, look)[0];
      /* Deliveries come newest first; the place of the text is its own, else its newest delivery's, else the station's. */
      const newest = u.deliveries[0]?.delivery.data ?? {};
      const where = whereOf(u.text.data, stations, { place: str(newest, 'place'), date: str(newest, 'date') || str(u.text.data, 'date') });
      return said({
        text: u.text.id, title: str(u.text.data, 'title'), date: str(u.text.data, 'date') || u.deliveries[u.deliveries.length - 1]?.date || '', point: u.via,
        through: u.through?.id ?? '', inBlock: u.inBlock, leftOut: u.leftOut, sermon: sermon !== null,
        place: where.place, placeDerived: where.derived, audience: sermon?.audience ?? [], in: place === undefined ? undefined : placeDoc(place, look),
        skip: u.skip, order: u.order,
        deliveries: capped(u.deliveries, BRIEF_LIMITS.deliveries, c).map((d) => said({
          id: d.delivery.id, date: d.date, time: str(d.delivery.data, 'time'), occasion: str(d.delivery.data, 'occasion'), place: d.place, audience: d.audience,
          lang: langOf(d.delivery.data), said: d.said,
          whole: d.whole === null ? undefined : kept({ from: d.whole.from, to: d.whole.to ?? undefined }),
          points: d.cells.filter((cell) => shownPoint.has(cell.column)).map((cell) => kept({ point: cell.column, state: cell.state, at: cell.at, from: cell.stretch?.from, to: cell.stretch?.to ?? undefined, n: cell.spoken ?? undefined }))
        }))
      });
    });
    /* The app's repeat warning, for every text that takes the block. */
    const repeats: Json[] = [];
    const seen = new Set<string>();
    for (const u of usage.uses) {
      if (u.inBlock || repeats.length >= BRIEF_LIMITS.repeats) continue;
      for (const r of repeatsFor(u.text, listenersOfText(u.text, look, stations), look, { stations })) {
        const id = `${u.text.id}:${r.delivery.id}`;
        if (r.block.id !== block.id || seen.has(id) || repeats.length >= BRIEF_LIMITS.repeats) continue;
        seen.add(id);
        repeats.push(said({ text: u.text.id, earlier: r.text.id, delivery: r.delivery.id, date: r.date, place: r.place, why: r.why, points: r.points }));
      }
    }
    const dates = usage.uses.flatMap((u) => [str(u.text.data, 'date'), ...u.deliveries.map((d) => d.date)]).filter((d) => d !== '');
    return said({
      id: block.id, key: block.key, title: str(block.data, 'title'), summary: cut(str(block.data, 'summary'), BRIEF_LIMITS.summary), topics: tagsOf(block.data, 'topics'),
      about: ids(block.data, 'about'), lang: langOf(block.data),
      points: columns.map((col) => said({ id: col.id, text: cut(col.short || col.text, BRIEF_LIMITS.point), depth: col.depth, said: usage.saidTimes.get(col.id) ?? 0 })),
      pointsTotal: usage.columns.length > columns.length ? usage.columns.length : undefined,
      usedIn: usage.texts, deliveries: usage.deliveries, uses, usesTotal: usage.uses.length > uses.length ? usage.uses.length : undefined, repeats,
      derivations: capped(derivationsOf(block, look), BRIEF_LIMITS.refs, c).map((d) => ({ text: d.text.id, title: str(d.text.data, 'title'), relation: d.relation })),
      lastUsed: dates.sort().pop()
    });
  }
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
export function sermonBrief(look: SermonLook, dayOf: DayOf, nameOf: (id: string) => string | null, added: (id: string) => readonly EntryData[] = () => [], moves?: PassageMoves): SermonBrief | null {
  const sermons = sermonsIn(look, dayOf);
  const published = look.all().filter((e) => e.kind === PUBLICATION_KIND).map((e) => ({ of: str(e.data, 'of'), source: str(e.data, 'source'), title: str(e.data, 'title'), at: str(e.data, 'publishedAt') }));
  const structures = structuresOf(look);
  const updated = (e: LibEntry): string => { const at = (e as { updatedAt?: unknown }).updatedAt; return typeof at === 'string' ? at : ''; };
  /* 2026-12-23 — the whole archive: every writing, the projects, places of service and building blocks. */
  const stations = stationsIn(look);
  const c: Cut = { cut: false };
  const { rows: writings, total: writingsTotal } = writingsOf(look, stations, updated, c);
  const { rows: blocks, total: blocksTotal } = blocksOf(look, stations, c);
  if (sermons.length === 0 && structures.length === 0 && published.length === 0 && writings.length === 0 && blocks.length === 0 && stations.length === 0) return null;
  const spoken = passagesForAi(look.all(), added, moves);
  if (spoken.cut) c.cut = true;
  const archive = {
    ...(spoken.rows.length === 0 ? {} : { spoken: spoken.rows }),
    writings, writingsTotal, projects: projectsOf(look, c), stations: stationsDoc(stations, writings), blocks, blocksTotal,
    ...(stations.length < 2 ? {} : (() => { const o = stationOverlaps(stations).map(([a, b]) => [a.id, b.id] as const); return o.length === 0 ? {} : { stationOverlaps: o }; })()),
    truncated: c.cut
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
        corrections: correctionsOf(d.data).filter((c) => !isContext(c)).length, contextNotes: correctionsOf(d.data).filter(isContext).length, unchecked: pending(d)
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
