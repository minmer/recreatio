/*
    0162 — VOICES THAT MAY BE HEARD BY EVERYONE (2026-12-27, documentation/LIBRARY.md, „Voices of a recording"). Only additions; run again, it
    changes nothing.

        library_voice     which sealed files are a singer's voice that may be heard in a public area: the person was asked and agreed. A reader
                          without an account is told these numbers with the collection (`voices` in /library/{id}/open) and shows a voice only
                          when it stands among them. `singer` is a hash made in the browser: the service can take all voices of one singer out
                          again without ever learning who it is. A mix holds several singers: one row for each. The name, the voice and the words stay sealed
*/

IF OBJECT_ID('app.library_voice', 'U') IS NULL
    CREATE TABLE app.library_voice
    (
        file_id     uniqueidentifier   NOT NULL,
        library_id  uniqueidentifier   NOT NULL,
        singer      binary(32)         NOT NULL,
        agreed_at   datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_library_voice PRIMARY KEY (file_id, singer),
        CONSTRAINT fk_library_voice_file FOREIGN KEY (file_id) REFERENCES app.library_file (id) ON DELETE CASCADE
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_library_voice_singer' AND object_id = OBJECT_ID('app.library_voice'))
    CREATE INDEX ix_library_voice_singer ON app.library_voice (singer) INCLUDE (library_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_library_voice_library' AND object_id = OBJECT_ID('app.library_voice'))
    CREATE INDEX ix_library_voice_library ON app.library_voice (library_id);
GO
