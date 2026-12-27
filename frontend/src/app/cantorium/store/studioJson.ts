/**
 * 2026-12-25 — A SESSION AS JSON AND AS ZIP (documentation/CANTORIUM.md "JSON, ZIP and MCP", order §7.3). The JSON
 * (`format: "recreatio.cantorium.session"`, version 1) holds the documents of one session — the session, its tracks, their takes
 * with edits, the mix, the voice profiles its tracks name, the takes' saved histories, the tracks' reviews (the control room's marks, answers, locks and retakes) — with every id rewritten to a stable local
 * name (`@session`, `@track-2`, `@take-2-1`, `@voice-1`) and every file named by its path in the ZIP (`files/take-2-1.flac`). The ZIP
 * (stored, `phone/zipStore.ts`) is `session.json` plus those files: the takes' FLAC as stored (bit for bit), their analysis caches
 * (optional), the room tone and the score copy. Renders are a cache and never travel.
 *
 * Import makes new ids for everything, uploads the files again (sealed, audio in pieces) and keeps every link (track order, lanes,
 * the comp, the active take, guides, the mix per track, histories); a voice profile of the same name in the target studio is used
 * instead of a copy. A take whose audio is not there is left out (a warning); everything is written in one write, and a failed write
 * takes the uploaded files away again. Links out of the studio (the score's Library entry, where a mix was published) stay as they are.
 */

import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import type { MediaRef, MediaType } from '../../cogita/schema';
import { zipStore } from '../../phone/zipStore';
import { readZip } from '../../cogita/media/zipRead';
import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import { HISTORY, MIX, REVIEW, SESSION, TAKE, TRACK, VOICE, type MixDoc, type PublishedIn, type ReviewDoc, type SessionDoc, type SungAs, type TakeDoc, type TrackDoc, type VoiceDoc } from './model';
import { mustGet, readMix, readReview, readSession, readTake, readTrack, readVoice, refOf, saveOf, studioIndex, StudioError } from './docs';
import { loadScoreFile } from './score';
import { reviewRenamed } from './review';
import { trackWithoutTake } from './takes';
import type { HistoryDoc } from './history';

const SESSION_FORMAT = 'recreatio.cantorium.session';
const SESSION_VERSION = 1;
/** The JSON inside a session ZIP. */
const SESSION_JSON = 'session.json';

/** A file as the JSON names it: its path in the ZIP. */
type FileNote = { readonly type: MediaType; readonly name?: string; readonly mime?: string };

interface SessionExport {
  readonly format: typeof SESSION_FORMAT;
  readonly version: number;
  readonly exportedAt: string;
  readonly session: SessionDoc;
  readonly tracks: Readonly<Record<string, TrackDoc>>;
  readonly takes: Readonly<Record<string, TakeDoc>>;
  readonly mix?: MixDoc;
  readonly voices: Readonly<Record<string, VoiceDoc>>;
  /** Per take name. */
  readonly histories: Readonly<Record<string, HistoryDoc>>;
  /** Per track name: marks, answers, locks and the retake list of the control room (without its undo steps). */
  readonly reviews: Readonly<Record<string, ReviewDoc>>;
  /** Per path: what the file is. */
  readonly files: Readonly<Record<string, FileNote>>;
}

/* -- Export ------------------------------------------------------------------------------------------------------------------- */

const extOf = (name: string | undefined, fallback: string): string => {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name ?? '');
  return m === null ? fallback : m[1]!.toLowerCase();
};

/** A file name made of a title (data, not words): letters and digits, the rest dashes. Pure. */
export function exportName(title: string, ext: string): string {
  const base = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[łŁ]/g, 'l').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); // i18n-ignore — a file name without diacritics
  return `${base === '' ? 'cantorium' : base}.${ext}`;
}

/**
 * THE JSON OF A SESSION and the files it names (path → the stored file). `analysis: false` leaves the analysis caches out (they are
 * made again on opening); `history: false` the undo histories. Pure over the store's index.
 */
