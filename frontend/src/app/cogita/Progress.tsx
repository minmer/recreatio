/**
 * COGITA — FORTSCHRITT (COGITA.md §6, §7): der eigene — je Art, Thema, Zbiór,
 * was sitzt, was wackelt, was nie gefragt wurde, gesperrte Karten, was ohne
 * Konto gelernt wurde —, und für die Lehrerin der aller Lernenden des
 * Bereichs, in dem die Antworten liegen [E10].
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { areaKeys, loadAreaNames, openNames } from '../chat/chat';
import { fmtDate, useT } from '../core/i18n';
import { loadIntake, openIntakeKey } from '../forms/intake';
import { loadVirtualAreas, loadVirtualPlan } from '../forms/virtualAreas';
import { loadSeats } from '../seats/seat';
import type { Card } from './cardBasics';
import { average, DEFAULT_SPACING, knownessOf, KNOWN, levelOf, shareOf, type Level, type Spacing } from './knowness';
import { spacingFor } from './spacing';
import { gaugeFromMarks, itemDue, itemKnowness, ownKnowness } from './knowing';
import { adoptLocal, areaProgress, loadAnswerAreas, localProgress, marksOf, renamer, type AnswerArea, type Learner, type LearnerProgress, type Progress as Answers } from './learn';
import { answerIndex, answersOf, cardStats, holdsText, MODELS, spanText, summarize as statsOf, type CardStat, type Model } from './measures';
import { ClassKnowledge, KnowledgeStats } from './KnowCharts';
import { AnswerLog, cardLine } from './AnswerLog';
import { BadgesPage } from './BadgesPage';
import { baseLang, rewardWords } from './lang';
import { planFor } from './RevisionRun';
import { useBaseRewards } from './RewardsEditor';
import { ClassMaps, ClassQuestions, QuiltMaps, useQuiltViews } from './QuiltView';
import { EntityTitle, entityNameTex } from './ui';
import { TexText } from '../ui/tex/Tex';
import { offlineList, dropOffline } from './offline';
import { ProgressJsonPanel } from './ProgressJsonPanel';
import { Bar, percent, useAsync, useBusy, useCtx } from './ui';
import { Segment } from '../ui/Segment';
import { Loading } from '../ui/Loading';

/** Was sitzt, je Gruppe von Karten — aus den Antworten, gerechnet im Browser [E2, E7]. */
export function summarize(cards: readonly Card[], marks: (card: Card) => ReturnType<typeof marksOf>, now = Date.now(), spacing: Spacing = DEFAULT_SPACING): { levels: Record<Level, number>; knowness: number } {
  const levels: Record<Level, number> = { unseen: 0, learning: 0, known: 0 };
  const values: number[] = [];
  for (const card of cards) {
    const m = marks(card);
    levels[levelOf(m, now, spacing)] += 1;
    values.push(shareOf(knownessOf(m, now, spacing)));
  }
  return { levels, knowness: average(values) };
}

/*
 * 2026-12-03 (Eigentümer: „in der Statistik fehlen die Schüler; eigene Erfolge und die Entwicklung der Schüler stehen alle auf
 * einmal da, zehn Dinge zum Aufklappen — man findet nichts") — POSTĘPY, NEU GEORDNET:
 *
 *   oben die Wahl         Moje postępy  |  Uczący się (N)    — Uczący się zuerst, wenn es welche gibt
 *   Uczący się            ein Bereich (jeder, den ich lese — mit seinem Namen), dann Abschnitte: Osoby (die Tabelle; ein Klick
 *                         öffnet die Person) · Tematy · Pytania · Aktywność. Eine Person auf eigener Seite (◀ ▶ zur nächsten):
 *                         Przegląd · Pytania · Odpowiedzi · Odznaki · Mapa
 *   Moje postępy          Przegląd · Tematy · Pytania · Mapa · Dane (Gesperrtes, ohne Konto Gelerntes, Abschriften, JSON)
 *
 * Wer fehlt, wird genannt: Antworten in Bereichen, die ich nicht lese, stehen als Zahl da (`hiddenLearners`). Adresse:
 * `postepy/ja`, `postepy/<obszar>`, `postepy/<obszar>/osoba/<holder>` — der Link „Postępy uczących się" eines Bausteins
 * (`postepy/<obszar>`) führt wie bisher gleich zu den Uczący się.
 */

type SectionId = string;

/** Der gewählte Abschnitt — gemerkt in diesem Tab (eine Bequemlichkeit, kein Zustand). */
function useSection<T extends SectionId>(slot: string, all: readonly T[], first: T): [T, (s: T) => void] {
  const key = `cg-progress-section:${slot}`;
  const [now, setNow] = useState<T>(() => {
    try { const v = window.sessionStorage.getItem(key); return all.includes(v as T) ? v as T : first; } catch { return first; }
  });
  const shown = all.includes(now) ? now : first;
  const set = (s: T) => { setNow(s); try { window.sessionStorage.setItem(key, s); } catch { /* ohne Speicher */ } };
  return [shown, set];
}

function Sections<T extends SectionId>({ now, options, onPick, mark }: { now: T; options: readonly { value: T; label: string }[]; onPick: (s: T) => void; mark: string }) {
  return (
    <nav className="cg-progress-sections" data-progress-sections={mark}>
      <Segment now={now} busy={false} options={options} onPick={onPick} />
    </nav>
  );
}

