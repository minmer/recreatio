/**
 * 2026-11-22 (Eigentümer: „wer Cogita hat, legt eine Klasse an; die Schüler scannen einen QR-Code und legen ein Konto an,
 * melden sich an oder werden eine Person ohne Konto — und sehen dann nur ihre kleine Werkstatt") — EINE KLASSE AUS EINER BAZA.
 *
 * Keine neue Struktur: eine Klasse ist ein BEREICH (Art `class`) mit
 *   - der Rolle der Uczniowie (Schlüssel `students`, lesen) — sie liest die Klasse und die Baza;
 *   - der Baza, gemerkt als Schlüssel `library` `base-<id>` (wie ein Kurs, `courseBases.ts`) — daran erkennt die Karte, wer
 *     leiten darf (`MapClassTools.tsx`), und die Nauka, wohin die Antworten eines Schülers gehen (`classOfBase`);
 *   - Przyjęcia (eine Intake), die die Lehrerin öffnet — so sieht sie die Fortschritte;
 *   - einem Link, der die Rolle der Uczniowie gibt (Schlüssel `link` `class-join`) und auf `#/workspace/klasa/<id>` aufgeht:
 *     das ist der QR-Code. Wer ihn öffnet, legt ein Konto an, meldet sich an oder stellt sich ohne Konto vor (`ClassPage.tsx`).
 *
 * Wer eine Klasse anlegen kann: wer andere in den Bereich der Baza hineinlassen darf (sonst könnten die Schüler sie nicht
 * lesen) — oder die Baza ist öffentlich lesbar.
 */

import { setParent } from '../../communities/communityStore';
import { AREA_DELETED_EVENT, createArea, deleteArea, deletionUnknown, dropFromArea, loadAreaDeletion, loadAreas, type AreaDeletionPlan, type AreaRow } from '../../areas/area';
import { blockerLines } from '../../areas/areaDeletionText';
import { baseKey } from '../../areas/courseBases';
import { loadImportKeys, loadPublicProfile, saveImportKeys, saveProfile, setArchived, type ImportKey } from '../../areas/profile';
import { areaKeys, setMemberName } from '../../chat/chat';
import type { From } from '../../core/copies';
import { t } from '../../core/i18n';
import type { Me } from '../../core/me';
import { forgetKeys, keysFor } from '../../core/ringOf';
import { whoIsThere, WorkspaceError } from '../../core/session';
import { createIntake, loadIntake } from '../../forms/intake';
import { createLink, issuerIn, linkState, linkUrlOf, loadLinks, revokeLink, type LinkRow } from '../../links/linkAccess';
import { createCommonRole } from '../../roles/commonRole';
import { personsOf } from '../../roles/roles';
import { chooseClass, classAim, CLASS_JOIN, CLASS_STUDENTS, classesIn, joinedSince, type ClassOf } from './classModel';
import { openedLibraryNames } from '../../library/library';

/** Die Baza, für die eine Klasse entsteht. */
interface ClassBase {
  readonly libraryId: string;
  readonly areaId: string;
  readonly name: string;
}

/* -- Wer darf --------------------------------------------------------------------------------------------------------- */

/** Kann ich mit dieser Baza eine Klasse anlegen? `share`: die Uczniowie treten dem Bereich der Baza bei; `public`: lesbar für alle. */
export async function classOpening(me: Me, base: ClassBase): Promise<'share' | 'public' | null> {
  const rows = await loadAreas().then((r) => r.areas, () => [] as readonly AreaRow[]);
  const row = rows.find((a) => a.areaId.toLowerCase() === base.areaId.toLowerCase());
  if (row !== undefined && row.publicLevel !== 'none') return 'public';
  return (await issuerIn(me.ring, base.areaId).catch(() => null)) === null ? null : 'share';
}

/** 2026-11-24 — eine Klasse, die ausserhalb des Bereichs der Baza liegt, dorthin umhängen: sie erbt dessen Administrator danych. */
export const moveClassUnderBase = (klass: ClassOf, baseAreaId: string): Promise<unknown> => setParent(klass.areaId, baseAreaId);

