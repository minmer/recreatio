/**
 * NAUKA (0109, 0110) — `#/workspace/learn`: die Heimat von Cogita, neben der
 * Bibliothek. 2026-10-24 — und WIEDZA (`#/workspace/knowledge`): dieselben Bazy,
 * zwei Teile (`parts.ts`). Die Wiedza führt die Bazy (anlegen, Einträge, Schematy),
 * die Nauka das Lernen; eine Adresse, die in den anderen Teil gehört, führt dorthin.
 *
 * <code>
 *   learn                     was jetzt dran ist (über alle Bazy wiedzy), Sitzungen,
 *                             die Bazy wiedzy — und eine neue anlegen
 *   learn/<baza>/<reiter>/…   eine Baza wiedzy (CogitaHome)
 *   learn/bez-sieci/…         was das Gerät für die Zeit ohne Netz hält — dort
 *                             lässt es sich auch ohne Netz üben (AwayLearn.tsx;
 *                             ohne Netz und ohne Sitzung: shell/AloneShell.tsx)
 * </code>
 *
 * <b>0110 — eine Baza wiedzy ist keine Bibliothek.</b> Die Bibliothek ist eine
 * Sammlung von Büchern (Werke, Zitate, Texte); eine Baza wiedzy ist, was
 * Cogita lehrt, und verweist auf Bibliotheken und andere Bazy wiedzy, auch in
 * anderen Bereichen. Beide liegen im selben versiegelten Speicher.
 */

import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';

