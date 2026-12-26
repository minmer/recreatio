/**
 * 2026-12-11 — COGITA-SCHICHTEN (documentation/cogita-layers/DESIGN.md §2.6): die gemeinsamen Typen der Erzählschicht
 * (Odcinki), der Arbeitsblätter (Arkusze), der Stunden (Zajęcia) und der Medien — rein (ohne React, ohne Speicher), auch im
 * Jint-Bündel des Dienstes. Hier wird nur gelesen und geschrieben, was gespeichert ist; was daraus folgt, rechnen die Pakete
 * (`episode/`, `worksheet/`, `classSession/`, `media/`, `layers/layerChecks.ts`).
 * <code>
 *   Frage     "scope": base (Vorgabe) | narrative | worksheet | class, "owner": die Kennung des Odcinek / Arkusz / der Zajęcia
 *   Odcinek   Doc-Art `episode`       — Segmente, Marken, Haltepunkte, Fragen an Zeitpunkten
 *   Arkusz    Doc-Art `worksheet`     — gemeinsame Daten, Phasen, Aufgaben mit Schritten
 *   Zajęcia   Doc-Art `classsession`  — Folien, Ablaufteile, Odcinki, Arkusze, Fragen der Reihe nach
 *   Medium    Doc-Art `media`         — eine Datei (versiegelt in Stücken), Dauer, Art, Grösse
 * </code>
 * Zeiten: Sekunden (Zahl) oder "m:ss" / "h:mm:ss" im JSON, gespeichert als Sekunden.
 */

import type { MediaRef } from '../schema';
import { isObject } from '../../core/jsonKit';
import { readSync, syncJson, type SyncSpan } from '../story/sync';

/* -- Der Kontext einer Frage ------------------------------------------------------------------------------------------------ */

export const SCOPES = ['base', 'narrative', 'worksheet', 'class'] as const;
export type Scope = (typeof SCOPES)[number];
/** Ein Kontext, der eine Frage bindet (alles ausser `base`). */
export type BoundScope = Exclude<Scope, 'base'>;
/** Die Doc-Art, die eine gebundene Frage besitzt. */
export type OwnerKind = 'episode' | 'worksheet' | 'classsession';

/** Der Kontext aus dem Gespeicherten: fehlt er oder ist er unbekannt — `base` (alle bisherigen Fragen). */
export const readScope = (v: unknown): Scope => {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return (SCOPES as readonly string[]).includes(s) ? (s as Scope) : 'base';
};

/** Ist dieser Kontext gebunden (nie in Wiederholungen, Eroberung, Einstufung …)? */
export const isBoundScope = (s: Scope): s is BoundScope => s !== 'base';

const OWNER_KIND: Readonly<Record<BoundScope, OwnerKind>> = { narrative: 'episode', worksheet: 'worksheet', class: 'classsession' };
const SCOPE_OF: Readonly<Record<OwnerKind, BoundScope>> = { episode: 'narrative', worksheet: 'worksheet', classsession: 'class' };

/** Welche Doc-Art eine Frage dieses Kontexts besitzt. */
export const ownerKindOf = (s: BoundScope): OwnerKind => OWNER_KIND[s];
/** Der Kontext der Fragen, die ein Dokument dieser Art besitzt. */
export const scopeOfOwnerKind = (k: OwnerKind): BoundScope => SCOPE_OF[k];

/** Der Besitzer einer gebundenen Frage (die Kennung des Dokuments, im JSON `@name`) — `undefined`: keiner. */
export const readOwner = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);

/** Eine gebundene Fassung einer Gruppe, wie sie die Basisfassungen tragen (`Card.bound`): Schlüssel und Fingerabdruck. */
export interface BoundMember {
  readonly key: string;
  readonly fingerprint: string;
}

/** Ist diese Karte an einen Kontext gebunden? (`Card.scope` fehlt bei jeder Basisfrage.) */
export const isBound = (card: { readonly scope?: BoundScope }): boolean => card.scope !== undefined;

