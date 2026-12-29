/* 0168 — THE REVIEW LOG (documentation/orbis/REVIEW-LOG.md, 2026-12-29).

   What was checked in a collection, when, by whom, with what result. The service stores ciphertext and the few facts it needs to
   grant a reservation once: collection, person or assistant, time, size, state.

   review_key    the review key R of a collection, one per epoch of its area, sealed with the area key by a writer's browser. The first
                 one written for an epoch stays.
   review_note   one record, sealed with R. ONLY ADDED: no UPDATE, no DELETE (trigger) — it goes only with its whole collection
                 (ON DELETE CASCADE from app.library, so every way of deleting a collection, an area or an account takes it along,
                 also in a service that does not know these tables).
   review_hold   who works on what. `slot` is an HMAC of the target under the first review key: the service does not know for what it
                 grants. ONE row per slot, for good: a new grant takes the row over with a new `id`.
   ai_mcp_link.may_review      may this assistant write into the review log of this area? 0 for everything that exists.
   ai_access_part.review_*     what a reviewing assistant needs (review keys, fingerprints), sealed under the snapshot key C of the
                               link like the snapshot beside it. Empty while no connection with the right reads the link. `review_rests`:
                               which other collections its targets rest on, sealed too - the service does not learn it.
   ai_access.key_before        the key C a link had before somebody left the area, wrapped under the secret of the link like the present
                               one. It opens what was made before until that is made again (AiAccess.Renew.cs). NULL for everything that exists.

   Only adds. Runs on SQL Server 2012/2014; running it again changes nothing. Down step (not run by the service):
   Sql/down/0168_review_log_down.sql. */

IF OBJECT_ID('app.review_key', 'U') IS NULL
    CREATE TABLE app.review_key
    (
        library_id  uniqueidentifier  NOT NULL,
        epoch       int               NOT NULL,
        sealed      varbinary(400)    NOT NULL,
        created_at  datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_review_key PRIMARY KEY (library_id, epoch),
        CONSTRAINT fk_review_key_library FOREIGN KEY (library_id) REFERENCES app.library (id) ON DELETE CASCADE,
        CONSTRAINT ck_review_key_epoch CHECK (epoch >= 1)
    );
GO

IF OBJECT_ID('app.review_note', 'U') IS NULL
    CREATE TABLE app.review_note
    (
        seq            bigint            IDENTITY(1, 1) NOT NULL,
        id             uniqueidentifier  NOT NULL,
        library_id     uniqueidentifier  NOT NULL,
        epoch          int               NOT NULL,
        actor          varchar(8)        NOT NULL,
        access_id      uniqueidentifier  NULL,
        connection_id  uniqueidentifier  NULL,
        role_id        uniqueidentifier  NULL,
        sealed         varbinary(max)    NOT NULL,
        created_at     datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_review_note PRIMARY KEY NONCLUSTERED (id),
        CONSTRAINT fk_review_note_library FOREIGN KEY (library_id) REFERENCES app.library (id) ON DELETE CASCADE,
        CONSTRAINT ck_review_note_actor CHECK ((actor = 'human' AND role_id IS NOT NULL AND access_id IS NULL AND connection_id IS NULL)
                                            OR (actor = 'ai' AND role_id IS NULL AND access_id IS NOT NULL AND connection_id IS NOT NULL))
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'cx_review_note' AND object_id = OBJECT_ID('app.review_note'))
    CREATE UNIQUE CLUSTERED INDEX cx_review_note ON app.review_note (library_id, seq);
GO

/* How much one connection wrote in the last day, whatever collection. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_review_note_connection' AND object_id = OBJECT_ID('app.review_note'))
    CREATE INDEX ix_review_note_connection ON app.review_note (connection_id, created_at);
GO

IF OBJECT_ID('app.tr_review_note_only_added', 'TR') IS NULL
    EXEC (N'
CREATE TRIGGER app.tr_review_note_only_added ON app.review_note AFTER UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted)
        THROW 51680, N''app.review_note: only added, never changed.'', 1;
    IF EXISTS (SELECT 1 FROM deleted d JOIN app.library l ON l.id = d.library_id)
        THROW 51681, N''app.review_note: goes only with its whole collection.'', 1;
END');
GO

IF OBJECT_ID('app.review_hold', 'U') IS NULL
    CREATE TABLE app.review_hold
    (
        library_id     uniqueidentifier  NOT NULL,
        slot           binary(32)        NOT NULL,
        id             uniqueidentifier  NOT NULL,
        actor          varchar(8)        NOT NULL,
        access_id      uniqueidentifier  NULL,
        connection_id  uniqueidentifier  NULL,
        role_id        uniqueidentifier  NULL,
        state          varchar(12)       NOT NULL,
        until          datetimeoffset(7) NULL,
        created_at     datetimeoffset(7) NOT NULL,
        changed_at     datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_review_hold PRIMARY KEY (library_id, slot),
        CONSTRAINT fk_review_hold_library FOREIGN KEY (library_id) REFERENCES app.library (id) ON DELETE CASCADE,
        CONSTRAINT ck_review_hold_actor CHECK (actor IN ('human', 'ai')),
        CONSTRAINT ck_review_hold_state CHECK (state IN ('taken', 'waiting', 'imported', 'free')),
        CONSTRAINT ck_review_hold_until CHECK (state NOT IN ('taken', 'waiting') OR until IS NOT NULL)
    );
GO

IF COL_LENGTH('app.ai_mcp_link', 'may_review') IS NULL
    ALTER TABLE app.ai_mcp_link ADD may_review bit NOT NULL CONSTRAINT df_ai_mcp_link_may_review DEFAULT 0;
GO

IF COL_LENGTH('app.ai_access_part', 'review_sealed') IS NULL
    ALTER TABLE app.ai_access_part ADD
        review_sealed varbinary(max)    NULL,
        review_mark   varchar(120)      NULL,
        review_at     datetimeoffset(7) NULL;
GO

IF COL_LENGTH('app.ai_access_part', 'review_rests') IS NULL
    ALTER TABLE app.ai_access_part ADD review_rests varbinary(8000) NULL;
GO

IF COL_LENGTH('app.ai_access', 'key_before') IS NULL
    ALTER TABLE app.ai_access ADD key_before varbinary(400) NULL;
GO