export function exportSession(store: LibraryStore, sessionId: string, options: { readonly analysis?: boolean; readonly history?: boolean } = {}): { readonly doc: SessionExport; readonly files: ReadonlyMap<string, MediaRef> } {
  const index = studioIndex(store);
  const session = mustGet(index.sessions, sessionId);
  const names = new Map<string, string>([[sessionId, '@session']]);
  const files = new Map<string, MediaRef>();
  const notes: Record<string, FileNote> = {};
  const fileAt = (path: string, ref: MediaRef): MediaRef => {
    files.set(path, ref);
    notes[path] = { type: ref.type, ...(ref.name === undefined ? {} : { name: ref.name }), ...(ref.mime === undefined ? {} : { mime: ref.mime }) };
    return { file: path, type: ref.type, ...(ref.name === undefined ? {} : { name: ref.name }), ...(ref.mime === undefined ? {} : { mime: ref.mime }) };
  };
  const tracks = index.tracksOf.get(sessionId) ?? [];
  tracks.forEach((t, i) => {
    names.set(t.id, `@track-${i + 1}`);
    (index.takesOf.get(t.id) ?? []).forEach((k, j) => names.set(k.id, `@take-${i + 1}-${j + 1}`));
  });
  /* The profiles the tracks name, and the singer's own, which learned from the reviews. */
  const singer = tracks.some((t) => index.reviews.has(t.id)) ? [...index.voices.values()].find((v) => v.doc.singer === true)?.id : undefined;
  const voiceIds = [...new Set([...tracks.flatMap((t) => [t.doc.voice, ...(t.doc.finished?.singers ?? []), ...(index.takesOf.get(t.id) ?? []).map((k) => k.doc.sung?.voice)]), singer].filter((v): v is string => v !== undefined && index.voices.has(v)))];
  voiceIds.forEach((v, i) => names.set(v, `@voice-${i + 1}`));
  const name = (id: string | undefined): string | undefined => (id === undefined ? undefined : names.get(id));

  const s = session.doc;
  const score = s.score === undefined || refOf(s.score.file) === null ? undefined : { ...s.score, file: fileAt(`files/score.${extOf(s.score.fileName, 'musicxml')}`, s.score.file) };
  const earlier = (s.earlier ?? []).filter((x) => refOf(x.file) !== null).map((x, i) => ({ ...x, file: fileAt(`files/score-earlier-${i + 1}.${extOf(x.fileName, 'musicxml')}`, x.file) }));
  const roomTone = s.roomTone === undefined || refOf(s.roomTone.file) === null ? undefined : { ...s.roomTone, file: fileAt('files/room-tone.flac', s.roomTone.file) };
  const { score: _s, roomTone: _r, earlier: _e, ...sessionRest } = s;
  void _s; void _r; void _e;
  const sessionOut: SessionDoc = { ...sessionRest, ...(s.published === undefined ? {} : { published: publishedNamed(s.published, name) }), tracks: tracks.map((t) => names.get(t.id)!), ...(score === undefined ? {} : { score }), ...(earlier.length === 0 ? {} : { earlier }), ...(roomTone === undefined ? {} : { roomTone }) };

  const trackOut: Record<string, TrackDoc> = {};
  const takeOut: Record<string, TakeDoc> = {};
  const histories: Record<string, HistoryDoc> = {};
  const reviews: Record<string, ReviewDoc> = {};
  for (const t of tracks) {
    const review = index.reviews.get(t.id)?.doc;
    if (review !== undefined) reviews[names.get(t.id)!] = reviewRenamed(review, '@session', names.get(t.id)!, (id) => names.get(id));
    const lanes = index.takesOf.get(t.id) ?? [];
    const d = t.doc;
    const guideTrack = name(d.guide?.track);
    const guideTake = name(d.guide?.take);
    const { voice: _v, guide: _g, comp: _c, active: _a, finished, ...rest } = d, tn = names.get(t.id)!;
    void _v; void _g; void _c; void _a;
    const segments = (d.comp?.segments ?? []).filter((g) => names.has(g.take)).map((g) => ({ ...g, take: names.get(g.take)! }));
    trackOut[names.get(t.id)!] = {
      ...rest, session: '@session', takes: lanes.map((k) => names.get(k.id)!),
      ...(name(d.voice) === undefined ? {} : { voice: name(d.voice)! }),
      ...(d.guide === undefined || guideTrack === undefined ? {} : { guide: { ...d.guide, track: guideTrack, ...(guideTake === undefined ? {} : { take: guideTake }) } }),
      ...(d.comp === undefined || segments.length === 0 ? {} : { comp: { ...d.comp, segments } }),
      ...(name(d.active) === undefined ? {} : { active: name(d.active)! }),
      ...(finished === undefined ? {} : { finished: { ...finished, sung: sungAsNamed(finished.sung, name), ...singersNamed(finished.singers, name), file: fileAt(`files/${tn.slice(1)}.voice.${extOf(finished.file.name, 'flac')}`, finished.file) } })
    };
    for (const k of lanes) {
      const kn = names.get(k.id)!;
      const path = kn.slice(1);
      const { renders: _x, analysis, ...take } = k.doc;
      void _x;
      const keepAnalysis = options.analysis !== false && analysis !== undefined && refOf(analysis.file) !== null;
      takeOut[kn] = {
        ...take, ...(take.sung === undefined ? {} : { sung: sungAsNamed(take.sung, name) }), session: '@session', track: names.get(t.id)!, file: fileAt(`files/${path}.${extOf(k.doc.file.name, 'flac')}`, k.doc.file),
        ...(keepAnalysis ? { analysis: { ...analysis!, file: fileAt(`files/${path}.analysis.bin`, analysis!.file) } } : {})
      };
      const hid = index.histories.get(k.id);
      const h = hid === undefined || options.history === false ? undefined : store.own(hid)?.data;
      if (h !== undefined && isObject(h.base)) histories[kn] = { ...(h as unknown as HistoryDoc), take: kn, session: '@session' };
    }
  }
  const voices: Record<string, VoiceDoc> = {};
  for (const v of voiceIds) voices[names.get(v)!] = index.voices.get(v)!.doc;
  const mix = index.mixes.get(sessionId)?.doc;
  const mixOut = mix === undefined ? undefined : {
    ...mix, session: '@session',
    tracks: Object.fromEntries(Object.entries(mix.tracks).filter(([id]) => names.has(id) || mix.voices?.[id] !== undefined).map(([id, chain]) => [names.get(id) ?? id, chain]))
  };
  const doc: SessionExport = {
    format: SESSION_FORMAT, version: SESSION_VERSION, exportedAt: new Date().toISOString(),
    session: sessionOut, tracks: trackOut, takes: takeOut, ...(mixOut === undefined ? {} : { mix: mixOut }), voices, histories, reviews, files: notes
  };
  return { doc, files };
}

