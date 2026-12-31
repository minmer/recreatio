/**
 * 2026-11-01 — DIE BAZY DES KURSES (`courseBases.ts`) als Werkzeug: anzeigen, dazunehmen, auf die Hauptseite legen, ablösen — und die
 * Handgriffe dazu. Aus `AreaKindPanel.tsx`; ein Kurs und eine Klasa führen Bazy auf diese Weise.
 */

import { useState } from 'react';

import type { Ring } from '../core/keys';
import { t as tApp } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { loadMe } from '../core/me';
import { learningRoleOf } from '../groups/learningRole';
import { createIntake, loadIntake } from '../forms/intake';
import { type LibraryRow, type OpenLibrary } from '../library/library';
import { storeOf } from '../library/libraryStore';
import { issuerIn } from '../links/linkAccess';
import { readConfig } from '../modules/module';
import { loadPage, saveParts, toDraft } from '../pages/page';
import { createCommonRole } from '../roles/commonRole';
import { partPath, viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { classHref } from '../cogita/classes/classModel';
import { dropFromArea, joinArea } from './area';
import { answersOfBase, baseKey, closesArea, isInside, strayLearning } from './courseBases';
import { createCourseBase, nameRoleIn } from './kindCreate';
import { loadImportKeys, saveImportKeys } from './profile';
import { type NewPart, addToPage, type CourseBase, type Held, type Ctx, nameOf, Tool, readersOf, roleFor, isPublic } from './kindBase';

/**
 * Die Bazy eines Kurses — 2026-11-22 (B8) auch einer Klasse: die Welt, mit der sie lernt (die Lehrerin leitet dort Stunden und gibt
 * Zadania; die Uczniowie lesen den Bereich der Baza).
 */
export function BasesTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const { bases, worlds, otherBases, otherWorlds } = ctx.world;
  const more = otherBases.length + otherWorlds.length > 0;
  const picking = ctx.open === 'base';
  return (
    <>
      <Tool id="base" name={bases.length > 1 ? t('areasKind.course.bases') : t('areasKind.base')} ok={bases.length + worlds.length > 0}
        says={bases.length > 0
          ? t('areasKind.course.basesSays')
          : ctx.world.otherBases.length > 0 ? t('areasKind.course.noBaseOthers')
          : t('areasKind.course.noBase')}>
        {bases.length > 0 && (
          <ul className="wk-kind-bases" data-course-bases={bases.length}>
            {bases.map((b) => <BaseRow key={b.libraryId} ctx={ctx} base={b} />)}
          </ul>
        )}
        {worlds.length > 0 && (
          <ul className="wk-kind-bases" data-course-worlds={worlds.length}>
            {worlds.map((w) => <WorldRow key={w.libraryId} ctx={ctx} world={w} />)}
          </ul>
        )}
        {picking ? <PickBase ctx={ctx} /> : (
          <div className="wk-actions">
            <button type="button" className={bases.length + worlds.length === 0 ? 'wk-btn wk-btn-small' : 'wk-btn wk-btn-line wk-btn-small'} disabled={ctx.busy} data-course-new=""
              onClick={() => void ctx.run(t('areasKind.check.makingBase'), t('areasKind.check.baseReady'), (held) => makeBase(ctx, held))}>
              {bases.length === 0 ? t('areasKind.check.makeBase') : t('areasKind.course.makeNew')}
            </button>
            {more && (
              <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-course-pick="" onClick={() => ctx.setOpen('base')}>
                {bases.length === 0 ? t('areasKind.check.chooseExisting') : t('areasKind.course.addExisting')}
              </button>
            )}
          </div>
        )}
      </Tool>
    </>
  );
}

