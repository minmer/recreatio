/**
 * 2026-12-13 — DIE PRÜFUNGEN DER GESCHICHTEN (documentation/cogita-stories/SPEC.md §5–§6, DESIGN.md §4 P4): Abläufe eines Odcinek und die
 * Medien an Schritten. EIN Regelsatz für die Vorschau des Imports, `check_import` und `get_world_checks` — gerufen aus `layerChecks.ts`
 * (`check`), auf demselben Stand (nach dem Plan oder wie die Baza ist). Rein: keine Anfrage, kein DOM — auch im Jint-Bündel des Dienstes.
 * <code>
 *   story.flowMissing      must    der Ablauf, den ein Odcinek nennt ("flow"), fehlt
 *   story.unreachable      must    Schritte eines Odcinek-Ablaufs, zu denen vom Anfang kein Weg führt
 *   story.choiceNoWayOn    must    jede Möglichkeit einer Wahl führt zu ihr zurück (kein Weg weiter)
 *   story.otherOwner       must    ein Frageschritt fragt eine gebundene Frage, die nicht einem Odcinek dieses Ablaufs gehört
 *   story.checkpointStep   must    ein Haltepunkt steht "after" einem Schritt, den der Ablauf nicht hat
 *   story.mediaMissing     must    ein Medium eines Schrittes, einer Folie, eines Sprechers, der langen Aufnahme ist nicht erklärt (kein Dokument)
 *   story.mediaUnreadable  must    seine Datei öffnet sich nicht (nur, wo der Aufrufer es geprüft hat)
 *   story.pastEnd          must    "at" oder eine Spanne von "sync" hinter dem Ende des Mediums (nur mit Datei und bekannter Dauer, S15)
 *   story.syncOrder        must    Spannen rückwärts oder vor der vorigen
 *   story.imageNoAlt       should  ein Bild ohne "alt"
 *   story.noNeeds          should  ein Odcinek sagt nicht, was es voraussetzt ("needs", [] = für jeden offen) oder was es einführt ("introduces") — 2026-12-20
 *   story.needsBoth        should  ein Turm steht in "needs" UND in "introduces"
 *   story.needsGap         info    was direkt vor einem eingeführten Turm kommt, steht weder in "needs" noch in "introduces"
 *   story.needsKind        should  2026-12-24 — "needs" nennt einen Eintrag, der weder ein Turm (mit Fragen) noch eine Frage ist
 *   story.sayLong          should  2026-12-24 — "before" oder "welcome" länger als SAY_MAX Zeichen (die Person sagt ein oder zwei Sätze)
 *   story.wrongNowhere     should  ein bewerteter Frageschritt ohne Weg für die falsche Antwort
 *   story.syncUnmatched    should  eine Spanne, deren Text nicht im Text der Folie steht (je Spanne)
 *   story.mediaKind        should  ein Medium der falschen Art unter einem Schlüssel (ein Bild unter "audio" …)
 *   story.questionRepeated should  dieselbe Frage kann zweimal gefragt werden (zwei Schritte nennen sie, ein Weg führt zu ihrem Schritt zurück) — S19
 *   story.choiceWayOnTaken should  eine Wahl "once", deren jeder Weg weiter auch zu ihr zurückführt (beim Wiederkommen schon gegangen) — S18
 *   story.mediaNoFile      info    ein erklärtes Medium ohne Datei (noch nicht angehängt, S15) — gelesen wird trotzdem, gehört wird, was Ton hat
 *   story.vtt              info    "syncFile" nicht gelesen (die VTT ist nicht angehängt, oder ohne Spannen)
 *   story.noAudio          info    Odcinek "audio"/"video": Schritte ohne Ton
 *   story.musicNeverStops  info    Musik, die bis zum Ende läuft (kein "music": null danach)
 *   story.branchNoRejoin   info    ein Zweig, der nie zu den anderen Wegen zurückfindet
 * </code>
 * Medien und "sync" prüft die Regel an JEDEM eigenen Ablauf, dessen Schritte sie tragen (ein Ablauf mit Ton lässt sich auch hören, S8);
 * den Bau der Geschichte (Erreichbarkeit, Wahl, Zweige, falsche Antworten, Besitzer) nur an Abläufen eines Odcinek (bei ihnen
 * gelten die Pfad-Prüfungen der Türme nicht — `worldmap/wmInput.ts` `flowsOf` lässt sie weg).
 */

