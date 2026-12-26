/**
 * COGITA OHNE KONTO (0109, COGITA.md §14) — wer ohne Konto lernt, lernt im
 * Browser [L6], bis er seinen Fortschritt nach der Anmeldung mitnimmt.
 *
 * 2026-10-22 (Schritt 8) — keine veröffentlichten Bündel mehr: eine Powtórka
 * ohne Konto (eine Sitzung im eigenen Tempo, ein Baustein der Seite) läuft auf
 * der Baza wiedzy selbst, so wie ihr Bereich sie diesem Leser zeigt
 * (`pageBase.ts`): öffentlich, über einen Link, einen Platz oder als Mitglied.
 */

import { useEffect, useState } from 'react';

import type { Card } from './cardBasics';
import { localHolder } from './holders';
import { Learner } from './learn';
import { usePageBase } from './pageBase';
import type { CogitaLibrary } from './store';
import { along, fromSign } from './worlds/cut/along';
import { RevisionRun } from './RevisionRun';
import { CogitaProvider } from './ui';
import { Loading } from '../ui/Loading';
import { useT } from '../core/i18n';

/**
 * Wer hier ohne Konto lernt — eine Kennung je Browser; neu gezeichnet, wenn sich sein Fortschritt ändert. `lib` (2026-12-26, 4d): die Welt selbst —
 * kam sie aus einer anderen, zählt mit, was er in diesem Browser dort lernte (`worlds/cut/along.ts`).
 */
export function useLocalLearner(libraryId: string, lib: CogitaLibrary | null = null): Learner | null {
  const came = fromSign(lib);
  const [learner, setLearner] = useState<Learner | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (libraryId === '') { setLearner(null); return undefined; }
    const made = new Learner(libraryId, localHolder(), null);
    const off = made.subscribe(() => setTick((n) => n + 1));
    let alive = true;
    const ready = () => { if (alive) setLearner(made); };
    void (lib === null || came === '' ? made.load() : along(made, lib).then(() => made.load())).then(ready, ready);
    return () => { alive = false; off(); void made.flush().catch(() => undefined); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- die Welt an ihrer Kennung und an dem, woher sie kam
  }, [libraryId, came]);
  return learner;
}

/** Eine Powtórka der Baza wiedzy laufen lassen, ohne Konto — wenn dieser Leser die Baza lesen darf. */
export function PageRevisionRun({ libraryId, revisionId, learner, title, via, onClose, onAnswer }: {
  libraryId: string;
  revisionId: string;
  learner: Learner | null;
  title?: string;
  via?: string;
  onClose?: () => void;
  onAnswer?: (card: Card, correctness: number, given: unknown) => void;
}) {
  const { lib, ctx } = usePageBase(libraryId);
  const t = useT();
  if (lib === undefined) return <Loading label={t('cogitaLearnRun.public.loading')} />;
  if (lib === null || ctx === null) return <p className="wk-error">{t('cogitaLearnRun.public.noRead')}</p>;
  const doc = lib.docs('revision').find((e) => e.id === revisionId);
  if (doc === undefined) return <p className="wk-error">{t('cogitaLearnRun.public.noRevision')}</p>;
  const name = title ?? (typeof doc.data.name === 'string' ? doc.data.name : t('cogitaLearnRun.run.revision'));
  return (
    <CogitaProvider value={ctx}>
      <RevisionRun lib={lib} learner={learner} source={{ revisionId, title: name }} onClose={onClose} via={via} onAnswer={onAnswer} />
    </CogitaProvider>
  );
}
