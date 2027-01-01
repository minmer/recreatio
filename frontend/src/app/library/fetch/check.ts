/**
 * FETCHING — THE SMALL CHECK: does the template still find what it found? The nine places are asked and compared with what was found before: how many
 * verses, how many letters, a mark of the words; never the words. It changes nothing by itself: the operator reads the answer. When a source does not
 * give what is expected, everybody gets its link until a check is right again. No way to the website is no fault of the template.
 *
 * Pure but for the wire. Check: `scripts/app-fetch-check.mjs`.
 */
import { OFFICE_HOURS, officeOpen, type OfficeHour } from './office';
import { askedPlace, planOf, planWork } from './plan';
import { fetchPassage, markOf } from './passage';
import { partsOf } from './recognise';
import { askPage, type Wire } from './request';
import { fillAddress, MOST_SOURCES, readTemplate, type Expected, type Fault, type Template } from './template';

/** The places every template of Scripture is asked for. */
export const NINE = ['Łk 10,30-37', 'Łk 1,26–2,5', 'Mt 5,3-12; 6,1', 'Rdz 1,1–2,4a', 'Ps 23', 'Ps 51(50),3', '1 Kor 13', '2 J 4', 'Ps 22,2a']; // i18n-ignore — places
export interface CheckRow {
  readonly place: string;
  /** `link`: here the template gives the link on purpose. `unreached`: the website could not be asked. */
  readonly state: 'same' | 'new' | 'changed' | 'missing' | 'link' | 'unreached';
  readonly why?: string;
  readonly found?: Omit<Expected, 'place'>;
}
export interface CheckResult { readonly ok: boolean; /** At least one page answered. */ readonly reached: boolean; readonly rows: readonly CheckRow[] }

const AWAY = new Set(['net', 'slow', 'device']);
const result = (rows: readonly CheckRow[]): CheckResult => ({ ok: rows.every((r) => r.state !== 'changed' && r.state !== 'missing'), reached: rows.some((r) => r.state !== 'unreached' && r.state !== 'link'), rows });

/** `tell`: after every place, for the one who waits. */
export async function runCheck(t: Template, wire: Wire, places: readonly string[] = NINE, tell?: (done: number, all: number) => void, signal?: AbortSignal): Promise<CheckResult> {
  const rows: CheckRow[] = [];
  if (t.read === undefined) return result(rows);
  if (t.of === 'office') return result([await officeRow(t, wire, signal)]);
  const all = t.of === 'work' ? t.works.flatMap((w) => w.pages.slice(0, 1).map((p) => ({ place: `${w.title}, ${p.place}`, plan: planWork(t, w, p.place) }))) : places.map((place) => ({ place, plan: planOf(t, askedPlace(place)) }));
  for (const { place, plan } of all) {
    if (signal?.aborted === true) { rows.push({ place, state: 'unreached', why: 'net' }); continue; }
    if (plan.no !== undefined) rows.push({ place, state: 'link', why: plan.no });
    else {
      const got = await fetchPassage(t, plan, wire, signal);
      if (!got.ok) rows.push({ place, state: AWAY.has(got.why) ? 'unreached' : 'missing', why: got.why });
      else {
        const found = await markOf(got.pieces), had = t.expects.find((e) => e.place === place);
        rows.push({ place, state: had === undefined ? 'new' : had.mark === found.mark ? 'same' : 'changed', found });
      }
    }
    tell?.(rows.length, all.length);
  }
  return result(rows);
}

/** Books whose spelling nobody has tried: the first chapter of each. What answers rightly is spelled rightly. */
export async function tryBooks(t: Template, wire: Wire, tell?: (done: number, all: number) => void, signal?: AbortSignal): Promise<{ readonly found: readonly string[]; readonly not: readonly { readonly book: string; readonly why: string }[] }> {
  const found: string[] = [], not: { book: string; why: string }[] = [];
  for (const book of t.unsure) {
    if (signal?.aborted === true) break;
    const plan = planOf(t, { spans: [{ book, from: { c: 1, v: 1 }, to: { c: 1, v: 1 } }], rest: false }, true);
    const got = plan.no === undefined || plan.no === 'counting' ? await fetchPassage(t, { ...plan, no: undefined }, wire, signal) : { ok: false as const, why: plan.no };
    if (got.ok) found.push(book); else not.push({ book, why: got.why });
    tell?.(found.length + not.length, t.unsure.length);
  }
  return { found, not };
}

/** A prayer changes every day: here only its shape can be compared. */
async function officeRow(t: Template, wire: Wire, signal?: AbortSignal): Promise<CheckRow> {
  const now = new Date(), two = (n: number): string => String(n).padStart(2, '0'), date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const hour: OfficeHour | undefined = OFFICE_HOURS.includes('vespers') && t.hours.vespers !== undefined ? 'vespers' : OFFICE_HOURS.find((h) => t.hours[h] !== undefined), place = `${date} ${hour ?? ''}`;
  if (hour === undefined || !officeOpen(date, date, t.nextFrom)) return { place, state: 'link' };
  const values = { yyyy: date.slice(0, 4), yy: date.slice(2, 4), mm: date.slice(5, 7), dd: date.slice(8), roman: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'][now.getMonth()]!, hour: t.hours[hour]! };
  const url = fillAddress(t.read!.url.replace('{office}', ''), values, t.site, t.blank);
  if (url === null) return { place, state: 'missing', why: 'plan' };
  const page = await askPage(wire, url, t.site, t.read!, signal);
  if (!page.ok) return { place, state: AWAY.has(page.why) ? 'unreached' : 'missing', why: page.why };
  const got = partsOf(page.text, t.read!, values);
  if (!got.ok) return { place, state: 'missing', why: got.why };
  return got.got.some((p) => p.psalm !== undefined) && new Set(got.got.map((p) => p.name)).size >= 3 ? { place, state: 'same' } : { place, state: 'missing', why: 'verses' };
}

/* -- A file with templates --------------------------------------------------------------------------------------------------------------------- */

export const SOURCES_FORMAT = 'recreatio/fetch-sources';
export interface SourcesFile { readonly templates: readonly Template[]; readonly raws: readonly Readonly<Record<string, unknown>>[]; readonly faults: readonly (Fault & { readonly key: string })[] }
/** What the operator brings as JSON: a list of templates, or one. Each is looked at by itself. */
export function readSourcesFile(raw: unknown): SourcesFile {
  const o = raw as { format?: unknown; sources?: unknown } | null, list = typeof o === 'object' && o !== null && Array.isArray(o.sources) ? o.sources : Array.isArray(raw) ? raw : [raw];
  const templates: Template[] = [], raws: Record<string, unknown>[] = [], faults: (Fault & { key: string })[] = [];
  if (list.length > MOST_SOURCES) return { templates, raws, faults: [{ key: '', at: '', why: 'size' }] };
  list.forEach((one: unknown, i) => {
    const got = readTemplate(one), key = typeof (one as { key?: unknown } | null)?.key === 'string' ? (one as { key: string }).key : String(i + 1);
    if (got.template === null) faults.push(...got.faults.map((f) => ({ ...f, key })));
    else if (templates.some((t) => t.key === got.template!.key)) faults.push({ key, at: 'key', why: 'form' });
    else { templates.push(got.template); raws.push(one as Record<string, unknown>); }
  });
  return { templates, raws, faults };
}
