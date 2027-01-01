using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0171 (documentation/recreatio/DECISIONS.md R36) — "I DID NOT DO THIS": AN ACCOUNT THAT SOMEBODY ELSE TOOK AWAY COMES BACK.
///
/// <para>
/// Taking an account away needs nothing but the link, and the link may be known to others. So it is not final at once: for <see cref="BackDays"/> days the
/// account comes back with one signed step and a new link of its own, which ends the one in force. The link alone keeps nobody out for good. From then on
/// two have said that the place is theirs, and whoever leads can help whoever has lost their link by it (Seat.Claimed.cs).
/// </para>
/// <list type="bullet">
/// <item><b>Meanwhile it is out.</b> The row has its <c>until</c>, and <c>seat_key_sealed</c> is empty as with everybody who left; every query asks for
/// these two. The key it had (sealed for the account alone) waits in a column of its own, <c>away_key_sealed</c>, which nothing but this file reads. It is
/// given to that account alone, and only so that its browser can put the key under the new link.</item>
/// <item><b>Nobody else goes.</b> Another connected account stays. Each sees the other, and can take it away again under the same rule. A link that whoever
/// leads handed over and that nobody has opened yet goes on waiting.</item>
/// <item><b>Not an account that leads the group</b> (<see cref="BarredAsync"/>), and not one that let the place go itself: neither has a key waiting, or
/// may use it.</item>
/// <item><b>The key of a place never changes</b>, only what it lies under (Seat.Links.cs). So the one that waits opens the place whatever happened to the
/// links meanwhile, and coming back tries it before anything is changed.</item>
/// </list>
/// </summary>
public static partial class Seat
{
    /// <summary>The act of an account that comes back.</summary>
    internal const string BackAct = "link-back";

    /// <summary>For so long an account that was taken away can come back.</summary>
    internal const int BackDays = 30;

    private const string NoWayBack = "Na to miejsce nie da się już wrócić: minęło 30 dni albo tego miejsca już nie ma.";
    private const string LeadersStayOut = "To konto prowadzi grupę, więc nie może w ten sposób wrócić na czyjeś miejsce.";

    /// <summary>SQL: the account of the row <paramref name="h"/> was taken away and can still come back. Needs <c>@now</c>.</summary>
    private static string MayReturn(string h) => $"{h}.until IS NOT NULL AND {h}.away_key_sealed IS NOT NULL AND {h}.back_until > @now";