/* -- Welche Klassen ------------------------------------------------------------------------------------------------- */

let areasOnce: Promise<readonly AreaRow[]> | null = null;
const areasNow = (fresh = false): Promise<readonly AreaRow[]> => {
  if (fresh) areasOnce = null;
  areasOnce ??= loadAreas().then((r) => r.areas, () => { areasOnce = null; return []; });
  return areasOnce;
};
const keysOnce = new Map<string, Promise<readonly ImportKey[]>>();
const keysOf = (areaId: string, fresh = false): Promise<readonly ImportKey[]> => {
  if (fresh) keysOnce.delete(areaId);
  let found = keysOnce.get(areaId);
  if (found === undefined) { found = loadImportKeys(areaId).then((r) => r.keys, () => { keysOnce.delete(areaId); return []; }); keysOnce.set(areaId, found); }
  return found;
};

/** Nach einem Anlegen oder Beitreten: neu nachsehen. */
export function forgetClasses(): void {
  areasOnce = null;
  keysOnce.clear();
}
/* 2026-12-06 — ein Bereich wurde gelöscht (auch eine Klasse auf ihrer eigenen Seite): die Listen sind alt. */
if (typeof window !== 'undefined') window.addEventListener(AREA_DELETED_EVENT, () => forgetClasses());

/*
  2026-12-06 — EBEN BEIGETRETEN: die Seite der Klasse sagt es einmal („Jesteś w klasie …"). Nach dem Anlegen eines Kontos oder dem
  Anmelden baut die App die Seite neu (eine andere Hülle) — darum hier im Modul, nicht im Zustand der Seite.
*/
let joinedNow: string | null = null;
export const markJoined = (areaId: string): void => { joinedNow = areaId.toLowerCase(); };
/** Ist man eben dieser Klasse beigetreten? (gelesen beim ersten Bild; `forgetJoined` danach, damit es nur einmal erscheint) */
export const joinedJust = (areaId: string): boolean => joinedNow === areaId.toLowerCase();
export const forgetJoined = (areaId: string): void => { if (joinedNow === areaId.toLowerCase()) joinedNow = null; };

/** Höchstens so viele Bereiche werden je Liste nachgesehen (je einer eine Anfrage). */
/** So viele Bereiche werden zugleich nach ihren Schlüsseln gefragt. */
const LOOK_AT = 8;

/** 2026-12-25 — der Name einer Baza steht nicht mehr neben ihrem Schlüssel: der, den dieser Tab geöffnet hat (sonst leer). */
const withNames = (found: ClassOf[]): ClassOf[] => {
  const names = openedLibraryNames();
  return found.map((c) => (c.bases.every((b) => b.name !== '') ? c
    : { ...c, bases: c.bases.map((b) => (b.name !== '' ? b : { ...b, name: names.get(b.libraryId) ?? names.get(b.libraryId.toLowerCase()) ?? '' })) }));
};
/** Bereiche, die schon als Klasse erkannt wurden (ihre Schlüssel — der Link zum Beitreten — ändern sich; die der übrigen nicht). */
const classSeen = new Set<string>();

/**
 * Die Klassen, die ich sehe: `lead` — die ich führe (Admin), sonst die, in denen ich lerne. `libraryId`: nur die mit dieser Baza.
 * Eine Klasse ist jeder Bereich, der sich eine Baza merkt (also auch ein Kurs oder eine Klasse einer Schule) — ausser dem
 * eigenen und dem Bereich der Baza selbst.
 */
