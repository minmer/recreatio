/* i18n-ignore-file — a test harness. */
/** 2026-12-28 — a board for `harness/showcase.tsx`: it says what the player tells it, so the check does not depend on the drawing of boards. */
import { usePlayerNow } from '../../src/app/scriptorium/sermons/playerBus';

export default function SermonBoards({ text, delivery }: { text: { id: string }; delivery: string | null }) {
  const now = usePlayerNow();
  return <div data-stub-board={text.id} data-delivery={delivery ?? ''} data-at={Math.floor(now.seconds)} data-playing={now.playing || undefined}>Tablica ({Math.floor(now.seconds)} s)</div>;
}
