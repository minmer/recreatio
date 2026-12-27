/**
 * 2026-12-25, per voice since 2026-12-27 — FINISHED VOICES IN THE LIBRARY (documentation/CANTORIUM.md "Publishing", LIBRARY.md „Voices of a
 * recording"). The song has ONE recording in a Library (a `work` with `workType: "recording"`); every published track is a line in it, a
 * ready mix may stand beside them. Publishing a track again replaces exactly its line; its old files go.
 *
 * WHERE A VOICE STANDS: once, in the widest circle it may stand in. Where a wider circle holds the recording of the song, a narrower
 * Library keeps only an addition to it (`library/additions.ts`), and the wider one learns nothing of that. So publishing a voice into
 * another circle of the same song MOVES its line there (outwards and back), in one save with this session. The Library says nothing about
 * the Cantorium; the session remembers which line is whose (`SessionDoc.published`).
 *
 * A VOICE IS A PERSON: into a public area it goes only when everybody heard in it said yes (`VoiceDoc.consent`), under the name they
 * agreed to; a child never has a name outside the studio's area. The service keeps the list (`library/voices/consent.ts`).
 *   publishVoices(…)    lines out, replaced, or moved to another circle        takeOut(…)    lines out of every Library again
 *   withdrawSinger(…)   one singer out of everything public, files included
 */

import { newId } from '../../core/ids';
import { ADDITION_KIND, additionData, additionsTo, ownAddition } from '../../library/additions';
import { ids, itemsOf, str, type EntryData } from '../../library/libraryKinds';
import { loadedStores, saveTogether, type LibraryStore } from '../../library/libraryStore';
import { planMoveIn, planMoveOut, leaveLinksOut, behindAddition } from '../../library/movePlan';
import { mediaOf } from '../../library/music';
import { declareMixed, declareVoices, singerTag, withdrawVoices } from '../../library/voices/consent';
import { isVoiceItem } from '../../library/voices/lines';
import type { MediaRef } from '../../cogita/schema';
import { FLAC_CODEC, audioFile, listeningFile, type AudioCodec } from './audio';
import { mustGet, saveOf, studioIndex, StudioError, type StudioIndex } from './docs';
import { finishedAudio, finishedState } from './finished';
import { SESSION, VOICE, type PublishedIn, type SessionDoc, type TrackDoc, type VoiceDoc } from './model';

type Item = Record<string, unknown>;

/** A Library as publishing sees it. */
export interface Place {
  readonly store: LibraryStore;
  /** Everybody reads it, without an account. */
  readonly everyone: boolean;
  readonly writes: boolean;
  /** It lies in the studio's own area. */
  readonly home: boolean;
}

/** Whether a circle is wider than another (`circles.ts`, or everybody reads the one and not the other). */
export type Wider = (a: LibraryStore, b: LibraryStore) => boolean;

const low = (s: string): string => s.toLowerCase();
const recording = (store: LibraryStore, id: string) => { const e = store.own(id); return e?.kind === 'work' ? e : undefined; };

/* -- Who and under which name ------------------------------------------------------------------------------------------------------------- */

/** Everybody heard in a finished voice; `undefined`: somebody nobody named. */
export function singersOf(index: StudioIndex, trackId: string): (string | undefined)[] {
  const track = index.tracks.get(trackId)?.doc, f = track?.finished;
  const all = [...new Set([...(f?.singers ?? []), ...(f?.sung.voice === undefined ? [] : [f.sung.voice])])];
  return all.length > 0 ? all : [track?.voice];
}

/** Whose voice it is before all. */
export const mainSinger = (track: TrackDoc): string | undefined => track.finished?.sung.voice ?? track.voice;

/** Those of them who were not asked, or said no (`undefined`: a singer without a profile, who cannot be asked). */
export const notAgreed = (index: StudioIndex, tracks: readonly string[]): (string | undefined)[] =>
  [...new Set(tracks.flatMap((id) => singersOf(index, id)))].filter((v) => v === undefined || index.voices.get(v)?.doc.consent?.yes !== true);

