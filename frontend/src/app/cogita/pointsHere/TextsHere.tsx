/**
 * 2026-12-25 — „WHERE I SPOKE ABOUT THIS" (Common goal, Cogita package 2): in a tower's „More" and on the page of an entry, the texts
 * of the Scriptorium that point here — day, title, where it was spoken, the place in the text — newest first, each a link to the one
 * page of the text at that place (`textsHereModel.ts`). Below them the line of joint 3 (`ui/Missing.tsx`) names the Scriptoria not open
 * in this tab, with one button that opens them.
 *
 * Never while something opens: the Library's part (`textsHereLoad.ts`) is loaded and the list computed only after what moves around
 * it has settled (the „More" page grows ≈ 300 ms) and a frame is painted; again when a store of this tab changes (a light look every
 * 2 s) and after the button opened the missing ones. An account without a Scriptorium in reach sees nothing of it, and so does a
 * place where no screen handed the loader in (`textsHereSource.ts`: the import check of the service reaches the world map).
 */

import { useEffect, useId, useRef, useState } from 'react';

import { fmtDate, useT } from '../../core/i18n';
import { libraryKindOf, openedLibraryRows } from '../../library/library';
import { Loading } from '../../ui/Loading';
import { Missing } from '../../ui/Missing';
import { dayDate } from './textsHereModel';
import type { TextsHereNow } from './textsHereLoad';
import { textsHereSource } from './textsHereSource';
import './pointsHere.css';

type Loader = typeof import('./textsHereLoad');

/** How often the list looks whether a store of this tab changed (cheap: ids and revisions). */
const LOOK_MS = 2000;
/** The longest wait for what moves around the list (a page growing) before it is computed anyway. */
const SETTLE_MS = 800;

let loader: Promise<Loader> | null = null;
/** The Library's part, fetched once (a chunk of its own); `null` where no screen handed a loader in (`textsHereSource.ts`). */
export const loadLoader = (): Promise<Loader> | null => {
  const source = textsHereSource();
  if (source === null) return null;
  return (loader ??= source());
};

/** After every animation of `el` and the elements around it has ended (at most `SETTLE_MS`) and a frame is painted. */
export function afterSettled(el: HTMLElement | null, run: () => void): () => void {
  let gone = false, frame = 0, timer = 0;
  const moving: Animation[] = [];
  for (let at: HTMLElement | null = el; at !== null; at = at.parentElement) {
    if (typeof at.getAnimations === 'function') for (const a of at.getAnimations()) if (a.playState === 'running') moving.push(a);
  }
  const settled = moving.length === 0 ? Promise.resolve()
    : Promise.race([Promise.all(moving.map((a) => a.finished.catch(() => undefined))), new Promise<void>((done) => { window.setTimeout(done, SETTLE_MS); })]);
  void settled.then(() => {
    if (gone) return;
    frame = window.requestAnimationFrame(() => { timer = window.setTimeout(() => { if (!gone) run(); }, 0); });
  });
  return () => { gone = true; window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
}

/** Whether this account reads any Scriptorium (open in this tab or not). */
export const writingInReach = (): boolean => openedLibraryRows().some((r) => libraryKindOf(r) === 'writing');

export function TextsHere({ targets, className }: { readonly targets: readonly string[]; readonly className?: string }) {
  const t = useT();
  const head = useId();
  const root = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState<TextsHereNow | null>(null);
  const mod = useRef<Loader | null>(null);
  const stamp = useRef('');
  const key = targets.join('\u0000');
  const reach = textsHereSource() !== null && writingInReach();

  const compute = (): void => {
    const m = mod.current;
    if (m === null) return;
    stamp.current = m.storesStamp();
    setShown(m.textsHereNow(targets));
  };
  const computeRef = useRef(compute);
  computeRef.current = compute;

  useEffect(() => {
    if (!reach) return undefined;
    let alive = true;
    setShown(null);
    const stop = afterSettled(root.current, () => {
      void loadLoader()?.then((m) => { if (!alive) return; mod.current = m; computeRef.current(); }, () => undefined);
    });
    const look = window.setInterval(() => {
      const m = mod.current;
      if (m !== null && document.visibilityState === 'visible' && m.storesStamp() !== stamp.current) computeRef.current();
    }, LOOK_MS);
    return () => { alive = false; stop(); window.clearInterval(look); };
  }, [key, reach]);

  if (!reach) return null;
  const openRest = async (): Promise<void> => {
    const m = mod.current;
    if (m === null || shown === null) return;
    await m.openStores(shown.missing);
    computeRef.current();
  };
  const rows = shown?.rows ?? [];
  return (
    <section ref={root} className={`cg-ph${className === undefined ? '' : ` ${className}`}`} aria-labelledby={head}
      data-texts-here={shown === null ? 'looking' : 'ready'} data-texts-here-count={rows.length}>
      <h3 id={head} className="cg-ph-title">{t('cogitaPoints.texts.title')}</h3>
      {shown === null
        ? <Loading shape="list" rows={2} label={t('cogitaPoints.texts.looking')} />
        : rows.length === 0
          ? <p className="cg-ph-quiet" data-texts-here-none="">{t('cogitaPoints.texts.none')}</p>
          : (
            <ul className="cg-ph-list" aria-label={t('cogitaPoints.texts.list')}>
              {rows.map((r) => {
                const day = dayDate(r.day);
                const more = [r.spokenAt, r.where, r.deliveries > 1 ? t('cogitaPoints.texts.deliveries', { count: r.deliveries }) : ''].filter((s) => s !== '').join(' · ');
                return (
                  <li key={r.key} className="cg-ph-row" data-text-here={r.textId} data-text-here-point={r.point ?? ''}>
                    <a className="cg-ph-link" href={r.href}>
                      {day !== null && <time className="cg-ph-day" dateTime={r.day}>{fmtDate(day, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang)}</time>}
                      <span className="cg-ph-name">{r.title === '' ? t('cogitaPoints.texts.untitled') : r.title}</span>
                    </a>
                    {more !== '' && <span className="cg-ph-quiet">{more}</span>}
                  </li>
                );
              })}
            </ul>
          )}
      {shown !== null && <Missing stores={shown.missing} onOpen={openRest} />}
    </section>
  );
}
