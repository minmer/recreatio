/**
 * 2026-12-21 — WHAT LEARNERS LET BE SHOWN (`benchShare.ts`), for those who write in the base (Cogita → To do): every offered state small,
 * worksheet by worksheet, with a tick for what the others see in their debrief. No names: they are not in the reports.
 */

import { useEffect, useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { offersOf, SHOWN_DOC, SHOWN_MAX, shownData, shownDocs, type OfferedBench } from '../../benchShare';
import { drawingOfText } from '../../interactive';
import { benchOf } from '../../InteractiveAnswer';
import type { Report } from '../../learn';
import { readWorksheet, type Worksheet } from '../../layers/layers';
import { WithTexts } from '../../TextSources';
import { useBusy, useCtx } from '../../ui';
import { useWorkspacePlan } from '../useSheet';
import { Thumb } from './BenchOthers';
import { labsOf } from './labsOf';
import { workspaceOf } from './WorkspaceShell';

/** Everything learners offered, worksheet by worksheet, with a tick for what is shown. What was taken back is taken out at once. */
export function OfferedBenches({ reports }: { reports: readonly Report[] }) {
  const t = useT();
  const { lib } = useCtx();
  const { offers, withdrawn } = useMemo(() => offersOf(reports), [reports]);
  const { failed, run } = useBusy();
  const docs = useMemo(() => shownDocs(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const stale = docs.filter((d) => lib.isOwn(d.id) && d.shown.some((x) => withdrawn.has(x.token)));
    if (stale.length === 0) return;
    void run(async () => { for (const d of stale) await lib.saveDoc(SHOWN_DOC, shownData(d.worksheet, d.shown.filter((x) => !withdrawn.has(x.token))), d.id); });
  }, [docs, withdrawn]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useMemo(() => lib.docs('worksheet').map((d) => readWorksheet(d.id, d.data)).filter((w) => {
    const scope = w.ref ?? w.id;
    return offers.has(scope) || docs.some((d) => d.worksheet === scope && d.shown.length > 0);
  }), [lib, lib.revision, offers, docs]); // eslint-disable-line react-hooks/exhaustive-deps
  if (sheets.length === 0 && failed === null) return null;
  return (
    <section className="cg-card" data-pending-benches={sheets.length}>
      <h3>{t('cogitaLearnPath.pending.benches')}</h3>
      <p className="wk-hint">{t('cogitaLearnPath.pending.benchesSay', { n: SHOWN_MAX })}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {sheets.map((w) => <OfferedOf key={w.id} sheet={w} offers={offers.get(w.ref ?? w.id) ?? []} doc={docs.find((d) => d.worksheet === (w.ref ?? w.id)) ?? null} />)}
    </section>
  );
}

function OfferedOf({ sheet, offers, doc }: { sheet: Worksheet; offers: readonly OfferedBench[]; doc: { readonly id: string; readonly shown: readonly OfferedBench[] } | null }) {
  const t = useT();
  const { lib } = useCtx();
  const { busy, failed, run } = useBusy();
  const ws = useMemo(() => workspaceOf(lib, sheet), [lib, lib.revision, sheet]); // eslint-disable-line react-hooks/exhaustive-deps
  const { whole } = useWorkspacePlan(ws);
  const labs = useMemo(() => (whole === null ? [] : labsOf(whole)), [whole]);
  const shown = doc?.shown ?? [];
  /* what is shown and no longer among the reports still stands here: it can be taken out */
  const all = [...offers, ...shown.filter((x) => !offers.some((o) => o.token === x.token))];
  const lit = new Set(shown.map((x) => x.token));
  const save = (tokens: ReadonlySet<string>) => void run(async () => { await lib.saveDoc(SHOWN_DOC, shownData(sheet.ref ?? sheet.id, all.filter((x) => tokens.has(x.token))), doc?.id); });
  const toggle = (token: string) => { const next = new Set(lit); if (next.has(token)) next.delete(token); else next.add(token); save(next); };
  return (
    <div data-pending-bench={sheet.id}>
      <h4>{sheet.name}</h4>
      <ul className="wsp-thumbs">
        {all.map((x) => {
          const text = labs.find((l) => benchOf(l.spec.drawing).sign === x.sign)?.spec.drawing;
          const drawing = text === undefined ? null : drawingOfText(text);
          return (
            <li key={x.token}>
              <label className={`wsp-thumb-btn${lit.has(x.token) ? ' is-on' : ''}`}>
                {drawing === null || text === undefined ? <span className="wsp-thumb wk-hint">{t('cogitaLearnPath.pending.benchGone')}</span>
                  : <WithTexts drawing={text}>{() => <Thumb drawing={drawing} shot={x.shot} identity={`offer|${x.token}`} />}</WithTexts>}
                <span><input type="checkbox" checked={lit.has(x.token)} disabled={busy || (!lit.has(x.token) && lit.size >= SHOWN_MAX)} onChange={() => toggle(x.token)} /> {t('cogitaLearnPath.pending.benchShow')}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="wk-actions">
        {all.length > lit.size && lit.size < SHOWN_MAX && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => save(new Set([...lit, ...all.map((x) => x.token)].slice(0, SHOWN_MAX)))} data-bench-all="">{t('cogitaLearnPath.pending.benchAll')}</button>}
        {lit.size > 0 && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => save(new Set())} data-bench-none="">{t('cogitaLearnPath.pending.benchNone')}</button>}
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
