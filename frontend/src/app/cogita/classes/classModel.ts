/**
 * 2026-11-22 — WAS EINE KLASSE IST, ohne Netz gerechnet (geprüft in `scripts/app-class-check.mjs`): aus den Schlüsseln, die
 * ein Bereich sich merkt (`area_import_key`), die Baza, die Rolle der Uczniowie und der Link zum Beitreten.
 */

/** Unter diesem Schlüssel (Art `role`) merkt sich die Klasse ihre Uczniowie — derselbe wie in einer Klasse einer Schule. */
export const CLASS_STUDENTS = 'students';
/** Unter diesem Schlüssel (Art `link`) merkt sich die Klasse ihren Link zum Beitreten (den QR-Code). */
export const CLASS_JOIN = 'class-join';
/**
 * 2026-12-31 — WHO LEARNS HERE, for the service: which position learns stands only inside the seal of the group, and the code of a class can be closed. The
 * role stands in the key alone: an app from before finds roles by their reference and must go on finding them under the name of their position. Never
 * taken away; the service writes it only for a role that reads here and does nothing else.
 */
export const learningKey = (roleId: string): string => `learning-role-${roleId.toLowerCase()}`;
/** Wohin der Link einer Klasse führt (hinter `#/`): die Klasse und ihre Baza — so weiss die Seite auch ohne Konto, was zu lernen ist. */
export const classAim = (areaId: string, libraryId: string): string => `workspace/klasa/${areaId.toLowerCase()}/${libraryId.toLowerCase()}`;

const BASE_PREFIX = 'base-';
/**
 * 2026-12-30 — a world of Orbis that a class learns with, and the layers beneath it (said by whoever attaches it: they stand only inside the seal). Names
 * of their own and no reference, so an app from before takes them for nothing instead of for a knowledge base. The service reads them too and opens these
 * worlds, and no others, for a place of the class (`backend/Api/Library/Library.OrbisGate.cs`).
 */
const WORLD_PREFIX = 'world-';
export const worldKey = (libraryId: string): string => `${WORLD_PREFIX}${libraryId.toLowerCase()}`;
export const layersKey = (libraryId: string): string => `layer-${libraryId.toLowerCase()}-`;
/** The worlds a class remembers. */
export const worldsIn = (keys: readonly { readonly kind: string; readonly key: string }[]): string[] =>
  keys.filter((k) => k.kind === 'library' && k.key.startsWith(WORLD_PREFIX) && UUID.test(k.key.slice(WORLD_PREFIX.length))).map((k) => k.key.slice(WORLD_PREFIX.length));

/**
 * WHO SEES WHAT, said before somebody joins: in a world of Orbis only the learner sees the answers, in a knowledge base the teacher does as well. Is it not
 * known what the class learns with (a class with nothing yet, an older service), both are said: that is true everywhere.
 */
export const consentOf = (learns: { readonly worlds: boolean; readonly bases: boolean } | null | undefined): 'consent' | 'consentWorlds' | 'consentBoth' =>
  learns == null || learns.worlds === learns.bases ? 'consentBoth' : learns.worlds ? 'consentWorlds' : 'consent';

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
  /** The worlds of Orbis attached to it; left out: none. A class can have only these. */
  readonly worlds?: readonly string[];
  readonly studentsRoleId: string | null;
  /** Der Link zum Beitreten — `null`: geschlossen (oder eine Klasse ohne Code, etwa ein Kurs). */
  readonly joinInvitationId: string | null;
  /** 2026-12-23 (P0.5, B3) — worin die Klasse liegt (`null`: ganz aussen; fehlt: unbekannt) — eine Schule? (`chooseClass`) */
  readonly parentAreaId?: string | null;
}

/** Aus den Bereichen mit ihren Schlüsseln die Klassen — nur die mit einer Baza; `libraryId`: nur die mit dieser. */
/**
 * 2026-12-30 — THE PAGE OF A CLASS IS NOT NAMED AFTER A KNOWLEDGE BASE IT HAS: after a world, or after a base that was taken off since (a printed code
 * keeps its address). With worlds in the class that is no fault: the worlds are shown, and the base the class has now, if any.
 */
export const withoutNamedBase = (named: string, bases: readonly string[], worlds: readonly string[]): boolean =>
  worlds.length > 0 && !bases.some((b) => b.toLowerCase() === named.toLowerCase());

