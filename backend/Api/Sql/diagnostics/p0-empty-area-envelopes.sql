/* OWNER-CONFIRMED STEP — Phase 0, P0.3 step 7 (documentation/PEOPLE-AND-GROUPS.md §12.2, production step 6):
   the old envelope of a seat key, `access.seat_key_for_area`, is emptied — and ONLY where
     - the seat also has the new envelope `seat_key_for_intake`, and
     - its NEWEST comparison (app.move_check kind seat, recorded in the seat's own area) is equal: every row at the
       newest time says equal. A seat compared unequal, or never compared, keeps both envelopes.
   After this the previous version of the app can no longer open these seats for leaders (§12.2 "Rollback").

   How to run:
     1. Run it as it is (@confirm = 0): it only lists the rows it would change and their count. Nothing is written.
     2. Read the list. To empty them, set @confirm = 1 below BY HAND and run it again. It changes only rows that still
        qualify at that moment (checked again inside the transaction) and prints how many.
     3. A second run finds nothing left to change.
   @area: NULL = every area; or one area's id, to do a small area first.
   ck_access_office_way_in (0037) stays true: every changed row keeps seat_key_for_intake.
   SQL Server 2012/2014. This file is outside the embedded migration directory and never run by migrate. */
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @confirm bit = 0;                -- set to 1 by hand, after reading the dry run
DECLARE @area uniqueidentifier = NULL;   -- NULL = all areas

IF OBJECT_ID('app.move_check', 'U') IS NULL
BEGIN
    RAISERROR (N'Migration 0148 (app.move_check) is not applied - nothing was compared, nothing to do.', 16, 1);
    RETURN;
END;

/* The rule that has to keep holding: a seat must stay open to the office on some way. */
SELECT N'constraint' AS what, name, definition FROM sys.check_constraints WHERE name = N'ck_access_office_way_in';
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'ck_access_office_way_in' AND definition LIKE N'%seat_key_for_intake%IS NOT NULL%')
BEGIN
    RAISERROR (N'ck_access_office_way_in is not the expected rule (seat_key_for_area OR seat_key_for_intake OR seat_key_for_office) - stopped.', 16, 1);
    RETURN;
END;

/* -- Dry run: exactly the rows that would change -------------------------------------------------------------------- */
IF OBJECT_ID('tempdb..#seats') IS NOT NULL DROP TABLE #seats;
SELECT s.id, s.area_id, s.origin, s.status, c.compared_at,
       DATALENGTH(s.seat_key_for_area) AS area_envelope_bytes, DATALENGTH(s.seat_key_for_intake) AS intake_envelope_bytes
INTO #seats
FROM app.access s
CROSS APPLY (SELECT MAX(m.compared_at) AS compared_at FROM app.move_check m
              WHERE m.kind = N'seat' AND m.ref_id = s.id AND m.area_id = s.area_id) c
WHERE s.seat_key_for_area IS NOT NULL
  AND s.seat_key_for_intake IS NOT NULL
  AND (@area IS NULL OR s.area_id = @area)
  AND c.compared_at IS NOT NULL
  AND EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'seat' AND m.ref_id = s.id AND m.area_id = s.area_id
                 AND m.compared_at = c.compared_at AND m.equal = 1)
  AND NOT EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'seat' AND m.ref_id = s.id AND m.area_id = s.area_id
                     AND m.compared_at = c.compared_at AND m.equal = 0);

SELECT N'would empty' AS what, x.id AS seat_id, x.area_id, a.name AS area_name, x.origin, x.status, x.compared_at,
       x.area_envelope_bytes, x.intake_envelope_bytes
FROM #seats x
JOIN app.area a ON a.id = x.area_id
ORDER BY a.name, x.compared_at, x.id;

SELECT N'dry run' AS what,
       (SELECT COUNT(*) FROM #seats) AS seats_to_empty,
       (SELECT COUNT(*) FROM app.access s
         WHERE s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NOT NULL
           AND (@area IS NULL OR s.area_id = @area)) - (SELECT COUNT(*) FROM #seats) AS both_envelopes_skipped_not_equal_or_not_compared,
       (SELECT COUNT(*) FROM app.access s
         WHERE s.seat_key_for_area IS NOT NULL AND s.seat_key_for_intake IS NULL
           AND (@area IS NULL OR s.area_id = @area)) AS only_area_envelope_untouched;

IF @confirm = 0
BEGIN
    PRINT N'Dry run only. Nothing was changed. Set @confirm = 1 by hand to empty the listed envelopes.';
    DROP TABLE #seats;
    RETURN;
END;

/* -- Confirmed: the same rule again, inside one serializable transaction (a comparison recorded meanwhile counts) -- */
DECLARE @changed int;
BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;

    UPDATE s
       SET s.seat_key_for_area = NULL
      FROM app.access s
      JOIN #seats x ON x.id = s.id
     WHERE s.seat_key_for_area IS NOT NULL
       AND s.seat_key_for_intake IS NOT NULL
       AND EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'seat' AND m.ref_id = s.id AND m.area_id = s.area_id AND m.equal = 1
                      AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                            WHERE z.kind = N'seat' AND z.ref_id = s.id AND z.area_id = s.area_id))
       AND NOT EXISTS (SELECT 1 FROM app.move_check m WHERE m.kind = N'seat' AND m.ref_id = s.id AND m.area_id = s.area_id AND m.equal = 0
                          AND m.compared_at = (SELECT MAX(z.compared_at) FROM app.move_check z
                                                WHERE z.kind = N'seat' AND z.ref_id = s.id AND z.area_id = s.area_id));
    SET @changed = @@ROWCOUNT;

    COMMIT TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    THROW;
END CATCH;

SELECT N'done' AS what, @changed AS seats_emptied, (SELECT COUNT(*) FROM #seats) AS listed_in_dry_run;
PRINT N'Emptied seat_key_for_area of ' + CAST(@changed AS nvarchar(12)) + N' seat(s).';
DROP TABLE #seats;
