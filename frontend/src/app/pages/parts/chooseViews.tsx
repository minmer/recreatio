/**
 * DIE ANSICHT DES BAUSTEINS „WYBÓR NAUKI" (`choose.tsx`, `cogita-choose`) — erst geladen, wenn eine Seite ihn zeigt. Liest die Baza so,
 * wie dieser Leser sie lesen darf (`cogita/pageBase.ts`; sonst der Satz „kein Zugang"), lernt als die Person der Seite
 * (`pageLearner.tsx`) und zeigt die WEGE DES LERNENS als grosse, unterscheidbare Karten:
 *
 * <code>
 *   Karte      (2026-12-13 U: Zeichen statt Sätze) das Zeichen der Art in ihrer Farbe · die Nummer · ⓘ · der Titel · Ring und Sterne
 *              (★ begonnen, ★★ zu Ende, ★★★ Themen sitzen) · EIN Knopf ▶ — er ist die ganze Karte; hoch: dazu der eigene Satz
 *   ⓘ          die Art, die Rolle, der Satz, warum als Nächster, was man tut, wie gross er ist, wie er zu den ANDEREN Wegen steht
 *              (gemeinsame Türme, aus den Daten), der eigene Stand; „Powtórka" einer gehörten Geschichte
 *   Übersicht  Zeichen und Zahlen: Kenntnis aller Themen (Ring), ★ n/m, ✓ ganze Wege, ▶ der nächste Weg (`nextWay`), Punkte (hoch)
 *   Klick      der Weg im ganzen Fenster (`cogita/choose/ChooseStage.tsx`): oben nur ‹ · ein Wechsel der Wege (Liste) · Bildschirm · ×
 *   Sitzung    (2026-12-21) eine vorbereitete Fragenrunde (`playViews.tsx`, `Play`): im Fenster die Wahl, allein oder mit einer Gruppe;
 *              das Spiel öffnet sein eigenes Fenster darüber; was man ALLEIN antwortet, zählt für den Lernenden
 *   verlassen  ein Odcinek / Arkusz bleibt offen (unten ein kleiner Chip „zurück ins Fenster"; der Ton spielt weiter, der Inhalt wird
 *              nie neu gezeichnet — sein Knoten wandert zwischen Fenster und Ablage); die Karte schliesst
 * </code>
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT, type T } from '../../core/i18n';
import { answersArea } from '../../cogita/answersTo';
import { catalogOf, nextWay, relationsOf, resolveWays, staysOpen, WAY_ICON as KIND_ICON, waysStored, type Active, type NextWhy, type Way, type WayKind } from '../../cogita/choose/chooseModel';
import { factsOf, summaryOf, type LearnerView, type SessionPool, type WayFact, type WaysSummary } from '../../cogita/choose/wayFacts';
import type { Learner } from '../../cogita/learn';
import { useTeachChoice } from '../../cogita/lesson/teachChoice';
import { usePageBase } from '../../cogita/pageBase';
import { LearnerLine, usePageLearner } from '../../cogita/pageLearner';
import { usePageRewards } from '../../cogita/pageRewards';
import { RewardBoard } from '../../cogita/RewardViews';
import { rewardsFor, type RewardRules } from '../../cogita/rewards';
import type { CardSet, CogitaLibrary } from '../../cogita/store';
import { CogitaContext, useAsync, type CogitaCtx } from '../../cogita/ui';
import { PictureView } from '../../cogita/worksheet/run/LabBits';
import { MapFullLeave } from '../../cogita/worldmap/mapCore';
import { MapStart } from '../mapStart';
import { InFullFrame } from '../../ui/FullFrame';
import { Icon } from '../../ui/icons';
import { later } from '../../ui/later';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { useMotion } from '../../ui/motion';
import { isTall, partSize, type PartContext } from '../part';
import type { ChooseConfig } from './choose';
import { playRead, type PlayConfig } from './play';
import { goWord, Stars, stateLine, wayLabel, wayTitle, WayRing } from '../../cogita/choose/WayBits';
import { EpisodeFactsView } from '../../cogita/episode/EpisodeFactsView';
import '../../cogita/choose/choose.css';

export { goWord, Stars, stateLine, wayLabel, wayTitle, WayRing };

const ViewView = later(() => import('./viewViews').then((m) => m.ViewView));
const Play = later(() => import('./playViews').then((m) => m.Play));
const ChooseStage = later(() => import('../../cogita/choose/ChooseStage').then((m) => m.ChooseStage), null);
const WayContent = later(() => import('../../cogita/choose/ChooseStage').then((m) => m.WayContent));

/** Ein Weg „Sitzung" als Einstellung des Bausteins `cogita-play`: sein Titel und die Baza dieses Bausteins. */
export const sessionConfig = (way: Way, library: string): PlayConfig => playRead({ ...way.setting.settings, title: wayTitle(way), library });