/** What a take was sung as, its singer under another name (left out where there is none). */
function sungAsNamed(sung: SungAs, name: (id: string | undefined) => string | undefined): SungAs {
  const { voice, ...rest } = sung, called = name(voice);
  return { ...rest, ...(called === undefined ? {} : { voice: called }) };
}

const singersNamed = (singers: readonly string[] | undefined, name: (id: string | undefined) => string | undefined): { singers?: string[] } =>
  (singers === undefined ? {} : { singers: singers.flatMap((v) => name(v) ?? []) });

/** Which line in the Library is whose track, the tracks under other names. */
const publishedNamed = (rows: readonly PublishedIn[], name: (id: string | undefined) => string | undefined): PublishedIn[] =>
  rows.map((r) => (r.lines === undefined ? r : { ...r, lines: Object.fromEntries(Object.entries(r.lines).flatMap(([track, line]) => { const n = name(track); return n === undefined ? [] : [[n, line] as const]; })) }));

/** The JSON as text (the file `session.json`). */
export const sessionJsonText = (doc: SessionExport): string => `${JSON.stringify(doc, null, 1)}\n`;

/** THE ZIP OF A SESSION: `session.json` and every file it names, as stored (the takes' FLAC bit for bit). */
export async function sessionZip(store: LibraryStore, sessionId: string, options: { readonly analysis?: boolean; readonly history?: boolean; readonly onProgress?: (done: number, total: number) => void } = {}): Promise<Blob> {
  const { doc, files } = exportSession(store, sessionId, options);
  const parts: { name: string; blob: Blob }[] = [{ name: SESSION_JSON, blob: new Blob([sessionJsonText(doc)], { type: 'application/json' }) }];
  const { score, earlier = [] } = mustGet(studioIndex(store).sessions, sessionId).doc;
  let done = 0;
  for (const [path, ref] of files) {
    /* Sheet music that stands in a wider circle comes from there: the export opens where that circle is not, too. */
    const source = [score, ...earlier].find((s) => s?.file.file === ref.file);
    const blob = source === undefined ? await store.fileBlob(ref) : await loadScoreFile(store, source);
    if (blob === null) throw new StudioError('audioUnopenable', { file: path });
    parts.push({ name: path, blob });
    options.onProgress?.(++done, files.size);
  }
  return zipStore(parts);
}

