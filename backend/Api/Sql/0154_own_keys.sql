/*
    0154 — EIGENE SCHLÜSSEL BEIM ANMELDEN (sign-in, level A).

    Neben die erste Art zu prüfen und den Hauptschlüssel zu öffnen tritt eine zweite:

        own_salt            das Salz, mit dem der Browser aus dem Passwort den OwnKey rechnet (16 Byte)
        own_login_salt      das Salz des Dienstes für den Prüfwert
        own_login_verifier  Argon2id(SignInKey, own_login_salt) — SignInKey = HKDF(OwnKey, "recreatio:v1:sign-in")
        own_master_sealed   derselbe Hauptschlüssel, versiegelt unter OpenKey = HKDF(OwnKey, "recreatio:v1:open")
        own_since           seit wann

    Die erste Art (password_salt, login_salt, login_verifier, master_key_sealed) bleibt, wie sie ist. Sie darf
    jetzt leer sein: bei einem Konto, das mit eigenen Schlüsseln angelegt wurde, und bei einem, dessen erste Art
    der Betreiber geschlossen hat. Eine Prüfung hält jedes Konto anmeldbar: die erste Art vollständig, oder die
    eigene.

    Wiederholbar; nichts wird umgeschrieben.
*/

IF COL_LENGTH('app.account', 'own_salt') IS NULL
    ALTER TABLE app.account ADD own_salt varbinary(32) NULL;
GO
IF COL_LENGTH('app.account', 'own_login_salt') IS NULL
    ALTER TABLE app.account ADD own_login_salt varbinary(32) NULL;
GO
IF COL_LENGTH('app.account', 'own_login_verifier') IS NULL
    ALTER TABLE app.account ADD own_login_verifier varbinary(64) NULL;
GO
IF COL_LENGTH('app.account', 'own_master_sealed') IS NULL
    ALTER TABLE app.account ADD own_master_sealed varbinary(max) NULL;
GO
IF COL_LENGTH('app.account', 'own_since') IS NULL
    ALTER TABLE app.account ADD own_since datetimeoffset(3) NULL;
GO

/* Die erste Art darf fehlen — aber nur zusammen mit einer vollständigen eigenen (die Prüfung unten). */
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('app.account') AND name = 'password_salt' AND is_nullable = 0)
    ALTER TABLE app.account ALTER COLUMN password_salt varbinary(32) NULL;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('app.account') AND name = 'login_salt' AND is_nullable = 0)
    ALTER TABLE app.account ALTER COLUMN login_salt varbinary(32) NULL;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('app.account') AND name = 'login_verifier' AND is_nullable = 0)
    ALTER TABLE app.account ALTER COLUMN login_verifier varbinary(64) NULL;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('app.account') AND name = 'master_key_sealed' AND is_nullable = 0)
    ALTER TABLE app.account ALTER COLUMN master_key_sealed varbinary(max) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_account_a_way_in')
    ALTER TABLE app.account ADD CONSTRAINT ck_account_a_way_in CHECK (
        (password_salt IS NOT NULL AND login_salt IS NOT NULL AND login_verifier IS NOT NULL AND master_key_sealed IS NOT NULL)
        OR (own_salt IS NOT NULL AND own_login_salt IS NOT NULL AND own_login_verifier IS NOT NULL AND own_master_sealed IS NOT NULL));
GO

/* Die eigene Art ganz oder gar nicht. */
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_account_own_whole')
    ALTER TABLE app.account ADD CONSTRAINT ck_account_own_whole CHECK (
        (own_salt IS NULL AND own_login_salt IS NULL AND own_login_verifier IS NULL AND own_master_sealed IS NULL AND own_since IS NULL)
        OR (own_salt IS NOT NULL AND own_login_salt IS NOT NULL AND own_login_verifier IS NOT NULL AND own_master_sealed IS NOT NULL AND own_since IS NOT NULL));
GO