import { ensurePrivateArea } from '../calendar/agenda';
import { loadAreas, type AreaRow } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { useCrumbs } from '../shell/crumbTrail';
import { createLibrary, isUuid, libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../library/library';
import { storeOf, useLibraryStore } from '../library/libraryStore';
import { isWorkBase, readSettings } from './store';
import { startLexicon } from './lexicon/start';
import { keptFirst } from '../core/copies';
import { useMe, type Me } from '../core/me';
import { rich, useT } from '../core/i18n';
import { viewPath } from '../routes';
import { WorkspaceError, type Who } from '../core/session';
import { CogitaHome } from './CogitaHome';
import { PartialBanner, useWorldGate } from './WorldParts';
import { cogitaTrail, type CogitaPart } from './parts';
import { wholeBase } from './visibility';
import { BASES_CHANGED } from './sources';
import { isDocKind } from './kinds';
import { Remarks } from './Remarks';
import { loadDue, type DueRow } from './learn';
import { loadSessions, SESSION_KIND_LABEL, type SessionRow } from './live';
import { AwayLearn } from './AwayLearn';
import { StoreWorldLoading } from './worldmap/WorldLoading';
import { worldScreenLoadId } from './worldmap/worldLoad';
import { EarlyWorld } from './early/EarlyQuestion';
import { EarlyLoads } from './early/earlyStage';
import './cogita.css';
import { Loading } from '../ui/Loading';
import { Swap, useRememberedRows } from '../ui/swap';
import { Icon } from '../ui/icons';
import { MenuButton } from '../ui/Menu';
import { PageHeader } from '../ui/PageHeader';
import { useAhead } from '../core/ahead';
import { useKeptWorlds } from './KeptWorlds';
import { WorldOnDevice } from './WorldOnDevice';
import { Modal } from '../ui/Modal';

export function LearnView({ who, trail, part = 'learn' }: { who: Who; trail: readonly string[]; part?: CogitaPart }) {
  const me = useMe(who);
  const t = useT();
  if (me === undefined) return <Loading label={t('common.loading')} />;
  /* Ohne offenen Schlüsselbund (kein Netz, kein Passwort in dieser Karte): nur, was das Gerät hält — nach der Anmeldung ohne Netz. */
  if (me === null) return <AwayLearn who={who} me={null} trail={trail[0] === 'bez-sieci' ? trail.slice(1) : []} />;
  return <LearnHome me={me} who={who} trail={trail} part={part} />;
}

/** Dieselben Zeilen bleiben dieselben Dinge: was an ihnen hängt (die offene Baza mit ihrer Karte), baut sich nicht neu. */
function sameEach<T>(had: readonly T[] | null, next: readonly T[]): readonly T[] {
  if (had === null) return next;
  const known = new Map(had.map((one) => [JSON.stringify(one), one] as const));
  const out = next.map((one) => known.get(JSON.stringify(one)) ?? one);
  return out.length === had.length && out.every((one, i) => one === had[i]) ? had : out;
}

function LearnHome({ me, who, trail, part }: { me: Me; who: Who; trail: readonly string[]; part: CogitaPart }) {
  const [bases, setBases] = useState<readonly OpenLibrary[] | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const shown = useRef(false);
  const t = useT();
  useEffect(() => {
    let alive = true;
    /*
      2026-12-20 — zuerst, was dieses Gerät behielt, dann der Dienst (`core/copies.ts`); sagt er dasselbe, bleibt die offene Baza stehen —
      und antwortet er gerade nicht, auch: mitten im Lernen verschwindet nichts.
    */
    void keptFirst(async (from) => {
      const [rows, found] = await Promise.all([loadLibraries(from), loadAreas(from)]);
      return { opened: await openLibraries(me.ring, rows.libraries), areas: found.areas };
    }, (next) => {
      if (!alive) return;
      const knowledge = next.opened.filter((one) => libraryKindOf(one) === 'knowledge');
      setBases((had) => sameEach(had, knowledge));
      setAreas((had) => sameEach(had, next.areas));
      setFailed(null);
      shown.current = true;
    }).catch((e: unknown) => { if (alive && !shown.current) setFailed(e instanceof WorkspaceError ? e.message : t('cogitaLearnRun.learnView.loadFailed')); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.ring, tick]);
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    window.addEventListener(BASES_CHANGED, again);
    return () => window.removeEventListener(BASES_CHANGED, again);
  }, []);

  /* 2026-12-20 — das Programm der Weltkarte kommt zugleich mit der Baza, nicht erst nach ihr. 2026-12-26 — auch wenn die Adresse keine Seite nennt: die Welt ist die erste (`menu.ts`). */
  useAhead(() => (trail[1] === 'swiat' || (part === 'learn' && trail[1] === undefined && trail[0] !== undefined && isUuid(trail[0])) ? [{ key: 'code:world', kind: 'code', when: 'next', run: () => import('./worldmap/WorldScreen') }] : []), [trail[0], trail[1]]);

  const chosen = trail[0] !== undefined && isUuid(trail[0]) ? trail[0] : null;
  const current = chosen === null ? null : bases?.find((one) => one.libraryId === chosen) ?? null;
  useCrumbs(current === null ? [] : [{
    label: current.name,
    href: viewPath(part, current.libraryId),
    beside: (bases ?? []).filter((one) => one.libraryId !== current.libraryId).map((one) => ({ label: one.name, href: viewPath(part, one.libraryId) }))
  }]);
  /* 2026-10-24 — ein Weg, der in den anderen Teil gehört (oder ein alter Weg): dorthin, ersetzt, damit Zurück nicht im Kreis geht. */
  const moved = chosen === null ? null : (() => {
    const asked = trail.slice(1);
    const next = cogitaTrail(asked, part);
    return next.part === part && next.tail.join('/') === asked.join('/') ? null : viewPath(next.part, chosen, ...next.tail);
  })();
  useEffect(() => { if (moved !== null) window.location.replace(moved); }, [moved]);

  if (moved !== null) return <Loading label={t('cogitaLearnRun.learnView.redirecting')} />;
  if (trail[0] === 'bez-sieci' && part === 'learn') return <AwayLearn who={who} me={me} trail={trail.slice(1)} />;
  /* 2026-10-28 — ohne Netz: der Weg zu dem, was das Gerät hält, statt nur der Meldung. */
  if (failed !== null) {
    return (
      <div className="cg">
        <p className="wk-error">{failed}</p>
        {part === 'learn' && <p className="wk-note">{rich(t('cogitaLearnRun.learnView.offlineNote'), { a: (s) => <a className="wk-link" href={viewPath('learn', 'bez-sieci')}>{s}</a> })}</p>}
      </div>
    );
  }
  if (chosen !== null) {
    if (bases === null) return <Loading label={t('common.loading')} />;
    if (current === null) return <p className="wk-empty">{t('cogitaLearnRun.learnView.noBase')} <a href={viewPath(part)}>{t('cogitaLearnRun.learnView.allBases')}</a></p>;
    return <KnowledgeBase me={me} who={who} base={current} trail={trail.slice(1)} part={part} />;
  }
  return part === 'knowledge'
    ? <KnowledgeOverview me={me} bases={bases} areas={areas} onCreated={() => setTick((n) => n + 1)} />
    : <Overview me={me} who={who} bases={bases} areas={areas} />;
}

interface BaseProps { me: Me; who: Who; base: OpenLibrary; trail: readonly string[]; part: CogitaPart }

/** 2026-12-26 — around it, for every address: a question to answer while its world loads (`early/EarlyQuestion.tsx`). */
function KnowledgeBase(props: BaseProps) {
  const { me, base, trail, part } = props;
  return <EarlyWorld key={base.libraryId} me={me} base={base} id={worldScreenLoadId(base.libraryId)} on={part === 'learn' && (trail[0] === undefined || trail[0] === 'swiat')}><OpenBase {...props} /></EarlyWorld>;
}

/** Eine Baza wiedzy: ihr Speicher, abgeglichen, und darin Cogita — der Teil Wiedza oder Nauka. */
const AlsoInOrbis = lazy(() => import('../orbis/ui/transfer/AlsoInOrbis'));

function OpenBase({ me, who, base, trail, part }: BaseProps) {
  /* 2026-12-10 — eine grosse Welt in Teilen: vor dem Laden fragen, welche Teile (`WorldParts.tsx`); bis dahin gleicht der Speicher nicht ab. */
  const gate = useWorldGate(storeOf(me.ring, base), base.libraryId, base.writes, part);
  const { store, failed } = useLibraryStore(me.ring, base, gate.hold);
  const t = useT();
  if (store === null) return null;
  if (gate.screen !== null) return <>{gate.screen}</>;
  /* 2026-12-19 — the world screen: its loading layer from the first entry on (counted, with a retry), not a line of text. */
  if (!store.loaded && part === 'learn' && trail[0] === 'swiat') return <><PageHeader title={base.name} /><StoreWorldLoading store={store} failed={failed} /></>;
  if (failed !== null && !store.loaded) return <p className="wk-error">{failed}</p>;
  if (!store.loaded) return <>{part === 'learn' && trail[0] === undefined && <EarlyLoads id={worldScreenLoadId(base.libraryId)} />}<p className="wk-lede">{t('cogitaLearnRun.learnView.opening')}</p></>;
  /* 2026-10-17 — gezählt im Speicher, nicht aus der Liste beim Öffnen: die Zahl wächst mit, während man hinzufügt (Formularze dodawania). */
  const entries = store.all().filter((e) => !isDocKind(e.kind)).length;
  return (
    <>
      <PageHeader title={base.name} meta={base.writes ? t('cogitaLearnRun.learnView.entries', { count: entries }) : t('cogitaLearnRun.learnView.entriesLearning', { count: entries })}
        actions={<><Remarks me={me} base={base} />{part === 'learn' ? <WorldOnDevice who={who} me={me} base={base} /> : null}</>} />
      <Suspense fallback={null}><AlsoInOrbis libraryId={base.libraryId} trail={trail} /></Suspense>
      {store.partial && <PartialBanner store={store} />}
      <CogitaHome me={me} who={who} library={base} store={store} trail={trail} part={part} />
    </>
  );
}

/** Wie der Bereich einer Baza in der Zeile heisst: „nur du" für den persönlichen. */
function areaNameOf(areas: readonly AreaRow[], t: ReturnType<typeof useT>): (id: string) => string {
  return (id) => areas.find((a) => a.areaId === id)?.personal === true ? t('cogitaLearnRun.learnView.onlyYou') : areas.find((a) => a.areaId === id)?.name ?? t('cogitaLearnRun.learnView.area');
}

/**
 * 2026-10-24 — WIEDZA: die Bazy wiedzy, und eine neue anlegen. Wissen ist auch ohne Lernen
 * etwas wert: wer forscht, baut hier und braucht nie eine Powtórka.
 */
function KnowledgeOverview({ me, bases, areas, onCreated }: { me: Me; bases: readonly OpenLibrary[] | null; areas: readonly AreaRow[]; onCreated: () => void }) {
  const [adding, setAdding] = useState(false);
  const t = useT();
  const areaName = areaNameOf(areas, t);
  /* 2026-12-24 (MOTION-ORDER M7) — while the bases come: as many pale rows as the list had last time, then the rows fade in over them. */
  const baseRows = useRememberedRows('knowledge.bases', bases === null ? null : bases.length);
  return (
    <div className="cg cg-overview wk-narrow">
      <PageHeader title={t('cogitaLearnRun.learnView.knowledge')} actions={<button type="button" className="wk-btn" onClick={() => setAdding(true)}><Icon name="plus" />{t('cogitaLearnRun.learnView.newBase')}</button>} />
      <section className="wk-box" aria-labelledby="knowledge-bases">
        <div className="wk-box-head"><h2 className="wk-box-title" id="knowledge-bases">{t('cogitaLearnRun.learnView.bases')}</h2></div>
        <Swap ready={bases !== null} placeholder={<Loading shape="list" rows={baseRows} />} attrs={{ 'data-list-swap': 'knowledge.bases' }}>
        {bases === null ? null
          : bases.length === 0 ? (
            <div className="wk-box-body">
              <p className="wk-box-empty">{t('cogitaLearnRun.learnView.basesEmpty')}</p>
              <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" onClick={() => setAdding(true)}><Icon name="plus" />{t('cogitaLearnRun.learnView.newBase')}</button></div>
            </div>
          )
          : bases.map((l) => (
            <Fragment key={l.libraryId}>
              <a className="wk-line" href={viewPath('knowledge', l.libraryId)}>
                <span className="wk-line-ic"><Icon name="branch" /></span>
                <span className="wk-line-text">
                  <span className="wk-line-title">{l.name}</span>
                  <span className="wk-line-sub">{t(l.writes ? 'cogitaLearnRun.learnView.lineWrite' : 'cogitaLearnRun.learnView.lineRead', { count: l.entries, area: areaName(l.areaId) })}</span>
                </span>
                <span className="wk-line-end"><Icon name="next" /></span>
              </a>
              <Remarks me={me} base={l} />
            </Fragment>
          ))}
        </Swap>
      </section>
      {adding && (
        <Modal title={t('cogitaLearnRun.learnView.newBase')} onClose={() => setAdding(false)}>
          <NewBase me={me} areas={areas} bases={bases ?? []} onCreated={() => { setAdding(false); onCreated(); }} />
        </Modal>
      )}
    </div>
  );
}

/**
 * 2026-11-15 — WELCHE BAZY DAS WISSEN EINES WERKS SIND (Ustawienia → „Do czego służy"): aus ihren Speichern; einer, der
 * noch nicht offen ist, wird im Hintergrund abgeglichen. Solange es unbekannt ist, gilt die Baza als Kurs.
 */
function useWorkBases(me: Me, bases: readonly OpenLibrary[] | null): ReadonlySet<string> {
  const [, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      for (const base of bases ?? []) {
        const store = storeOf(me.ring, base);
        if (store.loaded) continue;
        await store.ready().catch(() => undefined);
        if (alive) setTick((n) => n + 1);
      }
    })();
    return () => { alive = false; };
  }, [me.ring, bases]);
  const out = new Set<string>();
  for (const base of bases ?? []) {
    const store = storeOf(me.ring, base);
    if (store.loaded && isWorkBase(readSettings(store.all().find((e) => e.kind === 'settings')?.data))) out.add(base.libraryId);
  }
  return out;
}