/* -- Reading an export --------------------------------------------------------------------------------------------------------- */

const recordOf = <T>(v: unknown, read: (d: Record<string, unknown>) => T | null): Record<string, T> => {
  const out: Record<string, T> = {};
  if (!isObject(v)) return out;
  for (const [k, d] of Object.entries(v)) { const one = isObject(d) ? read(d) : null; if (one !== null) out[k] = one; }
  return out;
};

/** An export as a value — refused when it is no session export, or of a newer version. */
export function readSessionExport(value: unknown): SessionExport {
  let v = value;
  if (typeof v === 'string') {
    try { v = JSON.parse(v.replace(/^\uFEFF/, '')) as unknown; } catch { throw new StudioError('noJson'); }
  }
  if (!isObject(v) || v.format !== SESSION_FORMAT) throw new StudioError('notSession');
  if (typeof v.version !== 'number' || v.version > SESSION_VERSION) throw new StudioError('newerFormat', { version: String(v.version) });
  const session = isObject(v.session) ? readSession(v.session) : null;
  if (session === null) throw new StudioError('notSession');
  const mix = isObject(v.mix) ? readMix(v.mix) : null;
  return {
    format: SESSION_FORMAT, version: v.version, exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '', session,
    tracks: recordOf(v.tracks, readTrack), takes: recordOf(v.takes, readTake), ...(mix === null ? {} : { mix }), voices: recordOf(v.voices, readVoice),
    reviews: recordOf(v.reviews, readReview),
    histories: recordOf(v.histories, (d) => (d.v === 1 && isObject(d.base) ? d as unknown as HistoryDoc : null)),
    files: recordOf(v.files, (d) => (typeof d.type === 'string' ? d as unknown as FileNote : null))
  };
}

/* -- Import ------------------------------------------------------------------------------------------------------------------- */

export type ImportWarning =
  | { readonly code: 'takeWithoutAudio'; readonly take: string }
  | { readonly code: 'scoreWithoutFile' | 'roomToneWithoutFile' }
  | { readonly code: 'analysisWithoutFile'; readonly take: string };

export interface ImportResult {
  readonly session: string;
  readonly tracks: number;
  readonly takes: number;
  readonly files: number;
  readonly warnings: readonly ImportWarning[];
}

/**
 * IMPORT A SESSION into this studio: new ids, files uploaded again (`files`: path → bytes; without them, a JSON brings the structure
 * and takes are left out), all links kept, one write. Returns the new session's id and what came.
 */
