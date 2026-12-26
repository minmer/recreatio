/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1) — THE NEXT STEP IN WORDS: one sentence, one button, where it leads. The sentences are the
 * map's own (`cogitaRegions.next.*`), so the card and the map say the same. Pure: `t` and the base's `href` are given.
 * <code>
 *   a tower        its lasting address `…/swiat/wieza/<id>`: the world opens at it, with its box (into the arena, the path, the training)
 *   a story        `…/odcinki/<id>`; a class session among the stories, played alone: `…/zajecia/<id>/sam`
 *   a laboratory   `…/arkusze/<id>`
 *   a path, a round, a region   `…/swiat?go=…` (`worldGo.ts`)
 *   choose         two or three regions: no address — a tap makes one the goal
 *   what is closed (2026-12-26)   never offered: the tower that leads to it, and for what (`opens`); a story or a laboratory that nothing here
 *                  opens is named, and its region shown (`waits`)
 *   null           nothing is left: "you know everything here", and the map
 *   a base of facts (`factsWords`)   a story, a flow `…/przebiegi/<id>/graj`, the reviews `…/nauka`
 * </code>
 */

import { towerHash } from '../pointsHere/towerAddress';
import { LAB_STAGES, needsMet, ROOT } from '../worldmap/model';
import { shortName } from '../worldmap/regions/rgShort';
import type { FactsStep } from './factsNext';
import type { BaseNext, StillBase } from './nextOfBase';
import { withGo } from './worldGo';

type T = (key: string, values?: Readonly<Record<string, string | number>>) => string;

export interface NextWords {
  /** What it is, for the checks and the sign: `tower`, `story`, `lab`, `path`, `review`, `region`, `choose`, `done`; in a base of facts `story`, `flow`, `due`, `done`. */
  readonly what: 'tower' | 'story' | 'lab' | 'path' | 'review' | 'region' | 'choose' | 'done' | 'flow' | 'due';
  readonly say: string;
  readonly button: string;
  readonly href: string;
  /** `choose`: the regions with their names. */
  readonly regions?: readonly { readonly key: string; readonly name: string }[];
}

export interface NameIn { readonly baseName: string; readonly t: T }

/** The names as the map shows them: a tower short, a region without a name of its own after its central tower, everything else in full. */
export function nextNames(still: StillBase, { baseName, t }: NameIn) {
  const { at, map, hints, data } = still;
  const tower = (id: string): string => shortName(at.world.places.get(id)?.label ?? id, hints.short.get(id));
  return {
    tower,
    region: (key: string): string => {
      if (key === ROOT) return baseName;
      const r = map.nodes.get(key);
      return r === undefined ? tower(key) : r.name ?? t('cogitaRegions.region.around', { name: tower(r.central) });
    },
    thing: (id: string): string => data.docName.get(id) ?? id
  };
}

