/**
 * 2026-11-24 (Eigentümer: „das Menü als Hamburger oben links, darin alles") — DAS MENÜ DER KARTE: ein ☰ oben links (daneben, was die
 * Karte gerade zeigt, und „Prowadzę", wenn man leitet). Darin alles, was man an der Karte einstellt: was sie zeigt (die Modi),
 * „Sprawdź, co wiesz", Vollbild oder Seite, und der Teil der Klasse (Textgrösse, „Prowadzę / Uczę się", die Klasse — aus
 * `lesson/MapClassTools.tsx`). Eine Wahl schliesst das Menü; Esc und ein Klick daneben auch.
 * 2026-12-18 — the graphics (2026-12-27: in words "3D · 2D · automatic"): a device setting (`wmGraphics.ts`), read and set here directly.
 * 2026-12-18 (r7, B10) — and the figures (helpers, defenders) on or off: kept in memory only (every load starts with them on).
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Switch } from '../../ui/Switch';

import type { T } from '../../core/i18n';
import { GroupWay } from '../worlds/GroupWay';
import { setFiguresWanted, setGraphicsChoice, useFiguresWanted, useGraphicsChoice, type GraphicsChoice } from './wmGraphics';

interface MapMenuMode {
  readonly key: string;
  readonly label: string;
}

/**
 * 2026-12-27 (owner: "in the hamburger menu there should be the possibility to switch between 2D and 3D") — THE MAP IN 3D OR 2D: one row,
 * the first thing in the travel book (☰, `regions/MapView.tsx`). A device setting; "automatic" chooses by the device.
 */
export function GraphicsPick({ t, onPicked }: { readonly t: T; readonly onPicked?: () => void }) {
  const graphics = useGraphicsChoice();
  return (
    <div className="rg-actions rg-lights" role="radiogroup" aria-label={t('cogitaWorld.graphics.title')} data-world-graphics={graphics}>
      {(['full', 'simple', 'auto'] as const satisfies readonly GraphicsChoice[]).map((g) => (
        <button key={g} type="button" role="radio" aria-checked={graphics === g} className={`wk-btn${graphics === g ? '' : ' wk-btn-line'}`}
          onClick={() => { onPicked?.(); setGraphicsChoice(g); }} data-world-graphics-pick={g}>{t(`cogitaWorld.graphics.choice.${g}`)}</button>
      ))}
    </div>
  );
}

