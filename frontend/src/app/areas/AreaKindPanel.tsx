/**
 * 0133 — DER REITER DER ART eines Bereichs: Wydarzenie, Grupa, Parafia, Kurs.
 *
 * Oben, was jeder Leser sieht (Wizytówka, Termin, Wege). Darunter, für wer
 * den Bereich führt: was noch fehlt — mit dem Handgriff, der es behebt —, die
 * Wizytówka, wohin veröffentlicht wird, die Werkzeuge der Art, die fremden
 * Listen und der JSON für eine KI.
 *
 * Nichts ist eigens gebaut: jedes Werkzeug ruft, was es schon gibt (Seite,
 * Formular, Termin, Rozmowa, Rolle, Link) und hängt es ans Profil. Die
 * Anfänge (`Starters.tsx`) nehmen dieselben Stücke (`kindCreate.ts`).
 *
 * Veröffentlicht wird je Stück: Wizytówka, Haupttermin und Fragen stehen,
 * wo sie gezeigt werden; Antworten, Menschen und Rozmowy bleiben im Bereich.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { areaKeys, loadAreaNames, openNames, startAreaChat, type ChatRow, type SealedName } from '../chat/chat';
import { loadProgram, openProgram, type ProgramNode } from '../calendar/program';
import { newId } from '../core/ids';
import type { Ring } from '../core/keys';
import { rich, t as tApp, useT } from '../core/i18n';
import { forgetKeys, keysFor } from '../core/ringOf';
import { WorkspaceError, type Who } from '../core/session';
import { Listings } from '../events/AreaEventSettings';
import { eventImageUrl, loadEvent, whenText, type EventCard } from '../events/events';
import { moveQuestions } from '../forms/questionsArea';
import { libraryKindOf, loadLibraries, openLibraries, orbisRows, type LibraryRow, type OpenLibrary } from '../library/library';
import { worldsIn } from '../cogita/classes/classModel';
import { ShareButton } from '../links/Share';
import { createModule, questionsAreaOf, readConfig, updateModule, type ModuleRow } from '../modules/module';
import { loadPage, type PageContent } from '../pages/page';
import { isImageType, loadPageImages, type PageImageRow } from '../pages/pageImages';
import { PickPage } from '../pages/PickPage';
import { setMemberRoles } from '../roles/memberRole';
import { selfOf } from '../roles/roles';
import { formPath, pagePath, pageSteps, viewPath } from '../routes';
import { ask, toast } from '../ui/dialogs';
import { FadeImg } from '../ui/fadeImage';
import { later } from '../ui/later';
import { Loading } from '../ui/Loading';
import { loadDesk, type PageCard } from '../workspace/desk';
import { chatsNow, invalidate, modulesNow, refreshDesk } from '../workspace/viewData';
import { createArea, joinArea, loadMembers, type AreaRow, type Member } from './area';
import { courseBaseRefs, strayLearning } from './courseBases';
import { partOf } from '../pages/parts/registry';
import { linkAudienceForm } from './audience';
import { setPageController } from './controllers';
import {
  defaultPublishArea, kindLabel, loadImportKeys, openCard, PROFILE_KINDS, removeProfile, saveImportKeys, saveProfile, type CardText, type ImportKey, type Profile,
  type ProfileKind, type ProfileState
} from './profile';
import {
  failure, type NewPart, addToPage, type RoleSeen, type World, type RoleDef, type Held, type Act, type Ctx, nameOf, Tool, ORGANISERS,
  HELPERS, PARTICIPANTS, MEMBERS, LEADERS, LEARNERS, readersOf, holdsBases, roleFor, isPublic
} from './kindBase';
import { TermTool } from './KindTerm';
import { WherePick, CardEditor, PublishSection } from './KindCard';
import { BasesTool, firstRevision, revisionPart, makeBase, letLearnersIntoAll, placeAll, pageParts, insideCourse, routeAnswers } from './KindBases';
import { AfterTool, ArchiveTool } from './KindAfter';
import { cardPart, createAreaRole, createSignupForm, createSubpage, formPart, myWriter, slugOf } from './kindCreate';
import './kinds.css';

/* Der JSON für eine KI (Fork J) — erst geladen, wenn der Reiter offen ist. */
const AreaJsonPanel = later(() => import('./AreaJsonPanel').then((m) => m.AreaJsonPanel));

/* 0134 — die Werkzeuge einer Szkoła und einer Klasa (eigene Dateien, erst geladen, wenn gezeigt). */
const SchoolTools = later(() => import('./SchoolTools').then((m) => m.SchoolTools));
const ClassTools = later(() => import('./ClassTools').then((m) => m.ClassTools));

/* == Was der Reiter lädt ========================================================= */

function quiet<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch(() => fallback);
}

const levelOf = (caps: readonly string[]): RoleSeen['level'] =>
  caps.includes('admin') ? 'admin' : caps.includes('write') ? 'write' : 'read';

