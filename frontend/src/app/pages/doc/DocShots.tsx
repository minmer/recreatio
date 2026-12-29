/** 2026-12-29 — many pictures of a document: all of them seen at once, one pressed opens the viewer (`event/galleryView.tsx`, fetched then). */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { FadeImg } from '../../ui/fadeImage';
import { later } from '../../ui/later';
import type { Picture } from '../event/galleryView';
import { imageUrl } from '../slides/slideLook';
import type { Shot } from './docContent';

const Viewer = later(() => import('../event/galleryView').then((m) => m.Viewer), null);
const FIRST = 9;

export function DocShots({ shots }: { shots: readonly Shot[] }) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const pictures = useMemo<Picture[]>(() => shots.map((s, i) => ({
    key: `${i}:${s.url}`, url: imageUrl(s.url), caption: s.caption === '' ? null : s.caption, alt: s.alt || s.caption, credit: null, photoId: null, mine: false, addedAt: '', width: 0, height: 0
  })), [shots]);
  const shown = all ? pictures : pictures.slice(0, FIRST);
  return (
    <>
      <ul className="pd-shots">
        {shown.map((p, i) => (
          <li key={p.key}>
            <button type="button" onClick={() => setOpen(i)} aria-label={p.alt === '' ? t('pageDoc.picture', { n: i + 1 }) : p.alt}>
              <FadeImg src={p.url} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      {pictures.length > shown.length && <button type="button" className="wk-btn wk-btn-quiet pd-more" onClick={() => setAll(true)}>{t('pageDoc.pictures', { count: pictures.length })}</button>}
      {open !== null && <Viewer pictures={pictures} start={open} mayManage={false} onRemove={() => undefined} onClose={() => setOpen(null)} />}
    </>
  );
}
