/* 0158 — HISTORY STAYS IN ITS CIRCLE (order „Circles", package 4, Library & Scriptorium, 2026-12-25).

   An entry that moves to another collection (a circle others read: „make public", or back) keeps its id, so every link
   holds. Its earlier versions must not go with it: readers of the new collection must neither receive them (they are
   sealed for the old circle) nor learn that there are any. `app.library_entry_version_left` keeps them for the
   collection they were written in; the moved entry starts again at version 1 (Library.Areas.cs, MoveAsync).

   - Read only by those who may WRITE in `from_library_id` (VersionsAsync / VersionAsync with that library).
   - No foreign key to the entry: the entry may move on or be removed; the rows go with their collection (deleting a
     library or purging an area deletes them, Library.cs / AreaPurge.cs).
   - `left_at` is part of the key: an entry may leave the same collection twice (out, back, out again).

   Only adds. Runs on SQL Server 2012/2014; running it again changes nothing. */

IF OBJECT_ID(N'app.library_entry_version_left', N'U') IS NULL
    CREATE TABLE app.library_entry_version_left
    (
        entry_id              uniqueidentifier  NOT NULL,
        from_library_id       uniqueidentifier  NOT NULL,
        left_at               datetimeoffset(7) NOT NULL,
        version               int               NOT NULL,
        kind                  nvarchar(32)      NOT NULL,
        epoch                 int               NOT NULL,
        sealed                varbinary(max)    NOT NULL,
        written_at            datetimeoffset(7) NOT NULL,
        written_by_account_id uniqueidentifier  NULL,

        CONSTRAINT pk_library_entry_version_left PRIMARY KEY (entry_id, from_library_id, left_at, version)
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_library_entry_version_left_library' AND object_id = OBJECT_ID('app.library_entry_version_left'))
    CREATE INDEX ix_library_entry_version_left_library ON app.library_entry_version_left (from_library_id);
GO
