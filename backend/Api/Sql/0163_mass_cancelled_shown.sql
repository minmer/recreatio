/*
    0163 — WHERE A CANCELLED MASS IS SHOWN, AND WHY IT IS CANCELLED (2026-12-27). Only additions; run again, it changes nothing.
    All three belong to ONE cancelled day of a series; the day itself stays in the database and can be restored.

        calendar_exception.off_paper   1: this day is left out of the printed sheet of intentions altogether. 0, as before: the sheet says that it
                                       is cancelled
        calendar_exception.off_page    1: this day is left out of the plan on the web pages. 0, as before: the plan says that it is cancelled
        calendar_exception.reason      why, in one sentence for everybody („public holiday: Masses as on Sunday"). NULL: no reason is given
*/

IF COL_LENGTH('app.calendar_exception', 'off_paper') IS NULL
    ALTER TABLE app.calendar_exception ADD off_paper bit NOT NULL CONSTRAINT df_exception_off_paper DEFAULT (0);
GO

IF COL_LENGTH('app.calendar_exception', 'off_page') IS NULL
    ALTER TABLE app.calendar_exception ADD off_page bit NOT NULL CONSTRAINT df_exception_off_page DEFAULT (0);
GO

IF COL_LENGTH('app.calendar_exception', 'reason') IS NULL
    ALTER TABLE app.calendar_exception ADD reason nvarchar(300) NULL;
GO
