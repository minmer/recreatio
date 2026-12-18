/**
 * 2026-11-09 — DIE LISTE FÜR AUTOREN (spec §11, Korrektur 7): was an den Daten der Karte schadet, nur für Schreibende. Aus dem
 * Lesen der Welt (`wmGraph.ts`: Kreise, baumelnde Verweise, Teil und Voraussetzung zugleich …), aus den Linien (`wmLines.ts`:
 * Erzählungen ohne Orte, unbekannte Bedingungen, Mitglieder eines Wątek ohne Abstecher, eine Einheit, die die Voraussetzung einer
 * Schwester verlangt, ein später Anfang …), aus der Gestalt der Insel (kein Gleis gefunden — rot). Rein (ohne React).
 */

import type { Geometry } from './wmGeometry';
import { ISSUE_CODES, type Lines, type WmIssue, type World } from './wmTypes';

/** Gleise, die A* nicht fand: gerade gezogen, rot in der Liste (spec §11 — der Test der Gleise schlägt dann fehl). */
function noRouteIssues(g: Pick<Geometry, 'noRoute'> | null): WmIssue[] {
  return (g?.noRoute ?? []).map(([a, b]): WmIssue => ({ code: 'noRoute', level: 'error', ids: [a, b] }));
}

const RANK: Readonly<Record<WmIssue['level'], number>> = { error: 0, warning: 1, info: 2 };

/** Alles zusammen, das Schlimmste zuerst, dann in der Reihenfolge der Arten. */
export function authorIssues(world: Pick<World, 'issues'>, lines: Pick<Lines, 'issues'>, geometry: Pick<Geometry, 'noRoute'> | null): WmIssue[] {
  const all = [...world.issues, ...lines.issues, ...noRouteIssues(geometry)];
  return all.sort((a, b) => (RANK[a.level] - RANK[b.level]) || (ISSUE_CODES.indexOf(a.code) - ISSUE_CODES.indexOf(b.code)));
}