export function MapMenu({ modes, shown, onMode, onCheck, checkLabel, onFull, full = null, onExit, classBody, teaching, classes = [], live = null, contest = null, parts = null, mapCheck = null, onTour = null, inline = false, onPicked, t }: {
  /** 2026-12-24 (MAP-USE-ORDER §4) — shown open as a section of the travel book (no ☰ button); `onPicked`: a choice closes the book. */
  inline?: boolean;
  onPicked?: () => void;
  modes: readonly MapMenuMode[];
  shown: string;
  onMode: (key: string) => void;
  /** „Sprawdź, co wiesz" — nur für einen Lernenden. */
  onCheck: (() => void) | null;
  checkLabel: string;
  /** Vollbild / als Seite (im Vollbild: in die andere Art wechseln). */
  onFull: ((how: 'screen' | 'page') => void) | null;
  /** 2026-11-24 — die Karte steht im Vollbild (`screen`) oder als Seite (`page`): dann auch „Zamknij". */
  full?: 'screen' | 'page' | null;
  onExit?: () => void;
  /** 2026-11-24 — „Widoczne dla klasy…": je Klasse, die ich leite, die Wahl auf der Karte (`ClassSelect.tsx`). */
  classes?: readonly { readonly key: string; readonly label: string; readonly onPick: () => void }[];
  /** 2026-11-24 (Tryb prowadzony) — „Prowadź klasę na żywo" je Klasse, oder, läuft es schon, „Zakończ prowadzenie". */
  live?: { readonly on: boolean; readonly onStop: () => void; readonly classes: readonly { readonly key: string; readonly label: string; readonly onPick: () => void }[] } | null;
  /** 2026-12-02 — „Zawody…": Zawody über Türme dieser Karte (jede und jeder mit Konto, die die Welt sehen). */
  contest?: { readonly onPick: () => void } | null;
  /** Der Teil der Klasse (Textgrösse, Prowadzę / Uczę się, Klasse). */
  classBody: ReactNode;
  teaching: boolean;
  /** 2026-12-10 — eine Welt in Teilen (`worldScope.ts`): was geladen ist, und „Teile wählen". */
  parts?: { readonly now: string; readonly onPick: () => void } | null;
  /** Authors only: the map check (regions, sources, the layers' warnings) shown under the map. */
  mapCheck?: { readonly on: boolean; readonly toggle: () => void } | null;
  /** The map guide: the four-step tour on the real map (a learner, nothing else going on). */
  onTour?: (() => void) | null;
  t: T;
}) {
  const [open, setOpen] = useState(false);
  const figures = useFiguresWanted();
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => { if (box.current !== null && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const current = modes.find((m) => m.key === shown)?.label ?? '';
  const pick = (fn: () => void) => () => { setOpen(false); onPicked?.(); fn(); };

  return (
    <div className={`cg-wm-menuhost${inline ? ' is-inline' : ''}`} ref={box}>
      {!inline && <button type="button" className={`cg-wm-menubtn${teaching ? ' is-teaching' : ''}`} aria-expanded={open} aria-haspopup="dialog"
        aria-label={t('cogitaWorld.menu.open')} title={t('cogitaWorld.menu.open')} onClick={() => setOpen((v) => !v)}
        data-world-menu={open ? 'open' : 'closed'} data-class-menu="" data-world-modes={shown}>
        <span className="cg-wm-burger" aria-hidden="true"><span /><span /><span /></span>
        <span className="cg-wm-menunow">{current}{teaching ? ` · ${t('cogitaLesson.menu.leading')}` : ''}</span>
      </button>}
      {(open || inline) && (
        <div className="cg-wm-menu" role="dialog" aria-label={t('cogitaWorld.menu.title')} data-class-pop="" data-world-menu-panel="">
          {!inline && <GraphicsPick t={t} onPicked={pick(() => undefined)} />}
          <section className="cg-wm-menusec">
            {/* 2026-12-24 (MOTION-ORDER M5) — the figures on the map: on or off, the one switch. */}
            <Switch on={figures} onChange={(v) => setFiguresWanted(v)} label={t('cogitaMap3d.figures')} note={t('cogitaMap3d.figuresSays')} attrs={{ 'data-world-figures': figures ? 'on' : 'off' }} />
          </section>
          <section className="cg-wm-menusec">
            <h3>{t('cogitaWorld.menu.show')}</h3>
            <div role="group" aria-label={t('cogitaWorld.menu.show')} className="cg-wm-menulist">
              {modes.map((m) => (
                <button key={m.key} type="button" className={`cg-wm-menuitem${shown === m.key ? ' is-on' : ''}`} aria-pressed={shown === m.key}
                  onClick={pick(() => onMode(m.key))} data-world-mode={m.key}>{m.label}</button>
              ))}
            </div>
          </section>
          {/* 2026-12-26 — the other worlds of the group (nothing, when this one belongs to none). */}
          <GroupWay look="menu" onPicked={() => { setOpen(false); onPicked?.(); }} />
          {onTour != null && (
            <section className="cg-wm-menusec" data-world-menu-tour="">
              <div className="cg-wm-menulist">
                <button type="button" className="cg-wm-menuitem" onClick={pick(onTour)} data-world-map-tour="">{t('cogitaWorld.tour.start')}</button>
              </div>
            </section>
          )}
          {mapCheck !== null && (
            <section className="cg-wm-menusec" data-world-menu-map="">
              <div className="cg-wm-menulist">
                {/* 2026-12-24 (MOTION-ORDER M5) — on or off: the one switch (it stays where it is; the menu does not close). */}
                <Switch on={mapCheck.on} onChange={() => mapCheck.toggle()} label={t('cogitaRegions.menu.debug')} attrs={{ 'data-world-map-check': mapCheck.on ? 'on' : 'off' }} />
              </div>
            </section>
          )}
          {parts !== null && (
            <section className="cg-wm-menusec" data-world-menu-parts="">
              <h3>{t('cogitaParts.menu.title')}</h3>
              <p className="wk-note">{t('cogitaParts.menu.now', { list: parts.now })}</p>
              <div className="cg-wm-menulist">
                <button type="button" className="cg-wm-menuitem" onClick={pick(parts.onPick)} data-world-menu-parts-pick="">{t('cogitaParts.menu.choose')}</button>
              </div>
            </section>
          )}
          {onCheck !== null && (
            <section className="cg-wm-menusec">
              <button type="button" className="wk-btn cg-wm-menucheck" onClick={pick(onCheck)} data-world-selfcheck="">{checkLabel}</button>
            </section>
          )}
          {onFull !== null && (
            <section className="cg-wm-menusec">
              <h3>{t('cogitaWorld.menu.view')}</h3>
              <div className="cg-wm-menulist">
                {full !== 'screen' && <button type="button" className="cg-wm-menuitem" onClick={pick(() => onFull('screen'))} title={t('cogitaWorld.map.fullSays')} data-world-menu-full="screen">⛶ {t('cogitaWorld.map.fullOn')}</button>}
                {full !== 'page' && <button type="button" className="cg-wm-menuitem" onClick={pick(() => onFull('page'))} title={t('cogitaWorld.map.pageSays')} data-world-menu-full="page">▣ {t('cogitaWorld.map.pageOn')}</button>}
                {full !== null && onExit !== undefined && <button type="button" className="cg-wm-menuitem" onClick={pick(onExit)} title={t('cogitaWorld.map.fullOff')} data-world-menu-full="exit">× {t('cogitaWorld.map.fullOff')}</button>}
              </div>
            </section>
          )}
          {classes.length > 0 && (
            <section className="cg-wm-menusec" data-world-menu-classes={classes.length}>
              <h3>{t('cogitaClassMap.menu')}</h3>
              <div className="cg-wm-menulist">
                {classes.map((c) => <button key={c.key} type="button" className="cg-wm-menuitem" onClick={pick(c.onPick)} data-world-menu-class={c.key}>{c.label}</button>)}
              </div>
            </section>
          )}
          {live !== null && (live.on || live.classes.length > 0) && (
            <section className="cg-wm-menusec" data-world-menu-live={live.on ? 'on' : live.classes.length}>
              <h3>{t('cogitaFollow.menu.title')}</h3>
              <div className="cg-wm-menulist">
                {live.on
                  ? <button type="button" className="cg-wm-menuitem" onClick={pick(live.onStop)} data-follow-menu-stop="">■ {t('cogitaFollow.menu.stop')}</button>
                  : live.classes.map((c) => <button key={c.key} type="button" className="cg-wm-menuitem" onClick={pick(c.onPick)} data-follow-menu-start={c.key}>● {t('cogitaFollow.menu.start', { name: c.label })}</button>)}
              </div>
            </section>
          )}
          {contest !== null && (
            <section className="cg-wm-menusec" data-world-menu-contest="">
              <h3>{t('contest.menu.title')}</h3>
              <div className="cg-wm-menulist">
                <button type="button" className="cg-wm-menuitem" onClick={pick(contest.onPick)} title={t('contest.menu.says')} data-world-menu-contest-start="">🏆 {t('contest.menu.start')}</button>
              </div>
            </section>
          )}
          {classBody !== null && classBody !== undefined && classBody !== false && <section className="cg-wm-menusec">{classBody}</section>}
        </div>
      )}
    </div>
  );
}
