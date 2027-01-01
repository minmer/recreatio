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
 *
 * 2026-12-25 — Cogita-Auftrag, Paket 5 „EINE KLASSE IST EINE GRUPPE": Cogita legt keine Klasse mehr selbst an. Eine Klasse
 * entsteht aus dem Bauplan „Klasse" von People & Groups (`groups/NewGroup.tsx`, Positionen Lehrkräfte / Schüler (lernt) /
 * Eltern); `attachBase` hängt ihr die Baza an — dieselben Schlüssel wie oben, die Annahme der FÜHRENDEN Rolle (jede Lehrkraft
 * sieht die Fortschritte) und EIN Code. Wer lernt, sagt die Gruppe (`learnersOf`, Gelenk 10); eine Klasse von vorher bleibt, wie
 * sie ist, und lernt weiter mit ihrem Schlüssel `students`.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { setParent } from '../../communities/communityStore';
import { AREA_DELETED_EVENT, deleteArea, deletionUnknown, dropFromArea, giveKeyAlone, isPart, joinArea, loadAreaDeletion, loadAreas, loadMembers, type AreaDeletionPlan, type AreaRow } from '../../areas/area';
import { blockerLines } from '../../areas/areaDeletionText';
import { baseKey } from '../../areas/courseBases';
import { loadImportKeys, loadPublicProfile, saveImportKeys, setArchived, type ImportKey } from '../../areas/profile';
import { areaKeys, loadAreaNames, openNames, setMemberName } from '../../chat/chat';
import type { From } from '../../core/copies';
import { t } from '../../core/i18n';
import type { Ring, SealedRole } from '../../core/keys';
import type { Me } from '../../core/me';
import { forgetKeys, keysFor } from '../../core/ringOf';
import { call, whoIsThere, whoNow, WorkspaceError } from '../../core/session';
import { createIntake, loadIntake, loadIntakeHolders, shareIntake } from '../../forms/intake';
import { createLink, issuerIn, linkState, linkUrlOf, loadLinks, revokeLink, setLinkAim, type LinkRow } from '../../links/linkAccess';
import { termsBody, termsFor, type LinkTerms } from '../../links/shareRules';
import { personsOf } from '../../roles/roles';
import { actSigner } from '../../roles/roleAct';
import {
  attachCandidates, attachPlan, chooseClass, classAim, CLASS_JOIN, CLASS_STUDENTS, classesIn, groupLearnLink, joinedSince, leadRoleOf,
  layersKey, learnersRole, learningKey, learnsIn, worldKey, worldsIn, type AttachFacts, type ClassOf, type GroupDocLike
} from './classModel';
import { openedLibraryNames } from '../../library/library';
import { loadSeats } from '../../seats/seat';

/** Die Baza, für die eine Klasse entsteht. */
interface ClassBase {
  readonly libraryId: string;
  readonly areaId: string;
  readonly name: string;
  /** 2026-12-30 — a world of Orbis (`attachWorld`): its layers from the bottom up, itself among them. */
  readonly layers?: readonly WorldLayer[];
  /** … and the groups of these layers whose key the class needs. */
  readonly keysOf?: readonly string[];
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
  learnsOnce.clear();
  groupsOnce.clear();
}

/* -- 2026-12-25 (P5) — wer lernt: die Gruppe sagt es ------------------------------------------------------------------- */

const learnsOnce = new Map<string, Promise<string | null>>();
/** Was dieser Tab schon weiss — ohne Netz (`kept`) zählt nur das. */
const learnsKnown = new Map<string, string | null>();

/**
 * Die lernende Rolle der Gruppe (Gelenk 10, `groups/learningRole.ts`) — `null`: eine Gruppe von vorher (oder ihr Dokument geht
 * nicht auf); `undefined`: ohne Netz und noch nie gefragt. Je Tab einmal; nachgeladen, erst wenn eine Klasse es braucht.
 */