/** NAUKA: was jetzt dran ist, Sitzungen, die Bazy zum Lernen — angelegt werden sie in der Wiedza. */
function Overview({ me, who, bases, areas }: { me: Me; who: Who; bases: readonly OpenLibrary[] | null; areas: readonly AreaRow[] }) {
  const [due, setDue] = useState<readonly DueRow[] | null>(null);
  const [sessions, setSessions] = useState<readonly SessionRow[]>([]);
  const t = useT();
  /* 2026-11-15 — Bazy, die das Wissen eines Werks sind, stehen nicht als Kurs da — auf Wunsch doch (Lernen bleibt möglich). */
  const works = useWorkBases(me, bases);
  const [showWorks, setShowWorks] = useState(false);
  /* 2026-12-20 — welche Welten dieses Gerät ganz hält (`worldOffline.ts`). */
  const here = useKeptWorlds(who.accountId);
  const isHere = (id: string) => (here ?? []).some((one) => one.libraryId.toLowerCase() === id.toLowerCase());
  const courses = (bases ?? []).filter((l) => showWorks || !works.has(l.libraryId));
  useEffect(() => {
    void loadDue().then((r) => setDue(r.due), () => setDue([]));
    void loadSessions().then((r) => setSessions(r.sessions.filter((s) => s.state === 'lobby' || s.state === 'running')), () => undefined);
  }, [me]);
  const names = new Map((bases ?? []).map((l) => [l.libraryId, l.name]));
  const now = Date.now();
  const waiting = (due ?? []).filter((d) => d.dueAt !== null && new Date(d.dueAt).getTime() <= now && d.dueCount > 0);
  const later = (due ?? []).filter((d) => d.dueAt !== null && new Date(d.dueAt).getTime() > now);
  const areaName = areaNameOf(areas, t);
  /* 2026-12-24 (MOTION-ORDER M7) — while a list comes: as many pale rows as it had last time, then the rows fade in over them. */
  const nowRows = useRememberedRows('learn.now', due === null ? null : waiting.length);
  const baseRows = useRememberedRows('learn.bases', bases === null ? null : courses.length);
  return (
    <div className="cg cg-overview wk-narrow">
      <PageHeader
        title={t('cogitaLearnRun.learnView.learning')}
        actions={(
          <>
            <MenuButton label={t('cogitaLearnRun.learnView.moreLearning')} items={[
              { label: t('cogitaLearnRun.learnView.offlineHere'), icon: 'download', onSelect: () => { window.location.hash = viewPath('learn', 'bez-sieci').slice(1); } }
            ]} />
          </>
        )}
      />

      {/* 2026-10-17 — wie Teraz: Kästen mit Zeilen, eine Handlung im Kopf; die Erklärung der Baza wiedzy steht im leeren Zustand. */}
      <section className="wk-box" aria-labelledby="learn-now">
        <div className="wk-box-head"><h2 className="wk-box-title" id="learn-now">{t('cogitaLearnRun.learnView.now')}</h2></div>
        <Swap ready={due !== null} placeholder={<Loading shape="list" rows={nowRows} />} attrs={{ 'data-list-swap': 'learn.now' }}>
        {due === null ? null
          : waiting.length === 0 ? <p className="wk-box-empty">{t('cogitaLearnRun.learnView.nothingDue')}{later.length > 0 ? t('cogitaLearnRun.learnView.later', { list: later.map((d) => `${names.get(d.libraryId) ?? t('cogitaLearnRun.learnView.base')} ${new Date(d.dueAt!).toLocaleString(t.locale, { dateStyle: 'short', timeStyle: 'short' })}`).slice(0, 3).join(' · ') }) : ''}</p>
          : waiting.map((d) => (
            <a key={`${d.libraryId}:${d.holderRoleId}`} className="wk-line" href={viewPath('learn', d.libraryId, 'nauka')}>
              <span className="wk-line-ic is-warn"><Icon name="cap" /></span>
              <span className="wk-line-text">
                <span className="wk-line-title">{names.get(d.libraryId) ?? t('cogitaLearnRun.learnView.base')}</span>
                <span className="wk-line-sub">{t('cogitaLearnRun.learnView.dueCards', { count: d.dueCount })}</span>
              </span>
              <span className="wk-line-end"><Icon name="next" /></span>
            </a>
          ))}
        </Swap>
      </section>

      {sessions.length > 0 && (
        <section className="wk-box" aria-labelledby="learn-live">
          <div className="wk-box-head"><h2 className="wk-box-title" id="learn-live">{t('cogitaLearnRun.learnView.sessions')}</h2></div>
          {sessions.map((s) => (
            <a key={s.sessionId} className="wk-line" href={s.libraryId === null ? '#' : viewPath('learn', s.libraryId, 'sesje', s.sessionId)}>
              <span className="wk-line-ic is-ok"><Icon name="play" /></span>
              <span className="wk-line-text">
                <span className="wk-line-title">{SESSION_KIND_LABEL[s.kind]}</span>
                <span className="wk-line-sub">{[s.joinCode !== null ? t('cogitaLearnRun.learnView.code', { code: s.joinCode }) : null, s.host ? t('cogitaLearnRun.learnView.hosting') : null].filter(Boolean).join(' · ') || t('cogitaLearnRun.learnView.running')}</span>
              </span>
              <span className="wk-line-end"><Icon name="next" /></span>
            </a>
          ))}
        </section>
      )}

      <section className="wk-box" aria-labelledby="learn-bases">
        <div className="wk-box-head"><h2 className="wk-box-title" id="learn-bases">{t('cogitaLearnRun.learnView.bases')}</h2></div>
        <Swap ready={bases !== null} placeholder={<Loading shape="list" rows={baseRows} />} attrs={{ 'data-list-swap': 'learn.bases' }}>
        {bases === null ? null
          : bases.length === 0 ? (
            <div className="wk-box-body">
              <p className="wk-box-empty">{t('cogitaLearnRun.learnView.learnEmpty')}</p>
              <div className="wk-actions"><a className="wk-btn wk-btn-line" href={viewPath('knowledge')}><Icon name="branch" />{t('cogitaLearnRun.learnView.toKnowledge')}</a></div>
            </div>
          )
          : courses.map((l) => (
            <Fragment key={l.libraryId}>
              <a className="wk-line" href={viewPath('learn', l.libraryId)}>
                <span className="wk-line-ic"><Icon name={works.has(l.libraryId) ? 'branch' : 'book'} /></span>
                <span className="wk-line-text">
                  <span className="wk-line-title">{l.name}</span>
                  <span className="wk-line-sub">{t(l.writes ? 'cogitaLearnRun.learnView.lineWrite' : 'cogitaLearnRun.learnView.lineLearn', { count: l.entries, area: areaName(l.areaId) })}{isHere(l.libraryId) && <> · {t('device.world.button.on')}</>}</span>
                </span>
                <span className="wk-line-end"><Icon name="next" /></span>
              </a>
              <Remarks me={me} base={l} />
            </Fragment>
          ))}
        </Swap>
        {works.size > 0 && (
          <div className="wk-box-body">
            <p className="wk-box-empty">{t('workCogita.nauka.hint', { count: works.size })}</p>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setShowWorks(!showWorks)}>{showWorks ? t('workCogita.nauka.hide') : t('workCogita.nauka.show', { count: works.size })}</button>
          </div>
        )}
      </section>

    </div>
  );
}

