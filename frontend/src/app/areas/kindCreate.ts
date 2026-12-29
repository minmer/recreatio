/**
 * 0133 — DIE STÜCKE, DIE AUCH DIE ANFÄNGE NEHMEN: eine Unterseite, ein Formular zgłoszeń, eine Rolle im Bereich, die
 * Baza eines Kurses — für den Reiter der Art (`AreaKindPanel`, `KindBases`, `KindAfter`) und die Anfänge (`Starters.tsx`).
 * Hier für sich, damit keiner davon den Reiter laden muss (und kein Kreis der Einfuhren entsteht).
 */

import { areaKeys, setMemberName } from '../chat/chat';
import { newId } from '../core/ids';
import type { Ring, SealedRole } from '../core/keys';
import { t as tApp } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { writeFormContent } from '../forms/formJson';
import { createIntake, loadIntake } from '../forms/intake';
import { moveQuestions } from '../forms/questionsArea';
import { createLibrary } from '../library/library';
import { storeOf } from '../library/libraryStore';
import { createModule } from '../modules/module';
import { savePage } from '../pages/page';
import { createCommonRole } from '../roles/commonRole';
import { loadMembers, type AreaRow } from './area';
import { openSubpage } from './access';
import { setPageController } from './controllers';
import { addToPage, failure, type NewPart } from './kindBase';
import { defaultPublishArea } from './profile';

/** „Rekolekcje 2027" → „rekolekcje-2027" — so, wie eine Adresse heissen darf. */
export const slugOf = (name: string): string => name.toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l') // i18n-ignore — Adresse ohne Diakritika
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'wydarzenie'; // i18n-ignore — eine Adresse

/** Die Fragen eines neuen Formulars zgłoszeń. */
const SIGNUP_QUESTIONS = [
  { id: 'q1', kind: 'line', get label() { return tApp('areasKind.signup.given'); }, required: true, halfWidth: true, identity: 'given_name' },
  { id: 'q2', kind: 'line', get label() { return tApp('areasKind.signup.surname'); }, required: true, halfWidth: true, identity: 'surname' },
  { id: 'q3', kind: 'phone', get label() { return tApp('areasKind.signup.phone'); }, required: true, halfWidth: true, identity: 'phone' }
] as const;

/** Die Wizytówka als Baustein — oben auf der Hauptseite eines Wydarzenie. */
/* Auf ihrer eigenen Seite zeigt sie nur Zeit, Ort, Bild und Marken (der Titel steht im Kopf) — darum niedrig. */
export const cardPart = (areaId: string): NewPart => ({ kind: 'event', config: { title: '', area: areaId }, box: { colSpan: 6, rowSpan: 2 } });

/** 2026-12-29 — Platz für Worte: dem Autor sagt die Seite, dass hier noch nichts steht; ein Besucher sieht nichts davon. */
export const aboutPart = (title: string): NewPart => ({ kind: 'text', config: { title, body: '' }, box: { colSpan: 6, rowSpan: 3 } });

/** Ein Formular als Baustein. */
export const formPart = (formId: string): NewPart => ({ kind: 'form', moduleId: formId, config: {}, box: { colSpan: 6, rowSpan: 5 } });

/**
 * Eine neue Unterseite: anlegen, dem Bereich zuordnen (sein Administrator danych
 * steht für sie — `areaId: null`: wie die Seite darüber), Titel, Bausteine.
 */
export async function createSubpage(input: {
  readonly path: string; readonly roleId: string; readonly areaId: string | null;
  readonly title: string; readonly lead: string | null; readonly parts: readonly NewPart[];
}): Promise<{ note: string | null }> {
  await openSubpage(input.path, input.roleId);
  let note: string | null = null;
  if (input.areaId !== null) {
    try {
      await setPageController(input.path, input.areaId);
    } catch (e) {
      note = tApp('areasKind.pageNoController', { error: failure(e, tApp('areasSchool.school.error')) });
    }
  }
  await savePage(input.path, { title: input.title.trim() || tApp('areasKind.page'), lead: input.lead });
  if (input.parts.length > 0) await addToPage(input.path, input.parts);
  return { note };
}

/**
 * Ein Formular zgłoszeń: die Fragen, die Antworten in den Bereich — und die Fragen
 * dort, wo veröffentlicht wird (änderbar in den Einstellungen des Formulars).
 */