async function loadWorld(who: Who, areaId: string, profile: Profile, held: Ring | null): Promise<World> {
  /* Der frische Bund: eben angelegte Rollen sind darin, der der Ansicht kennt sie noch nicht. */
  const ring = (await keysFor(who).then((k) => k.ring, () => null)) ?? held;
  const main = profile.main?.path ?? null;
  const after = profile.after?.path ?? null;
  const imagesOf = (path: string | null): Promise<readonly PageImageRow[]> => path === null ? Promise.resolve([])
    : quiet<readonly PageImageRow[]>(loadPageImages(path).then((r) => r.images.filter((one) => isImageType(one.contentType))), []);

  const [card, modules, chats, page, mainImages, afterImages, program, publicCard, pages, members, sealedNames, libraries, keys] = await Promise.all([
    profile.card === null ? Promise.resolve(null) : quiet<CardText | null>(openCard(profile.card, areaId, ring), null),
    quiet<readonly ModuleRow[]>(modulesNow(), []),
    quiet<readonly ChatRow[]>(chatsNow(), []),
    main === null ? Promise.resolve(null) : quiet<PageContent | null>(loadPage(main), null),
    imagesOf(main),
    imagesOf(after),
    profile.itemId === null ? Promise.resolve(null)
      : quiet<{ node: ProgramNode | null; calendarId: string } | null>(
        loadProgram(profile.itemId).then(async (p) => ({ node: await openProgram(p.items, ring), calendarId: p.calendarId })), null),
    profile.kind === 'event' ? quiet<EventCard | null>(loadEvent(areaId).then((r) => r.event), null) : Promise.resolve(null),
    quiet<readonly PageCard[]>(loadDesk().then((d) => d.pages.filter((p) => p.aliasOf === null)), []),
    quiet<readonly Member[]>(loadMembers(areaId).then((r) => r.members), []),
    quiet<readonly SealedName[]>(loadAreaNames(areaId).then((r) => r.names), []),
    holdsBases(profile.kind) ? quiet<readonly LibraryRow[]>(loadLibraries().then((r) => r.libraries), []) : Promise.resolve([] as readonly LibraryRow[]),
    quiet<readonly ImportKey[]>(loadImportKeys(areaId).then((r) => r.keys), [])
  ]);
  const keyOf = new Map(keys.filter((k) => k.kind === 'role' && k.refId !== null).map((k) => [k.refId!.toLowerCase(), k.key] as const));

  let names = new Map<string, string>();
  if (ring !== null && sealedNames.length > 0) {
    try { names = await openNames(await areaKeys(ring, areaId), areaId, sealedNames); } catch { /* ohne Namen */ }
  }
  const roles: RoleSeen[] = [];
  for (const m of members) {
    if (m.kind !== 'group') continue;
    const mine = ring !== null && ring.has(m.roleId);
    const name = names.get(m.roleId) ?? (mine && ring !== null ? await ring.name(m.roleId).catch(() => null) : null);
    roles.push({ roleId: m.roleId, key: keyOf.get(m.roleId.toLowerCase()) ?? null, name, level: levelOf(m.capabilities), mine, wrapPublicKey: m.wrapPublicKey });
  }

  /*
   * 2026-11-01 — DIE BAZY DES KURSES (`courseBases.ts`): beliebig viele, jede bleibt, wo sie ist; die Uczący się lesen
   * ihre Bereiche (die Rolle tritt ihnen bei — welche, sagt `learnersIn`). Vorher galt EINE Baza, geraten aus den
   * Bereichen der Rolle (dann zählte jede Nachbarin im selben Bereich mit) und ihre Ustawienia wurden umgestellt.
   */
  const knowledge = libraries.filter((l) => libraryKindOf(l) === 'knowledge');
  const refs = !holdsBases(profile.kind) ? [] : courseBaseRefs({
    areaId, knowledge, keys,
    parts: (page?.parts ?? []).map((p) => ({ id: p.id, kind: p.kind, config: readConfig(p.config) })),
    knowledgeFields: (kind) => partOf(kind)?.fields.filter((f) => f.kind === 'knowledge').map((f) => f.key) ?? []
  });
  const rowOf = (id: string) => knowledge.find((l) => l.libraryId.toLowerCase() === id.toLowerCase()) ?? null;
  const learners = holdsBases(profile.kind) ? roleFor(roles, readersOf(profile.kind)) : null;
  const elsewhere = [...new Set(refs.map((b) => rowOf(b.libraryId)?.areaId ?? areaId).filter((there) => there !== areaId))];
  const read = learners === null ? [] : await Promise.all(elsewhere.map((there) => quiet<string | null>(loadMembers(there)
    .then((r) => (r.members.some((m) => m.roleId.toLowerCase() === learners.roleId.toLowerCase()) ? there : null)), null)));
  const learnersIn = new Set(read.filter((x): x is string => x !== null));
  const rows = refs.map((b) => rowOf(b.libraryId)).filter((r): r is LibraryRow => r !== null);
  const others = holdsBases(profile.kind) ? knowledge.filter((l) => !refs.some((b) => b.libraryId.toLowerCase() === l.libraryId.toLowerCase())) : [];
  const named = ring === null || !holdsBases(profile.kind) ? [] : await openLibraries(ring, [...rows, ...others]).catch(() => [] as OpenLibrary[]);
  const baseNames = new Map(named.map((l) => [l.libraryId, l.name]));
  /* 2026-12-30 — the worlds of Orbis, attached and to attach: the list was read above. */
  const attached = holdsBases(profile.kind) ? worldsIn(keys) : [];
  const orbis = ring === null || !holdsBases(profile.kind) ? [] : await openLibraries(ring, orbisRows()).catch(() => [] as OpenLibrary[]);
  const isOf = (libraryId: string) => orbis.find((l) => l.libraryId.toLowerCase() === libraryId) ?? null;

  return {
    card,
    forms: modules.filter((m) => m.kind === 'form' && m.areaId === areaId),
    chats: chats.filter((c) => c.areaId === areaId),
    page,
    images: [...mainImages, ...afterImages.filter((a) => !mainImages.some((b) => b.id === a.id))],
    program: program?.node ?? null,
    calendarId: program?.calendarId ?? null,
    publicCard,
    pages,
    roles,
    bases: refs.map((b) => {
      const row = rowOf(b.libraryId);
      return { ...b, row, name: row === null ? null : baseNames.get(row.libraryId) ?? null };
    }),
    otherBases: named.filter((l) => others.some((o) => o.libraryId === l.libraryId)),
    worlds: attached.map((libraryId) => ({ libraryId, row: isOf(libraryId), name: isOf(libraryId)?.name ?? null })),
    otherWorlds: orbis.filter((l) => !attached.includes(l.libraryId.toLowerCase())),
    baseNames,
    learnersIn
  };
}

/* == Der Reiter ================================================================== */

export function AreaKindPanel({ who, area, areas, ring, state, profile, onChanged, withJson = true }: {
  who: Who;
  area: AreaRow;
  areas: readonly AreaRow[];
  ring: Ring | null;
  state: ProfileState;
  profile: Profile;
  onChanged: () => void;
  /** Den JSON des Bereichs zeigen — nicht, wenn ihn die Seite schon darunter hält (`AreaPage`). */
  withJson?: boolean;
}) {
  const t = useT();
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    void loadWorld(who, area.areaId, profile, ring).then(
      (found) => { if (alive) setWorld(found); },
      () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [who, area.areaId, profile, ring]);

  const run = useCallback(async (what: string, done: string, act: Act) => {
    setBusy(what);
    setNote(null);
    try {
      const keys = await keysFor(who);
      const person = selfOf(keys.graph);
      if (keys.ring === null || person === null) throw new WorkspaceError(t('areasKind.passwordFirst'));
      const said = await act({ ring: keys.ring, person, step: setBusy });
      toast(done, { kind: 'ok' });
      if (typeof said === 'string' && said !== '') setNote(said);
    } catch (e) {
      toast(failure(e, t('areasKind.partlyFailed')), { kind: 'error' });
    } finally {
      /* Auch nach einem Fehler: ein Teil kann schon stehen. */
      forgetKeys();
      invalidate();
      refreshDesk();
      setBusy(null);
      onChanged();
    }
  }, [who, onChanged, t]);

  if (world === null) return failed ? <p className="wk-error">{t('areasKind.loadFailed')}</p> : <Loading lines={3} />;

  const main = profile.main?.path ?? null;
  const signup = (main === null ? undefined : world.forms.find((f) => f.extendsId === null && f.pages.includes(main)))
    ?? world.forms.find((f) => f.extendsId === null) ?? null;

  const ctx: Ctx = {
    who, area, areas, state, profile, world, busy: busy !== null, run,
    title: (world.card?.title ?? '').trim() || area.name,
    publishTo: profile.publishAreaId ?? area.areaId,
    main, signup, open, setOpen,
    t
  };

  const daily = profile.kind === 'school' || profile.kind === 'class';
  const tools = (
    <section className="wk-kind-sec" aria-labelledby="kind-tools-h">
      <h2 className="wk-h2" id="kind-tools-h">{t(`areasKind.toolsTitle.${profile.kind}`)}</h2>
      <ul className="wk-kind-tools">
        {profile.kind === 'event' && <EventTools ctx={ctx} />}
        {profile.kind === 'group' && <GroupTools ctx={ctx} />}
        {profile.kind === 'organisation' && <OrganisationTools ctx={ctx} />}
        {profile.kind === 'course' && <CourseTools ctx={ctx} />}
        {profile.kind === 'school' && <SchoolTools ctx={ctx} />}
        {profile.kind === 'class' && <ClassTools ctx={ctx} />}
      </ul>
    </section>
  );

  return (
    <div className="wk-kind" data-kind={profile.kind}>
      <Summary ctx={ctx} />

      {state.admin ? (
        <>
          {ring === null && <p className="wk-warn">{t('areasKind.keysClosed')}</p>}
          {busy !== null && <p className="wk-working" role="status">{busy}</p>}
          {note !== null && (
            <p className="wk-note" role="status">
              {note} <button type="button" className="wk-link-btn" onClick={() => setNote(null)}>{t('common.close')}</button>
            </p>
          )}

          <Readiness ctx={ctx} />

          {/* 0134 — in einer Szkoła und einer Klasa zuerst die Arbeit (Programme, Dziennik); eine Klasa veröffentlicht nichts. */}
          {daily && tools}

          <section className="wk-kind-sec" aria-labelledby="kind-card-h">
            <h2 className="wk-h2" id="kind-card-h">{t('areasJson.plan.card')}</h2>
            <CardEditor key={`${profile.card?.sealed ?? ''}|${profile.imageId ?? ''}|${profile.category ?? ''}|${world.card?.title ?? ''}`} ctx={ctx} />
          </section>

          {profile.kind !== 'class' && <PublishSection ctx={ctx} />}

          {!daily && tools}

          {profile.kind !== 'organisation' && profile.kind !== 'class' && (
            <section className="wk-kind-sec">
              <Listings areaId={area.areaId} editable />
            </section>
          )}
        </>
      ) : (
        <p className="wk-note">{t('areasKind.leaderChanges')}</p>
      )}

      {/* Importieren legt an und ändert — das tut, wer den Bereich führt. */}
      {state.admin && withJson && (
        <section className="wk-kind-sec" aria-labelledby="kind-json-h">
          <h2 className="wk-h2" id="kind-json-h">{t('areas.page.jsonTitle')}</h2>
          <AreaJsonPanel area={area} ring={ring} who={who} onImported={onChanged} />
        </section>
      )}
    </div>
  );
}

