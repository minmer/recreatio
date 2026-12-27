using System.Collections.Concurrent;
using Kernel;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-27 (0161, documentation/LITURGY.md, „Together") — PRAY AND SING TOGETHER: one more kind of session, <c>together</c>.
///
/// <code>
///   what it holds   `text` (the finished text, in sealed pieces, once), `door` (the key, sealed under the long part of the short code) and
///                   `place` (where everybody is, sealed). Nothing open, and of each kind only the newest: a place replaces the place before.
///   who may start   whoever writes in the area — and only with texts that may be shown: every edition named needs its row in library_live,
///                   set by somebody who writes in ITS collection. The highest number of devices is the smallest of theirs.
///   who follows     by link or code, without an account, at most `max_devices` at one time. A follower sends nothing.
///   the end         closing it, or the end of its link, deletes the whole session with its text.
///   the line        the hub carries the place; a device without a WebSocket asks every `every` ms (5 s, slower when many do).
/// </code>
///
/// The service cannot read what is in the sealed pieces: that a text of another edition is not smuggled in under an allowed one is a matter of
/// the browser, like everything that is sealed.
/// </summary>
public static partial class Cogita
{
    public const string Together = "together";
    private static readonly HashSet<string> TogetherKinds = new(StringComparer.Ordinal) { "text", "door", "place" };
    private const int MaxTogetherTexts = 300;
    /// <summary>Open ones per host role: nobody leads ten groups at a time.</summary>
    private const int MaxOpenTogether = 5;
    public const int MostDevices = 500;

    /// <summary>A device with a WebSocket shows itself every minute; so long it still counts as here.</summary>
    internal static readonly TimeSpan TogetherPresentFor = TimeSpan.FromSeconds(150);

    /// <summary>How long a device without a WebSocket waits before it asks again: 5 s, and with many so long that all together ask at most ten times a second.</summary>
    public static int TogetherEvery(int devices) => Math.Clamp(devices * 100, 5_000, 30_000);

    private static void MapTogether(WebApplication app)
    {
        app.MapGet("/workspace/library/{id:guid}/live", LiveGrantsAsync);
        app.MapPut("/workspace/library/{id:guid}/entry/{entryId:guid}/live", LiveGrantAsync);
    }

    public sealed record LiveGrantRequest(int? Devices);

    /// <summary>Allow an edition to be shown live to invited people (or take it back: <c>devices: null</c>) — only who writes in its collection.</summary>
    private static async Task LiveGrantAsync(HttpContext ctx, Db db, Guid id, Guid entryId, LiveGrantRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (body.Devices is { } n && (n < 1 || n > MostDevices)) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Od 1 do {MostDevices} urządzeń."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var area = await LibraryAreaAsync(connection, id, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, new Caller(who.Value.AccountId, mine), area.Value, Capability.Write, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return;
        }
        await using var cmd = new SqlCommand("""
            IF NOT EXISTS (SELECT 1 FROM app.library_entry WHERE id = @entry AND library_id = @library AND kind = N'lit_edition' AND deleted_at IS NULL) SELECT 0;
            ELSE IF @devices IS NULL BEGIN DELETE FROM app.library_live WHERE entry_id = @entry; SELECT 1; END
            ELSE BEGIN
                UPDATE app.library_live WITH (UPDLOCK, HOLDLOCK) SET devices = @devices, granted_at = SYSDATETIMEOFFSET() WHERE entry_id = @entry;
                IF @@ROWCOUNT = 0 INSERT INTO app.library_live (entry_id, devices, granted_at) VALUES (@entry, @devices, SYSDATETIMEOFFSET());
                SELECT 1;
            END
            """, connection);
        cmd.Parameters.AddWithValue("@entry", entryId);
        cmd.Parameters.AddWithValue("@library", id);
        cmd.Parameters.Add("@devices", System.Data.SqlDbType.Int).Value = (object?)body.Devices ?? DBNull.Value;
        if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is not 1) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wydania nie ma."); return; }
        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entryId), devices = body.Devices });
    }

    /// <summary>Which editions of a collection may be shown live.</summary>
    private static async Task LiveGrantsAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var area = await LibraryAreaAsync(connection, id, ctx.RequestAborted);
        if (area is null || !await Area.MayAsync(connection, new Caller(who.Value.AccountId, mine), area.Value, Capability.Read, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return;
        }
        var live = new List<object>();
        await using var cmd = new SqlCommand("SELECT v.entry_id, v.devices FROM app.library_live v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = @library AND e.deleted_at IS NULL;", connection);
        cmd.Parameters.AddWithValue("@library", id);
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted)) live.Add(new { entryId = Ids.ToText(reader.GetGuid(0)), devices = reader.GetInt32(1) });
        await ctx.Response.WriteAsJsonAsync(new { live });
    }

    /// <summary>What <see cref="TogetherGateAsync"/> says: refused with these words, or how many devices may follow (null: only own texts — the usual number).</summary>
    internal sealed record TogetherGate(int Status, string? Message, int? Devices);

    /// <summary>
    /// MAY THESE TEXTS BE SENT? Every entry named: an edition needs its row in library_live (and to be readable by the caller); another entry
    /// (a text the caller wrote) must lie in an area where the caller writes. Without a single entry nothing is sent.
    /// </summary>
    internal static async Task<TogetherGate> TogetherGateAsync(SqlConnection connection, Caller caller, IReadOnlyList<string>? texts, CancellationToken ct)
    {
        var ids = (texts ?? []).Select(x => Guid.TryParse(x, out var g) ? g : Guid.Empty).Distinct().ToList();
        if (ids.Count is 0 or > MaxTogetherTexts || ids.Contains(Guid.Empty)) return new(StatusCodes.Status400BadRequest, "Nie wiadomo, z których wydań są te teksty.", null);
        var found = new List<(Guid Area, string Kind, int? Devices)>();
        await using (var cmd = new SqlCommand($"""
            SELECT l.area_id, e.kind, v.devices
            FROM app.library_entry e JOIN app.library l ON l.id = e.library_id LEFT JOIN app.library_live v ON v.entry_id = e.id
            WHERE e.deleted_at IS NULL AND e.id IN ({string.Join(", ", ids.Select((_, i) => $"@e{i}"))});
            """, connection))
        {
            for (var i = 0; i < ids.Count; i++) cmd.Parameters.AddWithValue($"@e{i}", ids[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add((reader.GetGuid(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetInt32(2)));
        }
        if (found.Count != ids.Count) return new(StatusCodes.Status403Forbidden, "Tego wydania nie wolno pokazywać na żywo.", null);
        foreach (var area in found.GroupBy(f => (f.Area, Edition: f.Kind.StartsWith("lit_", StringComparison.Ordinal))))
        {
            if (!await Area.MayAsync(connection, caller, area.Key.Area, area.Key.Edition ? Capability.Read : Capability.Write, ct))
                return new(StatusCodes.Status403Forbidden, "Tego wydania nie wolno pokazywać na żywo.", null);
            /* A liturgical text is named by its edition; naming the text itself does not get around it. */
            if (area.Key.Edition && area.Any(f => f.Kind != "lit_edition" || f.Devices is null))
                return new(StatusCodes.Status403Forbidden, "Tego wydania nie wolno pokazywać na żywo.", null);
        }
        return new(StatusCodes.Status200OK, null, found.Min(f => f.Devices));
    }

    private static async Task<int> OpenTogetherAsync(SqlConnection connection, Guid host, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT COUNT(*) FROM app.cogita_session WHERE kind = N'together' AND host_role_id = @host AND state <> N'closed' AND (join_until IS NULL OR join_until > SYSDATETIMEOFFSET());", connection);
        cmd.Parameters.AddWithValue("@host", host);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>How many devices may follow this session at one time — kept with the session, read once in a while (it never changes).</summary>
    private static readonly ConcurrentDictionary<Guid, int> TogetherMost = new();
    private static async Task<int> TogetherMostAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        if (TogetherMost.TryGetValue(id, out var had)) return had;
        await using var cmd = new SqlCommand("SELECT max_devices FROM app.cogita_session WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        var most = await cmd.ExecuteScalarAsync(ct) is int n ? n : 30;
        if (TogetherMost.Count > 2_000) TogetherMost.Clear();
        return TogetherMost[id] = most;
    }

    /// <summary>
    /// MAY THIS DEVICE FOLLOW (or go on following)? Whoever came by link names itself (a random number of the device); a new one only while there
    /// is room. <c>null</c>: yes. Members of the area and the host always may.
    /// </summary>
    internal static async Task<(int Status, string Message)?> TogetherRoomAsync(SqlConnection connection, Presence presence, string? participant, CancellationToken ct)
    {
        if (presence.Session.Kind != Together || !presence.ByJoin) return null;
        if (participant is null) return (StatusCodes.Status400BadRequest, "Urządzenie musi się nazwać.");
        return LiveRoom.Admit(presence.Session.Id, participant, await TogetherMostAsync(connection, presence.Session.Id, ct), TogetherPresentFor)
            ? null : (StatusCodes.Status429TooManyRequests, "Jest już tyle urządzeń, ile wolno.");
    }

    /// <summary>What may be written: only by the host, only sealed, only what this kind knows.</summary>
    internal static string? TogetherRefuses(bool host, IEnumerable<(string Kind, bool Sealed, bool Plain)> events) =>
        !host ? "Tutaj pisze tylko prowadzący." : events.Any(e => !TogetherKinds.Contains(e.Kind) || !e.Sealed || e.Plain) ? "Nieczytelne zdarzenie." : null;

    /// <summary>Of each kind only the newest stays: a place replaces the place before, a new text the old one.</summary>
    internal static async Task KeepNewestAsync(SqlConnection connection, Guid id, IReadOnlyList<EventRow> rows, CancellationToken ct)
    {
        foreach (var kind in rows.GroupBy(r => r.Kind))
        {
            await using var cmd = new SqlCommand("DELETE FROM app.cogita_session_event WHERE session_id = @id AND kind = @kind AND seq < @first;", connection);
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@kind", kind.Key);
            cmd.Parameters.AddWithValue("@first", kind.Min(r => r.Seq));
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>The end: everybody hears that it is over, then the session goes with its text.</summary>
    internal static async Task EndTogetherAsync(SqlConnection connection, IHubContext<CogitaHub> hub, SessionRow s, CancellationToken ct)
    {
        var over = s with { State = "closed", ClosedAt = DateTimeOffset.UtcNow };
        try { await hub.Clients.Group(CogitaHub.All(s.Id)).SendAsync("state", Told(over, false), ct); } catch (Exception) { /* nobody there */ }
        await DropLinkConnectionsAsync(hub, s.Id, ct);
        LiveRoom.Close(s.Id);
        TogetherMost.TryRemove(s.Id, out _);
        await DropSessionAsync(connection, s.Id, ct);
    }

    /// <summary>THE CLOCK (every minute): what has passed its time goes, with its text — also when nobody pressed „End".</summary>
    internal static async Task<int> SweepTogetherAsync(SqlConnection connection, IHubContext<CogitaHub> hub, CancellationToken ct)
    {
        var over = new List<SessionRow>();
        await using (var cmd = new SqlCommand($"SELECT {SessionColumns} FROM app.cogita_session WHERE kind = N'together' AND (state IN (N'closed', N'finished') OR join_until < SYSDATETIMEOFFSET() OR created_at < DATEADD(hour, -5, SYSDATETIMEOFFSET()));", connection))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
            while (await reader.ReadAsync(ct)) over.Add(ReadSession(reader));
        foreach (var s in over) await EndTogetherAsync(connection, hub, s, ct);
        return over.Count;
    }
}
