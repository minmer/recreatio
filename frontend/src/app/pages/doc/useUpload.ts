/** 2026-12-29 — files of the device to this page, one after the other, with a count. */

import { useCallback, useState } from 'react';

import { WorkspaceError } from '../../core/session';
import { t } from '../../core/i18n';
import { describeFile, imageRef, isImageType, typeOfFile, uploadPageFile, uploadPageImage } from '../pageImages';
import { plainName, type Stored } from './docMake';

export type Uploaded = Stored & { readonly label: string };

export function useUpload(path: string): { readonly busy: { readonly n: number; readonly of: number } | null; readonly send: (files: readonly File[]) => Promise<readonly Uploaded[]> } {
  const [busy, setBusy] = useState<{ n: number; of: number } | null>(null);
  const send = useCallback(async (files: readonly File[]): Promise<readonly Uploaded[]> => {
    const out: Uploaded[] = [];
    try {
      const known = files.map((file) => {
        const type = typeOfFile(file);
        return { file, type, image: file.type.toLowerCase().startsWith('image/') || (type !== null && isImageType(type)) };
      });
      /* Before the first one goes: a wrong file among ten must not leave nine on the way. */
      if (known.some((one) => !one.image && one.type === null)) throw new WorkspaceError(t('pages.files.badType'));
      for (const [i, { file, type, image }] of known.entries()) {
        setBusy({ n: i + 1, of: files.length });
        const row = image ? await uploadPageImage(path, file) : await uploadPageFile(path, file, file.name, type!);
        out.push({ ref: imageRef(row.id), name: file.name, image, says: describeFile(file.name, row.size), label: plainName(file.name) });
      }
      return out;
    } finally {
      setBusy(null);
    }
  }, [path]);
  return { busy, send };
}