export async function myClasses(lead: boolean, libraryId?: string, fresh = false, from: From = 'service'): Promise<ClassOf[]> {
  const mine = (a: AreaRow): boolean => a.personal !== true && a.myLevel !== null && (lead ? a.myLevel === 'admin' : a.myLevel !== 'admin');
  if (from === 'kept') {
    /* 2026-12-20 — was dieses Gerät davon behielt, sofort (wirft `NotKept`, wenn ihm etwas fehlt: dann sagt es der Dienst). */
    const here = (await loadAreas('kept')).areas.filter(mine);
    return withNames(classesIn(await Promise.all(here.map(async (a) => ({ areaId: a.areaId, name: a.name, keys: (await loadImportKeys(a.areaId, 'kept')).keys, parentAreaId: a.parentAreaId }))), libraryId));
  }
  /*
    2026-12-06 (Eigentümer: „alte Klassen sind sichtbar, neu angelegte nicht") — ALLE Bereiche, nicht die ersten 60 nach dem Namen: wer
    viele Bereiche führt, sah eine neue Klasse nie (sie lag hinter der Grenze). Je LOOK_AT zugleich gefragt; „frisch" fragt nur, was eine
    Klasse ist oder noch nie gefragt wurde, neu — die Schlüssel der übrigen Bereiche ändern sich durch eine Klasse nicht.
  */
  const rows = (await areasNow(fresh)).filter(mine);
  const keyed: { area: AreaRow; keys: readonly ImportKey[] }[] = [];
  for (let i = 0; i < rows.length; i += LOOK_AT) {
    keyed.push(...await Promise.all(rows.slice(i, i + LOOK_AT).map(async (a) => ({ area: a, keys: await keysOf(a.areaId, fresh && (classSeen.has(a.areaId) || !keysOnce.has(a.areaId))) }))));
  }
  const found = withNames(classesIn(keyed.map(({ area, keys }) => ({ areaId: area.areaId, name: area.name, keys, parentAreaId: area.parentAreaId })), libraryId));
  for (const c of found) classSeen.add(c.areaId);
  return found;
}

/*
  2026-12-23 — P0.5 (B3) — DIE KLASSE, AUF DEREN SEITE MAN GERADE IST: die Seite der Klasse merkt sich je Baza, welche Klasse zuletzt
  in diesem Tab offen war (`sessionStorage` — ein anderer Tab, eine andere Klasse). Geht man von dort in die Nauka derselben Baza
  („Twoje postępy", „Wszystko w tej bazie", eine Sitzung), gehen die Antworten weiter in diese Klasse.
*/
const HERE = 'recreatio:cogita:class-here:';

/** Die Seite dieser Klasse ist offen (ein Schüler lernt dort). */
export function markClassHere(libraryId: string, areaId: string): void {
  try { sessionStorage.setItem(HERE + libraryId.toLowerCase(), areaId.toLowerCase()); } catch { /* ohne Speicher: dann nicht */ }
}

const classHere = (libraryId: string): string | null => {
  try { return sessionStorage.getItem(HERE + libraryId.toLowerCase()); } catch { return null; }
};

/*
  Liegt die Klasse in einer Schule? Die Art des Bereichs darüber sagt die öffentliche Wizytówka (`/area/{id}/profile`, ohne Zugang zum
  Bereich der Schule — ein Schüler liest ihn meist nicht). Gemerkt für den Tab; ohne Netz zählt, was schon bekannt ist.
*/
const schoolOnce = new Map<string, Promise<boolean>>();
const schoolKnown = new Map<string, boolean>();
function isSchool(areaId: string, from: From): Promise<boolean> {
  const id = areaId.toLowerCase();
  if (from === 'kept') return Promise.resolve(schoolKnown.get(id) ?? false);
  let found = schoolOnce.get(id);
  if (found === undefined) {
    found = loadPublicProfile(id).then((p) => p.kind === 'school', () => false).then((yes) => { schoolKnown.set(id, yes); return yes; });
    schoolOnce.set(id, found);
  }
  return found;
}

/** Seit wann ich in jeder dieser Klassen bin (über die Rolle ihrer Uczniowie) — leer, wenn der Rollenbaum nicht zu haben ist. */
async function joinTimes(list: readonly ClassOf[], from: From): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  try {
    const who = await whoIsThere();
    if (who === null) return out;
    const { graph } = await keysFor(who, from);
    const roots = graph.personRoleId === null ? personsOf(graph).map((p) => p.id) : [graph.personRoleId];
    for (const c of list) out.set(c.areaId, c.studentsRoleId === null ? null : joinedSince(graph.edges, roots, c.studentsRoleId));
  } catch { /* ohne Rollenbaum: nach Schule und Name */ }
  return out;
}

