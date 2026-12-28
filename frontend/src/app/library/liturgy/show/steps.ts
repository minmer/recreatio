/**
 * 2026-12-27 — WHAT IS SHOWN, STEP BY STEP (documentation/LITURGY.md, „On the screen"): the one model behind the big screen (`ShowScreen.tsx`),
 * „Together" and a songbook. It is made from the lines the page shows (`text.ts`), so choirs, roles, pauses and the refrain are the same everywhere.
 *
 * <code>
 *   ShowDoc    title, language, parts            what is shown — already resolved, no identifiers of the collection
 *   ShowPart   one text (a song, a psalm with its antiphon, a reading …) or one place of an hour
 *   ShowStep   what is never cut: one stanza (song), one verse (psalm), one line of an exchange, one paragraph (reading)
 *   ShowLine   a line of it; in a paragraph a sentence (`flow`: it goes on in the same line)
 *   ShowSheet  sheet music of a part, as pictures of its pages (2026-12-28, `sheets.ts`)
 *   Place      part, step, line — the only thing that travels after the text; `SheetPlace` beside it, when sheet music is shown
 * </code>
 */
import type { Composition } from '../compose';
import type { ResourceType, TextResource, Unit } from '../schema';
import { modeOf, resourceLines, unitLines, inStanzas, layoutOf, songLines, stanzasOf, type Line } from '../text';

export interface ShowSeg { readonly text: string; readonly mark?: string; readonly cross?: boolean; readonly style?: 'italic' | 'bold' }
export interface ShowLine { readonly segs: readonly ShowSeg[]; readonly flow?: boolean; readonly second?: boolean; readonly role?: string }
export interface ShowStep {
  /** What stands at its left: the number of the stanza or verse; the role of a line stands in the line. */
  readonly label?: string;
  readonly refrain?: boolean; readonly antiphon?: boolean;
  /** A stanza that was already shown (the returning refrain): the index of the first time. */
  readonly again?: number;
  /** Headings and rubrics that stand before it. */
  readonly notes?: readonly string[];
  readonly lines: readonly ShowLine[];
}
export interface ShowPart {
  readonly title: string;
  /** Its number in a songbook. */
  readonly number?: string;
  /** A slot of an hour: the word the app translates (`liturgy.slots.*`), and what the owner says it is. */
  readonly slot?: string; readonly explanation?: string;
  /** Without steps: only sheet music. */
  readonly steps: readonly ShowStep[];
  /** Its sheet music: places in `ShowDoc.sheets`. */
  readonly sheets?: readonly number[];
}
/** One page as it travels: a sealed file beside the session. */
export interface ShowPage { readonly id: string; readonly w: number; readonly h: number; readonly mime: string; readonly size: number }
/** `raw`: a file the app cannot draw as pages, sent as it is because whoever sent it wanted so (one „page", without a size on the paper). */
export interface ShowSheet { readonly title: string; readonly label?: string; readonly raw?: true; readonly pages: readonly ShowPage[] }
export interface ShowDoc {
  readonly v: 1; readonly title: string; readonly language: string; readonly parts: readonly ShowPart[];
  readonly sheets?: readonly ShowSheet[];
  /** It begins with the sheet music, not with the words: a score or a piece of the Library. */
  readonly first?: 'sheet';
  /** Everybody goes through it at their own pace: nobody leads. */
  readonly own?: true;
}
export interface SheetPlace { readonly sheet: number; readonly page: number }
export interface Place { readonly part: number; readonly step: number; readonly line: number }
export const START: Place = { part: 0, step: 0, line: 0 };

const EXCHANGE: readonly ResourceType[] = ['dialog', 'versicle', 'responsory', 'intercessions', 'response'];

