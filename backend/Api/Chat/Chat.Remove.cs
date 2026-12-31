using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0105 — EINE ROZMOWA LÖSCHEN, für alle, unwiderruflich.
///
/// <para>
/// <b>Wer darf:</b> wer ihren Bereich führt (admin — seit Phase 0, §14.3 A8, nicht mehr certify; dieselben, die
/// Nachrichten anderer zurücknehmen); in einer Rozmowa zu zweit (`direct`),
/// die keinen Moderator hat, jeder der beiden. Wer nur liest, bekommt 403.
/// </para>
///
/// <para>
/// <b>Was geht:</b> die Nachrichten mit ihren Fassungen, Markierungen und
/// Anhängen (auch die Dateien), die Tematy, wer bis wann gelesen hat, die
/// Schlüssel für die Plätze, die Einstellungen je Rozmowa und die Formulare an
/// einem Kanał. <b>Was bleibt:</b> der Bereich (er trägt mehr als die Rozmowa —
/// Kalender, Aufgaben, Menschen); Aufgaben und Termine, die aus einer Nachricht
/// entstanden, bleiben — nur ohne den Verweis auf sie. Eine neue Rozmowa an
/// demselben Bereich lässt sich danach wieder anfangen.
/// </para>
///
/// <para>
/// <b>2026-12-23 — zu zweit nur für mich</b> (<see cref="ChatHidden"/>, Schalter
/// <c>Chat:DirectDeletePerSide</c>, Vorgabe an): wer eine Rozmowa zu zweit löscht,
/// löscht sie nur für sich; der andere behält seine Kopie. Ganz weg — wie oben —
/// ist sie erst, wenn niemand mehr etwas darin hat. Der Browser sagt, was sein
/// Fenster versprochen hat (<c>?expect=mine|all</c>, vorher gefragt mit
/// <c>GET …/removal</c>); passt es nicht, lehnt der Dienst mit 409 ab.
/// </para>
/// </summary>
public static partial class Chat
{
    private static void MapRemove(WebApplication app)
    {
        app.MapDelete("/workspace/chat/{id:guid}", RemoveAsync);

        /* 2026-12-23 — was Löschen hier täte (für das Fenster, bevor jemand bestätigt), und was ich für mich gelöscht habe. */
        app.MapGet("/workspace/chat/{id:guid}/removal", RemovalAsync);
        app.MapGet("/workspace/chats/hidden", HiddenAsync);
    }

    /// <summary>Was „Usuń rozmowę" hier täte: <c>mine</c> (nur für mich) oder <c>all</c> (für alle, wie bisher).</summary>
    private static async Task RemovalAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var read = await ReadableAsync(ctx, db, connection, id);
        if (read is null) return;