/** Woher eine Antwort im Kontext kommt (`AnswerRecord.via`): `episode:<id>`, `worksheet:<id>`, `class:<id>`. */
export const contextVia = (kind: OwnerKind, id: string): string => `${kind === 'classsession' ? 'class' : kind}:${id}`;

/** Die Stelle eines Lernenden in einem Odcinek (`FlowPosition.flow`). */
export const EPISODE_POSITION = (id: string): string => `episode:${id}`;

/* -- Zeiten ------------------------------------------------------------------------------------------------------------- */

/** 860 | "860" | "14:20" | "1:02:03" → Sekunden; `null`: keine Zeit. */
export function readTime(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 1000) / 1000 : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (m === null) return null;
  const h = m[1] === undefined ? 0 : Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  if (sec >= 60 || (m[1] !== undefined && min >= 60)) return null;
  return h * 3600 + min * 60 + sec;
}

/** 860 → "14:20", 3723 → "1:02:03" (ganze Sekunden). */
export function timeText(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/* -- Bausteine ---------------------------------------------------------------------------------------------------------- */

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const opt = (v: unknown): string | undefined => { const s = text(v); return s === '' ? undefined : s; };
const strings = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map(text).filter((x) => x !== ''))];
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Eine Kennung je Stück: die gegebene, sonst `<prefix><n>` — nie doppelt. */
const idsFor = (items: readonly Record<string, unknown>[], prefix: string): string[] => {
  const taken = new Set<string>();
  return items.map((o, i) => {
    let id = text(o.id);
    if (id === '' || taken.has(id)) { let n = i + 1; while (taken.has(`${prefix}${n}`)) n += 1; id = `${prefix}${n}`; }
    taken.add(id);
    return id;
  });
};

/** Worauf ein Stück verweist: Türme (`@name`/Kennung), Gruppen (Namen wie in "group"), Folien der Basis. */
export interface Links {
  readonly towers: readonly string[];
  readonly groups: readonly string[];
  readonly slides: readonly string[];
}

export const NO_LINKS: Links = { towers: [], groups: [], slides: [] };

/** Die Verweise eines Objekts (`towers`, `groups`, `slides`). */
export const readLinks = (raw: unknown): Links => {
  const o = isObject(raw) ? raw : {};
  return { towers: strings(o.towers), groups: strings(o.groups), slides: strings(o.slides) };
};

const linksJson = (l: Links): Record<string, unknown> => ({
  ...(l.towers.length === 0 ? {} : { towers: [...l.towers] }), ...(l.groups.length === 0 ? {} : { groups: [...l.groups] }), ...(l.slides.length === 0 ? {} : { slides: [...l.slides] })
});
const isEmptyLinks = (l: Links): boolean => l.towers.length === 0 && l.groups.length === 0 && l.slides.length === 0;

/** Vereinigung mehrerer Verweise, in der Reihenfolge des ersten Vorkommens. */
export const mergeLinks = (...all: readonly Links[]): Links => ({
  towers: [...new Set(all.flatMap((l) => l.towers))], groups: [...new Set(all.flatMap((l) => l.groups))], slides: [...new Set(all.flatMap((l) => l.slides))]
});

/* -- Medien ------------------------------------------------------------------------------------------------------------- */

/** Eine versiegelte Datei in Stücken (RCP2-Gestalt der Dateilinks, `media/mediaSeal.ts`). */
export interface PiecedRef extends MediaRef {
  readonly pieced: true;
  /** Grösse eines Stücks in Bytes (4 MiB). */
  readonly piece: number;
  /** Wie viele Stücke (ohne den Kopf). */
  readonly pieces: number;
}