export async function importSession(
  store: LibraryStore, value: unknown, files: ReadonlyMap<string, Blob> = new Map(),
  options: { readonly onProgress?: (done: number, total: number) => void; readonly signal?: AbortSignal } = {}
): Promise<ImportResult> {
  const doc = readSessionExport(value);
  const warnings: ImportWarning[] = [];
  const ids = new Map<string, string>([['@session', newId()]]);
  for (const n of Object.keys(doc.tracks)) ids.set(n, newId());
  const takeNames = Object.keys(doc.takes).filter((n) => {
    const t = doc.takes[n]!;
    const ok = files.has(t.file.file) && doc.tracks[t.track] !== undefined;
    if (!ok) warnings.push({ code: 'takeWithoutAudio', take: n });
    return ok;
  });
  for (const n of takeNames) ids.set(n, newId());
  const index = studioIndex(store);
  const voiceSaves: SaveInput[] = [];
  for (const [n, given] of Object.entries(doc.voices)) {
    /* What a singer agreed to was asked in the studio it came from: here somebody asks again. */
    const { consent: _asked, ...v } = given;
    void _asked;
    const same = [...index.voices.values()].find((x) => (v.singer === true && x.doc.singer === true) || x.doc.name.trim().toLowerCase() === v.name.trim().toLowerCase() && v.name.trim() !== '');
    const id = same?.id ?? newId();
    ids.set(n, id);
    if (same === undefined) voiceSaves.push(saveOf(id, VOICE, v));
  }
  const id = (n: string | undefined): string | undefined => (n === undefined ? undefined : ids.get(n));

  /* The files: each path once, uploaded in order; a failure takes back what came. */
  const wanted = new Set<string>();
  const s = doc.session;
  if (s.score !== undefined) { if (files.has(s.score.file.file)) wanted.add(s.score.file.file); else warnings.push({ code: 'scoreWithoutFile' }); }
  for (const x of s.earlier ?? []) if (files.has(x.file.file)) wanted.add(x.file.file);
  if (s.roomTone !== undefined) { if (files.has(s.roomTone.file.file)) wanted.add(s.roomTone.file.file); else warnings.push({ code: 'roomToneWithoutFile' }); }
  for (const n of takeNames) {
    const t = doc.takes[n]!;
    wanted.add(t.file.file);
    if (t.analysis !== undefined) { if (files.has(t.analysis.file.file)) wanted.add(t.analysis.file.file); else warnings.push({ code: 'analysisWithoutFile', take: n }); }
  }
  for (const t of Object.values(doc.tracks)) if (t.finished !== undefined && files.has(t.finished.file.file)) wanted.add(t.finished.file.file);
  const total = [...wanted].reduce((sum, p) => sum + files.get(p)!.size, 0);
  const uploaded = new Map<string, MediaRef>();
  let done = 0;
  try {
    for (const path of wanted) {
      const blob = files.get(path)!;
      const note = doc.files[path];
      const mime = note?.mime ?? (blob.type === '' ? 'application/octet-stream' : blob.type);
      const ref = await store.upload(new File([blob], note?.name ?? path.split('/').pop() ?? path, { type: mime }), undefined, options.signal);
      uploaded.set(path, ref);
      done += blob.size;
      options.onProgress?.(done, total);
    }
    const fileOf = (ref: MediaRef): MediaRef => uploaded.get(ref.file)!;

    const saves: SaveInput[] = [...voiceSaves];
    const sessionId = ids.get('@session')!;
    const { score: _sc, roomTone: _rt, earlier: _ea, ...sessionRest } = s, earlier = (_ea ?? []).filter((x) => uploaded.has(x.file.file)).map((x) => ({ ...x, file: fileOf(x.file) }));
    void _sc; void _rt;
    saves.push(saveOf(sessionId, SESSION, {
      ...sessionRest, ...(s.published === undefined ? {} : { published: publishedNamed(s.published, id) }), tracks: s.tracks.map((n) => id(n)).filter((x): x is string => x !== undefined),
      ...(s.score === undefined || !uploaded.has(s.score.file.file) ? {} : { score: { ...s.score, file: fileOf(s.score.file) } }), ...(earlier.length === 0 ? {} : { earlier }),
      ...(s.roomTone === undefined || !uploaded.has(s.roomTone.file.file) ? {} : { roomTone: { ...s.roomTone, file: fileOf(s.roomTone.file) } })
    } satisfies SessionDoc));
    for (const [n, t] of Object.entries(doc.tracks)) {
      /* Lanes, comp, active take and a guide's take without their take (left out above) are cleaned like a deleted take. */
      let track: TrackDoc = t;
      for (const k of t.takes) if (id(k) === undefined) track = trackWithoutTake(track, k);
      for (const seg of track.comp?.segments ?? []) if (id(seg.take) === undefined) track = trackWithoutTake(track, seg.take);
      const { voice: _v, guide: _g, comp: _c, active: _a, finished, ...rest } = track;
      void _v; void _g; void _c; void _a;
      const guideTrack = id(track.guide?.track);
      saves.push(saveOf(id(n)!, TRACK, {
        ...rest, session: sessionId, takes: track.takes.map((k) => id(k)!),
        ...(id(track.voice) === undefined ? {} : { voice: id(track.voice)! }),
        ...(track.guide === undefined || guideTrack === undefined ? {} : { guide: { ...track.guide, track: guideTrack, ...(id(track.guide.take) === undefined ? {} : { take: id(track.guide.take)! }) } }),
        ...(track.comp === undefined ? {} : { comp: { ...track.comp, segments: track.comp.segments.map((g) => ({ ...g, take: id(g.take)! })) } }),
        ...(id(track.active) === undefined ? {} : { active: id(track.active)! }),
        ...(finished === undefined || !uploaded.has(finished.file.file) ? {} : { finished: { ...finished, sung: sungAsNamed(finished.sung, id), ...singersNamed(finished.singers, id), file: fileOf(finished.file) } })
      } satisfies TrackDoc));
    }
    for (const n of takeNames) {
      const t = doc.takes[n]!;
      const { renders: _x, analysis, ...take } = t;
      void _x;
      saves.push(saveOf(id(n)!, TAKE, {
        ...take, ...(take.sung === undefined ? {} : { sung: sungAsNamed(take.sung, id) }), session: sessionId, track: id(t.track)!, file: fileOf(t.file),
        ...(analysis === undefined || !uploaded.has(analysis.file.file) ? {} : { analysis: { ...analysis, file: fileOf(analysis.file) } })
      } satisfies TakeDoc));
      const h = doc.histories[n];
      if (h !== undefined) saves.push(saveOf(newId(), HISTORY, { ...h, take: id(n)!, session: sessionId } satisfies HistoryDoc));
    }
    for (const [n, r] of Object.entries(doc.reviews)) {
      if (doc.tracks[n] !== undefined) saves.push(saveOf(newId(), REVIEW, reviewRenamed(r, sessionId, id(n)!, id)));
    }
    if (doc.mix !== undefined) {
      const tracks = Object.fromEntries(Object.entries(doc.mix.tracks).filter(([n]) => id(n) !== undefined || doc.mix?.voices?.[n] !== undefined).map(([n, chain]) => [id(n) ?? n, chain]));
      saves.push(saveOf(newId(), MIX, { ...doc.mix, session: sessionId, tracks } satisfies MixDoc));
    }
    await store.saveAll(saves);
    return { session: sessionId, tracks: Object.keys(doc.tracks).length, takes: takeNames.length, files: uploaded.size, warnings };
  } catch (e) {
    await store.removeFiles([...uploaded.values()]).catch(() => undefined);
    throw e;
  }
}

/** IMPORT A SESSION ZIP (`session.json` and its files). */
export async function importSessionZip(store: LibraryStore, zip: Blob, options: { readonly onProgress?: (done: number, total: number) => void; readonly signal?: AbortSignal } = {}): Promise<ImportResult> {
  let files: Map<string, File>;
  try {
    files = await readZip(zip);
  } catch {
    throw new StudioError('brokenFile');
  }
  const json = files.get(SESSION_JSON);
  if (json === undefined) throw new StudioError('notSession');
  files.delete(SESSION_JSON);
  return importSession(store, await json.text(), files, options);
}
