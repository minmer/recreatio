/**
 * P5 — EINE GRUPPE AUS EINEM BAUPLAN, rein (ohne Dienst, ohne Schlüssel). `scripts/app-group-blueprints-check.mjs` prüft es.
 *
 * <b>Ein Format.</b> Ein Bauplan ist ein Dokument `recreatio/community` (COMMUNITIES.md) mit Positionen, EINEM Bauplan
 * und einer Einheit, die aus ihm kommt (`"from"`). Was eine Gruppe darüber hinaus braucht, steht im selben Format:
 * `words` (die Namen in en/de/pl), `learns` (welche Position lernt — Gelenk 10), `link` (ein Link zum Beitreten),
 * `things` (Rozmowa, Kanał, Terminarz; ein Formular, eine Baza wiedzy), `under` und `rename`. Kein Code nennt eine
 * Art von Gruppe: die mitgelieferten Baupläne sind Dateien (`groups/blueprints/*.json`), jeder weitere kommt aus einer
 * Datei oder aus einer bestehenden Gruppe („Zapisz jako wzór", `shapeToBlueprint`).
 *
 * <b>Was sich die Gruppe merkt</b> (`StoredGroup`, versiegelt unter ihrem Epochenschlüssel wie das Dokument einer
 * Einheit): den Bauplan, aus dem sie entstand (ohne Menschen), welche Rolle welche Position ist, die Links, und was
 * von den Dingen schon da ist. Daraus liest Cogita, welche Rolle lernt (`learningRoleIn`).
 */

import { freeKey, keyFrom } from '../areas/areaJson';
import type { ProfileKind } from '../areas/profile';
import {
  COMMUNITY_FORMAT, blueprintOf, isRights, levelOf, positionsOf, thingKey, wordOf,
  type Blueprint, type CommunityDoc, type Level, type Position, type Rights, type Settings, type Thing, type Words
} from '../communities/community';
import { readCommunity } from '../communities/communityJson';
import { t } from '../core/i18n';

/** Höchstens so viele Positionen: jede ist eine Rolle und vielleicht ein Link — beides in derselben Anfrage. */
export const MAX_POSITIONS = 12;

export type BlueprintFrom = 'built-in' | 'device' | 'file';

export interface GroupBlueprint {
  /** `built-in:<Schlüssel>`, `device:<Schlüssel>`, `file:<Schlüssel>`. */
  readonly id: string;
  readonly from: BlueprintFrom;
  readonly doc: CommunityDoc;
  readonly blueprint: Blueprint;
  readonly positions: readonly Position[];
  readonly warnings: readonly string[];
}

/** Ein Dokument als Bauplan einer Gruppe lesen — der Bauplan der Einheit, sonst der einzige. */
export function readBlueprint(raw: unknown, from: BlueprintFrom): { blueprint: GroupBlueprint } | { error: string } {
  const read = readCommunity(raw);
  if ('error' in read) return read;
  const { doc, warnings } = read;
  const blueprint = blueprintOf(doc, doc.unit) ?? (doc.blueprints.length === 1 ? doc.blueprints[0] : undefined);
  if (blueprint === undefined) return { error: t('groups.blueprint.none') };
  const positions = positionsOf(doc, { ...doc.unit, from: blueprint.key });
  if (positions.length === 0) return { error: t('groups.blueprint.noRoles') };
  if (positions.length > MAX_POSITIONS) return { error: t('groups.blueprint.tooMany', { max: MAX_POSITIONS }) };
  return { blueprint: { id: `${from}:${blueprint.key}`, from, doc, blueprint, positions, warnings } };
}

export const blueprintName = (bp: Pick<GroupBlueprint, 'blueprint'>, lang: string): string =>
  wordOf(bp.blueprint.words, bp.blueprint.name, lang);

export const positionName = (p: Pick<Position, 'words' | 'name'>, lang: string): string => wordOf(p.words, p.name, lang);

