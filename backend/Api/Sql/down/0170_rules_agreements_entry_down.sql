/* DOWN STEP OF 0170 — rules, agreements and entry. Not embedded, never run by the service: an operator runs it by hand.
   Every part has its own marked block, like the script itself. Afterwards remove the row of 0170 from `app.schema_version` so a later
   start applies it again, and restart the service: it remembers that the tables were there.
   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

/* === BLOCK 1 — "no new conversation with this person", and reporting a person ===========================================

   The rules people made are lost: whoever was refused may write again. That is why it stops while there are any. To go on in spite of
   it, empty the table first: DELETE FROM app.contact_rule;

   Reports of a person, or with the reason "a child may be in danger", do not fit the older list of words. It stops while there are any. */

DECLARE @rules int = 0, @reports int = 0;
IF OBJECT_ID('app.contact_rule', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.contact_rule;', N'@n int OUTPUT', @n = @rules OUTPUT;
SELECT @reports = COUNT(*) FROM app.report WHERE item_kind IN (N'person', N'seat') OR reason = N'danger';
IF @rules > 0 RAISERROR (N'0170 down: %d rule(s) of people would be lost. Read the head of this block.', 16, 1, @rules);
IF @reports > 0 RAISERROR (N'0170 down: %d report(s) of a person or of danger. Read the head of this block.', 16, 1, @reports);
IF @rules + @reports > 0 RETURN;

IF OBJECT_ID('app.contact_rule', 'U') IS NOT NULL DROP TABLE app.contact_rule;
IF OBJECT_ID('app.pair_area', 'U') IS NOT NULL DROP TABLE app.pair_area;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_registration_role' AND object_id = OBJECT_ID('app.registration')) DROP INDEX ix_registration_role ON app.registration;
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_kind' AND definition LIKE N'%person%')
BEGIN
    ALTER TABLE app.report DROP CONSTRAINT ck_report_kind;
    ALTER TABLE app.report ADD CONSTRAINT ck_report_kind CHECK (item_kind IN
        (N'page', N'part', N'file', N'form', N'message', N'entry', N'item', N'share', N'link', N'event'));
END
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_reason' AND definition LIKE N'%danger%')
BEGIN
    ALTER TABLE app.report DROP CONSTRAINT ck_report_reason;
    ALTER TABLE app.report ADD CONSTRAINT ck_report_reason CHECK (reason IN (N'data', N'illegal', N'other'));
END

/* === END OF BLOCK 1 === */
GO

/* === BLOCK 2 — who agreed to the terms of use ============================================================================

   Who agreed, and when, is lost: everybody is asked once more. It waits until block 1 is gone, so that a stop there leaves everything
   as it was. */

IF OBJECT_ID('app.contact_rule', 'U') IS NULL AND OBJECT_ID('app.agreement', 'U') IS NOT NULL DROP TABLE app.agreement;
GO

/* === END OF BLOCK 2 === */

/* === BLOCK 4, FILES OF A GROUP ===========================================================================================

   No file and no page is lost. What is lost is only what the table knew: a sealed page is again judged as a whole, until it is saved
   after the step has run once more, and a file whose last place was a part for one group is again like any file that stands nowhere.
   It comes last with the agreements and waits until blocks 1 and 3 are gone, so that a stop there leaves everything as it was. */

IF OBJECT_ID('app.contact_rule', 'U') IS NULL AND OBJECT_ID('app.group_entry', 'U') IS NULL AND OBJECT_ID('app.page_file_place', 'U') IS NOT NULL
    DROP TABLE app.page_file_place;
GO

/* === END OF BLOCK 4 === */
