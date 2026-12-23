/**
 * 2026-11-22 — WAS EINE KLASSE IST, ohne Netz gerechnet (geprüft in `scripts/app-class-check.mjs`): aus den Schlüsseln, die
 * ein Bereich sich merkt (`area_import_key`), die Baza, die Rolle der Uczniowie und der Link zum Beitreten.
 */

/** Unter diesem Schlüssel (Art `role`) merkt sich die Klasse ihre Uczniowie — derselbe wie in einer Klasse einer Schule. */
export const CLASS_STUDENTS = 'students';
/** Unter diesem Schlüssel (Art `link`) merkt sich die Klasse ihren Link zum Beitreten (den QR-Code). */
export const CLASS_JOIN = 'class-join';
/** Wohin der Link einer Klasse führt (hinter `#/`): die Klasse und ihre Baza — so weiss die Seite auch ohne Konto, was zu lernen ist. */
export const classAim = (areaId: string, libraryId: string): string => `workspace/klasa/${areaId.toLowerCase()}/${libraryId.toLowerCase()}`;

const BASE_PREFIX = 'base-';

interface KeyLike {
  readonly kind: string;
  readonly key: string;
  readonly refId: string | null;
  readonly refText: string | null;
}

/** Eine Klasse, wie die Listen sie zeigen. */
export interface ClassOf {
  readonly areaId: string;
  readonly name: string;
  /** Die Bazy der Klasse (meist eine). */
  readonly bases: readonly { readonly libraryId: string; readonly name: string }[];
  readonly studentsRoleId: string | null;
  /** Der Link zum Beitreten — `null`: geschlossen (oder eine Klasse ohne Code, etwa ein Kurs). */
  readonly joinInvitationId: string | null;
  /** 2026-12-23 (P0.5, B3) — worin die Klasse liegt (`null`: ganz aussen; fehlt: unbekannt) — eine Schule? (`chooseClass`) */
  readonly parentAreaId?: string | null;
}