export interface MediaDoc {
  readonly id: string;
  readonly ref?: string;
  readonly name: string;
  readonly mime: string;
  /** Sekunden, beim Hochladen im Browser gemessen. */
  readonly duration: number | null;
  /** Bytes der unversiegelten Datei. */
  readonly size: number | null;
  /** Die hochgeladene Datei; fehlt sie, ist das Medium nur beschrieben (ein Import ohne Datei). */
  readonly file?: PiecedRef;
  /** Der Pfad im ZIP-Paket (Export/Import). */
  readonly package?: string;
}

const readPieced = (raw: unknown): PiecedRef | undefined => {
  if (!isObject(raw) || text(raw.file) === '') return undefined;
  const piece = finite(raw.piece);
  const pieces = finite(raw.pieces);
  const type = raw.type === 'audio' || raw.type === 'video' || raw.type === 'image' || raw.type === 'document' ? raw.type : 'document';
  return {
    file: text(raw.file), type, pieced: true, piece: piece === null ? 4 * 1024 * 1024 : Math.max(1, Math.round(piece)), pieces: pieces === null ? 0 : Math.max(0, Math.round(pieces)),
    ...(opt(raw.name) === undefined ? {} : { name: opt(raw.name)! }), ...(opt(raw.mime) === undefined ? {} : { mime: opt(raw.mime)! }), ...(opt(raw.library) === undefined ? {} : { library: opt(raw.library)! })
  } as PiecedRef;
};

export function readMediaDoc(id: string, data: unknown): MediaDoc {
  const d = isObject(data) ? data : {};
  const duration = readTime(d.duration);
  const size = finite(d.size);
  const file = readPieced(d.file);
  return {
    id, ...refOf(d), name: text(d.name) || id, mime: text(d.mime), duration, size: size === null ? null : Math.max(0, Math.round(size)),
    ...(file === undefined ? {} : { file }), ...(opt(d.package) === undefined ? {} : { package: opt(d.package)! })
  };
}

export const mediaJson = (m: MediaDoc): Record<string, unknown> => ({
  name: m.name, mime: m.mime, ...(m.duration === null ? {} : { duration: m.duration }), ...(m.size === null ? {} : { size: m.size }),
  ...(m.file === undefined ? {} : { file: { ...m.file } }), ...(m.package === undefined ? {} : { package: m.package })
});

/** Der bleibende Name eines Dokuments (`_ref` aus einem Import). */
const refOf = (d: Record<string, unknown>): { ref?: string } => { const r = opt(d._ref); return r === undefined ? {} : { ref: r }; };

/* -- Odcinki ------------------------------------------------------------------------------------------------------------ */

export type EpisodeKind = 'audio' | 'video' | 'story';

export interface Segment {
  readonly id: string;
  readonly name: string;
  /** Das Medium dieses Segments (aneinander gespielt) — oder keines (Kapitel einer Datei, Text/Folien). */
  readonly media?: string;
  /** Kapitel einer Datei: von/bis in Sekunden. */
  readonly from?: number;
  readonly to?: number;
  /** Folien, die das Segment zeigt (Art `story`, oder dazu). */
  readonly slides: readonly string[];
  readonly text?: string;
  readonly links: Links;
}

export interface Marker {
  readonly id: string;
  readonly at: number;
  readonly links: Links;
}

export interface Checkpoint {
  readonly id: string;
  /** Nach diesem Segment … */
  readonly after?: string;
  /** … oder zu dieser Zeit (Sekunden). */
  readonly at?: number;
  readonly name?: string;
  /** Die Gruppen, die hier sitzen sollten; fehlt es: alles, was seit dem vorigen Haltepunkt verlinkt wurde (D10). */
  readonly groups?: readonly string[];
}

export interface EpisodeQuestion {
  readonly question: string;
  readonly at?: number;
  readonly after?: string;
}

