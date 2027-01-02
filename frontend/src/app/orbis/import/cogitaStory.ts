/**
 * ORBIS IMPORT — A STORY OF A KNOWLEDGE BASE AS ONE OF ORBIS: an `episode` of a course document (`recreatio.cogita.course`) that plays a flow, with
 * its slides, its questions and its media list. Nothing is invented. A question comes into the tower it is about; what Orbis has no step for is
 * passed over and named. Everything else in the course belongs to the Lexicon and is not looked at.
 */

import { isObject, trimmed } from '../../core/jsonKit';
import type { StoryWhen } from '../content/content';
import { nameFrom } from './shape';
import { askOf } from '../transfer/map';
import { ORBIS_PART, ORBIS_VERSION, STORY_FORMAT, TOWER_FORMAT } from './formats';
import type { Names } from './names';

type Json = Record<string, unknown>;
export const COURSE_FORMAT = 'recreatio.cogita.course';
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);
const refs = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map(trimmed).filter((x) => x !== '');
const last = (ref: string): string => nameFrom(ref.split('/').pop() ?? ref);

export const tellsStories = (v: unknown): v is Json => isObject(v) && v.format === COURSE_FORMAT && list(v.episodes).some((e) => trimmed(e.flow) !== '');

export interface FromCourse {
  /** The documents of Orbis it becomes. */
  readonly documents: readonly Json[];
  /** Towers it asks about that are not in this world. */
  readonly towers: readonly string[];
  /** What was passed over, by the name of the story and of the step. */
  readonly left: readonly { readonly story: string; readonly what: string }[];
}

