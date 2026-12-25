/* DOWN STEP OF 0160 — the Cantorium (`studio`). Not embedded, never run by the service: an operator runs it by hand, and
   only after the studios are gone. It refuses while a studio exists (their entries and files would stay without a kind the
   service knows). Afterwards remove the row of 0160 from `app.schema_version` so a later start applies it again.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

IF EXISTS (SELECT 1 FROM app.library WHERE kind = N'studio')
BEGIN
    RAISERROR (N'0160 down: there are still collections of kind studio — delete them first.', 16, 1);
    RETURN;
END;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_library_studio_area' AND object_id = OBJECT_ID('app.library'))
    DROP INDEX ux_library_studio_area ON app.library;

DECLARE @definition nvarchar(max) =
    (SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library'));

IF @definition IS NOT NULL AND CHARINDEX(N'''studio''', @definition) > 0
BEGIN
    ALTER TABLE app.library DROP CONSTRAINT ck_library_kind;
    DECLARE @kept nvarchar(max) = REPLACE(REPLACE(@definition, N' OR [kind]=N''studio''', N''), N'[kind]=N''studio'' OR ', N'');
    DECLARE @sql nvarchar(max) = N'ALTER TABLE app.library ADD CONSTRAINT ck_library_kind CHECK (' + @kept + N');';
    EXEC sp_executesql @sql;
END;
