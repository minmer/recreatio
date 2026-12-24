/*
    0150 — DER UNTERSCHRIEBENE VERLAUF FÜR SEITEN, BAUSTEINE, MENÜS UND NACHRICHTEN (documentation/PEOPLE-AND-GROUPS.md
    §15, Phase 1). NUR ZUSÄTZE, alle NULL.

      app.change.person_role_id         als welche Person des Kontos die Änderung geschah. Sie steht auch in den
                                        unterschriebenen Bytes (record); die Spalte ist nur zum Lesen da. Die Zeilen
                                        aus Phase 0 (Handlungen an Rollen) bleiben ohne.
      app.chat_message.record_v         welche Fassung des Datensatzes unterschrieben ist: 2 = mit der Person darin
      app.chat_message_version.record_v (Kernel/MessageRecord.cs). NULL = 1, wie jede Nachricht von vorher.

    Die Fassung, die heute läuft, kennt die Spalten nicht und läuft unverändert weiter; die neue fragt, ob es sie gibt
    (Infrastructure/Schema.cs, ChangesAsync), und schreibt sie erst dann. Der Auslöser von 0148 (nur anfügen) verbietet
    UPDATE und DELETE, nicht ALTER TABLE.

    Noch einmal ausgeführt, ändert es nichts.
*/

IF COL_LENGTH('app.change', 'person_role_id') IS NULL
    ALTER TABLE app.change ADD person_role_id uniqueidentifier NULL;
GO

IF COL_LENGTH('app.chat_message', 'record_v') IS NULL
    ALTER TABLE app.chat_message ADD record_v tinyint NULL;
GO

IF COL_LENGTH('app.chat_message_version', 'record_v') IS NULL
    ALTER TABLE app.chat_message_version ADD record_v tinyint NULL;
GO