export async function fromCourse(course: Json, handle: string, names: Names): Promise<FromCourse> {
  const entities = new Map([...list(course.entities), ...list(course.slides), ...list(course.questions)].map((e) => [trimmed(e.ref), e]));
  const kinds = new Map(list(course.kinds).map((k) => [trimmed(k.ref), list(k.fields)]));
  const flows = new Map(list(course.flows).map((f) => [trimmed(f.ref), f])), sounds = new Map(list(course.media).map((m) => [trimmed(m.ref), m]));
  const left: { story: string; what: string }[] = [], absent = new Set<string>();
  const stories: Json[] = [], asked = new Map<string, { readonly groups: Map<string, Json>; readonly questions: Map<string, Json> }>();
  const towerOf = (ref: string): string | null => { const name = last(ref); return names.tower(name) === null ? null : name; };

  /** Title and text of a slide: the fields of its kind say which is which. */
  const slide = (ref: string): { readonly data: Json; readonly title: string; readonly text: string } => {
    const e = entities.get(ref), data = isObject(e?.data) ? e.data : {};
    const fields = (Array.isArray(e?.kinds) ? e.kinds : []).flatMap((k) => kinds.get(trimmed(k)) ?? []);
    const of = (sort: readonly string[], keys: readonly string[]): string => [...fields.filter((f) => sort.includes(String(f.type))).map((f) => trimmed(f.key)), ...keys].map((k) => trimmed(data[k])).find((x) => x !== '') ?? '';
    return { data, title: of(['line'], ['title', 'tytul', 'name', 'nazwa']), text: of(['markup', 'text'], ['text', 'body', 'tresc', 'content']) };
  };

  for (const episode of list(course.episodes)) {
    const flow = flows.get(trimmed(episode.flow));
    if (trimmed(episode.flow) === '') continue;
    const story = last(trimmed(episode.ref) || trimmed(episode.name)), title = trimmed(episode.name) || story, leave = (what: string): void => { left.push({ story: title, what }); };
    const graph = isObject(flow?.graph) ? flow.graph : {}, nodes = list(graph.nodes), edges = list(graph.edges);
    if (nodes.length === 0) { leave(trimmed(episode.flow)); continue; }

    const taken = new Set<string>(), stepName = new Map<string, string>();
    for (const n of nodes) { const plain = nameFrom(String(n.id)); let name = plain; for (let i = 2; taken.has(name); i += 1) name = `${plain}-${i}`; taken.add(name); stepName.set(String(n.id), name); }
    const to = (from: string, out: string): string | null | undefined => { const e = edges.find((x) => String(x.from) === from && String(x.out) === out); return e === undefined ? undefined : stepName.get(String(e.to)) ?? null; };
    const media = new Map<string, Json>();
    const medium = (v: unknown): string | undefined => {
      const ref = trimmed(v), m = sounds.get(ref);
      if (ref === '') return undefined;
      if (m === undefined) { leave(ref); return undefined; }
      const name = last(ref);
      media.set(name, { name, ...(trimmed(m.name) === '' ? {} : { title: trimmed(m.name) }), ...(trimmed(m.mime) === '' ? {} : { mime: trimmed(m.mime) }), ...(typeof m.duration === 'number' ? { duration: m.duration } : {}), ...(trimmed(m.package) === '' ? {} : { package: trimmed(m.package) }) });
      return name;
    };
    /* One long recording for the whole story: every step has the stretch up to the next one. */
    const marks = nodes.flatMap((n) => { const at = isObject(n.config) ? n.config.at : undefined; return typeof at === 'number' ? [at] : []; }).sort((a, b) => a - b);
    const long = trimmed(episode.media), spoken = list(episode.sync);

    const question = async (ref: string): Promise<string | null> => {
      const e = entities.get(ref), data = isObject(e?.data) ? e.data : null;
      if (data === null) { leave(ref); return null; }
      const about = [...refs(data.about), ...refs(episode.towers)], tower = about.map(towerOf).find((x) => x !== null) ?? null;
      if (tower === null) { for (const x of about) absent.add(last(x)); return null; }
      const name = last(ref), id = names.tower(tower)!, at = asked.get(tower) ?? { groups: new Map<string, Json>(), questions: new Map<string, Json>() };
      asked.set(tower, at);
      const group = last(trimmed(data.group) || tower), known = await names.groups(id);
      const its = known.some((g) => g.name === group) || known.length !== 1 ? group : known[0]!.name;
      if (!known.some((g) => g.name === its)) at.groups.set(its, { name: its, title: its.charAt(0).toLocaleUpperCase() + its.slice(1).replace(/-/g, ' ') });
      const { ask, lost } = askOf({ data });
      for (const field of lost) leave(`${name}: ${field}`);
      at.questions.set(name, { name, groups: [its], ask });
      return `${tower}/${name}`;
    };

    const when = async (v: unknown): Promise<StoryWhen | Json | null> => {
      if (!isObject(v)) return null;
      const inner = async (): Promise<unknown[]> => { const out: unknown[] = []; for (const x of list(v.items)) { const c = await when(x); if (c !== null) out.push(c); } return out; };
      const than = typeof v.than === 'number' ? v.than : 0;
      const limit = (what: Json, scale = 1): Json => {
        const n = than * scale;
        return v.op === 'le' ? { ...what, atMost: n } : v.op === 'gt' ? { not: [{ ...what, atMost: n }] } : v.op === 'lt' ? { not: [{ ...what, atLeast: n }] } : v.op === 'eq' && 'value' in what ? { ...what, is: than } : v.op === 'ne' && 'value' in what ? { not: [{ ...what, is: than }] } : { ...what, atLeast: n };
      };
      switch (v.type) {
        case 'and': { const all = await inner(); return all.length === 1 ? all[0] as Json : { not: [{ any: all.map((x) => ({ not: [x] })) }] }; }
        case 'or': return { any: await inner() };
        case 'not': return { not: await inner() };
        case 'value': return limit({ value: trimmed(v.value) });
        case 'visited': return { visited: stepName.get(trimmed(v.of)) ?? last(trimmed(v.of)) };
        case 'answered': {
          const step = nodes.find((n) => n.type === 'question' && isObject(n.config) && trimmed(n.config.of) === trimmed(v.of));
          return step === undefined ? null : v.correct === undefined ? { visited: stepName.get(String(step.id))! } : { step: stepName.get(String(step.id))!, is: v.correct === false ? 'wrong' : 'right' };
        }
        default: return null;
      }
    };

    const steps: Json[] = [];
    for (const n of nodes) {
      const id = String(n.id), name = stepName.get(id)!, config = isObject(n.config) ? n.config : {}, shown = slide(trimmed(config.of)), isQuestion = n.type === 'question';
      const own = { ...(isQuestion ? {} : shown.data), ...config }, sync = list(own.sync), next = to(id, 'next');
      const image = medium(own.image), audio = medium(own.audio), video = medium(own.video), music = own.music === null ? null : medium(own.music);
      const mark = typeof config.at === 'number' && long !== '' && audio === undefined ? config.at : null, end = mark === null ? undefined : marks.find((x) => x > mark) ?? (typeof sounds.get(long)?.duration === 'number' ? sounds.get(long)!.duration as number : undefined);
      const its = mark === null ? sync : spoken.filter((s) => Array.isArray(s.t) && Number(s.t[0]) >= mark && (end === undefined || Number(s.t[0]) < end));
      const voice = audio ?? (mark === null ? undefined : medium(long));
      const text = trimmed(config.text) || (isQuestion ? '' : shown.text), heading = isQuestion ? '' : shown.title;
      const rest = list(episode.checkpoints).find((c) => trimmed(c.after) === id);
      const seen: Json = {
        ...(heading === '' ? {} : { title: heading }), ...(text === '' ? {} : { text }), ...(trimmed(own.speaker) === '' ? {} : { speaker: trimmed(own.speaker) }), ...(isObject(own.drawing) ? { drawing: own.drawing } : {}), ...(image === undefined ? {} : { image, alt: trimmed(own.alt) }),
        ...(voice === undefined ? {} : { audio: voice }), ...(mark === null || end === undefined ? {} : { piece: [mark, end] }), ...(its.length === 0 ? {} : { sync: its }), ...(trimmed(own.syncFile) === '' ? {} : { syncFile: trimmed(own.syncFile) }),
        ...(music === undefined ? {} : { music }), ...(video === undefined ? {} : { video }), ...(rest === undefined ? {} : { rest: trimmed(rest.name) || title })
      };
      const way = (out: string): string | null => to(id, out) ?? null;
      const first = (...outs: readonly string[]): string | null => outs.map((o) => to(id, o)).find((x) => x !== undefined) ?? null;
      switch (n.type) {
        case 'show': case 'line': case 'opening': case 'expand': case 'scene':
          if (n.type !== 'show' && n.type !== 'line') leave(`${name} (${n.type})`);
          steps.push({ name, type: n.type === 'line' ? 'line' : 'show', ...seen, next: next ?? first('right') });
          break;
        case 'question': {
          const q = await question(trimmed(config.of)), extra = edges.filter((e) => String(e.from) === id && /^(wrong:|pick:|rightOnRetry)/.test(String(e.out)));
          for (const e of extra) leave(`${name} → ${String(e.out)}`);
          if (q === null) { steps.push({ name, type: 'show', ...seen, text: text || name, next: first('right', 'wrong', 'next') }); break; }
          const partial = to(id, 'partial');
          steps.push({ name, type: 'question', ...seen, question: q, ...(config.predict === true ? { predict: true } : {}), right: first('right', 'next'), wrong: first('wrong', 'next'), ...(partial === undefined ? {} : { partial }), next: first('next', 'right') });
          break;
        }
        case 'choice': {
          const options: Json[] = [];
          for (const [i, raw] of (Array.isArray(config.options) ? config.options as unknown[] : []).entries()) {
            const o = isObject(raw) ? raw : { label: raw }, c = o.condition == null ? null : await when(o.condition), acts = list(o.actions);
            if (o.condition != null && c === null) leave(`${name} → ${trimmed(o.label)}`);
            options.push({ text: trimmed(o.label) || `${i + 1}`, to: way(`o${i}`), ...(c === null ? {} : { when: [c] }), ...effects(acts) });
          }
          steps.push({ name, type: 'choice', ...seen, options, ...(config.once === false ? {} : { once: true }) });
          break;
        }
        case 'condition': {
          const c = await when(config.condition);
          if (c === null) { leave(`${name} (condition)`); steps.push({ name, type: 'set', set: { [name]: true }, next: way('no') }); } else steps.push({ name, type: 'condition', when: [c], yes: way('yes'), no: way('no') });
          break;
        }
        case 'set': { const by = effects(list(config.actions)); steps.push({ name, type: 'set', ...(Object.keys(by).length === 0 ? { set: { [name]: true } } : by), next: next ?? null }); break; }
        case 'end': case 'return': steps.push({ name, type: 'end' }); break;
        default:
          /* Chapters, other stories, a review: the story goes on behind them. */
          leave(`${name} (${String(n.type)})`);
          steps.push({ name, type: 'set', set: { [name]: true }, next: first('done', 'passed', 'skip', 'next') });
      }
    }
    const link = (v: unknown): string[] => [...new Set(refs(v).flatMap((ref) => { const tower = towerOf(ref); if (tower === null) leave(last(ref)); return tower ?? []; }))];
    const towers = link(episode.towers), needs = link(episode.needs), introduces = link(episode.introduces);
    stories.push({
      name: story, title, ...(trimmed(episode.description) === '' ? {} : { says: trimmed(episode.description) }), ...(towers.length === 0 ? {} : { towers }), ...(needs.length === 0 ? {} : { needs: { towers: needs } }), ...(introduces.length === 0 ? {} : { introduces: { towers: introduces } }),
      start: stepName.get(String(flow?.start ?? nodes[0]!.id)) ?? steps[0]!.name, ...(typeof episode.pause === 'number' ? { pause: episode.pause } : {}), ...(media.size === 0 ? {} : { media: [...media.values()] }), steps
    });
  }
  const head = (format: string): Json => ({ format, version: ORBIS_VERSION, part: ORBIS_PART, collection: handle });
  return {
    documents: [...[...asked].map(([tower, { groups, questions }]) => ({ ...head(TOWER_FORMAT), tower: { name: tower, ...(groups.size === 0 ? {} : { groups: [...groups.values()] }), questions: [...questions.values()] } })), { ...head(STORY_FORMAT), stories }],
    towers: [...absent], left
  };
}

function effects(acts: readonly Json[]): Json {
  const set: Json = {}, add: Json = {};
  for (const a of acts) { if (a.type === 'set' && typeof a.to === 'number') set[trimmed(a.value)] = a.to; if (a.type === 'add' && typeof a.by === 'number') add[trimmed(a.value)] = a.by; }
  return { ...(Object.keys(set).length === 0 ? {} : { set }), ...(Object.keys(add).length === 0 ? {} : { add }) };
}
