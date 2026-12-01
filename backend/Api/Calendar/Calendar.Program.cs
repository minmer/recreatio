using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// PROGRAM (0070) — Termine in Terminen, und woher ein Termin kommt.
///
/// <para>
/// Ein Teil ist ein gewöhnlicher Termin mit <c>parent_item_id</c>: er hat seine
/// eigene Zeit, seinen Ort, seine Notiz und — wichtig — seine eigene
/// Sichtbarkeit. Der Aushang eines Programms zeigt deshalb nur die Teile, die
/// der Leser sehen darf; ein verborgener Teil nimmt seine Unterpunkte mit.
/// </para>
///
/// <para>
/// <b>Woher</b> (<c>chat_id</c>, <c>topic_id</c>): ein Termin, der aus einer
/// Rozmowa entstand. Nennen darf die Rozmowa nur, wer sie lesen kann — sonst
/// liesse sich herausfinden, ob es eine Kennung gibt.
/// </para>
/// </summary>
public static partial class Calendar
{
    /// <summary>So tief dürfen Teile ineinander stecken — tiefer ist kein Programm mehr, sondern ein Irrtum.</summary>
    public const int MaxProgramDepth = 8;

    /// <summary>Was ein Eintrag über sein Ganzes und seine Herkunft sagt — geprüft.</summary>
    internal readonly record struct ProgramLink(bool KeepParent, Guid? Parent, int? Position, bool KeepChat, Guid? Chat, Guid? Topic);

