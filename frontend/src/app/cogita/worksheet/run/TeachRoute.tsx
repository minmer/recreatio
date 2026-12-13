/**
 * 2026-12-13 (T5) — „TEACH ME" EINES TURMS: die Route (`workspace/teach.ts` `teachRoute`) als Ablauf, gespielt vom gewöhnlichen Spieler
 * (`FlowPlayer`: Folien, Fragen, Nachhilfe nach einem Fehler, gewöhnliche Antworten). Im Rahmen der Basis (`contentOfLibrary` ohne
 * Besitzer): eine gebundene Frage öffnet der Spieler nie — die zweite Wache neben der Route. Seine Stelle hat er unter
 * `teach:<arkusz>:<aufgabe>:<turm>`; zu Ende → „gelernt" (nie „gekonnt"). Erst geladen, wenn jemand „Teach me" wählt.
 */

import { useMemo, useRef } from 'react';
import type { Card } from '../../cardBasics';
import { readFlow } from '../../flow';
import { contentOfLibrary, FlowPlayer } from '../../FlowPlayer';
import type { Learner } from '../../learn';
import { useCtx } from '../../ui';
import { routeFlowData, type TeachRoute } from '../../workspace/teach';

export function TeachRouteView({ route, id, name, cards, learner, backLabel, onClose }: {
  route: TeachRoute; id: string; name: string; cards: readonly Card[]; learner: Learner | null; backLabel: string;
  /** `ended`: der Weg ging bis zum Ende (sonst zurück mitten drin). */
  onClose: (ended: boolean) => void;
}) {
  const { lib } = useCtx();
  const content = useMemo(() => contentOfLibrary(lib, cards.filter((c) => c.scope === undefined)), [lib, cards]);
  const flow = useMemo(() => readFlow(id, routeFlowData(route, name)), [id, route, name]);
  const asked = useRef(new Set<string>());
  const questions = route.steps.filter((s) => s.kind === 'question').length;
  /* Ein Weg, der schon einmal zu Ende ging, beginnt von vorn (wiederholen ist immer erlaubt). */
  const fresh = useMemo(() => learner?.progress.positions.get(id)?.done === true, [learner, id]);
  const close = () => {
    const done = learner === null ? asked.current.size >= questions : learner.progress.positions.get(id)?.done === true;
    onClose(done);
  };
  return (
    <div className="wsp-teach-route" data-wsp-teach-route={route.tower} data-wsp-teach-steps={route.steps.length}>
      <FlowPlayer flow={flow} content={content} learner={learner} gate={false} mode="self" endToClose fresh={fresh}
        onClose={close} backLabel={backLabel} onAnswer={(step) => { asked.current.add(step); }} />
    </div>
  );
}

export default TeachRouteView;
