/**
 * Was das Gruppenfenster vom Dienst holt (PEOPLE-AND-GROUPS.md §9, §17.3) — und die reinen Teile, die
 * `app-people-check` prüft: wer Mitglied ist, wer über einen Sitzungslink da ist, der Verlauf.
 */

import type { Member } from '../areas/area';
import type { SessionRow } from '../cogita/live';
import type { Position, Rights } from '../communities/community';
import { call, Unreachable, WorkspaceError } from '../core/session';
import type { StoredGroup } from '../groups/groupPlan';

/* -- Mitglieder ------------------------------------------------------------------------------------------- */

export interface MemberLine {
  roleId: string;
  kind: Member['kind'];
  /** Die höchste Stufe zuerst: `admin`, `write`, `read`; `certify` daneben. */
  how: string;
  certify: boolean;
  /** Eine Person (das Fenster öffnet sie) — oder eine Rolle, hinter der jemand steht. */
  person: boolean;
}

const RANK: Record<string, number> = { admin: 3, write: 2, read: 1 };

/** Rein — die Mitglieder, wer führt zuerst, dann wer schreibt, dann wer liest. */
export function memberLines(members: readonly Member[]): MemberLine[] {
  return members.map((m): MemberLine => {
    const levels = m.capabilities.filter((c) => RANK[c] !== undefined).sort((a, b) => RANK[b]! - RANK[a]!);
    return {
      roleId: m.roleId.toLowerCase(),
      kind: m.kind,
      how: levels[0] ?? (m.capabilities.includes('certify') ? 'certify' : 'read'),
      certify: m.capabilities.includes('certify'),
      person: m.kind === 'person' || m.kind === 'account'
    };
  }).sort((a, b) => (RANK[b.how] ?? 0) - (RANK[a.how] ?? 0));
}

/* -- Wer was tut (P5) ---------------------------------------------------------------------------------------- */

export interface GroupRoleRow {
  roleId: string;
  /** Das Wort des Bauplans, sonst der Name im Bereich, sonst `null` (die Ansicht sagt „Rola"). */
  name: string | null;
  /** Die Stufe im Bereich (`memberLines`). */
  how: string;
  /** Das Recht der Position im Bauplan — `null`: die Gruppe ist nicht aus einem. */
  rights: Rights | null;
  learns: boolean;
}

/**
 * Rein — die Rollen einer Gruppe: jedes Mitglied, das keine Person ist. Aus einem Bauplan in dessen Reihenfolge und
 * mit dessen Worten; was dazukam, danach nach Namen.
 */
export function groupRoleRows(
  members: readonly Member[], names: ReadonlyMap<string, string>, stored: StoredGroup | null,
  positions: readonly (Pick<Position, 'key' | 'rights' | 'learns'> & { readonly word: string })[]
): GroupRoleRow[] {
  const byRole = new Map<string, string>();
  for (const [key, roleId] of Object.entries(stored?.roles ?? {})) byRole.set(roleId.toLowerCase(), key);
  const rows = memberLines(members).filter((m) => !m.person).map((m) => {
    const key = byRole.get(m.roleId);
    const p = key === undefined ? undefined : positions.find((x) => x.key === key);
    return {
      row: { roleId: m.roleId, name: p?.word ?? names.get(m.roleId) ?? null, how: m.how, rights: p?.rights ?? null, learns: p?.learns === true },
      at: p === undefined ? Number.MAX_SAFE_INTEGER : positions.indexOf(p)
    };
  });
  return rows.sort((a, b) => a.at - b.at || (a.row.name ?? '').localeCompare(b.row.name ?? '')).map((x) => x.row);
}

/* -- Über einen Sitzungslink (§14.6) ---------------------------------------------------------------------- */

export interface LinkLine {
  sessionId: string;
  kind: string;
  until: Date;
  /** Wie viele gerade allein mit dem Link da sind — `null`: ein Dienst von vorher zählt sie nicht. */
  people: number | null;
}

/**
 * Rein — die Sitzungen, deren Link gerade lebt: „N Personen über Link, bis 18:40". Nie als Mitglieder: sie haben
 * keine Rolle, keinen Platz, kein Zertifikat.
 */
export function linkLines(sessions: readonly (SessionRow & { linkPeople?: number | null })[], now: Date = new Date()): LinkLine[] {
  const out: LinkLine[] = [];
  for (const s of sessions) {
    if (s.state === 'closed' || !s.joinable || s.joinUntil == null) continue;
    const until = new Date(s.joinUntil);
    if (Number.isNaN(until.getTime()) || until <= now) continue;
    out.push({ sessionId: s.sessionId, kind: s.kind, until, people: typeof s.linkPeople === 'number' ? s.linkPeople : null });
  }
  return out.sort((a, b) => a.until.getTime() - b.until.getTime());
}

/* -- Der Verlauf ------------------------------------------------------------------------------------------ */

export interface HistoryItem {
  kind: 'joined' | 'left' | 'change';
  at: string;
  /** joined/left: wer; change: die Rolle, unter der es erlaubt war. */
  roleId: string;
  roleKind?: string | null;
  thing?: 'role' | 'area' | string | null;
  thingId?: string | null;
  act?: string | null;
  byRoleId?: string | null;
  personId?: string | null;
}

export interface GroupHistory {
  items: HistoryItem[];
  /** Die Gruppe ist älter als der Verlauf: was davor geschah, steht nirgends. */
  before: boolean;
}

const HISTORY_KINDS: ReadonlySet<string> = new Set(['joined', 'left', 'change']);

/** Rein — aus der Antwort des Dienstes; was diese Fassung nicht kennt, fällt weg. */
export function historyItemsOf(wire: unknown): GroupHistory {
  const raw = wire as { items?: unknown; before?: unknown } | null;
  const items = Array.isArray(raw?.items) ? (raw!.items as HistoryItem[]) : [];
  return {
    items: items.filter((i) => i !== null && typeof i === 'object' && HISTORY_KINDS.has(i.kind) && typeof i.at === 'string' && typeof i.roleId === 'string'),
    before: raw?.before === true
  };
}

/**
 * Der Verlauf einer Gruppe — nur wer sie führt bekommt ihn. `locked`: der Betrachter liest die Gruppe, führt sie aber
 * nicht (403 `history-leaders`); `null`: er liest sie nicht, oder ein Dienst von vorher kennt die Frage nicht.
 */
export async function historyOf(areaId: string): Promise<GroupHistory | 'locked' | null> {
  try {
    return historyItemsOf(await call<unknown>(`/workspace/area/${encodeURIComponent(areaId)}/history`));
  } catch (e) {
    const code = e instanceof WorkspaceError ? (e.detail as { code?: unknown } | null)?.code : null;
    if (code === 'history-leaders') return 'locked';
    if (e instanceof WorkspaceError && !(e instanceof Unreachable)) return null;
    throw e;
  }
}