export interface Episode {
  readonly id: string;
  readonly ref?: string;
  readonly name: string;
  readonly kind: EpisodeKind;
  readonly description: string;
  /** Türme, die diese Geschichte berührt (zeigt, verlinkt). Was sie davon EINFÜHRT, sagt `introduces`. */
  readonly towers: readonly string[];
  /**
   * 2026-12-20 (Eigentümer: eine Geschichte hat Voraussetzungen und führt Neues ein, wie ein Turm) — `needs`: Türme, die man vorher
   * können soll: auf der Karte bleibt die Geschichte so lange zu (das Schloss ihrer Person), in der Liste steht nur der Satz „Najpierw: …“. Leer (`[]`): für jeden offen, auch ohne jedes Vorwissen. Fehlt der
   * Schlüssel: nicht angegeben — die Karte leitet sie aus den Voraussetzungen der berührten Türme ab, und die Kontrolle bittet darum.
   */
  readonly needs?: readonly string[];
  /** 2026-12-20 — Türme, deren Wissen diese Geschichte erklärt oder einführt (nur ein Verweis; erobert wird im Turm). Fehlt: nicht angegeben. */
  readonly introduces?: readonly string[];
  /**
   * 2026-12-24 (guardians order §7) — WAS DIE PERSON DER GESCHICHTE SELBST SAGT, ein oder zwei Sätze: `before` mit dem Schloss (bevor man
   * mit ihr reden kann: „Zeig mir, was du schon weißt."), `welcome` danach (statt des Schlosses eine Sprechblase). Fehlt: ein allgemeiner
   * Satz der App. `needs` kann dafür auch einzelne Fragen nennen: genau diese fragt sie.
   */
  readonly before?: string;
  readonly welcome?: string;
  /** Eine lange Datei mit Marken (sonst Medien je Segment). */
  readonly media?: string;
  readonly segments: readonly Segment[];
  readonly markers: readonly Marker[];
  readonly checkpoints: readonly Checkpoint[];
  readonly questions: readonly EpisodeQuestion[];
  readonly authored?: AuthoredStamp;
  /**
   * 2026-12-13 (Geschichten, documentation/cogita-stories) — DER ABLAUF, DEN DIESER ODCINEK SPIELT (Kennung, im JSON "@name"): statt
   * Segmenten Schritte; `checkpoints[].after` nennt dann einen Schritt. Fehlt er: Segmente wie bisher.
   */
  readonly flow?: string;
  /** 2026-12-13 — eine lange Aufnahme (`media`): ihre Text–Ton-Spannen in Sekunden der ganzen Datei (aus "sync" oder der VTT "syncFile"). */
  readonly sync?: readonly SyncSpan[];
  readonly syncFile?: string;
  /** 2026-12-13 — Hören: die Pause zwischen zwei Schritten (Sekunden, 0–10; fehlt: die Vorgabe des Spielers). */
  readonly pause?: number;
  /** 2026-12-14 — das Bild der Geschichte selbst (Titelbild auf ihrer Karte und am Anfang): ein Medium oder eine Grafik, mit Beschreibung. */
  readonly image?: string;
  readonly alt?: string;
}