    internal static void BindProgramLink(SqlCommand cmd, ProgramLink link)
    {
        cmd.Parameters.AddWithValue("@keepParent", link.KeepParent ? 1 : 0);
        cmd.Parameters.AddWithValue("@parent", (object?)link.Parent ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@position", (object?)link.Position ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@keepChat", link.KeepChat ? 1 : 0);
        cmd.Parameters.AddWithValue("@chat", (object?)link.Chat ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@topic", (object?)link.Topic ?? DBNull.Value);
    }

    /// <summary>
    /// Darf dieses Konto die Rozmowa (und ihr Thema) an etwas hängen? Nur wer
    /// sie lesen kann; und das Thema muss in DIESER Rozmowa liegen.
    /// </summary>
    internal static async Task<bool> ChatLinkAllowedAsync(
        SqlConnection connection, Guid accountId, Guid chatId, Guid? topicId, CancellationToken ct)
    {
        Guid areaId;
        await using (var cmd = new SqlCommand("SELECT area_id FROM app.chat WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", chatId);
            if (await cmd.ExecuteScalarAsync(ct) is not Guid found) return false;
            areaId = found;
        }

        if (!await Area.MayAsync(connection, accountId, areaId, Capability.Read, ct)) return false;
        if (topicId is null) return true;

        await using var topic = new SqlCommand("SELECT 1 FROM app.topic WHERE id = @id AND chat_id = @chat;", connection);
        topic.Parameters.AddWithValue("@id", topicId.Value);
        topic.Parameters.AddWithValue("@chat", chatId);
        return await topic.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// Prüft, was ein Antrag über das Ganze und die Herkunft sagt. <c>null</c>:
    /// abgelehnt, die Antwort ist geschrieben. <paramref name="itemId"/> ist der
    /// Eintrag selbst (beim Ändern) — er darf nicht unter sich selbst landen.
    /// </summary>
    internal static async Task<ProgramLink?> ProgramLinkAsync(
        HttpContext ctx, SqlConnection connection, Caller caller, Guid? itemId, ItemRequest body)
    {
        var keepParent = body.ParentItemId is null;
        Guid? parent = null;

        if (!keepParent && body.ParentItemId!.Trim().Length > 0)
        {
            var wanted = await ParentAllowedAsync(ctx, connection, caller, itemId, body.ParentItemId);
            if (wanted is null) return null;
            parent = wanted;
        }

        var keepChat = body.ChatId is null;
        Guid? chat = null, topic = null;

        if (!keepChat && body.ChatId!.Trim().Length > 0)
        {
            if (!Guid.TryParse(body.ChatId, out var c)
                || (!string.IsNullOrWhiteSpace(body.TopicId) && !Guid.TryParse(body.TopicId, out _)))
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator rozmowy albo tematu.");
                return null;
            }

            Guid? t = string.IsNullOrWhiteSpace(body.TopicId) ? null : Guid.Parse(body.TopicId);
            /* Eine Rozmowa hängt an einem Konto — ein Link allein kennt keine. */
            if (caller.AccountId is null || !await ChatLinkAllowedAsync(connection, caller.AccountId.Value, c, t, ctx.RequestAborted))
            {
                await Fail(ctx, StatusCodes.Status404NotFound, "Tej rozmowy albo tematu nie widzisz.");
                return null;
            }

            chat = c;
            topic = t;
        }

        int? position = body.Position is null ? null : Math.Clamp(body.Position.Value, 0, 100_000);
        return new ProgramLink(keepParent, parent, position, keepChat, chat, topic);
    }

    /// <summary>
    /// Darf dieser Termin unter jenen? Das Ganze muss es geben und darin
    /// geschrieben werden dürfen; der Weg nach oben darf weder sich selbst
    /// treffen (ein Kreis) noch zu lang werden. <c>null</c>: abgelehnt, die
    /// Antwort ist geschrieben.
    /// </summary>
    private static async Task<Guid?> ParentAllowedAsync(HttpContext ctx, SqlConnection connection, Caller caller, Guid? itemId, string? text)
    {
        if (!Guid.TryParse(text, out var wanted))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator terminu nadrzędnego.");
            return null;
        }

        var area = await AreaOfItemAsync(connection, wanted, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, caller, area.Value, Capability.Write, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Terminu nadrzędnego nie ma — albo nie możesz w nim pisać.");
            return null;
        }

        Guid? current = wanted;
        for (var depth = 0; current is not null; depth++)
        {
            if (current == itemId)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Termin nie może być częścią samego siebie ani swojej części.");
                return null;
            }

            if (depth >= MaxProgramDepth)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, $"Program może mieć najwyżej {MaxProgramDepth} poziomów.");
                return null;
            }

            await using var up = new SqlCommand("SELECT parent_item_id FROM app.calendar_item WHERE id = @id;", connection);
            up.Parameters.AddWithValue("@id", current.Value);
            current = await up.ExecuteScalarAsync(ctx.RequestAborted) as Guid?;
        }

        return wanted;
    }

    public sealed record ProgramMoveRequest(string? ParentItemId, int? Position);

    /// <summary>
    /// 0074 — EINEN BESTEHENDEN TERMIN EINHÄNGEN (oder lösen): nur sein Ganzes
    /// und seine Stelle ändern sich, nichts an seinen Feldern — deshalb geht
    /// das auch vom Ganzen aus („Podłącz istniejący termin"), ohne den Teil zu
    /// öffnen. Auch eine Messe kann so ein Punkt eines Programms sein.
    /// <c>parentItemId</c> leer: der Termin steht wieder für sich.
    /// </summary>
    private static async Task MoveInProgramAsync(HttpContext ctx, Db db, Guid id, ProgramMoveRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var caller = await Callers.OfAsync(ctx, db, connection);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var area = await AreaOfItemAsync(connection, id, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, caller, area.Value, Capability.Write, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego terminu nie ma — albo nie możesz go zmieniać.");
            return;
        }

        Guid? parent = null;
        if (!string.IsNullOrWhiteSpace(body.ParentItemId))
        {
            parent = await ParentAllowedAsync(ctx, connection, caller, id, body.ParentItemId);
            if (parent is null) return;
        }

        int? position = parent is null || body.Position is null ? null : Math.Clamp(body.Position.Value, 0, 100_000);
        await using (var cmd = new SqlCommand("UPDATE app.calendar_item SET parent_item_id = @parent, position = @position WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@parent", (object?)parent ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@position", (object?)position ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            itemId = Ids.ToText(id),
            parentItemId = parent is null ? null : Ids.ToText(parent.Value),
            position
        });
    }

    /// <summary>
    /// DER AUSHANG EINES PROGRAMMS — ein Termin mit allem, was darunter hängt,
    /// so weit der Leser es sehen darf. Ohne Konto: was unter einem
    /// offengelegten Bereich liegt (der Baustein „program" auf einer Seite,
    /// das Widget auf einer fremden Seite).
    /// </summary>
    private static async Task ProgramAsync(HttpContext ctx, Db db, Guid id, string? links)
    {
        var who = await Auth.WhoAsync(ctx, db);

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var linkRoles = await HeldLinks.RolesAsync(connection, links, ctx.RequestAborted);
        var readable = (await ReadableAreasAsync(connection, who?.AccountId, ctx.RequestAborted, null, linkRoles)).ToHashSet();

        var rows = new List<(Guid Id, Guid? Parent, int? Position, string Kind, DateTimeOffset Starts, DateTimeOffset Ends,
            bool AllDay, string? TitlePublic, Guid Visibility, string Status, string Repeat, int Depth, Guid? Scheme, string? Origin)>();

        /* 0132 — Schema, Herkunft, Werte und Einträge je Punkt: erst nach der Migration. */
        var schemesReady = await Schema.RecordsAsync(connection, ctx.RequestAborted);
        Guid calendarId = Guid.Empty;
        string zone = Zones.Home, calendarTitle = "";

        await using (var cmd = new SqlCommand($"""
            WITH tree AS (
                SELECT id, parent_item_id, 0 AS depth FROM app.calendar_item WHERE id = @id
                UNION ALL
                SELECT c.id, c.parent_item_id, t.depth + 1
                FROM app.calendar_item c JOIN tree t ON c.parent_item_id = t.id
                WHERE t.depth < {MaxProgramDepth})
            SELECT i.id, i.parent_item_id, i.position, i.kind, i.starts_at, i.ends_at, i.all_day,
                   i.title_public, i.visibility_area_id, i.status, i.repeat_kind, t.depth,
                   cal.id, cal.time_zone, cal.title,
                   {(schemesReady ? "i.scheme_id, i.plan_origin" : "CAST(NULL AS uniqueidentifier), CAST(NULL AS nvarchar(200))")}
            FROM tree t
            JOIN app.calendar_item i ON i.id = t.id
            JOIN app.calendar cal ON cal.id = i.calendar_id
            /* 0130 — ein gesperrter Punkt fehlt im Programm (der ganze Termin, wenn er selbst gesperrt ist). */
            WHERE NOT {Takedowns.Exists("item", "i.id")}
            ORDER BY t.depth, COALESCE(i.position, 2147483647), i.starts_at;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                rows.Add((reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetGuid(1), reader.IsDBNull(2) ? null : reader.GetInt32(2),
                    reader.GetString(3), reader.GetDateTimeOffset(4), reader.GetDateTimeOffset(5), reader.GetBoolean(6),
                    reader.IsDBNull(7) ? null : reader.GetString(7), reader.GetGuid(8), reader.GetString(9), reader.GetString(10),
                    reader.GetInt32(11),
                    reader.IsDBNull(15) ? null : reader.GetGuid(15),
                    reader.IsDBNull(16) ? null : reader.GetString(16)));

                if (reader.GetInt32(11) == 0)
                {
                    calendarId = reader.GetGuid(12);
                    zone = reader.GetString(13);
                    calendarTitle = reader.GetString(14);
                }
            }
        }

        /* Was der Leser nicht sehen darf, fällt — mit allem, was darunter hängt. */
        var shown = new HashSet<Guid>();
        foreach (var row in rows)
        {
            if (!readable.Contains(row.Visibility)) continue;
            if (row.Depth > 0 && (row.Parent is null || !shown.Contains(row.Parent.Value))) continue;
            shown.Add(row.Id);
        }

        if (rows.Count == 0 || !shown.Contains(id))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego terminu nie ma.");
            return;
        }

        var visible = rows.Where(r => shown.Contains(r.Id)).ToList();
        var fields = await FieldsAsync(connection, visible.Select(r => r.Id).ToList(), ctx.RequestAborted);
        var visibleIds = visible.Select(r => r.Id).ToList();
        var values = await ValuesAsync(connection, visibleIds, null, null, ctx.RequestAborted);
        var counts = visible.Count == 0 ? [] : await RecordCountsAsync(connection, visibleIds,
            visible.Min(r => r.Starts), visible.Max(r => r.Starts), ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new
        {
            itemId = Ids.ToText(id),
            calendarId = Ids.ToText(calendarId),
            calendarTitle,
            timeZone = zone,
            items = visible.Select(r => new
            {
                itemId = Ids.ToText(r.Id),
                parentItemId = r.Depth == 0 || r.Parent is null ? null : Ids.ToText(r.Parent.Value),
                position = r.Position,
                depth = r.Depth,
                kind = r.Kind,
                startsAt = r.Starts,
                endsAt = r.Ends,
                allDay = r.AllDay,
                status = r.Status,
                repeatKind = r.Repeat,
                titlePublic = r.TitlePublic,
                visibilityAreaId = Ids.ToText(r.Visibility),
                fields = fields.TryGetValue(r.Id, out var list)
                    ? list.Select(f => new { field = f.Field, areaId = Ids.ToText(f.AreaId), epoch = f.Epoch, @sealed = Base64Url.Encode(f.Blob) })
                    : [],

                /* 0132 — das Schema, woher aus einem Plan, die Werte (am Termin und an seinem ersten Vorkommen), die Einträge dort. */
                schemeId = r.Scheme is null ? null : Ids.ToText(r.Scheme.Value),
                planOrigin = r.Origin,
                values = ValuesAt(values, r.Id, r.Starts),
                records = CountsAt(counts, r.Id, r.Starts)
            })
        });
    }
}