/** Die Sitzung im Fenster: ihr Titel, der Satz des Besitzers, dann allein oder mit einer Gruppe. */
function SessionWay({ way, library, lib, moduleId, learner }: { way: Way; library: string; lib: CogitaLibrary; moduleId: string; learner: Learner | null }) {
  const config = useMemo(() => sessionConfig(way, library), [way, library]);
  const t = useT();
  return (
    <div className="cg cg-stage-content cg-way-session" data-choose-full="session" data-choose-full-item={way.id}>
      <h2 className="wk-card-title">{config.title}</h2>
      <p>{way.setting.text || t('cogitaChoose.says.session')}</p>
      <Play lib={lib} config={config} moduleId={moduleId} slot={way.id} learner={learner} />
    </div>
  );
}

/* -- Das Info-Fenster ------------------------------------------------------------------------------------------------------------- */

/** Die Sätze über die Beziehungen eines Weges zu den anderen (aus `relationsOf`). */
export function relationLines(t: T, facts: readonly WayFact[], i: number): { readonly other: number; readonly text: string; readonly shared: number }[] {
  const kinds = facts.map((f) => f.way.kind);
  const me = kinds[i]!;
  return relationsOf(facts.map((f) => f.topics), kinds, i).map((r) => {
    const other = facts[r.other]!;
    const name = wayTitle(other.way);
    const ok = other.way.kind as WayKind;
    if (r.by === 'groups') return { other: r.other, shared: r.shared, text: r.shared === 0 ? t(`cogitaChoose.rel.none.${ok}`, { name }) : t('cogitaChoose.rel.groups', { count: r.shared, name }) };
    if (r.shared === 0) return { other: r.other, shared: 0, text: t(`cogitaChoose.rel.none.${ok}`, { name }) };
    if (r.total > 0 && (me === 'world') !== (ok === 'world')) return { other: r.other, shared: r.shared, text: t(`cogitaChoose.rel.${me}.${ok}`, { shared: r.shared, count: r.total, name }) };
    return { other: r.other, shared: r.shared, text: t(`cogitaChoose.rel.${me}.${ok}`, { count: r.shared, name }) };
  });
}