import { t } from '../../core/i18n';
import { isObject, trimmed as str } from '../../core/jsonKit';
import { choiceOnce, readFlow, type Flow } from '../flow';
import { adaptiveOf } from '../adaptive';
import type { GraphNode } from '../graph';
import { isPredict } from '../modes';
import {
  askedOf, episodeBindings, episodesOfFlow, isEpisodeFlow, isEpisodeUse, KIND_OF_KEY, longFileSpans, mediaKindOf, readStepMedia,
  shownSlideOf, STEP_MEDIA_KEYS, type EpisodeBindings, type StepMedia
} from '../story/storyCore';
import { matchSync, spansWithin, syncIssues, type SyncSpan } from '../story/sync';
import { isBoundScope, readEpisode, readMediaDoc, timeText, type Episode, type MediaDoc, type Scope } from './layers';

type Data = Readonly<Record<string, unknown>>;
export type StoryWeight = 'must' | 'should' | 'info';
export type StoryMediaState = 'ok' | 'missing' | 'unreadable';
interface Ref { readonly id: string; readonly name: string; readonly label: string }

/** Was die Regeln vom Stand brauchen (`layerChecks.ts` baut es aus seinem `State`). */
export interface StoryState {
  readonly docs: (kind: 'flow' | 'episode' | 'media') => readonly { readonly id: string; readonly data: Data }[];
  readonly doc: (kind: 'flow' | 'episode' | 'media', id: string) => Data | undefined;
  readonly entity: (id: string) => { readonly id: string; readonly kinds: readonly string[]; readonly data: Data } | undefined;
  readonly question: (id: string) => { readonly scope: Scope; readonly owner?: string; readonly data: Data } | undefined;
  /** Bewertet die App die Frage (eine Abstimmung, eine Karteikarte nicht)? */
  readonly graded: (data: Data) => boolean;
  readonly own: (id: string) => boolean;
  readonly docRef: (kind: 'flow' | 'episode' | 'media', id: string) => Ref;
  readonly label: (id: string) => string;
  readonly mediaState: (m: MediaDoc) => StoryMediaState;
  /** Die nächsten Türme vor einem Turm. */
  readonly needs: (tower: string) => readonly string[];
  /** 2026-12-24 — ein Turm: keine Frage, und eine Basisfrage ist über ihn (`teach.ts` isTower). Fehlt: jeder Eintrag, der keine Frage ist. */
  readonly isTower?: (id: string) => boolean;
}

/** 2026-12-24 (guardians order §7) — so viele Zeichen für "before" / "welcome" (ein oder zwei Sätze, die die Person selbst sagt). */
export const SAY_MAX = 240;

export type StoryAdd = (code: string, weight: StoryWeight, message: string, ids: readonly string[], entity?: Ref, fixParams?: Record<string, string | number>) => void;

const short = (s: string, n = 70): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const quoted = (s: string): string => t('worldChecks.quoted', { name: short(s) });
const listOf = (names: readonly string[], max = 6): string => {
  const list = [...new Set(names)];
  return list.length > max ? t('worldChecks.listMore', { list: list.slice(0, max).join(', '), count: list.length - max }) : list.join(', ');
};

/** Schritte, nach denen ein Weg zu Ende (oder anderswo weiter) geht. */
const TERMINAL = new Set(['end', 'return', 'handoff', 'restart', 'chapterEnd']);
/** Schritte, die etwas zeigen oder fragen (ohne Ton im Hören: der Text und „Dalej"). */
const SPOKEN = new Set(['show', 'line', 'expand', 'opening', 'question', 'choice', 'scene']);
/** Schlüssel, die in den Daten eines Eintrags kein gesprochener Text sind. */
const NOT_TEXT = new Set<string>([...STEP_MEDIA_KEYS, 'about', 'group', 'owner', 'scope', 'form', 'correct', 'explain', 'needs', 'kind', 'kinds', 'tags', 'use', 'core', 'answers', 'params', 'generate']);

/** Der Text eines Eintrags (Folie, Satz, Frage), wie die Spannen ihn treffen sollen: alle Texte seiner Daten, der Reihe nach. */
function spokenText(data: Data | undefined, config: Data): string {
  const out: string[] = [];
  const walk = (v: unknown, key: string): void => {
    if (key.startsWith('_') || NOT_TEXT.has(key)) return;
    if (typeof v === 'string') { const s = v.trim(); if (s !== '' && !s.startsWith('@')) out.push(s); return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, ''); return; }
    if (isObject(v)) for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  for (const k of ['title', 'text']) walk(config[k], k);
  if (data !== undefined) for (const [k, v] of Object.entries(data)) walk(v, k);
  return out.join('\n');
}

