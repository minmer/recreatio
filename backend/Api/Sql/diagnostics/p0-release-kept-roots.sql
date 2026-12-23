/* OWNER-CONFIRMED STEP — Phase 0, P0.4 (documentation/PEOPLE-AND-GROUPS.md §12.2, production step 6): the mark
   `area_setup_history.kept` is taken off the old version of a community root — and ONLY where
     - the NEWEST comparison of that root (app.move_check kind community-root, ref = the area, recorded in that area)
       is equal: every row at the newest time says equal, and
     - the kept row is not younger than that comparison (a root converted again after it was compared keeps its mark
       until it is compared again).
   Nothing is deleted here. Without the mark the row is an ordinary previous version: the next save of that area trims
   its history to 20 versions as usual (Areas/Area.Setup.cs), and the old version may go then.
   After that, p0-restore-kept-root.sql has nothing left to restore for that area.

   How to run:
     1. Run it as it is (@confirm = 0): it lists the rows it would change and their count. Nothing is written.
     2. To clear the marks, set @confirm = 1 below BY HAND and run it again. It checks the rule again inside the
        transaction and prints how many rows changed.
     3. A second run finds nothing left to change.
   @area: NULL = every area; or one area's id.
   SQL Server 2012/2014. This file is outside the embedded migration directory and never run by migrate. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;   -- updates on tables with filtered indexes need it; sqlcmd starts with it off

DECLARE @confirm bit = 0;                -- set to 1 by hand, after reading the dry run
DECLARE @area uniqueidentifier = NULL;   -- NULL = all areas

IF OBJECT_ID('app.move_check', 'U') IS NULL OR COL_LENGTH('app.area_setup_history', 'kept') IS NULL
BEGIN
    RAISERROR (N'Migration 0148 (app.move_check, area_setup_history.kept) is not applied - nothing is kept, nothing to do.', 16, 1);
    RETURN;
END;

/* -- Dry run: exactly the rows that would change -------------------------------------------------------------------- */
IF OBJECT_ID('tempdb..#kept') IS NOT NULL DROP TABLE #kept;
SELECT h.id, h.area_id, h.version, h.epoch, h.created_at, c.compared_at
INTO #kept
FROM app.area_setup_history h
CROSS APPLY (SELECT MAX(m.compared_at) AS compared_at FROM app.move_check m
              WHERE m.kind = N'community-root' AND m.ref_id = h.area_id AND m.area_id = h.area_id) c
WHERE h.kept = 1
  AND (@area IS NULL OR h.area_id = @area)
  AND c.compared_at IS NOT NULL
  AND h.created_at <= c.compared_at
  AND EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'community-root' AND m.ref_id = h.area_id AND m.area_id = h.area_id
                 AND m.compared_at = c.compared_at AND m.equal = 1)
  AND NOT EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'community-root' AND m.ref_id = h.area_id AND m.area_id = h.area_id
                     AND m.compared_at = c.compared_at AND m.equal = 0);

SELECT N'would release' AS what, k.id AS history_id, k.area_id, a.name AS area_name, k.version, k.epoch,
       k.created_at AS kept_since, k.compared_at
FROM #kept k
JOIN app.area a ON a.id = k.area_id
ORDER BY a.name, k.created_at;

SELECT N'dry run' AS what,
       (SELECT COUNT(*) FROM #kept) AS kept_rows_to_release,
       (SELECT COUNT(*) FROM app.area_setup_history h WHERE h.kept = 1 AND (@area IS NULL OR h.area_id = @area))
         - (SELECT COUNT(*) FROM #kept) AS kept_rows_skipped_not_equal_or_not_compared;

IF @confirm = 0
BEGIN
    PRINT N'Dry run only. Nothing was changed. Set @confirm = 1 by hand to release the listed kept versions.';
    DROP TABLE #kept;
    RETURN;
END;

/* -- Confirmed: the same rule again, inside one serializable transaction ------------------------------------------ */
DECLARE @changed int;
BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;

    UPDATE h
       SET h.kept = 0
      FROM app.area_setup_history h
      JOIN #kept k ON k.id = h.id
     WHERE h.kept = 1
       AND h.created_at <= (SELECT MAX(z.compared_at) FROM app.move_check z
                             WHERE z.kind = N'community-root' AND z.ref_id = h.area_id AND z.area_id = h.area_id)
       AND EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'community-root' AND m.ref_id = h.area_id AND m.area_id = h.area_id AND m.equal = 1
                      AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                            WHERE z.kind = N'community-root' AND z.ref_id = h.area_id AND z.area_id = h.area_id))
       AND NOT EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'community-root' AND m.ref_id = h.area_id AND m.area_id = h.area_id AND m.equal = 0
                          AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                                WHERE z.kind = N'community-root' AND z.ref_id = h.area_id AND z.area_id = h.area_id));
    SET @changed = @@ROWCOUNT;

    COMMIT TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    THROW;
END CATCH;

SELECT N'done' AS what, @changed AS kept_marks_released, (SELECT COUNT(*) FROM #kept) AS listed_in_dry_run;
PRINT N'Released the kept mark of ' + CAST(@changed AS nvarchar(12)) + N' version(s).';
DROP TABLE #kept;