/** Eine Baza des Kurses — eine Zeile mit ihrem Stand und ihren Handgriffen. */
function BaseRow({ ctx, base }: { ctx: Ctx; base: CourseBase }) {
  const { t } = ctx;
  const name = base.name ?? t('areasKind.base');
  const row = base.row;
  const learners = roleFor(ctx.world.roles, readersOf(ctx.profile.kind));
  const elsewhere = row !== null && !base.own;
  const reads = row === null || base.own || ctx.world.learnersIn.has(row.areaId);
  const open = !reads && row !== null && isPublic(ctx, row.areaId);
  const state = [
    row === null ? t('areasKind.course.noAccess') : null,
    elsewhere ? (reads ? t('areasKind.course.learnersRead') : open ? t('areasKind.course.areaPublic') : t('areasKind.course.learnersDont')) : null,
    ctx.main === null ? null : base.learning.length > 0 ? t('areasKind.course.onMain') : t('areasKind.course.notOnMain')
  ].filter((x): x is string => x !== null);
  const unlink = async () => {
    const remaining = ctx.world.bases.filter((b) => b.libraryId !== base.libraryId && b.row !== null).map((b) => b.row!);
    const wouldClose = row !== null && learners !== null && ctx.world.learnersIn.has(row.areaId) && closesArea(ctx.area.areaId, row, remaining);
    /*
     * 2026-12-23 — Phase 0 (§14.3 A2): die Uczący się aus dem Bereich der Baza nimmt nur, wer DIESEN Bereich führt
     * (admin) — certify lässt hinein, nicht hinaus. Sonst bleibt ihr Lesen, und die Rückfrage sagt es.
     */
    const leadsBase = row !== null && ctx.areas.find((a) => a.areaId.toLowerCase() === row.areaId.toLowerCase())?.myLevel === 'admin';
    const closes = wouldClose && leadsBase;
    const worldsStay = closes && ctx.world.worlds.length > 0;
    const yes = await ask({
      title: t('areasKind.course.unlinkAsk', { name }),
      body: [
        base.parts.length > 0 ? t('areasKind.course.unlinkModules') : null,
        !wouldClose || row === null ? null
          : closes ? t('areasKind.course.unlinkRole', { role: readersOf(ctx.profile.kind).label, name: nameOf(ctx, row.areaId) })
          : t('areasKind.course.unlinkRoleStays', { role: readersOf(ctx.profile.kind).label, name: nameOf(ctx, row.areaId) }),
        worldsStay ? t('areasKind.course.unlinkWorldsStay') : null,
        t('areasKind.course.unlinkStays')
      ].filter((x) => x !== null).join(' '),
      confirm: t('areas.audience.detach')
    });
    if (yes) void ctx.run(t('areasKind.course.unlinking'), t('areasKind.course.unlinked', { name }), (held) => unlinkBase(ctx, held, base, closes));
  };
  return (
    <li className="wk-kind-base" data-course-base={base.libraryId}>
      <p className="wk-kind-base-name"><strong>{t('areasJson.quoted', { name })}</strong>{row !== null && <span className="wk-card-muted"> — {base.own ? t('areasKind.course.inCourse') : t('areasKind.course.inArea', { name: nameOf(ctx, row.areaId) })}</span>}</p>
      {state.length > 0 && <p className="wk-kind-small" data-course-base-state="">{state.join(' · ')}</p>}
      <div className="wk-actions">
        {row !== null && <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('knowledge', row.libraryId, 'wpisy')}>{t('common.open')}</a>}
        {/* 2026-10-27 — wie die Uczący się lernen; 2026-11-01 — die DIESES Kurses (sein Bereich in der Adresse). */}
        {row !== null && <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('learn', row.libraryId, 'postepy', answersOfBase(pageParts(ctx), base.learning, ctx.area.areaId))} data-course-progress="">{t('areasKind.course.progress')}</a>}
        {row !== null && ctx.main !== null && base.learning.length === 0 && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-course-place=""
            onClick={() => void ctx.run(t('areasKind.course.addingRevision'), t('areasKind.course.revisionAdded'), (held) => placeBase(ctx, held, row))}>{t('areasKind.course.addToPage')}</button>
        )}
        {row !== null && !reads && !open && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-course-letin=""
            onClick={() => void ctx.run(t('areasKind.check.lettingLearners'), t('areasKind.course.learnersReadArea', { name: nameOf(ctx, row.areaId) }), async (held) => { await letLearnersIn(ctx, held, [row.areaId]); })}>{t('areasKind.check.letLearners')}</button>
        )}
        {!base.own && <button type="button" className="wk-link-btn" disabled={ctx.busy} data-course-unlink="" onClick={() => void unlink()}>{t('areas.audience.detach')}</button>}
      </div>
    </li>
  );
}

