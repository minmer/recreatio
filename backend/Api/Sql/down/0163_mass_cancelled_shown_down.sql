/* DOWN STEP OF 0163 — where a cancelled Mass is shown, and why. Not embedded, never run by the service: an operator runs it by hand, after the
   service from before 0163 is back. Afterwards every cancelled Mass stands on the sheet and on the pages as cancelled again, without a reason. Then
   remove the row of 0163 from `app.schema_version` so a later start applies it again.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

IF OBJECT_ID('app.df_exception_off_paper', 'D') IS NOT NULL ALTER TABLE app.calendar_exception DROP CONSTRAINT df_exception_off_paper;
GO

IF OBJECT_ID('app.df_exception_off_page', 'D') IS NOT NULL ALTER TABLE app.calendar_exception DROP CONSTRAINT df_exception_off_page;
GO

IF COL_LENGTH('app.calendar_exception', 'off_paper') IS NOT NULL ALTER TABLE app.calendar_exception DROP COLUMN off_paper;
GO

IF COL_LENGTH('app.calendar_exception', 'off_page') IS NOT NULL ALTER TABLE app.calendar_exception DROP COLUMN off_page;
GO

IF COL_LENGTH('app.calendar_exception', 'reason') IS NOT NULL ALTER TABLE app.calendar_exception DROP COLUMN reason;
GO
