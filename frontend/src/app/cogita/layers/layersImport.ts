/**
 * 2026-12-11 — DIE SCHICHTEN IM KURS-JSON (`recreatio.cogita.course`, DESIGN.md §6): was `json.ts` beim Export und Import für Medien,
 * Odcinki, Arkusze, Zajęcia und den Besitzer gebundener Fragen braucht. Rein.
 * <code>
 *   Export   die Frage: "owner" als @name des Dokuments; ein Medium: "package" (Pfad im ZIP) statt "file" (die Bytes reisen im Paket)
 *   Import   "owner": @name / bleibender Name / Kennung → die Kennung des Dokuments (ein unbekannter bleibt stehen: layer.boundNoOwner)
 *            ein Medium, das es schon gibt, behält seine Datei und ihre gemessenen Werte (nie aus dem Import, D29/§2.2)
 *            Verweise eines Dokuments der Schichten ins Leere bleiben als "@name" stehen — die Prüfung meldet sie (layer.linkGone)
 *   VTT      2026-12-13 (Geschichten, S7) — "syncFile" an einem Schritt, einer Folie, einem Odcinek: die Datei aus dem Paket wird gelesen
 *            und als "sync" (Spannen) daneben gelegt, bevor der Plan entsteht (`withSyncFiles`); "syncFile" bleibt als Herkunft. Ein
 *            neuer Import mit berichtigter VTT ersetzt die Spannen an derselben Stelle (dieselben Schritte, dieselben Namen)
 * </code>
 */

import { isObject, trimmed as str } from '../../core/jsonKit';
import type { DocKind } from '../kinds';
import { t } from '../../core/i18n';
import type { OwnerKind } from './layers';
import { parseVtt, syncJson, type VttErrorReason } from '../story/sync';

/** Die Dokumente der Schichten (ihre Verweise bleiben beim Import stehen, wenn sie nicht aufgehen). */
export const LAYER_DOC_KINDS: readonly DocKind[] = ['media', 'episode', 'worksheet', 'classsession'];
/** Wer gebundene Fragen besitzt — in dieser Reihenfolge sucht der Import einen Besitzer. */
export const OWNER_DOC_KINDS: readonly OwnerKind[] = ['episode', 'worksheet', 'classsession'];

const EXT: Readonly<Record<string, string>> = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'audio/webm': 'weba', 'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov',
  /* 2026-12-13 (Geschichten) — Bilder als Medien (`story/storyCore.ts` `IMAGE_MIMES`). */
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg'
};

/**
 * Der Pfad eines Mediums im ZIP-Paket: der gespeicherte ("package" aus einem früheren Import), sonst `media/<bleibender Name>.<endung>`
 * (eindeutig, weil die Namen es sind) — die Endung aus dem Namen der Datei, sonst aus der Art.
 */
export function mediaPackagePath(id: string, data: Readonly<Record<string, unknown>>): string {
  const had = str(data.package);
  if (had !== '') return had;
  const name = str(data._ref) || id;
  const file = isObject(data.file) ? str(data.file.name) : '';
  const fromName = /\.([A-Za-z0-9]{1,5})$/.exec(file)?.[1]?.toLowerCase();
  const ext = fromName ?? EXT[str(data.mime).toLowerCase()] ?? 'bin';
  return `media/${name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'plik'}.${ext}`;
}

/** Ein Medium hinaus: ohne "file" (die Kennung der Datei gilt nur in dieser Baza), mit "package". `keepFile`: für die Abschrift (MCP). */
export function mediaOut(id: string, data: Readonly<Record<string, unknown>>, keepFile: boolean): Record<string, unknown> {
  const { file, ...rest } = data;
  return { ...rest, ...(keepFile && file !== undefined ? { file } : {}), package: mediaPackagePath(id, data) };
}

/**
 * Ein Medium herein: gibt es es schon mit Datei und bringt der Import keine, bleibt die Datei — mit Dauer, Art und Grösse, wie sie beim
 * Hochladen gemessen wurden (nie aus dem Import). Bringt er eine (nach dem Hochladen aus dem Paket), gilt sie.
 */
export function mediaIn(had: Readonly<Record<string, unknown>> | undefined, data: Record<string, unknown>): Record<string, unknown> {
  if (data.file !== undefined || had === undefined || !isObject(had.file)) return data;
  return {
    ...data, file: had.file,
    ...(had.duration === undefined ? {} : { duration: had.duration }), ...(had.mime === undefined ? {} : { mime: had.mime }), ...(had.size === undefined ? {} : { size: had.size })
  };
}

/* -- Die Dateien zum Import --------------------------------------------------------------------------------------------------------- */

