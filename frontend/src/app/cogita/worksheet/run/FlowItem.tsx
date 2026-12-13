/**
 * 2026-12-13 — EIN ABLAUF IM ARBEITSRAUM (Inhalt "flow" einer Aufgabe, "flows" einer Methode): ein Knopf, dann der gewöhnliche
 * Spieler an Ort und Stelle, im Rahmen des Raums (`contentOfLibrary(…, { owner })` — seine gebundenen Fragen gibt es nur hier).
 * Erst geladen, wenn ein Raum einen Ablauf nennt (der Spieler ist gross).
 */

import { useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import { contentOfLibrary, FlowPlayer } from '../../FlowPlayer';
import type { Learner } from '../../learn';
import { useCtx } from '../../ui';

export function FlowItem({ flowRef, owner, cards, learner }: { flowRef: string; owner: string; cards: readonly Card[]; learner: Learner | null }) {
  const t = useT();
  const { lib } = useCtx();
  const [open, setOpen] = useState(false);
  const content = useMemo(() => contentOfLibrary(lib, cards, { owner }), [lib, cards, owner]);
  const flow = useMemo(() => content.flow(content.flowRef?.(flowRef) ?? flowRef), [content, flowRef]);
  if (flow === undefined) return <p className="cg-muted" data-wsp-flow-missing={flowRef}>{t('cogitaWorkspace.missing', { ref: flowRef })}</p>;
  if (!open) {
    return (
      <div className="wsp-flow" data-wsp-flow={flow.id}>
        <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => setOpen(true)} data-wsp-flow-play={flow.id}>{t('cogitaWorkspace.flow.play', { name: flow.name })}</button>
      </div>
    );
  }
  return (
    <div className="wsp-flow is-open" data-wsp-flow={flow.id}>
      <FlowPlayer flow={flow} content={content} learner={learner} gate={false} mode="self" endToClose onClose={() => setOpen(false)} backLabel={t('cogitaWorkspace.flow.back')} />
    </div>
  );
}

export default FlowItem;
