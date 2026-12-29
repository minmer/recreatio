# The sealed store, as it is (read for Orbis, 2026-12-29, HEAD 3e0b9c9e5)

Paths: `L/` = backend/Api/Library/, `S/` = backend/Api/Sql/, `F/` = frontend/src/app/.

## 1. Tables, constraints, limits

| Table (script) | Columns | Constraints / indexes |
|---|---|---|
| app.library (S/0064:46, 0110, 0122) | id, area_id, epoch, name_sealed(4096), created_at, updated_at, kind nvarchar(16), area_rule_at | **ck_library_kind** (now books, knowledge, writing, liturgy, notes, studio: S/0160:16); unique per area only for notes (S/0151:20) and studio (S/0160:26); ix_library_area |
| app.library_entry (S/0064:69, 0109) | id (PK, global), library_id, kind nvarchar(32), epoch, sealed varbinary(max), version, created/updated/deleted_at, published_*, public_*, written_by_account_id | ck kind `[a-z0-9_-]{2,32}`; version>=1; sealed NULL iff deleted; ix_sync(library_id, updated_at); ix_live (S/0166) |
| app.library_entry_version (S/0109:26) | entry_id, version, kind, epoch, sealed, written_at, written_by | PK(entry_id, version) |
| app.library_file (S/0109:43) | id, library_id, epoch, size int, created_at, public_* | ix by library; bytes on disk, not in the DB |
| app.library_save_stage (S/0143) | token, part, library_id, account_id, items, bytes, payload | part 0..999, items 1..20000; rows live 1 h |
| app.learn_batch (S/0109, 0136, 0140) | id, library_id, area_id, holder_role_id|holder_access_id, kind, sealed, key_for_holder, key_for_area, area_epoch, created_at | ck kind answers, snapshots, position, values, suspend, flags, counts, run; exactly one holder (none for flags/counts) |
| app.learn_due (S/0109) | holder, library_id, due_at, due_count, updated_at | unique (holder, library_id) |

No CHECK or index on learn_* names a library kind. Other per-kind unique rule in code: one books/writing/studio per area (L/Library.cs:263). knowledge and liturgy may repeat.

| Limit | Value | Enforced |
|---|---|---|
| Live entries per library | **200 000** (config Cogita:LibraryMaxEntries, 1..1 000 000). The order's "50,000" is out of date | L/Library.Room.cs:24,30; checked in every save; 400 verdict "full" |
| Entry hull | 48 B .. 4 MiB | L/Library.cs:32 (single), L/Library.Batch.cs ReadSaveMany |
| Name | 4096 B | L/Library.cs:31 |
| One save request | 5000 items, 40 MiB hulls, 64 MiB body | L/Library.Batch.cs:32-36 (IIS caps a request at 30 000 000 B) |
| Staged save | 20 000 items, 160 MiB; part <=5000 items / 24 MiB / 30 MB body; stage lives 1 h | L/Library.Batch.cs:44-54 |
| Client | 20 000 items, 200 MiB text (F/library/libraryStore.ts:141-142); part 2000 items / 16 M chars (F/library/library.ts:452-453) | |
| save-together | 8 libraries; without stages 5000/40 MiB together; all 20 000 | L/Library.Batch.cs:324 |
| entries/remove | 500 | L/Library.cs:780 |
| GET ids= | 50; POST entries/pick 1000; kinds= 30 | L/Library.cs:445,497 |
| Page (paged=1) | 8000 rows or ~20 MiB | L/Library.Pages.cs:20-21 |
| Versions | **kept without limit**, never pruned; listing shows 200 | only deleted with library/area, move, forget, report takedown |
| Sealed file | 32 B .. 50 MiB | L/Library.Cogita.cs:35 |
| Pieced media | 500 MiB, <=200 parts of <=8 MiB+64 KiB; loose parts 24 h | L/Library.Media.cs:32-43 |
| Files per library | 10 GB (Cogita:LibraryQuotaGb); 5 GB disk kept free | L/Library.Quota.cs:23-24. Entries and versions are not counted |

## 2. An entry as stored