export function classesIn(areas: readonly { readonly areaId: string; readonly name: string; readonly keys: readonly KeyLike[]; readonly parentAreaId?: string | null }[], libraryId?: string): ClassOf[] {
  const out: ClassOf[] = [];
  const wanted = libraryId?.toLowerCase();
  for (const a of areas) {
    const bases = a.keys
      .filter((k) => k.kind === 'library' && k.key.startsWith(BASE_PREFIX) && k.refId !== null)
      .map((k) => ({ libraryId: k.refId!, name: k.refText ?? '' }));
    const worlds = worldsIn(a.keys);
    if (bases.length + worlds.length === 0) continue;
    if (wanted !== undefined && !worlds.includes(wanted) && !bases.some((b) => b.libraryId.toLowerCase() === wanted)) continue;
    const role = a.keys.find((k) => k.kind === 'role' && k.key === CLASS_STUDENTS) ?? null;
    const join = a.keys.find((k) => k.kind === 'link' && k.key === CLASS_JOIN) ?? null;
    out.push({
      areaId: a.areaId, name: a.name, bases, ...(worlds.length === 0 ? {} : { worlds }), studentsRoleId: role?.refId ?? null, joinInvitationId: join?.refId ?? null,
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

/** The page of a class is named after one thing to learn there: its first base, else its first world. */
export const classHref = (klass: Pick<ClassOf, 'areaId' | 'bases' | 'worlds'>): string => `#/${classAim(klass.areaId, klass.bases[0]?.libraryId ?? klass.worlds?.[0] ?? '')}`;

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
  if (view === 'orbis') return trail[0] !== 'transfer';
  if (view === 'account') return trail.length === 0 || ['jezyk', 'wyglad', 'bezpieczenstwo', 'pomocnicy', 'urzadzenie'].includes(trail[0] ?? '');
  return false;
}

/*
  2026-12-25 — Cogita-Auftrag, Paket 5 „EINE KLASSE IST EINE GRUPPE". Eine Klasse entsteht aus dem Bauplan „Klasse" von People &
  Groups (`groups/blueprints/class.json`); Cogita hängt ihr nur eine Baza an (`classes.ts` `attachBase`). Wer lernt, sagt die Gruppe
  selbst (Gelenk 10, `learningRoleOf`) — eine Klasse von vorher hat kein solches Dokument, dann gilt ihr Schlüssel `students`.
  Nichts wird umgewandelt. Rein gerechnet hier, geprüft in `scripts/app-class-group-check.mjs`.
*/

/** Was Cogita vom Dokument einer Gruppe aus einem Bauplan liest (`groups/groupPlan.ts` `StoredGroup`) — nur so viel. */
export interface GroupDocLike {
  /** Position → Rolle. */
  readonly roles: Readonly<Record<string, string>>;
  /** Position → Link, der beim Anlegen der Gruppe entstand. */
  readonly links: Readonly<Record<string, string>>;
  /** Die Position, die lernt — `null`: keine. */
  readonly learns: string | null;
  /** Der Bauplan als Dokument `recreatio/community` (seine Positionen mit ihren Rechten). */
  readonly blueprint: Readonly<Record<string, unknown>>;
}

/** Die Rolle der ersten Position, die führt (`rights: "lead"` — die Lehrkräfte einer Klasse). `null`: keine. */
export function leadRoleOf(doc: GroupDocLike | null): string | null {
  if (doc === null) return null;
  const positions = Array.isArray(doc.blueprint.positions) ? doc.blueprint.positions as readonly unknown[] : [];
  for (const p of positions) {
    if (p === null || typeof p !== 'object') continue;
    const { key, rights } = p as { key?: unknown; rights?: unknown };
    if (rights === 'lead' && typeof key === 'string' && typeof doc.roles[key] === 'string') return doc.roles[key]!;
  }
  return null;
}

/** Der Link, den die lernende Position beim Anlegen der Gruppe bekam — `null`: keiner. */
export const groupLearnLink = (doc: GroupDocLike | null): string | null =>
  doc === null || doc.learns === null ? null : doc.links[doc.learns] ?? null;

/** WER LERNT: die lernende Rolle der Gruppe (Gelenk 10), sonst — eine Klasse von vorher — ihr Schlüssel `students`. */
export const learnersRole = (klass: Pick<ClassOf, 'studentsRoleId'>, fromGroup: string | null | undefined): string | null =>
  fromGroup ?? klass.studentsRoleId;

/**
 * Lerne ich in dieser Klasse? Nennt die Gruppe ihre lernende Rolle, nur wer sie hält — die Eltern einer Klasse lesen sie, lernen
 * aber nicht in ihr (ihre Antworten gingen sonst in die Klasse). Ohne ein solches Dokument: wer sie liest, wie bisher.
 */
export const learnsIn = (fromGroup: string | null | undefined, holds: (roleId: string) => boolean): boolean =>
  fromGroup === null || fromGroup === undefined || holds(fromGroup);

/** Bereiche, denen sich eine Baza anhängen liesse: die ich führe, mit Rollen unter Schlüsseln, ohne diese Baza (ob eine Position lernt, sagt dann ihr Dokument). */
export function attachCandidates(areas: readonly { readonly areaId: string; readonly keys: readonly KeyLike[] }[], libraryId: string): string[] {
  const has = baseKeyOf(libraryId);
  return areas
    .filter((a) => a.keys.some((k) => k.kind === 'role' && k.refId !== null) && !a.keys.some((k) => k.kind === 'library' && k.key.toLowerCase() === has))
    .map((a) => a.areaId);
}

const baseKeyOf = (libraryId: string): string => `${BASE_PREFIX}${libraryId.toLowerCase()}`;

/** Was `attachBase` vorfindet, bevor es etwas tut. */
export interface AttachFacts {
  readonly areaId: string;
  readonly libraryId: string;
  /** A world of Orbis, not a knowledge base. */
  readonly world?: boolean;
  /** With a world: the groups its layers lie in, apart from this one and from those everybody reads. */
  readonly keysOf?: readonly string[];
  readonly baseAreaId: string;
  /** `share`: die Lernenden treten dem Bereich der Baza bei; `public`: er ist für alle lesbar. */
  readonly opening: 'share' | 'public';
  /** Die Schlüssel, die sich die Gruppe merkt. */
  readonly keys: readonly KeyLike[];
  /** Wer lernt (`learnersRole`). */
  readonly learns: string;
  /** Wer führt (`leadRoleOf`) — `null`: eine Gruppe ohne solche Position. */
  readonly lead: string | null;
  /** Die eigene Person (für eine Annahme, wenn niemand führt). */
  readonly personId: string;
  /** Rollen, die den Bereich der Baza schon lesen. */
  readonly inBaseArea: readonly string[];
  /** Die Annahme der Gruppe — `null`: es gibt noch keine. */
  readonly intake: { readonly sealedFor: string; readonly holders: readonly string[] } | null;
  /** Der Code der Klasse (`class-join`), wenn sie einen hat. */
  readonly code: { readonly invitationId: string; readonly active: boolean } | null;
  /** Der Link der lernenden Position aus dem Anlegen der Gruppe. */
  readonly groupLink: { readonly invitationId: string; readonly active: boolean } | null;
  /** Darf ich einen Link machen, der die lernende Rolle gibt (ich führe sie)? Sonst — eine zweite Lehrkraft — macht der Plan keinen Code. */
  readonly mayLink: boolean;
}

export type AttachStep =
  | { readonly kind: 'keyAlone'; readonly areaId: string; readonly roleId: string }
  | { readonly kind: 'remember' }
  | { readonly kind: 'letIn'; readonly roleId: string }
  | { readonly kind: 'intake'; readonly forRole: string }
  | { readonly kind: 'shareIntake'; readonly toRole: string }
  | { readonly kind: 'keepCode'; readonly invitationId: string }
  | { readonly kind: 'aimGroupLink'; readonly invitationId: string }
  | { readonly kind: 'newCode' };

/**
 * EINE BAZA AN EINE GRUPPE HÄNGEN, als Plan — in dieser Reihenfolge:
 *   1. die Gruppe merkt sich die Baza wie jede Klasse (`library` `base-<id>` — so finden die Karte, die Nauka und die Listen sie);
 *   2. die lernende und die führende Rolle lesen den Bereich der Baza (nur `share`, nur wo sie es noch nicht tun) — die Lernenden,
 *      um zu lernen, die Lehrkräfte, um die Fortschritte über der Baza zu sehen;
 *   3. die Annahme, unter der die Antworten liegen, gehört der führenden Rolle — so öffnet sie JEDE Lehrkraft; gibt es schon eine
 *      für jemand anderen, bekommt die führende Rolle einen zweiten Umschlag (neben, nie über);
 *   4. EIN Code: ein geltender `class-join` bleibt; sonst wird der Link der lernenden Position aus dem Anlegen der Gruppe der Code
 *      der Klasse (er geht jetzt auf ihre Seite auf — wer ihn schon hat, behält ihn); nur ohne ihn ein neuer — nie zwei Codes für
 *      dasselbe. Wer die lernende Rolle nicht führt, macht keinen.
 *
 * 2026-12-30 — A WORLD OF ORBIS lets nobody into its group: the two roles get the key alone (`giveKeyAlone`), and before anything is remembered, so a
 * refusal leaves nothing half done.
 */
export function attachPlan(f: AttachFacts): AttachStep[] {
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  const steps: AttachStep[] = [];
  const roles = [f.learns, ...(f.lead === null ? [] : [f.lead])].filter((r, i, all) => all.findIndex((x) => same(x, r)) === i);
  if (f.world === true) for (const areaId of f.keysOf ?? []) for (const roleId of roles) steps.push({ kind: 'keyAlone', areaId, roleId });
  if (!f.keys.some((k) => k.kind === 'library' && k.key.toLowerCase() === (f.world === true ? worldKey(f.libraryId) : baseKeyOf(f.libraryId)))) steps.push({ kind: 'remember' });
  if (f.world !== true && f.opening === 'share' && !same(f.baseAreaId, f.areaId)) {
    for (const roleId of roles) if (!f.inBaseArea.some((r) => same(r, roleId))) steps.push({ kind: 'letIn', roleId });
  }
  if (f.intake === null) steps.push({ kind: 'intake', forRole: f.lead ?? f.personId });
  else if (f.lead !== null && !same(f.intake.sealedFor, f.lead) && !f.intake.holders.some((h) => same(h, f.lead!))) steps.push({ kind: 'shareIntake', toRole: f.lead });
  if (f.code !== null && f.code.active) steps.push({ kind: 'keepCode', invitationId: f.code.invitationId });
  else if (f.groupLink !== null && f.groupLink.active) steps.push({ kind: 'aimGroupLink', invitationId: f.groupLink.invitationId });
  else if (f.mayLink) steps.push({ kind: 'newCode' });
  return steps;
}
