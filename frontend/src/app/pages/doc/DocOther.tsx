/**
 * 2026-12-29 — A KIND WITHOUT A DRAWING OF ITS OWN IN A DOCUMENT: its view from the catalogue, in its largest shape, without a box. This file
 * brings the catalogue, so it is fetched only by pages that need it.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { Fullscreen } from '../../ui/Modal';
import { COLUMNS, useBreakpoint } from '../layout';
import type { DraftPart } from '../page';
import { partSize, text } from '../part';
import { partOf } from '../parts/catalog';
import { thingOf } from './docModel';

export function DocOther({ part, author = false }: { part: DraftPart; author?: boolean }) {
  const t = useT();
  const columns = COLUMNS[useBreakpoint()];
  const [whole, setWhole] = useState(false);
  const def = partOf(part.kind);
  if (def === undefined) return <p className="wk-card-unknown">{t('pages.parts.unknownKind', { kind: part.kind })}</p>;
  if (!def.hasContent(part.config)) return author ? <p className="wk-card-muted">{def.missing(part.config) ?? t('pageDoc.none.unset')}</p> : null;

  const size = partSize({ colSpan: columns, rowSpan: 5 });
  const moduleId = part.moduleId ?? part.id;
  /* A world, a map, a drawing gain from the whole window; a text does not. */
  const thing = thingOf(part.kind);
  const large = (thing === 'world' || thing === 'map' || thing === 'drawing') && def.fullFor(part.config);
  return (
    <>
      <article className={`wk-card wk-card-${part.kind} pd-raw`} data-w={size.width} data-h={size.height}>
        <def.View raw={part.config} ctx={{ moduleId, size, ...(large ? { openWhole: () => setWhole(true) } : {}) }} />
      </article>
      {large && <button type="button" className="wk-btn wk-btn-quiet pd-more" onClick={() => setWhole(true)}>{t('pages.parts.full')}</button>}
      {whole && (
        <Fullscreen title={text(part.config, 'title') || def.label} onClose={() => setWhole(false)}>
          <article className={`wk-card wk-card-${part.kind} is-whole`} data-w="full" data-h="tall">
            <def.View raw={part.config} ctx={{ moduleId, size: partSize({ colSpan: 6, rowSpan: 5 }), whole: true }} />
          </article>
        </Fullscreen>
      )}
    </>
  );
}