/** Ein Medium des Plans, das noch keine Datei hat: sein Pfad im Paket und die gewählte Datei dazu (fehlt sie: `null`). */
export interface MediaNeed<F> {
  readonly id: string;
  readonly name: string;
  /** "" — das Medium nennt keinen Pfad (es lässt sich nur im Odcinek hochladen). */
  readonly path: string;
  readonly file: F | null;
  /** 2026-12-23 (Eigentümer) — das Medium hat schon eine gespeicherte Datei; die gewählte ersetzt sie (nur mit `replace`). */
  readonly replaces: boolean;
}

/**
 * Was ein Plan an Dateien braucht: jedes Medium, das er speichert und das danach keine Datei hätte (ein vorhandenes behält seine,
 * `mediaIn`). `find(path)`: die gewählte Datei (`packageFile` aus `mediaPackage.ts` — genau unter dem Pfad oder nach dem Dateinamen).
 */
export function mediaNeeds<F>(
  docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Readonly<Record<string, unknown>> }[],
  find: (path: string, id: string) => F | undefined,
  replace = false
): MediaNeed<F>[] {
  return docs.filter((d) => d.kind === 'media').flatMap((d): MediaNeed<F>[] => {
    const path = str(d.data.package);
    const name = str(d.data.name) || str(d.data._ref) || d.id;
    /* 2026-12-13 (S15) — ohne Pfad: eine Datei, die einzeln an dieses Medium gehängt wurde (nach seiner Kennung). */
    const file = find(path, d.id) ?? null;
    if (!isObject(d.data.file)) return [{ id: d.id, name, path, file, replaces: false }];
    /* 2026-12-23 (Eigentümer) — ERSETZEN: ein gespeichertes Medium mit Datei bekommt die gewählte nur, wenn der Besitzer es will. */
    return replace && file !== null ? [{ id: d.id, name, path, file, replaces: true }] : [];
  });
}

/**
 * 2026-12-23 — wie viele Medien MIT gespeicherter Datei eine gewählte Datei hätten (das Angebot „ersetzen" erscheint nur dann).
 */
export const mediaReplaceable = <F>(
  docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Readonly<Record<string, unknown>> }[],
  find: (path: string, id: string) => F | undefined
): number => docs.filter((d) => d.kind === 'media' && isObject(d.data.file) && find(str(d.data.package), d.id) !== undefined).length;

type PlanDoc = { readonly id: string; readonly kind: DocKind; readonly isNew: boolean; readonly data: Record<string, unknown> };

/**
 * 2026-12-19 — DATEIEN ZU SCHON GESPEICHERTEN MEDIEN: ein Medium ohne eigene Änderung fällt aus dem entschiedenen Plan — und mit ihm die
 * angehängte Datei („Nichts zu speichern“, obwohl 11 Dateien bereitlagen). Hier kommt es zurück, in seiner GESPEICHERTEN Gestalt (nicht
 * angenommene Änderungen bleiben aus); ein abgewähltes neues Medium bleibt draussen.
 * `needs`: was mit gewählter Datei wirklich hochgeht.
 */
export function withAttached<D extends PlanDoc, P extends { readonly docs: readonly D[] }, F>(
  decided: P, proposed: readonly D[], stored: (id: string) => Readonly<Record<string, unknown>> | undefined, find: (path: string, id: string) => F | undefined,
  replace = false
): { plan: P; needs: (MediaNeed<F> & { readonly file: F })[] } {
  const ready = mediaNeeds(proposed, find, replace).filter((n): n is MediaNeed<F> & { readonly file: F } => n.file !== null);
  const inPlan = new Set(decided.docs.map((d) => d.id));
  const byId = new Map(proposed.map((d) => [d.id, d]));
  const back = ready.flatMap((n) => {
    const d = byId.get(n.id)!;
    const had = d.isNew || inPlan.has(n.id) ? undefined : stored(n.id);
    return had === undefined ? [] : [{ ...d, data: { ...had } }];
  });
  const plan = back.length === 0 ? decided : { ...decided, docs: [...decided.docs, ...back] };
  const saved = new Set(plan.docs.map((d) => d.id));
  return { plan, needs: ready.filter((n) => saved.has(n.id)) };
}

/** Die hochgeladenen Dateien in den Plan: das Medium bekommt "file", Art, Grösse und Dauer, wie sie beim Hochladen gemessen wurden. */
export function withUploaded<P extends { readonly docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Record<string, unknown> }[] }>(
  plan: P, uploaded: ReadonlyMap<string, { readonly file?: unknown; readonly mime: string; readonly size: number | null; readonly duration: number | null }>
): P {
  return {
    ...plan,
    docs: plan.docs.map((d) => {
      const up = d.kind === 'media' ? uploaded.get(d.id) : undefined;
      if (up === undefined || up.file === undefined) return d;
      return { ...d, data: { ...d.data, file: up.file, mime: up.mime, ...(up.size === null ? {} : { size: up.size }), ...(up.duration === null ? {} : { duration: up.duration }) } };
    })
  };
}

