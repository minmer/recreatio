/**
 * 2026-12-25 — EINE SEITE, EIN BAUSTEIN, DIE GANZE SEITE („Cały ekran strony", Eigentümer): neben Seite mit Bausteinen, Slajdy
 * und Prezentacja. Gespeichert als Seite mit Bausteinen und `whole: true` im Aussehen (`slideLook.ts`) — kein neuer Wert in
 * `slug.page_mode`, also keine Migration und nichts am Dienst.
 *
 * <code>
 *   was        der ERSTE Baustein, den der Besucher sehen darf (dieselben Regeln wie im Raster: Karte der Seite, leer = weg);
 *              die übrigen stehen nur im Editor (er sagt, dass sie nicht erscheinen)
 *   wo         unter der Kopfleiste (dem Menü der Seite) bis zum unteren Rand des Fensters — eine ganze SEITE, kein Vollbild
 *   wie        in seiner grössten Gestalt (`whole`) und mit `fill`: wer kann, füllt den Platz selbst — eine Karte IST dann die
 *              Seite (keine Überschrift, kein Rahmen um sie); wer nicht, steht im Platz und rollt darin
 *   Karte      2026-12-25 (owner) — the ONLY place where a world map opens by itself, for every module kind that holds one (Widok,
 *              Krajobraz wiedzy, Klasa): `fill` makes `definePart` say 'open' (`mapStart.ts`); everywhere else a map module shows
 *              a start card and starts on a tap (`cogita/worldmap/WorldStart.tsx`). 2026-12-27 — nothing lies under it: no "Back to the
 *              page" on it (`MapIsPage`); the browser's Back leaves the page
 * </code>
 */

import { useT } from '../core/i18n';
import { InLang } from './pageLang';
import { byReadingOrder, langOfLayout, useBreakpoint, type Breakpoint } from './layout';
import type { DraftPart } from './page';
import { partSize } from './part';
import { usePageLogic } from './pageLogic';
import { partOf } from './parts/registry';
import { MapIsPage } from './mapStart';
import { BLOCKED_KIND as BLOCKED } from '../reports/reportPath';
import { useBarHeight } from '../ui/useBarHeight';

type Hidden = ReadonlySet<string>;
type Messages = ReadonlyMap<string, string>;

/** Der Baustein, den die ganze Seite zeigt — `null`: keiner hat etwas zu zeigen. */
export function wholePartOf(parts: readonly DraftPart[], hidden: Hidden, messages: Messages, breakpoint: Breakpoint): DraftPart | null {
  return byReadingOrder(parts.filter((part) => {
    if (hidden.has(part.id) && !messages.has(part.id)) return false;
    const def = partOf(part.kind);
    return def === undefined || def.hasContent(part.config);
  }), breakpoint)[0] ?? null;
}

export function PageWhole({ parts }: { readonly parts: readonly DraftPart[] }) {
  const t = useT();
  const breakpoint = useBreakpoint();
  const logic = usePageLogic();
  const top = useBarHeight();
  const hidden = logic?.outcome.hidden ?? new Set<string>();
  const messages = logic?.outcome.messages ?? new Map<string, string>();
  const part = wholePartOf(parts, hidden, messages, breakpoint);
  if (part === null) return <p className="wk-card-muted">{t('pages.whole.nothing')}</p>;
  const def = partOf(part.kind);
  const size = partSize({ colSpan: 6, rowSpan: 5 });
  return (
    <InLang lang={langOfLayout(part.layout)}>
      <div className="wk-page-whole" style={{ top: `${top}px` }} data-page-whole={part.kind}>
        <article id={`part-${part.id}`} className={`wk-card wk-card-${part.kind} is-whole is-fill`} data-w={size.width} data-h={size.height}>
          {hidden.has(part.id) ? <p className="wk-card-muted">{messages.get(part.id)}</p>
            : part.kind === BLOCKED ? <p className="wk-blocked">{t('reports.blockedPart')}</p>
            : def === undefined ? <p className="wk-card-unknown">{t('pages.parts.unknownKind', { kind: part.kind })}</p>
            : <MapIsPage.Provider value><def.View raw={part.config} ctx={{ moduleId: part.moduleId ?? part.id, size, whole: true, fill: true }} /></MapIsPage.Provider>}
        </article>
      </div>
    </InLang>
  );
}
