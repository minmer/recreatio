/* 0151 — A COLLECTION OF ONE'S OWN NOTES (`notes`, Library & Scriptorium, package 5 of the common goal, 2026-12-25).

   1. `app.library.kind` may be `notes`: the same sealed store, a word that says nothing about what is inside. The service
      makes one only in a personal area, one per area, and only for an account whose keys were made in the browser
      (OwnKeys.HasOwnKeysAsync). It refuses AI access, moving, publishing, `/library/where`, links, seats and every other
      account (Library.Notes.cs).
   2. One per area, also against two requests at once: a filtered unique index.
   3. `app.library_forgotten`: what „forget" leaves — the id of the entry and the DAY, no kind, no time, no version, no
      account. The other devices of the same person delete their sealed copy at their next sync. Goes with its library.

   Runs on SQL Server 2012/2014; running it again changes nothing. */

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library'))
    ALTER TABLE app.library DROP CONSTRAINT ck_library_kind;
GO
ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (kind IN (N'books', N'knowledge', N'writing', N'liturgy', N'notes'));
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_library_notes_area' AND object_id = OBJECT_ID('app.library'))
    CREATE UNIQUE INDEX ux_library_notes_area ON app.library (area_id) WHERE kind = N'notes';
GO

IF OBJECT_ID(N'app.library_forgotten', N'U') IS NULL
    CREATE TABLE app.library_forgotten
    (
        library_id  uniqueidentifier NOT NULL,
        entry_id    uniqueidentifier NOT NULL,
        forgotten_on date            NOT NULL,

        CONSTRAINT pk_library_forgotten PRIMARY KEY (library_id, entry_id),
        CONSTRAINT fk_library_forgotten_library FOREIGN KEY (library_id) REFERENCES app.library (id) ON DELETE CASCADE
    );
GO
