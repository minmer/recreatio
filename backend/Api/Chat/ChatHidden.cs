using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-23 (Eigentümer) — EINE ROZMOWA ZU ZWEIT NUR FÜR MICH LÖSCHEN (PEOPLE-AND-GROUPS.md §14.3; Entscheidung 4: was
/// jemand anderen gegeben hat, bleibt bei ihnen, als die Kopie, die sie bekamen).
///
/// <para>
/// <b>Bisher</b> löschte „Usuń rozmowę" zu zweit jede Nachricht auch beim anderen — er verlor, was er bekommen hatte.
/// <b>Jetzt</b> (Schalter <c>Chat:DirectDeletePerSide</c>, Vorgabe an; aus = genau wie bisher, für beide):
/// </para>
///
/// <code>
///   ich lösche            eine Marke in app.chat_hidden (die Rozmowa, MEIN Konto, jetzt, 0149). Für mich ist sie weg, mit
///                         allem, was bis dahin darin stand; der andere behält alles. Mein Lesezeichen rückt auf jetzt —
///                         das Ungelesene, die Glocke und ihre Zusammenfassung zählen nichts Altes mehr —, und was ich
///                         zum späteren Senden bereitgelegt hatte, geht nicht mehr hinaus.
///   der andere schreibt   die Rozmowa steht wieder in meiner Liste, aber NUR mit dem, was nach meinem Löschen kam. Das
///                         Frühere bleibt für mich verborgen, auch später. Ich selbst komme genauso zurück: je Paar gibt
///                         es eine Rozmowa, „Nowa rozmowa" öffnet sie — leer für mich.
///   alle haben gelöscht   hat JEDES Konto, das sie lesen kann, sie nach ihrer letzten Nachricht gelöscht, hat niemand
///                         mehr etwas darin: dann geht sie ganz, wie bisher (<c>Chat.PurgeAsync</c>). Schrieb der andere
///                         nach meinem Löschen und löscht dann selbst, bleibt sie — seine neue Nachricht ist meine Kopie;
///                         sie geht, sobald auch ich noch einmal lösche.
/// </code>
///
/// <para>
/// <b>Je Konto, nicht je Rolle.</b> Spricht eine Seite als Rolle, die mehrere Konten halten, löscht jedes Konto nur für
/// sich; ganz weg ist die Rozmowa erst, wenn alle gelöscht haben. So verliert nie jemand eine Kopie, die er nicht selbst
/// gelöscht hat. Gruppen, Rozmowy eines Bereichs, Kanały, Notatki und die mit einem Platz: unverändert (für alle).
/// </para>
///
/// <para>
/// <b>Wer was nicht zeigt.</b> Die Liste und die Nachrichten verbirgt der Browser (<c>chat/chatHidden.ts</c>, über
/// <c>GET /workspace/chats/hidden</c>); das Ungelesene, die Glocke und ihre Zusammenfassung folgen dem vorgerückten
/// Lesezeichen. <see cref="ChatShown"/> und <see cref="MessageShown"/> sind dieselbe Regel als SQL — für die Abfragen der
/// Liste, der Nachrichten und der Glocke, damit es auch der Dienst selbst sagt.
/// </para>
/// </summary>
internal static class ChatHidden
{
    /// <summary>Der Schalter (appsettings.json). Fehlt er, gilt: an.</summary>
    public const string Switch = "Chat:DirectDeletePerSide";

    /// <summary>Was Löschen tut: nur für mich — oder für alle (wie bisher).</summary>
    public const string Mine = "mine";
    public const string All = "all";

    public static bool PerSide(IConfiguration config) => config.GetValue(Switch, true);

    /// <summary>Nur zu zweit, und nur mit dem Schalter, löscht jemand für sich.</summary>
    public static string ModeOf(string kind, bool perSide) => kind == "direct" && perSide ? Mine : All;

    /// <summary>
    /// Sagt der Browser, was er versprochen hat (<c>?expect=mine|all</c>)? Null: so wird gelöscht. Sonst das, was der Dienst
    /// täte — mit 409 abgelehnt, nie still etwas anderes. Ein Browser von vorher fragt nicht: für alle gilt dann, was er kennt;
    /// nur für sich — was sein Fenster nicht sagte — lehnt der Dienst ab.
    /// </summary>
    public static string? Refused(string mode, string? expect) => mode == Mine
        ? (expect == Mine ? null : Mine)
        : (expect == Mine ? All : null);

    /// <summary>SQL: die Rozmowa <paramref name="c"/> (app.chat) steht in der Liste von <paramref name="account"/> — nie gelöscht, oder seither kam etwas.</summary>
    public static string ChatShown(string c, string account) => $"""
        NOT EXISTS (SELECT 1 FROM app.chat_hidden hc WHERE hc.chat_id = {c}.id AND hc.account_id = {account}
                     AND ({c}.last_message_at IS NULL OR {c}.last_message_at <= hc.hidden_at))
        """;

    /// <summary>SQL: die Nachricht <paramref name="m"/> (app.chat_message) ist für <paramref name="account"/> zu sehen — nach seinem Löschen geschrieben.</summary>
    public static string MessageShown(string m, string account) => $"""
        NOT EXISTS (SELECT 1 FROM app.chat_hidden hm WHERE hm.chat_id = {m}.chat_id AND hm.account_id = {account}
                     AND {m}.created_at <= hm.hidden_at)
        """;

    /// <summary>
    /// SQL: <c>@readers</c> — jedes Konto, das die Rozmowa im Bereich <c>@area</c> lesen kann: die Rollen mit Zugang, hinauf
    /// über <c>holds</c> bis zur Wurzel eines Kontos (dieselbe Rechnung wie <c>Workspace.RolesOfAsync</c>, umgekehrt).
    /// </summary>
    internal static readonly string Readers = $"""
        DECLARE @readers TABLE (account_id uniqueidentifier PRIMARY KEY);
        WITH up (role_id, depth) AS (
            SELECT c.subject_role_id, 0
              FROM app.certificate c
              JOIN app.role r0 ON r0.id = c.subject_role_id AND r0.revoked_at IS NULL
             WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.revoked_at IS NULL AND c.expires_at > @now
               AND c.capability IN (N'read', N'write', N'admin')
            UNION ALL
            SELECT e.from_role_id, u.depth + 1
              FROM up u
              JOIN app.role_edge e ON e.to_role_id = u.role_id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
              JOIN app.role r ON r.id = e.from_role_id AND r.revoked_at IS NULL
             WHERE u.depth < {RoleGraph.MaxDepth}
        )
        INSERT INTO @readers (account_id)
        SELECT DISTINCT a.id FROM (SELECT DISTINCT role_id FROM up) u JOIN app.account a ON a.person_role_id = u.role_id
        OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
        """;

    /// <summary>
    /// FÜR MICH LÖSCHEN, in der Transaktion des Aufrufers: die Marke (rückt nur vor), das Lesezeichen (ebenso), die eigenen
    /// noch wartenden Nachrichten zurückgenommen. Wahr, wenn danach niemand mehr etwas in der Rozmowa hat — dann löscht der
    /// Aufrufer sie ganz.
    /// </summary>
    /// <param name="mine">Die Rollen des Kontos (<c>Workspace.RolesOfAsync</c>) — wessen wartende Nachrichten meine sind.</param>
    public static async Task<bool> HideAsync(SqlConnection connection, SqlTransaction tx, Guid chatId, Guid areaId, Guid account,
        IReadOnlyList<Guid> mine, DateTimeOffset now, CancellationToken ct)
    {
        var roles = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        /* Meine: von meiner Rolle, und — spricht sie für mehrere — von meiner Person (wie Chat.Features „Zaplanowane"). */
        var own = mine.Count == 0 ? "1 = 0" : $"author_access_id IS NULL AND author_role_id IN ({roles}) AND (author_person_id IS NULL OR author_person_id IN ({roles}))";

        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            /* Zwei, die zugleich löschen, nacheinander — sonst sähe keiner die Marke des anderen, und sie bliebe liegen. */
            DECLARE @held int = (SELECT COUNT(*) FROM app.chat WITH (UPDLOCK, HOLDLOCK) WHERE id = @chat);

            MERGE app.chat_hidden WITH (HOLDLOCK) AS t
            USING (SELECT @chat AS chat_id, @account AS account_id) AS s
               ON t.chat_id = s.chat_id AND t.account_id = s.account_id
            WHEN MATCHED AND t.hidden_at < @now THEN UPDATE SET hidden_at = @now
            WHEN NOT MATCHED THEN INSERT (chat_id, account_id, hidden_at) VALUES (@chat, @account, @now);

            /* Das Ungelesene, die Glocke, ihre Zusammenfassung: nichts von vorher (ChatReaders.AccountReadPoint). */
            MERGE app.chat_read WITH (HOLDLOCK) AS t
            USING (SELECT @chat AS chat_id, @account AS account_id) AS s
               ON t.chat_id = s.chat_id AND t.account_id = s.account_id
            WHEN MATCHED AND t.read_at < @now THEN UPDATE SET read_at = @now
            WHEN NOT MATCHED THEN INSERT (chat_id, account_id, read_at) VALUES (@chat, @account, @now);

            /* Was ich bereitgelegt hatte, ginge sonst später hinaus — und holte die Rozmowa mit meiner Nachricht zurück. */
            UPDATE app.chat_message SET schedule_state = N'cancelled', body_sealed = NULL
             WHERE chat_id = @chat AND schedule_state IN (N'pending', N'failed') AND {own};

            {Readers}

            /* Hat noch jemand etwas darin? Wer nicht gelöscht hat — oder vor der letzten Nachricht. */
            DECLARE @newest datetimeoffset(7) = (SELECT MAX(created_at) FROM app.chat_message WHERE chat_id = @chat AND schedule_state <> N'cancelled');
            SELECT CASE WHEN EXISTS (
                SELECT 1 FROM @readers rd
                 WHERE NOT EXISTS (SELECT 1 FROM app.chat_hidden h
                                    WHERE h.chat_id = @chat AND h.account_id = rd.account_id
                                      AND (@newest IS NULL OR h.hidden_at >= @newest))) THEN 0 ELSE 1 END;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@chat", chatId);
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@account", account);
        cmd.Parameters.AddWithValue("@now", now);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);

        return (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>Die Marken eines Kontos: welche Rozmowa es bis wann für sich gelöscht hat.</summary>
    public static async Task<List<(Guid Chat, DateTimeOffset At)>> MarksAsync(SqlConnection connection, Guid account, CancellationToken ct)
    {
        var marks = new List<(Guid, DateTimeOffset)>();
        await using var cmd = new SqlCommand("SELECT chat_id, hidden_at FROM app.chat_hidden WHERE account_id = @account;", connection);
        cmd.Parameters.AddWithValue("@account", account);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) marks.Add((reader.GetGuid(0), reader.GetDateTimeOffset(1)));
        return marks;
    }
}