/* Die Überschrift der Werkzeuge je Art: `areasKind.toolsTitle.<art>`. */

/* == Für jeden Leser: die Karte ================================================== */

function Summary({ ctx }: { ctx: Ctx }) {
  const { profile, world, area, state, t } = ctx;
  const card = world.card;
  const item = profile.item;
  const when = item === null || item.startsAt === null ? null
    : whenText({ id: profile.itemId ?? '', startsAt: item.startsAt, endsAt: item.endsAt, allDay: item.allDay, status: null, fields: [] });
  const place = world.program?.location ?? null;
  const talk = world.chats.find((c) => c.kind === 'area') ?? null;
  const channel = world.chats.find((c) => c.kind === 'channel') ?? null;
  const after = profile.after?.path ?? null;

  return (
    <section className={`wk-kind-summary${profile.imageId !== null ? ' has-image' : ''}`} aria-labelledby="kind-title">
      {profile.imageId !== null && (
        <figure className="wk-kind-cover">
          <FadeImg src={eventImageUrl(profile.imageId)} alt="" loading="lazy" decoding="async" />
        </figure>
      )}
      <div className="wk-kind-summary-body">
        <p className="wk-kind-tags">
          <span className="wk-tag">{kindLabel(profile.kind)}</span>
          {profile.category !== null && profile.category !== '' && <span className="wk-tag">{profile.category}</span>}
          {profile.archivedAt !== null ? (<span className="wk-tag">{t('areasKind.summary.ended')}</span>) : profile.ended ? (<span className="wk-tag">{t('areasKind.summary.past')}</span>) : null}
          {state.openForms.length > 0 && <span className="wk-tag wk-tag-open">{t('areasKind.summary.open')}</span>}
        </p>
        <h2 className="wk-kind-title" id="kind-title">{(card?.title ?? '').trim() || area.name}</h2>
        {card !== null && card.lead.trim() !== '' && <p className="wk-kind-lead">{card.lead}</p>}
        {profile.card !== null && card === null && (
          <p className="wk-card-muted">{t('areasKind.summary.cardUnread')}</p>
        )}
        {(when !== null || place !== null) && <p className="wk-kind-when">{[when, place].filter((x) => x !== null).join(' · ')}</p>}
        {(ctx.main !== null || after !== null || talk !== null || channel !== null) && (
          <p className="wk-kind-links">
            {ctx.main !== null && <a className="wk-link" href={pagePath(ctx.main)}>{t('areasKind.summary.main')}</a>}
            {after !== null && <a className="wk-link" href={pagePath(after)}>{profile.ended ? t('areasKind.summary.after') : t('areasKind.summary.afterHidden')}</a>}
            {talk !== null && <a className="wk-link" href={viewPath('chat', talk.chatId)}>{t('areas.page.chatLink')}</a>}
            {channel !== null && <a className="wk-link" href={viewPath('chat', channel.chatId)}>{t('areas.page.channelLink')}</a>}
          </p>
        )}
      </div>
    </section>
  );
}

/* == Was noch fehlt ============================================================== */

interface Check {
  readonly key: string;
  readonly ok: boolean | null;
  readonly text: ReactNode;
  readonly fix?: ReactNode;
}

/** Ein Knopf, der einen Handgriff tut. */
export function Fix({ ctx, label, what, done, act }: { ctx: Ctx; label: string; what: string; done: string; act: Act }) {
  return (
    <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} onClick={() => void ctx.run(what, done, act)}>
      {label}
    </button>
  );
}

