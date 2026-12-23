/**
 * THE BOARD OF A STRUCTURE, WHETHER THERE IS ONE (2026-12-23) — pure and light (no scene engine), for a page that wants to hide
 * the section of the board (`StructureBoard.tsx` itself says a short line when there is nothing).
 */

import type { Lookup } from '../../../library/libraryKinds';
import { allNodes, type WorkModel } from '../../work/workModel';

/** A structure has a board when it has at least one part (a node): its islands, and the sermons on them. */
export function hasStructureBoard(model: WorkModel, _look?: Lookup): boolean {
  return allNodes(model).length > 0;
}

/** The text of the node a thing of the structure's board stands for (`structureScene` `pointOf` gives the node id), or `null`. */
export function textOfNode(model: WorkModel, nodeId: string | undefined): string | null {
  if (nodeId === undefined) return null;
  return allNodes(model).find((n) => n.id === nodeId)?.text ?? null;
}
