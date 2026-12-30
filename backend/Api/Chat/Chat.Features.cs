using System.Text.Json;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

public static partial class Chat
{
    private static void MapFeatures(WebApplication app)
    {
        app.MapPut("/workspace/chat/{id:guid}/policy", PolicyAsync);
        app.MapGet("/workspace/chat-preferences", GetCommonPreferencesAsync);
        app.MapPut("/workspace/chat-preferences", PutCommonPreferencesAsync);
        app.MapGet("/workspace/chat/{id:guid}/features", FeaturesAsync);
        app.MapPut("/workspace/chat/{id:guid}/preferences", PutPreferencesAsync);
        app.MapPost("/workspace/chat/{id:guid}/marks", MarkAsync);
        app.MapPost("/workspace/chat/{id:guid}/typing", TypingAsync);
        app.MapPost("/workspace/chat/{id:guid}/seen", SeenAsync);
        app.MapGet("/workspace/chat/{id:guid}/scheduled", ScheduledAsync);
        app.MapDelete("/workspace/chat/{id:guid}/scheduled/{messageId:guid}", CancelScheduledAsync);
        app.MapPut("/workspace/chat/{id:guid}/scheduled/{messageId:guid}", RescheduleAsync);
        app.MapPost("/workspace/chat/{id:guid}/scheduled/{messageId:guid}/now", SendNowAsync);
        app.MapPost("/workspace/online", OnlineAsync);
        app.MapPost("/workspace/chat/{id:guid}/attachments", UploadAsync).WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(52_428_800));
        app.MapGet("/workspace/chat/{id:guid}/attachments/{attachmentId:guid}", DownloadAsync);
        app.MapGet("/seat/{token}/chat/{id:guid}/features", FeaturesAsync);
        app.MapPut("/seat/{token}/chat/{id:guid}/preferences", PutPreferencesAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/marks", MarkAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/typing", TypingAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/seen", SeenAsync);
        app.MapGet("/seat/{token}/chat/{id:guid}/scheduled", ScheduledAsync);
        app.MapDelete("/seat/{token}/chat/{id:guid}/scheduled/{messageId:guid}", CancelScheduledAsync);
        app.MapPut("/seat/{token}/chat/{id:guid}/scheduled/{messageId:guid}", RescheduleAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/scheduled/{messageId:guid}/now", SendNowAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/online", SeatOnlineAsync);
        app.MapPost("/seat/{token}/chat/{id:guid}/attachments", UploadAsync).WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(52_428_800));
        app.MapGet("/seat/{token}/chat/{id:guid}/attachments/{attachmentId:guid}", DownloadAsync);
    }

    private sealed record Actor(ChatRow Chat, Guid Principal, List<Guid> Roles, bool Seat, bool Writes, bool Moderates);
    private static async Task<Actor?> ActorAsync(HttpContext ctx, Db db, SqlConnection c, Guid id)
    {
        if (ctx.Request.RouteValues["token"] is string token)
        {
            var found = await SeatChatAsync(ctx, c, token, id);
            return found is null ? null : new(found.Value.Chat, found.Value.Seat.Id, [], true,
                await SeatWritesHereAsync(c, found.Value.Chat, ctx.RequestAborted), false);
        }
        var read = await ReadableAsync(ctx, db, c, id);
        if (read is null) return null;
        var (chat, mine, account) = read.Value;
        return new(chat, account, mine, false,
            (await HoldingAsync(c, mine, chat.AreaId, SpeakersOf(chat), ctx.RequestAborted)).Count > 0,
            await ModeratesAsync(c, chat, mine, ctx.RequestAborted));
    }

    /// <summary>0170 — the same question for whoever acts here, an account or a personal link (see <c>RuledAsync</c> in Chat.Messages.cs).</summary>
    private static async Task<bool> RuledAsync(HttpContext ctx, Db db, SqlConnection c, SqlTransaction? tx, Actor actor) =>
        await RuledAsync(ctx, c, tx, actor.Chat, actor.Seat ? (await Auth.WhoAsync(ctx, db))?.AccountId : actor.Principal, actor.Seat ? actor.Principal : null);

    private static async Task<bool> SeatMayPostAsync(HttpContext ctx, SqlConnection connection, ChatRow chat)
    {
        if (await SeatWritesHereAsync(connection, chat, ctx.RequestAborted)) return true;
        await Fail(ctx, 403, ChatRules.SeatCanWrite(chat.Kind, chat.PostingPolicy)
            ? "W tej grupie możesz tylko czytać."
            : "Ten kanał pozwala Ci tylko czytać.");
        return false;
    }

    /// <summary>
    /// Schreibt ein Mensch mit Link in dieser Rozmowa? Wie die Art es sagt — und
    /// 0120 im Kleinbereich eines Formulars nur, wenn dessen Regel „pisze" sagt
    /// (bei „czyta" liest er mit).
    /// </summary>
    private static async Task<bool> SeatWritesHereAsync(SqlConnection connection, ChatRow chat, CancellationToken ct)
    {
        if (!ChatRules.SeatCanWrite(chat.Kind, chat.PostingPolicy)) return false;
        if (!await Schema.VirtualAreasAsync(connection, ct)) return true;

        await using var cmd = new SqlCommand("""
            SELECT v.submitter_level FROM app.area_instance ai
            JOIN app.virtual_area v ON v.area_id = ai.virtual_area_id
            WHERE ai.area_id = @area;
            """, connection);
        cmd.Parameters.AddWithValue("@area", chat.AreaId);
        return await cmd.ExecuteScalarAsync(ct) is not string level || level == "write";
    }
    private static async Task<bool> ValidSendAtAsync(HttpContext ctx, DateTimeOffset? sendAt)
    {
        if (ChatRules.ValidSchedule(sendAt, DateTimeOffset.UtcNow)) return true;
        await Fail(ctx, 400, "Wybierz przyszły termin w ciągu najbliższego roku.");
        return false;
    }
    /// <summary>0111 — eine Nachricht wartet auf eine Uhrzeit ODER darauf, dass jemand online ist, nicht auf beides.</summary>
    private static async Task<bool> OneWayAsync(HttpContext ctx, DateTimeOffset? sendAt, bool whenOnline)
    {
        if (sendAt is null || !whenOnline) return true;
        await Fail(ctx, 400, "Wybierz jedno: termin albo „gdy będzie online”.");
        return false;
    }
    public sealed record PolicyRequest(string PostingPolicy);
    private static async Task PolicyAsync(HttpContext ctx, Db db, Guid id, PolicyRequest body)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id);
        if (actor is null) return;
        /* 2026-12-23 — Phase 0 (§14.3 A8): die Zasady nehmen Menschen das Schreiben — nur wer den Bereich führt (admin, nicht mehr certify). */
        if (!actor.Moderates) { await Fail(ctx, 403, "Tylko prowadzący zmienia zasady rozmowy."); return; }
        if (body.PostingPolicy is not ("members" or "writers")) { await Fail(ctx, 400, "Nieznana zasada."); return; }
        /* 0080 — in der Rozmowa des Bereichs schreiben alle, im Kanał die Schreibenden: das sagt die Art, nicht eine Zasada. */
        if (ChatRules.FixedPolicy(actor.Chat.Kind))
        {
            await Fail(ctx, 409, actor.Chat.Kind == "self" ? "W notatkach piszesz tylko Ty."
                : "W rozmowie grupy piszą wszyscy, w kanale — ci, którzy w grupie piszą. Żeby było inaczej, załóż kanał albo rozmowę obok.");
            return;
        }
        await using var cmd = new SqlCommand("UPDATE app.chat SET posting_policy = @policy WHERE id = @id;", c);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@policy", body.PostingPolicy);
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { saved = true });
    }

    public sealed record AvailabilityWindow(int Day, int Start, int End);
    public sealed record Preferences(string TimeZone = "UTC", AvailabilityWindow[]? Windows = null,
        bool UseAvailability = false, bool Muted = false, bool Archived = false, bool ReadReceipts = false, bool ShareAvailability = false,
        /* 0111 — zeigen, wann ich in der App bin (und mir „gdy będzie online" schreiben lassen). */
        bool ShareOnline = false);
    public sealed record PreferenceRequest(Preferences? Settings);
    private static async Task<Preferences?> PreferencesOfAsync(SqlConnection c, Guid principal, Guid scope, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT settings FROM app.chat_preference WHERE principal_id = @p AND scope_id = @s;", c);
        cmd.Parameters.AddWithValue("@p", principal); cmd.Parameters.AddWithValue("@s", scope);
        var json = await cmd.ExecuteScalarAsync(ct) as string;
        return json is null ? null : JsonSerializer.Deserialize<Preferences>(json);
    }
    /// <summary>Alle gespeicherten Einstellungen eines Kontos, nach Rozmowa (<c>Guid.Empty</c>: die gemeinsamen) — für die Liste.</summary>
    private static async Task<Dictionary<Guid, Preferences?>> PreferencesOfAllAsync(SqlConnection c, Guid principal, CancellationToken ct)
    {
        var all = new Dictionary<Guid, Preferences?>();
        await using var cmd = new SqlCommand("SELECT scope_id, settings FROM app.chat_preference WHERE principal_id = @p;", c);
        cmd.Parameters.AddWithValue("@p", principal);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            all[reader.GetGuid(0)] = reader.IsDBNull(1) ? null : JsonSerializer.Deserialize<Preferences>(reader.GetString(1));
        return all;
    }
    private static async Task SavePreferencesAsync(HttpContext ctx, SqlConnection c, Guid principal, Guid scope, Preferences? prefs)
    {
        if (prefs is not null)
        {
            try { TimeZoneInfo.FindSystemTimeZoneById(prefs.TimeZone); }
            catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException or ArgumentException)
            { await Fail(ctx, 400, "Nieznana strefa czasowa."); return; }
            if (prefs.Windows is { Length: > 28 } || prefs.Windows?.Any(w => w is null || w.Day is < 0 or > 6 || w.Start < 0 || w.End > 1440 || w.Start >= w.End) == true)
            { await Fail(ctx, 400, "Nieprawidłowe godziny dostępności."); return; }
        }
        await using var tx = (SqlTransaction)await c.BeginTransactionAsync(ctx.RequestAborted);
        await using var cmd = new SqlCommand("""
            DELETE FROM app.chat_preference WITH (UPDLOCK, HOLDLOCK) WHERE principal_id = @p AND scope_id = @s;
            IF @json IS NOT NULL INSERT INTO app.chat_preference(principal_id, scope_id, settings) VALUES (@p, @s, @json);
            """, c, tx);
        cmd.Parameters.AddWithValue("@p", principal); cmd.Parameters.AddWithValue("@s", scope);
        cmd.Parameters.AddWithValue("@json", prefs is null ? DBNull.Value : JsonSerializer.Serialize(prefs));
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted); await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { saved = true });
    }
    private static async Task GetCommonPreferencesAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db); if (who is null) { ctx.Response.StatusCode = 401; return; }
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { settings = await PreferencesOfAsync(c, who.Value.AccountId, Guid.Empty, ctx.RequestAborted) ?? new() });
    }
    private static async Task PutCommonPreferencesAsync(HttpContext ctx, Db db, PreferenceRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db); if (who is null) { ctx.Response.StatusCode = 401; return; }
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        await SavePreferencesAsync(ctx, c, who.Value.AccountId, Guid.Empty, body.Settings);
    }
    private static async Task PutPreferencesAsync(HttpContext ctx, Db db, Guid id, PreferenceRequest body)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        await SavePreferencesAsync(ctx, c, actor.Principal, id, body.Settings);
    }
    /// <summary>
    /// 0067 — SOLL DIESE ROZMOWA JETZT LEISE SEIN? Stumm, archiviert, oder
    /// außerhalb der eigenen Zeiten — dann zählt sie, aber sie meldet sich
    /// nicht (keine Benachrichtigung auf dem Telefon).
    /// </summary>
    internal static async Task<bool> QuietAsync(SqlConnection c, Guid account, Guid chatId, CancellationToken ct)
    {
        var prefs = await PreferencesOfAsync(c, account, chatId, ct) ?? await PreferencesOfAsync(c, account, Guid.Empty, ct) ?? new();
        try { return prefs.Muted || prefs.Archived || !AvailableAt(prefs, DateTimeOffset.UtcNow); }
        catch (TimeZoneNotFoundException) { return prefs.Muted || prefs.Archived; }
    }

    /// <summary>0111 — wie lange nach dem letzten Lebenszeichen jemand noch „online" ist (der Browser meldet sich alle 45 s).</summary>
    internal static readonly TimeSpan OnlineFor = TimeSpan.FromSeconds(75);

    /// <summary>0111 — zeigt <paramref name="principal"/> in dieser Rozmowa, wann er da ist?</summary>
    internal static async Task<bool> SharesOnlineAsync(SqlConnection c, Guid principal, Guid chatId, CancellationToken ct)
    {
        var prefs = await PreferencesOfAsync(c, principal, chatId, ct) ?? await PreferencesOfAsync(c, principal, Guid.Empty, ct) ?? new();
        return prefs.ShareOnline;
    }

    /// <summary>0111 — ein Lebenszeichen: dieses Konto (oder dieser Platz) ist jetzt in der App.</summary>
    private static async Task SeenOnlineAsync(SqlConnection c, Guid principal, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            MERGE app.online WITH (HOLDLOCK) AS t USING (SELECT @p principal_id) s ON t.principal_id = s.principal_id
            WHEN MATCHED THEN UPDATE SET seen_at = SYSDATETIMEOFFSET()
            WHEN NOT MATCHED THEN INSERT(principal_id, seen_at) VALUES (@p, SYSDATETIMEOFFSET());
            """, c);
        cmd.Parameters.AddWithValue("@p", principal);
        await cmd.ExecuteNonQueryAsync(ct);
    }
    private static async Task OnlineAsync(HttpContext ctx, Db db)
    {
        var who = await Auth.WhoAsync(ctx, db); if (who is null) { ctx.Response.StatusCode = 401; return; }
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        await SeenOnlineAsync(c, who.Value.AccountId, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { online = true });
    }
    private static async Task SeatOnlineAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        await SeenOnlineAsync(c, actor.Principal, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { online = true });
    }

    public static bool AvailableAt(Preferences prefs, DateTimeOffset at)
    {
        if (!prefs.UseAvailability) return true;
        var local = TimeZoneInfo.ConvertTime(at, TimeZoneInfo.FindSystemTimeZoneById(prefs.TimeZone));
        var minute = local.Hour * 60 + local.Minute;
        return prefs.Windows?.Any(w => w.Day == (int)local.DayOfWeek && minute >= w.Start && minute < w.End) == true;
    }
    public sealed record SeenRequest(DateTimeOffset Through);

    /// <summary>2026-12-03 — „gelesen" des Kontos bis zu einer Nachricht (ohne: bis jetzt).</summary>
    public sealed record ReadRequest(DateTimeOffset? Through);
    private static async Task SeenAsync(HttpContext ctx, Db db, Guid id, SeenRequest body)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        await using var cmd = new SqlCommand("""
            MERGE app.chat_presence WITH (HOLDLOCK) AS t USING (SELECT @id chat_id, @p principal_id) s
            ON t.chat_id = s.chat_id AND t.principal_id = s.principal_id
            WHEN MATCHED THEN UPDATE SET read_at = CASE WHEN t.read_at > @through THEN t.read_at ELSE @through END, is_seat = @seat
            WHEN NOT MATCHED THEN INSERT(chat_id, principal_id, typing_until, read_at, is_seat)
                VALUES (@id, @p, SYSDATETIMEOFFSET(), @through, @seat);
            """, c);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@p", actor.Principal); cmd.Parameters.AddWithValue("@seat", actor.Seat);
        cmd.Parameters.AddWithValue("@through", body.Through > DateTimeOffset.UtcNow ? DateTimeOffset.UtcNow : body.Through);
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted); await ctx.Response.WriteAsJsonAsync(new { read = true });
    }
    private static async Task<List<object>> ReceiptsAsync(HttpContext ctx, SqlConnection c, Actor actor)
    {
        var rows = new List<(Guid Principal, bool Seat, DateTimeOffset? At, DateTimeOffset? Online)>();
        /* 0111 — auch wer nur getippt hat (noch nichts gelesen): sein „online" zählt. */
        await using (var cmd = new SqlCommand("""
            SELECT TOP 200 p.principal_id, p.is_seat, p.read_at, o.seen_at FROM app.chat_presence p
            LEFT JOIN app.online o ON o.principal_id = p.principal_id
            WHERE p.chat_id = @id AND p.principal_id <> @p AND (p.read_at IS NOT NULL OR o.seen_at IS NOT NULL)
            ORDER BY p.read_at DESC;
            """, c))
        {
            cmd.Parameters.AddWithValue("@id", actor.Chat.Id); cmd.Parameters.AddWithValue("@p", actor.Principal);
            await using var r = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await r.ReadAsync(ctx.RequestAborted))
                rows.Add((r.GetGuid(0), r.GetBoolean(1), r.IsDBNull(2) ? null : r.GetDateTimeOffset(2), r.IsDBNull(3) ? null : r.GetDateTimeOffset(3)));
        }
        var result = new List<object>();
        /*
         * 0170 — between two people with a rule nobody sees any more when the other one is there: it stops where the rule began, in both
         * directions, and looks as if they were away. In a group everything goes on.
         */
        var stands = actor.Chat.Kind is "direct" or "seat"
            ? await ContactRules.StandsAsync(c, null, [actor.Principal], [.. rows.Select(r => (IReadOnlyCollection<Guid>)[r.Principal])], ctx.RequestAborted)
            : new ContactRules.Standing[rows.Count];
        foreach (var (raw, stands1) in rows.Zip(stands))
        {
            var row = stands1.Since is { } since ? raw with { At = Before(raw.At, since), Online = Before(raw.Online, since) } : raw;
            var prefs = await PreferencesOfAsync(c, row.Principal, actor.Chat.Id, ctx.RequestAborted)
                ?? await PreferencesOfAsync(c, row.Principal, Guid.Empty, ctx.RequestAborted) ?? new();
            if (!prefs.ReadReceipts && !prefs.ShareAvailability && !prefs.ShareOnline) continue;
            List<Guid> roles = [];
            if (row.Seat)
            {
                await using var live = new SqlCommand($"SELECT COUNT(*) FROM app.access s WHERE s.id = @p AND s.area_id = @area AND {LiveSeat("s")};", c);
                live.Parameters.AddWithValue("@p", row.Principal); live.Parameters.AddWithValue("@area", actor.Chat.AreaId); live.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                if ((int)(await live.ExecuteScalarAsync(ctx.RequestAborted))! == 0) continue;
            }
            else
            {
                var mine = (await Workspace.RolesOfAsync(c, row.Principal, ctx.RequestAborted)).Select(r => r.Id).ToList();
                roles = await HoldingAsync(c, mine, actor.Chat.AreaId, Readers, ctx.RequestAborted);
                if (roles.Count == 0) continue;
            }
            result.Add(new { roleIds = roles.Select(Ids.ToText), seatId = row.Seat ? Ids.ToText(row.Principal) : null,
                readAt = prefs.ReadReceipts ? row.At : (DateTimeOffset?)null,
                available = prefs.ShareAvailability ? AvailableAt(prefs, DateTimeOffset.UtcNow) : (bool?)null,
                /* 0111 — nur wer es teilt: jetzt in der App, und wann zuletzt. */
                online = prefs.ShareOnline ? row.Online > DateTimeOffset.UtcNow - OnlineFor : (bool?)null,
                onlineAt = prefs.ShareOnline ? row.Online : (DateTimeOffset?)null });
        }
        return result;
    }
    private static DateTimeOffset? Before(DateTimeOffset? at, DateTimeOffset since) => at > since ? since : at;

    /// <summary>How many others type here right now - without anybody a rule stands with (0170).</summary>
    private static async Task<int> TypingCountAsync(SqlConnection c, Actor actor, CancellationToken ct)
    {
        var others = new List<IReadOnlyCollection<Guid>>();
        await using (var cmd = new SqlCommand("SELECT principal_id FROM app.chat_presence WHERE chat_id = @id AND principal_id <> @p AND typing_until > SYSDATETIMEOFFSET();", c))
        {
            cmd.Parameters.AddWithValue("@id", actor.Chat.Id); cmd.Parameters.AddWithValue("@p", actor.Principal);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct)) others.Add([r.GetGuid(0)]);
        }
        if (others.Count == 0 || actor.Chat.Kind is not ("direct" or "seat")) return others.Count;
        return (await ContactRules.StandsAsync(c, null, [actor.Principal], others, ct)).Count(s => !s.Any);
    }

    private static async Task FeaturesAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        var common = await PreferencesOfAsync(c, actor.Principal, Guid.Empty, ctx.RequestAborted) ?? new();
        var own = await PreferencesOfAsync(c, actor.Principal, id, ctx.RequestAborted);
        var marks = new List<object>();
        await using (var cmd = new SqlCommand("""
            SELECT k.message_id, k.principal_id, k.kind, k.value FROM app.chat_mark k
            JOIN app.chat_message m ON m.id = k.message_id
            WHERE m.chat_id = @id AND m.schedule_state = N'sent' AND m.deleted_at IS NULL
              AND (k.kind <> N'star' OR k.principal_id = @p);
            """, c))
        {
            cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@p", actor.Principal);
            await using var r = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await r.ReadAsync(ctx.RequestAborted)) marks.Add(new { messageId = Ids.ToText(r.GetGuid(0)), mine = r.GetGuid(1) == actor.Principal, kind = r.GetString(2), value = r.GetString(3) });
        }
        await ctx.Response.WriteAsJsonAsync(new { common, settings = own, effective = own ?? common,
            receipts = await ReceiptsAsync(ctx, c, actor), lastMessageAt = actor.Chat.LastMessageAt,
            canWrite = actor.Writes, postingPolicy = actor.Chat.PostingPolicy, marks,
            typing = await TypingCountAsync(c, actor, ctx.RequestAborted) });
    }
    public sealed record MarkRequest(Guid MessageId, string Kind, string? Value);
    private static async Task MarkAsync(HttpContext ctx, Db db, Guid id, MarkRequest body)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        if (body.Kind is not ("reaction" or "star" or "pin") || body.Value?.Length > 32)
        { await Fail(ctx, 400, "Nieprawidłowe oznaczenie."); return; }
        if (body.Kind == "pin" && !actor.Moderates) { await Fail(ctx, 403, "Przypina prowadzący rozmowę."); return; }
        await using var tx = (SqlTransaction)await c.BeginTransactionAsync(ctx.RequestAborted);
        /* 0170 — a reaction is an answer; my star is only mine, and taking a reaction back stays possible. A message that is not there
           is answered as always: otherwise trying it out would tell that there is a rule. */
        if (body.Kind == "reaction" && body.Value is not null)
        {
            await using var there = new SqlCommand("SELECT COUNT(*) FROM app.chat_message WHERE id = @m AND chat_id = @id AND schedule_state = N'sent' AND deleted_at IS NULL;", c, tx);
            there.Parameters.AddWithValue("@m", body.MessageId); there.Parameters.AddWithValue("@id", id);
            if ((int)(await there.ExecuteScalarAsync(ctx.RequestAborted))! > 0 && await RuledAsync(ctx, db, c, tx, actor)) return;
        }
        await using var cmd = new SqlCommand("""
            IF EXISTS (SELECT 1 FROM app.chat_message WHERE id = @m AND chat_id = @id AND schedule_state = N'sent' AND deleted_at IS NULL)
            BEGIN
                DELETE FROM app.chat_mark WITH (UPDLOCK, HOLDLOCK) WHERE message_id = @m AND (principal_id = @p OR @kind = N'pin') AND kind = @kind;
                IF @value IS NOT NULL INSERT INTO app.chat_mark(message_id, principal_id, kind, value) VALUES (@m, @p, @kind, @value);
            END
            """, c, tx);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@m", body.MessageId);
        cmd.Parameters.AddWithValue("@p", actor.Principal); cmd.Parameters.AddWithValue("@kind", body.Kind);
        cmd.Parameters.AddWithValue("@value", (object?)body.Value ?? DBNull.Value);
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted); await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { saved = true });
    }
    private static async Task TypingAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        if (!actor.Writes) { ctx.Response.StatusCode = 403; return; }
        await using var cmd = new SqlCommand("""
            MERGE app.chat_presence WITH (HOLDLOCK) AS t USING (SELECT @id chat_id, @p principal_id) s
            ON t.chat_id = s.chat_id AND t.principal_id = s.principal_id
            WHEN MATCHED THEN UPDATE SET typing_until = DATEADD(second, 6, SYSDATETIMEOFFSET())
            WHEN NOT MATCHED THEN INSERT(chat_id, principal_id, typing_until) VALUES (@id, @p, DATEADD(second, 6, SYSDATETIMEOFFSET()));
            """, c);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@p", actor.Principal);
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted); await ctx.Response.WriteAsJsonAsync(new { saved = true });
    }
    private static string OwnerPredicate(Actor a) => a.Seat ? "author_access_id = @p" :
        /* 0095 — die eigene: die Rolle UND die Person, die durch sie sprach (nicht die eines anderen aus derselben Gruppe). */
        a.Roles.Count == 0 ? "1 = 0" : "author_role_id IN (" + string.Join(",", a.Roles.Select((_, i) => $"@r{i}")) + ")"
            + " AND (author_person_id IS NULL OR author_person_id IN (" + string.Join(",", a.Roles.Select((_, i) => $"@r{i}")) + "))";
    private static void OwnerParameters(SqlCommand cmd, Actor a)
    {
        cmd.Parameters.AddWithValue("@p", a.Principal);
        for (var i = 0; i < a.Roles.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", a.Roles[i]);
    }
    private static async Task ScheduledAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        await using var cmd = new SqlCommand($"""
            SELECT TOP 100 id, scheduled_at, schedule_state, epoch, body_sealed, author_role_id, author_access_id, created_at, author_person_id,
                   CASE WHEN wait_online_from IS NULL THEN 0 ELSE 1 END, silent FROM app.chat_message
            WHERE chat_id = @id AND schedule_state IN (N'pending', N'failed') AND {OwnerPredicate(actor)} ORDER BY scheduled_at;
            """, c);
        cmd.Parameters.AddWithValue("@id", id); OwnerParameters(cmd, actor);
        var rows = new List<object>();
        await using var r = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await r.ReadAsync(ctx.RequestAborted)) rows.Add(new { messageId = Ids.ToText(r.GetGuid(0)), sendAt = r.GetDateTimeOffset(1), state = r.GetString(2), epoch = r.GetInt32(3),
            bodySealed = r.IsDBNull(4) ? null : Base64Url.Encode((byte[])r[4]),
            authorRoleId = r.IsDBNull(5) ? null : Ids.ToText(r.GetGuid(5)), authorSeatId = r.IsDBNull(6) ? null : Ids.ToText(r.GetGuid(6)),
            createdAt = r.GetDateTimeOffset(7), deletedAt = (DateTimeOffset?)null,
            authorPersonId = r.IsDBNull(8) ? null : Ids.ToText(r.GetGuid(8)),
            whenOnline = r.GetInt32(9) == 1, silent = r.GetBoolean(10) });
        await ctx.Response.WriteAsJsonAsync(new { messages = rows });
    }
    public sealed record ScheduleRequest(DateTimeOffset SendAt);
    private static async Task RescheduleAsync(HttpContext ctx, Db db, Guid id, Guid messageId, ScheduleRequest body)
    {
        if (!await ValidSendAtAsync(ctx, body.SendAt)) return;
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        if (!actor.Writes) { ctx.Response.StatusCode = 403; return; }
        /* 0111 — ein Termin ersetzt das Warten auf „online". */
        await using var cmd = new SqlCommand($"UPDATE app.chat_message SET scheduled_at = @due, wait_online_from = NULL WHERE id = @m AND chat_id = @id AND schedule_state = N'pending' AND {OwnerPredicate(actor)};", c);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@m", messageId); cmd.Parameters.AddWithValue("@due", body.SendAt); OwnerParameters(cmd, actor);
        if (await cmd.ExecuteNonQueryAsync(ctx.RequestAborted) == 0) { ctx.Response.StatusCode = 409; return; }
        await ctx.Response.WriteAsJsonAsync(new { saved = true });
    }
    /// <summary>0111 — „Wyślij teraz": die wartende geht sofort hinaus (dieselbe Zustellung wie zur Zeit, mit allen Prüfungen).</summary>
    private static async Task SendNowAsync(HttpContext ctx, Db db, ChatDelivery delivery, Guid id, Guid messageId)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        if (!actor.Writes) { ctx.Response.StatusCode = 403; return; }
        await using (var cmd = new SqlCommand($"UPDATE app.chat_message SET scheduled_at = SYSDATETIMEOFFSET(), wait_online_from = NULL WHERE id = @m AND chat_id = @id AND schedule_state = N'pending' AND {OwnerPredicate(actor)};", c))
        {
            cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@m", messageId); OwnerParameters(cmd, actor);
            if (await cmd.ExecuteNonQueryAsync(ctx.RequestAborted) == 0) { ctx.Response.StatusCode = 409; return; }
        }
        /* Gleich zustellen, nicht erst beim nächsten Takt — wer „teraz" drückt, will sie im Verlauf sehen. */
        await delivery.DeliverAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { sent = true });
    }
    private static async Task CancelScheduledAsync(HttpContext ctx, Db db, Guid id, Guid messageId)
    {
        await using var c = await db.OpenAsync(ctx.RequestAborted);
        var actor = await ActorAsync(ctx, db, c, id); if (actor is null) return;
        await using var cmd = new SqlCommand($"UPDATE app.chat_message SET schedule_state = N'cancelled', body_sealed = NULL WHERE id = @m AND chat_id = @id AND schedule_state IN (N'pending', N'failed') AND {OwnerPredicate(actor)};", c);
        cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@m", messageId); OwnerParameters(cmd, actor);
        var changed = await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        if (changed == 0) { ctx.Response.StatusCode = 404; return; }
        await ctx.Response.WriteAsJsonAsync(new { cancelled = true });
    }
}
