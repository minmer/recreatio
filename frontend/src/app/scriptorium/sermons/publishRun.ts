/**
 * DAS VERÖFFENTLICHEN AUSFÜHREN (2026-12-20): zuerst die Dateien (jede im Browser geöffnet und unter dem Schlüssel des
 * öffentlichen Bereichs neu versiegelt), dann ALLE Fassungen in einem Zapis — ein Kazanie ohne seine Struktur, oder umgekehrt,
 * gibt es nie. Scheitert etwas, bleibt öffentlich, was war; die schon kopierten Dateien gehen wieder weg.
 */

import { publishBlock } from './publishBlock';
import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { removeFile } from '../../cogita/files';
import type { SaveInput, LibraryStore } from '../../library/libraryStore';
import { mediaOf } from '../../library/music';
import { PUBLICATION_KIND } from '../../library/libraryKinds';
import { publicationData, type Publication, type PublishPlan } from './publish';
import { mayPublish } from './textFacts';

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;

export async function runPublish(plan: PublishPlan, source: LibraryStore, target: LibraryStore, publications: ReadonlyMap<string, Publication>, progress?: (done: number, total: number) => void): Promise<void> {
  const made: MediaRef[] = [];
  const dropped: string[] = [];
  const inputs: SaveInput[] = [];
  const at = new Date().toISOString();
  /* 2026-12-23 — the last guard: someone else's text kept for reference (`origin: quoted`) never leaves, whatever built the plan. */
  if (plan.drafts.some((d) => 'text' in d.content && !mayPublish(d.content.text.data))) throw new WorkspaceError(t('sermonArchive.publish.quoted'));
  /* 2026-12-25 — an open point with "hold" keeps its text or delivery home, and a draft of a new version is never published:
     read from the originals (the edition has no open points). */
  const why = publishBlock(plan, (id) => source.get(id));
  if (why !== null) throw new WorkspaceError(why);
  try {
    for (const draft of plan.drafts) {
      const had = new Map((publications.get(draft.source)?.files ?? []).map((f) => [f.from, f.file]));
      const files: { from: string; file: MediaRef }[] = [];
      for (const ref of draft.files) {
        const old = had.get(ref.file);
        if (old !== undefined) { files.push({ from: ref.file, file: old }); had.delete(ref.file); continue; }
        /* Jede Fassung hat ihre eigene Kopie: gelöscht wird eine Datei mit dem Eintrag, dem sie gehört. */
        /* 2026-12-23 — eine Datei in Stücken (ein langes Nagranie) wird Stück für Stück geöffnet und drüben wieder in Stücken versiegelt. */
        const blob = await source.fileBlob(ref);
        if (blob === null) throw new WorkspaceError(t('sermons.publish.fileClosed', { name: ref.name ?? '' }));
        const copy = await target.upload(new File([blob], ref.name ?? 'plik', { type: ref.mime ?? blob.type })); // i18n-ignore
        made.push(copy);
        files.push({ from: ref.file, file: copy });
        progress?.(made.length, plan.uploads.length);
      }
      dropped.push(...[...had.values()].map((f) => f.file));
      inputs.push({ ...(draft.id === null ? {} : { id: draft.id }), kind: PUBLICATION_KIND, data: publicationData(draft, files, at) });
    }
    await target.saveAll(inputs, undefined, plan.remove);
  } catch (e) {
    await Promise.all(made.map((f) => removeFile(target.libraryId, f.file).catch(() => undefined)));
    throw e;
  }
  /* Was eine neue Fassung nicht mehr nennt, ist danach niemandes Datei. */
  await Promise.all(dropped.map((id) => removeFile(target.libraryId, id).catch(() => undefined)));
}