    /// <summary>
    /// Did an account behind this role lead the group at that moment, through whatever role of theirs? Rows of rights are ended and not deleted, so a
    /// moment of before can be asked as well.
    /// </summary>
    internal static async Task<bool> LedAsync(SqlConnection connection, SqlTransaction? tx, Guid role, Guid area, DateTimeOffset at, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            WITH up (id, depth) AS (
                SELECT @role, 0
                UNION ALL
                SELECT e.from_role_id, u.depth + 1 FROM up u JOIN app.role_edge e ON e.to_role_id = u.id AND {RoleEdges.Live("e")} AND e.edge_kind = N'holds'
                 WHERE u.depth < {RoleGraph.MaxDepth}
            ), held (id, depth) AS (
                SELECT r.id, 0 FROM app.account a JOIN app.role r ON r.id = a.person_role_id
                 WHERE a.person_role_id IN (SELECT id FROM up) AND (r.revoked_at IS NULL OR r.revoked_at > @at)
                UNION ALL
                SELECT e.to_role_id, h.depth + 1 FROM held h
                  JOIN app.role_edge e ON e.from_role_id = h.id AND e.edge_kind = N'holds' AND e.created_at <= @at
                                      AND (e.revoked_at IS NULL OR e.revoked_at > @at) AND (e.expires_at IS NULL OR e.expires_at > @at)
                  JOIN app.role r ON r.id = e.to_role_id AND (r.revoked_at IS NULL OR r.revoked_at > @at)
                 WHERE h.depth < {RoleGraph.MaxDepth}
            )
            SELECT TOP 1 1 FROM app.certificate c
             WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.capability = N'admin' AND c.issued_at <= @at
               AND (c.revoked_at IS NULL OR c.revoked_at > @at) AND c.expires_at > @at AND c.subject_role_id IN (SELECT id FROM held)
            OPTION (MAXRECURSION {RoleGraph.MaxDepth + 1});
            """, connection, tx);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@area", area);
        cmd.Parameters.AddWithValue("@at", at);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// Whoever leads the group has no way back into the place of somebody else. Asked when the account is taken away and once more when it wants to come
    /// back. A right to lead that somebody gave this account only after it was connected (<paramref name="since"/>) does not count: the account is not
    /// asked before it gets one, so whoever leads could shut a person out by it.
    /// </summary>
    private static async Task<bool> BarredAsync(SqlConnection connection, SqlTransaction? tx, Guid role, Guid area, DateTimeOffset since, CancellationToken ct) =>
        await LedAsync(connection, tx, role, area, DateTimeOffset.UtcNow, ct) && await LedAsync(connection, tx, role, area, since, ct);

    /// <summary>Until when an account that is taken away now can come back. <c>null</c>: not at all.</summary>
    private static async Task<DateTimeOffset?> BackUntilAsync(SqlConnection connection, SqlTransaction tx, Guid seat, Guid role, CancellationToken ct)
    {
        (Guid Area, DateTimeOffset Since) row;
        await using (var cmd = new SqlCommand("""
            SELECT a.area_id, h.since FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
             WHERE h.access_id = @seat AND h.role_id = @role AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@seat", seat);
            cmd.Parameters.AddWithValue("@role", role);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;
            row = (reader.GetGuid(0), reader.GetDateTimeOffset(1));
        }
        return await BarredAsync(connection, tx, role, row.Area, row.Since, ct) ? null : DateTimeOffset.UtcNow.AddDays(BackDays);
    }

    /* -- Who can come back ------------------------------------------------------------------------------------------------------- */

    internal sealed record Returning(Guid Seat, Guid Role, Guid Area, string AreaName, string? Page, DateTimeOffset Until, byte[] Key, bool Barred);

    /// <summary>The places from which these roles were taken away and to which they can come back; <paramref name="seat"/>: only this one.</summary>
    private static async Task<List<Returning>> ReturningAsync(SqlConnection connection, IReadOnlyList<Guid> mine, Guid? seat, CancellationToken ct)
    {
        var found = new List<(Returning Row, DateTimeOffset Since)>();
        if (mine.Count == 0 || !Schema.PersonalLinksKnown) return [];
        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));
        await using (var cmd = new SqlCommand($"""
            SELECT h.access_id, h.role_id, a.area_id, g.name, {PageOf("a")}, h.back_until, h.away_key_sealed, h.since
              FROM app.access_holder h JOIN app.access a ON a.id = h.access_id JOIN app.area g ON g.id = a.area_id
             WHERE h.role_id IN ({names}) AND {MayReturn("h")} AND {Lives("a")} AND (@seat IS NULL OR a.id = @seat)
               AND NOT EXISTS (SELECT 1 FROM app.access_holder o WHERE o.access_id = h.access_id AND o.until IS NULL AND o.seat_key_sealed IS NOT NULL AND o.role_id IN ({names}))
             ORDER BY h.back_until;
            """, connection))
        {
            for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
            cmd.Parameters.Add("@seat", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)seat ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                found.Add((new Returning(reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetString(3), reader.IsDBNull(4) ? null : reader.GetString(4),
                    reader.GetDateTimeOffset(5), (byte[])reader[6], false), reader.GetDateTimeOffset(7)));
        }
        var rows = new List<Returning>();
        foreach (var (row, since) in found) rows.Add(row with { Barred = await BarredAsync(connection, null, row.Role, row.Area, since, ct) });
        return rows;
    }

    /// <summary>For the start page: places somebody took this account away from, and the day until which it can come back.</summary>
    internal static async Task<List<object>> TakenAwayDutiesAsync(SqlConnection connection, IReadOnlyList<Guid> mine, CancellationToken ct) =>
        [.. (await ReturningAsync(connection, mine, null, ct)).Where(r => !r.Barred).Select(r => (object)new { seatId = Ids.ToText(r.Seat), areaName = r.AreaName, until = r.Until })];

    /// <summary>What the browser of the account needs to come back: its own sealed key. Nothing else about the place: the account is out.</summary>
    private static async Task WayBackAsync(HttpContext ctx, Db db, Guid id)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ct);
        var mine = (await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct)).Select(r => r.Id).ToList();
        if ((await ReturningAsync(connection, mine, id, ct)).FirstOrDefault() is not { } way)
        {
            /* Another device of this account was quicker. */
            if (await HoldingRoleAsync(connection, who.Value.AccountId, id, ct, any: true) is not null) await ctx.Response.WriteAsJsonAsync(new { already = true }, ct);
            else await FailBackAsync(ctx, StatusCodes.Status404NotFound, NoWayBack, "back-over");
            return;
        }
        if (way.Barred) { await FailBackAsync(ctx, StatusCodes.Status403Forbidden, LeadersStayOut, "back-leads"); return; }
        await ctx.Response.WriteAsJsonAsync(new
        {
            seatId = Ids.ToText(way.Seat), roleId = Ids.ToText(way.Role), areaName = way.AreaName, under = way.Page, until = way.Until, seatKeySealed = Base64Url.Encode(way.Key)
        }, ct);
    }

    private static Task FailBackAsync(HttpContext ctx, int status, string error, string code)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error, code }, ctx.RequestAborted);
    }

    /* -- Coming back ---------------------------------------------------------------------------------------------------------------- */

    /// <param name="SeatKeySealed">The key of the place under the new link.</param>
    /// <param name="NameSealed">The name of the person, for whoever else opens the place: it was emptied when they were taken away.</param>
    public sealed record BackRequest(string? TokenSha256, string? SeatKeySealed, string? RoleId, string? LinkSealed, string? NameSealed = null);

    /// <summary>
    /// The account holds the place again, with a new link of its own; the one in force until then is dead, one that still waits is not. Signed. Asked twice, or from two devices at
    /// once: the first makes it, the others are told that it is done (<c>already</c>) and find the place in the account.
    /// </summary>
    private static async Task BackAsync(HttpContext ctx, Db db, Guid id, BackRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await NewLinkOfAsync(ctx, body.TokenSha256, body.SeatKeySealed) is not { } made) return;
        if (!Guid.TryParse(body.RoleId, out _)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator roli."); return; }
        if (!NameIn(body.NameSealed, out var name)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne imię."); return; }

        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await Fail(ctx, StatusCodes.Status409Conflict, "Wrócić na miejsce można dopiero po migracji 0171."); return; }
        var account = who.Value.AccountId;
        var mine = (await Workspace.RolesOfAsync(connection, account, ct)).Select(r => r.Id).ToList();
        if ((await ReturningAsync(connection, mine, id, ct)).FirstOrDefault(r => Guid.Parse(body.RoleId) == r.Role) is not { } way) { await NoneAsync(); return; }
        if (way.Barred) { await FailBackAsync(ctx, StatusCodes.Status403Forbidden, LeadersStayOut, "back-leads"); return; }

        if (await Changes.CheckAsync(ctx, connection, account, BackAct, new Changes.Target("seat", id, SeatThing(id), way.Role, way.Area)) is not { } signed) return;
        if (signed.Unsigned) { await Fail(ctx, StatusCodes.Status400BadRequest, LinkNeedsNewer); return; }

        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            try
            {
                await LockSeatAsync(connection, tx, id, ct);
                if (await ReturnAsync(connection, tx, id, way.Role, name, ct))
                {
                    await ClaimAsync(connection, tx, id, ct);
                    if (!await Changes.RecordAsync(ctx, connection, tx, signed)) { await tx.RollbackAsync(ct); return; }
                    var done = await ReplaceAsync(connection, tx, "a.id = @id", cmd => cmd.Parameters.AddWithValue("@id", id),
                        made.Token, made.ForLink, "back", way.Role, await ChangeSeqAsync(connection, tx, id, ct), Accounts.All, ct);
                    if (done is not null)
                    {
                        await KeepLinkAsync(connection, tx, id, way.Role, Envelope(body.LinkSealed), ct);
                        await tx.CommitAsync(ct);
                        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), back = true }, ct);
                        return;
                    }
                }
            }
            catch (SqlException e) when (e.Number is 2601 or 2627)
            {
                await tx.RollbackAsync(ct);
                await Fail(ctx, StatusCodes.Status409Conflict, "Ten link już jest.");
                return;
            }
            await tx.RollbackAsync(ct);
        }
        await NoneAsync();

        /* Somebody of this account was quicker, or there is nothing to come back to (any more). */
        async Task NoneAsync()
        {
            if (await HoldingRoleAsync(connection, account, id, ct, any: true) is not null) await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), back = true, already = true }, ct);
            else await FailBackAsync(ctx, StatusCodes.Status404NotFound, NoWayBack, "back-over");
        }
    }

    /// <summary>The key that waited is in use again. <c>since</c> stays: the account has been there since then, and <see cref="BarredAsync"/> asks for that day.</summary>
    private static async Task<bool> ReturnAsync(SqlConnection connection, SqlTransaction tx, Guid seat, Guid role, byte[]? name, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            UPDATE h SET seat_key_sealed = h.away_key_sealed, until = NULL, name_sealed = @name, link_sealed = NULL, away_key_sealed = NULL, back_until = NULL
              FROM app.access_holder h WHERE h.access_id = @seat AND h.role_id = @role AND {MayReturn("h")};
            """, connection, tx);
        cmd.Parameters.AddWithValue("@seat", seat);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddBlob("@name", name);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await cmd.ExecuteNonQueryAsync(ct) == 1;
    }

    /// <summary>
    /// The row of the place first, held until the end: whoever changes who holds a place, or its link, and signs it, waits for the other here, and not
    /// each for the other in the record of changes. Held alone (XLOCK): whoever only reads the place and then its accounts waits here too, with nothing in
    /// hand; otherwise they would hold the place while this one holds the accounts, and the database stops one of them.
    /// </summary>
    private static async Task LockSeatAsync(SqlConnection connection, SqlTransaction tx, Guid seat, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT id FROM app.access WITH (XLOCK, HOLDLOCK) WHERE id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", seat);
        await cmd.ExecuteScalarAsync(ct);
    }

    /// <summary>The days are over: nothing is left to come back with. Every query asks for the day as well, so this only tidies up (Areas/Profiles.cs, every hour).</summary>
    internal static async Task BackOverAsync(SqlConnection connection, CancellationToken ct)
    {
        if (!Schema.PersonalLinksKnown) return;
        await using var cmd = new SqlCommand("UPDATE app.access_holder SET away_key_sealed = NULL, back_until = NULL WHERE back_until <= @now;", connection);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