export function readEpisode(id: string, data: unknown): Episode {
  const d = isObject(data) ? data : {};
  const segs = list(d.segments);
  const segIds = idsFor(segs, 's');
  const segments = segs.map((o, i): Segment => {
    const from = readTime(o.from);
    const to = readTime(o.to);
    return {
      id: segIds[i]!, name: text(o.name) || segIds[i]!, ...(opt(o.media) === undefined ? {} : { media: opt(o.media)! }),
      ...(from === null ? {} : { from }), ...(to === null ? {} : { to }), slides: strings(o.slides), ...(opt(o.text) === undefined ? {} : { text: text(o.text) }),
      links: readLinks(o.links)
    };
  });
  const marks = list(d.markers).map((o) => ({ o, at: readTime(o.at) })).filter((x): x is { o: Record<string, unknown>; at: number } => x.at !== null);
  const markIds = idsFor(marks.map((x) => x.o), 'k');
  const cps = list(d.checkpoints);
  const cpIds = idsFor(cps, 'c');
  const kind: EpisodeKind = d.kind === 'video' || d.kind === 'story' || d.kind === 'audio' ? d.kind : 'audio';
  const authored = readAuthored(d._authored);
  const sync = readSync(d.sync);
  const pause = finite(d.pause);
  return {
    id, ...refOf(d), name: text(d.name) || id, kind, description: text(d.description), towers: strings(d.towers),
    ...(Array.isArray(d.needs) ? { needs: strings(d.needs) } : {}), ...(Array.isArray(d.introduces) ? { introduces: strings(d.introduces) } : {}),
    ...(text(d.before) === '' ? {} : { before: text(d.before) }), ...(text(d.welcome) === '' ? {} : { welcome: text(d.welcome) }),
    ...(opt(d.media) === undefined ? {} : { media: opt(d.media)! }),
    ...(opt(d.flow) === undefined ? {} : { flow: opt(d.flow)! }),
    ...(sync.length === 0 ? {} : { sync }),
    ...(opt(d.syncFile) === undefined ? {} : { syncFile: opt(d.syncFile)! }),
    ...(pause === null ? {} : { pause: Math.max(0, Math.min(10, pause)) }),
    ...(opt(d.image) === undefined ? {} : { image: opt(d.image)! }), ...(opt(d.alt) === undefined ? {} : { alt: text(d.alt) }),
    segments,
    markers: marks.map((x, i) => ({ id: markIds[i]!, at: x.at, links: readLinks(x.o.links) })),
    checkpoints: cps.map((o, i): Checkpoint => {
      const at = readTime(o.at);
      return {
        id: cpIds[i]!, ...(opt(o.after) === undefined ? {} : { after: opt(o.after)! }), ...(at === null ? {} : { at }), ...(opt(o.name) === undefined ? {} : { name: opt(o.name)! }),
        ...(Array.isArray(o.groups) ? { groups: strings(o.groups) } : {})
      };
    }),
    questions: list(d.questions).flatMap((o): EpisodeQuestion[] => {
      const q = text(o.question);
      if (q === '') return [];
      const at = readTime(o.at);
      return [{ question: q, ...(at === null ? {} : { at }), ...(opt(o.after) === undefined ? {} : { after: opt(o.after)! }) }];
    }),
    ...(authored === null ? {} : { authored })
  };
}

/** 2026-12-20 — alle Türme, die ein Odcinek berührt (Verweise, wie sie dastehen): seine eigenen, die seiner Segmente und Marken, die eingeführten. Nicht: was er voraussetzt. */
export const episodeTowerRefs = (e: Pick<Episode, 'towers' | 'segments' | 'markers' | 'introduces'>): string[] =>
  [...new Set([...e.towers, ...e.segments.flatMap((s) => s.links.towers), ...e.markers.flatMap((m) => m.links.towers), ...(e.introduces ?? [])])];

/** Wie ein Odcinek gespeichert wird (ohne Kennung und `_ref`; `_authored` schreibt der Import beim Speichern). */
export const episodeJson = (e: Episode): Record<string, unknown> => ({
  name: e.name, kind: e.kind, ...(e.description === '' ? {} : { description: e.description }), towers: [...e.towers],
  ...(e.needs === undefined ? {} : { needs: [...e.needs] }), ...(e.introduces === undefined ? {} : { introduces: [...e.introduces] }),
  ...(e.before === undefined ? {} : { before: e.before }), ...(e.welcome === undefined ? {} : { welcome: e.welcome }),
  ...(e.media === undefined ? {} : { media: e.media }),
  ...(e.flow === undefined ? {} : { flow: e.flow }),
  ...(e.sync === undefined ? {} : { sync: syncJson(e.sync) }),
  ...(e.syncFile === undefined ? {} : { syncFile: e.syncFile }),
  ...(e.pause === undefined ? {} : { pause: e.pause }),
  ...(e.image === undefined ? {} : { image: e.image }), ...(e.alt === undefined ? {} : { alt: e.alt }),
  segments: e.segments.map((s) => ({
    id: s.id, name: s.name, ...(s.media === undefined ? {} : { media: s.media }), ...(s.from === undefined ? {} : { from: s.from }), ...(s.to === undefined ? {} : { to: s.to }),
    ...(s.slides.length === 0 ? {} : { slides: [...s.slides] }), ...(s.text === undefined ? {} : { text: s.text }), ...(isEmptyLinks(s.links) ? {} : { links: linksJson(s.links) })
  })),
  markers: e.markers.map((m) => ({ id: m.id, at: m.at, ...(isEmptyLinks(m.links) ? {} : { links: linksJson(m.links) }) })),
  checkpoints: e.checkpoints.map((c) => ({
    id: c.id, ...(c.after === undefined ? {} : { after: c.after }), ...(c.at === undefined ? {} : { at: c.at }), ...(c.name === undefined ? {} : { name: c.name }),
    ...(c.groups === undefined ? {} : { groups: [...c.groups] })
  })),
  questions: e.questions.map((q) => ({ question: q.question, ...(q.at === undefined ? {} : { at: q.at }), ...(q.after === undefined ? {} : { after: q.after }) }))
});

