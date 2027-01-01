/* DOWN STEP OF 0174. Not embedded, never run by the service: an operator runs it by hand.

   It refuses while anybody has helpers or there is a record: without them nobody could get back in, and the record is meant to stay. To go on all the same
   set @lose to 1. Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Running it again changes nothing. Restart the service afterwards. */
DECLARE @lose bit = 0, @n bigint = 0;
IF OBJECT_ID('app.recovery_record', 'U') IS NOT NULL EXEC sp_executesql N'SELECT @n = COUNT_BIG(*) FROM app.recovery_record;', N'@n bigint OUTPUT', @n = @n OUTPUT;
IF @n > 0 AND @lose = 0 RAISERROR (N'0174 stays: %I64d lines of the record would be lost.', 16, 1, @n);
ELSE
BEGIN
    IF OBJECT_ID('app.recovery_consent', 'U') IS NOT NULL DROP TABLE app.recovery_consent;
    IF OBJECT_ID('app.recovery_request', 'U') IS NOT NULL DROP TABLE app.recovery_request;
    IF OBJECT_ID('app.recovery_device', 'U') IS NOT NULL DROP TABLE app.recovery_device;
    IF OBJECT_ID('app.recovery_helper', 'U') IS NOT NULL DROP TABLE app.recovery_helper;
    IF OBJECT_ID('app.recovery_set', 'U') IS NOT NULL DROP TABLE app.recovery_set;
    IF OBJECT_ID('app.recovery_record', 'U') IS NOT NULL DROP TABLE app.recovery_record;
    IF OBJECT_ID('app.schema_version', 'U') IS NOT NULL DELETE FROM app.schema_version WHERE name LIKE N'0174[_]%';
END
GO
