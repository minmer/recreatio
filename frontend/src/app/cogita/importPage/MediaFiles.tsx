/**
 * 2026-12-11 (layers, P5) — WHAT THE IMPORT NEEDS IN FILES: every medium that would have no file afterwards, with its path in the package.
 * 2026-12-13 (stories, S15/P4-4) — FILES ARE AN EXTRA: the JSON alone is the import; each declared medium and each VTT file ("syncFile") can
 * be added here (one by one, or several at once by their names; or a ZIP above). Without a file the medium stays declared — it then stands
 * under "Still to connect", and a later import of the same JSON with files fills it at the same place.
 * 2026-12-26 — out of `CogitaJson.tsx`, unchanged in what it does.
 */

import { useT } from '../../core/i18n';
import type { MediaNeed } from '../layers/layersImport';

export function MediaFiles({ needs, vtts, onAdd, replaceable, replace, onReplace }: {
  readonly needs: readonly MediaNeed<File>[];
  readonly vtts: readonly { readonly path: string; readonly file: File | null }[];
  readonly onAdd: (files: ReadonlyMap<string, File>) => void;
  /** 2026-12-23 (owner) — stored media for which a file was chosen: they can be replaced. */
  readonly replaceable: number;
  readonly replace: boolean;
  readonly onReplace: (on: boolean) => void;
}) {
  const t = useT();
  if (needs.length === 0 && vtts.length === 0 && replaceable === 0) return null;
  const ready = needs.filter((n) => n.file !== null).length + vtts.filter((v) => v.file !== null).length;
  const count = needs.length + vtts.length;
  const attach = (key: string, accept: string) => (
    <label className="wk-btn wk-btn-line ip-attach">
      {t('cogitaData.json.mediaAttach')}
      <input type="file" accept={accept} hidden onChange={(e) => {
        const one = e.target.files?.[0];
        e.target.value = '';
        if (one !== undefined) onAdd(new Map([[key, one]]));
      }} />
    </label>
  );
  return (
    <section className="ip-part" data-media-needs={count} data-media-ready={ready}>
      <h4 className="ip-h">{t('cogitaData.json.mediaTitle')}</h4>
      <p className="ip-line">{t('cogitaData.json.mediaOptional', { ready, count })}</p>
      <details className="ip-more" open={count <= 5 || undefined}>
        <summary>{t('cogitaImport.media.list', { count })}</summary>
        <ul className="ip-list">
          {needs.map((n) => (
            <li key={n.id} className="ip-one ip-file-row">
              <span>{n.file !== null ? t(n.replaces ? 'cogitaData.json.mediaReplacing' : 'cogitaData.json.mediaChosen', { name: n.name, file: n.file.name })
                : n.path === '' ? t('cogitaData.json.mediaNoPath', { name: n.name }) : t('cogitaData.json.mediaMissing', { name: n.name, path: n.path })}</span>
              {attach(n.path === '' ? n.id : n.path, 'audio/*,video/*,image/*')}
            </li>
          ))}
          {vtts.map((v) => (
            <li key={v.path} className="ip-one ip-file-row">
              <span>{v.file !== null ? t('cogitaData.json.vttChosen', { path: v.path, file: v.file.name }) : t('cogitaData.json.vttMissing', { path: v.path })}</span>
              {attach(v.path, '.vtt,text/vtt')}
            </li>
          ))}
        </ul>
      </details>
      {replaceable > 0 && (
        <label className="ip-check" data-media-replace={replaceable}>
          <input type="checkbox" checked={replace} onChange={(e) => onReplace(e.target.checked)} />
          <span>{t('cogitaData.json.mediaReplace', { count: replaceable })}</span>
        </label>
      )}
      <label className="wk-btn wk-btn-line ip-attach">
        {t('cogitaData.json.mediaPick')}
        <input type="file" multiple accept="audio/*,video/*,image/*,.vtt,text/vtt" hidden onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          e.target.value = '';
          if (picked.length > 0) onAdd(mediaPaths(picked));
        }} />
      </label>
    </section>
  );
}

/** Files chosen by hand, at the place where a package keeps them. */
export const mediaPaths = (files: readonly File[]): ReadonlyMap<string, File> => new Map(files.map((f) => [`media/${f.name}`, f] as const));
