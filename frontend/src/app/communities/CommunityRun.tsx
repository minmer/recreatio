/**
 * 0137 — ÄNDERUNGEN MIT VORSCHAU: erst die Liste dessen, was geschehen wird (`planLines`), dann
 * „Zapisz" — und danach, was geschah, mit den neuen Links (nur jetzt zu sehen). Dieselbe Stelle für
 * die Einrichtung, die Ustawienia, das JSON und das Zusammenlegen.
 */

import { useState } from 'react';

import { useT } from '../core/i18n';
import type { Who } from '../core/session';
import { Modal } from '../ui/Modal';
import { ownTerms, untilWords, type LinkTerms } from '../links/shareRules';
import { EndField, TermsFold } from '../links/ShareTerms';
import type { CommunityDoc } from './community';
import type { PlanLine } from './communityCompile';
import type { StoredCommunity } from './communityJson';
import { runCommunityImport, type RunResult } from './communityImport';

function ResultView({ result }: { result: RunResult }) {
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (url: string) => { void navigator.clipboard?.writeText(url).then(() => setCopied(url), () => undefined); };
  return (
    <div className="wk-cm-result" data-cm-result="">
      {result.lines.map((l) => <p key={l} className="wk-note">{l}</p>)}
      {result.links.length > 0 && (
        <>
          <h3 className="wk-h3">{t('communities.result.newLinks')}</h3>
          <ul className="wk-cm-links">
            {result.links.map((l) => (
              <li key={l.url}>
                <strong>{l.name}</strong>
                <input readOnly value={l.url} aria-label={t('communities.result.linkOf', { name: l.name })} onFocus={(e) => e.target.select()} />
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => copy(l.url)}>{copied === l.url ? t('common.copied') : t('common.copy')}</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {result.warnings.length > 0 && (
        <details className="wk-fold" open={result.warnings.length < 6}>
          <summary>{t('communities.result.warnings', { count: result.warnings.length })}</summary>
          <ul className="wk-cm-warn">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function PlanLines({ lines }: { lines: readonly PlanLine[] }) {
  const t = useT();
  if (lines.length === 0) return <p className="wk-note">{t('communities.result.nothing')}</p>;
  return (
    <ul className="wk-cm-plan">
      {lines.map((l, i) => <li key={i} className={`is-${l.kind}`}>{l.text}</li>)}
    </ul>
  );
}

/** Der Dialog: Plan → Zapisz → Ergebnis. */
export function RunDialog({ who, rootAreaId, doc, seed, lines, renew, byHand, title, onClose, onDone }: {
  who: Who;
  rootAreaId: string | null;
  doc: CommunityDoc;
  seed?: Pick<StoredCommunity, 'doc' | 'state'> | null;
  lines: readonly PlanLine[];
  renew?: readonly string[];
  /** The owner saves what they changed in the app (`runCommunityImport`). */
  byHand?: boolean;
  title?: string;
  onClose: () => void;
  onDone: (result: RunResult) => void;
}) {
  const t = useT();
  const [stage, setStage] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /* 2026-12-30 — every person gets a link of their own: how long it works stands here, and can be changed. */
  const [terms, setTerms] = useState<LinkTerms>(ownTerms);
  const givesLinks = (renew ?? []).length > 0 || lines.some((l) => l.kind === 'person');
  const go = async () => {
    setFailed(null);
    setStage(t('communities.result.starting'));
    try {
      const r = await runCommunityImport({ who, rootAreaId, doc, seed: seed ?? null, renew, byHand, terms, stage: setStage });
      setResult(r);
      onDone(r);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('common.failed'));
    } finally {
      setStage(null);
    }
  };
  return (
    <Modal title={title ?? t('communities.result.planTitle')} onClose={() => { if (stage === null) onClose(); }} wide>
      {result === null ? (
        <>
          <PlanLines lines={lines} />
          {givesLinks && (
            <TermsFold says={t('links.make.says.own', { until: untilWords(t, terms.days) })}>
              <EndField terms={terms} of={{ whom: 'group', level: 'write' }} busy={stage !== null} onTerms={setTerms} />
            </TermsFold>
          )}
          <p className="wk-note">{t('communities.result.slowKeys')}</p>
          {failed && <p className="wk-error">{failed}</p>}
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={stage !== null} onClick={() => void go()} data-cm-run="">{stage ?? t('communities.result.save')}</button>
            <button type="button" className="wk-btn wk-btn-line" disabled={stage !== null} onClick={onClose}>{t('common.cancel')}</button>
          </div>
        </>
      ) : (
        <>
          <ResultView result={result} />
          <div className="wk-actions"><button type="button" className="wk-btn" onClick={onClose}>{t('common.done')}</button></div>
        </>
      )}
    </Modal>
  );
}