/**
 * Die Klasse, in der ich (als Schüler) mit dieser Baza lerne — dorthin gehen meine Antworten. `null`: keine. Sind es mehrere:
 * die Seite, auf der ich bin, sonst eine Klasse in einer Schule, sonst die, der ich zuerst beitrat (`chooseClass`).
 */
export async function classOfBase(libraryId: string, from: From = 'service'): Promise<string | null> {
  const list = await myClasses(false, libraryId, false, from);
  if (list.length <= 1) return list[0]?.areaId ?? null;
  const here = classHere(libraryId);
  const [schools, joined] = await Promise.all([
    Promise.all(list.map((c) => (c.parentAreaId == null ? Promise.resolve(false) : isSchool(c.parentAreaId, from)))),
    joinTimes(list, from)
  ]);
  return chooseClass(list.map((c, i) => ({
    areaId: c.areaId, name: c.name, here: here !== null && c.areaId.toLowerCase() === here,
    underSchool: schools[i]!, joinedAt: joined.get(c.areaId) ?? null
  })));
}

/* -- Anlegen ---------------------------------------------------------------------------------------------------------- */

export type ClassStage = 'area' | 'role' | 'intake' | 'link';

/**
 * EINE KLASSE ANLEGEN — der Bereich (unter dem der Baza, wenn ich dort hineinlassen darf: dann gilt dessen Administrator
 * danych), die Rolle der Uczniowie (liest die Klasse und die Baza), die Przyjęcia, der Link zum Beitreten. Dauert: zwei
 * Rollen mit RSA-4096 (die der Uczniowie und die des Links).
 */
export async function createClass(me: Me, base: ClassBase, name: string, stage: (s: ClassStage) => void = () => undefined): Promise<{ readonly klass: ClassOf; readonly url: string }> {
  const title = name.trim();
  if (title === '') throw new WorkspaceError(t('cogitaClass.err.needName'));
  const opening = await classOpening(me, base);
  if (opening === null) throw new WorkspaceError(t('cogitaClass.err.cannotShare'));

  stage('area');
  /*
    2026-11-24 (Eigentümer: „der Bereich der Welt hat einen Verantwortlichen, trotzdem die Meldung") — die Klasse liegt IMMER unter dem
    Bereich der Baza, wenn ich dort hineinlassen darf — auch bei einer öffentlichen Baza (vorher: dann ganz aussen, ohne geerbten
    Administrator danych). Nur wer dort nicht prowadzi, legt sie aussen an; dann braucht die Klasse einen eigenen.
  */
  const nest = opening === 'share' || (await issuerIn(me.ring, base.areaId).catch(() => null)) !== null;
  const area = await createArea(me.ring, me.person, title.slice(0, 200), nest ? base.areaId : undefined);
  await saveProfile(area.areaId, { kind: 'class' }).catch(() => undefined);

  stage('role');
  const studentsName = t('cogitaClass.studentsOf', { name: title }).slice(0, 200);
  const made = await createCommonRole(me.ring, me.person, {
    name: studentsName,
    areas: [{ areaId: area.areaId, capability: 'read' }, ...(opening === 'share' ? [{ areaId: base.areaId, capability: 'read' as const }] : [])]
  });
  const ring = made.ring;
  await setMemberName(area.areaId, await areaKeys(ring, area.areaId, true), made.roleId, studentsName, me.person.id).catch(() => undefined);
  await saveImportKeys(area.areaId, [
    { kind: 'role', key: CLASS_STUDENTS, refId: made.roleId, refText: t('cogitaClass.students') },
    /* 2026-12-25 (People & Groups, Paket 1) — ohne den Namen der Baza: der Dienst liest diese Spalte (`withNames`). */
    { kind: 'library', key: baseKey(base.libraryId), refId: base.libraryId, refText: null }
  ]);

  stage('intake');
  if (!(await loadIntake(area.areaId).then(() => true, () => false))) await createIntake(ring, area.areaId, me.person.id);

  stage('link');
  const link = await joinLink(ring, me, area.areaId, base.libraryId, title, made.roleId);
  forgetKeys();
  forgetClasses();
  return {
    klass: { areaId: area.areaId, name: title, bases: [{ libraryId: base.libraryId, name: base.name }], studentsRoleId: made.roleId, joinInvitationId: link.invitationId },
    url: link.url
  };
}