/** 2026-12-30 — a world of Orbis of this class: open it, bring the class up to date when the world lies on other layers now, take it off. */
function WorldRow({ ctx, world }: { ctx: Ctx; world: Ctx['world']['worlds'][number] }) {
  const { t } = ctx;
  const name = world.name ?? tApp('people.things.world');
  const detach = async () => {
    const yes = await ask({ title: t('areasKind.course.unlinkAsk', { name }), body: t('areasKind.course.worldStays'), confirm: t('areas.audience.detach') });
    if (!yes) return;
    void ctx.run(t('areasKind.course.worldUnlinking'), t('areasKind.course.unlinked', { name }), async () => {
      const { detachWorld } = await import('../cogita/classes/classes');
      await detachWorld(ctx.area.areaId, world.libraryId);
    });
  };
  return (
    <li className="wk-kind-base" data-course-world={world.libraryId}>
      <p className="wk-kind-base-name"><strong>{t('areasJson.quoted', { name })}</strong><span className="wk-card-muted"> — {tApp('people.things.world')}{world.row !== null && `, ${t('areasKind.course.inArea', { name: nameOf(ctx, world.row.areaId) })}`}</span></p>
      <div className="wk-actions">
        <a className="wk-btn wk-btn-line wk-btn-small" href={partPath('orbis', world.libraryId)}>{t('common.open')}</a>
        <a className="wk-btn wk-btn-line wk-btn-small" href={classHref({ areaId: ctx.area.areaId, bases: ctx.world.bases.filter((b) => b.keys.length > 0).map((b) => ({ libraryId: b.libraryId, name: '' })), worlds: [world.libraryId] })} data-course-class-page="">{t('orbisVisit.toClass')}</a>
        {world.row !== null && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} data-course-world-again=""
            onClick={() => void ctx.run(t('areasKind.course.worldLinking'), t('areasKind.course.worldUpdated', { name }), (held) => addWorld(ctx, held, world.row!, name))}>{t('areasKind.course.worldAgain')}</button>
        )}
        <button type="button" className="wk-link-btn" disabled={ctx.busy} data-course-world-unlink="" onClick={() => void detach()}>{t('areas.audience.detach')}</button>
      </div>
    </li>
  );
}

/**
 * 2026-10-31 — „WYBIERZ ISTNIEJĄCĄ", 2026-11-01 „DODAJ ISTNIEJĄCĄ": noch eine Baza für den Kurs, wo sie ist. Zur Wahl
 * stehen Bazy aus Bereichen, in die ich hineinlassen darf (oder die die Uczący się schon lesen), nie aus dem privaten;
 * dabei steht, dass die Uczący się den ganzen Bereich lesen werden — mit den anderen Bazy darin. Die Baza selbst
 * ändert sich nicht.
 */