/* -- Arkusze ------------------------------------------------------------------------------------------------------------ */

export const PURPOSES = ['review', 'core', 'application'] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface SharedValue {
  readonly symbol: string;
  readonly name: string;
  readonly value: number | string;
  readonly unit?: string;
  readonly note?: string;
}

export interface WorksheetStep {
  readonly label: string;
  /** Eine Frage mit `scope: "worksheet"` (Kennung oder `@name`). */
  readonly question: string;
}

export interface WorksheetTask {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly links: Links;
  /** Zwischenwerte, je einzeln geprüft. */
  readonly steps: readonly WorksheetStep[];
  /** Der Endwert (eine Frage). */
  readonly final?: string;
  /** Die Formel aus Bausteinen (eine Frage der Art `build`). */
  readonly formula?: string;
  readonly hints: readonly string[];
  /** Die Musterlösung (Zapis) — nur im Antwortschlüssel und nach der Selbstkontrolle. */
  readonly solution?: string;
  /** Selbstkontrolle: auf Papier lösen, nur das Ergebnis eingeben, dann vergleichen (D19). */
  readonly selfCheck: boolean;
  /** Antwortzeilen im Druck (Vorgabe 4). */
  readonly space: number;
}

export interface Phase {
  readonly id: string;
  readonly name: string;
  readonly purpose: Purpose;
  readonly intro?: string;
  readonly tasks: readonly WorksheetTask[];
}

export interface Worksheet {
  readonly id: string;
  readonly ref?: string;
  readonly name: string;
  readonly subject?: string;
  readonly story?: string;
  readonly data: readonly SharedValue[];
  readonly phases: readonly Phase[];
  readonly authored?: AuthoredStamp;
  /** 2026-12-21 — `"compare": true`: after handing in, a learner may show their bench to the others, without a name (`benchShare.ts`). */
  readonly compare?: boolean;
}

export const DEFAULT_SPACE = 4;