/** Der Inhalt von ⓘ — ohne das Fenster drumherum (so lässt er sich ohne Browser zeichnen). */
export function WayInfoBody({ facts, i, next = null }: { facts: readonly WayFact[]; i: number; next?: NextWhy | null }) {
  const t = useT();
  const f = facts[i];
  if (f === undefined) return null;
  const kind = f.way.kind;
  const rel = relationLines(t, facts, i);
  const size: string[] = [];
  if (f.size.towers > 0) size.push(t(kind === 'world' ? 'cogitaChoose.info.towersMap' : 'cogitaChoose.info.towers', { count: f.size.towers }));
  if (f.size.questions > 0) size.push(t('cogitaChoose.info.questions', { count: f.size.questions }));
  if (f.size.steps !== undefined) size.push(t('cogitaChoose.info.steps', { count: f.size.steps }));
  if (f.size.segments !== undefined && f.size.segments > 0) size.push(t('cogitaChoose.info.segments', { count: f.size.segments }));
  if (f.size.seconds !== undefined) size.push(t('cogitaChoose.info.minutes', { count: Math.max(1, Math.round(f.size.seconds / 60)) }));
  if (f.size.asks !== undefined && f.size.asks > 0) size.push(t('cogitaChoose.info.asks', { count: f.size.asks }));
  if (f.size.checkpoints !== undefined && f.size.checkpoints > 0) size.push(t('cogitaChoose.info.checkpoints', { count: f.size.checkpoints }));
  if (f.size.phases !== undefined) size.push(t('cogitaChoose.info.phases', { count: f.size.phases }));
  if (f.size.tasks !== undefined) size.push(t('cogitaChoose.info.tasks', { count: f.size.tasks }));
  const linked = rel.some((r) => r.shared > 0);
  return (
    <div className={`cg-way-info-body is-${kind}`} data-way-info={f.way.key}>
      <p className="cg-way-info-kicker"><Icon name={KIND_ICON[kind]} />{t(`cogitaChoose.kind.${kind}`)} · {t('cogitaChoose.info.order', { n: i + 1, count: facts.length })}{f.way.setting.role !== '' && <> · {f.way.setting.role}</>}</p>
      {/* 2026-12-13 (U) — was früher auf der Karte stand: der Satz (des Besitzers oder der Art) und warum dieser Weg als Nächster. */}
      <p className="cg-way-info-says" data-way-info-says="">{f.way.setting.text || t(`cogitaChoose.says.${kind}`)}</p>
      {next !== null && <p className="cg-way-why" data-way-info-next={next}><Icon name="bolt" />{t(`cogitaChoose.next.${next}`)}</p>}
      <h3 className="cg-way-info-h">{t('cogitaChoose.info.whatH')}</h3>
      <p data-way-info-what="">{t(`cogitaChoose.info.what.${kind}`)}</p>
      <h3 className="cg-way-info-h">{t('cogitaChoose.info.doH')}</h3>
      <p>{t(`cogitaChoose.info.do.${kind}`)}</p>
      {size.length > 0 && <ul className="cg-way-info-size" data-way-info-size="">{size.map((s) => <li key={s}>{s}</li>)}</ul>}
      {f.story !== undefined && <EpisodeFactsView facts={f.story} />}
      {facts.length > 1 && (
        <>
          <h3 className="cg-way-info-h">{t('cogitaChoose.info.relH')}</h3>
          {rel.length === 0 ? <p className="wk-card-muted" data-way-info-norel="">{t('cogitaChoose.info.noRel')}</p> : (
            <ul className="cg-way-info-rel">{rel.map((r) => <li key={r.other} data-way-rel={facts[r.other]!.way.key} data-way-rel-shared={r.shared}>{r.text}</li>)}</ul>
          )}
          {linked && <p className="cg-way-info-same" data-way-info-same="">{t('cogitaChoose.info.same')}</p>}
        </>
      )}
      <h3 className="cg-way-info-h">{t('cogitaChoose.info.youH')}</h3>
      <p className="cg-way-info-you"><Stars n={f.stars} /> {stateLine(t, f)}</p>
      <p className="wk-card-muted">{t('cogitaChoose.info.starsSay')}</p>
    </div>
  );
}

/** Die Knöpfe unter ⓘ: los (der eine Knopf der Karte) — und „Powtórka" einer zu Ende gehörten Geschichte (stand früher auf der Karte). */
export function WayInfoActions({ f, onOpen }: { f: WayFact; onOpen: (key: string, revision?: boolean) => void }) {
  const t = useT();
  return (
    <div className="wk-actions">
      <button type="button" className="wk-btn" onClick={() => onOpen(f.way.key)} data-way-info-go=""><Icon name="play" />{goWord(t, f)}</button>
      {f.way.kind === 'episode' && f.progress.done && (
        <button type="button" className="wk-btn wk-btn-line" title={t('cogitaEpisode.revisionHint')} onClick={() => onOpen(f.way.key, true)} data-way-revision={f.way.key}>{t('cogitaEpisode.revision')}</button>
      )}
    </div>
  );
}

/* -- Der Baustein ------------------------------------------------------------------------------------------------------------------ */

