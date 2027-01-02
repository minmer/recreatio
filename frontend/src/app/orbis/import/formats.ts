/**
 * ORBIS IMPORT — THE FIVE FORMATS AS DATA: every field once, with its sort and where it is allowed. From here come the reading
 * (`shape.ts`), the description beside the import, the MCP list (`tree.ts`) and what counts as unknown. Contract: documentation/orbis/FORMAT.md.
 */

export const WORLD_FORMAT = 'recreatio/orbis-world';
export const REGION_FORMAT = 'recreatio/orbis-region';
export const TOWER_FORMAT = 'recreatio/orbis-tower';
export const FILTER_FORMAT = 'recreatio/orbis-filter';
export const STORY_FORMAT = 'recreatio/orbis-story';
export const ORBIS_VERSION = 1;
export const ORBIS_PART = 'orbis';

export type DocKind = 'world' | 'region' | 'tower' | 'filter' | 'story';
export const FORMAT_OF: Readonly<Record<DocKind, string>> = { world: WORLD_FORMAT, region: REGION_FORMAT, tower: TOWER_FORMAT, filter: FILTER_FORMAT, story: STORY_FORMAT };
export const kindOf = (format: string): DocKind | null => (Object.keys(FORMAT_OF) as DocKind[]).find((k) => FORMAT_OF[k] === format) ?? null;
/** For the earlier imports: does this document belong to Orbis? */
export const isOrbisFormat = (format: unknown): boolean => typeof format === 'string' && format.trim().toLowerCase().startsWith('recreatio/orbis-');

/** A name: lower-case letters, digits and `-`. */
export const NAME = /^[a-z0-9][a-z0-9-]*$/;
/** A name of this layer, or `handle:name` for a thing of a base. */
export const OWN_OR_BASE = /^(?:[^\s:/]+:)?[a-z0-9][a-z0-9-]*$/;

export type Sort =
  /** `newName`: a name of this layer or, with a handle, one of a base. */
  | 'name' | 'newName' | 'text' | 'words' | 'count' | 'ref' | 'refs' | 'names' | 'shares' | 'losses' | 'ask' | 'any' | 'part' | 'yesNo' | 'fixed'
  /** Repetition intervals: the first one in minutes, and how many times longer each next one is. */
  | 'interval' | 'growth'
  /** A class (a whole number from 0 to 99), and the first calendar year of a school year. */
  | 'class' | 'year'
  /** At which depth of the regions a region is one city in the town view: a whole number from 1 to 9. */
  | 'level'
  /** A sentence stands above: `true` to the end of the slide, or for how many sentences. */
  | 'above'
  /** Of a story: the kind of a step, conditions, values set or added, a stretch of seconds, which words are spoken when. */
  | 'stepType' | 'when' | 'values' | 'sums' | 'span' | 'sync'
  /** Any name or path, as the author writes it: a medium of the story, or its path in the ZIP. */
  | 'medium'
  /** The picture of a slide: the name of one of the tower, or `{ "board": … }`. */
  | 'picture';

export interface FieldSpec {
  readonly sort: Sort | NodeSpec;
  readonly list?: true;
  /** Without it the item says nothing. */
  readonly must?: true;
  /** `null` is allowed: it clears the field, or says "the world itself" for `in`. */
  readonly clear?: true;
  /** A text instead of the object is its `name`, or the field named here. */
  readonly short?: true | string;
}
export interface NodeSpec {
  /** The key of its texts: `orbisImport.format.<key>`. */
  readonly key: string;
  readonly fields: Readonly<Record<string, FieldSpec>>;
}

const NAMED: Readonly<Record<string, FieldSpec>> = { name: { sort: 'name', must: true }, was: { sort: 'name' } };