- Plain JSON `{v:1, id, kind, key?, data}` -> `sealText` -> base64url (F/library/library.ts:381). **No compression** anywhere in the entry path.
- Key: the area's epoch key (newest at write time). Envelope: header (alg, keyId) + 12 B nonce + AES-256-GCM + tag (F/core/crypto.ts:436).
- AAD: `aad('library','entry', entryId, 'library_entry', 1)` (library.ts:94). Name: `aad('library','library', libraryId, 'library_name', 1)`.
- AAD binds **only the entry id**: not library, kind, version or epoch. `openEntry` (library.ts:389) rejects if doc.id != row id or doc.kind != row kind.
- Service sees: entry id, library, area, **kind in clear**, epoch, hull length, version, three times, writer account. There is **no checksum** column. It never reads content, keys (`@name`) or references.
- **Heavy** = kind in a hard-coded list, only `sourcepart` today: server L/Library.cs:496, client F/library/sourceText.ts:42. With `light=1` the sync returns the row with `sealed:null, heavy:true`; content comes with `ids=` (<=50), via `heavy()/heavyMany()` (libraryStore.ts:422-458). Heavy entries are not in lists, search, back-links, JSON or AI copies; the device copy keeps only the thin row (libraryStore.ts:772-787), opened ones only in memory: **no offline**.
- A client that does not know a heavy kind gets `sealed:null` and counts it unreadable.

## 3. Life of a save

1. `saveAll` -> `prepareSave` -> `prepare` (libraryStore.ts:1187, 1205, 1138): keys made unique, refs turned into ids (`storedMarkup`), sealed, carrying the version the browser holds (0 = new).
2. `putEntries` (library.ts:483): one POST `.../entries/save` if it fits one part; else `.../save/stage` parts, then `save` with `stage: token`.
3. Server (L/Library.Batch.cs:180 ff.): rights (Write), lock rows `UPDLOCK, HOLDLOCK`, check every version and ownership, check entry limit; `WritePartAsync` (L/Library.Room.cs:88) bulk-copies into `#save` and does set-based insert/update/tombstone in **one transaction**. Old hull goes to library_entry_version. Timeout 180 s.
4. Conflicts: any stale item -> 409, `verdict: stale|conflict`, `problems[]` per entry, **nothing** written; the client re-syncs. No merge. Staged parts are dropped on failure.
5. Success: `finish` puts entries into the store; files of removed entries are dropped by the client afterwards.

- Saves and removals mix in one save. Several libraries: `saveTogether` (libraryStore.ts:104). Largest practical atomic save: 20 000 items / 160 MiB.
- Delete = tombstone (L/Library.cs:693), synced via `since`. Full sync = all rows; delta = `updated_at >= since-2s` + moved/forgotten marks.
- Partial loading already exists: `StoreScope` (libraryStore.ts:205) + `peek(kinds)` (:841) + `pick`, used by sealed `worldindex` entries (cogita/worldScope.ts). A partial store is read-only (`mustBeWhole`).

## 4. Files