export async function createSignupForm(who: Who, ring: Ring, input: {
  readonly areaId: string; readonly name: string; readonly publishTo: string; readonly onStage: (what: string) => void;
}): Promise<{ formId: string; note: string | null }> {
  const formId = newId();
  input.onStage(tApp('areasKind.stage.form'));
  await createModule(formId, 'form', input.name, input.areaId, 'person');
  await writeFormContent(who, { moduleId: formId, areaId: input.areaId }, { questions: SIGNUP_QUESTIONS },
    { replace: false, answersTo: input.areaId, onStage: input.onStage });
  let note: string | null = null;
  if (input.publishTo !== input.areaId) {
    input.onStage(tApp('areasKind.stage.questions'));
    try {
      await moveQuestions(ring, formId, input.publishTo);
    } catch (e) {
      note = tApp('areasKind.questionsStayed', { error: failure(e, tApp('areasKind.questionsNotMoved')) });
    }
  }
  return { formId, note };
}

/** Eine Rolle für den Bereich, mit ihrem Namen dort (damit ihn auch die anderen Prowadzący lesen). */
export async function createAreaRole(ring: Ring, person: SealedRole, input: {
  readonly areaId: string; readonly name: string; readonly capability: 'read' | 'write' | 'admin'; readonly onStage: (what: string) => void;
}): Promise<{ roleId: string; ring: Ring }> {
  const made = await createCommonRole(ring, person, { name: input.name, areas: [{ areaId: input.areaId, capability: input.capability }] }, input.onStage);
  await nameRoleIn(made.ring, input.areaId, made.roleId, input.name);
  return made;
}

/** 0109 — der Kurs: Baza wiedzy mit täglicher Powtórka, die Antworten in den Bereich (Przyjęcia). */
export async function createCourseBase(ring: Ring, person: SealedRole, areaId: string, name: string, onStage: (what: string) => void): Promise<string> {
  onStage(tApp('areasKind.stage.base'));
  const libraryId = await createLibrary(ring, areaId, name, 'knowledge');
  if (!(await loadIntake(areaId).then(() => true, () => false))) {
    onStage(tApp('areasKind.stage.intake'));
    await createIntake(ring, areaId, person.id);
  }
  onStage(tApp('areasKind.stage.revision'));
  const store = storeOf(ring, { libraryId, areaId });
  await store.sync();
  const [{ CogitaLibrary }, { REVISION_PRESETS }] = await Promise.all([import('../cogita/store'), import('../cogita/presets')]);
  const lib = new CogitaLibrary(store, true);
  await lib.saveDoc('revision', REVISION_PRESETS[0].make());
  await lib.saveSettings({ storageAreaId: areaId, motivation: 'progress' });
  return libraryId;
}

/** Wohin ein neues Wydarzenie veröffentlicht: der nächste jawne Bereich darüber, den ich führe — sonst es selbst. */
export function publishAreaFor(areas: readonly AreaRow[], parentAreaId: string | null, areaId: string): string {
  if (parentAreaId === null || parentAreaId === '') return areaId;
  const found = defaultPublishArea(areas, parentAreaId);
  const row = areas.find((a) => a.areaId === found);
  return row !== undefined && row.publicLevel !== 'none' && row.myLevel === 'admin' ? found : areaId;
}

/** Welche meiner Rollen im Bereich schreibt (prowadzi zuerst). */
export async function myWriter(ring: Ring, areaId: string): Promise<string> {
  const { members } = await loadMembers(areaId);
  const mine = members.filter((m) => ring.has(m.roleId));
  const writer = mine.find((m) => m.capabilities.includes('admin')) ?? mine.find((m) => m.capabilities.includes('write'));
  if (writer === undefined) throw new WorkspaceError(tApp('areas.page.noWriter'));
  return writer.roleId;
}

/** Der Name einer Rolle unter den Mitgliedern eines Bereichs — ohne ihn steht sie dort namenlos (es geht auch ohne). */
export async function nameRoleIn(ring: Ring, areaId: string, roleId: string, name: string): Promise<void> {
  try {
    const by = await myWriter(ring, areaId);
    await setMemberName(areaId, await areaKeys(ring, areaId, true), roleId, name, by);
  } catch {
    // Ohne Namen — die Rolle steht trotzdem.
  }
}