/** One sentence. What it touches is named as in the picture. */
export const SAYING: NodeSpec = { key: 'saying', fields: { text: { sort: 'words', must: true }, show: { sort: 'names' }, hide: { sort: 'names' }, back: { sort: 'names' }, highlight: { sort: 'names' }, above: { sort: 'above' } } };
export const PICTURE: NodeSpec = { key: 'picture', fields: { ...NAMED, board: { sort: 'any' } } };
/** A text alone is its path. */
export const SOUND: NodeSpec = { key: 'sound', fields: { package: { sort: 'text' }, words: { sort: 'words', clear: true } } };
export const ASKED_SOUND: NodeSpec = { key: 'askedSound', fields: { ...SOUND.fields, needed: { sort: 'yesNo' } } };
export const SLIDE: NodeSpec = {
  key: 'slide', fields: { ...NAMED, text: { sort: 'words' }, drawing: { sort: 'any', clear: true }, image: { sort: { key: 'image', fields: { alt: { sort: 'words' }, package: { sort: 'text' } } }, clear: true }, audio: { sort: SOUND, clear: true, short: 'package' },
    groups: { sort: 'refs' }, picture: { sort: 'picture', clear: true }, says: { sort: SAYING, list: true, clear: true } }
};
export const ENTRANCE: NodeSpec = { key: 'entrance', fields: { ...NAMED, title: { sort: 'words', clear: true }, needs: { sort: 'refs' }, slides: { sort: SLIDE, list: true } } };
export const GROUP: NodeSpec = { key: 'group', fields: { ...NAMED, title: { sort: 'words' } } };
export const MISTAKE: NodeSpec = { key: 'mistake', fields: { answer: { sort: 'any', must: true }, loses: { sort: 'losses', must: true } } };
export const QUESTION: NodeSpec = {
  key: 'question', fields: { ...NAMED, groups: { sort: 'refs' }, covers: { sort: 'shares' }, ask: { sort: 'ask' }, audio: { sort: ASKED_SOUND, clear: true, short: 'package' }, mistakes: { sort: MISTAKE, list: true } }
};
export const BRIDGE: NodeSpec = { key: 'bridge', fields: { ...NAMED, to: { sort: 'ref' }, slides: { sort: SLIDE, list: true } } };
export const REST: NodeSpec = { key: 'rest', fields: { on: { sort: 'text', must: true }, place: { sort: 'text' }, role: { sort: 'text' } } };
const REMOVE_IN_TOWER: NodeSpec = {
  key: 'removeInTower', fields: { questions: { sort: 'names' }, groups: { sort: 'names' }, slides: { sort: 'names' }, entrances: { sort: 'names' }, bridges: { sort: 'names' }, pictures: { sort: 'names' } }
};
export const TOWER: NodeSpec = {
  key: 'tower',
  fields: {
    name: { sort: 'newName', must: true }, was: { sort: 'name' }, title: { sort: 'words' }, minutes: { sort: 'count' }, pictures: { sort: PICTURE, list: true }, slides: { sort: SLIDE, list: true }, entrances: { sort: ENTRANCE, list: true },
    groups: { sort: GROUP, list: true }, questions: { sort: QUESTION, list: true }, bridges: { sort: BRIDGE, list: true }, rests: { sort: REST, list: true }, remove: { sort: REMOVE_IN_TOWER }
  }
};
export const REGION: NodeSpec = {
  key: 'region', fields: { name: { sort: 'newName', must: true }, was: { sort: 'name' }, in: { sort: 'ref', clear: true }, title: { sort: 'words' }, question: { sort: 'words' } }
};
export const SHELF: NodeSpec = { key: 'shelf', fields: { name: { sort: 'name', must: true }, part: { sort: 'part', must: true }, library: { sort: 'text' } } };
export const SPACING: NodeSpec = { key: 'spacing', fields: { first: { sort: 'interval', must: true }, growth: { sort: 'growth', must: true }, locked: { sort: 'yesNo' } } };
export const WORLD: NodeSpec = {
  key: 'world', fields: { title: { sort: 'words' }, language: { sort: 'text' }, audience: { sort: 'text' }, viewpoint: { sort: 'text' }, spacing: { sort: SPACING, clear: true }, cityLevel: { sort: 'level', clear: true }, shelves: { sort: SHELF, list: true } }
};
/** What a filter names; what it leaves out has the same four lists. */
export const THINGS = ['regions', 'towers', 'groups', 'questions'] as const;
const LISTS: Readonly<Record<string, FieldSpec>> = { regions: { sort: 'refs' }, towers: { sort: 'refs' }, groups: { sort: 'refs' }, questions: { sort: 'refs' } };
const titled = (key: string): NodeSpec => ({ key, fields: { name: { sort: 'name', must: true }, title: { sort: 'words' } } });
export const FILTER: NodeSpec = {
  key: 'filter',
  fields: {
    ...NAMED, title: { sort: 'words' }, for: { sort: 'words' }, curriculum: { sort: titled('curriculum'), clear: true, short: true }, subject: { sort: titled('subject'), short: true }, class: { sort: 'class' },
    since: { sort: 'year', clear: true }, ...LISTS, except: { sort: { key: 'except', fields: LISTS } }, remove: { sort: { key: 'removeInFilter', fields: LISTS } }
  }
};

