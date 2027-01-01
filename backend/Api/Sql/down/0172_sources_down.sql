/* DOWN STEP OF 0172 — sources. Not embedded, never run by the service: an operator runs it by hand.

   It refuses while something would be lost: a library that keeps rights (without the guard its protected texts would go out again to everybody who
   reads the library), a mark that says how far something goes, or a template for a website that the operator wrote. The records of the rights themselves lie sealed in the libraries and stay. To go
   on all the same set @lose to 1. The row of 0172 in `app.schema_version` goes with the tables, so `migrate` applies it again. Restart the service:
   it remembers that the tables were there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @lose bit = 0;
DECLARE @n bigint = 0, @more bigint = 0, @sources bigint = 0;

IF OBJECT_ID('app.library_guard', 'U') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = COUNT_BIG(*) FROM app.library_guard WHERE keeps = 1;', N'@n bigint OUTPUT', @n = @n OUTPUT;
IF OBJECT_ID('app.library_reach', 'U') IS NOT NULL
    EXEC sp_executesql N'SELECT @more = COUNT_BIG(*) FROM app.library_reach WHERE reach IS NOT NULL OR assistant IS NOT NULL;', N'@more bigint OUTPUT', @more = @more OUTPUT;
IF OBJECT_ID('app.fetch_source', 'U') IS NOT NULL
    EXEC sp_executesql N'SELECT @sources = COUNT_BIG(*) FROM app.fetch_source;', N'@sources bigint OUTPUT', @sources = @sources OUTPUT;

IF @n + @more + @sources > 0 AND @lose = 0
BEGIN
    RAISERROR (N'0172 down: there are libraries that keep rights, marks that say how far something goes, or templates for websites.', 16, 1);
    RETURN;
END;

/* Block 2: fetching a passage from a website. */
IF OBJECT_ID('app.fetch_source', 'U') IS NOT NULL DROP TABLE app.fetch_source;

/* Block 1: rights. A later block drops its own tables here as well. */
IF OBJECT_ID('app.library_reach', 'U') IS NOT NULL DROP TABLE app.library_reach;
IF OBJECT_ID('app.library_guard', 'U') IS NOT NULL DROP TABLE app.library_guard;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_library_entry_rights' AND object_id = OBJECT_ID('app.library_entry')) DROP INDEX ix_library_entry_rights ON app.library_entry;

IF OBJECT_ID('app.schema_version', 'U') IS NOT NULL DELETE FROM app.schema_version WHERE name LIKE N'0172[_]%';
