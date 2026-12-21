/*
    0147 — EINE VORBEREITETE SITZUNG AUF EINER SEITE (2026-12-21, Baustein `cogita-play`): wer die Seite besucht, lädt eine Gruppe
    ein, AUCH OHNE KONTO. Dafür entsteht eine Sitzung der Art `contest`, die niemandem gehört:

        cogita_session.host_role_id   darf fehlen: dann ist sie VORÜBERGEHEND. Geführt wird sie mit einem Geheimnis, das nur der
                                      Browser kennt, der sie anlegte (Kopf X-Cogita-Host); `ends_at` ist das Ende seiner zwei Stunden.
        cogita_session_temporary      der Abdruck dieses Geheimnisses und der Baustein, von dem sie kommt.

    Nach `ends_at` weist der Dienst sie ab und löscht sie (CogitaClock); legt derselbe Browser eine neue an, geht die alte sofort.
    Geht die Sitzung, geht ihre Zeile mit (ON DELETE CASCADE) — die Wege, die Sitzungen löschen, bleiben, wie sie sind.
    Noch einmal ausgeführt, ändert es nichts.
*/

IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('app.cogita_session') AND name = 'host_role_id' AND is_nullable = 0)
    ALTER TABLE app.cogita_session ALTER COLUMN host_role_id uniqueidentifier NULL;
GO

/* Ohne Gastgeber nur mit einem Ende — eine vorübergehende Sitzung bleibt nie liegen. */
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_cogita_session_host' AND parent_object_id = OBJECT_ID('app.cogita_session'))
    ALTER TABLE app.cogita_session ADD CONSTRAINT ck_cogita_session_host CHECK (host_role_id IS NOT NULL OR ends_at IS NOT NULL);
GO

IF OBJECT_ID('app.cogita_session_temporary', 'U') IS NULL
    CREATE TABLE app.cogita_session_temporary
    (
        session_id   uniqueidentifier   NOT NULL,
        /* SHA-256 des Geheimnisses des Gastgebers — das Geheimnis selbst kennt der Dienst nur, während er prüft. */
        host_sha256  varbinary(32)      NOT NULL,
        /* Der Baustein (app.module) — ohne Fremdschlüssel: wird er gelöscht, läuft die Runde zu Ende. */
        module_id    uniqueidentifier   NOT NULL,
        created_at   datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_cogita_session_temporary PRIMARY KEY (session_id),
        CONSTRAINT fk_cogita_session_temporary_session FOREIGN KEY (session_id) REFERENCES app.cogita_session (id) ON DELETE CASCADE
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_cogita_session_temporary_module')
    CREATE INDEX ix_cogita_session_temporary_module ON app.cogita_session_temporary (module_id);
GO
