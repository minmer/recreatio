/* OWNER-CONFIRMED ROLLBACK — Phase 0, P0.4 (documentation/PEOPLE-AND-GROUPS.md §12.2, "Rollback"): a community root
   saved in the new form (view + inner envelope) cannot be read by the previous version of the app. This makes the KEPT
   old version of ONE area current again — written as the NEXT version, beside and never over, the way
   Areas/Area.Setup.cs SaveSetupAsync writes every version:
     1. the current version goes into app.area_setup_history (kept = 0, as any previous version);
     2. app.area_setup gets the kept version's epoch and sealed document with version = current + 1;
     3. the kept row itself stays as it is (still marked kept).
   This also brings the old leak back (the whole roster under the area key, S3). Nothing else of the area changes.
   No trim here: the next save of the area trims the history to 20 unkept versions as usual.

   How to run:
     1. Set @area to the root's area id. @history: NULL = the newest kept version of that area, or one history id.
        Run it as it is (@confirm = 0): it shows the current version, the kept version and what would be written.
     2. To restore, set @confirm = 1 below BY HAND and run it again. It prints the new version.
     3. A second run finds the kept version already current and writes nothing.
   Readers that still have the area open must reload (their saves are refused with 409 until they do).
   SQL Server 2012/2014. This file is outside the embedded migration directory and never run by migrate. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;   -- updates on tables with filtered indexes need it; sqlcmd starts with it off

DECLARE @confirm bit = 0;                    -- set to 1 by hand, after reading the dry run
DECLARE @area uniqueidentifier = NULL;       -- the root's area: required
DECLARE @history uniqueidentifier = NULL;    -- NULL = the newest kept version of @area

IF @area IS NULL
BEGIN
    RAISERROR (N'Set @area to the id of the community root''s area.', 16, 1);
    RETURN;
END;

IF COL_LENGTH('app.area_setup_history', 'kept') IS NULL
BEGIN
    RAISERROR (N'Migration 0148 (area_setup_history.kept) is not applied - nothing is kept, nothing to restore.', 16, 1);
    RETURN;
END;

/* -- Which kept version, and what is current ---------------------------------------------------------------------- */
DECLARE @pick uniqueidentifier, @pickEpoch int, @pickVersion int, @pickAt datetimeoffset(7);
SELECT TOP (1) @pick = h.id, @pickEpoch = h.epoch, @pickVersion = h.version, @pickAt = h.created_at
FROM app.area_setup_history h
WHERE h.area_id = @area AND h.kept = 1 AND (@history IS NULL OR h.id = @history)
ORDER BY h.created_at DESC, h.version DESC;

IF @pick IS NULL
BEGIN
    RAISERROR (N'This area has no kept version (or @history is not one of its kept versions) - nothing to restore.', 16, 1);
    RETURN;
END;

DECLARE @curVersion int, @curEpoch int, @curAt datetimeoffset(7), @curBytes bigint, @same bit = 0;
SELECT @curVersion = s.version, @curEpoch = s.epoch, @curAt = s.updated_at, @curBytes = DATALENGTH(s.sealed_blob),
       @same = CASE WHEN s.epoch = h.epoch AND s.sealed_blob = h.sealed_blob THEN 1 ELSE 0 END
FROM app.area_setup s
JOIN app.area_setup_history h ON h.id = @pick
WHERE s.area_id = @area;

SELECT N'area' AS what, a.id AS area_id, a.name AS area_name FROM app.area a WHERE a.id = @area;
SELECT N'current' AS what, @curVersion AS version, @curEpoch AS epoch, @curAt AS updated_at, @curBytes AS document_bytes;
SELECT N'kept version to restore' AS what, h.id AS history_id, h.version AS was_version, h.epoch, h.created_at AS kept_since,
       DATALENGTH(h.sealed_blob) AS document_bytes
FROM app.area_setup_history h WHERE h.id = @pick;

IF @same = 1
BEGIN
    SELECT N'dry run' AS what, N'the kept version is already current - nothing to write' AS state;
    RETURN;
END;

SELECT N'dry run' AS what, COALESCE(@curVersion, 0) + 1 AS new_version, @pickEpoch AS new_epoch,
       CASE WHEN @curVersion IS NULL THEN N'no current version: only the kept one is written'
            ELSE N'current version goes to history, kept version becomes the next' END AS what_happens;

IF @confirm = 0
BEGIN
    PRINT N'Dry run only. Nothing was changed. Set @confirm = 1 by hand to restore the kept version.';
    RETURN;
END;

/* -- Confirmed: in one serializable transaction, with the current version locked (as SaveSetupAsync does) --------- */
DECLARE @newVersion int, @now datetimeoffset(7) = SYSDATETIMEOFFSET();
BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;

    DECLARE @had int = NULL;
    SELECT @had = version FROM app.area_setup WITH (UPDLOCK, HOLDLOCK) WHERE area_id = @area;

    IF (@had IS NULL AND @curVersion IS NOT NULL) OR (@had IS NOT NULL AND @curVersion IS NULL) OR @had <> @curVersion
        RAISERROR (N'Someone saved this area since the dry run - nothing was written; run it again.', 16, 1);

    IF @had IS NOT NULL
        INSERT INTO app.area_setup_history (id, area_id, epoch, sealed_blob, version, created_at, kept)
        SELECT NEWID(), area_id, epoch, sealed_blob, version, @now, 0 FROM app.area_setup WHERE area_id = @area;

    SET @newVersion = COALESCE(@had, 0) + 1;

    UPDATE s
       SET s.epoch = h.epoch, s.sealed_blob = h.sealed_blob, s.version = @newVersion, s.updated_at = @now
      FROM app.area_setup s
      JOIN app.area_setup_history h ON h.id = @pick
     WHERE s.area_id = @area;

    IF @@ROWCOUNT = 0
        INSERT INTO app.area_setup (area_id, epoch, sealed_blob, version, role_id, updated_at)
        SELECT @area, h.epoch, h.sealed_blob, @newVersion, NULL, @now FROM app.area_setup_history h WHERE h.id = @pick;

    COMMIT TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    THROW;
END CATCH;

SELECT N'done' AS what, @area AS area_id, @newVersion AS new_version, @pick AS restored_from_history_id;
PRINT N'Restored the kept version as version ' + CAST(@newVersion AS nvarchar(12)) + N'.';
