/**
 * 2026-12-21 — THE TEXTS OF A TEXT LAB, fetched from the Library before the lab opens (the same way as the passage of a reading
 * question: the sources of the base, then every open library). What is found is kept for the page (`text/textSources.ts`), so
 * the lab, the grading and the explanation read the same words. A scene without such texts costs nothing here. The reading itself: `readTexts.ts`.
 */

import { useContext, useEffect, useState, type ReactNode } from 'react';

import { useT } from '../core/i18n';
import { missingTexts, type WantedText } from '../pages/motion/text/textSources';
import { fetchTexts } from './readTexts';
import { CogitaContext } from './ui';

/** Shows its children once the texts of the drawing are here; says so when one cannot be read. */
export function WithTexts({ drawing, children }: { readonly drawing: unknown; readonly children: () => ReactNode }) {
  const t = useT();
  const look = useContext(CogitaContext)?.lib.markupLook;
  const [, seen] = useState(0);
  const [lost, setLost] = useState<readonly WantedText[]>([]);
  const missing = missingTexts(drawing);
  const key = missing.map((w) => `${w.work}|${w.loc}`).join('\n');
  const revision = look?.revision ?? 0;
  useEffect(() => {
    if (key === '') return undefined;
    let alive = true;
    void fetchTexts(look, missing).then((all) => { if (alive) { setLost(all); seen((n) => n + 1); } });
    return () => { alive = false; };
  }, [key, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  if (missing.length === 0) return <>{children()}</>;
  if (lost.length === 0) return <p className="wk-muted" role="status">{t('textLab.loading')}</p>;
  return <p className="wk-error" role="alert">{t('textLab.lost', { texts: lost.map((w) => w.loc || w.work).join('; ') })}</p>;
}