/** One way out of a choice. */
export const OPTION: NodeSpec = { key: 'option', fields: { name: { sort: 'name' }, text: { sort: 'words', must: true }, to: { sort: 'name', must: true, clear: true }, when: { sort: 'when' }, set: { sort: 'values' }, add: { sort: 'sums' } } };
const WAY: FieldSpec = { sort: 'name', clear: true };
/** The fields carry the names a step has in the stories of a knowledge base, where there is the same thing. */
export const STEP: NodeSpec = {
  key: 'step',
  fields: {
    ...NAMED, type: { sort: 'stepType' }, title: { sort: 'words', clear: true }, text: { sort: 'words', clear: true }, speaker: { sort: 'words', clear: true }, drawing: { sort: 'any', clear: true }, image: { sort: 'medium', clear: true }, alt: { sort: 'words' },
    audio: { sort: 'medium', clear: true }, piece: { sort: 'span', clear: true }, sync: { sort: 'sync', clear: true }, syncFile: { sort: 'text' }, music: { sort: 'medium', clear: true }, video: { sort: 'medium', clear: true }, rest: { sort: 'words', clear: true },
    question: { sort: 'ref' }, predict: { sort: 'yesNo' }, options: { sort: OPTION, list: true }, once: { sort: 'yesNo' }, when: { sort: 'when' }, yes: WAY, no: WAY, set: { sort: 'values' }, add: { sort: 'sums' },
    next: WAY, right: WAY, wrong: WAY, partial: WAY
  }
};
export const MEDIUM: NodeSpec = { key: 'medium', fields: { ...NAMED, title: { sort: 'words' }, mime: { sort: 'text' }, duration: { sort: 'count' }, package: { sort: 'text' } } };
const LINKS: Readonly<Record<string, FieldSpec>> = { towers: { sort: 'refs' }, groups: { sort: 'refs' } };
export const STORY: NodeSpec = {
  key: 'story',
  fields: {
    ...NAMED, title: { sort: 'words' }, says: { sort: 'words' }, regions: { sort: 'refs' }, ...LINKS, needs: { sort: { key: 'storyNeeds', fields: LINKS } }, introduces: { sort: { key: 'storyIntroduces', fields: LINKS } }, minutes: { sort: 'count' },
    start: { sort: 'name' }, pause: { sort: 'count' }, media: { sort: MEDIUM, list: true }, steps: { sort: STEP, list: true }, remove: { sort: { key: 'removeInStory', fields: { steps: { sort: 'names' }, media: { sort: 'names' } } } }
  }
};

const HEAD: Readonly<Record<string, FieldSpec>> = { format: { sort: 'fixed', must: true }, version: { sort: 'fixed', must: true }, part: { sort: 'fixed' }, collection: { sort: 'text' }, state: { sort: 'count' } };
export const DOCUMENT: Readonly<Record<DocKind, NodeSpec>> = {
  world: { key: 'worldDocument', fields: { ...HEAD, world: { sort: WORLD }, regions: { sort: REGION, list: true }, remove: { sort: { key: 'removeInWorld', fields: { regions: { sort: 'names' }, shelves: { sort: 'names' } } } } } },
  region: { key: 'regionDocument', fields: { ...HEAD, region: { sort: REGION, must: true }, towers: { sort: TOWER, list: true }, remove: { sort: { key: 'removeInRegion', fields: { towers: { sort: 'names' } } } } } },
  tower: { key: 'towerDocument', fields: { ...HEAD, region: { sort: 'ref' }, tower: { sort: TOWER, must: true } } },
  filter: { key: 'filterDocument', fields: { ...HEAD, filters: { sort: FILTER, list: true }, remove: { sort: { key: 'removeInFilters', fields: { filters: { sort: 'names' } } } } } },
  story: { key: 'storyDocument', fields: { ...HEAD, stories: { sort: STORY, list: true }, remove: { sort: { key: 'removeInStories', fields: { stories: { sort: 'names' } } } } } }
};

/** Values the app computes itself; an author never writes them. */
export const COMPUTED: ReadonlySet<string> = new Set(['height', 'position', 'reach', 'x', 'y', 'land', 'common', 'id', 'n']);

/** What a question of a knowledge base holds inside itself and Orbis beside it → the field where it belongs. */
export const ASK_ELSEWHERE: Readonly<Record<string, string>> = { covers: 'covers', needs: 'covers', about: 'groups', group: 'groups', explain: 'slides', tags: 'mistakes' };
/** What a question may hold besides the fields of its form (`cogita/questionTypes.ts`). */
export const ASK_SHARED: readonly string[] = ['form', 'prompt', 'hints', 'explanation', 'params', 'let', 'require', 'time', 'difficulty', 'map', 'drawing', 'calculator', 'rule', 'sigFigs', 'quantity'];