/** Die Wege eines Schrittes: Ausgang und Ziel (nur Ziele, die es gibt). */
function waysOf(flow: Flow): (id: string) => { out: string; to: string }[] {
  const ids = new Set(flow.graph.nodes.map((n) => n.id));
  const by = new Map<string, { out: string; to: string }[]>();
  for (const e of flow.graph.edges) if (ids.has(e.from) && ids.has(e.to)) by.set(e.from, [...(by.get(e.from) ?? []), { out: e.out, to: e.to }]);
  return (id) => by.get(id) ?? [];
}

/** Alles, was von `from` aus erreichbar ist, ohne `avoid` zu betreten; `back`: ob ein Weg `avoid` wieder erreicht. */
function reachAvoiding(from: string, avoid: string | null, ways: (id: string) => { out: string; to: string }[]): { seen: Set<string>; back: boolean } {
  const seen = new Set<string>();
  let back = false;
  const stack = [from];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === avoid) { back = true; continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    for (const w of ways(id)) stack.push(w.to);
  }
  return { seen, back };
}

/* -- Die Regeln --------------------------------------------------------------------------------------------------------------- */

/**
 * DIE PRÜFUNGEN DER GESCHICHTEN auf einem Stand. `add` meldet (wie in `layerChecks.ts`: Code, Gewicht, Text, betroffene Kennungen).
 * `bindings`: welche Abläufe Odcinki spielen (ohne: aus dem Stand gerechnet).
 */
