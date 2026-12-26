/**
 * 2026-11-22 (Eigentümer, „Gute Welten", I2) — DIE KONTROLLE DER WELT für die, die sie bauen (Import → „Do zrobienia"): dieselbe
 * Liste, die ein KI-Assistent über MCP bekommt (`get_world_checks`), aus `worldChecks.ts` — Gewicht, Code, was nicht stimmt, was
 * es behebt, und der Eintrag zum Öffnen. Nichts wird blockiert.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { Loading } from '../ui/Loading';
import { readTextsOfBase } from './readTexts';
import { useAsyncKeep, useCtx } from './ui';
import { worldChecks, type CheckWeight, type WorldCheckReport, type WorldFinding } from './worldChecks';
import type { CogitaLibrary } from './store';
import { readMediaDoc } from './layers/layers';
import type { LayerMedia, LayerMediaState } from './layers/layerChecks';
import { outerFound, withOuter } from './worlds/outerFound';

/** So viele Befunde je Code stehen offen da (die übrigen gezählt). */
const SHOWN = 40;

/**
 * 2026-12-11 (Schichten, P5, D32) — OB SICH DIE DATEIEN ÖFFNEN: nur der Browser hat die Schlüssel; der Kopf jeder hochgeladenen Datei
 * wird geöffnet (`mediaReadable`). Ohne Netz wird nichts gefragt — „nicht zu öffnen" hiesse dort nur „kein Netz"; dann gilt ein
 * Medium mit Datei als da, wie beim Dienst.
 */
export async function probeMedia(lib: CogitaLibrary): Promise<LayerMedia | undefined> {
  const docs = lib.docs('media').filter((d) => lib.isOwn(d.id)).map((d) => readMediaDoc(d.id, d.data)).filter((m) => m.file !== undefined);
  if (docs.length === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) return undefined;
  const { mediaReadable } = await import('./media/mediaStore');
  const known = probed.get(lib) ?? new Map<string, LayerMediaState>();
  probed.set(lib, known);
  const states = await Promise.all(docs.map(async (m) => {
    const key = `${m.file!.library ?? ''}/${m.file!.file}`;
    const state = known.get(key) ?? await mediaReadable(lib, m).catch(() => 'ok' as const);
    if (state !== 'missing') known.set(key, state);
    return [m.id, state] as const;
  }));
  return new Map(states);
}
/** Eine Datei wird je Sitzung einmal geöffnet (eine neue Datei hat eine neue Kennung); „fehlt" wird jedes Mal neu gefragt. */
const probed = new WeakMap<CogitaLibrary, Map<string, LayerMediaState>>();

export function WorldChecksPanel({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useT();
  const { lib, me } = useCtx();
  const [failed, setFailed] = useState<string | null>(null);
  const [report] = useAsyncKeep<WorldCheckReport | null>(async () => {
    try {
      const { cards } = await lib.cards();
      const media = await probeMedia(lib);
      await readTextsOfBase(lib);
      const report = worldChecks(lib, { cards, ...(media === undefined ? {} : { media }) });
      /* 2026-12-26 — what is wrong with a reference into another world: only here in the app (`worlds/outerFound.ts`). */
      const more = await outerFound(lib, cards, me).catch(() => []);
      setFailed(null);
      return withOuter(report, more);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, [lib, lib.revision]);

  return (
    <section className="cg-card cg-worldcheck" data-world-checks={report === undefined || report === null ? '' : report.findings.length}>
      <h3>{t('worldChecks.panel.title')}</h3>
      <p className="cg-muted">{t('worldChecks.panel.lede')}</p>
      {failed !== null ? <p className="wk-error">{t('worldChecks.panel.failed', { error: failed })}</p>
        : report === undefined || report === null ? <Loading label={t('worldChecks.panel.counting')} lines={2} />
        : report.findings.length === 0 ? <p className="cg-muted" data-world-checks-none="">{t('worldChecks.panel.none')}</p>
        : <Findings report={report} onOpen={onOpen} />}
    </section>
  );
}

function Findings({ report, onOpen }: { report: WorldCheckReport; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const groups = report.codes.map((c) => ({ ...c, list: report.findings.filter((f) => f.code === c.code && f.weight === c.weight) }));
  return (
    <>
      <p className="cg-worldcheck-counts" data-world-checks-must={report.counts.must}>
        {t('worldChecks.panel.counts', report.counts)} · {t('worldChecks.panel.size', report.size)}
      </p>
      {groups.map((g) => (
        <details key={`${g.weight}:${g.code}`} className="cg-worldcheck-group" open={g.weight === 'must'} data-world-check-code={g.code}>
          <summary>
            <Weight weight={g.weight} /> <code>{g.code}</code> — {g.count}
          </summary>
          <ul>
            {g.list.slice(0, SHOWN).map((f, i) => <FindingRow key={i} f={f} open={(id) => (lib.entity(id) !== undefined ? () => onOpen(id) : null)} />)}
            {g.list.length > SHOWN && <li className="cg-muted">{t('worldChecks.panel.more', { count: g.list.length - SHOWN })}</li>}
          </ul>
        </details>
      ))}
    </>
  );
}

/* 2026-12-26 — the import page says a finding in the same words (`importPage/ChecksStep.tsx`). */
export function Weight({ weight }: { weight: CheckWeight }) {
  const t = useT();
  return <span className={`cg-worldcheck-weight is-${weight}`}>{t(`worldChecks.panel.weight.${weight}`)}</span>;
}

export function FindingRow({ f, open }: { f: WorldFinding; open: (id: string) => (() => void) | null }) {
  const t = useT();
  const go = f.entity === undefined ? null : open(f.entity.id);
  return (
    <li className="cg-worldcheck-row">
      <span>{f.message}</span>
      {go !== null && <> <button type="button" className="cg-ref" onClick={go}>{t('worldChecks.panel.open')}</button></>}
      <span className="cg-muted cg-worldcheck-fix">{t('worldChecks.panel.fix')} {f.fix}</span>
    </li>
  );
}
