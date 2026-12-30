using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// PEOPLE-AND-GROUPS.md §10.1 BB3 — WO EIN EINTRAG VORKOMMT, für das Personenfenster (Phase 1, Teil 2):
/// <c>GET /workspace/where/seat/{id}</c> und <c>GET /workspace/where/role/{id}</c>.
///
/// <para>
/// <b>Es verrät nichts Neues.</b> Jede Zeile der Antwort könnte der Rufer schon heute selbst zusammensetzen, Bereich für
/// Bereich, aus den Listen, die er sieht:
/// </para>
/// <list type="bullet">
/// <item><b>R1</b> — nur ein Konto (Keks), nie ein Platz-Token; ein Rufer nur mit Links bekommt hier nichts.</item>
/// <item><b>R2</b> — kein Weitergehen: eine Rolle trifft nur Zeilen, deren Subjekt (<c>certificate</c>), Verfasser
///   (<c>chat_message</c>), Halter (<c>learn_batch</c>, <c>claim</c>) oder Einsender (<c>registration.role_id</c>) sie selbst ist; ein
///   Platz nur Zeilen mit seiner <c>access_id</c>. Nie über <c>role_edge</c> oder <c>access_holder</c>: wer hinter
///   einer Gruppenrolle steht und wer einen Platz hält, bleibt verborgen.</item>
/// <item><b>R3</b> — jede Zeile besteht dieselbe Prüfung wie ihre Liste: Bereich lesen (Mitglieder, Plätze, Cogita, Buchungen),
///   die Kanzlei des Formulars (<see cref="Form.MayOfficeOfAsync"/>), die Leser der Rozmowa (<see cref="Chat.ReadsAsync"/>).</item>
/// <item><b>R4</b> — dieselben Filter: lebende Zertifikate, gesendete Nachrichten, sichtbare Einsendungen,
///   <c>key_for_area IS NOT NULL</c>.</item>
/// <item><b>R5</b> — keine Zahl verborgener Orte. Nur „hier ist etwas" (<c>locked</c>, eine Zeile je Art, ohne Zahl),
///   und nur, wenn der Rufer den Eintrag selbst schon sieht: eine Einsendung in einem Formular, dessen Bereich er liest,
///   dessen Kanzlei er aber nicht führt; Fortschritt in Cogita, den ein anderer Bereich hält.</item>
/// <item><b>R6</b> — eine unbekannte Kennung und eine, von der nichts sichtbar ist, bekommen dieselbe Antwort.</item>
/// <item><b>R7</b> — eine Kennung je Aufruf (keine Liste): eine Liste verriete dem Dienst, welche Einträge jemand
///   in seinen versiegelten Notizen verbindet.</item>
/// </list>
/// </summary>
public static class Where
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/where/seat/{id:guid}", SeatAsync);
        app.MapGet("/workspace/where/role/{id:guid}", RoleAsync);
    }

    /// <summary>Eine Zeile der Antwort. Felder, die eine Art nicht hat, sind <c>null</c>.</summary>
    public sealed record Item(
        string Thing, string? Id, string? AreaId, string? ModuleId = null, string? Kind = null, string? Capability = null,
        string? Origin = null, DateTimeOffset? At = null, bool Revoked = false, bool Locked = false,
        string? Name = null, DateTimeOffset? Until = null);

    private sealed record Row(string Thing, Guid? Id, Guid? AreaId, Guid? ModuleId = null, string? Kind = null,
        string? Capability = null, string? Origin = null, DateTimeOffset? At = null, bool Revoked = false,
        string? Name = null, DateTimeOffset? Until = null);

    private static Item ItemOf(Row r) => new(r.Thing, r.Id is { } id ? Ids.ToText(id) : null,
        r.AreaId is { } a ? Ids.ToText(a) : null, r.ModuleId is { } m ? Ids.ToText(m) : null,
        r.Kind, r.Capability, r.Origin, r.At, r.Revoked, Name: r.Name, Until: r.Until);

    private static Item Hidden(string thing) => new(thing, null, null, Locked: true);

    /* -- Wer fragt, und was er sieht -------------------------------------------------------------------------- */

    /// <summary>Die Prüfungen des Rufers, je Bereich und je Formular nur einmal gefragt.</summary>
    private sealed class Viewer(SqlConnection connection, Guid accountId, List<Workspace.RoleRow> mine, CancellationToken ct)
    {
        private readonly Dictionary<Guid, bool> reads = [];
        private readonly Dictionary<Guid, bool> chats = [];
        private readonly Dictionary<Guid, bool> offices = [];
        private readonly List<Guid> ids = mine.Select(r => r.Id).ToList();

        public Guid AccountId => accountId;

        public async Task<bool> ReadsAsync(Guid area)
        {
            if (!reads.TryGetValue(area, out var may))
                reads[area] = may = await Area.MayAsync(connection, new Caller(accountId, mine), area, Capability.Read, ct);
            return may;
        }

        public async Task<bool> ReadsChatAsync(Guid area)
        {
            if (!chats.TryGetValue(area, out var may)) chats[area] = may = await Chat.ReadsAsync(connection, ids, area, ct);
            return may;
        }

        public async Task<bool> OfficeAsync(Guid module)
        {
            if (!offices.TryGetValue(module, out var may)) offices[module] = may = await Form.MayOfficeOfAsync(connection, accountId, module, ct);
            return may;
        }
    }

    private static async Task<(SqlConnection Connection, Viewer Viewer)?> OpenAsync(HttpContext ctx, Db db)
    {
        /* R1 — nur ein Konto. Ein Platz-Token kommt über /seat/…, nie hierher. */
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return null; }

        var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        return (connection, new Viewer(connection, who.Value.AccountId, mine, ctx.RequestAborted));
    }

    private static Task AnswerAsync(HttpContext ctx, IEnumerable<Item> items) =>
        ctx.Response.WriteAsJsonAsync(new { items = items.ToList() });

    /// <summary>Does this account see this link or this person at all? The same answer as the window would give.</summary>
    internal static async Task<bool> SeesAsync(SqlConnection connection, Guid accountId, bool seat, Guid id, CancellationToken ct)
    {
        var viewer = new Viewer(connection, accountId, await Workspace.RolesOfAsync(connection, accountId, ct), ct);
        return (seat ? await OfSeatAsync(connection, viewer, id, ct) : await OfRoleAsync(connection, viewer, id, ct)).Count > 0;
    }

    /* -- Ein Platz -------------------------------------------------------------------------------------------- */

    /// <summary><c>GET /workspace/where/seat/{id}</c>.</summary>
    private static async Task SeatAsync(HttpContext ctx, Db db, Guid id)
    {
        var opened = await OpenAsync(ctx, db);
        if (opened is null) return;
        var (connection, viewer) = opened.Value;
        await using var _ = connection;
        await AnswerAsync(ctx, await OfSeatAsync(connection, viewer, id, ctx.RequestAborted));
    }

    private static async Task<List<Item>> OfSeatAsync(SqlConnection connection, Viewer viewer, Guid id, CancellationToken ct)
    {
        Row? seat = null;
        await using (var cmd = new SqlCommand(
            "SELECT area_id, origin, created_at, revoked_at FROM app.access WHERE id = @id;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                seat = new Row("seat", id, reader.GetGuid(0), Origin: reader.IsDBNull(1) ? null : reader.GetString(1),
                    At: reader.GetDateTimeOffset(2), Revoked: !reader.IsDBNull(3));
            }
        }
        if (seat is null) return [];

        var shown = new List<Row>();
        var locked = new HashSet<string>();
        var seesSeat = await viewer.ReadsAsync(seat.AreaId!.Value);
        if (seesSeat) shown.Add(seat);

        /* Einsendungen über diesen Platz — wie die Kanzlei sie zeigt (sichtbar, nicht zurückgezogen). */
        foreach (var entry in await EntriesAsync(connection, "access_id", id, ct))
        {
            if (await viewer.OfficeAsync(entry.ModuleId!.Value)) shown.Add(entry);
            else if (entry.AreaId is { } a && await viewer.ReadsAsync(a)) locked.Add("entry");
        }

        /* Rozmowy, in denen der Platz dabei ist (ChatRules.SeatOfChat) — und die der Rufer liest. */
        await using (var cmd = new SqlCommand($"""
            SELECT c.id, c.area_id, c.kind, c.last_message_at
            FROM app.chat c CROSS JOIN app.access s
            WHERE s.id = @id AND s.revoked_at IS NULL AND {ChatRules.SeatOfChat}
              AND NOT EXISTS (SELECT 1 FROM app.chat_hidden h WHERE h.chat_id = c.id AND h.account_id = @account);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@account", viewer.AccountId);
            foreach (var chat in await ChatRowsAsync(cmd, ct))
            {
                if (await viewer.ReadsChatAsync(chat.AreaId!.Value)) shown.Add(chat);
            }
        }

        await LearnAsync(connection, viewer, "holder_access_id", id, shown, locked, ct);
        await BookingsAsync(connection, viewer, "access_id", "noted_access_id", "link", id, shown, ct);

        /* R5 — „hier ist etwas" nur, wenn der Rufer den Platz oder etwas von ihm schon sieht. */
        return Answer(shown, shown.Count > 0 ? locked : []);
    }

    /* -- Eine Rolle (eine Person, oder die Rolle eines Links) ------------------------------------------------- */

    /// <summary><c>GET /workspace/where/role/{id}</c>.</summary>
    private static async Task RoleAsync(HttpContext ctx, Db db, Guid id)
    {
        var opened = await OpenAsync(ctx, db);
        if (opened is null) return;
        var (connection, viewer) = opened.Value;
        await using var _ = connection;
        await AnswerAsync(ctx, await OfRoleAsync(connection, viewer, id, ctx.RequestAborted));
    }

    private static async Task<List<Item>> OfRoleAsync(SqlConnection connection, Viewer viewer, Guid id, CancellationToken ct)
    {
        var shown = new List<Row>();
        var locked = new HashSet<string>();

        /* Wo sie selbst Mitglied ist (Subjekt eines lebenden Zertifikats) — wie „Osoby" des Bereichs (Area.Members.cs). */
        var members = new List<Row>();
        await using (var cmd = new SqlCommand("""
            SELECT id, scope_id, capability, issued_at FROM app.certificate
            WHERE scope_kind = N'area' AND subject_role_id = @id AND revoked_at IS NULL AND expires_at > @now;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                members.Add(new Row("member", reader.GetGuid(0), reader.GetGuid(1), Capability: reader.GetString(2), At: reader.GetDateTimeOffset(3)));
        }
        foreach (var member in members)
        {
            if (await viewer.ReadsAsync(member.AreaId!.Value)) shown.Add(member);
        }

        /* Einsendungen, die sie selbst gemacht hat (registration.role_id). */
        foreach (var entry in await EntriesAsync(connection, "role_id", id, ct))
        {
            if (await viewer.OfficeAsync(entry.ModuleId!.Value)) shown.Add(entry);
            else if (entry.AreaId is { } a && await viewer.ReadsAsync(a)) locked.Add("entry");
        }

        /* Rozmowy: an einem Bereich, in dem sie selbst Mitglied ist, oder in denen sie schrieb (gesendet). */
        await using (var cmd = new SqlCommand("""
            SELECT c.id, c.area_id, c.kind, c.last_message_at FROM app.chat c
            WHERE (EXISTS (SELECT 1 FROM app.certificate x
                           WHERE x.scope_kind = N'area' AND x.scope_id = c.area_id AND x.subject_role_id = @id
                             AND x.revoked_at IS NULL AND x.expires_at > @now AND x.capability IN (N'read', N'write', N'admin'))
                OR EXISTS (SELECT 1 FROM app.chat_message mm
                           WHERE mm.chat_id = c.id AND mm.schedule_state = N'sent'
                             AND (mm.author_role_id = @id OR mm.author_person_id = @id)))
              AND NOT EXISTS (SELECT 1 FROM app.chat_hidden h WHERE h.chat_id = c.id AND h.account_id = @account);
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.AddWithValue("@account", viewer.AccountId);
            foreach (var chat in await ChatRowsAsync(cmd, ct))
            {
                if (await viewer.ReadsChatAsync(chat.AreaId!.Value)) shown.Add(chat);
            }
        }

        await LearnAsync(connection, viewer, "holder_role_id", id, shown, locked, ct);
        await BookingsAsync(connection, viewer, "role_id", "noted_role_id", "account", id, shown, ct);

        return Answer(shown, shown.Count > 0 ? locked : []);
    }

    /* -- Gemeinsam -------------------------------------------------------------------------------------------- */

    private static List<Item> Answer(List<Row> shown, IEnumerable<string> locked) =>
        [.. shown.Select(ItemOf), .. locked.Order(StringComparer.Ordinal).Select(Hidden)];

    /// <summary>Sichtbare Einsendungen (wie die Kanzlei: nicht zurückgezogen, nicht verborgen) über <paramref name="column"/>.</summary>
    private static async Task<List<Row>> EntriesAsync(SqlConnection connection, string column, Guid id, CancellationToken ct)
    {
        var rows = new List<Row>();
        await using var cmd = new SqlCommand($"""
            SELECT r.id, r.part_id, m.area_id, r.submitted_at FROM app.registration r
            JOIN app.module m ON m.id = r.part_id
            WHERE r.{column} = @id AND r.withdrawn_at IS NULL AND r.is_hidden = 0;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new Row("entry", reader.GetGuid(0), reader.IsDBNull(2) ? null : reader.GetGuid(2), ModuleId: reader.GetGuid(1),
                At: reader.GetDateTimeOffset(3)));
        }
        return rows;
    }

    /// <summary>
    /// Bookings that are certainly theirs: taken with their account or their link, or noted by hand by the office (0169) — never found
    /// by a name. What still counts (asked for or confirmed), of the last year and ahead; only from groups the caller reads, like the
    /// list of the bookings itself. Mass intentions are no bookings and stay in the Mass book.
    /// </summary>
    private static async Task BookingsAsync(
        SqlConnection connection, Viewer viewer, string column, string noted, string tie, Guid id, List<Row> shown, CancellationToken ct)
    {
        var rows = new List<Row>();
        var notes = await Bookings.NotesReadyAsync(connection, ct);
        await using (var cmd = new SqlCommand($"""
            SELECT TOP (200) c.id, r.area_id, r.id, r.name, c.status, c.awaits, c.starts_at, c.ends_at, CASE WHEN c.{column} = @id THEN 1 ELSE 0 END
            FROM app.claim c JOIN app.resource r ON r.id = c.resource_id
            WHERE (c.{column} = @id{(notes ? $" OR (c.{noted} = @id AND c.access_id IS NULL AND c.role_id IS NULL)" : "")})
              AND c.status IN (N'pending', N'confirmed') AND c.ends_at > @since
            ORDER BY c.starts_at DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@since", DateTimeOffset.UtcNow.AddDays(-365));
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                rows.Add(new Row("booking", reader.GetGuid(0), reader.GetGuid(1), ModuleId: reader.GetGuid(2),
                    Kind: reader.GetString(4) == "confirmed" ? "confirmed" : reader.IsDBNull(5) ? "pending" : $"pending-{reader.GetString(5)}",
                    Origin: reader.GetInt32(8) == 1 ? tie : "hand", At: reader.GetDateTimeOffset(6), Name: reader.GetString(3), Until: reader.GetDateTimeOffset(7)));
            }
        }

        foreach (var row in rows)
        {
            if (await viewer.ReadsAsync(row.AreaId!.Value)) shown.Add(row);
        }
    }

    private static async Task<List<Row>> ChatRowsAsync(SqlCommand cmd, CancellationToken ct)
    {
        var rows = new List<Row>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new Row("chat", reader.GetGuid(0), reader.GetGuid(1), Kind: reader.GetString(2),
                At: reader.IsDBNull(3) ? null : reader.GetDateTimeOffset(3)));
        }
        return rows;
    }

    /// <summary>
    /// Cogita: Stapel des Halters, die ein Bereich lesen darf (<c>key_for_area</c>, wie <c>AreaBatchesCommand</c>) — je
    /// Bibliothek und Bereich eine Zeile mit dem letzten Mal. Hält ihn ein Bereich, den der Rufer nicht liest: „hier ist etwas".
    /// </summary>
    private static async Task LearnAsync(
        SqlConnection connection, Viewer viewer, string column, Guid id, List<Row> shown, HashSet<string> locked, CancellationToken ct)
    {
        var rows = new List<Row>();
        await using (var cmd = new SqlCommand($"""
            SELECT library_id, area_id, MAX(created_at) FROM app.learn_batch
            WHERE {column} = @id AND area_id IS NOT NULL AND key_for_area IS NOT NULL AND kind NOT IN (N'flags', N'counts')
            GROUP BY library_id, area_id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add(new Row("learn", reader.GetGuid(0), reader.GetGuid(1), At: reader.GetDateTimeOffset(2)));
        }

        foreach (var row in rows)
        {
            if (await viewer.ReadsAsync(row.AreaId!.Value)) shown.Add(row);
            else locked.Add("learn");
        }
    }
}