/** Die Regel der Punkte: die genannte — sonst die eines Bausteins „Punkty i seria" der Seite — sonst die eigene der Baza, falls sie eine hat. */
function useWayRules(lib: CogitaLibrary | null | undefined, chosen: string): RewardRules | null {
  const fromPage = usePageRewards(lib?.libraryId ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- neu mit der Baza
  const own = useMemo(() => {
    if (lib == null) return null;
    const docs = lib.docs('reward');
    if (chosen !== '') { const r = rewardsFor(docs, chosen, null); if (r.id !== null) return r.rules; }
    const setting = lib.settings().rewards ?? null;
    return docs.length === 0 && setting === null ? null : rewardsFor(docs, null, setting).rules;
  }, [lib, lib?.revision, chosen]);
  return chosen !== '' && own !== null ? own : fromPage ?? own;
}

export function ChooseView({ config, ctx }: { config: ChooseConfig; ctx: PartContext }) {
  const { lib, ctx: cg } = usePageBase(config.library);
  const visitor = usePageLearner(lib, answersArea(config.answers));
  const cards = useAsync(lib == null ? null : () => lib.cards(), [lib, lib?.revision]);
  const rules = useWayRules(lib, config.rewards);
  return <ChooseBody config={config} ctx={ctx} lib={lib} cg={cg} learner={visitor.learner} cards={cards ?? null} rules={rules}
    line={lib == null ? null : <LearnerLine learner={visitor} lib={lib} />} />;
}

/** Solange es steht, gilt der Knoten als Ziel: der Inhalt eines Weges wandert dorthin (Fenster oder Ablage). */
function useHost(): HTMLDivElement | null {
  const [host] = useState<HTMLDivElement | null>(() => {
    if (typeof document === 'undefined') return null;
    const made = document.createElement('div');
    made.className = 'cg-way-host';
    return made;
  });
  useEffect(() => () => { host?.remove(); }, [host]);
  return host;
}

/** Der Baustein mit gegebener Baza, Karten und Lernendem — so lässt er sich ohne Dienst zeichnen (`app-learn-choice-check.mjs`). */
export function ChooseBody({ config, ctx, lib, cg, learner, cards, rules = null, line, initial = null, writes, sessionPools }: {
  config: ChooseConfig; ctx: PartContext; lib: CogitaLibrary | null | undefined; cg: CogitaCtx | null;
  learner: (Learner | (LearnerView & { subscribe?: (f: () => void) => () => void })) | null;
  cards: Pick<CardSet, 'cards' | 'context'> | null;
  rules?: RewardRules | null;
  line: ReactNode;
  /** Was gleich offen ist (nur Prüfungen): der Weg und ob im ganzen Fenster. */
  initial?: (Active & { readonly stage?: boolean; readonly info?: boolean }) | null;
  /** Wer die Baza schreibt, sieht fehlende Wege gemeldet (Vorgabe: `lib.writes`). */
  writes?: boolean;
  /** Die Fragen der Sitzungen, schon gerechnet (nur Prüfungen). */
  sessionPools?: ReadonlyMap<string, SessionPool>;
}) {
  const t = useT();
  const motion = useMotion();
  const [active, setActive] = useState<Active | null>(initial === null ? null : { key: initial.key, ...(initial.revision === true ? { revision: true } : {}) });
  const [stage, setStage] = useState(initial?.stage ?? (initial !== null));
  const [leaving, setLeaving] = useState(false);
  const [info, setInfo] = useState<string | null>(initial?.info === true ? initial.key : null);
  const [finish, setFinish] = useState<{ readonly key: string; readonly before: WayFact; readonly after: WayFact } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => (learner === null || learner.subscribe === undefined ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);

  const teaching = useTeachChoice(lib?.libraryId ?? '') === 'lead';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- neu mit der Baza
  const resolved = useMemo(() => (lib == null ? null : resolveWays(config.ways, catalogOf(lib), teaching)), [lib, lib?.revision, config.ways, teaching]);
  /* Woraus die Sitzungen schöpfen — nur gerechnet, wenn es eine gibt. */
  const sessionWays = resolved?.ways.filter((w) => w.kind === 'session') ?? [];
  const pools = useAsync(lib == null || cards === null || sessionWays.length === 0 ? null : async () => {
    const { poolOf } = await import('../../cogita/play/playModel');
    const one = async (w: Way): Promise<readonly [string, SessionPool]> => {
      const c = sessionConfig(w, config.library);
      return [w.key, { cards: (await poolOf(lib, c, '').catch(() => null))?.cards ?? [], count: c.count }];
    };
    return new Map(await Promise.all(sessionWays.map(one)));
  }, [lib, lib?.revision, cards === null, waysStored(sessionWays.map((w) => w.setting))]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- neu mit der Baza, den Karten und jedem Stand des Lernenden (`tick`)
  const facts = useMemo(() => (lib == null || resolved === null ? null : factsOf(lib, resolved.ways, cards, learner, undefined, sessionPools ?? pools ?? undefined)), [lib, lib?.revision, resolved, cards, learner, tick, pools]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const summary = useMemo<WaysSummary | null>(() => (facts === null ? null : summaryOf(facts, cards, learner)), [facts, cards, learner, tick]);

  /* Der Inhalt des offenen Weges hängt an einem eigenen Knoten: im Fenster oder in der Ablage — nie neu gezeichnet. */
  const host = useHost();
  const [stageBody, setStageBody] = useState<HTMLDivElement | null>(null);
  const dockSlot = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (host === null) return;
    /* Das Fenster steht noch nicht (sein Teil lädt): der Inhalt bleibt, wo er ist. */
    const target = stage ? stageBody : dockSlot.current;
    if (target !== null && host.parentNode !== target) target.appendChild(host);
    else if (target === null && !stage) host.remove();
  });

  /* Beim Öffnen eines Weges sein Stand (`opened`) — wird er danach zu Ende, die Feier mit dem, was seither dazukam. */
  const opened = useRef<WayFact | null>(null);
  const last = useRef<WayFact | null>(null);
  const activeFact = active === null || facts === null ? undefined : facts.find((f) => f.way.key === active.key);
  useEffect(() => {
    if (activeFact === undefined) { opened.current = null; last.current = null; return; }
    /* Die Fragen der Sitzung laden (noch einmal): ohne sie sähe ein gekonnter Weg aus, als würde er gerade erst fertig. */
    if (activeFact.way.kind === 'session' && pools == null && sessionPools === undefined) return;
    if (last.current === null || last.current.way.key !== activeFact.way.key) { opened.current = activeFact; last.current = activeFact; setFinish(null); return; }
    if (!last.current.progress.done && activeFact.progress.done) setFinish({ key: activeFact.way.key, before: opened.current ?? last.current, after: activeFact });
    last.current = activeFact;
  }, [activeFact]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Das Fenster schon laden, wenn die Hand zu einem Weg geht (nicht mit jeder Seite). */
  const preload = () => { void import('../../cogita/choose/ChooseStage').catch(() => undefined); };

  const title = config.title;
  if (lib === undefined) return <>{title !== '' && <h2 className="wk-card-title">{title}</h2>}<Loading /></>;
  if (lib === null || cg === null || facts === null || resolved === null) {
    return <>{title !== '' && <h2 className="wk-card-title">{title}</h2>}<p className="wk-card-muted" data-choose-closed="">{t('moduleDataCogita.v.closed')}</p></>;
  }

  const owner = writes ?? lib.writes;
  const strip = ctx.size.height === 'strip' && ctx.whole !== true;
  const tall = isTall(ctx);
  const narrow = ctx.size.width === 'narrow';
  const next = nextWay(facts.map((f) => ({ kind: f.way.kind, progress: f.progress })));
  const indexOf = (key: string) => facts.findIndex((f) => f.way.key === key);

  const exitScreen = () => { if (typeof document !== 'undefined' && document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined); };
  const open = (key: string, revision = false) => { setActive({ key, ...(revision ? { revision: true } : {}) }); setStage(true); setLeaving(false); setInfo(null); };
  const closeNow = () => {
    exitScreen();
    setStage(false);
    setLeaving(false);
    setFinish(null);
    /* Die Karte und die Sitzung kehren nicht in die Ablage zurück: sie haben ihr eigenes Spiel. */
    setActive((a) => { const kind = facts.find((f) => f.way.key === a?.key)?.way.kind; return kind !== undefined && !staysOpen(kind) ? null : a; });
  };
  const leave = () => {
    if (!stage || leaving) return;
    if (motion === 'off' || typeof window === 'undefined') { closeNow(); return; }
    setLeaving(true);
    window.setTimeout(closeNow, motion === 'reduced' ? 140 : 220);
  };
  const stop = () => { setActive(null); setStage(false); setFinish(null); };

  const activeIndex = active === null ? -1 : indexOf(active.key);
  const activeWay = activeIndex < 0 ? null : facts[activeIndex]!;
  const content = activeWay === null ? null : activeWay.way.kind === 'world' ? (
    /* Die Welt in ihrem eigenen Spiel im Fenster; ihr × / Esc verlässt das Fenster. 2026-12-25 — the learner chose it: it opens at once
       (`MapStart` 'open'), never the start card of a page module (`pages/mapStart.ts`). */
    <MapStart.Provider value="open">
      <MapFullLeave.Provider value={leave}>
        <div className="cg-choose-world" data-choose-world={activeWay.way.id}>
          <ViewView config={{ title: '', library: config.library, view: activeWay.way.id, mode: 'krajobraz', answers: config.answers, rewards: config.rewards, switching: false }}
            ctx={{ moduleId: `${ctx.moduleId}-world`, size: partSize({ colSpan: 6, rowSpan: 5 }), whole: true }} />
        </div>
      </MapFullLeave.Provider>
    </MapStart.Provider>
  ) : activeWay.way.kind === 'session' ? (
    <SessionWay key={activeWay.way.key} way={activeWay.way} library={config.library} lib={lib} moduleId={ctx.moduleId} learner={learner as Learner | null} />
  ) : (
    <InFullFrame.Provider value>
      <WayContent key={`${activeWay.way.key}:${active?.revision === true ? 'r' : ''}`} lib={lib} learner={learner as Learner | null} way={activeWay.way} revision={active?.revision === true} onClose={leave} />
    </InFullFrame.Provider>
  );
  const nextAfter = finish === null ? null : nextWay(facts.map((f) => ({ kind: f.way.kind, progress: f.progress })), indexOf(finish.key));

  const missingNote = owner && resolved.missing.length > 0 && (
    <ul className="cg-ways-missing" data-choose-missing={resolved.missing.length}>
      {resolved.missing.map((m) => (
        <li key={m.at} className="wk-error" data-choose-missing-at={m.at}>
          {m.reason === 'gone' ? t('cogitaChoose.view.gone', { n: m.at + 1, ref: m.setting.ref }) : t(`cogitaChoose.view.none.${m.setting.kind}`, { n: m.at + 1 })}
        </li>
      ))}
    </ul>
  );

  /*
   * 2026-12-13 (U, Eigentümer: „zu viel Information — ein Zeichen statt dessen") — EINE KARTE = das Zeichen der Art, die Nummer, der
   * Titel, der Ring mit den Sterne(n) und EIN Knopf ▶ (er ist die ganze Karte); alles andere — der Satz der Art oder des Besitzers,
   * die Grösse, „wo du stehst", die Beziehungen, warum dieser Weg als Nächster — steht hinter ⓘ. Hoch: der eigene Satz bleibt sichtbar.
   */
  const card = (f: WayFact, i: number) => {
    const isNext = next?.index === i;
    const own = f.way.setting.text;
    const name = wayTitle(f.way);
    const go = goWord(t, f);
    const kindWord = t(`cogitaChoose.kind.${f.way.kind}`);
    return (
      <article key={f.way.key} className={`cg-way is-${f.way.kind}${f.progress.done ? ' is-done' : ''}${isNext ? ' is-next' : ''}${f.way.cover === undefined ? '' : ' has-cover'}`}
        data-way={f.way.key} data-way-kind={f.way.kind} data-way-n={i + 1}>
        {f.way.cover !== undefined && <PictureView picture={f.way.cover} className="cg-way-cover" />}
        <span className="cg-way-icon" title={kindWord}><Icon name={KIND_ICON[f.way.kind]} label={kindWord} /></span>
        <span className="cg-way-n" title={wayLabel(t, f.way, i)} aria-hidden="true">{i + 1}</span>
        <button type="button" className="cg-way-infobtn" onClick={() => setInfo(f.way.key)} aria-label={t('cogitaChoose.info.open', { name })} title={t('cogitaChoose.info.open', { name })} data-way-info-open={f.way.key}>
          <Icon name="info" />
        </button>
        <strong className="cg-way-name">{name}</strong>
        {tall && own !== '' && <span className="cg-way-says">{own}</span>}
        <span className="cg-way-foot" title={stateLine(t, f)}>
          <WayRing share={f.progress.share} size="sm" label={t('cogitaChoose.ring')} />
          {f.stars > 0 && <Stars n={f.stars} />}
        </span>
        <button type="button" className="cg-way-go" onClick={() => open(f.way.key)} aria-label={`${go}: ${name}`}
          title={isNext && next !== null ? `${go} — ${t(`cogitaChoose.next.${next.why}`)}` : go} data-way-go={f.way.key} {...(isNext && next !== null ? { 'data-way-next': next.why } : {})}>
          <Icon name={f.progress.done ? 'refresh' : 'play'} />
        </button>
      </article>
    );
  };

  const infoIndex = info === null ? -1 : indexOf(info);
  /* Ein offener Weg, solange das Fenster zu ist: ein kleiner Chip (Zeichen, Name, zurück ins Fenster, ×) — der Satz am Zeiger. */
  const dock = active !== null && !stage && activeWay !== null && staysOpen(activeWay.way.kind) && (
    <div className={`cg-ways-dock is-${activeWay.way.kind}`} data-way-dock={activeWay.way.key}>
      <button type="button" className="cg-ways-dock-open" onClick={() => { setStage(true); setLeaving(false); }} aria-label={`${t('cogitaChoose.dock.back')}: ${wayTitle(activeWay.way)}`}
        title={`${wayTitle(activeWay.way)} — ${t('cogitaChoose.dock.says')}`} data-way-dock-open="">
        <Icon name={KIND_ICON[activeWay.way.kind]} />
        <span className="cg-ways-dock-name">{wayTitle(activeWay.way)}</span>
        <Icon name="fit" />
      </button>
      <button type="button" className="cg-ways-dock-x" onClick={stop} aria-label={t('cogitaChoose.dock.stop')} title={t('cogitaChoose.dock.stop')} data-way-dock-stop=""><Icon name="x" /></button>
    </div>
  );

  return (
    <CogitaContext.Provider value={cg}>
      <div className={`cg-ways${strip ? ' is-strip' : ''}${tall ? ' is-tall' : ''}${narrow ? ' is-narrow' : ''}`} data-choose={facts.map((f) => f.way.kind).join(',')}
        data-choose-size={strip ? 'strip' : tall ? 'tall' : 'block'} data-choose-next={next === null ? '' : facts[next.index]!.way.key}>
        {title !== '' && <h2 className="wk-card-title">{title}</h2>}
        {missingNote}
        {facts.length === 0 ? <p className="wk-card-muted" data-choose-empty="">{t(config.fromOld ? 'cogitaChoose.view.nothing' : 'cogitaChoose.view.noWays')}</p> : strip ? (
          <div className="cg-ways-chips" onPointerEnter={preload} onFocus={preload}>
            {facts.map((f, i) => (
              <button key={f.way.key} type="button" className={`cg-way-chip is-${f.way.kind}${next?.index === i ? ' is-next' : ''}`} onClick={() => open(f.way.key)}
                title={`${wayLabel(t, f.way, i)}: ${wayTitle(f.way)} — ${stateLine(t, f)}`} aria-label={`${goWord(t, f)}: ${wayTitle(f.way)}`} data-way-open={f.way.key} data-way={f.way.key}>
                <span className="cg-way-chip-n" aria-hidden="true">{i + 1}</span>
                <Icon name={KIND_ICON[f.way.kind]} />
                <span className="cg-way-chip-name">{wayTitle(f.way)}</span>
                <WayRing share={f.progress.share} size="sm" label={t('cogitaChoose.ring')} />
                {f.stars > 0 && <Stars n={f.stars} />}
              </button>
            ))}
          </div>
        ) : (
          <>
            {summary !== null && (tall || (!narrow && facts.length > 1)) && (
              <WaysOverview summary={summary} facts={facts} next={next} rules={rules} learner={learner as Learner | null} full={tall} onOpen={open} />
            )}
            <div className="cg-ways-grid" data-count={facts.length} onPointerEnter={preload} onFocus={preload}>{facts.map(card)}</div>
            {tall && line}
          </>
        )}
        {dock}
        <div ref={dockSlot} className="cg-ways-dock-slot" hidden />
      </div>
      {info !== null && infoIndex >= 0 && (
        <Modal title={wayTitle(facts[infoIndex]!.way)} onClose={() => setInfo(null)}>
          <WayInfoBody facts={facts} i={infoIndex} next={next?.index === infoIndex ? next.why : null} />
          <WayInfoActions f={facts[infoIndex]!} onOpen={open} />
        </Modal>
      )}
      {stage && activeWay !== null && (
        <ChooseStage facts={facts} index={activeIndex} leaving={leaving} bodyRef={setStageBody} onLeave={leave} onSwitch={(key) => open(key)}
          finish={finish === null ? null : { ...finish, next: nextAfter === null ? null : { key: facts[nextAfter.index]!.way.key, why: nextAfter.why } }}
          onFinishClose={() => setFinish(null)} rules={rules} learner={learner as Learner | null} inline={host === null ? content : null} />
      )}
      {host !== null && content !== null && createPortal(content, host)}
    </CogitaContext.Provider>
  );
}

/** Die Übersicht über allen Wegen — Zeichen und Zahlen: Kenntnis (Ring), Sterne, ganze Wege, der nächste Weg (▶), Punkte (hoch). */
function WaysOverview({ summary, facts, next, rules, learner, full, onOpen }: {
  summary: WaysSummary; facts: readonly WayFact[]; next: { readonly index: number; readonly why: NextWhy } | null; rules: RewardRules | null; learner: Learner | null; full: boolean;
  onOpen: (key: string) => void;
}) {
  const t = useT();
  const share = summary.know ?? (facts.length === 0 ? 0 : facts.reduce((n, f) => n + f.progress.share, 0) / facts.length);
  const target = next === null ? null : facts[next.index]!;
  const heading = summary.know === null ? t('cogitaChoose.sum.titleWays') : t('cogitaChoose.sum.title', { count: summary.towers });
  const starsSay = t('cogitaChoose.sum.stars', { stars: summary.stars, count: summary.maxStars });
  const completeSay = t('cogitaChoose.sum.complete', { done: summary.complete, count: facts.length });
  return (
    <section className={`cg-ways-sum${full ? ' is-full' : ''}`} aria-label={heading} title={heading} data-choose-summary={Math.round(share * 100)}>
      <WayRing share={share} size="md" label={t('cogitaChoose.sum.ring')} />
      <span className="cg-ways-sum-fig" title={starsSay} data-choose-stars={summary.stars}>
        <span aria-hidden="true"><span className="cg-way-star is-on">★</span>{summary.stars}/{summary.maxStars}</span><span className="cg-sr">{starsSay}</span>
      </span>
      {summary.complete > 0 && (
        <span className="cg-ways-sum-fig" title={completeSay} data-choose-complete={summary.complete}><Icon name="check" /><span aria-hidden="true">{summary.complete}/{facts.length}</span><span className="cg-sr">{completeSay}</span></span>
      )}
      {target !== null && next !== null ? (
        <button type="button" className="cg-ways-sum-next" onClick={() => onOpen(target.way.key)} title={`${t('cogitaChoose.sum.next')}: ${wayTitle(target.way)} — ${t(`cogitaChoose.next.${next.why}`)}`}
          aria-label={`${t('cogitaChoose.sum.next')}: ${wayTitle(target.way)}`} data-choose-next-go={target.way.key}>
          <Icon name="play" /><Icon name={KIND_ICON[target.way.kind]} /><span className="cg-ways-sum-next-v">{wayTitle(target.way)}</span>
        </button>
      ) : <span className="cg-ways-sum-fig" title={t('cogitaChoose.sum.allDone')} data-choose-all-done=""><Icon name="star" label={t('cogitaChoose.sum.allDone')} /></span>}
      {full && rules !== null && learner !== null && (
        <div className="cg-ways-sum-rw"><RewardBoard learner={learner} rules={rules} shape="compact" hidden={NO_FEED} live={false} /></div>
      )}
    </section>
  );
}

const NO_FEED: ReadonlySet<string> = new Set(['feed']);
