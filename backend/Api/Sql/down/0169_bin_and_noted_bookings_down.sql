/* DOWN STEP OF 0169 — the bin for pages and the notes on bookings. Not embedded, never run by the service: an operator runs it by
   hand. It refuses while a page lies in the bin: without the column that page would be public again. Bring it back or remove it for good
   first. The notes on bookings (who a booking with only a name is) are lost; the bookings stay. Afterwards remove the row of 0169 from
   `app.schema_version` so a later start applies it again, and restart the service: it remembers that the columns were there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @aside bigint = 0;

IF COL_LENGTH('app.slug', 'deleted_at') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = COUNT_BIG(*) FROM app.slug WHERE deleted_at IS NOT NULL;', N'@n bigint OUTPUT', @n = @aside OUTPUT;

IF @aside > 0
BEGIN
    RAISERROR (N'0169 down: there are pages in the bin — they would be public again.', 16, 1);
    RETURN;
END;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_slug_deleted' AND object_id = OBJECT_ID('app.slug')) DROP INDEX ix_slug_deleted ON app.slug;
IF COL_LENGTH('app.slug', 'deleted_at') IS NOT NULL ALTER TABLE app.slug DROP COLUMN deleted_at, deleted_by_role_id;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_access' AND object_id = OBJECT_ID('app.claim')) DROP INDEX ix_claim_noted_access ON app.claim;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_role' AND object_id = OBJECT_ID('app.claim')) DROP INDEX ix_claim_noted_role ON app.claim;
IF OBJECT_ID('app.ck_claim_noted', 'C') IS NOT NULL ALTER TABLE app.claim DROP CONSTRAINT ck_claim_noted;
IF COL_LENGTH('app.claim', 'noted_at') IS NOT NULL ALTER TABLE app.claim DROP COLUMN noted_access_id, noted_role_id, noted_at;
