/** ORBIS — stories by name: at a region, at a tower, and all of a world. */

import { useT } from '../../../core/i18n';
import type { Session } from '../../run/session';
import type { StoryCard } from '../../run/stories';
import { Screen, useNames, useRevision, type Go } from '../learn/common';
import { MAP } from '../learn/paths';
import './story.css';

/** More than these stand on the page of all stories. */
const FEW = 3;

export function StoryRows({ session, cards, open, all }: { readonly session: Session; readonly cards: readonly StoryCard[]; readonly open: (id: string) => void; /** The way to all; left out: all are shown. */ readonly all?: () => void }) {
  const t = useT(), names = useNames(session);
  return (
    <>
      <ul className="ors-rows">
        {(all === undefined ? cards : cards.slice(0, FEW)).map(({ story, is }) => (
          <li key={story.id}>
            <button type="button" className="ors-row" onClick={() => open(story.id)} data-ors-story={story.id} data-ors-is={is}>
              <span className="ors-row-name">{names.words(story.title)}</span>
              <span className="orl-quiet">{[story.minutes > 0 ? t('orbisStory.minutes', { count: story.minutes }) : '', is === 'new' ? '' : t(is === 'open' ? 'orbisStory.is.open' : 'orbisStory.is.done')].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>
      {all !== undefined && cards.length > FEW && <button type="button" className="wk-link-btn" onClick={all}>{t('orbisStory.more', { count: cards.length - FEW })}</button>}
    </>
  );
}

/** The stories at a place of the world, with a heading; nothing where there are none. */
export function StoriesAt({ session, kind, id, open }: { readonly session: Session; readonly kind: 'region' | 'tower'; readonly id: string; readonly open: (...trail: readonly string[]) => void }) {
  const t = useT(), cards = session.stories?.at(kind, id) ?? [];
  if (cards.length === 0) return null;
  return (
    <section className="ors-at" aria-label={t('orbisStory.name')}>
      <h3 className="ors-at-head">{t('orbisStory.name')}</h3>
      <StoryRows session={session} cards={cards} open={(story) => open('story', story)} all={() => open('stories')} />
    </section>
  );
}

export default function StoriesPage({ session, go }: { readonly session: Session; readonly go: Go }) {
  const t = useT(), cards = session.stories?.list ?? [];
  useRevision(session);
  return (
    <Screen name="stories" back={t('orbisLearn.back.map')} onBack={() => go(MAP)}>
      <h1 className="wk-h1">{t('orbisStory.name')}</h1>
      {cards.length === 0 ? <p className="wk-note">{t('orbisStory.none')}</p> : <StoryRows session={session} cards={cards} open={(id) => go(`story/${id}`)} />}
    </Screen>
  );
}