/** Eine neue Baza wiedzy — in einem Bereich, in dem ich schreiben darf (oder nur für mich). */
function NewBase({ me, areas, bases, onCreated }: { me: Me; areas: readonly AreaRow[]; bases: readonly OpenLibrary[]; onCreated: () => void }) {
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const personal = areas.find((a) => a.personal === true);
  const [name, setName] = useState('');
  const [areaId, setAreaId] = useState(personal?.areaId ?? '');
  /* 2026-12-29 — a Lexicon begins with its ready-made kinds, and may lie on another one (`lexicon/start.ts`). */
  const [kinds, setKinds] = useState(false);
  const [on, setOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const t = useT();
  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const id = await createLibrary(me.ring, area, name.trim() === '' ? t('cogitaLearnRun.learnView.myBase') : name, 'knowledge');
      const beneath = bases.find((b) => b.libraryId === on);
      if (kinds || beneath !== undefined) await startLexicon(me.ring, { libraryId: id, areaId: area }, beneath === undefined ? null : { id: beneath.libraryId, areaId: beneath.areaId, kind: 'knowledge', name: beneath.name }, kinds);
      onCreated();
      window.location.hash = viewPath('knowledge', id, 'wpisy');
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('cogitaLearnRun.learnView.createFailed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <label className="wk-field">
        <span>{t('common.name')}</span>
        <input value={name} placeholder={t('cogitaLearnRun.learnView.namePlaceholder')} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label className="wk-field">
        <span>{t('cogitaLearnRun.learnView.whoSees')}</span>
        <AreaPick
          label={t('cogitaLearnRun.learnView.whoSees')} value={areaId} onChange={setAreaId} areas={areas} only={writable.filter((a) => a.personal !== true)}
          extras={[{ value: '', label: personal === undefined ? t('cogitaLearnRun.learnView.onlyMeNew') : t('cogitaLearnRun.learnView.onlyMe') }]}
        />
      </label>
      <p className="wk-hint">{t('cogitaLearnRun.learnView.whoHint')}</p>
      <label className="wk-check"><input type="checkbox" checked={kinds} onChange={(e) => setKinds(e.target.checked)} data-new-lexicon-kinds="" /> {t('lexicon.start.check')}</label>
      {bases.length > 0 && (
        <label className="wk-field"><span>{t('lexicon.start.on')}</span>
          <select className="wk-input" value={on} onChange={(e) => setOn(e.target.value)} data-new-lexicon-on="">
            <option value="">{t('lexicon.start.onNothing')}</option>
            {bases.map((b) => <option key={b.libraryId} value={b.libraryId}>{b.name}</option>)}
          </select>
          <span className="cg-muted">{t('lexicon.start.onHint')}</span>
        </label>
      )}
      {/* 2026-10-22 (Schritt 8) — eine Baza folgt ihrem Bereich: in einem jawnym ist sie als Ganze öffentlich. */}
      {(areas.find((a) => a.areaId === areaId)?.publicLevel ?? 'none') !== 'none' && (
        <p className="wk-warn">{t('cogitaLearnRun.learnView.publicWarn', { whole: wholeBase() })}</p>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy}>{busy ? t('cogitaLearnRun.learnView.creating') : t('cogitaLearnRun.learnView.create')}</button>
      </div>
    </form>
  );
}
