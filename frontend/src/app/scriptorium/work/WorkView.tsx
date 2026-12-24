/**
 * DAS WERK EINES PROJEKTS (2026-11-15) — die Reiter, in denen ein Werk von oben nach unten entsteht:
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;[/&lt;reiter&gt;[/&lt;knoten&gt;]]
 *   przeglad (Durchsicht) · czytanie (Lesen) · plan  |  Mehr: przebieg · pojecia · zrodla · kontrola · reguly ·
 *   szablony · druk · ustawienia · struktura · tabela · dane
 * </code>
 *
 * 2026-12-06 — DREI REITER statt vierzehn: die Durchsicht (`ReviewView`: wer dran ist, die Schlange der Karten der
 * Ebene, die Bitte an die KI), Lesen, Plan (der Baum des Fortschritts, `OverviewView`); alles andere unter EINEM
 * „Mehr". Jede alte Adresse bleibt: `poziomy[/<knoten>]` öffnet die Durchsicht, die Werkzeuge stehen unter „Mehr".
 * Über den anderen Reitern steht in einer Zeile, wer dran ist (`GuideBar`).
 *
 * Eine Sprache: alles um den Inhalt des Autors folgt der Sprache der Oberfläche — oder, auf Wunsch (je Gerät und Werk
 * gemerkt), der Sprache des Werks (`LangScope`).
 */

import { AiSnapshotState } from '../../aiAccess/AiSnapshotState';
import { useMemo, type ReactNode } from 'react';

