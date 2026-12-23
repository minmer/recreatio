/*
    0149 — EINE ROZMOWA ZU ZWEIT NUR FÜR MICH LÖSCHEN (documentation/PEOPLE-AND-GROUPS.md §14.3, Entscheidung des
    Eigentümers vom 2026-12-23). NUR ZUSÄTZE.

      app.chat_hidden    wer eine Rozmowa für sich gelöscht hat, und wann: je Rozmowa und KONTO eine Zeile. Für dieses
                         Konto ist alles, was bis dahin in ihr stand, verborgen; der andere behält seine Kopie. Ganz
                         gelöscht wird sie erst, wenn jeder, der sie lesen kann, sie nach ihrer letzten Nachricht gelöscht
                         hat (Chat/Chat.Remove.cs, Chat/ChatHidden.cs).

    Mit der Rozmowa und mit dem Konto gehen ihre Zeilen (ON DELETE CASCADE): die Wege, die Rozmowy und Konten löschen
    (das Löschen einer Rozmowa für alle, AreaPurge, AccountDeletion — auch die Fassung, die heute läuft), bleiben, wie sie
    sind. Die Fassung, die heute läuft, kennt die Tabelle nicht und läuft unverändert weiter.

    Noch einmal ausgeführt, ändert es nichts.
*/

IF OBJECT_ID('app.chat_hidden', 'U') IS NULL
BEGIN
    CREATE TABLE app.chat_hidden
    (
        chat_id     uniqueidentifier   NOT NULL,
        account_id  uniqueidentifier   NOT NULL,
        /* Bis hierhin ist die Rozmowa für dieses Konto verborgen (created_at <= hidden_at). Rückt nur vor. */
        hidden_at   datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_chat_hidden PRIMARY KEY (account_id, chat_id),
        CONSTRAINT fk_chat_hidden_chat FOREIGN KEY (chat_id) REFERENCES app.chat (id) ON DELETE CASCADE,
        CONSTRAINT fk_chat_hidden_account FOREIGN KEY (account_id) REFERENCES app.account (id) ON DELETE CASCADE
    );
    CREATE INDEX ix_chat_hidden_chat ON app.chat_hidden (chat_id, hidden_at);
END
GO