export function readWorksheet(id: string, data: unknown): Worksheet {
  const d = isObject(data) ? data : {};
  const phases = list(d.phases);
  const phaseIds = idsFor(phases, 'p');
  const taskTaken = new Set<string>();
  const authored = readAuthored(d._authored);
  return {
    id, ...refOf(d), name: text(d.name) || id, ...(opt(d.subject) === undefined ? {} : { subject: opt(d.subject)! }), ...(opt(d.story) === undefined ? {} : { story: text(d.story) }),
    data: list(d.data).flatMap((o): SharedValue[] => {
      const symbol = text(o.symbol);
      const value = finite(o.value) ?? (typeof o.value === 'string' && o.value.trim() !== '' ? o.value.trim() : null);
      if (symbol === '' && text(o.name) === '') return [];
      return [{ symbol, name: text(o.name), value: value ?? '', ...(opt(o.unit) === undefined ? {} : { unit: opt(o.unit)! }), ...(opt(o.note) === undefined ? {} : { note: opt(o.note)! }) }];
    }),
    phases: phases.map((p, i): Phase => {
      const tasks = list(p.tasks);
      return {
        id: phaseIds[i]!, name: text(p.name) || phaseIds[i]!, purpose: (PURPOSES as readonly string[]).includes(text(p.purpose)) ? (text(p.purpose) as Purpose) : 'core',
        ...(opt(p.intro) === undefined ? {} : { intro: text(p.intro) }),
        tasks: tasks.map((o, j): WorksheetTask => {
          let tid = text(o.id);
          if (tid === '' || taskTaken.has(tid)) { let n = j + 1; while (taskTaken.has(`${phaseIds[i]}t${n}`)) n += 1; tid = `${phaseIds[i]}t${n}`; }
          taskTaken.add(tid);
          const space = finite(o.space);
          return {
            id: tid, title: text(o.title), text: text(o.text), links: mergeLinks(readLinks(o), readLinks(o.links)),
            steps: list(o.steps).flatMap((s) => (text(s.question) === '' ? [] : [{ label: text(s.label), question: text(s.question) }])),
            ...(opt(o.final) === undefined ? {} : { final: opt(o.final)! }), ...(opt(o.formula) === undefined ? {} : { formula: opt(o.formula)! }),
            hints: strings(o.hints), ...(opt(o.solution) === undefined ? {} : { solution: text(o.solution) }),
            selfCheck: o.selfCheck === true, space: space === null ? DEFAULT_SPACE : Math.max(0, Math.min(30, Math.round(space)))
          };
        })
      };
    }),
    ...(authored === null ? {} : { authored }), ...(d.compare === true ? { compare: true } : {})
  };
}

export const worksheetJson = (w: Worksheet): Record<string, unknown> => ({
  name: w.name, ...(w.compare === true ? { compare: true } : {}), ...(w.subject === undefined ? {} : { subject: w.subject }), ...(w.story === undefined ? {} : { story: w.story }),
  data: w.data.map((v) => ({ symbol: v.symbol, name: v.name, value: v.value, ...(v.unit === undefined ? {} : { unit: v.unit }), ...(v.note === undefined ? {} : { note: v.note }) })),
  phases: w.phases.map((p) => ({
    id: p.id, name: p.name, purpose: p.purpose, ...(p.intro === undefined ? {} : { intro: p.intro }),
    tasks: p.tasks.map((k) => ({
      id: k.id, title: k.title, ...(k.text === '' ? {} : { text: k.text }), ...linksJson(k.links),
      steps: k.steps.map((s) => ({ label: s.label, question: s.question })),
      ...(k.final === undefined ? {} : { final: k.final }), ...(k.formula === undefined ? {} : { formula: k.formula }),
      ...(k.hints.length === 0 ? {} : { hints: [...k.hints] }), ...(k.solution === undefined ? {} : { solution: k.solution }),
      ...(k.selfCheck ? { selfCheck: true } : {}), ...(k.space === DEFAULT_SPACE ? {} : { space: k.space })
    }))
  }))
});

/* -- Zajęcia ------------------------------------------------------------------------------------------------------------ */

export type SessionItemBody =
  | { readonly kind: 'slides'; readonly slides: readonly string[] }
  | { readonly kind: 'flow'; readonly flow: string; readonly from?: string; readonly to?: string }
  | { readonly kind: 'episode'; readonly episode: string; readonly from?: string; readonly to?: string }
  | { readonly kind: 'worksheet'; readonly worksheet: string; readonly phase?: string }
  | { readonly kind: 'question'; readonly question: string };

export type SessionItem = SessionItemBody & {
  readonly id: string;
  /** Was der Punkt selbst verlinkt; was er mitbringt (Folien, Segmente, Aufgaben, die Gruppe der Frage), rechnet `sessionModel.ts`. */
  readonly links: Links;
  readonly note?: string;
};

