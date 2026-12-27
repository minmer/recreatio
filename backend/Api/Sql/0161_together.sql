/*
    0161 — PRAY AND SING TOGETHER (2026-12-27, documentation/LITURGY.md, „Together"). Only additions; run again, it changes nothing.

        cogita_session.kind          one more kind, `together`: one finished text, sealed, and the place where everybody is
        cogita_session.max_devices   how many devices may follow by link at one time (only `together`; NULL: no limit, as before)
        library_live                 which editions their owner allows to be shown live to invited people, and to how many devices.
                                     The words and the names stay sealed: the service only knows the number of the entry.
*/

IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'ck_cogita_session_kind' AND parent_object_id = OBJECT_ID('app.cogita_session')
             AND definition NOT LIKE N'%''together''%')
    ALTER TABLE app.cogita_session DROP CONSTRAINT ck_cogita_session_kind;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_cogita_session_kind' AND parent_object_id = OBJECT_ID('app.cogita_session'))
    ALTER TABLE app.cogita_session ADD CONSTRAINT ck_cogita_session_kind
        CHECK (kind IN (N'live', N'async', N'sync', N'story', N'game', N'shared', N'lesson', N'task', N'contest', N'together'));
GO

IF COL_LENGTH('app.cogita_session', 'max_devices') IS NULL
    ALTER TABLE app.cogita_session ADD max_devices int NULL;
GO

IF OBJECT_ID('app.library_live', 'U') IS NULL
    CREATE TABLE app.library_live
    (
        entry_id    uniqueidentifier   NOT NULL,
        devices     int                NOT NULL,
        granted_at  datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_library_live PRIMARY KEY (entry_id),
        CONSTRAINT ck_library_live_devices CHECK (devices BETWEEN 1 AND 500),
        CONSTRAINT fk_library_live_entry FOREIGN KEY (entry_id) REFERENCES app.library_entry (id) ON DELETE CASCADE
    );
GO