/* -- 2026-12-13 (Geschichten, S7) — VTT aus dem Paket in "sync" ------------------------------------------------------------------- */

/** Eine Datei des Pakets nach ihrem Pfad: genau, sonst nach dem Dateinamen (wie `mediaPackage.ts` `packageFile`). */
export function packageText(texts: ReadonlyMap<string, string>, path: string): string | undefined {
  const p = path.replace(/\\/g, '/').replace(/^\.?\//, '');
  const exact = texts.get(p);
  if (exact !== undefined) return exact;
  const name = p.split('/').pop()?.toLowerCase() ?? '';
  for (const [k, v] of texts) if (k.split('/').pop()?.toLowerCase() === name) return v;
  return undefined;
}

/** Was beim Lesen einer VTT nicht stimmte (der Import warnt; gespielt wird trotzdem, ohne die kaputten Zeilen). */
export interface SyncFileProblem {
  /** Wo "syncFile" steht: Ablauf und Schritt, ein Odcinek, ein Eintrag. */
  readonly where: string;
  readonly path: string;
  readonly line: number;
  readonly reason: VttErrorReason;
}

type Json = Record<string, unknown>;

/** Jede Stelle eines Kurses, die "syncFile" trägt: Schritte der Abläufe, Odcinki, Einträge (Folien). */
function syncHolders(course: Json): { holder: Json; where: string }[] {
  const out: { holder: Json; where: string }[] = [];
  const name = (o: Json): string => str(o.name) || str(o.ref) || '—';
  for (const f of Array.isArray(course.flows) ? course.flows : isObject(course.flow) ? [course.flow] : []) {
    if (!isObject(f) || !isObject(f.graph) || !Array.isArray(f.graph.nodes)) continue;
    for (const n of f.graph.nodes) if (isObject(n) && isObject(n.config) && str(n.config.syncFile) !== '') out.push({ holder: n.config, where: t('cogitaData.import.syncFile.whereStep', { path: name(f), step: str(n.id) || '—' }) });
  }
  for (const e of Array.isArray(course.episodes) ? course.episodes : []) if (isObject(e) && str(e.syncFile) !== '') out.push({ holder: e, where: t('cogitaData.import.syncFile.whereEpisode', { name: name(e) }) });
  for (const e of Array.isArray(course.entities) ? course.entities : []) if (isObject(e) && isObject(e.data) && str(e.data.syncFile) !== '') out.push({ holder: e.data, where: t('cogitaData.import.syncFile.whereEntry', { name: str(e.ref) || '—' }) });
  return out;
}

/** Die Pfade aller VTT-Dateien, die ein Kurs nennt (zum Lesen aus dem Paket). */
export const syncFilesOf = (course: unknown): string[] => (isObject(course) ? [...new Set(syncHolders(course).map((h) => str(h.holder.syncFile)))] : []);

/**
 * DIE VTT-DATEIEN EINES KURSES LESEN: wo "syncFile" steht und das Paket die Datei hat (`textOf`), kommen ihre Spannen als "sync" daneben
 * (sie ersetzen, was dort stand — die Datei ist die neuere Fassung). Fehlt die Datei, bleibt alles, wie es ist (`story.vtt` meldet es).
 * Rein: eine Kopie des Kurses; `problems`: die Fehler der Dateien je Zeile; `read`: wie viele Stellen Spannen bekamen.
 */
export function withSyncFiles(course: unknown, textOf: (path: string) => string | undefined): { course: unknown; problems: SyncFileProblem[]; read: number } {
  if (!isObject(course)) return { course, problems: [], read: 0 };
  /* 2026-12-13 — nichts zu lesen: das Dokument selbst (dasselbe Objekt — die Durchsicht hängt ihre Annahmen daran). */
  if (!syncHolders(course as Json).some(({ holder }) => textOf(str(holder.syncFile)) !== undefined)) return { course, problems: [], read: 0 };
  const copy = JSON.parse(JSON.stringify(course)) as Json;
  const problems: SyncFileProblem[] = [];
  let read = 0;
  for (const { holder, where } of syncHolders(copy)) {
    const path = str(holder.syncFile);
    const text = textOf(path);
    if (text === undefined) continue;
    const vtt = parseVtt(text);
    for (const e of vtt.errors) problems.push({ where, path, line: e.line, reason: e.reason });
    if (vtt.cues.length === 0) continue;
    holder.sync = syncJson(vtt.cues);
    read += 1;
  }
  return { course: copy, problems, read };
}

/** Ein Fehler einer VTT als Zeile der Vorschau. */
export const syncProblemText = (p: SyncFileProblem): string =>
  t('cogitaData.import.syncFile.problem', { where: p.where, path: p.path, line: p.line, reason: t(`cogitaData.import.syncFile.reason.${p.reason}`) });