/** Der Link zum Beitreten: gibt die Rolle der Uczniowie, ein Jahr, ohne Grenze der Zahl; gemerkt als `class-join`. */
async function joinLink(ring: Me['ring'], me: Me, areaId: string, libraryId: string, title: string, studentsRoleId: string): Promise<{ url: string; invitationId: string }> {
  const link = await createLink(ring, me.person, {
    label: t('cogitaClass.linkLabel', { name: title }).slice(0, 120),
    roles: [{ roleId: studentsRoleId, lead: false }],
    once: false,
    maxUses: null,
    expiresDays: 365,
    aim: classAim(areaId, libraryId)
  });
  await saveImportKeys(areaId, [{ kind: 'link', key: CLASS_JOIN, refId: link.invitationId, refText: null }]);
  return link;
}

/* -- Der QR-Code einer Klasse --------------------------------------------------------------------------------------- */

interface ClassJoinLink {
  readonly row: LinkRow;
  /** `null`: der Link lässt sich hier nicht mehr zeigen (eine andere Person hat ihn angelegt). */
  readonly url: string | null;
  /**
   * 2026-12-23 — P0.5 (B6): gilt der Code noch? `expired` (ein Jahr um) oder `revoked` (anderswo zurückgenommen): dann zeigt die
   * Konsole keinen QR-Code mehr, sondern sagt es und bietet „Nowy kod QR" (vorher stand der tote Code weiter zum Zeigen da).
   */
  readonly state: 'active' | 'expired' | 'revoked' | 'used';
}

/** Der Link zum Beitreten, wie ihn die Lehrerin zeigt — mit der Zahl derer, die beigetreten sind. */
export async function classJoinLink(me: Me, klass: ClassOf): Promise<ClassJoinLink | null> {
  if (klass.joinInvitationId === null) return null;
  const { invites } = await loadLinks();
  const row = invites.find((r) => r.invitationId.toLowerCase() === klass.joinInvitationId!.toLowerCase());
  if (row === undefined) return null;
  const state = linkState(row);
  /* Ein toter Code wird nicht mehr geöffnet — es gibt nichts zu zeigen. */
  if (state !== 'active') return { row, url: null, state };
  /* Der Bund dieser Ansicht kann älter sein als der Link (eben angelegt): dann der jetzige. */
  const url = await linkUrlOf(me.ring, row) ?? await ringNow().then((ring) => (ring === null ? null : linkUrlOf(ring, row)), () => null);
  return { row, url, state };
}

const ringNow = async () => { const who = await whoIsThere(); return who === null ? null : (await keysFor(who)).ring; };

/**
 * EIN NEUER CODE — der alte gilt nicht mehr (wer beigetreten ist, bleibt), ein neuer Link mit derselben Rolle. Für den Fall,
 * dass der Code in falsche Hände kam.
 */
export async function renewJoinLink(me: Me, klass: ClassOf): Promise<string> {
  if (klass.studentsRoleId === null) throw new WorkspaceError(t('cogitaClass.err.noStudents'));
  if (klass.joinInvitationId !== null) await revokeLink(klass.joinInvitationId, false).catch(() => undefined);
  const libraryId = klass.bases[0]?.libraryId;
  if (libraryId === undefined) throw new WorkspaceError(t('cogitaClass.err.noBase'));
  /* Der jetzige Bund — der der Ansicht kennt die Rolle der Uczniowie einer eben angelegten Klasse noch nicht. */
  const ring = (await ringNow().catch(() => null)) ?? me.ring;
  const link = await joinLink(ring, me, klass.areaId, libraryId, klass.name, klass.studentsRoleId);
  forgetKeys();
  forgetClasses();
  return link.url;
}