export function nextWords(next: BaseNext, i: NameIn & { readonly href: (...tail: readonly string[]) => string }): NextWords {
  const { step, still } = next;
  const { t, href } = i;
  const name = nextNames(still, i);
  const map = href('swiat');
  const tower = (id: string, say: string): NextWords => ({ what: 'tower', say, button: t('cogitaNext.go.tower'), href: towerHash(href, id, null, null) });
  const story = (id: string, say: string, button: string): NextWords => ({ what: 'story', say, button, href: still.data.lessonIds.has(id) ? href('zajecia', id, 'sam') : href('odcinki', id) });
  const lab = (id: string, say: string): NextWords => ({ what: 'lab', say, button: t('cogitaNext.go.lab'), href: href('arkusze', id) });
  const region = (key: string): NextWords => ({ what: 'region', say: t('cogitaRegions.next.towersRegion', { name: name.region(key) }), button: t('cogitaNext.go.region'), href: key === ROOT ? map : withGo(map, { what: 'region', id: key }) });
  const stage = (id: string): number => next.labStages.get(id) ?? 0;
  if (step === null) return { what: 'done', say: t('cogitaNext.done'), button: t('cogitaNext.openMap'), href: withGo(map, { what: 'region', id: ROOT }) };
  switch (step.kind) {
    case 'teacher': return tower(step.tower, t('cogitaRegions.next.teacher', { name: name.tower(step.tower) }));
    case 'resume': {
      if (step.what === 'story') {
        /* A story that is the goal comes first also when it is not begun. */
        const begun = (next.layers.stories.find((s) => s.id === step.id)?.progress?.partsDone ?? 0) > 0;
        return story(step.id, t(begun ? 'cogitaRegions.next.resumeStory' : 'cogitaNext.goalStory', { name: name.thing(step.id) }), t(begun ? 'cogitaNext.go.storyOn' : 'cogitaNext.go.story'));
      }
      if (step.what === 'lab') return lab(step.id, t('cogitaRegions.next.resumeLab', { name: name.thing(step.id), stage: stage(step.id), of: LAB_STAGES }));
      const to = still.at.lines.sections.get(step.id)?.to;
      return {
        what: 'path', button: t('cogitaNext.go.path'), href: withGo(map, { what: 'path', id: step.id }),
        say: to !== undefined && still.at.world.places.has(to) ? t('cogitaNext.path', { name: name.tower(to) }) : t('cogitaNext.pathOpen')
      };
    }
    case 'fading': return { what: 'review', say: t('cogitaRegions.next.fading', { name: name.region(step.region), count: step.towers.length }), button: t('cogitaNext.go.review'), href: withGo(map, { what: 'review', id: step.region }) };
    case 'choose': return { what: 'choose', say: t('cogitaRegions.next.choose'), button: t('cogitaNext.openMap'), href: map, regions: step.regions.map((key) => ({ key, name: name.region(key) })) };
    default: {
      const s = step.step;
      if (step.waits !== undefined) return { ...region(step.region), say: t('cogitaNext.waits', { thing: name.thing(step.waits) }) };
      if (step.opens !== undefined && step.tower !== undefined) return tower(step.tower, t('cogitaNext.opens', { thing: name.thing(step.opens), name: name.tower(step.tower) }));
      /* 2026-12-26 — nothing here can be begun: the next tower waits for something (in another world, too); its box shows what and the way there. */
      if (s.kind === 'towers' && step.tower !== undefined && next.model.towers.has(step.tower) && !needsMet(next.model, next.state, step.tower)) return tower(step.tower, t('cogitaNext.waits', { thing: name.tower(step.tower) }));
      if (s.kind === 'towers') return step.tower === undefined ? region(step.region) : tower(step.tower, t('cogitaRegions.next.towers', { region: name.region(step.region), name: name.tower(step.tower) }));
      if (s.kind === 'lab' && s.lab !== undefined) return lab(s.lab, t('cogitaRegions.next.lab', { name: name.thing(s.lab), stage: stage(s.lab), of: LAB_STAGES }));
      if (s.story !== undefined) return story(s.story, t(s.kind === 'answer' ? 'cogitaRegions.next.answer' : 'cogitaRegions.next.question', { name: name.thing(s.story) }), t(s.kind === 'answer' ? 'cogitaNext.go.storyOn' : 'cogitaNext.go.story'));
      return region(step.region);
    }
  }
}

/** The same for a base of facts (`factsNext.ts`). */
export function factsWords(step: FactsStep, { t, href }: { readonly t: T; readonly href: (...tail: readonly string[]) => string }): NextWords {
  if (step.kind === 'due') return { what: 'due', say: t('cogitaNext.facts.due', { count: step.count }), button: t('cogitaNext.facts.goDue'), href: href('nauka') };
  if (step.kind === 'none') return { what: 'done', say: t('cogitaNext.facts.none'), button: t('cogitaNext.facts.goNone'), href: href('nauka') };
  const name = step.name.trim() === '' ? t(step.kind === 'story' ? 'cogitaNext.facts.aStory' : 'cogitaNext.facts.aFlow') : step.name;
  return {
    what: step.kind, say: t(step.begun ? 'cogitaNext.facts.begun' : 'cogitaNext.facts.fresh', { name }), button: t(step.begun ? 'cogitaNext.facts.goOn' : 'cogitaNext.facts.goBegin'),
    href: step.kind === 'story' ? href('odcinki', step.id) : href('przebiegi', step.id, 'graj')
  };
}