/** Ein Knopf, der ein Werkzeug weiter unten öffnet. */
function Go({ ctx, label, to }: { ctx: Ctx; label: string; to: string }) {
  return (
    <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} onClick={() => {
      ctx.setOpen(to);
      window.requestAnimationFrame(() => document.getElementById(`kind-${to}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    }}>
      {label}
    </button>
  );
}

function checksOf(ctx: Ctx): Check[] {
  const { state, profile, world, area, t } = ctx;
  const c = state.controller;
  const settings = viewPath('areas', area.areaId, 'ustawienia');
  const out: Check[] = [];

  out.push({
    key: 'controller', ok: c !== null,
    text: c !== null ? t('areasKind.check.controller', { name: c.name })
      : profile.kind === 'group' ? t('areasKind.check.noControllerGroup')
      /* 2026-10-27 — eine öffentliche Seite braucht ihn (0129): ohne ihn keine Seite des Kurses, auf die der Link führt. */
      : profile.kind === 'course' ? t('areasKind.check.noControllerCourse')
      : t('areasKind.check.noController'),
    fix: <a className="wk-btn wk-btn-line wk-btn-small" href={settings}>{t('areasKind.check.setIt')}</a>
  });

  if (profile.kind === 'event') {
    out.push(cardCheck(ctx), publishCheck(ctx), mainCheck(ctx));
    const responsible = world.page?.responsible;
    if (ctx.main !== null && c !== null && responsible !== undefined) {
      const main = ctx.main;
      out.push({
        key: 'page-controller',
        ok: responsible !== null && (responsible.areaId === area.areaId || responsible.controller?.id === c.id),
        text: responsible !== null && (responsible.areaId === area.areaId || responsible.controller?.id === c.id)
          ? t('areasKind.check.pageController')
          : t('areasKind.check.pageOtherController'),
        fix: <Fix ctx={ctx} label={t('areasKind.check.assignPage')} what={t('areasKind.check.assigning')} done={t('areasKind.check.pageAssigned')}
          act={async () => { await setPageController(main, area.areaId); }} />
      });
    }
    out.push(termCheck(ctx));
    const vis = profile.item?.visibilityAreaId ?? null;
    if (profile.itemId !== null && vis !== null && !isPublic(ctx, vis)) {
      out.push({
        key: 'term-public', ok: false,
        text: t('areasKind.check.termMembers', { name: nameOf(ctx, vis) }),
        fix: <Go ctx={ctx} label={t('areasKind.check.changeWhere')} to="term" />
      });
    }
    out.push(signupCheck(ctx));
    out.push({
      key: 'public-card', ok: world.publicCard !== null,
      text: world.publicCard !== null ? t('areasKind.check.cardPublic')
        : t('areasKind.check.cardHidden')
    });
  }

  if (profile.kind === 'group') {
    const talk = world.chats.find((x) => x.kind === 'area') ?? null;
    out.push({
      key: 'chat', ok: talk !== null,
      text: talk !== null ? t('areasKind.check.groupChat') : t('areasKind.check.groupNoChat'),
      fix: <Fix ctx={ctx} label={t('areasKind.check.makeChat')} what={t('areas.page.creatingChat')} done={t('areasKind.check.groupChatReady')} act={(held) => makeChat(ctx, held, false)} />
    });
    const members = roleFor(world.roles, MEMBERS);
    out.push({
      key: 'members', ok: members !== null,
      text: members !== null ? t('areasKind.check.members') : t('areasKind.check.noMembers'),
      fix: <Fix ctx={ctx} label={t('areasKind.check.makeMembers')} what={t('areasKind.check.makingRole')} done={t('areasKind.check.membersReady')} act={(held) => makeRole(ctx, held, MEMBERS)} />
    });
  }

  if (profile.kind === 'organisation') {
    out.push(mainCheck(ctx));
    out.push({
      key: 'public', ok: state.public,
      text: state.public ? t('areasKind.check.public') : t('areasKind.check.notPublic'),
      fix: <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('areas', area.areaId, 'dostep')}>{t('areasKind.check.accessForAll')}</a>
    });
    if (ctx.main !== null) {
      const has = (world.page?.parts ?? []).some((p) => p.kind === 'events');
      out.push({
        key: 'lists', ok: has,
        text: has ? t('areasKind.check.lists') : t('areasKind.check.noLists'),
        fix: <Go ctx={ctx} label={t('areasKind.check.addLists')} to="lists" />
      });
    }
  }

  if (profile.kind === 'course') {
    const bases = world.bases;
    out.push({
      key: 'base', ok: bases.length > 0,
      text: bases.length > 0 ? t('areasKind.check.bases', { count: bases.length }) : t('areasKind.check.noBase'),
      fix: (
        <>
          <Fix ctx={ctx} label={t('areasKind.check.makeBase')} what={t('areasKind.check.makingBase')} done={t('areasKind.check.baseReady')} act={(held) => makeBase(ctx, held)} />
          {world.otherBases.length > 0 && <Go ctx={ctx} label={t('areasKind.check.chooseExisting')} to="base" />}
        </>
      )
    });
    const learners = roleFor(world.roles, LEARNERS);
    out.push({
      key: 'learners', ok: learners !== null,
      text: learners !== null ? t('areasKind.check.learners') : t('areasKind.check.noLearners'),
      fix: <Fix ctx={ctx} label={t('areasKind.check.makeRole')} what={t('areasKind.check.makingRole')} done={t('areasKind.check.learnersReady')} act={(held) => makeRole(ctx, held, LEARNERS)} />
    });
    /* 2026-11-01 — Bazy aus anderen Bereichen: die Uczący się müssen sie lesen, sonst sehen sie auf der Seite nichts. */
    const closed = bases.filter((b) => b.row !== null && !b.own && !world.learnersIn.has(b.row.areaId) && !isPublic(ctx, b.row.areaId));
    if (closed.length > 0) {
      out.push({
        key: 'access', ok: false,
        text: t('areasKind.check.learnersClosed', { count: closed.length, names: closed.map((b) => t('areasJson.quoted', { name: b.name ?? t('areasKind.base') })).join(', ') }),
        fix: <Fix ctx={ctx} label={t('areasKind.check.letLearners')} what={t('areasKind.check.lettingLearners')} done={t('areasKind.check.learnersRead')} act={(held) => letLearnersIntoAll(ctx, held, closed)} />
      });
    }
    if (ctx.main !== null && bases.length > 0) {
      const learning = bases.some((b) => b.learning.length > 0);
      out.push({
        key: 'learnpage', ok: learning,
        text: learning ? t('areasKind.check.learnPage') : t('areasKind.check.noLearnPage'),
        fix: <Fix ctx={ctx} label={t('areasKind.check.addRevisions')} what={t('areasKind.check.addingRevisions')} done={t('areasKind.check.revisionsAdded')} act={(held) => placeAll(ctx, held)} />
      });
      /* Ein Lernbaustein, dessen Antworten nicht ausdrücklich in den Kurs gehen (womöglich in einen anderen Kurs derselben Baza). */
      const stray = strayLearning(pageParts(ctx), ctx.area.areaId, (id) => insideCourse(ctx, id));
      if (stray.length > 0) {
        out.push({
          key: 'answers', ok: false,
          text: t('areasKind.check.stray', { count: stray.length }),
          fix: <Fix ctx={ctx} label={t('areasKind.check.route')} what={t('areasKind.check.savingPage')} done={t('areasKind.check.routed')} act={() => routeAnswers(ctx)} />
        });
      }
    }
  }

  return out;
}

function cardCheck(ctx: Ctx): Check {
  const { profile, world, t } = ctx;
  if (profile.card !== null && world.card === null) {
    return { key: 'card', ok: null, text: t('areasKind.check.cardUnread') };
  }
  const ok = world.card !== null && world.card.title.trim() !== '';
  return {
    key: 'card', ok,
    text: ok ? t(isPublic(ctx, profile.card?.areaId ?? ctx.area.areaId) ? 'areasKind.check.card' : 'areasKind.check.cardMembers', { title: world.card?.title ?? '' })
      : t('areasKind.check.noCard'),
    fix: <Go ctx={ctx} label={t('areasKind.check.complete')} to="card" />
  };
}

function publishCheck(ctx: Ctx): Check {
  const { t } = ctx;
  const name = nameOf(ctx, ctx.publishTo);
  const suggested = defaultPublishArea(ctx.areas, ctx.area.areaId);
  const better = suggested !== ctx.publishTo && isPublic(ctx, suggested) ? suggested : null;
  return {
    key: 'publish', ok: ctx.state.publishPublic,
    text: ctx.state.publishPublic ? t('areasKind.check.publishPublic', { name })
      : t('areasKind.check.publishClosed', { name }),
    fix: better !== null
      ? <Fix ctx={ctx} label={t('areasKind.check.publishIn', { name: nameOf(ctx, better) })} what={t('common.saving')} done={t('areasKind.check.publishedIn', { name: nameOf(ctx, better) })}
        act={async () => { await saveProfile(ctx.area.areaId, { publishAreaId: better }); }} />
      : <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('areas', ctx.publishTo, 'dostep')}>{t('areasKind.check.openForAll')}</a>
  };
}

function mainCheck(ctx: Ctx): Check {
  const { t } = ctx;
  return {
    key: 'main', ok: ctx.main !== null,
    text: ctx.main !== null ? <>{t('areasKind.check.mainLabel')} <a className="wk-link" href={pagePath(ctx.main)}>{`recreatio.pl/${ctx.main}`}</a></> : t('areasKind.check.noMain'),
    fix: <Go ctx={ctx} label={t('areasKind.check.makePage')} to="main" />
  };
}

function termCheck(ctx: Ctx): Check {
  const { t } = ctx;
  const item = ctx.profile.item;
  const when = item === null || item.startsAt === null ? null
    : whenText({ id: ctx.profile.itemId ?? '', startsAt: item.startsAt, endsAt: item.endsAt, allDay: item.allDay, status: null, fields: [] });
  return {
    key: 'term', ok: ctx.profile.itemId !== null,
    text: ctx.profile.itemId !== null ? t('areasKind.check.term', { when: when ?? t('areasKind.check.termSet') }) : t('areasKind.check.noTerm'),
    fix: <Go ctx={ctx} label={t('areasKind.check.addTerm')} to="term" />
  };
}

function signupCheck(ctx: Ctx): Check {
  const { state, profile, t } = ctx;
  const form = ctx.signup;
  if (state.openForms.length > 0) return { key: 'signup', ok: true, text: t('areasKind.check.signupOpen') };
  if (profile.archivedAt !== null) return { key: 'signup', ok: null, text: t('areasKind.check.signupEnded') };
  if (form === null) {
    return {
      key: 'signup', ok: false, text: t('areasKind.check.noSignup'),
      fix: <Fix ctx={ctx} label={t('areasKind.check.makeForm')} what={t('areasKind.stage.form')} done={t('areasKind.check.formReady')} act={(held) => makeSignup(ctx, held)} />
    };
  }
  if (form.closed) {
    return { key: 'signup', ok: false, text: t('areasKind.check.formClosed'), fix: <a className="wk-btn wk-btn-line wk-btn-small" href={formPath(form.moduleId)}>{t('areasKind.check.openForm')}</a> };
  }
  if (ctx.main !== null && !form.pages.includes(ctx.main)) {
    return {
      key: 'signup', ok: false, text: t('areasKind.check.formNotOnPage'),
      fix: <Fix ctx={ctx} label={t('areasKind.check.placeForm')} what={t('areasKind.check.placingForm')} done={t('areasKind.check.formPlaced')} act={() => placeForm(ctx, form.moduleId)} />
    };
  }
  const at = questionsAreaOf(form) ?? ctx.area.areaId;
  if (!isPublic(ctx, at)) {
    const target = isPublic(ctx, ctx.publishTo) && ctx.publishTo !== at ? ctx.publishTo : null;
    return {
      key: 'signup', ok: false, text: t('areasKind.check.questionsIn', { name: nameOf(ctx, at) }),
      fix: target === null ? undefined
        : <Fix ctx={ctx} label={t('areasKind.check.questionsTo', { name: nameOf(ctx, target) })} what={t('areasKind.check.movingQuestions')} done={t('areasKind.check.questionsMoved')}
          act={async (held) => { await moveQuestions(held.ring, form.moduleId, target === form.areaId ? null : target); }} />
    };
  }
  return { key: 'signup', ok: false, text: t('areasKind.check.signupNotYet') };
}

function Readiness({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const checks = checksOf(ctx);
  const missing = checks.filter((c) => c.ok === false).length;
  return (
    <section className="wk-kind-sec" aria-labelledby="kind-ready-h">
      <h2 className="wk-h2" id="kind-ready-h">{missing === 0 ? t('areasKind.ready') : t('areasKind.todo', { count: missing })}</h2>
      <ul className="wk-kind-checks">
        {checks.map((c) => (
          <li key={c.key} className={c.ok === true ? 'is-ok' : c.ok === false ? 'is-missing' : 'is-unknown'} data-check={c.key}>
            <span className="wk-kind-mark" aria-hidden="true">{c.ok === true ? '✓' : c.ok === false ? '✗' : '·'}</span>
            <span className="wk-kind-check-text">{c.text}</span>
            {c.ok === false && c.fix !== undefined && <span className="wk-kind-fix">{c.fix}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* == Werkzeuge =================================================================== */

function EventTools({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <MainPageTool ctx={ctx} />
      <SubpagesTool ctx={ctx} />
      <SignupTool ctx={ctx} />
      {ctx.signup !== null && <SubFormsTool ctx={ctx} form={ctx.signup} />}
      <TermTool key={`${ctx.profile.itemId ?? ''}|${ctx.profile.item?.startsAt ?? ''}|${ctx.world.program?.title ?? ''}`} ctx={ctx} />
      <AskTool ctx={ctx} />
      <ChatTool ctx={ctx} kind="channel" />
      <ChatTool ctx={ctx} kind="area" />
      <RolesTool ctx={ctx} defs={[ORGANISERS, HELPERS, PARTICIPANTS]} />
      <AfterTool ctx={ctx} />
      <ArchiveTool ctx={ctx} />
    </>
  );
}

function GroupTools({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <ChatTool ctx={ctx} kind="area" />
      <ChatTool ctx={ctx} kind="channel" />
      <RolesTool ctx={ctx} defs={[MEMBERS, LEADERS]} />
      <MainPageTool ctx={ctx} optional />
    </>
  );
}

function OrganisationTools({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const c = ctx.state.controller;
  return (
    <>
      <Tool id="controller" name={t('areas.page.controller')} ok={c !== null}
        says={c !== null ? t('areasKind.org.controller', { name: c.name }) : t('areasKind.org.noController')}>
        <div className="wk-actions">
          <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('areas', ctx.area.areaId, 'ustawienia')}>{c !== null ? t('common.settings') : t('areasKind.org.set')}</a>
        </div>
      </Tool>
      <MainPageTool ctx={ctx} />
      <ListsTool ctx={ctx} />
    </>
  );
}

/**
 * 2026-11-01 — DER KURS NUTZT BAZY, ER BESITZT SIE NICHT (`courseBases.ts`): beliebig viele, jede in ihrem Bereich,
 * jede auch in anderen Kursen und auf Seiten ohne Kurs. Je Baza: wo sie liegt, ob die Uczący się sie lesen, ob die
 * Hauptseite mit ihr lernt — und Otwórz, Postępy (die dieses Kurses), Dodaj na stronę, Odłącz.
 */
function CourseTools({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <BasesTool ctx={ctx} />
      <RolesTool ctx={ctx} defs={[LEARNERS]} />
      <MainPageTool ctx={ctx} optional />
    </>
  );
}

/* -- Strona główna, podstrony -- */

export function MainPageTool({ ctx, optional = false }: { ctx: Ctx; optional?: boolean }) {
  const { t } = ctx;
  const main = ctx.main;
  const editing = ctx.open === 'main';
  const pages = ctx.world.pages.filter((p) => p.path !== '');
  const [parent, setParent] = useState('');
  const [slug, setSlug] = useState('');
  const [picked, setPicked] = useState('');
  const under = parent !== '' ? parent : pages[0]?.path ?? '';
  const address = slugOf(slug.trim() === '' ? ctx.title : slug);

  if (main !== null && !editing) {
    return (
      <Tool id="main" name={t('areasKind.summary.main')} ok says={<a className="wk-link" href={pagePath(main)}>{`recreatio.pl/${main}`}</a>}>
        <div className="wk-actions">
          <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('pages', ...pageSteps(main))}>{t('areasKind.main.edit')}</a>
          <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => ctx.setOpen('main')}>{t('areasKind.main.other')}</button>
        </div>
      </Tool>
    );
  }

  return (
    <Tool id="main" name={t('areasKind.summary.main')} ok={main !== null ? true : optional ? null : false}
      says={ctx.profile.kind === 'event' ? t('areasKind.main.saysEvent') : t('areasKind.main.says')}>
      {pages.length === 0 ? (
        <p className="wk-kind-small">
          {rich(t('areasKind.main.noPages'), { a: (s) => <a className="wk-link" href={viewPath('pages')}>{s}</a> })}
        </p>
      ) : (
        <form className="wk-kind-form" onSubmit={(e) => {
          e.preventDefault();
          void ctx.run(t('areasKind.main.creating'), t('areasKind.main.ready'), (held) => makeMainPage(ctx, held, `${under}/${address}`));
        }}>
          <div className="wk-kind-row">
            <label className="wk-field">
              <span>{t('areasKind.main.under')}</span>
              <select value={under} disabled={ctx.busy} onChange={(e) => setParent(e.target.value)}>
                {pages.map((p) => <option key={p.path} value={p.path}>{`recreatio.pl/${p.path}/…`}</option>)}
              </select>
            </label>
            <label className="wk-field">
              <span>{t('areasKind.main.ending')}</span>
              <input value={slug} maxLength={40} disabled={ctx.busy} placeholder={slugOf(ctx.title)} onChange={(e) => setSlug(e.target.value)} />
            </label>
          </div>
          <p className="wk-kind-address">{`recreatio.pl/${under}/${address}`}</p>
          <div className="wk-actions">
            <button type="submit" className="wk-btn wk-btn-small" disabled={ctx.busy || under === ''} data-kind-main="">{t('areasKind.check.makePage')}</button>
          </div>
        </form>
      )}
      <div className="wk-field">
        <span>{t('areasKind.main.existing')}</span>
        <PickPage value={picked} busy={ctx.busy} onPick={setPicked} />
      </div>
      <div className="wk-actions">
        {picked !== '' && picked !== main && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
            onClick={() => void ctx.run(t('common.saving'), t('areasKind.main.set'), async () => { await saveProfile(ctx.area.areaId, { path: picked }); ctx.setOpen(null); })}>
            {t('areasKind.main.setAsMain')}
          </button>
        )}
        {editing && <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => ctx.setOpen(null)}>{t('common.cancel')}</button>}
      </div>
    </Tool>
  );
}

function SubpagesTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const [name, setName] = useState('');
  const main = ctx.main;
  if (main === null) return null;
  const after = ctx.profile.after?.path ?? null;
  const lower = ctx.world.pages.filter((p) => p.path.startsWith(`${main}/`) && p.path !== after);
  return (
    <Tool id="sub" name={t('areasKind.sub.title')} ok={lower.length > 0 ? true : null} says={t('areasKind.sub.says')}>
      {lower.length > 0 && (
        <ul className="wk-kind-list">
          {lower.map((p) => <li key={p.path}><a className="wk-link" href={viewPath('pages', ...pageSteps(p.path))}>{p.path.slice(main.length + 1)}</a></li>)}
        </ul>
      )}
      <form className="wk-kind-form wk-kind-inline" onSubmit={(e) => {
        e.preventDefault();
        const called = name.trim();
        if (called === '') return;
        void ctx.run(t('areasKind.sub.creating'), t('areasKind.sub.ready'), async (held) => {
          await createSubpage({ path: `${main}/${slugOf(called)}`, roleId: held.person.id, areaId: null, title: called, lead: null, parts: [] });
          /* A new page is seen by nobody else before it is published (`DraftLine` in its editor). */
          await (await import('../pages/doc/docDraft')).onlyMe(`${main}/${slugOf(called)}`, ctx.who);
          setName('');
        });
      }}>
        <label className="wk-field">
          <span>{t('areasKind.sub.new')}</span>
          <input value={name} maxLength={80} disabled={ctx.busy} placeholder={t('areasKind.sub.placeholder')} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy || name.trim() === ''}>{t('common.add')}</button>
      </form>
    </Tool>
  );
}

/* -- Formularze -- */

function SignupTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const form = ctx.signup;
  if (form === null) {
    return (
      <Tool id="signup" name={t('areasKind.signupTool.title')} ok={false}
        says={t('areasKind.signupTool.says')}>
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-small" disabled={ctx.busy} data-kind-signup=""
            onClick={() => void ctx.run(t('areasKind.stage.form'), t('areasKind.check.formReady'), (held) => makeSignup(ctx, held))}>
            {t('areasKind.check.makeForm')}
          </button>
        </div>
      </Tool>
    );
  }
  const onMain = ctx.main !== null && form.pages.includes(ctx.main);
  const at = questionsAreaOf(form) ?? ctx.area.areaId;
  const open = ctx.state.openForms.includes(form.moduleId);
  return (
    <Tool id="signup" name={t('areasKind.signupTool.title')} ok={open}
      says={`${form.name} · ${t('areasKind.signupTool.entries', { count: form.entries })} · ${form.closed ? t('areasKind.signupTool.closed') : open ? t('areasKind.signupTool.accepts') : t('areasKind.signupTool.notYet')}`}>
      <div className="wk-actions">
        <a className="wk-btn wk-btn-line wk-btn-small" href={formPath(form.moduleId)}>{t('common.open')}</a>
        {!onMain && ctx.main !== null && (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
            onClick={() => void ctx.run(t('areasKind.check.placingForm'), t('areasKind.check.formPlaced'), () => placeForm(ctx, form.moduleId))}>
            {t('areasKind.signupTool.place')}
          </button>
        )}
      </div>
      <WherePick ctx={ctx} label={t('areasKind.signupTool.where')} value={at} onPick={(next) => {
        if (next === at) return;
        void ctx.run(t('areasKind.check.movingQuestions'), t('areasKind.signupTool.moved', { name: nameOf(ctx, next) }), async (held) => {
          await moveQuestions(held.ring, form.moduleId, next === form.areaId ? null : next);
        });
      }} />
      <p className="wk-kind-small">{t('areasKind.signupTool.note')}</p>
    </Tool>
  );
}

function SubFormsTool({ ctx, form }: { ctx: Ctx; form: ModuleRow }) {
  const { t } = ctx;
  const [name, setName] = useState('');
  const [filler, setFiller] = useState<'person' | 'office'>('person');
  const subs = ctx.world.forms.filter((f) => f.extendsId === form.moduleId);
  return (
    <Tool id="subforms" name={t('areasJson.step.subforms')} ok={subs.length > 0 ? true : null}
      says={t('areasKind.subforms.says')}>
      {subs.length > 0 && (
        <ul className="wk-kind-list">
          {subs.map((f) => (
            <li key={f.moduleId}>
              <a className="wk-link" href={formPath(f.moduleId)}>{f.name}</a> <span className="wk-tag">{f.audience === 'office' ? t('areasKind.subforms.office') : t('areasKind.subforms.person')}</span>
            </li>
          ))}
        </ul>
      )}
      <form className="wk-kind-form wk-kind-inline" onSubmit={(e) => {
        e.preventDefault();
        const called = name.trim();
        if (called === '') return;
        void ctx.run(t('areasKind.subforms.creating'), t('areasKind.subforms.ready'), async () => {
          await createModule(newId(), 'form', called, ctx.area.areaId, 'person', undefined, { extendsId: form.moduleId, audience: filler });
          setName('');
        });
      }}>
        <label className="wk-field">
          <span>{t('areasKind.subforms.new')}</span>
          <input value={name} maxLength={120} disabled={ctx.busy} placeholder={t('areasKind.subforms.placeholder')} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="wk-field">
          <span>{t('areasKind.subforms.filler')}</span>
          <select value={filler} disabled={ctx.busy} onChange={(e) => setFiller(e.target.value === 'office' ? 'office' : 'person')}>
            <option value="person">{t('areasKind.subforms.person')}</option>
            <option value="office">{t('areasKind.subforms.office')}</option>
          </select>
        </label>
        <button type="submit" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy || name.trim() === ''}>{t('common.add')}</button>
      </form>
    </Tool>
  );
}

/* -- Rozmowy, „Napisz do nas" -- */

function AskTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const has = (ctx.world.page?.parts ?? []).some((p) => p.kind === 'seat-ask');
  return (
    <Tool id="ask" name={t('areasKind.ask.title')} ok={has ? true : null}
      says={has ? t('areasKind.ask.has') : t('areasKind.ask.says')}>
      <div className="wk-actions">
        {ctx.main === null ? (<span className="wk-kind-small">{t('areasKind.mainFirst')}</span>)
          : has ? <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('pages', ...pageSteps(ctx.main))}>{t('areasKind.main.edit')}</a>
          : (
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
              onClick={() => void ctx.run(t('areasKind.ask.stage'), t('areasKind.ask.placed'), (held) => makeAsk(ctx, held))}>
              {t('areasKind.ask.add')}
            </button>
          )}
      </div>
    </Tool>
  );
}

export function ChatTool({ ctx, kind }: { ctx: Ctx; kind: 'area' | 'channel' }) {
  const { t } = ctx;
  const chat = ctx.world.chats.find((c) => c.kind === kind) ?? null;
  const channel = kind === 'channel';
  const name = channel ? t('areasJson.import.channel') : ctx.profile.kind === 'group' ? t('areasKind.chat.group') : ctx.profile.kind === 'class' ? t('areasKind.chat.class') : t('areasKind.chat.participants');
  const form = ctx.signup;
  const joined = chat !== null && form !== null && (chat.formIds ?? []).includes(form.moduleId);
  return (
    <Tool id={channel ? 'channel' : 'chat'} name={name} ok={chat !== null ? true : channel ? null : false}
      says={channel ? t('areasKind.chat.channelSays') : t('areasKind.chat.chatSays')}>
      <div className="wk-actions">
        {chat === null ? (
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
            onClick={() => void ctx.run(channel ? t('areas.page.creatingChannel') : t('areas.page.creatingChat'), channel ? t('areasKind.chat.channelReady') : t('areasKind.chat.chatReady'),
              (held) => makeChat(ctx, held, channel))}>
            {t('areas.newArea.create')}
          </button>
        ) : (
          <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('chat', chat.chatId)}>{t('common.open')}</a>
        )}
        {chat !== null && form !== null && !joined && (
          <button type="button" className="wk-link-btn" disabled={ctx.busy}
            onClick={() => void ctx.run(t('areasKind.chat.joining'), t('areasKind.chat.joined'), async (held) => {
              await linkAudienceForm('chat', chat.chatId, form.moduleId, true, await myWriter(held.ring, ctx.area.areaId));
            })}>
            {t('areasKind.chat.join')}
          </button>
        )}
      </div>
    </Tool>
  );
}

/* -- Role -- */

export function RolesTool({ ctx, defs }: { ctx: Ctx; defs: readonly RoleDef[] }) {
  const { t } = ctx;
  const found = defs.map((def) => ({ def, role: roleFor(ctx.world.roles, def) }));
  const others = ctx.world.roles.filter((r) => !found.some((f) => f.role?.roleId === r.roleId)).length;
  const all = found.every((f) => f.role !== null);
  return (
    <Tool id="roles" name={t('areasKind.roles.title')} ok={all ? true : found.some((f) => f.role !== null) ? null : false}
      says={t('areasKind.roles.says')}>
      <ul className="wk-kind-roles">
        {found.map(({ def, role }) => (
          <li key={def.key} data-role={def.key}>
            <span className="wk-kind-role-name"><strong>{def.label}</strong> <span className="wk-card-muted">— {def.says}</span></span>
            <span className="wk-actions">
              {role === null ? (
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
                  onClick={() => void ctx.run(t('areasKind.check.makingRole'), t('areasKind.roles.ready', { name: def.label }), (held) => makeRole(ctx, held, def))}>
                  {t('common.create')}
                </button>
              ) : role.mine ? (
                <ShareButton label={def.link} className="wk-btn wk-btn-line wk-btn-small" whom={def.capability === 'admin' ? 'one' : 'group'} disabled={ctx.busy}
                  target={{ title: roleName(ctx, def), aim: aimFor(ctx, def), areaIds: [ctx.area.areaId], as: { roleId: role.roleId, name: roleName(ctx, def), level: def.capability } }} />
              ) : <span className="wk-tag">{t('areasKind.roles.exists')}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="wk-kind-small">
        {others > 0 && <>{t('areasKind.roles.others', { count: others })} </>}
        {rich(t('areasKind.roles.linksLater'), { a: (s) => <a className="wk-link" href={viewPath('areas', ctx.area.areaId, 'dostep')}>{s}</a> })}
      </p>
    </Tool>
  );
}

/* -- Parafia: Listen -- */

const LISTS: readonly { readonly type: 'event' | 'group'; readonly label: string }[] = [
  { type: 'event', label: 'areasKind.lists.event' },
  { type: 'group', label: 'areasKind.lists.group' }
];

function ListsTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const parts = ctx.world.page?.parts ?? [];
  const has = (type: 'event' | 'group') => parts.some((p) => p.kind === 'events' && ((readConfig(p.config).type ?? '') || 'event') === type);
  return (
    <Tool id="lists" name={t('areasKind.lists.title')} ok={ctx.main === null ? false : LISTS.every((one) => has(one.type)) ? true : null}
      says={t('areasKind.lists.says')}>
      <div className="wk-actions">
        {ctx.main === null ? <span className="wk-kind-small">{t('areasKind.mainFirst')}</span> : LISTS.map((one) => has(one.type) ? (
          <span key={one.type} className="wk-tag wk-tag-open">{t(one.label)} ✓</span>
        ) : (
          <button key={one.type} type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
            onClick={() => void ctx.run(t('areasKind.lists.adding'), t('areasKind.lists.added', { name: t(one.label) }), () => placeList(ctx, one.type))}>
            {t('areasKind.lists.add', { name: t(one.label) })}
          </button>
        ))}
      </div>
    </Tool>
  );
}

/* == Handgriffe ================================================================== */

async function makeMainPage(ctx: Ctx, held: Held, path: string): Promise<string | void> {
  const parts: NewPart[] = [];
  if (ctx.profile.kind === 'event') parts.push(cardPart(ctx.area.areaId));
  /* 2026-10-27 — ein Kurs: seine Powtórki gleich auf der Seite — dort lernt, wer den Link bekommt (2026-11-01: aus jeder Baza eine). */
  if (ctx.profile.kind === 'course') {
    for (const base of ctx.world.bases) {
      if (base.row === null) continue;
      const revision = await firstRevision(held.ring, base.row, held);
      if (revision !== null) parts.push(revisionPart(revision, ctx.area.areaId));
    }
  }
  /* Ein Formular, das noch auf keiner Seite steht, kommt gleich mit. */
  if (ctx.signup !== null && ctx.signup.pages.length === 0) parts.push(formPart(ctx.signup.moduleId));
  held.step(ctx.t('areasKind.main.creating'));
  const made = await createSubpage({
    path, roleId: held.person.id, areaId: ctx.state.controller === null ? null : ctx.area.areaId,
    title: ctx.title, lead: (ctx.world.card?.lead ?? '').trim() || null, parts
  });
  await saveProfile(ctx.area.areaId, { path });
  ctx.setOpen(null);
  return made.note ?? undefined;
}

async function placeForm(ctx: Ctx, formId: string): Promise<void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  await addToPage(ctx.main, [formPart(formId)]);
}

async function makeSignup(ctx: Ctx, held: Held): Promise<string | void> {
  const made = await createSignupForm(ctx.who, held.ring, { areaId: ctx.area.areaId, name: ctx.title, publishTo: ctx.publishTo, onStage: held.step });
  const notes: string[] = made.note === null ? [] : [made.note];
  if (ctx.main !== null) {
    held.step(ctx.t('areasKind.act.formOnMain'));
    await addToPage(ctx.main, [formPart(made.formId)]);
  }
  const participants = roleFor(ctx.world.roles, PARTICIPANTS);
  if (participants !== null) {
    await setMemberRoles(made.formId, [participants.roleId]).catch(() => { notes.push(ctx.t('areasKind.act.participantsNotLinked')); });
  }
  return notes.join(' ') || undefined;
}

/**
 * „Napisz do nas": der Baustein auf der Hauptseite, sein Bereich der Antwortenden
 * IM Bereich (dessen Administrator danych gilt), die Organizatorzy darin, das
 * Formular zgłoszeń daran.
 */
async function makeAsk(ctx: Ctx, held: Held): Promise<string | void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  const partId = newId();
  held.step(ctx.t('areasKind.act.askOnPage'));
  await addToPage(ctx.main, [{ id: partId, kind: 'seat-ask', config: { title: ctx.t('areasKind.act.askTitle') }, box: { colSpan: 3, rowSpan: 5 } }]);
  held.step(ctx.t('areasKind.act.whoAnswers'));
  const made = await createArea(held.ring, held.person, ctx.t('areasKind.act.organisersArea', { name: ctx.title }).slice(0, 200), ctx.area.areaId);
  await updateModule(partId, { areaId: made.areaId });
  const notes: string[] = [];
  const organisers = roleFor(ctx.world.roles, ORGANISERS);
  if (organisers !== null) {
    await joinArea(held.ring, made.areaId, { id: organisers.roleId, kind: 'group', wrapPublicKey: organisers.wrapPublicKey }, held.person.id, 'write')
      .catch(() => { notes.push(ctx.t('areasKind.act.organisersNotAdded')); });
  }
  if (ctx.signup !== null) {
    await linkAudienceForm('module', partId, ctx.signup.moduleId, true, held.person.id)
      .catch(() => { notes.push(ctx.t('areasKind.act.formNotAttached')); });
  } else {
    notes.push(ctx.t('areasKind.act.attachForm'));
  }
  return notes.join(' ') || undefined;
}

async function makeChat(ctx: Ctx, held: Held, channel: boolean): Promise<string | void> {
  const writer = await myWriter(held.ring, ctx.area.areaId);
  const chatId = await startAreaChat(ctx.area.areaId, writer, channel);
  if (ctx.signup === null) return;
  const joined = await linkAudienceForm('chat', chatId, ctx.signup.moduleId, true, writer).then(() => true, () => false);
  return joined ? undefined : ctx.t('areasKind.act.chatNotJoined');
}

async function makeRole(ctx: Ctx, held: Held, def: RoleDef): Promise<string | void> {
  const made = await createAreaRole(held.ring, held.person, { areaId: ctx.area.areaId, name: roleName(ctx, def), capability: def.capability, onStage: held.step });
  /* Unter ihrem Schlüssel — dann trifft sie auch ein JSON-Import und der Export nennt sie so. */
  if (!ctx.world.roles.some((r) => r.key === def.key)) {
    await saveImportKeys(ctx.area.areaId, [{ kind: 'role', key: def.key, refId: made.roleId, refText: def.label }]).catch(() => undefined);
  }
  if (def.key !== PARTICIPANTS.key || ctx.signup === null) return;
  /* Wer sich zapisze, bekommt die Rolle der Uczestnicy. */
  const had = ctx.signup.memberRoleIds ?? (ctx.signup.memberRoleId === null ? [] : [ctx.signup.memberRoleId]);
  const linked = await setMemberRoles(ctx.signup.moduleId, [...had.filter((id) => id !== made.roleId), made.roleId]).then(() => true, () => false);
  return linked ? undefined : ctx.t('areasKind.act.roleNotLinked');
}

/** Wohin der Link einer Rolle führt. */
function aimFor(ctx: Ctx, def: RoleDef): string {
  if (def.key === PARTICIPANTS.key && ctx.main !== null) return ctx.main;
  /*
   * 2026-10-27 — die Seite des Kurses, wenn es sie gibt (dort lernt man auch ohne Konto); sonst die Nauka (mit Konto).
   * 2026-11-01 — mit mehreren Bazy immer die Seite; ohne Seite die Nauka nur, wenn es genau eine Baza gibt.
   */
  if (def.key === LEARNERS.key && ctx.main !== null && ctx.world.bases.some((b) => b.learning.length > 0)) return ctx.main;
  const only = ctx.world.bases.length === 1 ? ctx.world.bases[0]!.row : null;
  if (def.key === LEARNERS.key && only !== null) return `workspace/learn/${only.libraryId}`;
  if (def.key === LEARNERS.key && ctx.main !== null) return ctx.main;
  return `workspace/areas/${ctx.area.areaId}`;
}

const roleName = (ctx: Ctx, def: RoleDef): string => ctx.t('areasKind.act.roleName', { role: def.label, name: ctx.title });

async function placeList(ctx: Ctx, type: 'event' | 'group'): Promise<void> {
  if (ctx.main === null) throw new WorkspaceError(ctx.t('areasKind.mainFirst'));
  const config: Record<string, string> = type === 'event'
    ? { title: ctx.t('areasKind.lists.event'), type, areas: ctx.area.areaId, deep: 'yes', when: 'coming' }
    : { title: ctx.t('areasKind.lists.group'), type, areas: ctx.area.areaId, deep: 'yes' };
  await addToPage(ctx.main, [{ kind: 'events', config, box: { colSpan: 6, rowSpan: 3 } }]);
}

/* == Ustawienia: der Rodzaj ======================================================= */

const NO_KIND = { kind: null, get label() { return tApp('areasKind.setting.plain'); }, get says() { return tApp('areasKind.setting.plainSays'); } } as const;

/**
 * „Rodzaj obszaru" in den Ustawienia. Die Art wechseln oder abnehmen lässt den
 * Bereich, wie er ist — es ändern sich Werkzeuge, Wizytówka und Listen.
 */
export function AreaKindSetting({ area, areas, state, onChanged }: {
  area: AreaRow;
  areas: readonly AreaRow[];
  state: ProfileState | null;
  onChanged: (profile?: Profile | null) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (state === null) return <Loading lines={1} />;
  const now = state.profile?.kind ?? null;

  const pick = async (next: ProfileKind | null) => {
    if (next === now) return;
    if (next === null) {
      const yes = await ask({
        title: t('areasKind.setting.removeAsk'),
        body: t('areasKind.setting.removeBody'),
        confirm: t('areasKind.setting.remove'),
        danger: true
      });
      if (!yes) return;
    } else if (now !== null) {
      const yes = await ask({
        title: t('areasKind.setting.changeAsk', { kind: kindLabel(next) }),
        body: t('areasKind.setting.changeBody'),
        confirm: t('common.change')
      });
      if (!yes) return;
    }
    setBusy(true);
    try {
      if (next === null) {
        await removeProfile(area.areaId);
        onChanged(null);
        toast(t('areasKind.setting.removed'), { kind: 'ok' });
      } else {
        /* Ein neues Wydarzenie veröffentlicht gleich dort, wo es naheliegt: im nächsten jawnen Bereich darüber, den ich führe. */
        const publish = now === null && next === 'event' ? defaultPublishArea(areas, area.areaId) : area.areaId;
        const out = await saveProfile(area.areaId, { kind: next, ...(publish !== area.areaId ? { publishAreaId: publish } : {}) });
        onChanged(out.profile);
        toast(t('areasKind.setting.changed', { kind: kindLabel(next) }), { kind: 'ok' });
        if (now === null) window.location.hash = viewPath('areas', area.areaId, 'profil');
      }
    } catch (e) {
      toast(failure(e, t('areasKind.setting.failed')), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const choices: readonly { readonly kind: ProfileKind | null; readonly label: string; readonly says: string }[] = [NO_KIND, ...PROFILE_KINDS];
  return (
    <div className="wk-kind-choices" role="radiogroup" aria-label={t('areas.page.kind')}>
      {choices.map((one) => (
        <label key={one.kind ?? 'none'} className={`wk-kind-choice${now === one.kind ? ' is-on' : ''}`} data-area-kind={one.kind ?? 'none'}>
          <input type="radio" name={`area-kind-${area.areaId}`} checked={now === one.kind} disabled={!state.admin || busy} onChange={() => void pick(one.kind)} />
          <span className="wk-kind-choice-text">
            <strong>{one.label}</strong>
            <span className="wk-kind-choice-says">{one.says}</span>
          </span>
        </label>
      ))}
      {!state.admin && <p className="wk-kind-small">{t('areasKind.setting.leader')}</p>}
      {state.admin && now === null && (
        <p className="wk-kind-small">
          {t('areasKind.setting.orJson')}{' '}
          <a className="wk-link" href={viewPath('areas', area.areaId, 'profil')} data-area-json-open="">{t('areasKind.setting.importJson')}</a>
        </p>
      )}
    </div>
  );
}