/** The name of a singer in a place: public as agreed, a child's nowhere but at home. Pure. */
export function shownName(voice: VoiceDoc | undefined, to: Pick<Place, 'everyone' | 'home'>): string {
  const name = voice?.name.trim() ?? '';
  if (voice === undefined || name === '' || (voice.child === true && (to.everyone || !to.home))) return '';
  if (!to.everyone) return name;
  const as = voice.consent?.yes === true ? voice.consent.name : 'none';
  return as === 'full' ? name : as === 'first' ? name.split(/\s+/)[0]! : '';
}

/** A row's own name must not say what the singer did not want said („Alto Anna" → „Alto"). Pure. */
export function nameWithout(label: string, singer: string, shown: string): string {
  const hidden = singer.split(/\s+/).filter((w) => w.length > 1 && !shown.split(/\s+/).includes(w)).map(low);
  return hidden.length === 0 ? label : label.split(/(\s+|[-–·,()]+)/).filter((w) => !hidden.includes(low(w))).join('').replace(/\s+/g, ' ').replace(/^[\s\-–·,()]+|[\s\-–·,()]+$/g, '');
}

/* -- Lines ---------------------------------------------------------------------------------------------------------------------------------- */

/** The id of a track's line: the same in every circle, and no hint of the session. */
export async function lineId(what: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`line:${what}`)));
  return `v${[...hash.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Suggested loudness: every voice as loud as the others (−23 LUFS alone). Pure. */
export const levelFor = (lufs: number | undefined): number => (lufs === undefined ? 0 : Math.round(Math.max(-18, Math.min(18, -23 - lufs)) * 10) / 10);

/** `m:ss` — how the Library writes a duration. Pure. */
function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
/** The tracks an entry holds: a recording's, or what an addition brings to one. */
export function tracksIn(entry: { readonly kind: string; readonly data: EntryData } | undefined): Item[] {
  if (entry === undefined) return [];
  return entry.kind === ADDITION_KIND ? itemsOf(record(entry.data.items), 'tracks') : itemsOf(entry.data, 'tracks');
}
const withTracks = (kind: string, data: EntryData, tracks: readonly Item[]): EntryData => {
  if (kind !== ADDITION_KIND) return { ...data, tracks: [...tracks] };
  return additionData(str(data, 'of'), { fields: record(data.fields), items: { ...record(data.items), tracks: [...tracks] } as Record<string, unknown[]>, fill: record(data.fill), note: str(data, 'note') });
};
const bare = (kind: string, data: EntryData): boolean => kind === ADDITION_KIND && Object.keys(additionData('', { fields: record(data.fields), items: record(data.items) as Record<string, unknown[]>, fill: record(data.fill), note: str(data, 'note') })).length === 1;
const filesOf = (items: readonly Item[]): MediaRef[] => items.flatMap((i) => [mediaOf(i.file), mediaOf(i.listen)].flatMap((f) => (f === null ? [] : [f])));

/** Recordings published before voices had lines carry the singers' names among the performers: a singer who goes, goes there too. */
function withoutPerformer(data: EntryData, name: string): EntryData {
  const had = ids(data, 'performers'), left = had.filter((n) => name === '' || low(n.trim()) !== low(name));
  if (left.length === had.length) return data;
  const { performers: _p, ...rest } = data;
  void _p;
  return left.length === 0 ? rest : { ...rest, performers: left };
}

/* -- Where the song stands ------------------------------------------------------------------------------------------------------------------ */

export interface Standing { readonly row: PublishedIn; readonly place: Place }

/** The entries of this session's song that are there, one per Library (of several older ones the newest). */
export function standings(session: SessionDoc, places: readonly Place[]): Standing[] {
  return places.flatMap((place) => {
    const rows = (session.published ?? []).filter((r) => low(r.libraryId) === low(place.store.libraryId) && place.store.own(r.entryId) !== undefined);
    const best = rows.find((r) => r.lines !== undefined) ?? rows[rows.length - 1];
    return best === undefined ? [] : [{ row: best, place }];
  });
}

/** The line of a track, wherever it stands now. */
export function lineOf(session: SessionDoc, places: readonly Place[], trackId: string): { readonly at: Standing; readonly item: Item } | null {
  for (const at of standings(session, places)) {
    const id = at.row.lines?.[trackId], item = id === undefined ? undefined : tracksIn(at.place.store.own(at.row.entryId)).find((i) => str(i, 'id') === id);
    if (item !== undefined) return { at, item };
  }
  return null;
}

const rowsWith = (session: SessionDoc, next: readonly PublishedIn[]): SessionDoc => {
  const keys = new Set(next.map((r) => `${low(r.libraryId)}/${r.entryId}`));
  /* An addition that holds nothing of this session any more (it may be another session's too) is forgotten here. */
  const all = [...(session.published ?? []).filter((r) => !keys.has(`${low(r.libraryId)}/${r.entryId}`)), ...next].filter((r) => r.of === undefined || r.mix !== undefined || r.lines === undefined || Object.keys(r.lines).length > 0);
  const { published: _was, ...rest } = session;
  void _was;
  return all.length === 0 ? rest : { ...rest, published: all };
};
const withoutRow = (session: SessionDoc, row: PublishedIn): SessionDoc => rowsWith({ ...session, published: (session.published ?? []).filter((r) => r.entryId !== row.entryId || low(r.libraryId) !== low(row.libraryId)) }, []);
const sessionNow = (studio: LibraryStore, id: string): SessionDoc => mustGet(studioIndex(studio).sessions, id).doc;

/** The recording moves to a wider circle: it keeps its id, all it held stays behind as this circle's addition; then the voices follow one by one. */
async function openOut(studio: LibraryStore, sessionId: string, from: Standing, to: Place): Promise<Standing> {
  const store = from.place.store, entry = store.own(from.row.entryId)!;
  const plan = planMoveOut(entry), { tracks: _t, files: _f, performers: _p, ...keep } = plan.keep;
  void _t; void _f; void _p;
  /* Links whose thing readers over there cannot open stay behind too. */
  const closed = ['piece', 'score', 'composers', 'albums'].flatMap((key) => ids(keep, key)).filter((id) => to.store.own(id) === undefined);
  const cut = leaveLinksOut({ ...plan, keep, items: { ...plan.items, tracks: itemsOf(entry.data, 'tracks'), ...(entry.data.files === undefined ? {} : { files: itemsOf(entry.data, 'files') }) } }, closed);
  const had = ownAddition(store, entry.id);
  const left = await store.save({ ...(had === undefined ? {} : { id: had.id }), kind: ADDITION_KIND, data: behindAddition(entry.id, cut, had?.data) });
  try { await store.moveTo(entry.id, to.store, { kind: 'work', data: cut.keep }); } catch (e) { if (had === undefined) await store.saveAll([], undefined, [left.id], undefined, { keepFiles: true }).catch(() => undefined); throw e; }
  const at = new Date().toISOString();
  const out: PublishedIn = { libraryId: to.store.libraryId, entryId: entry.id, at, lines: {}, ...(from.row.made === undefined ? {} : { made: true }) };
  const { made: _m, ...row } = from.row;
  void _m;
  const now = withoutRow(sessionNow(studio, sessionId), from.row);
  await studio.save(saveOf(sessionId, SESSION, rowsWith(now, [out, { ...row, entryId: left.id, of: entry.id }])));
  return { row: out, place: to };
}

const OURS: ReadonlySet<string> = new Set(['workType', 'title', 'tracks', 'year', 'piece', 'score', 'scoreFile', 'duration', 'voicing']);

/** A recording of ours that holds no voice any more goes back into the circle that still adds to it; without one it goes away. */
async function closeEmpty(studio: LibraryStore, sessionId: string, places: readonly Place[]): Promise<void> {
  for (const at of standings(sessionNow(studio, sessionId), places)) {
    const { store } = at.place, entry = recording(store, at.row.entryId);
    if (at.row.made !== true || at.row.of !== undefined || entry === undefined || !at.place.writes || itemsOf(entry.data, 'tracks').length + itemsOf(entry.data, 'files').length > 0) continue;
    const inner = standings(sessionNow(studio, sessionId), places).find((x) => x.row.of === entry.id && x.place.writes);
    const now = withoutRow(sessionNow(studio, sessionId), at.row);
    if (inner === undefined) {
      /* Only what publishing wrote itself goes; words added by hand, or another circle's additions, keep it there. */
      if (Object.keys(entry.data).some((k) => !OURS.has(k)) || additionsTo(entry.id, loadedStores()).length > 0) continue;
      await store.saveAll([], undefined, [entry.id]);
      await studio.save(saveOf(sessionId, SESSION, now));
      continue;
    }
    const joined = inner.place.store.own(inner.row.entryId)!;
    await store.moveTo(entry.id, inner.place.store, { kind: 'work', data: planMoveIn(entry, joined).data });
    await inner.place.store.saveAll([], undefined, [joined.id], undefined, { keepFiles: true });
    const { of: _of, ...row } = inner.row;
    void _of;
    await studio.save(saveOf(sessionId, SESSION, rowsWith(withoutRow(now, inner.row), [{ ...row, entryId: entry.id, made: true }])));
  }
}

/* -- Publishing ------------------------------------------------------------------------------------------------------------------------------ */

/** A finished voice of the base heard in a mix; `old`: the mix holds an earlier version of it. */
export interface MixedVoice { readonly file: MediaRef; readonly name: string; readonly old?: boolean }

export interface PublishInput {
  readonly session: string;
  /** The finished tracks that go out. */
  readonly tracks: readonly string[];
  /** The recording of the song to add to (a wider circle's, or one that is there already); absent: this session's own, else a new one. */
  readonly base?: { readonly place: Place; readonly recording: string };
  readonly title?: string;
  /** The written voice of a track in words (default: the row's name). */
  readonly voiceName?: (track: TrackDoc) => string;
  /** … when nothing else may be said of it. */
  readonly unnamed: string;
  readonly piece?: string | null;
  readonly year?: string;
  readonly voicing?: string;
  /** A ready mix beside the voices, the tracks heard in it, and the finished voices of the base (the files as they stand there now). */
  readonly mix?: { readonly channels: readonly Float32Array[]; readonly sr: number; readonly label: string; readonly tracks: readonly string[]; readonly voices?: readonly MixedVoice[] };
  /** Older tracks of the recording to take out (ids of its items). */
  readonly dropOld?: readonly string[];
  readonly codec?: AudioCodec;
  readonly onProgress?: (done: number, total: number) => void;
}

/** What readers of a place can open of the session's sheet music: the piece, the score and its file. */
function musicLinks(session: SessionDoc, to: LibraryStore): EntryData {
  const link = session.score?.library, score = link === undefined ? undefined : to.own(link.entryId);
  if (link === undefined || score === undefined) return {};
  if (score.data.workType === 'piece') return { piece: score.id };
  const piece = str(score.data, 'piece');
  return { ...(piece === '' || to.own(piece) === undefined ? {} : { piece }), score: score.id, scoreFile: link.fileId };
}

/** PUBLISH OR MOVE VOICES. `places`: every Library the session's song stands in, and the one it goes to. Returns the entry they lie in now. */
export async function publishVoices(studio: LibraryStore, to: Place, places: readonly Place[], wider: Wider, input: PublishInput): Promise<{ readonly entryId: string; readonly recording: string }> {
  const codec = input.codec ?? FLAC_CODEC, index = studioIndex(studio), at = new Date().toISOString();
  const all = [to, ...places.filter((p) => low(p.store.libraryId) !== low(to.store.libraryId))];
  const tracks = input.tracks.map((id) => { const track = mustGet(index.tracks, id); if (track.doc.finished === undefined || finishedState(index, id).kind === 'none') throw new StudioError('notFinished', { name: track.doc.name }); return track; });
  if (to.everyone && notAgreed(index, [...input.tracks, ...(input.mix?.tracks ?? [])]).length > 0) throw new StudioError('noConsent');
  /* A voice goes no further than its own circle through a mix; an old version of it, perhaps taken back by its singer, goes nowhere. */
  for (const v of input.mix?.voices ?? []) {
    if (v.old === true) throw new StudioError('voiceOld', { name: v.name });
    const home = all.find((p) => low(p.store.libraryId) === low(v.file.library ?? ''));
    if (home === undefined || !(home === to || home.everyone || wider(home.store, to.store))) throw new StudioError('voiceInside', { name: v.name });
  }
  let session = sessionNow(studio, input.session);
  for (const t of tracks) {
    const has = lineOf(session, all, t.id);
    if (has !== null && !has.at.place.writes && has.at.place !== to) throw new StudioError('publishedElsewhere', { name: t.doc.name });
  }

  /* Where they go: this Library's entry of the song; an addition to a wider circle's recording; the recording opened outwards; or a new one. */
  let own = standings(session, all).find((s) => s.place === to) ?? null;
  const others = standings(session, all).filter((s) => s.place !== to && s.row.of === undefined && recording(s.place.store, s.row.entryId) !== undefined);
  const narrower = own === null && input.base === undefined ? others.find((s) => s.row.lines !== undefined && s.place.writes && wider(to.store, s.place.store)) : undefined;
  if (narrower !== undefined) { own = await openOut(studio, input.session, narrower, to); session = sessionNow(studio, input.session); }
  const outer = own !== null ? undefined : input.base !== undefined && low(input.base.place.store.libraryId) !== low(to.store.libraryId)
    ? { store: input.base.place.store, id: input.base.recording } : input.base === undefined ? others.filter((s) => wider(s.place.store, to.store)).map((s) => ({ store: s.place.store, id: s.row.entryId }))[0] : undefined;
  const entry = own !== null ? to.store.own(own.row.entryId) : outer !== undefined ? ownAddition(to.store, outer.id) : input.base !== undefined ? recording(to.store, input.base.recording) : undefined;
  const kind = entry?.kind ?? (outer === undefined ? 'work' : ADDITION_KIND);
  const lines: Record<string, string> = { ...(own?.row.lines ?? {}) }, made: MediaRef[] = [], fresh: Item[] = [];
  const total = tracks.length * 3 + (input.mix === undefined ? 0 : 3) + 1;
  let done = 0;
  const step = () => { done += 1; input.onProgress?.(done, total); };
  const put = async (file: File): Promise<MediaRef> => { const ref = await to.store.upload(file); made.push(ref); step(); return ref; };
  /* The service hears of every singer in a file before the line stands in a public place. */
  const declare = async (files: readonly MediaRef[], singers: readonly (string | undefined)[]) => {
    if (to.everyone) for (const v of singers) if (v !== undefined) await declareVoices(to.store.libraryId, await singerTag(studio.libraryId, v), files.map((f) => f.file));
    step();
  };
  try {
    for (const t of tracks) {
      const f = t.doc.finished!, voice = index.voices.get(mainSinger(t.doc) ?? '')?.doc, singer = shownName(voice, to);
      const blob = await studio.fileBlob(f.file);
      if (blob === null) throw new StudioError('audioUnopenable');
      const file = await put(new File([blob], `voice.${codec.ext}`, { type: codec.mime }));
      const listen = await put(await listeningFile([await finishedAudio(studio, f, codec)], 'voice'));
      await declare([file, listen], singersOf(index, t.id));
      const id = session.published?.flatMap((r) => r.lines?.[t.id] ?? [])[0] ?? await lineId(t.id);
      const called = nameWithout(input.voiceName?.(t.doc) ?? t.doc.name, voice?.name ?? '', singer) || input.unnamed;
      lines[t.id] = id;
      fresh.push({
        id, label: [called, singer].filter((x) => x !== '').join(' · '), role: 'part', file, voice: called, ...(f.sung.part === undefined ? {} : { part: `${f.sung.part.partId}/${f.sung.part.voice}` }),
        ...(singer === '' ? {} : { singer }), ...((f.sung.transpose ?? 0) === 0 ? {} : { transpose: f.sung.transpose }), date: f.at.slice(0, 10), gain: levelFor(f.lufs), listen,
        lead: Math.max(0, -f.from), seconds: f.to - f.from
      });
    }
    let mix = own?.row.mix;
    if (input.mix !== undefined) {
      const m = input.mix, file = await put(await audioFile(m.channels, m.sr, 24, 'mix', codec)), listen = await put(await listeningFile(m.channels, 'mix'));
      await declare([file, listen], [...new Set(m.tracks.flatMap((id) => singersOf(index, id)))]);
      /* Who sings in the voices of the base only the service can tell: they are in this mix too, and can take it away. */
      if (to.everyone && (m.voices ?? []).length > 0) await declareMixed(to.store.libraryId, [file.file, listen.file], m.voices!.map((v) => v.file.file));
      mix = await lineId(`mix:${input.session}`);
      fresh.unshift({ id: mix, label: m.label, role: 'whole', file, sung: 'yes', date: at.slice(0, 10), listen, seconds: m.channels[0]!.length / m.sr });
    }

    /* One save: the lines here, out of the circle they stood in, and the session. */
    const freshIds = new Set(fresh.map((i) => str(i, 'id'))), out = new Set(input.dropOld ?? []);
    const had = tracksIn(entry), gone: { place: Place; items: Item[] }[] = [{ place: to, items: had.filter((i) => freshIds.has(str(i, 'id')) || out.has(str(i, 'id'))) }];
    const kept = had.filter((i) => !out.has(str(i, 'id'))), now = [...kept.map((i) => fresh.find((x) => x.id === i.id) ?? i), ...fresh.filter((x) => !kept.some((i) => i.id === x.id))];
    const base: EntryData = entry?.data ?? (kind === ADDITION_KIND ? { of: low(outer!.id) } : {
      workType: 'recording', title: input.title?.trim() || session.title, year: input.year ?? String(new Date().getFullYear()),
      ...musicLinks(session, to.store), ...(input.piece === undefined ? {} : input.piece === null ? { piece: undefined } : { piece: input.piece }), ...(input.voicing === undefined ? {} : { voicing: input.voicing }),
      duration: durationText(Math.max(...fresh.map((i) => Number(i.seconds) - Number(i.lead ?? 0))))
    });
    const data = withTracks(kind, base, now);
    const parts = [], rows: PublishedIn[] = [];
    let after = session;
    for (const s of standings(session, all)) {
      if (s.place === to || s.row.lines === undefined) continue;
      const moving = Object.keys(s.row.lines).filter((id) => input.tracks.includes(id)), mixMoves = input.mix !== undefined && s.row.mix !== undefined;
      if (moving.length === 0 && !mixMoves) continue;
      const e = s.place.store.own(s.row.entryId)!, leaving = new Set([...moving.map((id) => s.row.lines![id]!), ...(mixMoves ? [s.row.mix!] : [])]), was = tracksIn(e);
      const stay = was.filter((i) => !leaving.has(str(i, 'id'))), next = withTracks(e.kind, e.data, stay);
      gone.push({ place: s.place, items: was.filter((i) => leaving.has(str(i, 'id'))) });
      const empty = bare(e.kind, next);
      parts.push(await s.place.store.prepareSave(empty ? [] : [{ id: e.id, kind: e.kind, data: next }], empty ? [e.id] : [], undefined, { keepFiles: true }));
      const { mix: _mix, ...row } = s.row;
      void _mix;
      if (empty) after = withoutRow(after, s.row);
      else rows.push({ ...row, ...(s.row.mix === undefined || mixMoves ? {} : { mix: s.row.mix }), lines: Object.fromEntries(Object.entries(s.row.lines).filter(([id]) => !moving.includes(id))) });
    }
    const id = entry?.id ?? newId(), written = await to.store.prepareSave([{ id, kind, data }], [], undefined, { keepFiles: true });
    rows.push({
      libraryId: to.store.libraryId, entryId: id, at, lines, ...(kind === ADDITION_KIND ? { of: str(data, 'of') } : {}),
      ...(own?.row.made === true || (entry === undefined && kind === 'work') ? { made: true as const } : {}), ...(mix === undefined ? {} : { mix })
    });
    await saveTogether([written, ...parts, await studio.prepareSave([saveOf(input.session, SESSION, rowsWith(after, rows))])]);
    made.length = 0;
    step();
    for (const g of gone) await g.place.store.removeFiles(filesOf(g.items)).catch(() => undefined);
    await closeEmpty(studio, input.session, all).catch(() => undefined);
    const stands = standings(sessionNow(studio, input.session), all).find((s) => s.place === to)?.row;
    return { entryId: stands?.entryId ?? id, recording: stands?.of ?? stands?.entryId ?? id };
  } catch (e) {
    await to.store.removeFiles(made).catch(() => undefined);
    throw e;
  }
}

/* -- Out again ------------------------------------------------------------------------------------------------------------------------------- */

/** Lines (and mixes) out of the entries of a session's song, in one save; their files go. `where`: only from these places. */
async function linesOut(studio: LibraryStore, sessionId: string, places: readonly Place[], where: (p: Place) => boolean, takes: (item: Item, row: PublishedIn) => boolean, name = ''): Promise<number> {
  const session = sessionNow(studio, sessionId), parts = [], gone: { store: LibraryStore; items: Item[] }[] = [];
  let after = session;
  for (const s of standings(session, places)) {
    if (!where(s.place) || !s.place.writes) continue;
    const e = s.place.store.own(s.row.entryId)!, was = tracksIn(e), leaving = was.filter((i) => takes(i, s.row));
    if (leaving.length === 0) continue;
    const left = new Set(leaving.map((i) => str(i, 'id'))), stay = was.filter((i) => !left.has(str(i, 'id'))), next = withTracks(e.kind, withoutPerformer(e.data, name), stay);
    const empty = bare(e.kind, next);
    parts.push(await s.place.store.prepareSave(empty ? [] : [{ id: e.id, kind: e.kind, data: next }], empty ? [e.id] : [], undefined, { keepFiles: true }));
    gone.push({ store: s.place.store, items: leaving });
    const { mix, ...row } = s.row;
    after = empty ? withoutRow(after, s.row) : rowsWith(after, [{ ...row, ...(mix === undefined || left.has(mix) ? {} : { mix }), ...(row.lines === undefined ? {} : { lines: Object.fromEntries(Object.entries(row.lines).filter(([, id]) => !left.has(id))) }) }]);
  }
  if (parts.length === 0) return 0;
  await saveTogether([...parts, await studio.prepareSave([saveOf(sessionId, SESSION, after)])]);
  for (const g of gone) await g.store.removeFiles(filesOf(g.items)).catch(() => undefined);
  await closeEmpty(studio, sessionId, places).catch(() => undefined);
  return gone.reduce((n, g) => n + g.items.length, 0);
}

/** A track's line out of the Library again (the track itself stays as it is). */
export const takeOut = (studio: LibraryStore, sessionId: string, places: readonly Place[], trackId: string): Promise<number> =>
  linesOut(studio, sessionId, places, () => true, (item, row) => row.lines?.[trackId] !== undefined && row.lines[trackId] === str(item, 'id'));

/** What of a singer lies in public: lines and mixes, over all sessions of the studio. */
export function publicOf(studio: LibraryStore, places: readonly Place[], voice: string): { readonly session: string; readonly title: string; readonly count: number }[] {
  const index = studioIndex(studio), open = places.filter((p) => p.everyone);
  return [...index.sessions.values()].flatMap((s) => {
    const tracks = (index.tracksOf.get(s.id) ?? []).filter((t) => singersOf(index, t.id).includes(voice)).map((t) => t.id);
    const count = standings(s.doc, open).reduce((n, at) => n + tracksIn(at.place.store.own(at.row.entryId)).filter((i) => tracks.some((id) => at.row.lines?.[id] === str(i, 'id')) || (tracks.length > 0 && at.row.mix === str(i, 'id'))).length, 0);
    return count === 0 ? [] : [{ session: s.id, title: s.doc.title, count }];
  });
}

/** The singer's public lines under the name that may stand there now. */
export async function renamePublic(studio: LibraryStore, places: readonly Place[], voice: string): Promise<void> {
  const index = studioIndex(studio), profile = mustGet(index.voices, voice).doc;
  for (const place of places.filter((p) => p.everyone && p.writes)) {
    const singer = shownName(profile, place), saves = new Map<string, { kind: string; data: EntryData }>();
    for (const s of index.sessions.values()) for (const at of standings(s.doc, [place])) {
      const mine = new Set(Object.entries(at.row.lines ?? {}).filter(([id]) => { const d = index.tracks.get(id)?.doc; return d !== undefined && mainSinger(d) === voice; }).map(([, line]) => line));
      const e = saves.get(at.row.entryId) ?? place.store.own(at.row.entryId)!, was = tracksIn(e);
      if (!was.some((i) => mine.has(str(i, 'id')) && str(i, 'singer') !== singer)) continue;
      const now = was.map((i) => { if (!mine.has(str(i, 'id'))) return i; const { singer: _s, ...rest } = i; void _s; return { ...rest, ...(singer === '' ? {} : { singer }), label: [str(i, 'voice'), singer].filter((x) => x !== '').join(' · ') }; });
      saves.set(at.row.entryId, { kind: e.kind, data: withTracks(e.kind, e.data, now) });
    }
    if (saves.size > 0) await place.store.saveAll([...saves].map(([id, x]) => ({ id, ...x })), undefined, [], undefined, { keepFiles: true });
  }
}

/** ONE SINGER OUT OF EVERYTHING PUBLIC: the service takes the files away first, then the lines go. The answer of the singer is „no" from now on. */
export async function withdrawSinger(studio: LibraryStore, places: readonly Place[], voice: string, withdraw: typeof withdrawVoices = withdrawVoices): Promise<number> {
  const { files } = await withdraw(await singerTag(studio.libraryId, voice)), dead = new Set(files.map((f) => low(f.fileId)));
  const profile = mustGet(studioIndex(studio).voices, voice).doc;
  await studio.save(saveOf(voice, VOICE, { ...profile, consent: { yes: false, name: 'none', at: new Date().toISOString() } }));
  let n = 0;
  for (const s of [...studioIndex(studio).sessions.values()]) {
    const index = studioIndex(studio), mine = new Set((index.tracksOf.get(s.id) ?? []).filter((t) => singersOf(index, t.id).includes(voice)).map((t) => t.id));
    n += await linesOut(studio, s.id, places, (p) => p.everyone, (item, row) => isVoiceItem(item) && (
      filesOf([item]).some((f) => dead.has(low(f.file))) || Object.entries(row.lines ?? {}).some(([track, id]) => mine.has(track) && id === str(item, 'id'))
      || (mine.size > 0 && row.mix !== undefined && row.mix === str(item, 'id'))), profile.name.trim());
  }
  return n;
}