export function storyIssues(s: StoryState, add: StoryAdd, bindings: EpisodeBindings = episodeBindings(s.docs('episode'), s.docs('flow'))): void {
  /* Ein Medium nach Kennung oder bleibendem Namen ("@…"). */
  const mediaDocs = s.docs('media');
  const byName = new Map<string, string>();
  for (const m of mediaDocs) { const r = str(m.data._ref).replace(/^@/, '').toLowerCase(); if (r !== '') byName.set(r, m.id); }
  const mediaId = (ref: string): string | undefined => (s.doc('media', ref) !== undefined ? ref : byName.get(ref.replace(/^@/, '').toLowerCase()));
  /** Die Dauer eines Mediums — nur, wenn seine Datei da ist (S15: Zeiten werden nur gegen eine bekannte Datei geprüft). */
  const known = (m: MediaDoc | null): number | null => (m !== null && s.mediaState(m) === 'ok' ? m.duration : null);
  const mediaOf = (ref: string): MediaDoc | null => { const id = mediaId(ref); const d = id === undefined ? undefined : s.doc('media', id); return id === undefined || d === undefined ? null : readMediaDoc(id, d); };
  /* In den Daten eines Eintrags ist nur "@…" oder die Kennung eines Mediums ein Verweis (ein "video" als Adresse bleibt Text). */
  const slideMedia = (data: Data | undefined): Data | null => {
    if (data === undefined) return null;
    const out: Record<string, unknown> = { ...data };
    for (const k of ['audio', 'music', 'video', 'image'] as const) {
      const v = data[k];
      if (typeof v === 'string' && v.trim() !== '' && !v.trim().startsWith('@') && mediaId(v.trim()) === undefined) delete out[k];
      if (v !== undefined && v !== null && typeof v !== 'string') delete out[k];
    }
    return out;
  };

  /*
    Ein Medium prüfen: es gibt es, seine Datei ist da und lesbar, es ist von der richtigen Art. `where`: wo es steht (für den Text).
    Gemeldet wird je Stelle und Medium einmal.
  */
  const said = new Set<string>();
  const checkMedium = (ref: string, key: 'audio' | 'music' | 'video' | 'image' | 'media', where: string, ids: readonly string[], who: Ref): MediaDoc | null => {
    const m = mediaOf(ref);
    const once = (code: string) => { const k = `${code}|${where}|${ref}`; if (said.has(k)) return false; said.add(k); return true; };
    if (m === null) {
      if (once('story.mediaMissing')) add('story.mediaMissing', 'must', t('worldChecks.story.mediaMissing.messageGone', { where, media: ref }), ids, who);
      return null;
    }
    const st = s.mediaState(m);
    /* 2026-12-13 (S15) — erklärt, aber ohne Datei: ein Hinweis (die Datei kommt später mit demselben JSON). */
    if (st === 'missing' && once('story.mediaNoFile')) add('story.mediaNoFile', 'info', t('worldChecks.story.mediaNoFile.message', { where, media: quoted(m.name), path: m.package ?? '—' }), [...ids, m.id], who);
    if (st === 'unreadable' && once('story.mediaUnreadable')) add('story.mediaUnreadable', 'must', t('worldChecks.story.mediaUnreadable.message', { where, media: quoted(m.name) }), [...ids, m.id], who);
    const want = key === 'media' ? (['audio', 'video'] as const) : KIND_OF_KEY[key];
    const kind = m.mime.trim() === '' ? null : mediaKindOf(m.mime);
    if (kind !== null && !(want as readonly string[]).includes(kind) && once('story.mediaKind')) {
      add('story.mediaKind', 'should', t('worldChecks.story.mediaKind.message', { where, key, media: quoted(m.name), kind: t(`worldChecks.story.kind.${kind}`), want: want.map((k) => t(`worldChecks.story.kind.${k}`)).join(' / ') }), [...ids, m.id], who);
    }
    return m;
  };
  /* Spannen: Reihenfolge und Ende des Mediums. */
  const checkSpans = (spans: readonly SyncSpan[], duration: number | null, media: string, where: string, ids: readonly string[], who: Ref) => {
    if (spans.length === 0) return;
    const issues = syncIssues(spans, duration);
    const order = issues.filter((i) => i.reason !== 'pastEnd').map((i) => t(`worldChecks.story.syncOrder.${i.reason}`, { n: i.span + 1, at: timeText(spans[i.span]!.t[0]) }));
    if (order.length > 0) add('story.syncOrder', 'must', t('worldChecks.story.syncOrder.message', { where, list: listOf(order) }), ids, who);
    const late = issues.filter((i) => i.reason === 'pastEnd').map((i) => t('worldChecks.story.pastEnd.span', { n: i.span + 1, at: timeText(spans[i.span]!.t[1]) }));
    if (late.length > 0 && duration !== null) add('story.pastEnd', 'must', t('worldChecks.story.pastEnd.message', { where, list: listOf(late), media, duration: timeText(duration) }), ids, who);
  };
  /* Spannen gegen den Text (je nicht gefundene Spanne eine Meldung). */
  const checkMatch = (spans: readonly SyncSpan[], text: string, where: string, ids: readonly string[], who: Ref) => {
    if (spans.length === 0 || text.trim() === '') return;
    for (const i of matchSync(text, spans).unmatched) {
      add('story.syncUnmatched', 'should', t('worldChecks.story.syncUnmatched.message', { where, n: i + 1, text: quoted(spans[i]!.text) }), ids, who);
    }
  };

  /*
    2026-12-20 (Eigentümer) — EINE GESCHICHTE HAT VORAUSSETZUNGEN UND FÜHRT NEUES EIN, wie ein Turm. Ob sie unterwegs fragt, ist ihre Form
    (gespielte Geschichte oder Podcast) — dazu sagt keine Prüfung etwas.
  */
  const statedIssues = (ep: Episode) => {
    const me = s.docRef('episode', ep.id);
    const doc = t('worldChecks.story.where.episode', { name: quoted(me.label) });
    const named = (xs: readonly string[]) => listOf(xs.map((x) => quoted(s.label(x))));
    if (ep.needs === undefined || ep.introduces === undefined) {
      const lacks = [...(ep.needs === undefined ? ['"needs"'] : []), ...(ep.introduces === undefined ? ['"introduces"'] : [])];
      add('story.noNeeds', 'should', t('worldChecks.story.noNeeds.message', { doc, list: lacks.join(', ') }), [ep.id], me);
    }
    const needs = new Set(ep.needs ?? []);
    const introduces = new Set(ep.introduces ?? []);
    const both = [...introduces].filter((x) => needs.has(x));
    if (both.length > 0) add('story.needsBoth', 'should', t('worldChecks.story.needsBoth.message', { doc, list: named(both) }), [ep.id, ...both], me);
    /*
      2026-12-24 (guardians order §7) — "needs" names towers OR single questions (then the person asks exactly these). An entry that is
      neither (a slide, a topic without questions …) gives the person nothing to ask. A missing entry is `layer.linkGone`.
    */
    const isTower = s.isTower ?? ((id: string) => s.question(id) === undefined);
    const neither = [...needs].filter((x) => { const e = s.entity(x); return e !== undefined && !e.kinds.includes('question') && !isTower(x); });
    if (neither.length > 0) add('story.needsKind', 'should', t('worldChecks.story.needsKind.message', { doc, list: named(neither) }), [ep.id, ...neither], me);
    /* What the person says with the lock ("before") and afterwards ("welcome"): one or two sentences. */
    for (const key of ['before', 'welcome'] as const) {
      const said = ep[key];
      if (said !== undefined && said.length > SAY_MAX) add('story.sayLong', 'should', t('worldChecks.story.sayLong.message', { doc, key, max: SAY_MAX }), [ep.id], me, { max: SAY_MAX });
    }
    if (ep.needs === undefined) return;
    /* 2026-12-24 — a question named in "needs" stands for the towers it is about (the person asks it instead of the whole tower). */
    const aboutOf = (q: string): string[] => { const d = s.question(q)?.data.about; return (Array.isArray(d) ? d : d === undefined ? [] : [d]).map((x) => str(isObject(x) ? x.value : x)).filter((x) => x !== ''); };
    const needed = new Set([...needs, ...[...needs].flatMap(aboutOf)]);
    const gap = [...new Set([...introduces].filter((x) => s.entity(x) !== undefined).flatMap((x) => s.needs(x)))].filter((x) => !needed.has(x) && !introduces.has(x));
    if (gap.length > 0) add('story.needsGap', 'info', t('worldChecks.story.needsGap.message', { doc, list: named(gap) }), [ep.id, ...gap], me);
  };

  /* -- Die Odcinki, die einen Ablauf spielen ------------------------------------------------------------------------------------ */
  const episodes = new Map<string, Episode>();
  for (const d of s.docs('episode')) {
    const ep = readEpisode(d.id, d.data);
    if (s.own(d.id)) statedIssues(ep);
    if (ep.flow === undefined) continue;
    episodes.set(d.id, ep);
    if (!s.own(d.id)) continue;
    const me = s.docRef('episode', d.id);
    const doc = t('worldChecks.story.where.episode', { name: quoted(me.label) });
    const flowId = bindings.byEpisode.get(d.id) ?? (s.doc('flow', ep.flow) === undefined ? undefined : ep.flow);
    if (flowId === undefined) { add('story.flowMissing', 'must', t('worldChecks.story.flowMissing.message', { doc, flow: ep.flow }), [d.id], me); continue; }
    const flow = readFlow(flowId, s.doc('flow', flowId));
    const path = quoted(s.docRef('flow', flowId).label);
    const steps = new Set(flow.graph.nodes.map((n) => n.id));
    for (const c of ep.checkpoints) {
      if (c.after !== undefined && !steps.has(c.after)) add('story.checkpointStep', 'must', t('worldChecks.story.checkpointStep.message', { doc, checkpoint: quoted(c.name === undefined ? c.id : `${c.id} (${c.name})`), step: quoted(c.after), path }), [d.id, flowId], me);
    }

    /* Die eine lange Aufnahme: das Medium, seine Spannen, die "at" der Schritte. */
    const long = ep.media === undefined ? null : checkMedium(ep.media, 'media', doc, [d.id], me);
    const longDuration = known(long);
    if (ep.media !== undefined) {
      const media = long === null ? ep.media : quoted(long.name);
      checkSpans(ep.sync ?? [], longDuration, media, doc, [d.id], me);
      if (ep.syncFile !== undefined && (ep.sync ?? []).length === 0) add('story.vtt', 'info', t('worldChecks.story.vtt.notRead', { where: doc, path: ep.syncFile }), [d.id], me);
      if (longDuration !== null) {
        const late = flow.graph.nodes.flatMap((n) => { const at = readStepMedia(n.config).at; return at !== undefined && at > longDuration + 0.1 ? [t('worldChecks.story.pastEnd.at', { step: quoted(n.id), at: timeText(at) })] : []; });
        if (late.length > 0) add('story.pastEnd', 'must', t('worldChecks.story.pastEnd.message', { where: doc, list: listOf(late), media, duration: timeText(longDuration) }), [d.id, flowId], me);
      }
    }
    const spans = longFileSpans(flow.graph.nodes.map((n) => ({ id: n.id, ...(readStepMedia(n.config).at === undefined ? {} : { at: readStepMedia(n.config).at }) })), longDuration);

    const mediaOfStep = (n: GraphNode): StepMedia => { const sl = shownSlideOf(n); return readStepMedia(n.config, slideMedia(sl === null ? undefined : s.entity(sl)?.data)); };

    if (ep.kind !== 'story') {
      /* Ohne Ton: Schritte, die etwas zeigen oder fragen. */
      const bare = flow.graph.nodes.filter((n) => SPOKEN.has(n.type) && (ep.media === undefined ? mediaOfStep(n).audio === undefined : !spans.has(n.id))).map((n) => n.id);
      if (bare.length > 0) add('story.noAudio', 'info', t('worldChecks.story.noAudio.message', { doc, path, list: listOf(bare.map(quoted), 8) }), [d.id, flowId], me);
    }
  }

  /* -- Die Abläufe: Medien an jedem, der sie trägt; der Bau der Geschichte an Abläufen eines Odcinek ----------------------------------- */
  for (const f of s.docs('flow')) {
    if (!s.own(f.id)) continue;
    const flow = readFlow(f.id, f.data);
    if (flow.presentation !== undefined) continue;
    const episodic = isEpisodeFlow(bindings, f.id);
    const mine = episodesOfFlow(bindings, f.id);
    const myEpisodes = mine.map((e) => episodes.get(e)).filter((e): e is Episode => e !== undefined);
    const longOf = myEpisodes.find((e) => e.media !== undefined);
    const longDuration = longOf?.media === undefined ? null : known(mediaOf(longOf.media));
    const longSpans = longOf === undefined ? null : longFileSpans(flow.graph.nodes.map((n) => ({ id: n.id, ...(readStepMedia(n.config).at === undefined ? {} : { at: readStepMedia(n.config).at }) })), longDuration);
    const me = s.docRef('flow', f.id);
    const path = quoted(me.label);
    const ids = [f.id, ...mine];
    const hasMedia = flow.graph.nodes.some((n) => STEP_MEDIA_KEYS.some((k) => k !== 'links' && n.config[k] !== undefined));
    if (!episodic && !hasMedia) continue;

    /* Medien, Bilder, Spannen je Schritt. */
    for (const n of flow.graph.nodes) {
      const slideId = shownSlideOf(n);
      const slide = slideId === null ? undefined : s.entity(slideId);
      const m = readStepMedia(n.config, slideMedia(slide?.data));
      const where = t('worldChecks.story.where.step', { path, step: quoted(n.id) });
      let audio: MediaDoc | null = null;
      if (m.audio !== undefined) audio = checkMedium(m.audio, 'audio', where, ids, me);
      if (typeof m.music === 'string') checkMedium(m.music, 'music', where, ids, me);
      if (m.video !== undefined) checkMedium(m.video, 'video', where, ids, me);
      if (m.image !== undefined) {
        const img = checkMedium(m.image, 'image', where, ids, me);
        if (m.alt === undefined) add('story.imageNoAlt', 'should', t('worldChecks.story.imageNoAlt.message', { where, media: img === null ? m.image : quoted(img.name) }), ids, me);
      }
      if (m.speaker !== undefined) {
        const who = s.entity(m.speaker);
        const portrait = who === undefined ? '' : str(who.data.image);
        if (portrait !== '' && (portrait.startsWith('@') || mediaId(portrait) !== undefined)) checkMedium(portrait, 'image', where, ids, me);
      }
      if (m.syncFile !== undefined && m.sync === undefined) add('story.vtt', 'info', t('worldChecks.story.vtt.notRead', { where, path: m.syncFile }), ids, me);
      /* Die Spannen: am Schritt in Sekunden seines Tons — bei einer langen Aufnahme in Sekunden der ganzen Datei. */
      const text = spokenText(slide?.data ?? (n.type === 'question' ? s.question(str(n.config.of) || str(n.config.card))?.data : undefined), n.config);
      if (m.sync !== undefined) {
        const inLong = longOf !== undefined && audio === null;
        const duration = inLong ? longDuration : known(audio);
        checkSpans(m.sync, duration, inLong ? (longOf!.media ?? '') : audio === null ? '—' : quoted(audio.name), where, ids, me);
        checkMatch(m.sync, text, where, ids, me);
      } else if (longOf?.sync !== undefined && longSpans !== null) {
        const sp = longSpans.get(n.id);
        if (sp !== undefined) checkMatch(spansWithin(longOf.sync, sp.from, sp.to), text, where, ids, me);
      }
    }
    if (!episodic) continue;

    /* -- Der Bau: erreichbar, Wahl mit Weg weiter, falsche Antworten, Besitzer der Fragen, Musik, Zweige ----------------------------- */
    const ways = waysOf(flow);
    const nodes = new Map(flow.graph.nodes.map((n) => [n.id, n] as const));
    if (flow.start !== null) {
      const reached = reachAvoiding(flow.start, null, ways).seen;
      const lost = flow.graph.nodes.filter((n) => !reached.has(n.id)).map((n) => n.id);
      if (lost.length > 0) add('story.unreachable', 'must', t('worldChecks.story.unreachable.message', { path, list: listOf(lost.map(quoted), 8) }), ids, me);
    }
    /* Ein Weg weiter: ein Ende (oder ein Ausgang ohne Weg) erreichbar, ohne die Wahl wieder zu betreten. */
    const goesOn = (from: string, choice: string): boolean => {
      const r = reachAvoiding(from, choice, ways);
      for (const id of r.seen) { const n = nodes.get(id); if (n !== undefined && (TERMINAL.has(n.type) || ways(id).length === 0)) return true; }
      return false;
    };
    for (const n of flow.graph.nodes) {
      if (n.type !== 'choice') continue;
      const targets = ways(n.id).filter((w) => /^o\d+$/.test(w.out)).map((w) => w.to);
      const options = Array.isArray(n.config.options) ? n.config.options.length : 0;
      if (options === 0 || targets.length < options) continue;
      if (!targets.some((to) => goesOn(to, n.id))) add('story.choiceNoWayOn', 'must', t('worldChecks.story.choiceNoWayOn.message', { path, step: quoted(n.id) }), ids, me);
    }
    /*
      2026-12-13 (S18) — EINE WAHL "once" (in einem Odcinek die Vorgabe): ein gegangener Weg steht beim Wiederkommen gesperrt. Führt JEDER
      Weg, der weitergeht, auch zur Wahl zurück (etwa: weiter → Frage → falsch → zurück zur Wahl), ist er beim Wiederkommen schon gegangen —
      der Lernende muss erst die Sackgassen noch einmal gehen (sind alle gegangen, öffnet der Spieler alle wieder; eine Sackgasse entsteht nie).
    */
    const told = { ...flow, use: 'episode' as const };
    for (const n of flow.graph.nodes) {
      if (!choiceOnce(told, n)) continue;
      const list = Array.isArray(n.config.options) ? n.config.options : [];
      const on = ways(n.id).filter((w) => /^o\d+$/.test(w.out) && goesOn(w.to, n.id));
      if (on.length === 0 || !on.every((w) => reachAvoiding(w.to, n.id, ways).back)) continue;
      const labelOf = (out: string): string => { const o = list[Number(out.slice(1))]; const l = isObject(o) ? str(o.label) : typeof o === 'string' ? o.trim() : ''; return l === '' ? out : l; };
      add('story.choiceWayOnTaken', 'should', t('worldChecks.story.choiceWayOnTaken.message', { path, step: quoted(n.id), list: listOf(on.map((w) => quoted(labelOf(w.out)))) }), ids, me);
    }
    /*
      2026-12-13 (S19) — EINE FRAGE NIE ZWEIMAL GLEICH: zwei Frageschritte, die dieselbe Frage nennen, oder ein Frageschritt, zu dem ein Weg
      zurückführt (ein Kreis, die Kurzform "retry", "onWrong" mit "then": "retry"). Ein neuer Versuch fragt eine ANDERE Frage derselben
      Gruppe (eine andere Fassung, von einer anderen Gestalt gesagt, oder leichter in Schritten); nach dem zweiten Fehler löst die Geschichte es.
    */
    const askedAt = new Map<string, string[]>();
    for (const n of flow.graph.nodes) for (const q of askedOf(n)) { const key = s.entity(q)?.id ?? q; askedAt.set(key, [...(askedAt.get(key) ?? []), n.id]); }
    for (const [q, at] of askedAt) {
      if (at.length > 1) add('story.questionRepeated', 'should', t('worldChecks.story.questionRepeated.messageTwice', { path, name: quoted(s.label(q)), list: listOf(at.map(quoted)) }), [...ids, q], me);
    }
    for (const n of flow.graph.nodes) {
      const asks = askedOf(n);
      if (asks.length === 0) continue;
      const a = adaptiveOf(n.config);
      const loop = a.retry !== null || a.onWrong?.then === 'retry' || ways(n.id).some((w) => reachAvoiding(w.to, n.id, ways).back);
      if (loop) add('story.questionRepeated', 'should', t('worldChecks.story.questionRepeated.message', { path, step: quoted(n.id), name: quoted(s.label(s.entity(asks[0]!)?.id ?? asks[0]!)) }), [...ids, ...asks], me);
    }
    for (const n of flow.graph.nodes) {
      for (const q of askedOf(n)) {
        const hit = s.question(q);
        if (hit === undefined || !isBoundScope(hit.scope)) continue;
        if (hit.scope === 'narrative' && hit.owner !== undefined && mine.includes(hit.owner)) continue;
        add('story.otherOwner', 'must', t('worldChecks.story.otherOwner.message', { path, step: quoted(n.id), name: quoted(s.label(q)), owner: hit.owner === undefined ? '—' : quoted(s.docRef('episode', hit.owner).label) }), [...ids, q], me);
      }
      if (n.type === 'question' && !isPredict(n)) {
        const q = str(n.config.of) || str(n.config.card);
        const data = q === '' ? undefined : s.question(q)?.data ?? s.entity(q)?.data;
        if (data !== undefined && s.graded(data) && !ways(n.id).some((w) => w.out === 'wrong')) add('story.wrongNowhere', 'should', t('worldChecks.story.wrongNowhere.message', { path, step: quoted(n.id) }), ids, me);
      }
    }
    /* Musik, die bis zum Ende läuft: von ihrem Anfang weiter bis zu einem Ende, ohne einen Schritt, der "music" sagt. */
    for (const n of flow.graph.nodes) {
      const sl = shownSlideOf(n);
      const music = readStepMedia(n.config, slideMedia(sl === null ? undefined : s.entity(sl)?.data)).music;
      if (typeof music !== 'string') continue;
      const seen = new Set<string>();
      const stack = ways(n.id).map((w) => w.to);
      let open = ways(n.id).length === 0;
      while (stack.length > 0 && !open) {
        const id = stack.pop()!;
        if (seen.has(id) || id === n.id) continue;
        seen.add(id);
        const x = nodes.get(id);
        if (x === undefined) continue;
        const sx = shownSlideOf(x);
        if (readStepMedia(x.config, slideMedia(sx === null ? undefined : s.entity(sx)?.data)).music !== undefined) continue;
        const next = ways(id);
        if (TERMINAL.has(x.type) || next.length === 0) { open = true; break; }
        for (const w of next) stack.push(w.to);
      }
      if (open) { const m = mediaOf(music); add('story.musicNeverStops', 'info', t('worldChecks.story.musicNeverStops.message', { path, step: quoted(n.id), media: m === null ? music : quoted(m.name) }), ids, me); }
    }
    /*
      Zweige, die nie zurückfinden: an einem Schritt mit mehreren Zielen jeder Zweig, der weder zu diesem Schritt zurückkehrt (Sackgasse
      einer Wahl, ein neuer Versuch) noch einen Schritt mit einem anderen Zweig teilt (Reaktionen, die wieder zusammenlaufen).
    */
    for (const n of flow.graph.nodes) {
      const targets = [...new Set(ways(n.id).map((w) => w.to))];
      if (targets.length < 2) continue;
      /* Nur Zweige, die nicht zurückkehren (eine Sackgasse einer Wahl, ein neuer Versuch kehrt zurück — sie sind kein eigener Weg). */
      const forward = targets.map((to) => ({ to, ...reachAvoiding(to, n.id, ways) })).filter((b) => !b.back);
      if (forward.length < 2) continue;
      const lone = forward.filter((b) => !forward.some((o) => o !== b && [...b.seen].some((x) => o.seen.has(x)))).map((b) => b.to);
      if (lone.length > 0) add('story.branchNoRejoin', 'info', t('worldChecks.story.branchNoRejoin.message', { path, step: quoted(n.id), list: listOf(lone.map(quoted)) }), ids, me);
    }
  }
}

/** Trägt ein Ablauf (Daten, wie gespeichert) Medien an Schritten — oder ist er als Ablauf eines Odcinek markiert? (Für die Schnellprüfung, ob etwas zu tun ist.) */
export function flowHasStory(data: Data): boolean {
  if (isEpisodeUse(data.use)) return true;
  const graph = isObject(data.graph) ? data.graph : {};
  return (Array.isArray(graph.nodes) ? graph.nodes : []).some((n) => isObject(n) && isObject(n.config) && STEP_MEDIA_KEYS.some((k) => k !== 'links' && (n.config as Data)[k] !== undefined));
}