function groupLearns(areaId: string, from: From = 'service'): Promise<string | null | undefined> {
  const id = areaId.toLowerCase();
  if (from === 'kept') return Promise.resolve(learnsKnown.has(id) ? learnsKnown.get(id) : undefined);
  let found = learnsOnce.get(id);
  if (found === undefined) {
    found = import('../../groups/learningRole').then((m) => m.learningRoleOf(id), () => null).then((role) => { learnsKnown.set(id, role); return role; });
    learnsOnce.set(id, found);
  }
  return found;
}

/** WER IN DIESER KLASSE LERNT: die lernende Rolle der Gruppe, sonst (eine Klasse von vorher) ihr Schlüssel `students`. */
export async function learnersOf(klass: ClassOf, from: From = 'service'): Promise<string | null> {
  return learnersRole(klass, await groupLearns(klass.areaId, from));
}

const groupsOnce = new Map<string, Promise<{ readonly stored: GroupDocLike; readonly version: number } | null>>();

/** Das Dokument einer Gruppe aus einem Bauplan (`groups/groupStore.ts`) — `null`: keine solche Gruppe. `fresh`: neu lesen. */
function groupDoc(ring: Ring | null, areaId: string, fresh = false): Promise<{ readonly stored: GroupDocLike; readonly version: number } | null> {
  const id = areaId.toLowerCase();
  let found = fresh ? undefined : groupsOnce.get(id);
  if (found === undefined) {
    found = import('../../groups/groupStore').then((m) => m.loadGroupSetup(ring, id)).catch(() => null);
    groupsOnce.set(id, found);
  }
  return found;
}

/** Der Bund dieses Tabs, so wie er jetzt ist — ohne Anmeldung `null`. */
export async function ringHere(from: From = 'service'): Promise<Ring | null> {
  const who = whoNow() ?? (from === 'kept' ? null : await whoIsThere().catch(() => null));
  return who === null ? null : (await keysFor(who, from).catch(() => null))?.ring ?? null;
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
  const found = await classesSeen(lead, libraryId, fresh, from);
  return lead ? found : learningOnly(found, from);
}

/*
  2026-12-25 (P5) — IN WELCHEN KLASSEN ICH LERNE: in einer Gruppe, die ihre lernende Rolle nennt, nur wenn ich sie halte (die Eltern
  einer Klasse lesen sie, lernen aber nicht in ihr). Ohne Bund oder ohne Dokument: wie bisher, wer die Klasse liest.
*/
async function learningOnly(list: ClassOf[], from: From): Promise<ClassOf[]> {
  if (list.length === 0) return list;
  const ring = await ringHere(from);
  if (ring === null) return list;
  const learns = await Promise.all(list.map((c) => groupLearns(c.areaId, from)));
  return list.filter((_, i) => learnsIn(learns[i], (roleId) => ring.has(roleId) || ring.has(roleId.toLowerCase())));
}

/** 2026-12-30 — the class of a page: by what its address names, else by its group, when it has worlds (`withoutNamedBase`). */
export async function classOfPage(lead: boolean, where: { readonly areaId: string; readonly libraryId: string }, fresh = false, from: From = 'service'): Promise<ClassOf | null> {
  const here = (list: readonly ClassOf[]): ClassOf[] => list.filter((c) => c.areaId.toLowerCase() === where.areaId.toLowerCase());
  const named = here(await classesSeen(lead, where.libraryId, fresh, from));
  const found = named.length > 0 ? named : here(await classesSeen(lead, undefined, false, from)).filter((c) => (c.worlds ?? []).length > 0);
  return (lead ? found : await learningOnly(found, from))[0] ?? null;
}