/** Aus den Bereichen mit ihren Schlüsseln die Klassen — nur die mit einer Baza; `libraryId`: nur die mit dieser. */
export function classesIn(areas: readonly { readonly areaId: string; readonly name: string; readonly keys: readonly KeyLike[]; readonly parentAreaId?: string | null }[], libraryId?: string): ClassOf[] {
  const out: ClassOf[] = [];
  const wanted = libraryId?.toLowerCase();
  for (const a of areas) {
    const bases = a.keys
      .filter((k) => k.kind === 'library' && k.key.startsWith(BASE_PREFIX) && k.refId !== null)
      .map((k) => ({ libraryId: k.refId!, name: k.refText ?? '' }));
    if (bases.length === 0) continue;
    if (wanted !== undefined && !bases.some((b) => b.libraryId.toLowerCase() === wanted)) continue;
    const role = a.keys.find((k) => k.kind === 'role' && k.key === CLASS_STUDENTS) ?? null;
    const join = a.keys.find((k) => k.kind === 'link' && k.key === CLASS_JOIN) ?? null;
    out.push({
      areaId: a.areaId, name: a.name, bases, studentsRoleId: role?.refId ?? null, joinInvitationId: join?.refId ?? null,
      ...(a.parentAreaId === undefined ? {} : { parentAreaId: a.parentAreaId })
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
}

/*
  2026-12-23 — P0.5 (B3, PEOPLE-AND-GROUPS.md §8.2) — IN WELCHE KLASSE GEHEN DIE ANTWORTEN, wenn jemand in mehreren Klassen derselben
  Baza lernt? Vorher: die erste nach dem Namen — also oft die falsche. Jetzt, in dieser Reihenfolge:
    1. die Klasse, auf deren Seite man gerade ist (zuletzt geöffnet in diesem Tab, `classes.ts` `markClassHere`);
    2. sonst eine Klasse in einer Schule (ihr Bereich liegt in einem Bereich der Art `school`, 0134);
    3. sonst die, der man zuerst beigetreten ist (`joinedSince`);
  bei Gleichstand der Name, dann die Kennung — dieselbe Wahl auf jedem Gerät und bei jedem Laden.
*/

/** Eine Klasse, die in Frage kommt, mit dem, was die Wahl braucht. */
export interface ClassCandidate {
  readonly areaId: string;
  readonly name: string;
  /** Die Seite dieser Klasse ist die, auf der man gerade ist. */
  readonly here: boolean;
  /** Sie liegt in einer Schule. */
  readonly underSchool: boolean;
  /** Seit wann man in ihr ist (ms seit 1970) — `null`: unbekannt (dann nach denen mit bekannter Zeit). */
  readonly joinedAt: number | null;
}

/** Die Klasse, in die die Antworten gehen — `null`: keine kommt in Frage. */
export function chooseClass(list: readonly ClassCandidate[]): string | null {
  const rank = (c: ClassCandidate): number => (c.here ? 0 : c.underSchool ? 1 : 2);
  const sorted = [...list].sort((x, y) =>
    rank(x) - rank(y)
    || (x.joinedAt ?? Number.POSITIVE_INFINITY) - (y.joinedAt ?? Number.POSITIVE_INFINITY)
    || x.name.localeCompare(y.name)
    || x.areaId.toLowerCase().localeCompare(y.areaId.toLowerCase()));
  return sorted[0]?.areaId ?? null;
}

interface EdgeLike {
  readonly fromRoleId: string;
  readonly toRoleId: string;
  readonly createdAt: string;
}

/**
 * SEIT WANN ERREICHT MAN EINE ROLLE (etwa die Uczniowie einer Klasse) — aus den Kanten des eigenen Rollenbaums: ein Weg von einer der
 * eigenen Rollen (`from`) zu `to` besteht seit der jüngsten seiner Kanten (beim QR-Code: seit dem Einlösen); von allen Wegen zählt der
 * früheste. `null`: kein Weg (oder `to` ist selbst eine der eigenen).
 */
export function joinedSince(edges: readonly EdgeLike[], from: readonly string[], to: string): number | null {
  const low = (s: string) => s.toLowerCase();
  const since = new Map<string, number>(from.map((r) => [low(r), Number.NEGATIVE_INFINITY]));
  const timed = edges.map((e) => ({ from: low(e.fromRoleId), to: low(e.toRoleId), at: Date.parse(e.createdAt) })).filter((e) => Number.isFinite(e.at));
  /* So oft, wie es Kanten gibt, höchstens — jeder Weg ist kürzer (Bellman-Ford mit dem spätesten Schritt als Länge). */
  for (let round = 0; round <= timed.length; round += 1) {
    let changed = false;
    for (const e of timed) {
      const at = since.get(e.from);
      if (at === undefined) continue;
      const via = Math.max(at, e.at);
      const had = since.get(e.to);
      if (had === undefined || via < had) { since.set(e.to, via); changed = true; }
    }
    if (!changed) break;
  }
  const found = since.get(low(to));
  return found === undefined || !Number.isFinite(found) ? null : found;
}

/*
  2026-12-23 — P0.5 (B14) — DER NAME EINES GASTES (ein Schüler ohne Konto) IST NUR DER NAME. Bis heute legte die Seite der Klasse ihn
  als „Jan Kowalski (3b)" an — die Klasse im versiegelten Namen, falsch nach jedem Umbenennen und jedem neuen Schuljahr. Neue Gäste
  heissen nur „Jan Kowalski"; die Klasse zeigt die Seite aus dem Bereich. Alte Namen bleiben, wie sie sind (sie umzuschreiben wäre
  ein Umzug von Daten) — in einer Klasse wird der Zusatz in Klammern am Ende nicht gezeigt, gleich welche Klasse er nennt.
*/
const OLD_GROUP = /^(.*\S)\s+\(([^()]{1,125})\)$/u;

/** Der Name eines Gastes, wie eine Klasse ihn zeigt: ohne einen alten Zusatz „(Klasse)" oder „(Klasse · Schule)" am Ende. */
export function bareGuestName(name: string): string {
  const found = OLD_GROUP.exec(name.trim());
  return found === null ? name.trim() : found[1]!;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Klasse und Baza aus der Adresse `#/workspace/klasa/<klasse>/<baza>` — `null`: keine gültige. */
export function classIdOf(trail: readonly string[]): { readonly areaId: string; readonly libraryId: string } | null {
  const [areaId = '', libraryId = ''] = trail;
  return UUID.test(areaId) && UUID.test(libraryId) ? { areaId: areaId.toLowerCase(), libraryId: libraryId.toLowerCase() } : null;
}

/**
 * 2026-12-06 (Eigentümer: „nach dem QR-Code passiert am Ende nichts") — HAT DIE LEHRERIN SCHON GEWÄHLT, was die Klasse sieht? Eine
 * neue Klasse sieht zuerst nichts (`optIn` ohne Türme und Abschnitte, 2026-11-25) — dann wartet die Seite der Schüler sichtbar,
 * statt eine leere Karte zu zeigen, und der QR-Bildschirm führt die Lehrerin zu „Świat klasy". `null`: keine Teilwelt (die ganze).
 */
export function classWorldEmpty(only: { readonly optIn?: true; readonly showPlaces?: readonly string[]; readonly showSections?: readonly unknown[] } | null | undefined): boolean {
  return only?.optIn === true && (only.showPlaces ?? []).length === 0 && (only.showSections ?? []).length === 0;
}

/** Der nächste Schritt auf dem QR-Bildschirm: erst wählen, was die Klasse sieht (wenn es den Reiter gibt), sonst zu den Schülern. */
export const qrNextTab = (worldEmpty: boolean, hasWorldTab: boolean): 'world' | 'students' => (worldEmpty && hasWorldTab ? 'world' : 'students');

/**
 * 2026-12-06 — WIE HOCH DIE TASTATUR DES TELEFONS DAS FENSTER VERDECKT (px): der Abstand vom unteren Rand des sichtbaren Bereichs
 * (`visualViewport`) zum unteren Rand des Layouts. Schiebt der Browser das Layout selbst zusammen (Firefox, `resizes-content`), ist er 0.
 * Unter 60 px ist es keine Tastatur (eine Adressleiste, die einklappt).
 */
export function keyboardInset(layoutHeight: number, visibleHeight: number, visibleTop: number): number {
  const gap = Math.round(layoutHeight - visibleHeight - visibleTop);
  return gap >= 60 ? gap : 0;
}

/** Der Teil der App, den jemand sieht: die ganze Werkstatt oder nur die Nauka (wer über eine Klasse ein Konto anlegte). */
export type ShellChoice = 'full' | 'learn';
/** Unter diesem Namen merkt das Konto die Wahl (versiegelt, `core/prefs.ts`). */
export const SHELL_PREF = 'shell';
export const readShell = (value: string | null | undefined): ShellChoice => (value === 'learn' ? 'learn' : 'full');

/**
 * Was die kleine Werkstatt zeigen darf — alles andere führt zurück in die Nauka. `account`: Sprache, Wygląd, Hasło.
 * Die Nauka mit ihren Bazy und die Klasse; sonst nichts.
 */
export function learnShellAllows(view: string | null, trail: readonly string[]): boolean {
  if (view === 'learn' || view === 'klasa') return true;
  if (view === 'account') return trail.length === 0 || ['jezyk', 'wyglad', 'bezpieczenstwo', 'urzadzenie'].includes(trail[0] ?? '');
  return false;
}
