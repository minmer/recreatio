/* DOWN STEP OF 0162 — voices that may be heard by everyone. Not embedded, never run by the service: an operator runs it by hand. Afterwards no
   voice of a singer is shown to a reader without an account (the recordings and their files stay). Then remove the row of 0162 from
   `app.schema_version` so a later start applies it again.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

IF OBJECT_ID('app.library_voice', 'U') IS NOT NULL DROP TABLE app.library_voice;