/** A paragraph as its sentences: where a long one is divided, it is divided after a sentence. */
function sentences(line: Line): ShowLine[] {
  const out: ShowLine[] = [];
  let open: ShowSeg[] = [];
  const close = () => { if (open.length > 0) out.push({ segs: open, ...(out.length > 0 ? { flow: true } : {}), ...(line.role === undefined || out.length > 0 ? {} : { role: line.role }) }); open = []; };
  for (const s of line.segs) {
    const pieces = s.text.replace(/\s+/g, ' ').match(/[^.!?…]+(?:[.!?…]+[”"»’)\]]*|$)\s*|[.!?…]+[”"»’)\]]*\s*/g) ?? [s.text];
    pieces.forEach((p, i) => {
      const text = p.trim();
      if (text === '') return;
      const last = i === pieces.length - 1;
      open.push({ text, ...(last && s.mark !== undefined ? { mark: s.mark } : {}), ...(i === 0 && s.cross ? { cross: true } : {}), ...(s.style === undefined ? {} : { style: s.style }) });
      /* „św. Jana", „3. dnia": after a short word or before a small letter the sentence goes on. */
      const next = pieces[i + 1]?.trim() ?? '';
      if (/[.!?…][”"»’)\]]*$/.test(text) && !(next !== '' && /^[\p{Ll}\d]/u.test(next)) && !/(?:^|\s)\S{1,3}\.$/u.test(text)) close();
    });
  }
  close();
  /* Pieces of one sentence that the match divided are one segment again. */
  return out.map((l) => ({ ...l, segs: l.segs.reduce<ShowSeg[]>((all, s) => { const b = all[all.length - 1]; if (b !== undefined && b.mark === undefined && !s.cross && b.style === s.style) all[all.length - 1] = { ...b, text: `${b.text} ${s.text}`, ...(s.mark === undefined ? {} : { mark: s.mark }) }; else all.push(s); return all; }, []) })); // i18n-ignore — the words of the text itself
}
const plainLine = (l: Line): ShowLine => ({ segs: l.segs.map((s) => ({ ...s, text: s.text.replace(/\s+/g, ' ').trim() })), ...(l.second ? { second: true } : {}), ...(l.role === undefined ? {} : { role: l.role }) });
/** A line whose text still holds blank lines (a reading nobody divided) as its paragraphs. */
const paragraphsOf = (l: Line): Line[] => {
  const out: Line['segs'][number][][] = [[]];
  for (const s of l.segs) s.text.split(/\n\s*\n/).forEach((p, i, all) => { if (i > 0) out.push([]); if (p.trim() !== '') out[out.length - 1].push(i === all.length - 1 ? { ...s, text: p } : { ...s, text: p, mark: undefined }); });
  return out.filter((x) => x.length > 0).map((segs) => ({ ...l, segs }));
};
const same = (a: ShowStep, b: ShowStep) => a.refrain === b.refrain && JSON.stringify(a.lines) === JSON.stringify(b.lines);

/** The lines of one text as steps. */
export function stepsOf(lines: readonly Line[], type: ResourceType): ShowStep[] {
  const mode = modeOf(type), exchange = EXCHANGE.includes(type) || (mode === 'prose' && lines.some((l) => l.role !== undefined));
  const steps: { -readonly [K in keyof ShowStep]: ShowStep[K] }[] = [];
  let notes: string[] = [];
  for (const line of mode === 'prose' && !exchange ? lines.flatMap((l) => (l.kind === 'text' ? paragraphsOf(l) : [l])) : lines) {
    if (line.kind !== 'text') { if (line.kind !== 'source') notes.push(line.segs.map((s) => s.text).join(' ')); continue; }
    const open = steps[steps.length - 1];
    const fresh = open === undefined || exchange || mode === 'prose' || notes.length > 0 || line.gap === 'stanza' || (mode === 'verse' && line.gap === 'line');
    const shown = mode === 'prose' && !exchange ? sentences(line) : [plainLine(line)];
    if (!fresh) { open.lines = [...open.lines, ...shown]; if (open.label === undefined && line.verse !== undefined) open.label = line.verse; continue; }
    steps.push({ lines: shown, ...(line.verse === undefined ? {} : { label: line.verse }), ...(line.refrain ? { refrain: true } : {}), ...(type === 'antiphon' ? { antiphon: true } : {}), ...(notes.length > 0 ? { notes } : {}) });
    notes = [];
  }
  return steps;
}
/** Which stanzas only return: the refrain, and an antiphon said again. */
const returning = (steps: readonly ShowStep[]): ShowStep[] => steps.map((s, k) => { const first = s.refrain || s.antiphon ? steps.findIndex((o) => same(o, s)) : k; return first < k ? { ...s, again: first } : s; });

/** One text — a song with only the stanzas chosen for it (`stanzas`: their numbers as printed, or counted from 1; the refrain always stays). */
export function partOfText(r: TextResource, options: { readonly look?: (id: string) => TextResource | undefined; readonly stanzas?: readonly string[]; readonly units?: readonly Unit[]; readonly number?: string; readonly title?: string; readonly layout?: string } = {}): ShowPart {
  const { look, stanzas, units } = options;
  const song = modeOf(r.resource_type) === 'stanza';
  const intro: Line[] = r.intro_formula === undefined ? [] : [{ kind: 'text', role: 'presider', segs: [{ text: r.intro_formula, style: 'bold' }] }];
  const lines = song && stanzas !== undefined && stanzas.length > 0 ? songLines(r, chosenStanzas(r, stanzas), { notes: r.notes })
    : units !== undefined ? unitLines(r.text, units, modeOf(r.resource_type), { notes: r.notes, choir: inStanzas(layoutOf(r)) ? 'none' : 1 })
    : resourceLines(r, { look, ...(options.layout === undefined ? {} : { layout: options.layout }) });
  return { title: options.title ?? r.title, ...(options.number === undefined ? {} : { number: options.number }), steps: returning([...(intro.length > 0 ? stepsOf(intro, 'dialog') : []), ...stepsOf(lines, r.resource_type)]) };
}
/** What the stanzas of a song are called: the number printed, else counted. */
export const stanzaNames = (r: TextResource): string[] => { let n = 0; return stanzasOf(layoutOf(r)).filter((s) => !s.refrain).map((s) => { n += 1; return (s.label ?? String(n)).replace(/\.$/, ''); }); };
export function chosenStanzas(r: TextResource, wanted: readonly string[]): Unit[] {
  const names = stanzaNames(r), want = new Set(wanted.map((w) => w.trim().replace(/\.$/, '')));
  let n = 0;
  return stanzasOf(layoutOf(r)).filter((s) => s.refrain || want.has(names[n++])).flatMap((s) => [...s.units.slice(0, -1), { ...s.units[s.units.length - 1], end: 'stanza' as const }]);
}

/** A composed hour: every place that shows something is a part; antiphon, psalm, doxology, antiphon follow one another in it. */
export function partsOfHour(c: Composition, types: (id: string) => ResourceType | undefined): ShowPart[] {
  return c.slots.filter((s) => s.parts.length > 0).map((s) => ({
    title: s.label, slot: s.label, ...(s.explanation === undefined ? {} : { explanation: s.explanation }),
    steps: returning(s.parts.flatMap((p) => stepsOf(p.lines, p.kind === 'antiphon' || p.kind === 'antiphon_repeat' ? 'antiphon' : p.kind === 'doxology' ? 'doxology' : types(p.resourceId) ?? 'other')))
  })).filter((p) => p.steps.length > 0);
}

/* -- Going through it ------------------------------------------------------------------------------- */

export const firstWordsOf = (s: ShowStep, count = 7): string => { const words = s.lines.flatMap((l) => l.segs.flatMap((x) => x.text.split(' '))); return `${words.slice(0, count).join(' ').replace(/[,;:]$/, '')}${words.length > count ? ' …' : ''}`; }; // i18n-ignore — the words of the text itself
export function stepAfter(doc: ShowDoc, at: Place, by: 1 | -1): Place | null {
  const step = at.step + by;
  if (doc.parts[at.part]?.steps[step] !== undefined) return { part: at.part, step, line: 0 };
  const part = at.part + by, next = doc.parts[part];
  return next === undefined ? null : { part, step: by === 1 ? 0 : Math.max(0, next.steps.length - 1), line: 0 };
}
/** 2026-12-28 — on and back for who leads: through the words, or through the pages of the sheet music and then to the next part. */
export interface Where { readonly place: Place; readonly sheet: SheetPlace | null }
export function whereAfter(doc: ShowDoc, at: Where, by: 1 | -1): Where | null {
  const begin = (part: number, words: Place | null): Where | null => {
    const p = doc.parts[part], s = p?.sheets?.[0];
    if (p === undefined) return null;
    if (s !== undefined && (at.sheet !== null || p.steps.length === 0)) return { place: { part, step: 0, line: 0 }, sheet: { sheet: s, page: by === 1 ? 0 : Math.max(0, (doc.sheets?.[s]?.pages.length ?? 1) - 1) } };
    return { place: words ?? { part, step: 0, line: 0 }, sheet: null };
  };
  if (at.sheet !== null) {
    const page = at.sheet.page + by;
    return doc.sheets?.[at.sheet.sheet]?.pages[page] !== undefined ? { place: at.place, sheet: { sheet: at.sheet.sheet, page } } : begin(at.place.part + by, null);
  }
  const to = stepAfter(doc, at.place, by);
  return to === null ? null : to.part === at.place.part ? { place: to, sheet: null } : begin(to.part, to);
}
export const placeIn = (doc: ShowDoc, p: Place): Place => {
  const part = Math.max(0, Math.min(doc.parts.length - 1, p.part)), steps = doc.parts[part]?.steps ?? [];
  const step = Math.max(0, Math.min(steps.length - 1, p.step));
  return { part, step, line: Math.max(0, Math.min((steps[step]?.lines.length ?? 1) - 1, p.line)) };
};
export const samePlace = (a: Place, b: Place): boolean => a.part === b.part && a.step === b.step && a.line === b.line;
