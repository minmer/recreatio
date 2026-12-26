/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D3) — THE NEXT STEP IN A BASE, SHOWN OUTSIDE IT: on the learner's start page and on the page
 * of a class. The base, its questions and the learner's progress are opened after the page has painted (`learnHere/learnHereOpen.ts`:
 * read only, kept for the tab), then the same card as everywhere. It writes nothing: where there is a region to choose, its button leads
 * to the map. Until the step is known, and when there is none to be found, it shows nothing: the page has its own way in.
 */

import { useEffect, useState } from 'react';

import type { Me } from '../../core/me';
import type { Learner } from '../learn';
import { cogitaPath } from '../parts';
import type { CogitaLibrary } from '../store';
import type { LandscapeOnly } from '../views';
import type { Card } from '../cardBasics';
import { NextStepBody } from './NextStepCard';
import { afterPaint, useNextStep } from './useNextStep';

interface Opened { readonly lib: CogitaLibrary; readonly cards: readonly Card[]; readonly learner: Learner; readonly only: LandscapeOnly | null }

/* One base after the other: several classes on a start page never open their bases at once. */
let line: Promise<unknown> = Promise.resolve();

export function BaseNextStep({ me, libraryId, name, classArea, title }: {
  readonly me: Me;
  readonly libraryId: string;
  readonly name: string;
  /** The class it stands for: its own part of the world (`classOnly`). */
  readonly classArea?: string;
  readonly title?: string | null;
}) {
  const [opened, setOpened] = useState<Opened | null>(null);
  useEffect(() => {
    setOpened(null);
    let alive = true;
    const stop = afterPaint(() => {
      line = line.then(async () => {
        if (!alive) return;
        const [m, sub] = await Promise.all([import('../learnHere/learnHereOpen'), import('../classes/subWorld')]);
        const lib = await m.openBase(me, libraryId);
        if (lib === null || !alive) return;
        const only = classArea === undefined ? null : sub.classOnly(lib, classArea);
        const [cards, learner] = await Promise.all([m.cardsOf(lib), m.learnerOf(me, libraryId)]);
        if (alive) setOpened({ lib, cards, learner, only });
      }).catch(() => undefined);
    });
    return () => { alive = false; stop(); };
  }, [me, libraryId, classArea]);
  return opened === null ? null : <Step key={opened.lib.libraryId} me={me} name={name} opened={opened} title={title} />;
}

function Step({ me, name, opened, title }: { readonly me: Me; readonly name: string; readonly opened: Opened; readonly title?: string | null }) {
  const { lib, cards, learner, only } = opened;
  const [href] = useState(() => (...tail: readonly string[]) => cogitaPath(lib.libraryId, ...tail));
  const now = useNextStep({ lib, me, href, baseName: name, learner, cards, only });
  if (!now.ready || now.words === null) return null;
  return <NextStepBody now={now} lib={lib} href={href} learner={learner} title={title} sets={false} />;
}
