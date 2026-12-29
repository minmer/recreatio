/* 0167 — ORBIS (`orbis`, documentation/orbis/ARCHITECTURE.md, 2026-12-29).

   `app.library.kind` may be `orbis`: one layer of an Orbis world — its index as sealed entries, its content as sealed files.
   The service only stores ciphertext: it never sees names, towers, questions or which layer lies on which. The kind is ADDED
   to whatever the constraint already allows (read from the catalogue), so a kind another migration added before this one stays.

   Several layers per area are allowed: no unique index here.

   Down step (not run by the service): Sql/down/0167_orbis_down.sql.
   Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @definition nvarchar(max) =
    (SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library'));

IF @definition IS NULL
    ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (kind IN (N'books', N'knowledge', N'writing', N'liturgy', N'notes', N'studio', N'orbis'));
ELSE IF CHARINDEX(N'''orbis''', @definition) = 0
BEGIN
    ALTER TABLE app.library DROP CONSTRAINT ck_library_kind;
    DECLARE @sql nvarchar(max) = N'ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (' + @definition + N' OR [kind]=N''orbis'');';
    EXEC sp_executesql @sql;
END;
GO
