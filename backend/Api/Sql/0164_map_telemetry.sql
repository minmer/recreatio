/*
    0164 — HOW THE MAP LOADS AND MOVES (2026-12-27, documentation/COGITA.md, "Map telemetry"). Only additions; run again, it changes nothing.

        map_telemetry     one report of a browser: the map was loaded, was moved, failed, or was left before it stood. Numbers and technical words
                          only (`body`, a flat JSON object with known keys): no account, no person, no address, no base, no answer. `visit` is a
                          random number of one page load and joins its reports; it is kept nowhere else. Rows older than 60 days are deleted.
*/

IF OBJECT_ID('app.map_telemetry', 'U') IS NULL
    CREATE TABLE app.map_telemetry
    (
        id       bigint IDENTITY(1,1)  NOT NULL,
        at       datetimeoffset(0)     NOT NULL,
        visit    uniqueidentifier      NOT NULL,
        kind     varchar(12)           NOT NULL,
        problem  varchar(24)           NOT NULL,
        body     nvarchar(4000)        NOT NULL,
        CONSTRAINT pk_map_telemetry PRIMARY KEY (id),
        CONSTRAINT ck_map_telemetry_kind CHECK (kind IN ('load', 'move', 'error', 'left', 'crash'))
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_map_telemetry_at' AND object_id = OBJECT_ID('app.map_telemetry'))
    CREATE INDEX ix_map_telemetry_at ON app.map_telemetry (at);
GO