/** „<Position> · <Gruppe>" — der Name der Rolle, versiegelt unter ihrem Schlüssel; höchstens 80 Zeichen. */
export const roleNameIn = (p: Pick<Position, 'words' | 'name'>, groupName: string, lang: string): string =>
  `${positionName(p, lang)} · ${groupName.trim()}`.slice(0, 80);

/* -- Positions one is asked about --------------------------------------------------------------------------------- */

/** The positions a new group gets only if somebody ticks them. A blueprint of nothing else has none to ask about. */
export const optionalOf = (bp: Pick<GroupBlueprint, 'positions'>): readonly Position[] =>
  bp.positions.every((p) => p.optional === true) ? [] : bp.positions.filter((p) => p.optional === true);

/** The blueprint with only those optional positions that were chosen (their keys); every other position stays. */
export function withOptional(bp: GroupBlueprint, chosen: readonly string[] = []): GroupBlueprint {
  const out = new Set(optionalOf(bp).filter((p) => !chosen.includes(p.key)).map((p) => p.key));
  if (out.size === 0) return bp;
  return { ...bp, positions: bp.positions.filter((p) => !out.has(p.key)), blueprint: { ...bp.blueprint, positions: (bp.blueprint.positions ?? []).filter((k) => !out.has(k)) } };
}

/**
 * The blueprint of a group that describes how one enters it (`on`): a position with `rightsDescribed` gets those rights. There whoever takes
 * part talks as themselves, so they need no right to change things. In every other group it stays as it stands.
 */
export function withEntry(bp: GroupBlueprint, on: boolean): GroupBlueprint {
  if (!on || bp.positions.every((p) => p.rightsDescribed === undefined)) return bp;
  return { ...bp, positions: bp.positions.map(({ rightsDescribed, ...p }) => (rightsDescribed === undefined ? p : { ...p, rights: rightsDescribed })) };
}

/* -- Der Plan ------------------------------------------------------------------------------------------------- */

export type NowThing = 'chat' | 'channel' | 'calendar';
export type LaterThing = Exclude<Thing, string>;

export interface PlannedRole {
  readonly key: string;
  readonly name: string;
  readonly rights: Rights;
  readonly capability: Level;
  readonly learns: boolean;
  /** Ein Link zum Beitreten, so viele Tage gültig — `null`: keiner. */
  readonly linkDays: number | null;
  /** Wer über den Link kommt, führt die Rolle (nimmt in ihrem Namen auf) — nur bei „lead". */
  readonly linkLeads: boolean;
}

export interface GroupPlan {
  readonly name: string;
  readonly kind: ProfileKind | null;
  readonly roles: readonly PlannedRole[];
  /** Tragen Rechte: entstehen in derselben Anfrage wie die Gruppe. */
  readonly now: readonly NowThing[];
  /**
   * Tragen Rechte, können aber noch nicht entstehen: eine Rozmowa (auch ein Kanał) nimmt erst etwas an, wenn jemand
   * für die Daten geradesteht (0129). Die Gruppe sagt dann, dass sie fehlt; „Uzupełnij" legt sie an, sobald es so ist.
   */
  readonly waits: readonly NowThing[];
  /** Tragen keine Rechte: folgen danach; fehlt eines, sagt es die Gruppe. */
  readonly later: readonly LaterThing[];
}

