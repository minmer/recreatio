/* DOWN STEP OF 0170 — rules, agreements and entry. Not embedded, never run by the service: an operator runs it by hand.
   Every part has its own marked block, like the script itself. Afterwards remove the row of 0170 from `app.schema_version` so a later
   start applies it again, and restart the service: it remembers that the tables were there.
   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

/* === BLOCK "GROUP RULES" ================================================================================================

   What is lost: who agreed to what, and when; the published descriptions; and which groups are the protected parts of which group.
   The protected parts themselves and the answers in them stay, but afterwards they look like ordinary groups and a link to a described
   group opens it again without a question. That is why it stops while there is any described group. To go on in spite of it, empty two
   tables first: DELETE FROM app.group_entry; DELETE FROM app.group_part; */

DECLARE @described int = 0, @parts int = 0;
IF OBJECT_ID('app.group_entry', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.group_entry;', N'@n int OUTPUT', @n = @described OUTPUT;
IF OBJECT_ID('app.group_part', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT(*) FROM app.group_part;', N'@n int OUTPUT', @n = @parts OUTPUT;
IF @described > 0 RAISERROR (N'0170 down: %d group(s) describe how one enters. Read the head of this block.', 16, 1, @described);
IF @parts > 0 RAISERROR (N'0170 down: %d protected part(s) of a group. Read the head of this block.', 16, 1, @parts);
IF @described + @parts > 0 RETURN;

IF OBJECT_ID('app.group_cleared', 'U') IS NOT NULL DROP TABLE app.group_cleared;
IF OBJECT_ID('app.group_agreement', 'U') IS NOT NULL DROP TABLE app.group_agreement;
IF OBJECT_ID('app.group_person', 'U') IS NOT NULL DROP TABLE app.group_person;
IF OBJECT_ID('app.group_entry_version', 'U') IS NOT NULL DROP TABLE app.group_entry_version;
IF OBJECT_ID('app.group_part', 'U') IS NOT NULL DROP TABLE app.group_part;
IF OBJECT_ID('app.group_entry', 'U') IS NOT NULL DROP TABLE app.group_entry;
IF COL_LENGTH('app.invitation', 'asks_at') IS NOT NULL ALTER TABLE app.invitation DROP COLUMN asks_at;

/* === END OF BLOCK "GROUP RULES" === */
