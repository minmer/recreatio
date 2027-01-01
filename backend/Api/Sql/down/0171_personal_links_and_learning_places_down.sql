/* DOWN STEP OF 0171 — personal links and learning places. Not embedded, never run by the service: an operator runs it by hand.

   It refuses while something would be lost: a link that was handed over and not opened yet (the person would stand before a closed door), a
   place or code that is only for learning (without the mark it could do everything), or an account that was taken away and can still come back
   (afterwards it cannot). To go on all the same set @lose to 1. The notes about links go
   in any case, and so do the name of who holds a place and the mark that two claim it (the service of before lets whoever leads make a link anywhere); the signed entries in app.change stay. The row of 0171 in `app.schema_version` goes with
   the columns, so `migrate` applies it again. Restart the service: it remembers that the columns were there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @lose bit = 0;
DECLARE @n bigint = 0;

IF COL_LENGTH('app.access', 'learn_only') IS NOT NULL AND COL_LENGTH('app.access', 'handed_token_sha256') IS NOT NULL AND COL_LENGTH('app.invitation', 'learn_only') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = (SELECT COUNT_BIG(*) FROM app.access WHERE handed_token_sha256 IS NOT NULL OR learn_only = 1)
                                  + (SELECT COUNT_BIG(*) FROM app.invitation WHERE learn_only = 1);', N'@n bigint OUTPUT', @n = @n OUTPUT;

IF COL_LENGTH('app.access_holder', 'back_until') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = @n + COUNT_BIG(*) FROM app.access_holder WHERE until IS NOT NULL AND back_until > SYSDATETIMEOFFSET();', N'@n bigint OUTPUT', @n = @n OUTPUT;

IF @n > 0 AND @lose = 0
BEGIN
    RAISERROR (N'0171 down: there are links handed over and not opened yet, places only for learning, or accounts that can still come back.', 16, 1);
    RETURN;
END;

IF OBJECT_ID('app.access_link_note', 'U') IS NOT NULL DROP TABLE app.access_link_note;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_access_handed_token' AND object_id = OBJECT_ID('app.access')) DROP INDEX ux_access_handed_token ON app.access;
IF COL_LENGTH('app.access', 'handed_token_sha256') IS NOT NULL ALTER TABLE app.access DROP COLUMN handed_token_sha256;
IF COL_LENGTH('app.access', 'handed_key_sealed') IS NOT NULL ALTER TABLE app.access DROP COLUMN handed_key_sealed;
IF COL_LENGTH('app.access', 'handed_at') IS NOT NULL ALTER TABLE app.access DROP COLUMN handed_at;
IF OBJECT_ID('app.df_access_handed_asks', 'D') IS NOT NULL ALTER TABLE app.access DROP CONSTRAINT df_access_handed_asks;
IF COL_LENGTH('app.access', 'handed_asks') IS NOT NULL ALTER TABLE app.access DROP COLUMN handed_asks;
IF COL_LENGTH('app.access', 'claimed_at') IS NOT NULL ALTER TABLE app.access DROP COLUMN claimed_at;
IF COL_LENGTH('app.access', 'link_mark') IS NOT NULL ALTER TABLE app.access DROP COLUMN link_mark;
IF COL_LENGTH('app.access', 'link_own_at') IS NOT NULL ALTER TABLE app.access DROP COLUMN link_own_at;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_access_holder_back' AND object_id = OBJECT_ID('app.access_holder')) DROP INDEX ix_access_holder_back ON app.access_holder;
IF COL_LENGTH('app.access_holder', 'back_until') IS NOT NULL ALTER TABLE app.access_holder DROP COLUMN back_until;
IF COL_LENGTH('app.access_holder', 'away_key_sealed') IS NOT NULL ALTER TABLE app.access_holder DROP COLUMN away_key_sealed;
IF COL_LENGTH('app.access_holder', 'link_sealed') IS NOT NULL ALTER TABLE app.access_holder DROP COLUMN link_sealed;
IF COL_LENGTH('app.access_holder', 'name_sealed') IS NOT NULL ALTER TABLE app.access_holder DROP COLUMN name_sealed;

IF OBJECT_ID('app.df_access_learn_only', 'D') IS NOT NULL ALTER TABLE app.access DROP CONSTRAINT df_access_learn_only;
IF COL_LENGTH('app.access', 'learn_only') IS NOT NULL ALTER TABLE app.access DROP COLUMN learn_only;
IF OBJECT_ID('app.df_invitation_learn_only', 'D') IS NOT NULL ALTER TABLE app.invitation DROP CONSTRAINT df_invitation_learn_only;
IF COL_LENGTH('app.invitation', 'learn_only') IS NOT NULL ALTER TABLE app.invitation DROP COLUMN learn_only;

IF OBJECT_ID('app.schema_version', 'U') IS NOT NULL DELETE FROM app.schema_version WHERE name LIKE N'0171[_]%';
