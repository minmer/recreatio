/**
 * A SERVICE THAT IS ONLY A MAP IN THE MEMORY, for the checks of the import page and of Orbis' author side: the collections, their sealed
 * entries (with versions, so that "somebody else saved" happens as for real) and files. `stubs` are module texts by the end of their path;
 * everything lives in `globalThis.__mem` (`down`: nobody answers; `copies`: a Map = this device keeps copies of the layers; `lost` for the next
 * save: 'call' = it never arrives, 'answer' = it does, but nobody hears of it), the same in node and in a browser. Nothing real is ever asked.
 */
const MEM = `const mem = (globalThis.__mem ??= { libs: new Map(), files: new Map(), down: false });
const lib = (id) => mem.libs.get(String(id).toLowerCase());
const reach = async () => { if (mem.down) { const { Unreachable } = await import('@app/core/session'); throw new Unreachable(); } };`;

export const stubs = {
  'library/library': `${MEM}
const no = async () => { throw new Error('not here'); };
export const ORBIS_KIND = 'orbis';
export const sealEntry = async (_key, doc) => JSON.stringify(doc);
export const openEntry = async (_keys, row) => JSON.parse(row.sealed);
export const newest = async () => ({ epoch: 1, key: new Uint8Array(32) });
export const loadLibraries = async () => ({ libraries: [...mem.libs.values()].filter((l) => l.kind !== 'orbis') });
export const listedLibraryRow = lib;
export const orbisRows = () => [...mem.libs.values()].filter((l) => l.kind === 'orbis');
export const openLibraries = async (_ring, rows) => rows.map((r) => ({ libraryId: r.libraryId, areaId: r.areaId, name: r.name, writes: r.writes, kind: r.kind, areaPublic: r.areaPublic }));
export const libraryKindOf = (row) => row.kind;
export const libraryNameWith = async (_key, row) => lib(row.libraryId)?.name ?? '';
export const createLibraryAs = async (_ring, areaId, id, name, kind) => { mem.libs.set(id.toLowerCase(), { libraryId: id.toLowerCase(), areaId, name, kind, writes: true, entries: new Map() }); };
export const deleteLibrary = async (id) => { mem.libs.delete(String(id).toLowerCase()); };
export const renameLibrary = async (_ring, row, name) => { lib(row.libraryId).name = name; };
export const putEntries = async (id, rows, removed = []) => {
  const { WorkspaceError } = await import('@app/core/session');
  /* As the real one: when the answer to a save does not come, nobody knows, and the verdict is 'unsure'. */
  const lost = () => new WorkspaceError('No answer: it may have been saved.', 'unsure');
  if (mem.down || mem.lost === 'call') { mem.lost = null; throw lost(); }
  const l = lib(id);
  for (const r of rows) if ((l.entries.get(r.entryId)?.version ?? 0) !== r.version) throw new WorkspaceError('Somebody else saved.', 'stale');
  for (const r of removed) if (l.entries.get(r.entryId)?.version !== r.version) throw new WorkspaceError('Somebody else saved.', 'stale');
  for (const r of rows) l.entries.set(r.entryId, { entryId: r.entryId, kind: r.kind, epoch: r.epoch, sealed: r.sealed, version: r.version + 1, deletedAt: null });
  for (const r of removed) l.entries.delete(r.entryId);
  /* It arrived, only its answer did not. */
  if (mem.lost === 'answer') { mem.lost = null; throw lost(); }
  return { entries: rows.map((r) => ({ entryId: r.entryId, version: r.version + 1 })), removed: removed.map((r) => r.entryId) };
};
export { ${['loadEntries', 'loadOpen', 'loadPublicKeyAt', 'loadSeatEntries', 'loadSeatLibrary'].map((n) => `no as ${n}`).join(', ')} };`,
  'store/access': `${MEM}
export const accessTo = async (_ring, id) => {
  if (mem.down) { const { Unreachable } = await import('@app/core/session'); throw new Unreachable(); }
  const l = lib(id);
  if (l === undefined) return null;
  return {
    library: l.libraryId, areaId: l.areaId, door: 'member', writes: l.writes, nameSealed: '', nameEpoch: 1,
    entries: async (_since, ids) => ({ entries: [...l.entries.values()].filter((e) => ids === undefined || ids.includes(e.entryId)), now: new Date().toISOString() }),
    key: async () => new Uint8Array(32), newest: async () => (await reach(), { epoch: 1, key: new Uint8Array(32) }),
    file: async (f) => (mem.files.has(f) ? { bytes: mem.files.get(f), epoch: 1 } : 404)
  };
};
/* What a row of the list says is enough for the way; whether somebody answers shows when it is asked. */
export const memberAccess = (ring, row) => ({
  library: row.libraryId, areaId: row.areaId, door: 'member', writes: row.writes, nameSealed: '', nameEpoch: 1, entries: async (...a) => (await accessTo(ring, row.libraryId)).entries(...a),
  key: async () => new Uint8Array(32), newest: async () => ({ epoch: 1, key: new Uint8Array(32) }),
  file: async (f) => (mem.files.has(f) ? { bytes: mem.files.get(f), epoch: 1 } : 404)
});
export const visitorAccess = () => null;`,
  'cogita/files': `${MEM}
export const putFileBytes = async (_library, _newest, id, bytes) => { await reach(); mem.files.set(id, bytes); return bytes.length; };
export const openFileBytes = async (_key, _id, bytes) => bytes;
export const removeFile = async (_library, id) => { mem.files.delete(id); };
export const loadFiles = async () => ({ files: [] });
export const fetchSealed = async () => 404;`,
  'core/keptFiles': 'export const keptFile = async () => null; export const keepFile = async () => {}; export const dropFile = async () => {};',
  'store/copy': `${MEM}
export const keptLayer = async (id) => structuredClone(mem.copies?.get(id.toLowerCase()) ?? null);
export const keepLayer = async (id, copy) => { mem.copies?.set(id.toLowerCase(), structuredClone(copy)); };
export const dropLayer = async (id) => { mem.copies?.delete(id.toLowerCase()); };
export const keptLayers = async () => [...(mem.copies?.keys() ?? [])];
export const letGo = async () => {};
export const stillMine = async () => true;`
};

/** esbuild plugin setup: answers the imports above (`written`: name → file on disk). */
export const answer = (written, appDir) => (b) => {
  b.onResolve({ filter: /^@app\// }, (a) => b.resolve(`./${a.path.slice(5)}`, { kind: a.kind, resolveDir: appDir }));
  b.onResolve({ filter: /(library\/library|\/access|cogita\/files|core\/keptFiles|\/copy)$/ }, (a) => {
    const from = a.resolveDir.replace(/\\/g, '/');
    /* Only Orbis and the import page get the memory; what else is in the bundle stays as it is. */
    if (!/\/app\/(orbis|importPage)(\/|$)/.test(from)) return undefined;
    const at = `${from}/${a.path}`;
    const name = /library\/library$/.test(a.path) ? 'library/library' : /cogita\/files$/.test(a.path) ? 'cogita/files' : /core\/keptFiles$/.test(a.path) ? 'core/keptFiles'
      : /orbis\/(store\/\.|ui\/\.\.\/store)\/(access|copy)$/.test(at) ? `store/${/(\w+)$/.exec(a.path)[1]}` : null;
    return name === null ? undefined : { path: written[name] };
  });
};
