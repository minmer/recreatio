/* 0160 — THE CANTORIUM (`studio`, documentation/CANTORIUM.md, 2026-12-25).

   1. `app.library.kind` may be `studio`: the recording studio of an area — sessions, tracks, takes, mixes and voice profiles
      as sealed entries, the audio (FLAC) and the analysis caches as sealed files. The service only stores ciphertext: it never
      sees audio, scores, names or lyrics. The kind is ADDED to whatever the constraint already allows (read from the catalogue),
      so a kind another migration added before this one stays.
   2. One per area, also against two requests at once: a filtered unique index.

   Down step (not run by the service): Sql/down/0160_cantorium_down.sql.
   Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @definition nvarchar(max) =
    (SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library'));

IF @definition IS NULL
    ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (kind IN (N'books', N'knowledge', N'writing', N'liturgy', N'notes', N'studio'));
ELSE IF CHARINDEX(N'''studio''', @definition) = 0
BEGIN
    ALTER TABLE app.library DROP CONSTRAINT ck_library_kind;
    DECLARE @sql nvarchar(max) = N'ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (' + @definition + N' OR [kind]=N''studio'');';
    EXEC sp_executesql @sql;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_library_studio_area' AND object_id = OBJECT_ID('app.library'))
    CREATE UNIQUE INDEX ux_library_studio_area ON app.library (area_id) WHERE kind = N'studio';
GO