export function ProgressTab({ learner, cards, trail, go }: { learner: Learner | null; cards: readonly Card[] | null; trail: readonly string[]; go: (...rest: string[]) => void }) {
  const t = useT();
  const { lib, writes } = useCtx();
  const found = useAsync(() => loadAnswerAreas(lib.libraryId).catch((): Awaited<ReturnType<typeof loadAnswerAreas>> => ({ areas: [] })), [lib.libraryId]);
  if (found === undefined || found === null) return <Loading label={t('cogitaViewsStats.progress.opening')} />;
  const learnersTotal = found.areas.reduce((n, a) => n + a.learners, 0);
  const storage = lib.settings().storageAreaId ?? null;
  /* Wohin die Uczący się schauen kann: jeder gelesene Bereich mit Antworten, dazu der aus der Adresse und (schreibend) der der Baza. */
  const chosen = trail[0] !== undefined && trail[0] !== 'ja' ? trail[0] : null;
  const canClass = found.areas.length > 0 || chosen !== null || writes;
  const mode: 'me' | 'class' = trail[0] === 'ja' || !canClass ? 'me' : chosen !== null || found.areas.length > 0 ? 'class' : 'me';
  const firstArea = found.areas[0]?.areaId ?? storage ?? lib.areaId;
  return (
    <div className="cg cg-progress" data-progress-mode={mode}>
      {canClass && (
        <div className="cg-progress-top">
          <Segment now={mode} busy={false} onPick={(m) => (m === 'me' ? go('ja') : go(chosen ?? firstArea))}
            options={[
              { value: 'class', label: learnersTotal > 0 ? t('cogitaViewsStats.progress.view.classN', { count: learnersTotal }) : t('cogitaViewsStats.progress.view.class') },
              { value: 'me', label: t('cogitaViewsStats.progress.view.me') }
            ]} />
        </div>
      )}
      {mode === 'me'
        ? <OwnProgress learner={learner} cards={cards} />
        : <ClassProgress cards={cards} areas={found.areas} hiddenLearners={found.hiddenLearners ?? 0} hiddenAreas={found.hiddenAreas ?? 0}
            chosen={chosen ?? firstArea} person={trail[1] === 'osoba' ? trail[2] ?? null : null} go={go} />}
    </div>
  );
}

/* -- Moje postępy ------------------------------------------------------------------------------------------------------- */

type OwnSection = 'overview' | 'topics' | 'questions' | 'map' | 'data';

