/**
 * 2026-12-26 — THE SETTINGS OF A BASE, "DIVIDE OR PUT TOGETHER" (documentation/COGITA-WORLDS.md, 4d): one card beside the groups of worlds, with the way
 * to the page (`CutWorld.tsx`, loaded only there). It stands there for a world whose author is looking; an addition is part of another world.
 */

import { useT } from '../../../core/i18n';
import { baseWorldViewOf } from '../../classes/subWorld';
import type { CogitaLibrary } from '../../store';
import { useCtx } from '../../ui';
import { homeIdOf } from '../home';
import { unfinished } from './records';

/** The word of the page's address: `ustawienia/podzial`. */
export const CUT_WORD = 'podzial';
/** THE SWITCH: off = no card in the settings and no page behind the address, until a fresh review has said that nobody loses anything by a cut. */
export const CUT_ON: boolean = false;
export const cuttable = (lib: CogitaLibrary): boolean => {
  const map = baseWorldViewOf(lib);
  const data = lib.docs('view').find((v) => v.id === map)?.data as { readonly landscape?: { readonly style?: string } } | undefined;
  return data?.landscape?.style === 'world' && homeIdOf(lib.store) === null;
};

export function CutSetting() {
  const t = useT();
  const { lib, me, writes, href } = useCtx();
  if (!CUT_ON || me === null || !writes || (!cuttable(lib) && unfinished(lib) === null)) return null;
  const waiting = unfinished(lib) !== null;
  return (
    <section className="cg-card" data-settings-cut={waiting ? 'waiting' : ''}>
      <h3>{t('worldCut.title')}</h3>
      <p className="cg-muted">{t('worldCut.set')}</p>
      {waiting && <p className="wk-warn">{t('worldCut.waiting.title')}</p>}
      <div className="cg-row"><a className="wk-btn wk-btn-line" href={href('ustawienia', CUT_WORD)} data-settings-cut-open="">{t(waiting ? 'worldCut.setWaiting' : 'worldCut.setOpen')}</a></div>
    </section>
  );
}