- **Whole file** (F/cogita/files.ts:67): random id, `seal(areaKey, aad('library','file',fileId,'library_file',1), bytes)`, `PUT /workspace/library/{id}/file/{fileId}?epoch=`; same id twice -> 409 (treated as done on retry). Immutable: no overwrite, no versions.
- **Pieced** (cogita/media/mediaStore.ts:197, mediaSeal.ts:88-89): "RCP2" head + 1 MiB pieces (bigger for huge files), each sealed (`media-head`, `media-piece`, `media-piece-last`, AAD version 2), parts uploaded, then `finish`; read by HTTP Range.
- Binding to an entry is **only inside the sealed data** (`{file, type, name, mime, library}`, field type `media`). The service does not know it. No server-side GC: `ownFiles` (libraryStore.ts:1283) drops files of removed entries only for media fields it knows; anything else must be cleaned by our code. Orphans count against quota. Versions that name a deleted file lose it.
- Fetch: members/links `GET /workspace/library/{id}/file/{fid}` (X-Epoch, Cache-Control private 1 day, Range); seat `/seat/{token}/library/...`; visitor `/library/{id}/file/{fid}/sealed` (public library and the file's epoch key disclosed). `fetchSealed` (files.ts:97) falls back to the public route. It is not exported; `fileUrl` returns a blob URL, `keepSealedFile` (:123) stores sealed bytes.
- Device: IndexedDB `files`, sealed; FILE_MAX 25 MiB (app 50), budget 200 MiB (app 1 GiB) and <=1/4 of quota, 120 days; `pin` keeps (core/keptFiles.ts:24-26). **Only with an account** (`copiesOf()`): visitors, seats, strict mode keep nothing. Long media have their own Cache API store.

**Package of ~100 towers (0.3-1 MB gzip), facts**

| | heavy entry | sealed file |
|---|---|---|
| Size | <=4 MiB hull; no gzip built in (JSON; gzip would need base64 inside, +33 %) | 50 MiB; raw bytes, gzip freely |
| Atomic with index entries | yes, same transaction | no: upload first, then save the entry that names it |
| Update | same id, version check, delta sync announces it | new id + repoint entry + delete old (own GC, orphans on failure) |
| Cost of history | **every rewrite copies the old hull into the DB forever** | none; counted in 10 GB quota |
| Offline | not kept today | kept/pinned (account only); immutable id = simple cache |
| Visitor / seat | `/open` (ids <=50) / seat routes | public and seat file routes exist |
| New kind support | add to HeavyKinds on server **and** client; old service just sends it in full | no service change |
| Move/export/AI/backup | follows entry moves; in DB backup | moved only if referenced by a known media field; disk folder, not the DB |

## 5. Learner data (F/cogita/learn.ts; backend/Api/Cogita/Cogita.cs)

- `AnswerRecord` (learn.ts:47): id, key (= question[|direction]), question, direction, fingerprint, at, correctness 0..1, given, ms, via, hints, params, seed, lead, about, branch, tags, weight. **No "place" enum beyond `via`** (order 4.2 needs tower/arena/tree/repetition/path).
- Batch body `{v:1, kind, answers, snapshots, positions, values, suspended, runs}`; kinds answers, snapshots, position, values, suspend, run. `readAnswer` drops unknown fields.
- Sealing (learn.ts:468): random 32 B key per batch; body AAD `aad('cogita','learn_batch',batchId,'learn_batch',1)`; key wrapped for holder (`'cogita','learn_key',`${batchId}.holder``; RSA for a person role, P-256 for a seat) and for the area (`.area`; intake RSA, or area epoch key + area_epoch).
- Base = `library_id` column; question and direction only inside the seal. Works for any collection kind except notes: **no service change needed for answers**.
- Where to: place's area -> base setting -> own area (role) / mini area or form area (seat) (cogita/answersTo.ts, holders.ts:134). Server accepts an area the learner reads, or one with intake inside it; refusal "area" -> client reseals to fallback (learn.ts:1233). A learner with an account but no own area: target is the base's area; with no intake there, no area key copy.
- Who: account -> own person role. Seat token -> `/seat/{token}/learn/*`. Guest, visitor, or bare link holder (no account, no seat) -> `localHolder` (holders.ts:107): IndexedDB `progress`, key `local:{lib}:l:{uuid}`, never sent; `adoptLocal` (learn.ts:1999) uploads after sign-in.
- Flow: each answer -> memory + fresh list; flush at 20 answers or 20 s (learn.ts:1138,1614); `send` writes IndexedDB `outbox` first, then POST (40 per flush chunk).
- Merge: answers = union by id; snapshots newest `at`; positions merged (`mergePosition`); values/suspend/position are "latest only" (server deletes older per holder+library+area+kind), client fetches before sending (learn.ts:767). Runs never replaced. Knowness is recomputed from all answers (`marksOf`, :335); fingerprint change discards history of that card.
- Limits (Cogita.cs:37-41): 512 KiB per batch, 50 per POST, 2000 per holder per day (all libraries), key 2 KiB. Batches are stored one by one (idempotent by id), not atomically. Own batches page 5000, area 20000; client stops at 400 pages.
- learn_due: clear `due_at`, `due_count` per holder per library (Cogita.cs UpsertDueAsync ~:645).
- Service learns: who, which library, which area, kind, size, times, next due date and count.

## 6. Rights, public, cross-collection

- Read = Area.MayAsync(Read) for account or link roles (L/Library.Cogita.cs:62); write = account with Write (L/Library.cs:95). Seats read via grant/role area only, never write (L/Library.Cogita.cs:103).
- Public = kind in books|knowledge|writing|liturgy **and** area public with disclosed epoch key **and** area_rule_at set (L/Library.Areas.cs:232). Create sets area_rule_at at once (L/Library.cs:~305): a new public-kind collection in a public area is public immediately, drafts and all.
- `/library/{id}/open` (L/Library.Areas.cs:117): since, light, ids (<=50), paged. **No `kinds`, no `pick`** (kinds is silently ignored; loadOpen splits ids by 50, library.ts:612). Hides kinds trash, importlog, proposal; only epochs with disclosed key. Client `readOnlyStore` + `dressAs` visitor filter (cogita/pageBase.ts, library/libraryOpen.ts).
- The service follows no references. A reference to another area is opened by the reader's own access to that collection: id -> `/library/where?ids=` (<=400; kinds books/knowledge/writing/liturgy only, L/Library.Areas.cs:281) -> open as member, link, seat or public. Unreadable = silently absent. Worlds use `@@handle:ref` with handles from the sealed settings (cogita/worlds/outerRefs.ts); additions name their home, the home says nothing (worlds/home.ts); records stored in the home pass an allow-list (worlds/homeGuard.ts).

## 7. Checklist: adding kind `orbis`

Backend
- [ ] New script after 0166: extend ck_library_kind as S/0160:13-22 does (read definition, OR in). ix for one-per-area only if wanted. Down script in S/down/.
- [ ] L/Library.cs:126 `LibraryKind`; error text :~250; 403 text :~255; one-per-area :263.
- [ ] L/Library.Areas.cs: PublicLibraryAsync :233, WhereAsync query :298 and Readable rules :315-318, MayMove :341.
- [ ] L/Library.cs:496 HeavyKinds, if a heavy entry kind is added.
- [ ] L/AiAccess.cs:97,118,264,314; AiAccess.Read.cs:181-213,1081,1149; AiMcp.cs:280; AiMcpOverview.cs:132 (only if AI sees Orbis; snapshot <=32 MiB, <=20 collections per link).
- [ ] backend/Api/Areas/AreaDeletion.cs:621 ("libraries" = NOT IN list; add a count of its own), plus F/areas/areaDeletionText.ts:16 and locales.
- [ ] Any **new table**: L/Library.cs DeleteAsync (:352 ff.), backend/Api/Areas/AreaPurge.cs (#libs block ~:328-378; role/seat blocks ~:524,:559 for per-holder rows), account deletion, AreaDeletion counts.

Frontend
- [ ] F/library/library.ts: LibraryKind :44, SHOWN_KINDS :59 (or a separate row list like studioRows :131-141), ShownKind :82, libraryKindOf :87 (**unknown -> 'books'**), partOf/containerPath :164-167, openedKinds :182, createLibrary fallback name :209.
- [ ] F/cogita/store.ts:251,290 SourceKind (unknown -> 'knowledge'), CogitaSettings.tsx:242,258, ui.tsx:271-280, groupThings.ts:25, search.ts:45.
- [ ] F/library/collectionSet.ts:29, blueprintCircles.ts:26-40, LibraryPick.tsx:183-197, libraryStore.ts:321 (peers by kind).
- [ ] F/aiAccess/aiAccess.ts:338-340, aiSnapshot.ts:338,669-786; modules/DependencyMap.tsx:215; modules/Modules.tsx:563, pages/PageBuilder.tsx:660.
- [ ] View and menu: workspace/Workspace.tsx:197,203,277; shell/WorkspaceFrame.tsx:127-128; shell/StudiumItems.tsx / PhoneBar.tsx; core/i18n.tsx:164 namespaces; locales en/de/pl.
- [ ] Recent model: F/cantorium/store/studio.ts (find row, createLibrary, storeOf, `setPeers(() => [])`).
- [ ] New AAD Field names go into F/core/crypto.ts (~:170-230) and backend/Kernel/Aad.cs (~:335-420, names ~:706).
- [ ] Api.Tests: LibraryChecks, AreaDeletionChecks, MoveTogetherChecks, WhereChecks, AiAccessChecks mention kinds.

## 8. Traps

1. New website, old service: POST /workspace/libraries with `orbis` -> 400. New service before the migration: CHECK violation -> 500 (only 2601/2627 are caught). Offer Orbis only after a feature probe (pattern: `/workspace/learn/features`).
2. Old browsers/Android hide unlisted kinds in `loadLibraries`; but `libraryKindOf` says 'books' for unknown kinds, so any path that gets a row without that filter (seat row, `/library/where`) treats it as a book library.
3. A new heavy kind in an ordinary collection reads as "unreadable" on old clients. Inside an `orbis` collection old clients never open it.
4. Version history of large entries grows the DB without bound and outside any quota. Re-imports should skip unchanged packages (no server checksum: compare a hash inside the sealed index).
5. Sealed bytes are random-nonce: unchanged content re-sealed looks changed; the client must decide.
6. IIS 30 MB per request; one `entries/save` above that fails although the code allows 64 MiB.
7. `adoptLocal` seals **all** local answers into one batch: above 512 KiB the service refuses it. `flushOutbox` stops at the first refused chunk.
8. Full sync loads and decrypts every non-heavy entry and keeps the sealed rows on the device; 200 000 is a limit, not a comfortable load. Listing libraries counts entries and MAX(updated_at) per library.
9. File quota check is per library; files of a library moved or re-keyed keep their old epoch.
10. Entry ids are global (PK): the same id cannot stand in two collections; an import copied into a second world needs new ids.
11. SQL: production is older than 2016. Avoid SESSION_CONTEXT, STRING_AGG, STRING_SPLIT, OPENJSON, JSON_VALUE, TRIM, CREATE OR ALTER, DROP ... IF EXISTS (documentation/PEOPLE-AND-GROUPS.md:1537). Use `FOR XML PATH`, `IF OBJECT_ID/COL_LENGTH/sys.indexes` guards, `GO` batches, `EXEC sp_executesql` for new columns. LocalDB accepts the newer constructs, so tests will not catch it (backend/Api.Tests/EntryChecks.cs checks STRING_AGG only). Migrations run explicitly (`migrate`), not at start.
