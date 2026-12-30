/* DOWN STEP OF 0170 — rules, agreements and entry. Not embedded, never run by the service: an operator runs it by hand.
   Every part has its own marked block, like the script itself. Afterwards remove the row of 0170 from `app.schema_version` so a later
   start applies it again, and restart the service: it remembers that the tables were there.
   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

/* === BLOCK "FILES OF A GROUP" ===========================================================================================

   No file and no page is lost. What is lost is only what the table knew: a sealed page is again judged as a whole, until it is saved
   after the step has run once more, and a file whose last place was a part for one group is again like any file that stands nowhere. */

IF OBJECT_ID('app.page_file_place', 'U') IS NOT NULL DROP TABLE app.page_file_place;

/* === END OF BLOCK "FILES OF A GROUP" === */
