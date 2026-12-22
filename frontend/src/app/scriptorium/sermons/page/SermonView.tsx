/**
 * THE ONE SERMON PAGE IN THE WORKSPACE (2026-12-23) — header with where it belongs, Konspekt, deliveries with player and
 * transcript, materials and companions („Na ten dzień"), parallels, shared parts, plan and body; four views of one content
 * (Tafla, Transkrypt, Artykuł, Plan) that keep the chosen point. Provides the `PlayerBus`. Stub until built.
 */

import type { Me } from '../../../core/me';
import type { Who } from '../../../core/session';
import type { SermonViewKind } from '../modes';
import type { SermonDesk } from '../useSermonDesk';

export function SermonView(_props: { desk: SermonDesk; me: Me; who: Who; textId: string; view: SermonViewKind | null; point: string | null; delivery: string | null }) {
  return null;
}