export interface ClassSession {
  readonly id: string;
  readonly ref?: string;
  readonly name: string;
  /** Die Klasse (ein Bereich), mit der die Stunde gehalten wird — fehlt: beim Start gewählt. */
  readonly forClass?: string;
  readonly items: readonly SessionItem[];
  readonly authored?: AuthoredStamp;
}

const range = (o: Record<string, unknown>): { from?: string; to?: string } => ({ ...(opt(o.from) === undefined ? {} : { from: opt(o.from)! }), ...(opt(o.to) === undefined ? {} : { to: opt(o.to)! }) });

function itemBody(o: Record<string, unknown>): SessionItemBody | null {
  if (opt(o.question) !== undefined) return { kind: 'question', question: opt(o.question)! };
  if (opt(o.episode) !== undefined) return { kind: 'episode', episode: opt(o.episode)!, ...range(o) };
  if (opt(o.worksheet) !== undefined) return { kind: 'worksheet', worksheet: opt(o.worksheet)!, ...(opt(o.phase) === undefined ? {} : { phase: opt(o.phase)! }) };
  if (opt(o.flow) !== undefined) return { kind: 'flow', flow: opt(o.flow)!, ...range(o) };
  const slides = strings(o.slides);
  return slides.length > 0 ? { kind: 'slides', slides } : null;
}

export function readClassSession(id: string, data: unknown): ClassSession {
  const d = isObject(data) ? data : {};
  const raw = list(d.items).map((o) => ({ o, body: itemBody(o) })).filter((x): x is { o: Record<string, unknown>; body: SessionItemBody } => x.body !== null);
  const ids = idsFor(raw.map((x) => x.o), 'i');
  const authored = readAuthored(d._authored);
  return {
    id, ...refOf(d), name: text(d.name) || id, ...(opt(d.forClass) === undefined ? {} : { forClass: opt(d.forClass)! }),
    items: raw.map((x, i): SessionItem => ({
      ...x.body, id: ids[i]!, links: { towers: strings(x.o.towers), groups: strings(x.o.groups), slides: [] }, ...(opt(x.o.note) === undefined ? {} : { note: text(x.o.note) })
    })),
    ...(authored === null ? {} : { authored })
  };
}

export const classSessionJson = (s: ClassSession): Record<string, unknown> => ({
  name: s.name, ...(s.forClass === undefined ? {} : { forClass: s.forClass }),
  items: s.items.map((it) => {
    const { id, links, note, kind: _kind, ...body } = it as SessionItem & Record<string, unknown>;
    const plain = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]));
    return { id, ...plain, ...(links.towers.length === 0 ? {} : { towers: [...links.towers] }), ...(links.groups.length === 0 ? {} : { groups: [...links.groups] }), ...(note === undefined ? {} : { note }) };
  })
});

/* -- Stand beim Verfassen (D31) ----------------------------------------------------------------------------------------- */

/**
 * Was beim letzten Speichern eines Odcinek, Arkusz oder der Zajęcia galt (`data._authored`): je verlinkter Gruppe die Zahl ihrer
 * Fassungen, je verlinktem Turm ein Fingerabdruck seiner Karten — `layer.baseChanged` vergleicht damit.
 */
export interface AuthoredStamp {
  readonly at: string;
  readonly groups: Readonly<Record<string, number>>;
  readonly towers: Readonly<Record<string, string>>;
}

export function readAuthored(raw: unknown): AuthoredStamp | null {
  if (!isObject(raw)) return null;
  const groups: Record<string, number> = {};
  const towers: Record<string, string> = {};
  if (isObject(raw.groups)) for (const [k, v] of Object.entries(raw.groups)) { const n = finite(v); if (n !== null) groups[k] = Math.max(0, Math.round(n)); }
  if (isObject(raw.towers)) for (const [k, v] of Object.entries(raw.towers)) if (typeof v === 'string') towers[k] = v;
  return { at: text(raw.at), groups, towers };
}
