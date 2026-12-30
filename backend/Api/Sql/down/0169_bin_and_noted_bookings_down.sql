/* DOWN STEP OF 0169 — the bin for pages and the notes on bookings. Not embedded, never run by the service: an operator runs it by
   hand. It refuses while a page lies in the bin: without the column that page would be public again. Bring it back or remove it for good
   first.

   Lines whose address begins with `removed-files/` count as well. They are no pages: each holds files of a page that was removed for good
   while a module or the card of a group still shows them, and they cannot be brought back. Either choose another picture in that module or
   card (or delete it); the daily job then removes the file and the line. Or give the file to a page that stays, it is then seen by whoever
   may open that page, and remove the line:

     SELECT s.path, i.id AS file_id FROM app.slug s JOIN app.page_image i ON i.slug_id = s.id WHERE LEFT(s.path, 14) = N'removed-files/';
     UPDATE app.page_image SET slug_id = (SELECT id FROM app.slug WHERE path = N'<address of the page>' AND alias_of IS NULL) WHERE id = '<file_id>';
     DELETE a FROM app.slug_area a JOIN app.slug s ON s.id = a.slug_id
      WHERE LEFT(s.path, 14) = N'removed-files/' AND NOT EXISTS (SELECT 1 FROM app.page_image i WHERE i.slug_id = s.id);
     DELETE s FROM app.slug s WHERE LEFT(s.path, 14) = N'removed-files/' AND NOT EXISTS (SELECT 1 FROM app.page_image i WHERE i.slug_id = s.id);

   The notes on bookings (who a booking with only a name is) are lost; the bookings stay. Afterwards remove the row of 0169 from
   `app.schema_version` so a later start applies it again, and restart the service: it remembers that the columns were there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @aside bigint = 0, @kept bigint = 0;

IF COL_LENGTH('app.slug', 'deleted_at') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = COUNT_BIG(*), @k = COALESCE(SUM(CASE WHEN LEFT(path, 14) = N''removed-files/'' THEN 1 ELSE 0 END), 0) FROM app.slug WHERE deleted_at IS NOT NULL;',
         N'@n bigint OUTPUT, @k bigint OUTPUT', @n = @aside OUTPUT, @k = @kept OUTPUT;
SET @aside = @aside - @kept;

IF @aside > 0
    RAISERROR (N'0169 down: %I64d page(s) in the bin. They would be public again: bring them back or remove them for good first.', 16, 1, @aside);
IF @kept > 0
    RAISERROR (N'0169 down: %I64d line(s) removed-files/... hold files that a module or a card still shows. Choose another picture there or give the files to a page; the head of this script says how.', 16, 1, @kept);
IF @aside + @kept > 0 RETURN;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_slug_deleted' AND object_id = OBJECT_ID('app.slug')) DROP INDEX ix_slug_deleted ON app.slug;
IF COL_LENGTH('app.slug', 'deleted_at') IS NOT NULL ALTER TABLE app.slug DROP COLUMN deleted_at, deleted_by_role_id;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_access' AND object_id = OBJECT_ID('app.claim')) DROP INDEX ix_claim_noted_access ON app.claim;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_role' AND object_id = OBJECT_ID('app.claim')) DROP INDEX ix_claim_noted_role ON app.claim;
IF OBJECT_ID('app.ck_claim_noted', 'C') IS NOT NULL ALTER TABLE app.claim DROP CONSTRAINT ck_claim_noted;
IF COL_LENGTH('app.claim', 'noted_at') IS NOT NULL ALTER TABLE app.claim DROP COLUMN noted_access_id, noted_role_id, noted_at;