/**
 * Wie eine Klasse gelöscht wird: `delete` — der Dienst löscht den Bereich der Klasse ganz (mit der Vorschau, was mitgeht
 * und ob etwas im Weg steht); `takeApart` — ein älterer Dienst kennt das Löschen eines Bereichs noch nicht (404), dann
 * wird die Klasse nur auseinandergenommen (wie bis 2026-12-06).
 */
export type ClassDeletion =
  | { readonly kind: 'delete'; readonly plan: AreaDeletionPlan }
  | { readonly kind: 'takeApart' };

/** Vorher fragen, wie gelöscht würde — die Bestätigung sagt es dann richtig. */
export async function classDeletion(klass: ClassOf): Promise<ClassDeletion> {
  try {
    return { kind: 'delete', plan: await loadAreaDeletion(klass.areaId) };
  } catch (e) {
    if (deletionUnknown(e)) return { kind: 'takeApart' };
    throw e;
  }
}

/**
 * 2026-12-06 (Eigentümer: „die Möglichkeit zu löschen"; eine Lehrerin: „Klassen löschen") — EINE KLASSE LÖSCHEN: der
 * Bereich der Klasse geht ganz (`deleteArea`) — der Link zum Beitreten, die Rolle der Uczniowie (mit ihrem Zugang zur
 * Baza), die Antworten der Schüler in der Klasse, Lektionen und Sitzungen, Przyjęcia; die Baza selbst bleibt. Steht
 * etwas im Weg, sagt der Fehler es. Nur wenn der Dienst das Löschen noch nicht kennt, wird die Klasse wie bisher
 * auseinandergenommen: der Link hört auf, die Rolle der Uczniowie verlässt die Klasse und den Bereich der Baza, die
 * Klasse merkt sich die Baza nicht mehr und wird archiviert (die Antworten bleiben dann gespeichert).
 */
export async function deleteClass(klass: ClassOf, baseAreaId: string | null, how?: ClassDeletion): Promise<void> {
  const way = how ?? await classDeletion(klass);
  if (way.kind === 'delete') {
    const { plan } = way;
    if (!plan.mayDelete) throw new WorkspaceError(blockerLines(t, plan).join(' '));
    if (plan.needsLetGo) throw new WorkspaceError(t('cogitaClass.err.deleteUses'));
    await deleteArea(klass.areaId, plan.name);
    classSeen.delete(klass.areaId);
    forgetKeys();
    forgetClasses();
    return;
  }
  await takeApart(klass, baseAreaId);
}

/** Der alte Weg (ein Dienst ohne Löschen eines Bereichs): auseinandernehmen und archivieren. */
async function takeApart(klass: ClassOf, baseAreaId: string | null): Promise<void> {
  if (klass.joinInvitationId !== null) await revokeLink(klass.joinInvitationId, false).catch(() => undefined);
  if (klass.studentsRoleId !== null) {
    await dropFromArea(klass.areaId, klass.studentsRoleId).catch(() => undefined);
    if (baseAreaId !== null && baseAreaId.toLowerCase() !== klass.areaId.toLowerCase()) await dropFromArea(baseAreaId, klass.studentsRoleId).catch(() => undefined);
  }
  await saveImportKeys(klass.areaId, [
    { kind: 'link', key: CLASS_JOIN, remove: true },
    ...klass.bases.map((b) => ({ kind: 'library' as const, key: baseKey(b.libraryId), remove: true }))
  ]);
  await setArchived(klass.areaId, true).catch(() => undefined);
  classSeen.delete(klass.areaId);
  forgetClasses();
}

/** Beitreten schliessen — der Code gilt nicht mehr; wer drin ist, bleibt. */
export async function closeJoining(klass: ClassOf): Promise<void> {
  if (klass.joinInvitationId === null) return;
  await revokeLink(klass.joinInvitationId, false);
  await saveImportKeys(klass.areaId, [{ kind: 'link', key: CLASS_JOIN, remove: true }]).catch(() => undefined);
  forgetClasses();
}
