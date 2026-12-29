/*
    0166 — COUNTING THE ENTRIES OF A LARGE LIBRARY (2026-12-29, Library.Room.cs). Only an addition; run again, it changes nothing.

        ix_library_entry_live   the entries that are there (not removed), by library, with their version. The service counts them for the limit of a
                                library, for the list of the libraries and to know whether the copy for the AI is still true. Without this index it
                                read every row of the library for that. The service works without it too, only more slowly.
*/

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_library_entry_live' AND object_id = OBJECT_ID(N'app.library_entry'))
    CREATE INDEX ix_library_entry_live ON app.library_entry (library_id) INCLUDE (version) WHERE deleted_at IS NULL;
GO
