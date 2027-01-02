/**
 * 2026-12-23 — „IMPORTUJ" OF A PACKAGE KEEPS WHAT IS FINISHED (`PackagePanel.tsx`): first the entries of the document in ONE
 * save, without their files; then file by file — each uploaded and at once attached to its saved entry (`attachStored`).
 * If the run breaks off, the entries and every file attached so far stay (`PackageStopped`); the same package again finds
 * them stored (`preparePackage` keeps what is there; an entry without id and key by `packageIds`) and uploads only the files still missing. A file whose entry or record
 * cannot be found among the saved entries goes in with one last import, as before.
 */

import { removeFile } from '../../../cogita/files';
import type { MediaRef } from '../../../cogita/schema';
import { WorkspaceError } from '../../../core/session';
import { beforeCopies } from '../../../library/aiWait';
import type { LibraryImportPlan } from '../../../library/libraryJson';
import type { LibEntry } from '../../../library/libraryKinds';
import type { SaveInput } from '../../../library/libraryStore';
import { progressText, retrying } from '../../../library/uploadRun';
import { attachFiles, attachStored, cleanPath, packageIds, withIds, type FileSlot, type PackageReport } from '../package';
import { hexColor } from './pictureTools';

/** What the run needs of the library store. */
export interface PackageStore {
  readonly libraryId: string;
  own(id: string): LibEntry | undefined;
  ownByKey(key: string): LibEntry | undefined;
  upload(file: File, onProgress?: (done: number, total: number) => void): Promise<MediaRef>;
  saveAll(inputs: readonly SaveInput[]): Promise<unknown>;
}

export interface PackageRun {
  readonly store: PackageStore;
  /** The prepared package (`preparePackage`): its document and its report; `source`: the document as read from the package. */
  readonly doc: unknown;
  readonly source: unknown;
  readonly report: PackageReport;
  /** The Scriptorium's planner, and the import that saves a plan (`runScriptoriumImport`). */
  readonly plan: (doc: unknown) => LibraryImportPlan | { error: string };
  readonly save: (plan: LibraryImportPlan) => Promise<{ lines: string[]; warnings: string[] }>;
  readonly take: (path: string) => Promise<File>;
  readonly say: (line: string) => void;
  /** A picture's colour, measured once on upload (`accentOfFile`). */
  readonly accentOf?: (file: File) => Promise<string>;
  readonly remove?: (libraryId: string, fileId: string) => Promise<unknown>;
}

/** The run stopped: `saved` — the entries are saved; `attached` files so far; `cause` says why. */
export class PackageStopped extends Error {
  constructor(readonly saved: boolean, readonly attached: number, readonly cause: unknown) { super('package: stopped'); }
}

export const runPackage = (run: PackageRun): Promise<{ lines: string[]; warnings: string[]; attached: number }> => beforeCopies(() => runFiles(run));

async function runFiles(run: PackageRun): Promise<{ lines: string[]; warnings: string[]; attached: number }> {
  const { store, report } = run;
  const remove = run.remove ?? removeFile;
  const drop = (refs: readonly MediaRef[]) => Promise.all(refs.map((ref) => remove(store.libraryId, ref.file).catch(() => undefined)));
  let saved = false;
  let attached = 0;
  try {
    /* 1. The entries, in one save, without their files (an entry without id and key gets one — the same for the same package). */
    const ready = withIds(run.doc, packageIds(store.libraryId, run.source));
    const first = run.plan(ready);
    if ('error' in first) throw new WorkspaceError(first.error);
    const result = await run.save(first);
    saved = true;

    /* 2. File by file: uploaded, then attached to its saved entry at once. */
    const look = { get: (id: string) => store.own(id), byKey: (key: string) => store.ownByKey(key) };
    const sizeOf = (path: string): number => report.files.find((f) => cleanPath(f.path) === path)?.size ?? 0;
    const all = report.upload.reduce((n, s) => n + sizeOf(s.path), 0);
    let doneBytes = 0;
    const later = new Map<FileSlot, MediaRef>();
    const accents = new Map<FileSlot, string>();
    const accented = (slot: FileSlot, record: Record<string, unknown>) => {
      const measured = accents.get(slot) ?? '';
      if (measured !== '' && hexColor(String(record.accent ?? '')) === '') record.accent = measured;
    };
    for (const [i, slot] of report.upload.entries()) {
      const tell = (bytes: number) => run.say(progressText(i + 1, report.upload.length, doneBytes + bytes, all));
      tell(0);
      const file = await run.take(slot.path);
      const ref = await store.upload(file, (d) => tell(d));
      /* A picture brings its colour (the accent), measured once now — unless the document names one. */
      if (slot.field === 'picture' && slot.sub === 'file' && run.accentOf !== undefined) accents.set(slot, await run.accentOf(file));
      const one = attachStored(ready, slot, ref, look, (record) => accented(slot, record));
      if (one === null) later.set(slot, ref);
      else {
        try { await retrying(() => store.saveAll([one])); } catch (e) { await drop([ref]); throw e; }
        attached += 1;
      }
      doneBytes += sizeOf(slot.path);
    }
    /* What could not be found among the saved entries goes in with one last import (as before 2026-12-23). */
    if (later.size > 0) {
      try {
        const last = run.plan(attachFiles(ready, later, accented));
        if ('error' in last) throw new WorkspaceError(last.error);
        await run.save(last);
        attached += later.size;
      } catch (e) {
        await drop([...later.values()]);
        throw e;
      }
    }
    return { lines: result.lines, warnings: result.warnings, attached };
  } catch (e) {
    throw new PackageStopped(saved, attached, e);
  }
}
