/* DOWN STEP OF 0161 — pray and sing together (`together`). Not embedded, never run by the service: an operator runs it by hand. It ends every
   session of that kind (they live a few hours at most) and forgets which editions may be shown live. Afterwards remove the row of 0161 from
   `app.schema_version` so a later start applies it again.

   Run it with QUOTED_IDENTIFIER on (`sqlcmd -I`). Runs on SQL Server 2012/2014; running it again changes nothing. */

DELETE k FROM app.cogita_session_key k JOIN app.cogita_session s ON s.id = k.session_id WHERE s.kind = N'together';
DELETE e FROM app.cogita_session_event e JOIN app.cogita_session s ON s.id = e.session_id WHERE s.kind = N'together';
DELETE FROM app.cogita_session WHERE kind = N'together';

IF OBJECT_ID('app.library_live', 'U') IS NOT NULL DROP TABLE app.library_live;
IF COL_LENGTH('app.cogita_session', 'max_devices') IS NOT NULL ALTER TABLE app.cogita_session DROP COLUMN max_devices;

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_cogita_session_kind' AND definition LIKE N'%''together''%')
BEGIN
    ALTER TABLE app.cogita_session DROP CONSTRAINT ck_cogita_session_kind;
    ALTER TABLE app.cogita_session ADD CONSTRAINT ck_cogita_session_kind
        CHECK (kind IN (N'live', N'async', N'sync', N'story', N'game', N'shared', N'lesson', N'task', N'contest'));
END;
