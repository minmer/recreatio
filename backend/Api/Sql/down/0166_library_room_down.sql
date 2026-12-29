/* DOWN STEP OF 0166 — counting the entries of a large library. Not embedded, never run by the service: an operator runs it by hand. Nothing is lost,
   counting is slower again. Then remove the row of 0166 from `app.schema_version` so a later start applies it again.

   Runs on SQL Server 2012/2014; running it again changes nothing. */

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_library_entry_live' AND object_id = OBJECT_ID(N'app.library_entry'))
    DROP INDEX ix_library_entry_live ON app.library_entry;
