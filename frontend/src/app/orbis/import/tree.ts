/**
 * ORBIS IMPORT — THE FIVE FORMATS AS A TREE (`core/jsonTree.ts`): the description beside the import, the examples to insert and what the MCP
 * lists. The fields come from `formats.ts`, by which the documents are read; only their words are in the locales.
 */

import { t } from '../../core/i18n';
import { describe, keyLines, type JsonNode, type JsonSample } from '../../core/jsonTree';
import { exampleAddition, exampleFilters, exampleRegion, exampleStory, exampleTower, exampleWorld } from './example';
import { DOCUMENT, FORMAT_OF, type DocKind, type NodeSpec } from './formats';

/** Fields that mean the same everywhere. */
const COMMON: ReadonlySet<string> = new Set(['version', 'collection', 'state', 'was']);

function fieldText(node: NodeSpec, key: string, format: string): string {
  const { sort } = node.fields[key]!;
  if (key === 'name') return t(`orbisImport.format.common.${sort === 'newName' ? 'nameOrBase' : 'name'}`);
  return COMMON.has(key) || sort === 'fixed' ? t(`orbisImport.format.common.${key}`, { format }) : t(`orbisImport.format.${node.key}.${key}`);
}

function nodeOf(spec: NodeSpec, format: string, more: Partial<JsonNode> = {}, last: readonly JsonNode[] = []): JsonNode {
  const kids = Object.values(spec.fields).flatMap(({ sort }) => (typeof sort === 'string' ? [] : [sort]));
  const node: JsonNode = {
    key: `orbis:${spec.key}`,
    get title() { return t(`orbisImport.part.${spec.key}.title`); },
    text: () => `${t(`orbisImport.part.${spec.key}.says`)}\n${keyLines(Object.fromEntries(Object.keys(spec.fields).map((key) => [key, fieldText(spec, key, format)])))}`,
    inside: () => [...kids.map((kid) => nodeOf(kid, format)), ...last],
  };
  /* The getters of `more` stay getters: a spread would read them now, before a lazy part's words are there. */
  return Object.defineProperties(node, Object.getOwnPropertyDescriptors(more));
}

const RULES: JsonNode = { key: 'orbis:rules', get title() { return t('orbisImport.part.rules.title'); }, text: () => t('orbisImport.part.rules.says') };
const sample = (key: string, doc: () => unknown): JsonSample => ({ get label() { return t(`orbisImport.sample.${key}`); }, doc });
const SAMPLES: Readonly<Record<DocKind, () => readonly JsonSample[]>> = {
  world: () => [sample('world', exampleWorld)], region: () => [sample('region', exampleRegion), sample('addition', exampleAddition)], tower: () => [sample('tower', exampleTower)], filter: () => [sample('filter', exampleFilters)], story: () => [sample('story', exampleStory)]
};

const root = (kind: DocKind): JsonNode => nodeOf(DOCUMENT[kind], FORMAT_OF[kind], { get short() { return t(`orbisImport.doc.${kind}`); }, samples: SAMPLES[kind] } as Partial<JsonNode>, [RULES]);

export const WORLD_JSON: JsonNode = root('world');
export const REGION_JSON: JsonNode = root('region');
export const TOWER_JSON: JsonNode = root('tower');
export const ORBIS_JSON: Readonly<Record<DocKind, JsonNode>> = { world: WORLD_JSON, region: REGION_JSON, tower: TOWER_JSON, filter: root('filter'), story: root('story') };

export const orbisDescription = (kind: DocKind): string => describe(ORBIS_JSON[kind]);
