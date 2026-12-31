/* DOWN STEP OF 0170 — rules, agreements, group rules and files of a group. Not embedded, never run by the service: an operator runs it by
   hand. Every part has its own marked block, like the script itself. Afterwards remove the row of 0170 from `app.schema_version` so a later
   start applies it again, and restart the service: it remembers that the tables were there.
   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

/* === FIRST: MAY IT RUN AT ALL? ===========================================================================================

   Every reason to stop, of every block, is asked here before anything is dropped. If there is one, nothing below is executed (NOEXEC, until
   the last line) and the database is as it was. Each reason is explained at the head of its block, also how to go on in spite of it. */

SET NOEXEC OFF;
GO
DECLARE @rules int = 0, @reports int = 0, @described int = 0, @parts int = 0, @groups int = 0;
IF OBJECT_ID('app.contact_rule', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.contact_rule;', N'@n int OUTPUT', @n = @rules OUTPUT;
SELECT @reports = COUNT(*) FROM app.report WHERE item_kind IN (N'person', N'seat') OR reason = N'danger';
IF OBJECT_ID('app.group_entry', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.group_entry;', N'@n int OUTPUT', @n = @described OUTPUT;
IF OBJECT_ID('app.group_part', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.group_part;', N'@n int OUTPUT', @n = @parts OUTPUT;
IF COL_LENGTH('app.group_person', 'group_id') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.group_person WHERE group_id IS NOT NULL AND ended_at IS NULL;', N'@n int OUTPUT', @n = @groups OUTPUT;

IF @rules > 0 RAISERROR (N'0170 down: %d rule(s) of people would be lost. Read the head of block 1.', 16, 1, @rules);
IF @reports > 0 RAISERROR (N'0170 down: %d report(s) of a person or of danger. Read the head of block 1.', 16, 1, @reports);
IF @described > 0 RAISERROR (N'0170 down: %d group(s) describe how one enters. Read the head of block 3.', 16, 1, @described);
IF @parts > 0 RAISERROR (N'0170 down: %d protected part(s) of a group. Read the head of block 3.', 16, 1, @parts);
IF @groups > 0 RAISERROR (N'0170 down: %d whole group(s) in another group. Read the head of block 3.', 16, 1, @groups);
IF @rules + @reports + @described + @parts + @groups > 0
BEGIN
    PRINT N'0170 down: stopped. Nothing was changed.';
    SET NOEXEC ON;
END
GO

/* === BLOCK 1 — "no new conversation with this person", and reporting a person ===========================================

   The rules people made are lost: whoever was refused may write again. That is why it stops while there are any. To go on in spite of
   it, empty the table first: DELETE FROM app.contact_rule;

   Reports of a person, or with the reason "a child may be in danger", do not fit the older list of words. It stops while there are any. */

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
GO

/* === END OF BLOCK 1 === */

/* === BLOCK 3, "GROUP RULES" ================================================================================================

   What is lost: who agreed to what, and when; the published descriptions; and which groups are the protected parts of which group.
   The protected parts themselves and the answers in them stay, but afterwards they look like ordinary groups and a link to a described
   group opens it again without a question. That is why it stops while there is any described group. To go on in spite of it, empty two
   tables first: DELETE FROM app.group_entry; DELETE FROM app.group_part;

   A whole group in another one is there by its entry (group_id). Without the table the role of those who lead it stays in the other group,
   and nobody can end that on the page of the groups any more, nor see what its members sent. That is why it stops while there is any. To go
   on in spite of it, let those groups leave first. If the tables of this block are lost anyway: DELETE FROM app.group_through; then
   UPDATE app.group_person SET ended_at = SYSDATETIMEOFFSET() WHERE group_id IS NOT NULL AND ended_at IS NULL; */

IF OBJECT_ID('app.group_through', 'U') IS NOT NULL DROP TABLE app.group_through;
IF OBJECT_ID('app.group_cleared', 'U') IS NOT NULL DROP TABLE app.group_cleared;
IF OBJECT_ID('app.group_agreement', 'U') IS NOT NULL DROP TABLE app.group_agreement;
IF OBJECT_ID('app.group_person', 'U') IS NOT NULL DROP TABLE app.group_person;
IF OBJECT_ID('app.group_entry_version', 'U') IS NOT NULL DROP TABLE app.group_entry_version;
IF OBJECT_ID('app.group_part', 'U') IS NOT NULL DROP TABLE app.group_part;
IF OBJECT_ID('app.group_entry', 'U') IS NOT NULL DROP TABLE app.group_entry;
IF COL_LENGTH('app.invitation', 'asks_at') IS NOT NULL ALTER TABLE app.invitation DROP COLUMN asks_at;
GO

/* === END OF BLOCK 3 === */

/* === BLOCK 2 — who agreed to the terms of use ============================================================================

   Who agreed, and when, is lost: everybody is asked once more. Nothing stops here. */

IF OBJECT_ID('app.agreement', 'U') IS NOT NULL DROP TABLE app.agreement;
GO

/* === END OF BLOCK 2 === */

/* === BLOCK 4, FILES OF A GROUP ===========================================================================================

   No file and no page is lost. What is lost is only what the table knew: a sealed page is again judged as a whole, until it is saved
   after the step has run once more, and a file whose last place was a part for one group is again like any file that stands nowhere.
   Nothing stops here. */

IF OBJECT_ID('app.page_file_place', 'U') IS NOT NULL DROP TABLE app.page_file_place;
GO

/* === END OF BLOCK 4 === */

SET NOEXEC OFF;
GO
