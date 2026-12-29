/**
 * A SERVICE THAT IS ONLY A MAP IN THE MEMORY, for the checks of the import page and of Orbis' author side: the collections, their sealed
 * entries (with versions, so that "somebody else saved" happens as for real) and files. `stubs` are module texts by the end of their path;
 * everything lives in `globalThis.__mem`, the same in node and in a browser. Nothing real is ever asked.
 */
const MEM = `const mem = (globalThis.__mem ??= { libs: new Map(), files: new Map(), down: false });
const lib = (id) => mem.libs.get(String(id).toLowerCase());`;

export const stubs = {
  'library/library': `${MEM}
const no = async () => { throw new Error('not here'); };
export const ORBIS_KIND = 'orbis';
export const sealEntry = async (_key, doc) => JSON.stringify(doc);
export const openEntry = async (_keys, row) => JSON.parse(row.sealed);
export const newest = async () => ({ epoch: 1, key: new Uint8Array(32) });
export const loadLibraries = async () => ({ libraries: [] });
export const orbisRows = () => [...mem.libs.values()].filter((l) => l.kind === 'orbis');
export const openLibraries = async (_ring, rows) => rows.map((r) => ({ libraryId: r.libraryId, areaId: r.areaId, name: r.name, writes: r.writes, kind: r.kind }));
export const libraryKindOf = (row) => row.kind;
export const libraryNameWith = async (_key, row) => lib(row.libraryId)?.name ?? '';
export const createLibraryAs = async (_ring, areaId, id, name, kind) => { mem.libs.set(id.toLowerCase(), { libraryId: id.toLowerCase(), areaId, name, kind, writes: true, entries: new Map() }); };
export const deleteLibrary = async (id) => { mem.libs.delete(String(id).toLowerCase()); };
export const putEntries = async (id, rows, removed = []) => {
  if (mem.down) { const { Unreachable } = await import('@app/core/session'); throw new Unreachable(); }
  const l = lib(id);
  const { WorkspaceError } = await import('@app/core/session');
  for (const r of rows) if ((l.entries.get(r.entryId)?.version ?? 0) !== r.version) throw new WorkspaceError('Somebody else saved.', 'stale');
  for (const r of removed) if (l.entries.get(r.entryId)?.version !== r.version) throw new WorkspaceError('Somebody else saved.', 'stale');
  for (const r of rows) l.entries.set(r.entryId, { entryId: r.entryId, kind: r.kind, epoch: r.epoch, sealed: r.sealed, version: r.version + 1, deletedAt: null });
  for (const r of removed) l.entries.delete(r.entryId);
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
    key: async () => new Uint8Array(32), newest: async () => ({ epoch: 1, key: new Uint8Array(32) }),
    file: async (f) => (mem.files.has(f) ? { bytes: mem.files.get(f), epoch: 1 } : 404)
  };
};
export const visitorAccess = () => null;`,
  'cogita/files': `${MEM}
export const putFileBytes = async (_library, _newest, id, bytes) => { mem.files.set(id, bytes); return bytes.length; };
export const openFileBytes = async (_key, _id, bytes) => bytes;
export const removeFile = async (_library, id) => { mem.files.delete(id); };
export const loadFiles = async () => ({ files: [] });
export const fetchSealed = async () => 404;`,
  'core/keptFiles': 'export const keptFile = async () => null; export const keepFile = async () => {}; export const dropFile = async () => {};',
  'store/copy': 'export const keptLayer = async () => null; export const keepLayer = async () => {}; export const dropLayer = async () => {};'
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
      : /orbis\/store\/\.\/(access|copy)$/.test(at) ? `store/${/(\w+)$/.exec(a.path)[1]}` : null;
    return name === null ? undefined : { path: written[name] };
  });
};
