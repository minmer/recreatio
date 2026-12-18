/**
 * 2026-12-18 — THE SITUATIONS (spec B4, B11.6): two or three things the learner can react to now, each one tap. All of them come from
 * the model state (`situationsOf`), so they never contradict the map: "Rang wackelt", "Sole: 2 wieże blakną", "3 gotowe do ataku",
 * "Nowy odcinek". Callbacks for what needs the host.
 */

import { useT } from '../../../core/i18n';
import type { Situation } from '../model';
import { useRankName } from './RegionPanel';
import type { WorldModel } from './useWorldModel';
import './play.css';

export interface SituationsBarProps {
  readonly model: WorldModel;
  /** The region in focus (null: the whole world); the situations are about its parts. */
  readonly at: string | null;
  /** Region, tower or story name. */
  readonly nameOf: (id: string) => string;
  /** Defence: a short review round with these towers' fading groups (the host starts the existing review). */
  readonly onDefend: (region: string, towers: readonly string[]) => void;
  /** Ready: the attack of this region. */
  readonly onAttack: (region: string) => void;
  /** Story: open the episode (at the next part). */
  readonly onStory: (story: string, part?: string) => void;
}

export function SituationsBar({ model, at, nameOf, onDefend, onAttack, onStory }: SituationsBarProps) {
  const t = useT();
  const rankOf = useRankName();
  const list = model.situations(at);
  if (list.length === 0) return null;
  const view = (s: Situation): { readonly key: string; readonly text: string; readonly verb: string; readonly act: () => void } => {
    switch (s.kind) {
      case 'wobble': {
        const r = model.reading(s.region);
        return { key: `wobble:${s.region}`, text: t('cogitaPlay.situation.wobble', { name: nameOf(s.region), rank: rankOf(s.rank as 1 | 2 | 3 | 4, r?.rankName ?? null) }), verb: t('cogitaPlay.situation.defendVerb'), act: () => onDefend(s.region, model.fading(s.region)) };
      }
      case 'defence':
        return { key: `defence:${s.region}`, text: t('cogitaPlay.situation.defence', { name: nameOf(s.region), count: s.towers.length }), verb: t('cogitaPlay.situation.defendVerb'), act: () => onDefend(s.region, s.towers) };
      case 'ready':
        return { key: `ready:${s.region}`, text: t('cogitaPlay.situation.ready', { name: nameOf(s.region), count: s.towers.length }), verb: t('cogitaPlay.attack'), act: () => onAttack(s.region) };
      case 'story':
        return { key: `story:${s.story}`, text: t('cogitaPlay.situation.story', { name: nameOf(s.story) }), verb: t('cogitaPlay.situation.storyVerb'), act: () => onStory(s.story, s.part) };
    }
  };
  return (
    <ul className="cg-play-situations" data-play-situations={list.length} aria-label={t('cogitaPlay.situation.title')}>
      {list.map((s) => {
        const v = view(s);
        return (
          <li key={v.key}>
            <button type="button" className="cg-play-situation" data-play-situation={s.kind} onClick={v.act}>
              <span>{v.text}</span><b>{v.verb}</b>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
