const fs=require('fs');
global.rep=(f,pairs)=>{let t=fs.readFileSync(f,'utf8');const crlf=t.includes('\r\n');t=t.replace(/\r\n/g,'\n');for(const[a,b]of pairs){const n=t.split(a).length-1;if(n!==1)throw new Error(f+': '+n+' × '+a.slice(0,90));t=t.split(a).join(b)}fs.writeFileSync(f,crlf?t.replace(/\n/g,'\r\n'):t)};
const O='src/app/orbis/';
rep(O+'content/content.ts',[
["  /** The sentences, where the slide is told. `text`","  /** Somebody reads the slide, or it is about something one hears. The slide can be read without it. */\n  readonly audio?: Sound;\n  /** The sentences, where the slide is told. `text`"],
["  readonly ask: Readonly<Record<string, unknown>>;\n}","  readonly ask: Readonly<Record<string, unknown>>;\n  /** What is played with it. Without `aloud` the answer needs it (`needsEar`): then whoever cannot listen now passes the question over. */\n  readonly audio?: Sound & { readonly aloud?: true };\n}\n/** It cannot be answered without hearing it. */\nexport const needsEar = (q: Pick<QuestionContent, 'audio'>): boolean => q.audio !== undefined && q.audio.aloud !== true;"],
["/** Everything of one tower that one layer says.","/** A SOUND of a slide or a question. `package`: its path in a ZIP. Without `file` it is named and still missing. `words`: what is heard, for reading. */\nexport interface Sound extends Partial<FileRef> { readonly package: string; readonly mime: string; readonly words?: Words }\n\n/** Everything of one tower that one layer says."]]);
rep(O+'import/formats.ts',[
["  /** A text instead of the object is its `name`. */\n  readonly short?: true;","  /** A text instead of the object is its `name`, or the field named here. */\n  readonly short?: true | string;"],
["export const SLIDE: NodeSpec = {","/** A text alone is its path. */\nexport const SOUND: NodeSpec = { key: 'sound', fields: { package: { sort: 'text' }, words: { sort: 'words', clear: true } } };\nexport const ASKED_SOUND: NodeSpec = { key: 'askedSound', fields: { ...SOUND.fields, needed: { sort: 'yesNo' } } };\nexport const SLIDE: NodeSpec = {"],
["{ alt: { sort: 'words' }, package: { sort: 'text' } } }, clear: true },","{ alt: { sort: 'words' }, package: { sort: 'text' } } }, clear: true }, audio: { sort: SOUND, clear: true, short: 'package' },"],
["ask: { sort: 'ask' }, mistakes: { sort: MISTAKE, list: true } }","ask: { sort: 'ask' }, audio: { sort: ASKED_SOUND, clear: true, short: 'package' }, mistakes: { sort: MISTAKE, list: true } }"]]);
rep(O+'import/shape.ts',[
["const raw = field.short === true && typeof v === 'string' ? { name: v } : v;","const raw = field.short !== undefined && typeof v === 'string' ? { [field.short === true ? 'name' : field.short]: v } : v;"],
["readonly groups?: readonly string[]; readonly picture?: Slide['picture'] | null;","readonly audio?: DocSound | null; readonly groups?: readonly string[]; readonly picture?: Slide['picture'] | null;"],
["export interface DocPicture extends","export interface DocSound extends At { readonly package?: string; readonly words?: Words | null; /** Only at a question: `false` is only read aloud. */ readonly needed?: boolean }\nexport interface DocPicture extends"],
["readonly ask?: Readonly<Record<string, unknown>>; readonly mistakes","readonly ask?: Readonly<Record<string, unknown>>; readonly audio?: DocSound | null; readonly mistakes"]]);
rep(O+'import/findings.ts',[["  'pictureMissing', 'baseChanged',","  'pictureMissing', 'soundWaits', 'onlyByEar', 'baseChanged',"]]);
rep(O+'import/changes.ts',[
["['text', 'says', 'drawing', 'image', 'groups', 'picture'] : ['says', 'drawing', 'image', 'groups', 'picture']","['text', 'says', 'drawing', 'image', 'audio', 'groups', 'picture'] : ['says', 'drawing', 'image', 'audio', 'groups', 'picture']"],
["['direct', 'covers', 'ask', 'mistakes']","['direct', 'covers', 'ask', 'audio', 'mistakes']"]]);
rep(O+'import/question.ts',[
["    return direct.length === 0 ? null : { n, name: d.name, direct, covers, mistakes, ask };","    return direct.length === 0 ? null : { n, name: d.name, direct, covers, mistakes, ask, ...(old?.audio === undefined ? {} : { audio: old.audio }) };"],
["/** Back to JSON. */\nexport async function questionJson(q: QuestionContent, nameOf: (id: GroupId) => Promise<string>)","/** Back to JSON. `sound`: what is written for its sound. */\nexport async function questionJson(q: QuestionContent, nameOf: (id: GroupId) => Promise<string>, sound: (s: Sound) => Record<string, unknown> = soundJson)"],
["ask: q.ask, ...(mistakes","ask: q.ask, ...(q.audio === undefined ? {} : { audio: { ...sound(q.audio), ...(q.audio.aloud === true ? { needed: false } : {}) } }), ...(mistakes"],
["export const shown = (answer","export const soundJson = (s: Sound): Record<string, unknown> => ({ package: s.package, ...(s.words === undefined ? {} : { words: s.words }) });\nexport const shown = (answer"],
["import type { QuestionContent } from","import type { QuestionContent, Sound } from"]]);
rep(O+'import/export.ts',[
["questionJson(q, (g) => names.groupName(g, id))","questionJson(q, (g) => names.groupName(g, id), sound)"],
["    const slide = (s: Slide): Record<string, unknown> => ({","    const sound = (s: Sound): Record<string, unknown> => ({ ...soundJson(s), ...(this.along === undefined || s.file === undefined ? {} : { package: this.path(s.file, s.mime, s.package) }) });\n    const slide = (s: Slide): Record<string, unknown> => ({"],
["`media/slides/${at}-${s.name}`) }) } }), ...some('groups'","`media/slides/${at}-${s.name}`) }) } }), ...(s.audio === undefined ? {} : { audio: sound(s.audio) }), ...some('groups'"],
["import { percentOf, questionJson }","import { percentOf, questionJson, soundJson }"]]);
rep(O+'store/readContent.ts',[
["function slide(raw: Raw): Slide | null {","function sound(raw: unknown): Sound | null {\n  if (!isObject(raw) || (text(raw.package) === '' && text(raw.file) === '')) return null;\n  return { package: text(raw.package), mime: text(raw.mime), ...(text(raw.file) === '' ? {} : { file: text(raw.file), hash: text(raw.hash), bytes: count(raw.bytes) }), ...(raw.words == null ? {} : { words: words(raw.words) }) };\n}\n\nfunction slide(raw: Raw): Slide | null {"],
["  const its = strings(raw.groups)","  const heard = sound(raw.audio);\n  const its = strings(raw.groups)"],
["...(image === null ? {} : { image }), ...(says","...(image === null ? {} : { image }), ...(heard === null ? {} : { audio: heard }), ...(says"],
["  return {\n    n: raw.n, name: text(raw.name), direct,","  const heard = sound(raw.audio);\n  return {\n    n: raw.n, name: text(raw.name), direct,"],
["loss: losses(m.loss) } : null)), ask: raw.ask","loss: losses(m.loss) } : null)), ask: raw.ask,\n    ...(heard === null ? {} : { audio: { ...heard, ...(isObject(raw.audio) && raw.audio.aloud === true ? { aloud: true as const } : {}) } })"]]);
rep(O+'import/contents.ts',[
["      return maker.make(q, old, n, id);","      const made = await maker.make(q, old, n, id);\n      if (made === null || q.audio === undefined) return made;\n      const { audio: _, ...silent } = made, sound = q.audio === null ? undefined : await this.sound(q.audio, old?.audio, doc);\n      if (sound === undefined) return silent;\n      const aloud = q.audio?.needed === undefined ? old?.audio?.aloud === true : !q.audio.needed;\n      return { ...silent, audio: { ...sound, ...(aloud ? { aloud: true as const } : {}) } };"],
["    if (drawing !== undefined && picture !== undefined) error(","    const audio = s.audio === undefined ? old?.audio : s.audio === null ? undefined : await this.sound(s.audio, old?.audio, doc);\n    if (drawing !== undefined && picture !== undefined) error("],
["...(image === undefined ? {} : { image }), ...(says === undefined ? {} : { says }), ...(picture","...(image === undefined ? {} : { image }), ...(audio === undefined ? {} : { audio }), ...(says === undefined ? {} : { says }), ...(picture"],
["  /** What a text leads to. */",`  /** Files a document names and nobody has given yet, by document. */
  private readonly waits = new Map<number, { readonly at: string; readonly paths: string[] }>();
  /** The sound of a slide or a question: from the ZIP, else the one that is stored. Without its file it is named and waits. */
  private async sound(d: DocSound, old: Sound | undefined, doc: number): Promise<Sound | undefined> {
    const { a } = this, { error } = a.say(doc), path = d.package === undefined || d.package === '' ? old?.package ?? '' : pathOf(d.package), at = \`\${d.at}.package\`;
    if (path === '') { error(at, 'missing', { field: 'package' }); return old; }
    const mime = mimeAt(path), words = d.words === null ? undefined : d.words ?? old?.words;
    if (kindAt(mime) !== 'audio') { error(at, 'mediaKind', { name: path, mime: mime || '—', field: 'audio' }); return old; }
    const given = a.media.at(path);
    if (given !== undefined && given.size > MEDIUM_MAX) { error(at, 'mediaTooBig', { name: path, mb: Math.round(MEDIUM_MAX / 1048576) }); return old; }
    const had = old?.package === path && old.file !== undefined ? { file: old.file, hash: old.hash!, bytes: old.bytes! } : null, ref = await a.media.take(path, had ?? undefined) ?? had;
    if (ref === null) { const here = this.waits.get(doc); if (here === undefined) this.waits.set(doc, { at, paths: [path] }); else if (!here.paths.includes(path)) here.paths.push(path); }
    return { package: path, mime, ...ref, ...(words === undefined ? {} : { words }) };
  }
  private sayWaiting(): void { for (const [doc, { at, paths }] of this.waits) this.a.report.warn(doc, at, 'soundWaits', { count: paths.length, list: paths.slice(0, 12).join(', ') + (paths.length > 12 ? ' …' : '') }); }

  /** What a text leads to. */`],
["    if (core > 0) return;\n","    if (model.isOwn(id) && (d.questions ?? []).some((q) => q.audio !== undefined)) for (const g of content.groups) {\n      const asks = content.questions.filter((q) => q.direct.includes(groupId(id, g.n)) && q.direct.every((x) => towerOf(x) === id));\n      if (asks.length > 0 && asks.every(needsEar)) report.warn(doc, d.questions!.find((q) => q.name === asks[0]!.name)?.at ?? d.at, 'onlyByEar', { group: g.name });\n    }\n    if (core > 0) return;\n"]]);