async function classesSeen(lead: boolean, libraryId: string | undefined, fresh: boolean, from: From): Promise<ClassOf[]> {
  const mine = (a: AreaRow): boolean => a.personal !== true && !isPart(a) && a.myLevel !== null && (lead ? a.myLevel === 'admin' : a.myLevel !== 'admin');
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
    for (const c of list) {
      /* 2026-12-25 (P5) — seit wann ich in der Rolle bin, die lernt (die der Gruppe, sonst `students`). */
      const learns = await learnersOf(c, from);
      out.set(c.areaId, learns === null ? null : joinedSince(graph.edges, roots, learns));
    }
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

/* -- Anlegen: 2026-12-25 (P5) nicht mehr hier — der Bauplan „Klasse" von People & Groups (`groups/NewGroup.tsx`), dann: */

/* -- 2026-12-25 (P5) — eine Baza an eine Gruppe hängen ---------------------------------------------------------------- */

/** Eine Gruppe, der sich diese Baza anhängen lässt. */
export interface GroupToAttach {
  readonly areaId: string;
  readonly name: string;
}

/**
 * Die Gruppen, die ich führe und in denen eine Position lernt, ohne diese Baza — „Użyj tej bazy w …". Je LOOK_AT zugleich; ein
 * Dokument je Bereich mit Rollen, einmal je Tab.
 */
export async function groupsToAttach(libraryId: string, fresh = false): Promise<GroupToAttach[]> {
  const ring = await ringHere();
  if (ring === null) return [];
  const rows = (await areasNow(fresh)).filter((a) => a.personal !== true && !isPart(a) && a.myLevel === 'admin' && (a.ownChat ?? null) === null);
  const keyed: { areaId: string; keys: readonly ImportKey[] }[] = [];
  for (let i = 0; i < rows.length; i += LOOK_AT) {
    keyed.push(...await Promise.all(rows.slice(i, i + LOOK_AT).map(async (a) => ({ areaId: a.areaId, keys: await keysOf(a.areaId, fresh) }))));
  }
  const wanted = attachCandidates(keyed, libraryId);
  const out: GroupToAttach[] = [];
  for (let i = 0; i < wanted.length; i += LOOK_AT) {
    const docs = await Promise.all(wanted.slice(i, i + LOOK_AT).map((id) => groupDoc(ring, id, fresh)));
    docs.forEach((doc, j) => {
      if (doc === null || doc.stored.learns === null || doc.stored.roles[doc.stored.learns] === undefined) return;
      const row = rows.find((r) => r.areaId.toLowerCase() === wanted[i + j]!.toLowerCase());
      if (row !== undefined) out.push({ areaId: row.areaId, name: row.name });
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
}

export type AttachStage = 'base' | 'letIn' | 'intake' | 'link';

/**
 * 2026-12-25 — Cogita-Auftrag, Paket 5 — EINE BAZA AN EINE GRUPPE HÄNGEN (eine Klasse aus dem Bauplan, oder jede Gruppe, in der
 * eine Position lernt). Was geschieht, rechnet `attachPlan` (`classModel.ts`): die Gruppe merkt sich die Baza wie jede Klasse,
 * die Lernenden und die Lehrkräfte lesen den Bereich der Baza, die Annahme gehört der führenden Rolle, und es gibt EINEN Code,
 * der auf die Seite der Klasse aufgeht. Eine Klasse von vorher wird so nicht umgebaut — sie hängt hier nie (sie hat kein
 * Dokument einer Gruppe), und ihre Schlüssel bleiben.
 */
export async function attachBase(me: Me, base: ClassBase, areaId: string, stage: (s: AttachStage) => void = () => undefined): Promise<{ readonly klass: ClassOf; readonly url: string | null }> {
  /* With a world nobody becomes a member there: `keysOf`. */
  const opening = base.layers !== undefined ? 'public' as const : await classOpening(me, base);
  if (opening === null) throw new WorkspaceError(t('cogitaClass.err.cannotShare'));
  /* Der jetzige Bund — der der Ansicht kennt die Rollen einer eben angelegten Gruppe noch nicht. */
  forgetKeys();
  const ring = (await ringHere()) ?? me.ring;
  const doc = await groupDoc(ring, areaId, true);
  const stored = doc?.stored ?? null;
  const keys = await loadImportKeys(areaId).then((r) => r.keys, () => [] as readonly ImportKey[]);
  const learns = learnersRole({ studentsRoleId: keys.find((k) => k.kind === 'role' && k.key === CLASS_STUDENTS)?.refId ?? null },
    stored === null || stored.learns === null ? null : stored.roles[stored.learns] ?? null);
  if (learns === null) throw new WorkspaceError(t('cogitaClass.err.noStudents'));
  const lead = leadRoleOf(stored);
  const area = (await areasNow(true)).find((a) => a.areaId.toLowerCase() === areaId.toLowerCase());
  const name = area?.name ?? '';

  const { invites } = await loadLinks().catch(() => ({ invites: [] as readonly LinkRow[] }));
  const rowOf = (id: string | null | undefined) => (id == null ? undefined : invites.find((r) => r.invitationId.toLowerCase() === id.toLowerCase()));
  const codeId = keys.find((k) => k.kind === 'link' && k.key === CLASS_JOIN)?.refId ?? null;
  const codeRow = rowOf(codeId);
  const groupRow = rowOf(groupLearnLink(stored));
  const intake = await loadIntake(areaId).then((i) => i, () => null);
  const facts: AttachFacts = {
    areaId, libraryId: base.libraryId, ...(base.layers === undefined ? {} : { world: true, keysOf: base.keysOf ?? [] }), baseAreaId: base.areaId, opening, keys, learns, lead, personId: me.person.id,
    inBaseArea: opening === 'share' && base.areaId.toLowerCase() !== areaId.toLowerCase()
      ? (await loadMembers(base.areaId)).members.map((m) => m.roleId) : [],
    intake: intake === null ? null : { sealedFor: intake.sealedForRoleId, holders: (await loadIntakeHolders(areaId)).map((h) => h.roleId) },
    /* Ein Code, den dieser Bund nicht sieht (ihn legte jemand anders an), gilt als geltend: er bleibt. */
    code: codeId === null ? null : { invitationId: codeId, active: codeRow === undefined || linkState(codeRow) === 'active' },
    groupLink: groupRow === undefined ? null : { invitationId: groupRow.invitationId, active: linkState(groupRow) === 'active' },
    mayLink: ring.has(learns) && actSigner(ring, learns) !== null
  };

  let url: string | null = null;
  let joinId = codeId;
  for (const step of attachPlan(facts)) {
    if (step.kind === 'keyAlone') {
      stage('letIn');
      await openWorldsFor(ring, areaId, [step.roleId], [step.areaId]);
    } else if (step.kind === 'remember') {
      stage('base');
      /* Wie jede Klasse (P&G Paket 1: ohne den Namen der Baza — die Listen öffnen ihn selbst). */
      await saveImportKeys(areaId, [base.layers !== undefined ? { kind: 'library', key: worldKey(base.libraryId), refId: null, refText: null } : { kind: 'library', key: baseKey(base.libraryId), refId: base.libraryId, refText: null }]);
    } else if (step.kind === 'letIn') {
      stage('letIn');
      await letInto(ring, base.areaId, areaId, step.roleId);
    } else if (step.kind === 'intake') {
      stage('intake');
      await createIntake(ring, areaId, step.forRole);
    } else if (step.kind === 'shareIntake') {
      stage('intake');
      /* Neben, nie über: die bestehende Annahme bekommt einen zweiten Umschlag für die Lehrkräfte; misslingt es, bleibt sie. */
      await shareIntake(ring, areaId, step.toRole).catch(() => undefined);
    } else if (step.kind === 'keepCode') {
      /* 2026-12-30 — the code leads to a world so far: with the first knowledge base it leads to the page that shows both. */
      const aim = classAim(areaId, base.libraryId);
      const turn = base.layers === undefined && codeRow !== undefined && worldsIn(keys).some((id) => (codeRow.aim ?? '').toLowerCase() === classAim(areaId, id));
      if (turn) await setLinkAim(step.invitationId, aim);
      url = codeRow === undefined ? null : await linkUrlOf(ring, turn ? { ...codeRow, aim } : codeRow);
    } else if (step.kind === 'aimGroupLink') {
      stage('link');
      /*
        Der Link der lernenden Position aus dem Anlegen der Gruppe wird der eine Code der Klasse: er geht jetzt auf ihre Seite auf
        (wer ihn schon hat, kommt über „Dołącz" weiter dorthin). Kein zweiter Link, der dasselbe gäbe.
      */
      const aim = classAim(areaId, base.libraryId);
      await setLinkAim(step.invitationId, aim);
      await saveImportKeys(areaId, codeKeys(step.invitationId, learns));
      joinId = step.invitationId;
      url = groupRow === undefined ? null : await linkUrlOf(ring, { ...groupRow, aim });
    } else {
      stage('link');
      const link = await joinLink(ring, me.person, areaId, base.libraryId, name, learns);
      joinId = link.invitationId;
      url = link.url;
    }
  }
  forgetKeys();
  forgetClasses();
  return { klass: { areaId, name, bases: [{ libraryId: base.libraryId, name: base.name }], studentsRoleId: learns, joinInvitationId: joinId }, url };
}

/**
 * 2026-12-30 — A WORLD OF ORBIS FOR A CLASS, the same way as a base (`attachBase`), and beside it: the class says which layers lie beneath the world, and
 * its pupils and teachers get the key of the groups of these layers, and nothing else there (`giveKeyAlone`). A layer in a group that can neither be
 * shared nor is public: refused before anything is written, since the world would lack its ground. Doing it again brings the class up to date with a
 * world that lies on other layers now.
 */
export async function attachWorld(me: Me, world: { readonly libraryId: string; readonly name: string }, areaId: string, stage: (s: AttachStage) => void = () => undefined): Promise<{ readonly url: string | null }> {
  const layers = await layersOfWorld(me.ring, world.libraryId);
  const top = layers[layers.length - 1]!.areaId;
  const keysOf: string[] = [];
  for (const there of closedAreas(layers, areaId)) {
    const opening = await classOpening(me, { libraryId: '', areaId: there, name: '' });
    if (opening === null) throw new WorkspaceError(t(there === top.toLowerCase() ? 'cogitaClass.err.cannotShare' : 'cogitaClass.err.cannotShareLayers'));
    if (opening === 'share') keysOf.push(there);
  }
  const { url } = await attachBase(me, { ...world, areaId: top, layers, keysOf }, areaId, stage);
  await rememberLayers(areaId, world.libraryId, layers);
  forgetKeys();
  forgetClasses();
  return { url };
}

/** `open`: it was read here as everybody reads it, so nobody needs a key. */
export interface WorldLayer { readonly libraryId: string; readonly areaId: string; readonly open: boolean }
/** The layers of a world from the bottom up, itself last. All of them must open: whoever cannot read the ground cannot give it to a class. */
export async function layersOfWorld(ring: Ring | null, world: string): Promise<WorldLayer[]> {
  const { openStack } = await import('../../orbis/store/openStack');
  const opened = await openStack(ring, world, { index: true });
  if ('fault' in opened || opened.stack.cut !== null) throw new WorkspaceError(t('cogitaClass.err.worldUnread'));
  return opened.stack.layers.map((l) => ({ libraryId: l.library, areaId: l.access.areaId, open: l.access.door === 'visitor' }));
}

/** The groups these layers lie in, apart from the one of the class and from those that were read as everybody reads them. */
export const closedAreas = (layers: readonly WorldLayer[], areaId: string): string[] =>
  [...new Set(layers.map((l) => l.areaId.toLowerCase()))].filter((a) => a !== areaId.toLowerCase() && !layers.some((l) => l.open && l.areaId.toLowerCase() === a));

/** The key alone of these groups for roles of a class (`giveKeyAlone`). Given twice it is the same. */
export async function openWorldsFor(ring: Ring, groupAreaId: string, roles: readonly string[], areas: readonly string[]): Promise<void> {
  for (const there of areas) {
    const issuer = await issuerIn(ring, there);
    if (issuer === null) throw new WorkspaceError(t('cogitaClass.err.cannotShare'));
    for (const roleId of roles) {
      await giveKeyAlone(ring, there, { id: roleId, wrapPublicKey: await wrapKeyOf(ring, groupAreaId, roleId) }, issuer).catch((e: unknown) => {
        /* 0170 — a group that tells everybody who reads it gives its key to no class. */
        throw e instanceof WorkspaceError && (e.detail as { code?: unknown } | null)?.code === 'keepsKey' ? new WorkspaceError(t('cogitaClass.err.groupAsks')) : e;
      });
    }
  }
}

/** Which layers lie beneath a world. Lines of an earlier state of the world go. */
export async function rememberLayers(areaId: string, world: string, layers: readonly WorldLayer[]): Promise<void> {
  const start = layersKey(world), wanted = new Set(layers.slice(0, -1).map((l) => start + l.libraryId.toLowerCase()));
  const { keys } = await loadImportKeys(areaId);
  await saveImportKeys(areaId, [
    { kind: 'library', key: worldKey(world), refId: null, refText: null },
    ...[...wanted].map((key) => ({ kind: 'library' as const, key, refId: null, refText: null })),
    ...keys.filter((k) => k.kind === 'library' && k.key.toLowerCase().startsWith(start) && !wanted.has(k.key.toLowerCase())).map((k) => ({ kind: 'library' as const, key: k.key, remove: true }))
  ]);
}

/** Taken off the class: its pupils open it no more, at once. What they learned stays theirs. With the last world of a group its key goes too (the service does that). */
export async function detachWorld(areaId: string, world: string): Promise<void> {
  const { keys } = await loadImportKeys(areaId);
  await saveImportKeys(areaId, [
    { kind: 'library', key: worldKey(world), remove: true },
    ...keys.filter((k) => k.kind === 'library' && k.key.toLowerCase().startsWith(layersKey(world))).map((k) => ({ kind: 'library' as const, key: k.key, remove: true }))
  ]);
  forgetClasses();
}

/** Unter welchem Schlüssel für eine Rolle der Gruppe versiegelt wird. */
async function wrapKeyOf(ring: Ring, groupAreaId: string, roleId: string): Promise<string> {
  const member = (await loadMembers(groupAreaId)).members.find((m) => m.roleId.toLowerCase() === roleId.toLowerCase());
  const known = ring.roleOf(roleId) ?? ring.roleOf(roleId.toLowerCase());
  const wrapPublicKey = member?.wrapPublicKey ?? known?.wrapPublicKey;
  if (wrapPublicKey === undefined) throw new WorkspaceError(t('cogitaClass.err.noStudents'));
  return wrapPublicKey;
}

/** Eine Rolle der Gruppe liest den Bereich der Baza — mit ihrem Namen dort, wie in der Gruppe (geht der Name nicht, bleibt sie namenlos). */
async function letInto(ring: Ring, baseAreaId: string, groupAreaId: string, roleId: string): Promise<void> {
  const issuer = await issuerIn(ring, baseAreaId);
  if (issuer === null) throw new WorkspaceError(t('cogitaClass.err.cannotShare'));
  await joinArea(ring, baseAreaId, { id: roleId, kind: 'group', wrapPublicKey: await wrapKeyOf(ring, groupAreaId, roleId) }, issuer, 'read');
  try {
    const names = await openNames(await areaKeys(ring, groupAreaId), groupAreaId, (await loadAreaNames(groupAreaId)).names);
    const roleName = names.get(roleId) ?? names.get(roleId.toLowerCase());
    if (roleName !== undefined) await setMemberName(baseAreaId, await areaKeys(ring, baseAreaId, true), roleId, roleName, issuer);
  } catch { /* ohne Namen — die Rolle liest trotzdem */ }
}

/**
 * Der Link zum Beitreten: gibt die Rolle der Uczniowie, gemerkt als `class-join`. `holder`: wer ihn hält (die eigene Person). `terms`: wie lange und
 * für wie viele — von selbst wie für „Leute, die ich kenne“ (`links/shareRules.ts`), bis zum Ende des Schuljahrs.
 */
async function joinLink(ring: Me['ring'], holder: SealedRole, areaId: string, libraryId: string, title: string, studentsRoleId: string,
  terms: LinkTerms = termsFor({ whom: 'group', level: 'read' })): Promise<{ url: string; invitationId: string }> {
  const link = await createLink(ring, holder, {
    label: t('cogitaClass.linkLabel', { name: title }).slice(0, 120),
    roles: [{ roleId: studentsRoleId, lead: false }],
    ...termsBody(terms),
    aim: classAim(areaId, libraryId),
    /* 0171 (DECISIONS.md R34) — every new code of a class is only for learning; those that exist stay as they are. */
    learnOnly: true
  });
  await saveImportKeys(areaId, codeKeys(link.invitationId, studentsRoleId));
  return link;
}
/** With the code the class remembers who learns: closing the joining later changes nothing for them. */
const codeKeys = (invitationId: string, learns: string) => [
  { kind: 'link' as const, key: CLASS_JOIN, refId: invitationId, refText: null },
  { kind: 'role' as const, key: learningKey(learns), refId: null, refText: null }
];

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
  /** 0171 — `learning`: whoever comes with it without an account only learns. `old`: they can do more. `null`: the service does not tell them apart. */
  readonly kind: 'learning' | 'old' | null;
}

/** Der Link zum Beitreten, wie ihn die Lehrerin zeigt — mit der Zahl derer, die beigetreten sind. */
export async function classJoinLink(me: Me, klass: ClassOf): Promise<ClassJoinLink | null> {
  if (klass.joinInvitationId === null) return null;
  const { invites, learnOnly } = await loadLinks();
  const row = invites.find((r) => r.invitationId.toLowerCase() === klass.joinInvitationId!.toLowerCase());
  if (row === undefined) return null;
  const kind = learnOnly !== true ? null : row.learnOnly === true ? 'learning' : 'old';
  const state = linkState(row);
  /* Ein toter Code wird nicht mehr geöffnet — es gibt nichts zu zeigen. */
  if (state !== 'active') return { row, url: null, state, kind };
  /* Der Bund dieser Ansicht kann älter sein als der Link (eben angelegt): dann der jetzige. */
  const url = await linkUrlOf(me.ring, row) ?? await ringNow().then((ring) => (ring === null ? null : linkUrlOf(ring, row)), () => null);
  return { row, url, state, kind };
}

/** Wie viele in einer Klasse sind: Konten, die den Code eingelöst haben (`redeemed`), und Personen ohne Konto (Plätze der Klasse). */
export async function studentsIn(klass: Pick<ClassOf, 'areaId'>, redeemed: number): Promise<number> {
  const seats = await loadSeats(klass.areaId).then((r) => r.seats.filter((s) => s.revokedAt === null).length, () => 0);
  return redeemed + seats;
}

/** 2026-12-26 — dasselbe für eine Klasse, von der nur der Bereich bekannt ist (eine Stunde vorbereiten); `null`: keine Klasse. */
export async function countStudents(me: Me, libraryId: string, areaId: string): Promise<number | null> {
  const klass = (await myClasses(true, libraryId)).find((c) => c.areaId.toLowerCase() === areaId.toLowerCase());
  if (klass === undefined) return null;
  const link = await classJoinLink(me, klass).catch(() => null);
  return studentsIn(klass, link?.row.redeemed.filter((r) => r.active).length ?? 0);
}

const ringNow = async () => { const who = await whoIsThere(); return who === null ? null : (await keysFor(who)).ring; };

/**
 * EIN NEUER CODE — der alte gilt nicht mehr (wer beigetreten ist, bleibt), ein neuer Link mit derselben Rolle. Für den Fall,
 * dass der Code in falsche Hände kam.
 */
export async function renewJoinLink(me: Me, klass: ClassOf, terms?: LinkTerms): Promise<{ url: string; invitationId: string }> {
  /* 2026-12-25 (P5) — die Rolle, die lernt (die der Gruppe, sonst `students`). */
  const learns = await learnersOf(klass);
  if (learns === null) throw new WorkspaceError(t('cogitaClass.err.noStudents'));
  const libraryId = klass.bases[0]?.libraryId ?? klass.worlds?.[0];
  if (libraryId === undefined) throw new WorkspaceError(t('cogitaClass.err.noBase'));
  /* Der jetzige Bund — der der Ansicht kennt die Rolle der Uczniowie einer eben angelegten Klasse noch nicht. */
  const ring = (await ringNow().catch(() => null)) ?? me.ring;
  const link = await joinLink(ring, me.person, klass.areaId, libraryId, klass.name, learns, terms);
  /* 2026-12-25 — erst der neue, dann der alte zurück: misslingt der neue, bleibt die Klasse nicht ohne Code. */
  if (klass.joinInvitationId !== null && klass.joinInvitationId.toLowerCase() !== link.invitationId.toLowerCase()) await revokeLink(klass.joinInvitationId, false).catch(() => undefined);
  forgetKeys();
  forgetClasses();
  return link;
}

/* -- 2027-01-01 — codes of the old kind that still let people in ------------------------------------------------------------ */

/** A code that works. `mayEnd`: whoever is signed in may take it back. */
export interface OpenCode { readonly invitationId: string; readonly roleId: string; readonly learnOnly: boolean; readonly createdAt: string; readonly expiresAt: string; readonly mayEnd: boolean }

/** The codes of the old kind of this class that still work, whoever made them. `null`: that cannot be said (an older service, or not for whoever asks). */
export async function oldCodesOf(klass: Pick<ClassOf, 'areaId'>): Promise<readonly OpenCode[] | null> {
  const got = await call<{ codes: readonly OpenCode[]; learnOnly: boolean }>(`/workspace/area/${encodeURIComponent(klass.areaId)}/class-codes`).catch(() => null);
  return got === null || !got.learnOnly ? null : got.codes.filter((one) => !one.learnOnly);
}

/**
 * ONE PRESS: a new code, only for learning, and every old one that may be ended ends; whoever has joined stays. Where the code of the class is a new one
 * already and only older ones were left open, it stays: `url` is `null` then. First the new one: without it no old one ends. `left`: old ones that are still
 * open (made by somebody else, or the service could not be reached).
 */
export async function replaceOldCodes(me: Me, klass: ClassOf): Promise<{ readonly url: string | null; readonly left: number }> {
  const old = await oldCodesOf(klass);
  if (old === null) throw new WorkspaceError(t('cogitaClass.err.failed'));
  const ring = (await ringNow().catch(() => null)) ?? me.ring, current = klass.joinInvitationId?.toLowerCase() ?? null;
  const url = current !== null && old.some((one) => one.invitationId.toLowerCase() === current) ? (await renewJoinLink(me, klass)).url : null;
  for (const one of old) if (one.mayEnd) await revokeLink(one.invitationId, false, ring, one.roleId).catch(() => undefined);
  forgetClasses();
  const left = await oldCodesOf(klass);
  return { url, left: (left ?? old).length };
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
  const learns = await learnersOf(klass).catch(() => klass.studentsRoleId);
  if (learns !== null) {
    await dropFromArea(klass.areaId, learns).catch(() => undefined);
    if (baseAreaId !== null && baseAreaId.toLowerCase() !== klass.areaId.toLowerCase()) await dropFromArea(baseAreaId, learns).catch(() => undefined);
  }
  await saveImportKeys(klass.areaId, [
    { kind: 'link', key: CLASS_JOIN, remove: true },
    ...klass.bases.map((b) => ({ kind: 'library' as const, key: baseKey(b.libraryId), remove: true })),
    ...(klass.worlds ?? []).map((id) => ({ kind: 'library' as const, key: worldKey(id), remove: true }))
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

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  areasOnce = null; keysOnce.clear(); learnsOnce.clear(); learnsKnown.clear(); groupsOnce.clear(); joinedNow = null; classSeen.clear(); schoolOnce.clear(); schoolKnown.clear();
});