/** `talk` — steht über dem Platz der Gruppe jemand für die Daten gerade? Sonst warten Rozmowa und Kanał. */
export function planGroup(bp: GroupBlueprint, name: string, lang: string, talk = true): GroupPlan {
  const things = bp.blueprint.things ?? [];
  const rightsNow = things.filter((x): x is NowThing => typeof x === 'string');
  return {
    name: name.trim(),
    kind: bp.blueprint.kind ?? null,
    roles: bp.positions.map((p) => ({
      key: p.key,
      name: roleNameIn(p, name, lang),
      rights: p.rights,
      capability: levelOf(p.rights),
      learns: p.learns === true,
      linkDays: p.link?.days ?? null,
      linkLeads: p.rights === 'lead'
    })),
    now: rightsNow.filter((x) => talk || x === 'calendar'),
    waits: rightsNow.filter((x) => !talk && x !== 'calendar'),
    later: things.filter((x): x is LaterThing => typeof x !== 'string')
      /* Ein Formular, das eine Position gibt, die es nicht gibt, gibt keine. */
      .map((x) => ('form' in x && x.feeds !== undefined && !bp.positions.some((p) => p.key === x.feeds) ? { form: x.form, ...(x.words === undefined ? {} : { words: x.words }) } : x))
  };
}

/** Was eine neue Gruppe fehlerfrei machen lässt — sonst der Grund. */
export function planProblem(plan: GroupPlan): string | null {
  if (plan.name === '') return t('groups.create.needName');
  if (plan.name.length > 120) return t('groups.create.nameLong');
  return null;
}

/* -- Was die Gruppe sich merkt -------------------------------------------------------------------------------- */

export interface StoredGroup {
  readonly kind: 'group';
  /** Der Bauplan, aus dem sie entstand — ein Dokument `recreatio/community` ohne Menschen. */
  readonly blueprint: Readonly<Record<string, unknown>>;
  /** Position → Rolle. */
  readonly roles: Readonly<Record<string, string>>;
  /** Position → Link (`invitationId`). */
  readonly links: Readonly<Record<string, string>>;
  /** Die Position, die lernt — `null`: keine. */
  readonly learns: string | null;
  /** Ding (`thingKey`) → was entstand; `null`: fehlt noch. */
  readonly things: Readonly<Record<string, string | null>>;
  readonly createdAt: string;
}

export const isStoredGroup = (value: unknown): value is StoredGroup =>
  value !== null && typeof value === 'object' && (value as { kind?: unknown }).kind === 'group'
  && typeof (value as { roles?: unknown }).roles === 'object';

/** Gelenk 10 — die Rolle, die lernt; `null`: die Gruppe sagt es nicht (eine ältere, oder keine Position lernt). */
export const learningRoleIn = (stored: StoredGroup | null): string | null =>
  stored === null || stored.learns === null ? null : stored.roles[stored.learns] ?? null;

/** Der Bauplan als Dokument — so, wie er in einer Datei steht, ohne Menschen. */
export function blueprintDocOf(bp: GroupBlueprint): Record<string, unknown> {
  return {
    format: COMMUNITY_FORMAT,
    version: 1,
    name: bp.doc.name,
    positions: bp.positions,
    blueprints: [bp.blueprint],
    unit: { key: 'group', name: bp.blueprint.name, from: bp.blueprint.key }
  };
}

export function storedFor(bp: GroupBlueprint, plan: GroupPlan, roles: Readonly<Record<string, string>>, links: Readonly<Record<string, string>>,
  made: Readonly<Record<string, string>>, at: Date = new Date()): StoredGroup {
  const things: Record<string, string | null> = {};
  for (const x of [...plan.now, ...plan.waits, ...plan.later]) things[thingKey(x)] = made[thingKey(x)] ?? null;
  return {
    kind: 'group',
    blueprint: blueprintDocOf(bp),
    roles, links,
    learns: plan.roles.find((r) => r.learns)?.key ?? null,
    things,
    createdAt: at.toISOString()
  };
}

/** Was von den Dingen der Gruppe noch fehlt (in der Reihenfolge des Bauplans) — auch eine Rozmowa, die noch wartet. */
export function missingThings(stored: StoredGroup): Thing[] {
  const read = readBlueprint(stored.blueprint, 'device');
  if ('error' in read) return [];
  return (read.blueprint.blueprint.things ?? []).filter((x) => (stored.things[thingKey(x)] ?? null) === null);
}

