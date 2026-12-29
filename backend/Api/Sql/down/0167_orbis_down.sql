/* DOWN STEP OF 0167 — the layers of Orbis (`orbis`). Not embedded, never run by the service: an operator runs it by hand, and
   only after the layers are gone. It refuses while one exists (their entries and files would stay without a kind the service
   knows). Afterwards remove the row of 0167 from `app.schema_version` so a later start applies it again, and restart the
   service: it remembers that the kind was there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

IF EXISTS (SELECT 1 FROM app.library WHERE kind = N'orbis')
BEGIN
    RAISERROR (N'0167 down: there are still collections of kind orbis — delete them first.', 16, 1);
    RETURN;
END;

DECLARE @definition nvarchar(max) =
    (SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library'));

IF @definition IS NOT NULL AND CHARINDEX(N'''orbis''', @definition) > 0
BEGIN
    ALTER TABLE app.library DROP CONSTRAINT ck_library_kind;
    DECLARE @kept nvarchar(max) = REPLACE(REPLACE(@definition, N' OR [kind]=N''orbis''', N''), N'[kind]=N''orbis'' OR ', N'');
    DECLARE @sql nvarchar(max) = N'ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (' + @kept + N');';
    EXEC sp_executesql @sql;
END;
