/** ORBIS — the repetition intervals the author suggests: of the highest layer that says something. `null`: none does, those of the app hold. */

import type { WorldEntry } from '../content/content';
import type { World } from './world';

export const suggestedSpacing = (world: Pick<World, 'layers'>): NonNullable<WorldEntry['spacing']> | null =>
  [...world.layers].reverse().find((l) => l.world.spacing !== undefined)?.world.spacing ?? null;
