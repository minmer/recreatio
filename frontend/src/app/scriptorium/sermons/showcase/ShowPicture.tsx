/**
 * A PICTURE OF THE GALLERY (2026-12-28): its place stands from the beginning (the ratio comes from the style), the file is fetched only when
 * the place is near the window — a picture is sealed, it has to be loaded and opened as a whole. A picture that cannot be read leaves what
 * stands there without one (`children`).
 */

import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';

import { FadeImg } from '../../../ui/fadeImage';
import { accentPair, objectPosition, type PictureAt } from '../picture';
import type { OpenFile } from '../SermonPlayer';

/** So far below the window a picture is fetched ahead. */
const AHEAD = '400px';

interface Near { readonly box: MutableRefObject<HTMLDivElement | null>; readonly near: boolean }
function useNear(on: boolean): Near {
  const box = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!on || near || el === null) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const eye = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: AHEAD });
    eye.observe(el);
    return () => eye.disconnect();
  }, [on, near]);
  return { box, near };
}

export function ShowPicture({ at, openFile, className, said = false, children }: {
  at: PictureAt | null;
  openFile: OpenFile;
  className: string;
  /** Read its description aloud (the large one); beside a title it is only seen. */
  said?: boolean;
  children?: ReactNode;
}) {
  const file = at?.picture.file ?? null;
  const { box, near } = useNear(file !== null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = file === null ? '' : `${file.library ?? ''}:${file.file}`;
  useEffect(() => {
    if (file === null || !near) return undefined;
    let alive = true;
    setFailed(false);
    openFile(file).then((u) => { if (alive) { if (u === null) setFailed(true); else setUrl(u); } }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the file, not the object, decides
  }, [key, near]);
  const bare = file === null || failed;
  const place: CSSProperties | undefined = at === null ? undefined : { objectPosition: objectPosition(at.picture) };
  return (
    <div ref={box} className={className} data-picture={bare ? 'none' : url === null ? 'waits' : 'there'}>
      {bare ? children : url !== null && <FadeImg src={url} alt={said ? at?.picture.alt ?? '' : ''} style={place} decoding="async" onError={() => setFailed(true)} />}
    </div>
  );
}

/** The accent of a series for everything inside the element (`styles/sermon-pictures.css`), without an element of its own as `AccentScope` has. */
export function accentOf(at: PictureAt | null): { readonly className: string; readonly style?: CSSProperties } {
  const accent = at?.picture.accent ?? '';
  if (accent === '') return { className: 'sp-accent' };
  const pair = accentPair(accent);
  return { className: 'sp-accent', style: { '--sermon-accent-light': pair.light, '--sermon-accent-dark': pair.dark } as CSSProperties };
}