export function OwnProgress({ learner, cards }: { learner: Learner | null; cards: readonly Card[] | null }) {
  const t = useT();
  const { lib, who } = useCtx();
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  const [tick, setTick] = useState(0);
  const local = useAsync(() => localProgress(lib.libraryId), [lib.libraryId, tick]);
  /* 2026-10-28 — die Abschriften gehören einem Konto (`offline.ts`): nur die eigenen. */
  const account = who?.accountId ?? null;
  const offline = useAsync(() => (account === null ? Promise.resolve([]) : offlineList(account)), [account, tick]);
  const { busy, failed, run } = useBusy();
  /* 2026-10-31 — die eigenen Antworten einmal nach Karte (für die Diagramme); neu, sobald eine dazukommt. */
  const answered = learner?.progress.answers.size ?? 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const byCard = useMemo(() => (learner === null ? null : answerIndex(learner.progress, rename)), [learner, rename, answered]);
  /* 2026-11-01 — die Mapy postępów: die Widoki der Baza im Modus „Mapa postępów" (ohne solchen Widok nichts). */
  const quilts = useQuiltViews();
  const sections: OwnSection[] = ['overview', 'topics', 'questions', ...(quilts.length > 0 ? ['map' as const] : []), 'data'];
  const [section, setSection] = useSection<OwnSection>('own', sections, 'overview');
  if (cards === null) return <p className="wk-hint">{t('cogitaViewsStats.progress.countingCards')}</p>;
  if (learner === null) return <p className="wk-hint">{t('cogitaViewsStats.progress.noAccount')}</p>;
  const marks = (card: Card) => learner.marks(card.key, card.fingerprint, rename);
  /* 2026-11-04 (Prompt 15) — die Abstände, die für ihn gelten. */
  const sp = spacingFor(lib, learner);
  const all = summarize(cards, marks, Date.now(), sp);
  const byKind = lib.kinds.map((k) => {
    const own = cards.filter((c) => c.entity !== undefined && lib.entity(c.entity)?.kinds.includes(k.id) === true);
    return { k, s: summarize(own, marks, Date.now(), sp), n: own.length };
  }).filter((x) => x.n > 0);
  const suspended = [...learner.progress.suspended];
  const label = (s: OwnSection) => t(`cogitaViewsStats.progress.sec.${s}`);
  return (
    <div className="cg" data-own-progress={section}>
      <div className="cg-card" data-own-overall="">
        <strong>{t('cogitaViewsStats.progress.overall', { pct: percent(all.knowness) })}</strong>
        <Bar value={all.knowness} />
        <span className="cg-muted">{(['known', 'learning', 'unseen'] as const).map((l) => t('cogitaViewsStats.progress.levelCount', { level: t(`cogitaLearnLogic.level.${l}`), count: all.levels[l] })).join(' · ')} · {t('cogitaViewsStats.progress.answersCount', { count: learner.progress.answers.size })}</span>
        {learner.waiting > 0 && <span className="wk-note">{t('cogitaViewsStats.progress.waiting', { count: learner.waiting })}</span>}
      </div>
      <Sections mark="own" now={section} onPick={setSection} options={sections.map((s) => ({ value: s, label: label(s) }))} />

      {/* 2026-10-31 — Statystyki: wo die Karten stehen, Tag für Tag, was fällig wird, Themen, Rodzaje pytań, das Schwerste. */}
      {section === 'overview' && byCard !== null && <KnowledgeStats lib={lib} cards={cards} answers={byCard} spacing={sp} />}

      {section === 'topics' && (
        <>
          {byKind.length > 0 && (
            <div className="cg-grid">
              {byKind.map(({ k, s, n }) => (
                <div key={k.id} className="cg-card">
                  <strong>{k.name}</strong>
                  <Bar value={s.knowness} label={k.name} />
                  <span className="cg-muted">{t('cogitaViewsStats.progress.kindLine', { count: n, known: s.levels.known })}</span>
                </div>
              ))}
            </div>
          )}
          {lib.collections().length > 0 && (
            <div className="cg-grid">
              {lib.collections().map((c) => {
                const members = lib.members(c.id) ?? new Set<string>();
                const s = summarize(cards.filter((card) => card.entity !== undefined && members.has(card.entity)), marks, Date.now(), sp);
                return <div key={c.id} className="cg-card"><strong>{c.name}</strong><Bar value={s.knowness} /><span className="cg-muted">{t('cogitaViewsStats.progress.iKnow', { count: s.levels.known })}</span></div>;
              })}
            </div>
          )}
          {/* 2026-10-30 — die Kenntnis gehört dem Eintrag: aus seinen Karten (gewogen), dazu, was auf ihm aufbaut. */}
          <section className="cg-card" data-own-items="">
            <h3 className="cg-progress-h">{t('cogitaViewsStats.progress.myItems')}</h3>
            <ItemTable cards={cards} learner={learner} rename={rename} />
          </section>
        </>
      )}

      {/* 2026-10-27 — Pytanie po pytaniu: ile razy, jak dobrze, jak długo, jak trwale — po wybranym sposobie liczenia. */}
      {section === 'questions' && <section className="cg-card" data-own-questions=""><Stats cards={cards} progress={learner.progress} /></section>}

      {/* 2026-11-01 — die Mapa postępów: jede Idee eine Kachel; ein Klick — lesen, die Fragen, „Ćwicz to". */}
      {section === 'map' && byCard !== null && <section className="cg-card" data-own-quilt=""><QuiltMaps cards={cards} answers={byCard} learner={learner} spacing={sp} /></section>}

      {section === 'data' && (
        <>
          {suspended.length > 0 && (
            <section className="cg-card">
              <h3 className="cg-progress-h">{t('cogitaViewsStats.progress.suspended', { count: suspended.length })}</h3>
              <ul>{suspended.map((key) => <li key={key} className="cg-row"><code>{key.slice(0, 40)}</code><button type="button" className="wk-link-btn" onClick={() => void learner.suspend(key, false)}>{t('cogitaViewsStats.progress.restore')}</button></li>)}</ul>
            </section>
          )}
          {local !== undefined && local !== null && local.length > 0 && (
            <section className="cg-card">
              <h3 className="cg-progress-h">{t('cogitaViewsStats.progress.localTitle')}</h3>
              {local.map((l) => (
                <span key={l.key} className="cg-row">{t('cogitaViewsStats.progress.localAnswers', { count: l.answers })}
                  <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(async () => { await adoptLocal(l.key, learner); setTick((n) => n + 1); })}>{t('cogitaViewsStats.progress.adopt')}</button>
                </span>
              ))}
            </section>
          )}
          {offline !== undefined && offline !== null && offline.length > 0 && (
            <section className="cg-card">
              <h3 className="cg-progress-h">{t('cogitaViewsStats.progress.offline', { count: offline.length })}</h3>
              <ul>{offline.map((o) => <li key={`${o.libraryId}:${o.revisionId}`} className="cg-row">{fmtDate(new Date(o.savedAt), { dateStyle: 'short', timeStyle: 'short' }, t.lang)}<button type="button" className="wk-link-btn" onClick={() => { if (account !== null) void dropOffline(account, o.libraryId, o.revisionId).then(() => setTick((n) => n + 1)); }}>{t('cogitaViewsStats.progress.remove')}</button></li>)}</ul>
            </section>
          )}
          {/* 2026-10-29 — die eigenen Antworten als JSON („recreatio/learn-progress"). */}
          <ProgressJsonPanel learner={learner} cards={cards} />
        </>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

/* -- Uczący się --------------------------------------------------------------------------------------------------------- */

interface ClassLearner {
  readonly id: string;
  readonly name: string;
  readonly row: LearnerProgress;
  readonly answers: ReturnType<typeof answerIndex>;
  readonly spacing: Spacing;
}

/**
 * Für die Lehrerin: alle Lernenden eines Bereichs — mit dem Schlüssel der Annahme (wo ich ihn halte) oder dem des Bereichs
 * (die Antworten der Leute aus einem Link liegen unter ihm). Die Namen stehen dort, wo die Menschen sind.
 */
function useClass(area: string) {
  const t = useT();
  const { lib, me } = useCtx();
  const [rows, setRows] = useState<readonly LearnerProgress[] | null>(null);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  useEffect(() => {
    if (me === null) return;
    let alive = true;
    setRows(null);
    setFailed(null);
    void (async () => {
      try {
        /*
         * Die Przyjęcia des Bereichs — wenn es sie gibt und ich ihren Schlüssel halte. 2026-11-01: ohne sie lese ich
         * trotzdem, was im eigenen Bereich einer Person liegt (die „Obszary osób" eines Formulars): mit dem Schlüssel
         * jenes Bereichs, den mir die Regel gibt.
         */
        const intake = await loadIntake(area).then((row) => openIntakeKey(row, me.ring), () => null).catch(() => null);
        const found = await areaProgress(area, lib.libraryId, intake, (where, epoch) => areaKeys(me.ring, where).then((m) => m.get(epoch)));
        if (intake === null && found.length === 0) throw new Error('no intake');
        const named = new Map<string, string>();
        /*
         * 2026-11-01 — die Namen stehen dort, wo die Menschen sind: im Bereich der Antworten, in den Bereichen darüber
         * (die Uczący się eines Kurses schicken in den Bereich seiner Prowadzący darin) und im Bereich der Baza.
         */
        const mine = await loadAreas().then((r) => r.areas, () => [] as readonly AreaRow[]);
        const where: string[] = [];
        for (let at: string | null = area, n = 0; at !== null && n < 16 && !where.includes(at); n += 1) {
          where.push(at);
          const here: string = at;
          at = mine.find((a) => a.areaId.toLowerCase() === here.toLowerCase())?.parentAreaId ?? null;
        }
        /*
         * 2026-12-06 (Eigentümer: „Person b78c statt eines Namens“) — DER VIRTUELLE BEREICH EINES FORMULARS („Obszary osób“) steht oft nicht in
         * der eigenen Liste der Bereiche (die Regel gibt Zertifikate auf die Kleinbereiche, nicht auf ihn): dann endete die Suche bei ihm, und
         * die Namen der Plätze — sie liegen im Bereich des Formulars — fehlten. Über den Plan des virtuellen Bereichs kommt sein Formular und
         * dessen Bereich dazu (samt dem, was darüber liegt).
         */
        const formArea = await loadVirtualPlan(area).then((plan) => loadVirtualAreas(plan.moduleId)).then((v) => v.formAreaId, () => null).catch(() => null);
        for (let at: string | null = formArea, n = 0; at !== null && n < 16 && !where.includes(at); n += 1) {
          where.push(at);
          const here: string = at;
          at = mine.find((a) => a.areaId.toLowerCase() === here.toLowerCase())?.parentAreaId ?? null;
        }
        for (const extra of [lib.areaId, lib.settings().storageAreaId]) if (extra !== undefined && !where.includes(extra)) where.push(extra);
        for (const one of where) {
          try { for (const s of (await loadSeats(one)).seats) if (s.recipientName !== null && !named.has(`s:${s.seatId}`)) named.set(`s:${s.seatId}`, s.recipientName); } catch { /* ohne Plätze */ }
          try {
            const keys = await areaKeys(me.ring, one);
            for (const [role, n] of await openNames(keys, one, (await loadAreaNames(one)).names)) if (!named.has(`r:${role}`)) named.set(`r:${role}`, n);
          } catch { /* ohne Namen */ }
        }
        for (const r of me.roles) if (me.names.has(r.id)) named.set(`r:${r.id}`, me.names.get(r.id)!);
        if (alive) { setRows(found); setNames(named); }
      } catch {
        if (alive) setFailed(t('cogitaViewsStats.progress.noIntake'));
      }
    })();
    return () => { alive = false; };
  }, [me, area, lib.libraryId]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (r: LearnerProgress) => names.get(r.holder) ?? (r.seatId !== null ? t('cogitaViewsStats.progress.person', { id: r.seatId.slice(-4) }) : t('cogitaViewsStats.progress.person', { id: r.roleId?.slice(-4) ?? '' }));
  /* 2026-10-31 — jeder Uczący się mit seinen Antworten nach Karte geordnet: für die Diagramme aller und jedes Einzelnen. */
  const learners = useMemo((): readonly ClassLearner[] => (rows ?? []).map((r) => ({ id: r.holder, name: nameOf(r), row: r, answers: answerIndex(r.progress, rename), spacing: spacingFor(lib, r) }))
    .sort((a, b) => a.name.localeCompare(b.name, t.locale)), [rows, names, rename, lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  return { rows, learners, failed, rename };
}

type ClassSection = 'people' | 'topics' | 'questions' | 'activity' | 'map';

/** Die Uczący się EINES Bereichs ohne eigene Adresse (die Konsole einer Klasse): dieselbe Ansicht, die Person im eigenen Zustand. */
export function OfficeProgress({ cards, area }: { cards: readonly Card[] | null; area: string }) {
  const [person, setPerson] = useState<string | null>(null);
  return <ClassProgress cards={cards} areas={[]} hiddenLearners={0} hiddenAreas={0} chosen={area} person={person} showArea={false}
    go={(...rest) => setPerson(rest[1] === 'osoba' ? rest[2] ?? null : null)} />;
}

function ClassProgress({ cards, areas, hiddenLearners, hiddenAreas, chosen, person, go, showArea = true }: {
  cards: readonly Card[] | null;
  areas: readonly AnswerArea[];
  hiddenLearners: number;
  hiddenAreas: number;
  chosen: string;
  person: string | null;
  go: (...rest: string[]) => void;
  /** Die Wahl des Bereichs oben (die Konsole einer Klasse kennt ihren Bereich). */
  showArea?: boolean;
}) {
  const t = useT();
  const { lib } = useCtx();
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const options = [...areas.map((a) => a.areaId)];
  if (!options.some((o) => same(o, chosen))) options.unshift(chosen);
  const nameOf = (id: string) => areas.find((a) => same(a.areaId, id))?.name ?? t('cogitaViewsStats.progress.area');
  const countOf = (id: string) => areas.find((a) => same(a.areaId, id))?.learners ?? 0;
  const klass = useClass(chosen);
  const quilts = useQuiltViews();
  const sections: ClassSection[] = ['people', 'topics', 'questions', 'activity', ...(quilts.length > 0 ? ['map' as const] : [])];
  const [section, setSection] = useSection<ClassSection>('class', sections, 'people');
  const scope = useScope(cards);
  const [model, setModel] = useModel();

  const head = !showArea ? null : (
    <div className="cg-progress-areahead">
      {options.length > 1 ? (
        <label className="wk-field cg-office-area">
          <span>{t('cogitaViewsStats.progress.fromArea')}</span>
          <select value={options.find((o) => same(o, chosen)) ?? chosen} onChange={(e) => go(e.target.value)} data-office-area="">
            {options.map((id) => <option key={id} value={id}>{t('cogitaViewsStats.progress.areaOption', { name: nameOf(id), count: countOf(id) })}</option>)}
          </select>
        </label>
      ) : <span className="cg-muted" data-office-area-name="">{t('cogitaViewsStats.progress.areaOption', { name: nameOf(chosen), count: countOf(chosen) })}</span>}
      {hiddenLearners > 0 && <p className="wk-note" data-office-hidden={hiddenLearners}>{t('cogitaViewsStats.progress.hidden', { count: hiddenLearners, areas: hiddenAreas })}</p>}
    </div>
  );

  if (klass.failed !== null) return <>{head}<p className="wk-hint">{klass.failed}</p></>;
  if (klass.rows === null || cards === null) return <>{head}<Loading label={t('cogitaViewsStats.progress.opening')} /></>;
  if (klass.rows.length === 0) {
    return (
      <>
        {head}
        <section className="cg-card" data-office-empty="">
          <p className="wk-empty">{t('cogitaViewsStats.progress.nobody')}</p>
          <p className="cg-muted">{t('cogitaViewsStats.progress.nobodyHow')}</p>
        </section>
      </>
    );
  }

  const now = Date.now();
  const shown = scope.cards ?? cards;
  const statsFor = (progress: Answers) => cardStats(shown, cards, (card) => answersOf(progress, card.key, card.fingerprint, klass.rename), model, lib.dependencies(), now, spacingFor(lib, { progress }));
  const learners = klass.learners;

  /* -- Eine Person ------------------------------------------------------------------------------------------------- */
  if (person !== null) {
    const at = learners.findIndex((l) => l.id === person);
    const one = learners[at];
    const back = <button type="button" className="wk-link-btn" onClick={() => go(chosen)} data-learner-back="">{t('cogitaViewsStats.progress.back')}</button>;
    if (one === undefined) return <>{head}{back}<p className="wk-empty">{t('cogitaViewsStats.progress.personGone')}</p></>;
    return <LearnerPage one={one} at={at} all={learners} cards={cards} shown={shown} statsFor={statsFor} back={back}
      scope={scope} model={model} onModel={setModel} open={(id) => go(chosen, 'osoba', id)} />;
  }

  return (
    <div className="cg" data-office-progress={learners.length}>
      {head}
      <ClassKnowledge lib={lib} cards={shown} learners={learners} part="tiles" />
      <Sections mark="class" now={section} onPick={setSection} options={sections.map((s) => ({ value: s, label: t(`cogitaViewsStats.progress.sec.${s}`) }))} />

      {section === 'people' && (
        <section className="cg-card" data-office-people="">
          <StatsControls scope={scope} model={model} onModel={setModel} />
          <span className="cg-muted">{t('cogitaViewsStats.progress.clickName')}</span>
          <div className="cg-table-wrap">
            <table className="cg-table cg-stats-table">
              <thead><tr><th>{t('cogitaViewsStats.progress.th.learner')}</th><th>{t('cogitaViewsStats.progress.th.knows')}</th><th>{t('cogitaViewsStats.progress.th.learning')}</th><th>{t('cogitaViewsStats.progress.th.notYet')}</th><th>{t('cogitaViewsStats.progress.th.answers')}</th><th>{t('cogitaViewsStats.progress.th.time')}</th><th>{t('cogitaViewsStats.progress.th.perAnswer')}</th><th>{t('cogitaViewsStats.progress.th.last')}</th></tr></thead>
              <tbody>
                {learners.map((l) => {
                  const all = statsOf(statsFor(l.row.progress));
                  const share = all.cards === 0 ? 0 : all.known / all.cards;
                  return (
                    <tr key={l.id} data-learner-row={l.id}>
                      <td><button type="button" className="cg-ref" onClick={() => go(chosen, 'osoba', l.id)} data-learner-open={l.id}>{l.name}</button></td>
                      <td><Bar value={share} /> {t('cogitaViewsStats.progress.ofTotal', { count: all.known, total: all.cards })}</td>
                      <td>{all.learning}</td>
                      <td>{all.unseen}</td>
                      <td>{all.answers}</td>
                      <td>{all.msTotal === 0 ? '—' : spanText(all.msTotal)}</td>
                      <td>{all.msPerAnswer === null ? '—' : spanText(all.msPerAnswer)}</td>
                      <td>{fmtDate(new Date(l.row.lastAt), { day: '2-digit', month: '2-digit', year: 'numeric' }, t.lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2026-10-31 — wer welches Thema kann (Tematy × uczący się). */}
      {section === 'topics' && <ClassKnowledge lib={lib} cards={shown} learners={learners} part="topics" />}

      {/* 2026-11-01 — je Frage über alle: wo die Klasse scheitert, wie viele Versuche, Podpowiedzi, die häufigste falsche Antwort. */}
      {section === 'questions' && <section className="cg-card" data-class-questions=""><ClassQuestions cards={shown} learners={learners} /></section>}

      {/* Antworten aller je Tag, das Schwerste, was die Wege der Abläufe taten. */}
      {section === 'activity' && <ClassKnowledge lib={lib} cards={shown} learners={learners} part="activity" />}

      {/* 2026-11-01 — wer was kann, auf der Karte des Kurses (Ideen unter Lektionen): alle zusammen, oder eine Person. */}
      {section === 'map' && <section className="cg-card" data-class-quilt=""><ClassMaps cards={cards} learners={learners} /></section>}
    </div>
  );
}

type PersonSection = 'overview' | 'questions' | 'answers' | 'badges' | 'map';

/** EINE PERSON auf eigener Seite: dieselben Diagramme, die sie selbst sieht, ihre Fragen, Antworten, Abzeichen, Mapa — ◀ ▶ zur nächsten. */
function LearnerPage({ one, at, all, cards, shown, statsFor, back, scope, model, onModel, open }: {
  one: ClassLearner;
  at: number;
  all: readonly ClassLearner[];
  cards: readonly Card[];
  shown: readonly Card[];
  statsFor: (progress: Answers) => readonly CardStat[];
  back: ReactNode;
  scope: Scope;
  model: Model;
  onModel: (m: Model) => void;
  open: (id: string) => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  const quilts = useQuiltViews();
  const rewards = useBaseRewards();
  const sections: PersonSection[] = ['overview', 'questions', 'answers', 'badges', ...(quilts.length > 0 ? ['map' as const] : [])];
  const [section, setSection] = useSection<PersonSection>('person', sections, 'overview');
  const prev = all[at - 1];
  const next = all[at + 1];
  const stats = statsOf(statsFor(one.row.progress));
  return (
    <div className="cg" data-learner-page={one.id}>
      <div className="cg-progress-personhead">
        {back}
        <span className="cg-row">
          <button type="button" className="wk-btn wk-btn-line is-small" disabled={prev === undefined} onClick={() => prev !== undefined && open(prev.id)} data-learner-prev="">{t('cogitaViewsStats.progress.prev')}</button>
          <span className="cg-muted">{t('cogitaViewsStats.progress.personOf', { n: at + 1, total: all.length })}</span>
          <button type="button" className="wk-btn wk-btn-line is-small" disabled={next === undefined} onClick={() => next !== undefined && open(next.id)} data-learner-next="">{t('cogitaViewsStats.progress.next')}</button>
        </span>
      </div>
      <div className="cg-card" data-learner-overall="">
        <strong className="cg-progress-name">{one.name}</strong>
        <Bar value={stats.cards === 0 ? 0 : stats.known / stats.cards} />
        <span className="cg-muted">
          {t('cogitaViewsStats.progress.summary', { known: stats.known, cards: stats.cards, learning: stats.learning, unseen: stats.unseen, time: stats.msTotal === 0 ? '—' : spanText(stats.msTotal) })}
          {' · '}{t('cogitaViewsStats.progress.lastActive', { date: fmtDate(new Date(one.row.lastAt), { day: '2-digit', month: '2-digit', year: 'numeric' }, t.lang) })}
        </span>
      </div>
      <Sections mark="person" now={section} onPick={setSection} options={sections.map((s) => ({ value: s, label: t(`cogitaViewsStats.progress.sec.${s}`) }))} />
      {section === 'overview' && <KnowledgeStats lib={lib} cards={shown} answers={one.answers} spacing={one.spacing} />}
      {section === 'questions' && (
        <section className="cg-card">
          <StatsControls scope={scope} model={model} onModel={onModel} />
          <QuestionTable stats={statsFor(one.row.progress)} />
        </section>
      )}
      {/* 2026-11-01 — was er geantwortet hat, Antwort für Antwort. */}
      {section === 'answers' && <section className="cg-card" data-learner-answers={one.id}><AnswerLog progress={one.row.progress} cards={cards} shown={shown} /></section>}
      {/* 2026-11-05 (Prompt 17) — seine Abzeichen und Stufen: dieselbe Seite, die er selbst sieht, ohne Handlungen. */}
      {section === 'badges' && (
        <section className="cg-card" data-learner-badges={one.id}>
          <BadgesPage readOnly rules={rewards.rules} answers={one.row.progress.answers} values={one.row.progress.values} rename={rename} lang={baseLang(lib)} title={rewardWords(baseLang(lib)).titleOf(one.name)} />
        </section>
      )}
      {/* 2026-11-01 — und seine Mapa postępów (ohne „Ćwicz to" — üben kann nur er selbst). */}
      {section === 'map' && <section className="cg-card" data-learner-quilt={one.id}><QuiltMaps cards={cards} answers={one.answers} spacing={one.spacing} /></section>}
    </div>
  );
}

/* -- 2026-10-27: Statystyki — zakres, sposób liczenia, pytanie po pytaniu ------------------------------------------ */

interface Scope {
  readonly id: string;
  readonly set: (id: string) => void;
  /** Die Karten der gewählten Powtórka — `null`: die ganze Baza. */
  readonly cards: readonly Card[] | null;
}

/** Der Zakres: die ganze Baza oder eine Powtórka (das, was man jemandem gegeben hat). */
function useScope(all: readonly Card[] | null): Scope {
  const { lib } = useCtx();
  const [id, setId] = useState('');
  const planned = useAsync(id === '' || all === null ? null : () => planFor(lib, id, null, 'stats').then((r) => r.plan?.cards ?? []), [lib, lib.revision, id, all === null]);
  return { id, set: setId, cards: id === '' ? null : planned ?? null };
}

const MODEL_KEY = 'cg-progress-model';

/** Der Sposób liczenia — gemerkt in diesem Browser (eine Bequemlichkeit, kein Zustand). */
function useModel(): [Model, (m: Model) => void] {
  const [model, setModel] = useState<Model>(() => {
    try { const v = window.localStorage.getItem(MODEL_KEY); return MODELS.some((m) => m.id === v) ? v as Model : 'memory'; } catch { return 'memory'; }
  });
  const set = (m: Model) => { setModel(m); try { window.localStorage.setItem(MODEL_KEY, m); } catch { /* bez pamięci */ } };
  return [model, set];
}

function StatsControls({ scope, model, onModel }: { scope: Scope; model: Model; onModel: (m: Model) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const revisions = lib.docs('revision');
  return (
    <div className="cg cg-stats-controls">
      <div className="cg-row">
        <label className="wk-field"><span>{t('cogitaViewsStats.progress.scope')}</span>
          <select value={scope.id} onChange={(e) => scope.set(e.target.value)} data-stats-scope="">
            <option value="">{t('cogitaViewsStats.progress.wholeBase')}</option>
            {revisions.map((r) => <option key={r.id} value={r.id}>{t('cogitaViewsStats.progress.revision', { name: String(r.data.name ?? t('cogitaViewsStats.progress.revisionDefault')) })}</option>)}
          </select>
        </label>
        <div className="wk-field"><span>{t('cogitaViewsStats.progress.whenKnows')}</span>
          <div className="cg-chips" role="radiogroup" aria-label={t('cogitaViewsStats.progress.model')}>
            {MODELS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === model} className={`cg-chip${m.id === model ? ' is-on' : ''}`} data-model={m.id} onClick={() => onModel(m.id)}>{m.label}</button>)}
          </div>
        </div>
      </div>
      <span className="cg-muted">{MODELS.find((m) => m.id === model)?.says}</span>
    </div>
  );
}

/** Für sich selbst: dieselben Zahlen, aus den eigenen Antworten. */
function Stats({ cards, progress }: { cards: readonly Card[]; progress: Answers }) {
  const t = useT();
  const { lib } = useCtx();
  const rename = useMemo(() => renamer(lib.merges()), [lib]);
  const scope = useScope(cards);
  const [model, setModel] = useModel();
  const shown = scope.cards ?? cards;
  const stats = cardStats(shown, cards, (card) => answersOf(progress, card.key, card.fingerprint, rename), model, lib.dependencies(), Date.now(), spacingFor(lib, { progress }));
  const all = statsOf(stats);
  return (
    <div className="cg">
      <StatsControls scope={scope} model={model} onModel={setModel} />
      <span className="cg-muted" data-own-summary={all.known}>{t('cogitaViewsStats.progress.summary', { known: all.known, cards: all.cards, learning: all.learning, unseen: all.unseen, time: all.msTotal === 0 ? '—' : spanText(all.msTotal) })}{all.msPerAnswer === null ? '' : t('cogitaViewsStats.progress.perAnswer', { span: spanText(all.msPerAnswer) })}</span>
      <QuestionTable stats={stats} />
    </div>
  );
}

/**
 * 2026-10-30 — WPIS PO WPISIE: seine Kenntnis aus den Karten, die ihn prüfen (gewogen; nur beantwortete zählen), und
 * mit dem, co na nim buduje (A.3) — die Zahl, die widoki i powtórki widzą („Filtr znajomości"). Das Schwächste zuerst.
 */
function ItemTable({ cards, learner, rename }: { cards: readonly Card[]; learner: Learner; rename: ((key: string) => string) | undefined }) {
  const t = useT();
  const { lib } = useCtx();
  const now = Date.now();
  const fp = new Map(cards.map((c) => [c.key, c.fingerprint]));
  const g = gaugeFromMarks(cards, (key) => learner.marks(key, fp.get(key), rename), lib.dependencies(), now, undefined, spacingFor(lib, learner));
  const rows = [...g.testing.entries()].filter(([id]) => lib.entity(id) !== undefined).map(([id, tests]) => ({
    id, own: ownKnowness(g, id), total: itemKnowness(g, id), answered: tests.filter((x) => g.states.has(x.key)).length, all: tests.length, due: itemDue(g, id)
  }));
  rows.sort((a, b) => (a.answered === 0 ? 1 : 0) - (b.answered === 0 ? 1 : 0) || a.total - b.total);
  if (rows.length === 0) return <span className="cg-muted">{t('cogitaViewsStats.progress.noItems')}</span>;
  return (
    <div className="cg-table-wrap">
      <table className="cg-table cg-stats-table" data-item-stats={rows.length}>
        <thead><tr><th>{t('cogitaViewsStats.progress.th.entry')}</th><th>{t('cogitaViewsStats.progress.th.fromCards')}</th><th>{t('cogitaViewsStats.progress.th.withBuilt')}</th><th>{t('cogitaViewsStats.progress.th.answered')}</th><th>{t('cogitaViewsStats.progress.th.due')}</th></tr></thead>
        <tbody>
          {rows.slice(0, 300).map((r) => (
            <tr key={r.id} className={r.total >= KNOWN ? 'is-known' : r.answered > 0 ? 'is-learning' : 'is-unseen'}>
              <td className="cg-stats-q"><EntityTitle lib={lib} id={r.id} /></td>
              <td>{r.answered === 0 ? '—' : percent(shareOf(r.own))}</td>
              <td>{r.total === 0 && r.answered === 0 ? '—' : percent(shareOf(r.total))}</td>
              <td>{t('cogitaViewsStats.progress.ofTotal', { count: r.answered, total: r.all })}</td>
              <td>{r.due === null ? '—' : fmtDate(new Date(r.due), { dateStyle: 'short', timeStyle: 'short' }, t.lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 300 && <span className="cg-muted">{t('cogitaViewsStats.progress.shown300', { count: rows.length })}</span>}
    </div>
  );
}

/**
 * PYTANIE PO PYTANIU: wie oft, wie oft richtig, wie lange je Antwort, wann zuletzt, die Kenntnis jetzt, wie lange sie
 * hält (Trwałość) und was in einer Woche bleibt — das Schwächste zuerst.
 */
function QuestionTable({ stats }: { stats: readonly CardStat[] }) {
  const t = useT();
  const { lib } = useCtx();
  /* 2026-11-01 — die Frage mit ihren Wzory (der Name eines Eintrags ebenso). */
  const name = (id: string) => entityNameTex(lib, id);
  const ordered = [...stats].sort((a, b) => Number(a.known) - Number(b.known) || a.now - b.now);
  if (ordered.length === 0) return <span className="cg-muted">{t('cogitaViewsStats.progress.noCards')}</span>;
  return (
    <div className="cg-table-wrap">
      <table className="cg-table cg-stats-table" data-question-stats={ordered.length}>
        <thead><tr><th>{t('cogitaViewsStats.progress.th.question')}</th><th>{t('cogitaViewsStats.progress.th.answers')}</th><th>{t('cogitaViewsStats.progress.th.right')}</th><th>{t('cogitaViewsStats.progress.th.perAnswer')}</th><th>{t('cogitaViewsStats.progress.th.last')}</th><th>{t('cogitaViewsStats.progress.th.now')}</th><th>{t('cogitaViewsStats.progress.th.holds')}</th><th>{t('cogitaViewsStats.progress.th.inWeek')}</th><th>{t('cogitaViewsStats.progress.th.knows')}</th></tr></thead>
        <tbody>
          {ordered.slice(0, 300).map((s) => (
            <tr key={s.card.key} className={s.known ? 'is-known' : s.seen ? 'is-learning' : 'is-unseen'}>
              <td className="cg-stats-q"><TexText text={cardLine(s.card, name)} /></td>
              <td>{s.answers}</td>
              <td>{s.answers === 0 ? '—' : `${s.right} (${percent(s.share ?? 0)})`}</td>
              <td>{s.msAvg === null ? '—' : spanText(s.msAvg)}</td>
              <td>{s.lastAt === null ? '—' : fmtDate(new Date(s.lastAt), { day: '2-digit', month: '2-digit', year: 'numeric' }, t.lang)}</td>
              <td>{s.seen ? percent(shareOf(s.now)) : '—'}</td>
              <td>{holdsText(s.holdsHours)}</td>
              <td>{s.seen ? percent(shareOf(s.inWeek)) : '—'}</td>
              <td>{s.known ? t('cogitaViewsStats.progress.yes') : s.seen ? t('cogitaViewsStats.progress.notYet') : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {ordered.length > 300 && <span className="cg-muted">{t('cogitaViewsStats.progress.shown300', { count: ordered.length })}</span>}
    </div>
  );
}