        await ctx.Response.WriteAsJsonAsync(new
        {
            chatId = Ids.ToText(id),
            mode = ChatHidden.ModeOf(read.Value.Chat.Kind, ChatHidden.PerSide(config))
        });
    }

    /// <summary>Welche Rozmowy dieses Konto bis wann für sich gelöscht hat — der Browser verbirgt sie und das Frühere darin.</summary>
    private static async Task HiddenAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var marks = await ChatHidden.MarksAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { hidden = marks.Select(m => new { chatId = Ids.ToText(m.Chat), hiddenAt = m.At }) });
    }

    private static async Task RemoveAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, string? expect)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var read = await ReadableAsync(ctx, db, connection, id);
        if (read is null) return;
        var (chat, mine, account) = read.Value;
        if (await RemovalModeAsync(ctx, connection, config, chat, mine, expect) is not { } mode) return;

        var now = DateTimeOffset.UtcNow;
        var (gone, files, messages) = await RemoveRowsAsync(connection, chat.Id, chat.AreaId, mode, account, mine, now, ctx.RequestAborted);

        /* Die Dateien erst nach dem Commit — eine Zeile ohne Datei wäre schlimmer als eine Datei ohne Zeile. */
        DropFiles(config, files);

        /* `gone`: ganz gelöscht (für alle — zu zweit erst, wenn niemand mehr etwas darin hat); `hiddenAt`: bis wann für mich. */
        await ctx.Response.WriteAsJsonAsync(new
        {
            chatId = Ids.ToText(chat.Id), removed = true, mode, gone, messages, files = files.Count,
            hiddenAt = mode == ChatHidden.Mine ? now : (DateTimeOffset?)null
        });
    }

    /// <summary>How this conversation would be deleted, for this account - or null: it may not, and the answer is written.</summary>
    private static async Task<string?> RemovalModeAsync(HttpContext ctx, SqlConnection connection, IConfiguration config, ChatRow chat, List<Guid> mine, string? expect)
    {
        var mode = ChatHidden.ModeOf(chat.Kind, ChatHidden.PerSide(config));
        if (ChatHidden.Refused(mode, expect) is { } verdict)
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = verdict == ChatHidden.Mine
                    ? "Rozmowa we dwoje znika teraz tylko u Ciebie — druga osoba zachowuje swoją kopię. Odśwież aplikację i usuń ją jeszcze raz."
                    : "Ta rozmowa zniknie u wszystkich — odśwież aplikację i przeczytaj, co zostanie usunięte.",
                verdict
            });
            return null;
        }

        /* Für sich löscht jeder, der sie liest — er nimmt niemandem etwas. Für alle: wer den Bereich führt (zu zweit, ohne Schalter: jeder der beiden). */
        var may = mode == ChatHidden.Mine
            || (chat.Kind == "direct"
                ? (await HoldingAsync(connection, mine, chat.AreaId, Writers, ctx.RequestAborted)).Count > 0
                : await ModeratesAsync(connection, chat, mine, ctx.RequestAborted));
        if (!may)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Rozmowę usuwa ktoś, kto prowadzi jej grupę.");
            return null;
        }
        return mode;
    }

    /// <summary>
    /// Was in der Datenbank geschieht, in einer Transaktion: <c>mine</c> — für dieses Konto verbergen und, hat danach
    /// niemand mehr etwas darin, ganz löschen; <c>all</c> — ganz löschen. Die Dateien der Anhänge löscht der Aufrufer
    /// nach dem Commit.
    /// </summary>
    internal static async Task<(bool Gone, List<Guid> Files, int Messages)> RemoveRowsAsync(SqlConnection connection, Guid chatId, Guid areaId,
        string mode, Guid account, IReadOnlyList<Guid> mine, DateTimeOffset now, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            var done = await RemoveRowsAsync(connection, tx, chatId, areaId, mode, account, mine, now, ct);
            await tx.CommitAsync(ct);
            return done;
        }
        catch
        {
            await tx.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    /// <summary>The same in the transaction of the caller (0170: together with a rule, Chat.Rules.cs).</summary>
    private static async Task<(bool Gone, List<Guid> Files, int Messages)> RemoveRowsAsync(SqlConnection connection, SqlTransaction tx, Guid chatId, Guid areaId,
        string mode, Guid account, IReadOnlyList<Guid> mine, DateTimeOffset now, CancellationToken ct)
    {
        var gone = mode != ChatHidden.Mine || await ChatHidden.HideAsync(connection, tx, chatId, areaId, account, mine, now, ct);
        if (!gone) return (false, [], 0);
        var (files, messages) = await PurgeAsync(connection, tx, chatId, ct);
        return (true, files, messages);
    }

    /// <summary>Die Dateien gelöschter Anhänge — nach bestem Vermögen.</summary>
    internal static void DropFiles(IConfiguration config, IEnumerable<Guid> files)
    {
        foreach (var file in files)
        {
            try { File.Delete(AttachmentFile(config, file)); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    /// <summary>
    /// DIE ROZMOWA GANZ LÖSCHEN, in der Transaktion des Aufrufers (siehe oben, was geht und was bleibt). Die Marken
    /// „für mich gelöscht" (app.chat_hidden) gehen mit der Zeile der Rozmowa (ON DELETE CASCADE, 0149). Gibt die Anhänge
    /// zurück, deren Dateien nach dem Commit gehen, und wie viele Nachrichten es waren.
    /// </summary>
    internal static async Task<(List<Guid> Files, int Messages)> PurgeAsync(SqlConnection connection, SqlTransaction tx, Guid chatId, CancellationToken ct)
    {
        /* 0170 — the area stays; that it belonged to two people has to be known later on (ContactRules.PairOfAreaAsync). */
        if (await Schema.ContactRulesAsync(connection, ct, tx))
        {
            await using var note = new SqlCommand("""
                INSERT INTO app.pair_area (area_id, pair_key)
                SELECT area_id, pair_key FROM app.chat c WHERE c.id = @chat AND c.kind = N'direct'
                   AND NOT EXISTS (SELECT 1 FROM app.pair_area p WHERE p.area_id = c.area_id);
                """, connection, tx);
            note.Parameters.AddWithValue("@chat", chatId);
            await note.ExecuteNonQueryAsync(ct);
        }

        var files = new List<Guid>();
        var messages = 0;
        await using var cmd = new SqlCommand("""
            SET NOCOUNT ON;
            DECLARE @topics TABLE (id uniqueidentifier PRIMARY KEY);
            INSERT INTO @topics (id) SELECT id FROM app.topic WHERE chat_id = @chat;
            DECLARE @count int = (SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @chat);

            /* Was aus der Rozmowa entstand, bleibt — ohne den Verweis. */
            UPDATE app.task SET chat_id = NULL, topic_id = NULL, message_id = NULL
             WHERE chat_id = @chat OR topic_id IN (SELECT id FROM @topics);
            UPDATE app.calendar_item SET chat_id = NULL, topic_id = NULL
             WHERE chat_id = @chat OR topic_id IN (SELECT id FROM @topics);

            DELETE FROM app.chat_mark WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id = @chat);
            SELECT id FROM app.chat_attachment WHERE chat_id = @chat;
            DELETE FROM app.chat_attachment WHERE chat_id = @chat;
            DELETE FROM app.chat_presence WHERE chat_id = @chat;
            DELETE FROM app.chat_preference WHERE scope_id = @chat;
            DELETE FROM app.chat_message_version WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id = @chat);
            DELETE FROM app.audience_form WHERE subject_kind = N'chat' AND subject_id = @chat;
            DELETE FROM app.chat_read WHERE chat_id = @chat;
            DELETE FROM app.chat_seat_key WHERE chat_id = @chat;
            DELETE FROM app.chat_message WHERE chat_id = @chat;

            DELETE FROM app.topic_message WHERE topic_id IN (SELECT id FROM @topics);
            UPDATE app.topic SET parent_topic_id = NULL WHERE parent_topic_id IN (SELECT id FROM @topics);
            DELETE FROM app.topic WHERE id IN (SELECT id FROM @topics);
            DELETE FROM app.chat WHERE id = @chat;

            SELECT @count;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@chat", chatId);

        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) files.Add(reader.GetGuid(0));
            await reader.NextResultAsync(ct);
            messages = await reader.ReadAsync(ct) ? reader.GetInt32(0) : 0;
        }

        return (files, messages);
    }
}