/** Der Name des Bauplans, aus dem eine Gruppe entstand. */
export function storedBlueprintName(stored: StoredGroup, lang: string): string {
  const read = readBlueprint(stored.blueprint, 'device');
  return 'error' in read ? t('groups.blueprint.fallbackName') : blueprintName(read.blueprint, lang);
}

/** Fehlt etwas, das auf jemanden wartet, der für die Daten geradesteht? */
export const waitsForController = (missing: readonly Thing[]): boolean => missing.some((x) => x === 'chat' || x === 'channel');

/* -- „Zapisz jako wzór": aus einer bestehenden Gruppe ----------------------------------------------------------- */

export interface ShapeRole {
  readonly name: string;
  readonly capability: string;
  /** Aus dem Bauplan der Gruppe, wenn sie einen hat: die Position, wie sie dort stand. */
  readonly position?: Position;
}

export interface GroupShape {
  /** Wie der Bauplan heissen soll. */
  readonly name: string;
  readonly kind: ProfileKind | null;
  readonly roles: readonly ShapeRole[];
  readonly things: readonly Thing[];
  /** Wie die Gruppe heisst — wird aus den Namen der Rollen genommen („<Position> · <Gruppe>" → „<Position>"). */
  readonly groupName: string;
  readonly settings?: Settings;
  readonly under?: string;
  readonly rename?: string;
  readonly words?: Words;
}

const RIGHTS_OF: Readonly<Record<string, Rights>> = { admin: 'lead', write: 'member', read: 'participant' };

/** Der Name einer Rolle ohne den Namen der Gruppe dahinter. */
export function roleWord(name: string, groupName: string): string {
  const tail = ` · ${groupName.trim()}`;
  const bare = groupName.trim() !== '' && name.endsWith(tail) ? name.slice(0, -tail.length) : name;
  return bare.trim().slice(0, 60);
}

/**
 * Ein Bauplan aus einer Gruppe — die Rollen und ihre Rechte, die Dinge, keine Menschen, keine Namen von Menschen. Eine
 * Rolle aus dem Bauplan der Gruppe bleibt, wie sie dort stand (Worte, lernt, Link); eine dazugekommene bekommt ihr
 * Recht aus ihrer Stufe im Bereich — auch eine aus dem Bauplan, deren Stufe jemand seither geändert hat (people/RightsTable.tsx).
 */
export function shapeToBlueprint(shape: GroupShape): Record<string, unknown> {
  const taken = new Set<string>();
  const positions: Position[] = [];
  for (const r of shape.roles) {
    const word = r.position !== undefined ? r.position.name : roleWord(r.name, shape.groupName);
    if (word === '') continue;
    const key = freeKey(r.position?.key ?? keyFrom(word, 32), taken, 32);
    taken.add(key);
    const rights: Rights = r.position !== undefined && isRights(r.position.rights) && levelOf(r.position.rights) === r.capability ? r.position.rights : RIGHTS_OF[r.capability] ?? 'participant';
    positions.push({ ...(r.position ?? {}), key, name: word, rights });
    if (positions.length >= MAX_POSITIONS) break;
  }
  const name = shape.name.trim().slice(0, 120) || shape.groupName.trim().slice(0, 120) || t('groups.blueprint.fallbackName');
  const key = keyFrom(name, 40);
  const blueprint: Blueprint = {
    key, name,
    ...(shape.words === undefined ? {} : { words: shape.words }),
    ...(shape.kind === null ? {} : { kind: shape.kind }),
    ...(shape.under === undefined ? {} : { under: shape.under }),
    positions: positions.map((p) => p.key),
    things: shape.things,
    ...(shape.rename === undefined ? {} : { rename: shape.rename }),
    ...(shape.settings === undefined ? {} : { settings: shape.settings })
  };
  return { format: COMMUNITY_FORMAT, version: 1, name, positions, blueprints: [blueprint], unit: { key: 'group', name, from: key } };
}