import { LangScope, useT, type Lang } from '../../core/i18n';
import type { Me } from '../../core/me';
import { useRemembered } from '../../core/prefs';
import type { OpenLibrary } from '../../library/library';
import { itemsOf, str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { LibraryStore } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import type { ScriptoriumLens } from '../lens';
import { countFindings } from './workChecks';
import { useWork, type Work } from './useWork';
import { ChecksPanel } from './ChecksPanel';
import { WorkConcepts } from './WorkConcepts';
import { WorkPrint } from './WorkPrint';
import { RulesPanel } from './RulesPanel';
import { WorkSettings } from './WorkSettings';
import { WorkTable } from './WorkTable';
import { TemplatesPanel } from './TemplatesPanel';
import { WorkTree } from './WorkTree';
import { CourseView } from './CourseView';
import { ReadView } from './ReadView';
import { GuideBar } from './GuideBar';
import { OverviewView } from './OverviewView';
import { ReviewView } from './ReviewView';
import { SourcesView } from './SourcesView';
import { standOf } from './workStand';
import { isSermonStructure } from '../sermons/home/homeModel';
import { SeriesNote } from '../sermons/home/SeriesNote';
import { structurePath } from '../sermons/modes';
import { Marker } from '../../ui/useMarker';

const MAIN_TABS = ['przeglad', 'czytanie', 'plan'] as const;
const MORE_TABS = ['przebieg', 'pojecia', 'zrodla', 'kontrola', 'reguly', 'szablony', 'druk', 'ustawienia', 'struktura', 'tabela', 'dane'] as const;
/** Alte Adressen, die in die Durchsicht führen. */
const REVIEW_ALIASES = ['poziomy'] as const;
const WORK_TABS = [...MAIN_TABS, ...MORE_TABS, ...REVIEW_ALIASES] as const;
type WorkTab = (typeof WORK_TABS)[number];
type MoreTab = (typeof MORE_TABS)[number];
/** 2026-12-23 — what a series of sermons never shows: the book workflow (review of levels, the plan of accepted parts, the course
 * of the vocabulary). The structure, table, settings and data stay underneath; the series' own page is in Kazania → Cykle. */
const BOOK_TABS: readonly string[] = ['przeglad', 'poziomy', 'plan', 'przebieg'];

/** Was jeder Reiter des Werks bekommt. */
export interface WorkCtx {
  readonly me: Me;
  readonly store: LibraryStore;
  readonly library: OpenLibrary;
  /** Das Projekt, wie es im Formular steht. */
  readonly project: LibEntry;
  readonly work: Work;
  readonly lens: ScriptoriumLens | null;
  readonly readOnly: boolean;
  /** Der gewählte Weg — `*`: alle Fassungen. */
  readonly path: string;
  readonly setPath: (key: string) => void;
  /** Eine Adresse im Werk. */
  readonly href: (...trail: string[]) => string;
  /** Felder des Projekts ändern (gespeichert von selbst). */
  readonly setProject: (patch: EntryData) => void;
}

export const ALL_PATHS = '*';

interface WorkViewProps {
  me: Me;
  store: LibraryStore;
  library: OpenLibrary;
  project: LibEntry;
  lens: ScriptoriumLens | null;
  readOnly: boolean;
  setProject: (patch: EntryData) => void;
  trail: readonly string[];
  /** Der Reiter „Dane": die Felder des Projekts und die Gliederung. */
  data: ReactNode;
}

const isLang = (v: string): v is Lang => v === 'pl' || v === 'de' || v === 'en';

export function WorkView(props: WorkViewProps) {
  const t = useT();
  const workLang = str(props.project.data, 'lang');
  const differs = isLang(workLang) && workLang !== t.lang;
  const [inWork, setInWork] = useRemembered(`scriptorium.work.uiLang.${props.project.id}`, 'no');
  const scoped = differs && inWork === 'yes';
  const toggle = differs && (
    <label className="work-lang-pick">
      <input type="checkbox" checked={scoped} onChange={(e) => setInWork(e.target.checked ? 'yes' : 'no')} />
      <span>{t('workReview.langToggle', { lang: t(`workReview.langName.${workLang}`) })}</span>
    </label>
  );
  if (scoped) {
    return (
      <>
        {toggle}
        <LangScope lang={workLang}><WorkBody {...props} uiLang={workLang} /></LangScope>
      </>
    );
  }
  return <>{toggle || null}<WorkBody {...props} uiLang={t.lang} /></>;
}

function WorkBody({ me, store, library, project, lens, readOnly, setProject, trail, data, uiLang }: WorkViewProps & { uiLang: Lang }) {
  const t = useT();
  const work = useWork(store, project, lens, uiLang);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const series = useMemo(() => isSermonStructure(project.id, store), [project.id, store, store.revision]);
  const asked = (WORK_TABS as readonly string[]).includes(trail[0] ?? '') ? trail[0] as WorkTab : series ? 'struktura' : 'przeglad';
  const tab: WorkTab = series && BOOK_TABS.includes(asked) ? 'struktura' : asked === 'poziomy' ? 'przeglad' : asked;
  const [path, setPath] = useRemembered(`scriptorium.work.path.${project.id}`, ALL_PATHS);
  const shownPath = path === ALL_PATHS || work.paths.some((p) => p.key === path) ? path : ALL_PATHS;
  const href = (...rest: string[]) => viewPath('scriptorium', library.libraryId, project.id, ...rest);
  const ctx: WorkCtx = { me, store, library, project, work, lens, readOnly, path: shownPath, setPath, href, setProject };
  const pathKey = pathKeyOf(ctx);
  const stand = useMemo(() => standOf(work, store, pathKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [work, store, store.revision, pathKey]);
  const selected = trail[1] ?? null;

  return (
    <div className="work-view">
      {/* 2026-12-06 — welchen Stand die KI über den Link liest, und „Jetzt für die KI auffrischen". */}
      <AiSnapshotState store={store} writes={!readOnly} />
      <WorkTabs ctx={ctx} tab={tab} series={series} />
      {series && <SeriesNote store={store} libraryId={library.libraryId} project={project} />}
      {tab !== 'przeglad' && !series && <GuideBar ctx={ctx} stand={stand} />}
      <div className="wk-panel work-panel">
        {tab === 'przeglad' ? <ReviewView ctx={ctx} selected={selected} stand={stand} />
          : tab === 'plan' ? (
            <>
              <p className="work-plan-links"><a href={href('struktura')}>{t('workReview.toStructure')}</a></p>
              <OverviewView ctx={ctx} stand={stand} />
            </>
          )
          : tab === 'zrodla' ? <SourcesView ctx={ctx} selected={selected} />
          : tab === 'czytanie' ? <ReadView ctx={ctx} selected={selected} />
          : tab === 'przebieg' ? <CourseView ctx={ctx} />
          : tab === 'struktura' ? <WorkTree ctx={ctx} selected={selected} />
          : tab === 'tabela' ? <WorkTable ctx={ctx} />
          : tab === 'pojecia' ? <WorkConcepts ctx={ctx} />
          : tab === 'reguly' ? <RulesPanel ctx={ctx} />
          : tab === 'kontrola' ? <ChecksPanel ctx={ctx} />
          : tab === 'szablony' ? <TemplatesPanel ctx={ctx} />
          : tab === 'druk' ? <WorkPrint ctx={ctx} />
          : tab === 'ustawienia' ? <WorkSettings ctx={ctx} />
          : data}
      </div>
    </div>
  );
}

/** Die Reiter: Durchsicht · Lesen · Plan und EIN „Mehr" (ein `<details>`-Menü, mit der Tastatur bedienbar). */
export function WorkTabs({ ctx, tab: asked, series = false }: { ctx: WorkCtx; tab: string; series?: boolean }) {
  const t = useT();
  const { work, project, href } = ctx;
  const tab: WorkTab = asked === 'poziomy' || !(WORK_TABS as readonly string[]).includes(asked) ? 'przeglad' : asked as WorkTab;
  const counts = countFindings(work.reports.flatMap((r) => r.findings));
  const shown = (one: MoreTab): boolean => {
    if (one === tab) return true;
    if (series && BOOK_TABS.includes(one)) return false;
    if (one === 'tabela') return work.model.dimensions.length > 0;
    if (one === 'szablony') return work.templates.size > 0 || [...work.model.nodes.values()].some((n) => n.template !== null);
    if (one === 'dane') return work.model.fromOutline || itemsOf(project.data, 'outline').length > 0;
    return true;
  };
  const tabName = (one: WorkTab) => (one === 'przeglad' || one === 'czytanie' || one === 'plan' ? t(`workReview.tabs.${one}`)
    : one === 'zrodla' ? t('workOverview.tabs.zrodla') : t(`workUi.tabs.${one}`));
  const inMore = (MORE_TABS as readonly string[]).includes(tab);
  return (
    <nav className="wk-tabs lib-tabs work-tabs mo-bar" aria-label={t('workUi.tabs.label')}>
      {series && <a className="wk-tab" href={structurePath(ctx.library.libraryId, project.id)}>{t('sermonHome.series.tab')}</a>}
      {MAIN_TABS.filter((one) => !series || !BOOK_TABS.includes(one)).map((one) => (
        <a key={one} className={one === tab ? 'wk-tab wk-tab-on' : 'wk-tab'} href={href(one)} aria-current={one === tab ? 'page' : undefined}>{tabName(one)}</a>
      ))}
      <details className={inMore ? 'work-more is-on' : 'work-more'}>
        <summary className={inMore ? 'wk-tab wk-tab-on' : 'wk-tab'}>
          {inMore ? t('workReview.tabs.moreOn', { tab: tabName(tab) }) : t('workReview.tabs.more')}
        </summary>
        <ul className="work-more-list">
          {MORE_TABS.filter(shown).map((one) => (
            <li key={one}>
              <a href={href(one)} aria-current={one === tab ? 'page' : undefined} className={one === tab ? 'is-on' : undefined}>
                {tabName(one)}
                {one === 'kontrola' && counts.must + counts.should > 0 && <span className="lib-count">{counts.must + counts.should}</span>}
                {one === 'struktura' && <span className="lib-count">{work.model.nodes.size}</span>}
              </a>
            </li>
          ))}
        </ul>
      </details>
      <Marker on={tab} />
    </nav>
  );
}

/** Die Wahl des Weges — für die Reiter, die je Weg zeigen. `all`: auch „alle Fassungen". */
export function PathPick({ ctx, all = true }: { ctx: WorkCtx; all?: boolean }) {
  const t = useT();
  const paths = ctx.work.paths;
  if (paths.length <= 1 && !all) return null;
  const value = !all && ctx.path === ALL_PATHS ? paths[0]?.key ?? '' : ctx.path;
  return (
    <label className="wk-field work-path-pick">
      <span>{t('workUi.path.label')}</span>
      <select value={value} onChange={(e) => ctx.setPath(e.target.value)}>
        {all && <option value={ALL_PATHS}>{t('workUi.path.all')}</option>}
        {paths.map((p) => <option key={p.key} value={p.key}>{p.name === '' ? t('workUi.path.default') : p.name}</option>)}
      </select>
    </label>
  );
}

/** Der Weg, der gilt, wo ein Reiter einen braucht (bei „alle Fassungen": der erste). */
export const pathKeyOf = (ctx: WorkCtx): string => (ctx.path === ALL_PATHS ? ctx.work.paths[0]?.key ?? '' : ctx.path);
