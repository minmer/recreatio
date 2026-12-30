/* DOWN STEP OF 0170. Not embedded, never run by the service: an operator runs it by hand. Afterwards remove the row of 0170 from
   `app.schema_version` so a later start applies it again, and restart the service: it remembers that the tables were there.
   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

/* == BLOCK: AGREEMENTS. Who agreed to the terms, and when, is lost: everybody is asked once more. */
IF OBJECT_ID('app.agreement', 'U') IS NOT NULL DROP TABLE app.agreement;
GO
/* == END OF BLOCK: AGREEMENTS */
