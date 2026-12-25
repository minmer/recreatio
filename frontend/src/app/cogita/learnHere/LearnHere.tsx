/**
 * 2026-12-25 — „UCZ SIĘ" AT A QUESTION OF THE LIBRARY (Common goal, Cogita package 4; joint 9, DECISIONS.md A3.9). Given the entries a
 * question points at (`about`), one button: into the world, at the one next tower (`learnHereLoad.ts`: the first of them I have not
 * conquered, by what the map knows; all conquered: the one that has faded most). Beside it the tower's name and how many of them are
 * conquered. Nothing while it is being found, nothing when there is nothing to learn (no knowledge base this account reads, no world
 * map, none of them a tower).
 *
 * THE WAY BACK: the address carries this page (`withBack`, `?z=`); a plain click notes it as the entry it came from (`cgFrom`, as the
 * tabs of Cogita do), so ‹ out of the world (and the browser's Back) ends on this very page (`WorldScreen.tsx` → `leaveTo.ts`). Opened
 * in a new tab, the address still knows the way. The Library's chunk carries only this file: the rest loads when the page has painted.
 */

import { useEffect, useId, useState, type MouseEvent } from 'react';

import { useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import { Icon } from '../../ui/icons';
import { withBack } from '../../ui/stage/stageModel';
import type { NextTower } from './nextTower';
import './learnHere.css';

type Loader = typeof import('./learnHereLoad');
let loader: Promise<Loader> | null = null;
const loadLoader = (): Promise<Loader> => (loader ??= import('./learnHereLoad').catch((e: unknown) => { loader = null; throw e; }));

export function LearnHere({ about }: { readonly about: readonly string[] }) {
  const t = useT();
  const me = useMe(useWho());
  const what = useId();
  const [next, setNext] = useState<NextTower | null>(null);
  const key = about.join('\u0000');

  useEffect(() => {
    setNext(null);
    if (me == null || about.length === 0) return undefined;
    let alive = true;
    let timer = 0;
    /* after the page has painted: nothing of Cogita is fetched or computed before */
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        void loadLoader().then((m) => m.learnHereFor(me, about)).then((n) => { if (alive) setNext(n); }, () => { if (alive) setNext(null); });
      }, 0);
    });
    return () => { alive = false; window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [me, key]); // eslint-disable-line react-hooks/exhaustive-deps -- `about` by its content

  if (next === null) return null;
  const target = withBack(next.address, typeof window === 'undefined' ? '' : window.location.hash);
  const go = (e: MouseEvent<HTMLAnchorElement>): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const was = window.location.hash;
    window.location.hash = target;
    /* the new entry notes where it came from: ‹ out of the world goes back there in the history (`leaveTo.ts`) */
    if (window.location.hash !== was) window.history.replaceState({ ...(window.history.state as object | null), cgFrom: was }, '');
  };
  const meta = next.why === 'open'
    ? (next.all > 1 ? t('cogitaPoints.learn.open', { count: next.all, done: next.done }) : '')
    : (next.all > 1 ? t('cogitaPoints.learn.faded', { count: next.all }) : t('cogitaPoints.learn.fadedOne'));
  return (
    <section className="cg-lh" aria-label={t('cogitaPoints.learn.label')} data-learn-here={next.id} data-learn-here-why={next.why}>
      <a className="wk-btn cg-lh-go" href={target} onClick={go} aria-describedby={what} data-learn-here-go="">
        <Icon name="cap" />{t('cogitaPoints.learn.go')}
      </a>
      <span id={what} className="cg-lh-what">
        <span className="cg-lh-tower">{next.title}</span>
        {meta !== '' && <span className="cg-lh-meta" data-learn-here-done={next.done} data-learn-here-all={next.all}>{meta}</span>}
      </span>
    </section>
  );
}