function PickBase({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const course = ctx.area.areaId;
  const read = ctx.world.learnersIn;
  const name = (b: LibraryRow) => ctx.world.baseNames.get(b.libraryId) ?? t('areasKind.base');
  const mayLetIn = (b: LibraryRow) => {
    const area = ctx.areas.find((a) => a.areaId === b.areaId);
    return b.areaId === course || (area !== undefined && area.personal !== true && area.mayCertify);
  };
  const bases = ctx.world.otherBases.filter((b) => read.has(b.areaId) || mayLetIn(b));
  /* 2026-12-30 — the worlds of Orbis stand in the same list; a public one needs no key. That pupils read the group already is not enough: the service asks whoever names a world for the right to let people in. */
  const worlds = ctx.world.otherWorlds.filter((w) => mayLetIn(w) || w.areaPublic === true);
  const choices = [...bases, ...worlds];
  const [picked, setPicked] = useState('');
  const [place, setPlace] = useState(true);
  const chosen = choices.find((b) => b.libraryId === picked) ?? choices[0];
  const world = worlds.find((w) => w === chosen);
  const neighbours = chosen === undefined ? [] : [
    ...ctx.world.otherBases.filter((b) => b.areaId === chosen.areaId && b.libraryId !== chosen.libraryId),
    ...ctx.world.bases.map((b) => b.row).filter((r): r is LibraryRow => r !== null && r.areaId === chosen.areaId)
  ];
  return (
    <form className="wk-kind-form" data-course-pick-form="" onSubmit={(e) => {
      e.preventDefault();
      if (chosen === undefined) return;
      if (world !== undefined) {
        void ctx.run(t('areasKind.course.worldLinking'), t('areasKind.course.linked', { name: world.name }), (held) => addWorld(ctx, held, world, world.name));
        return;
      }
      const pick = { ...chosen, name: name(chosen) };
      void ctx.run(t('areasKind.course.linking'), t('areasKind.course.linked', { name: pick.name }), (held) => addBase(ctx, held, pick, place && ctx.main !== null));
    }}>
      {chosen === undefined ? (
        <p className="wk-kind-small">{t('areasKind.course.noneToAdd')}</p>
      ) : (
        <>
          <label className="wk-field">
            <span>{t(worlds.length > 0 ? 'areasKind.course.existingAny' : 'areasKind.course.existing')}</span>
            <select value={chosen.libraryId} disabled={ctx.busy} onChange={(e) => setPicked(e.target.value)} data-course-pick-select="">
              {bases.map((b) => <option key={b.libraryId} value={b.libraryId}>{t('areasKind.course.baseInArea', { base: name(b), name: nameOf(ctx, b.areaId) })}</option>)}
              {worlds.length > 0 && (
                <optgroup label={t('areasKind.course.worlds')}>
                  {worlds.map((w) => <option key={w.libraryId} value={w.libraryId}>{t('areasKind.course.baseInArea', { base: w.name, name: nameOf(ctx, w.areaId) })}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          {world !== undefined ? <p className="wk-kind-small" data-course-pick-world="">{read.has(world.areaId) && world.areaId !== course ? t('areasKind.course.alreadyRead', { name: nameOf(ctx, world.areaId) }) : t('areasKind.course.worldSays')}</p> : chosen.areaId === course ? (
            <p className="wk-kind-small">{t('areasKind.course.inCourseRead')}</p>
          ) : read.has(chosen.areaId) ? (
            <p className="wk-kind-small">{t('areasKind.course.alreadyRead', { name: nameOf(ctx, chosen.areaId) })}</p>
          ) : (
            <p className="wk-warn" data-course-pick-warn="">
              {neighbours.length > 0
                ? t('areasKind.course.pickWarnNeighbours', { name: nameOf(ctx, chosen.areaId), role: readersOf(ctx.profile.kind).label, count: neighbours.length, bases: neighbours.map((b) => t('areasJson.quoted', { name: name(b) })).join(', ') })
                : t('areasKind.course.pickWarn', { name: nameOf(ctx, chosen.areaId), role: readersOf(ctx.profile.kind).label })}
              {roleFor(ctx.world.roles, readersOf(ctx.profile.kind)) === null && ` ${t('areasKind.course.roleWillBeMade')}`}
            </p>
          )}
          {world === undefined && <p className="wk-kind-small">{t('areasKind.course.settingsStay')}</p>}
          {world === undefined && ctx.main !== null && (
            <label className="wk-check" data-course-pick-place="">
              <input type="checkbox" checked={place} disabled={ctx.busy} onChange={(e) => setPlace(e.target.checked)} />
              <span>{t('areasKind.course.placeToo')}</span>
            </label>
          )}
        </>
      )}
      <div className="wk-actions">
        {chosen !== undefined && <button type="submit" className="wk-btn wk-btn-small" disabled={ctx.busy} data-course-pick-go="">{t(world === undefined ? 'areasKind.course.addThis' : 'areasKind.course.addWorld')}</button>}
        <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => ctx.setOpen(null)}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

/**
 * 2026-10-27 — DIE POWTÓRKA EINER BAZA auf der Seite des Kurses: ihre erste Powtórka (bei einer neuen die tägliche,
 * die `createCourseBase` anlegt). Wer den Link der Uczący się öffnet, lernt dort — mit Konto als er selbst, ohne
 * Konto stellt er sich vor (`cogita/pageLearner.tsx`); seine Antworten gehen in die Przyjęcia des Kurses.
 */
export async function firstRevision(ring: Ring, base: Pick<LibraryRow, 'libraryId' | 'areaId'>, held?: Held): Promise<{ libraryId: string; revisionId: string } | null> {
  held?.step(tApp('areasKind.act.baseRevision'));
  const store = storeOf(ring, base);
  await store.sync();
  const revision = store.all().find((e) => e.kind === 'revision');
  return revision === undefined ? null : { libraryId: base.libraryId, revisionId: revision.id };
}

/** 2026-11-01 — mit dem Bereich für die Antworten (`answers`): auf der Seite des Kurses — der Kurs. */
export const revisionPart = (r: { libraryId: string; revisionId: string }, answers: string): NewPart =>
  ({ kind: 'cogita-revision', config: { title: '', library: r.libraryId, revision: r.revisionId, answers }, box: { colSpan: 6, rowSpan: 4 } });

/**
 * Eine neue Baza im Bereich des Kurses (mit täglicher Powtórka und Przyjęcia) — 2026-11-01: auch neben anderen; ihre
 * Powtórka kommt gleich auf die Hauptseite, die Antworten in den Kurs.
 */
export async function makeBase(ctx: Ctx, held: Held): Promise<string | void> {
  const taken = new Set(ctx.world.bases.map((b) => b.name ?? ''));
  let name = ctx.title;
  for (let n = 2; taken.has(name); n += 1) name = `${ctx.title} ${n}`;
  const libraryId = await createCourseBase(held.ring, held.person, ctx.area.areaId, name, held.step);
  if (ctx.main === null) return;
  const revision = await firstRevision(held.ring, { libraryId, areaId: ctx.area.areaId }, held);
  if (revision === null) return;
  held.step(ctx.t('areasKind.act.revisionOnMain'));
  await addToPage(ctx.main, [revisionPart(revision, ctx.area.areaId)]);
  return ctx.t('areasKind.act.revisionPlaced');
}

/**
 * Die Uczący się lesen weitere Bereiche (die von Bazy): gibt es ihre Rolle noch nicht, entsteht sie gleich für den Kurs
 * und diese Bereiche; sonst tritt sie ihnen bei (lesen). Der neue Bund, falls einer entstand.
 */
async function letLearnersIn(ctx: Ctx, held: Held, areas: readonly string[]): Promise<Ring> {
  const course = ctx.area.areaId;
  const def = readersOf(ctx.profile.kind);
  const name = ctx.t('areasKind.act.roleName', { role: def.label, name: ctx.title });
  const learners = roleFor(ctx.world.roles, def);
  if (learners === null) {
    held.step(ctx.t('areasKind.act.learnersRole'));
    const made = await createCommonRole(held.ring, held.person, { name, areas: [course, ...areas].map((areaId) => ({ areaId, capability: 'read' as const })) }, held.step);
    for (const there of [course, ...areas]) await nameRoleIn(made.ring, there, made.roleId, name);
    await saveImportKeys(course, [{ kind: 'role', key: def.key, refId: made.roleId, refText: def.label }]).catch(() => undefined);
    return made.ring;
  }
  for (const there of areas) {
    held.step(ctx.t('areasKind.act.learnersAccess', { name: nameOf(ctx, there) }));
    const issuer = await issuerIn(held.ring, there);
    if (issuer === null) throw new WorkspaceError(ctx.t('areasKind.act.cantLetIn', { name: nameOf(ctx, there) }));
    await joinArea(held.ring, there, { id: learners.roleId, kind: 'group', wrapPublicKey: learners.wrapPublicKey }, issuer, 'read');
    await nameRoleIn(held.ring, there, learners.roleId, learners.name ?? name);
  }
  return held.ring;
}

/** Die Bereiche dieser Bazy für die Uczący się öffnen (ein Handgriff aus „Do zrobienia"). */
export async function letLearnersIntoAll(ctx: Ctx, held: Held, bases: readonly CourseBase[]): Promise<void> {
  await letLearnersIn(ctx, held, [...new Set(bases.map((b) => b.row?.areaId).filter((a): a is string => a !== undefined))]);
}

/** Die Przyjęcia des Kurses — ohne sie läse niemand die Antworten, die in den Kurs gehen. */
async function ensureIntake(ctx: Ctx, held: Held, ring: Ring): Promise<void> {
  if (await loadIntake(ctx.area.areaId).then(() => true, () => false)) return;
  held.step(ctx.t('areasKind.stage.intake'));
  await createIntake(ring, ctx.area.areaId, held.person.id);
}

/**
 * 2026-10-31 „WYBIERZ ISTNIEJĄCĄ", 2026-11-01 „DODAJ ISTNIEJĄCĄ" — NOCH EINE BAZA FÜR DEN KURS, wo sie ist:
 *   1. die Rolle der Uczący się liest ihren Bereich (gibt es die Rolle noch nicht, entsteht sie für beide);
 *   2. der Kurs merkt sie sich (Art `library`, 0135) — auch ohne Baustein auf der Seite;
 *   3. auf Wunsch kommt ihre erste Powtórka auf die Hauptseite, die Antworten in den Kurs (`answers`).
 * Die Baza selbst ändert sich nicht (früher stellte der Kurs ihre Ustawienia um — dann gehörten die Antworten aller
 * Kurse dem ersten); sie kann weiter anderen Kursen und Seiten dienen.
 */
async function addBase(ctx: Ctx, held: Held, base: OpenLibrary, place: boolean): Promise<string | void> {
  const course = ctx.area.areaId;
  const notes: string[] = [];
  /*
    2026-12-25 — eine Gruppe aus einem Bauplan, in der eine Position lernt (eine Klasse aus „Neue Gruppe"): die Baza hängt
    wie bei Cogitas „Neue Klasse" (`attachBase`): die Lernenden und die Führenden lesen sie, die Annahme gehört der
    führenden Rolle, und es gibt EINEN Code. Ein Kurs oder eine Klasse von vorher geht den alten Weg darunter.
  */
  if ((await learningRoleOf(course).catch(() => null)) !== null) {
    const me = await loadMe(ctx.who);
    if (me === null) throw new WorkspaceError(ctx.t('common.failed'));
    const { attachBase } = await import('../cogita/classes/classes');
    await attachBase(me, { libraryId: base.libraryId, areaId: base.areaId, name: ctx.world.baseNames.get(base.libraryId) ?? '' }, course,
      (stage) => held.step(ctx.t(`cogitaClass.tab.attachStage.${stage}`)));
    ctx.setOpen(null);
    return undefined;
  }
  const reads = base.areaId === course || ctx.world.learnersIn.has(base.areaId);
  const ring = reads ? held.ring : await letLearnersIn(ctx, held, [base.areaId]);
  /* 2026-12-25 (Auftrag, Paket 1) — ohne den Namen der Baza: der Dienst liest diese Spalte; die Listen öffnen ihn selbst. */
  await saveImportKeys(course, [{ kind: 'library', key: baseKey(base.libraryId), refId: base.libraryId, refText: null }])
    .catch(() => notes.push(ctx.t('areasKind.act.baseNotRemembered')));
  await ensureIntake(ctx, held, ring);
  if (place && ctx.main !== null) {
    const revision = await firstRevision(ring, base, held);
    if (revision === null) notes.push(ctx.t('areasKind.act.noRevisionYet'));
    else {
      held.step(ctx.t('areasKind.act.revisionOnMain'));
      await addToPage(ctx.main, [revisionPart(revision, course)]);
      notes.push(ctx.t('areasKind.act.revisionPlacedCourse'));
    }
  }
  ctx.setOpen(null);
  return notes.join(' ') || undefined;
}

/**
 * 2026-12-30 — A WORLD OF ORBIS FOR THE CLASS: with a role that learns the way of the classes (`attachWorld`: with the one code); a course or class from
 * before gives its role the key of the groups of the layers (`openWorldsFor`) and remembers them. No answers go to the group: what is learned in Orbis belongs to the learner.
 */
async function addWorld(ctx: Ctx, held: Held, world: LibraryRow, name: string): Promise<void> {
  const course = ctx.area.areaId;
  const { attachWorld, closedAreas, forgetClasses, layersOfWorld, openWorldsFor, rememberLayers } = await import('../cogita/classes/classes');
  if ((await learningRoleOf(course).catch(() => null)) !== null) {
    const me = await loadMe(ctx.who);
    if (me === null) throw new WorkspaceError(ctx.t('common.failed'));
    await attachWorld(me, { libraryId: world.libraryId, name }, course, (stage) => held.step(ctx.t(`cogitaClass.tab.attachStage.${stage}`)));
  } else {
    const layers = await layersOfWorld(held.ring, world.libraryId);
    const def = readersOf(ctx.profile.kind), closed = closedAreas(layers, course).filter((there) => !isPublic(ctx, there));
    let ring = held.ring, role = roleFor(ctx.world.roles, def)?.roleId ?? null;
    if (role === null) {
      ring = await letLearnersIn(ctx, held, []);
      role = (await loadImportKeys(course)).keys.find((k) => k.kind === 'role' && k.key === def.key)?.refId ?? null;
      if (role === null) throw new WorkspaceError(ctx.t('common.failed'));
    }
    await openWorldsFor(ring, course, [role], closed);
    await rememberLayers(course, world.libraryId, layers);
    forgetClasses();
  }
  ctx.setOpen(null);
}

/** Die erste Powtórka einer Baza auf die Hauptseite — die Antworten in den Kurs. */
async function placeBase(ctx: Ctx, held: Held, base: LibraryRow): Promise<void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  const revision = await firstRevision(held.ring, base, held);
  if (revision === null) throw new WorkspaceError(ctx.t('areasKind.act.baseNoRevision'));
  await ensureIntake(ctx, held, held.ring);
  await addToPage(ctx.main, [revisionPart(revision, ctx.area.areaId)]);
}

/** Jede Baza des Kurses ohne Lernbaustein auf der Hauptseite bekommt ihre erste Powtórka dort (die ohne Powtórka nicht). */
export async function placeAll(ctx: Ctx, held: Held): Promise<string | void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  const parts: NewPart[] = [];
  const without: string[] = [];
  for (const base of ctx.world.bases) {
    if (base.row === null || base.learning.length > 0) continue;
    const revision = await firstRevision(held.ring, base.row, held);
    if (revision === null) without.push(ctx.t('areasJson.quoted', { name: base.name ?? ctx.t('areasKind.base') }));
    else parts.push(revisionPart(revision, ctx.area.areaId));
  }
  if (parts.length === 0) throw new WorkspaceError(ctx.t('areasKind.act.withoutRevision', { names: without.join(', ') }));
  await ensureIntake(ctx, held, held.ring);
  await addToPage(ctx.main, parts);
  return without.length === 0 ? undefined : ctx.t('areasKind.act.notAdded', { names: without.join(', ') });
}

/** Die Bausteine der Hauptseite, wie die Regeln sie lesen (`courseBases.ts`). */
export const pageParts = (ctx: Ctx) => (ctx.world.page?.parts ?? []).map((p) => ({ id: p.id, kind: p.kind, config: readConfig(p.config) }));

/** Liegt ein Bereich im Kurs (ein Bereich seiner Prowadzący darin)? Nach dem, was die Bereiche, die ich sehe, sagen. */
export const insideCourse = (ctx: Ctx, areaId: string): boolean =>
  isInside(areaId, ctx.area.areaId, (id) => ctx.areas.find((a) => a.areaId.toLowerCase() === id.toLowerCase())?.parentAreaId ?? null);

/**
 * Jeder Lernbaustein der Hauptseite, dessen Antworten nicht in den Kurs gehen (`strayLearning`), schickt sie jetzt
 * dorthin (`answers`) — einer, der in einen Bereich IM Kurs schickt, bleibt; der Baustein bleibt, wo er steht.
 */
export async function routeAnswers(ctx: Ctx): Promise<void> {
  if (ctx.main === null) return;
  const course = ctx.area.areaId;
  const page = await loadPage(ctx.main);
  if (page.locked === true) throw new WorkspaceError(tApp('areasKind.pageSealed'));
  const drafts = page.parts.map(toDraft);
  const stray = new Set(strayLearning(drafts.map((p) => ({ id: p.id, kind: p.kind, config: p.config as Record<string, string> })), course, (id) => insideCourse(ctx, id)).map((p) => p.id));
  await saveParts(ctx.main, drafts.map((part) => (stray.has(part.id) ? { ...part, config: { ...part.config, answers: course } } : part)));
}

/**
 * 2026-10-31, 2026-11-01 — „ODŁĄCZ": eine Baza aus einem anderen Bereich gehört nicht mehr zum Kurs. Der Kurs vergisst
 * sie, ihre Bausteine verlassen die Hauptseite, und — liegt dort keine andere Baza des Kurses mehr (`closes`) — lesen die
 * Uczący się ihren Bereich nicht mehr. Die Baza selbst bleibt, auch in anderen Kursen.
 *
 * 2026-12-30 — a world of Orbis of this class may lie, or stand on a layer, in the same group: closing takes the role's key as well, so the role gets it
 * back for these worlds, and only the rest closes. Can they not be read here now, nothing is closed.
 */
async function unlinkBase(ctx: Ctx, held: Held, base: CourseBase, closes: boolean): Promise<string | void> {
  const notes: string[] = [];
  let worldsThere = false;
  if (closes && base.row !== null) {
    const { closedAreas, layersOfWorld } = await import('../cogita/classes/classes');
    for (const one of ctx.world.worlds) worldsThere ||= closedAreas(await layersOfWorld(held.ring, one.libraryId), ctx.area.areaId).includes(base.row.areaId.toLowerCase());
  }
  if (base.keys.length > 0) {
    await saveImportKeys(ctx.area.areaId, base.keys.map((key) => ({ kind: 'library' as const, key, remove: true }))).catch(() => undefined);
  }
  if (ctx.main !== null && base.parts.length > 0) {
    held.step(ctx.t('areasKind.act.mainPage'));
    const page = await loadPage(ctx.main);
    if (page.locked === true) throw new WorkspaceError(tApp('areasKind.pageSealed'));
    const gone = new Set(base.parts);
    await saveParts(ctx.main, page.parts.map(toDraft).filter((part) => !gone.has(part.id)));
  }
  const learners = roleFor(ctx.world.roles, readersOf(ctx.profile.kind));
  if (closes && learners !== null && base.row !== null) {
    held.step(ctx.t('areasKind.act.closingFor', { name: nameOf(ctx, base.row.areaId) }));
    const r = await dropFromArea(base.row.areaId, learners.roleId);
    if (r.note !== '') notes.push(r.note);
    if (worldsThere) await (await import('../cogita/classes/classes')).openWorldsFor(held.ring, ctx.area.areaId, [learners.roleId], [base.row.areaId]);
  }
  return notes.join(' ') || undefined;
}
