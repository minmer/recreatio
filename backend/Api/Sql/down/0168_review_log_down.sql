/* DOWN STEP OF 0168 — the review log. Not embedded, never run by the service: an operator runs it by hand. It refuses while there
   are records: they exist nowhere else. To lose them on purpose set @lose_records to 1. Afterwards remove the row of 0168 from
   `app.schema_version` so a later start applies it again, and restart the service: it remembers that the tables were there.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DECLARE @lose_records bit = 0;
DECLARE @records bigint = 0;

IF OBJECT_ID('app.review_note', 'U') IS NOT NULL
    EXEC sp_executesql N'SELECT @n = COUNT_BIG(*) FROM app.review_note;', N'@n bigint OUTPUT', @n = @records OUTPUT;

IF @records > 0 AND @lose_records = 0
BEGIN
    RAISERROR (N'0168 down: the review log still holds records — they would be lost.', 16, 1);
    RETURN;
END;

IF OBJECT_ID('app.review_hold', 'U') IS NOT NULL DROP TABLE app.review_hold;
IF OBJECT_ID('app.review_note', 'U') IS NOT NULL DROP TABLE app.review_note;
IF OBJECT_ID('app.review_key', 'U') IS NOT NULL DROP TABLE app.review_key;

IF COL_LENGTH('app.ai_access_part', 'review_sealed') IS NOT NULL
    ALTER TABLE app.ai_access_part DROP COLUMN review_sealed, review_mark, review_at;

IF COL_LENGTH('app.ai_access_part', 'review_rests') IS NOT NULL
    ALTER TABLE app.ai_access_part DROP COLUMN review_rests;

/* What was made under the key before the last renewal does not open any more afterwards: the next browser that writes there makes it again. */
IF COL_LENGTH('app.ai_access', 'key_before') IS NOT NULL
    ALTER TABLE app.ai_access DROP COLUMN key_before;

IF COL_LENGTH('app.ai_mcp_link', 'may_review') IS NOT NULL
BEGIN
    IF OBJECT_ID('app.df_ai_mcp_link_may_review', 'D') IS NOT NULL ALTER TABLE app.ai_mcp_link DROP CONSTRAINT df_ai_mcp_link_may_review;
    ALTER TABLE app.ai_mcp_link DROP COLUMN may_review;
END;
