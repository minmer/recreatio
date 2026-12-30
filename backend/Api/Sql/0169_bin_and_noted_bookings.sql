/* 0169 — A BIN FOR PAGES, AND WHO A BOOKING WITH ONLY A NAME IS (documentation/recreatio/DECISIONS.md, 2026-12-30).

   slug.deleted_at, .deleted_by_role_id
                 a page that was put aside: it is shown nowhere, its address stays taken, and it comes back with one press. 30 days
                 later the daily job removes it for good. NULL for everything that exists.

   claim.noted_access_id, .noted_role_id, .noted_at
                 a booking the office entered with a name only: whose it is, as the office says - a link or a person. A note for the
                 office and nothing more: it gives that person no booking and no right. NULL for everything that exists.
                 No foreign keys on purpose: a service that does not know these columns must still be able to delete a link or a
                 person; the present one empties the note then (AreaPurge.cs).

   Only adds. Runs on SQL Server 2012/2014; running it again changes nothing. A service that does not know these columns goes on as
   before; a service that knows them hides both things until this step has run. Down step (not run by the service):
   Sql/down/0169_bin_and_noted_bookings_down.sql. */

IF COL_LENGTH('app.slug', 'deleted_at') IS NULL
    ALTER TABLE app.slug ADD deleted_at datetimeoffset(7) NULL, deleted_by_role_id uniqueidentifier NULL;
GO

/* The daily job and the list "Bin" read only these few. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_slug_deleted' AND object_id = OBJECT_ID('app.slug'))
    CREATE INDEX ix_slug_deleted ON app.slug (deleted_at) WHERE deleted_at IS NOT NULL;
GO

IF COL_LENGTH('app.claim', 'noted_at') IS NULL
    ALTER TABLE app.claim ADD
        noted_access_id   uniqueidentifier  NULL,
        noted_role_id     uniqueidentifier  NULL,
        noted_at          datetimeoffset(7) NULL;
GO

IF OBJECT_ID('app.ck_claim_noted', 'C') IS NULL
    ALTER TABLE app.claim ADD CONSTRAINT ck_claim_noted CHECK (noted_access_id IS NULL OR noted_role_id IS NULL);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_access' AND object_id = OBJECT_ID('app.claim'))
    CREATE INDEX ix_claim_noted_access ON app.claim (noted_access_id) WHERE noted_access_id IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_claim_noted_role' AND object_id = OBJECT_ID('app.claim'))
    CREATE INDEX ix_claim_noted_role ON app.claim (noted_role_id) WHERE noted_role_id IS NOT NULL;
GO
