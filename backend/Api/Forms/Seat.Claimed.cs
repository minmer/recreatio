using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0171 (documentation/recreatio/DECISIONS.md R36) — TWO SAY THAT A PLACE IS THEIRS.
///
/// <para>
/// An account that was taken away comes back with a link of its own, and the one in force ends (Seat.Back.cs). The service cannot know which of the two is
/// the person: a pupil whose account somebody threw out, and a wrong account that a pupil without one threw out, look the same. So neither wins for good:
/// </para>
/// <list type="bullet">
/// <item><b>The place is marked</b> the first time that happens (<c>claimed_at</c>), and stays so: nobody takes the mark away, not the connected account
/// either, whichever way it came. Whoever leads sees it in the list, with the names of the
/// connected accounts, and talks to both.</item>
/// <item><b>Whoever leads can help here</b> although an account is connected: a link to hand over (<c>HandOverAsync</c>), signed, noted with their name, and
/// told to every connected account. So whoever lost their link and has no account has somebody to ask.</item>
/// <item><b>Not whoever is in it themselves</b>: connected to the place, or come back to it once. While an account holds the place they do not count as
/// whoever leads it.</item>
/// <item>An account that is taken away after that can come back as before. So it can go back and forth; only talking ends it.</item>
/// </list>
/// <para>
/// <b>"That was not me" at the closed door</b> (<see cref="SayClaimAsync"/>) marks the place as well. Somebody else made a new link with the link of a pupil
/// and connected their own account, or whoever leads gave the new link to the wrong person; the pupil has no account, nobody came back, and whoever leads would
/// be refused. Whoever has the link that ended says so. It
/// opens nothing and tells nothing; the connected accounts read it on the start page and at the place. An old link may lie with others too, also with whoever
/// leads, who made it: they gain no more by it than the mark, and what they do next is signed and seen.
/// </para>
/// </summary>
public static partial class Seat
{
    private const string LinkIsYours = "To miejsce jest połączone z Twoim kontem albo Twoje konto na nie wróciło. Nowy link może tu zrobić tylko ktoś inny, kto prowadzi grupę.";

    /// <summary>For so long a connected account is told that whoever leads made a link for its place.</summary>
    private const int LeaderLinkDays = 30;

    /// <summary>An account came back, or somebody whose link ended said so: from now on, and for good, two have said that the place is theirs.</summary>
    private static async Task ClaimAsync(SqlConnection connection, SqlTransaction tx, Guid seat, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("UPDATE app.access SET claimed_at = @now WHERE id = @id AND claimed_at IS NULL;", connection, tx);
        cmd.Parameters.AddWithValue("@id", seat);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// The place whose link this was, if it is still there and a person holds it with an account now. Either somebody who had the link, or an account, put
    /// another one in its place; or whoever leads did, and every account that holds the place now was connected after that: so the new link may have gone to
    /// the wrong person, and whoever has the old one is the only one left who can say so.
    /// </summary>
    private static async Task<(Guid Seat, bool Claimed)?> ClaimableAsync(SqlConnection connection, SqlTransaction? tx, byte[] link, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT a.id, CAST(CASE WHEN a.claimed_at IS NULL THEN 0 ELSE 1 END AS bit) FROM app.access_link_note n JOIN app.access a ON a.id = n.access_id
             WHERE (n.ended_sha256 = @link OR n.ended_beside_sha256 = @link) AND {Lives("a")} AND {PersonHolds("a")}
               AND (n.kind IN (N'first', N'person', N'account')
                    OR (n.kind = N'leader' AND NOT EXISTS (SELECT 1 FROM app.access_holder nh
                                                            WHERE nh.access_id = a.id AND nh.until IS NULL AND nh.seat_key_sealed IS NOT NULL AND nh.since <= n.made_at)));
            """, connection, tx);
        cmd.Parameters.Add("@link", System.Data.SqlDbType.VarBinary, 32).Value = link;
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? (reader.GetGuid(0), reader.GetBoolean(1)) : null;
    }

    /// <summary>
    /// "That was not me": whoever has a link that ended says that the place is theirs. Nothing but the mark and a note; a second time changes nothing. Every
    /// link that cannot say it gets the same answer, whether its place was withdrawn, it is in force or it was never there.
    /// </summary>
    private static async Task SayClaimAsync(HttpContext ctx, Db db, string token)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        if (Entry.AskedTooMuch($"claim:{ctx.Connection.RemoteIpAddress}", DateTimeOffset.UtcNow, count: true))
        {
            await Fail(ctx, StatusCodes.Status429TooManyRequests, "Z tego miejsca przyszło już bardzo wiele takich zgłoszeń. Spróbuj za godzinę.");
            return;
        }
        var link = Fingerprint(token);
        var who = await Auth.WhoAsync(ctx, db);
        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown || await ClaimableAsync(connection, null, link, ct) is not { } found) { await NoneAsync(); return; }
        if (!found.Claimed)
        {
            /* Signed in by chance: the note says which person it was. Nobody has to be. */
            Guid? by = who is { } one
                ? (await Workspace.RolesOfAsync(connection, one.AccountId, ct)).OrderBy(r => r.Kind == "person" ? 0 : 1).ThenBy(r => r.Depth).Select(r => (Guid?)r.Id).FirstOrDefault() : null;
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            await LockSeatAsync(connection, tx, found.Seat, ct);
            /* Meanwhile the account has let go, came back, or somebody else said it. */
            if (await ClaimableAsync(connection, tx, link, ct) is not { } now) { await tx.RollbackAsync(ct); await NoneAsync(); return; }
            if (!now.Claimed)
            {
                await ClaimAsync(connection, tx, now.Seat, ct);
                await using var cmd = new SqlCommand("INSERT INTO app.access_link_note (id, access_id, kind, made_at, by_role_id) VALUES (NEWID(), @id, N'claim', @now, @by);", connection, tx);
                cmd.Parameters.AddWithValue("@id", now.Seat);
                cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                cmd.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)by ?? DBNull.Value;
                await cmd.ExecuteNonQueryAsync(ct);
            }
            await tx.CommitAsync(ct);
        }
        await ctx.Response.WriteAsJsonAsync(new { said = true }, ct);

        Task NoneAsync() => Fail(ctx, StatusCodes.Status404NotFound, "Z tym linkiem nie można tego zgłosić.");
    }

    /// <summary>SQL: one of the roles in <paramref name="names"/> holds the place <paramref name="a"/>, or came back to it once.</summary>
    private static string InIt(string a, string names) => $"""
        (EXISTS (SELECT 1 FROM app.access_holder ih WHERE ih.access_id = {a}.id AND ih.until IS NULL AND ih.seat_key_sealed IS NOT NULL AND ih.role_id IN ({names}))
         OR EXISTS (SELECT 1 FROM app.access_link_note ib WHERE ib.access_id = {a}.id AND ib.kind = N'back' AND ib.by_role_id IN ({names})))
        """;

    private static string NamesOf(IReadOnlyList<Guid> mine) => mine.Count == 0 ? "NULL" : string.Join(", ", mine.Select((_, i) => $"@r{i}"));

    private static void AddRoles(SqlCommand cmd, IReadOnlyList<Guid> mine)
    {
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
    }

    /// <summary>
    /// Why whoever leads cannot hand over a new link for this place. <c>null</c>: they can. <c>link-theirs</c>: a person holds it with an account and makes one
    /// themselves. <c>link-yours</c>: two claim it, and whoever asks is one of those in it.
    /// </summary>
    private static async Task<string?> WhyNoHandingAsync(SqlConnection connection, SqlTransaction? tx, IReadOnlyList<Guid> mine, Guid seat, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT CASE WHEN NOT {PersonHolds("a")} THEN NULL WHEN a.claimed_at IS NULL THEN 'link-theirs' WHEN {InIt("a", NamesOf(mine))} THEN 'link-yours' END
              FROM app.access a WHERE a.id = @id;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", seat);
        AddRoles(cmd, mine);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    private static Task FailHandingAsync(HttpContext ctx, string code)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error = code == "link-yours" ? LinkIsYours : LinkIsTheirs, code }, ctx.RequestAborted);
    }

    /// <summary>A marked place, for whoever leads. <c>MayHand</c>: they are not in it themselves.</summary>
    internal sealed record Claim(DateTimeOffset Since, bool MayHand, List<object> Accounts);

    /// <summary>
    /// The marked places of a group that an account holds, with those accounts, their names sealed under the key of the place. Somebody who only has the link
    /// is not among them: nobody knows who that is. With no account left it is a place like every other one.
    /// </summary>
    private static async Task<Dictionary<Guid, Claim>> ClaimedAsync(SqlConnection connection, Guid account, Guid area, CancellationToken ct)
    {
        var claims = new Dictionary<Guid, Claim>();
        if (!Schema.PersonalLinksKnown) return claims;
        var mine = (await Workspace.RolesOfAsync(connection, account, ct)).Select(r => r.Id).ToList();
        await using var cmd = new SqlCommand($"""
            SELECT h.access_id, h.role_id, h.name_sealed, h.since, a.claimed_at, CAST(CASE WHEN {InIt("a", NamesOf(mine))} THEN 0 ELSE 1 END AS bit)
              FROM app.access a JOIN app.access_holder h ON h.access_id = a.id JOIN app.role r ON r.id = h.role_id
             WHERE a.area_id = @area AND a.claimed_at IS NOT NULL AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND r.kind = N'person' AND r.revoked_at IS NULL
             ORDER BY h.since;
            """, connection);
        cmd.Parameters.AddWithValue("@area", area);
        AddRoles(cmd, mine);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            if (!claims.TryGetValue(reader.GetGuid(0), out var claim)) claims[reader.GetGuid(0)] = claim = new Claim(reader.GetDateTimeOffset(4), reader.GetBoolean(5), []);
            claim.Accounts.Add(new { roleId = Ids.ToText(reader.GetGuid(1)), nameSealed = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2]), since = reader.GetDateTimeOffset(3) });
        }
        return claims;
    }

    /// <summary>For the start page: somebody with an old link says that a place this account holds is theirs. For as long as the link of whoever leads.</summary>
    internal static async Task<List<object>> ClaimDutiesAsync(SqlConnection connection, IReadOnlyList<Guid> mine, CancellationToken ct)
    {
        var told = new List<object>();
        if (mine.Count == 0 || !Schema.PersonalLinksKnown) return told;
        await using var cmd = new SqlCommand($"""
            SELECT DISTINCT a.id, g.name, n.made_at
              FROM app.access_holder h JOIN app.access a ON a.id = h.access_id JOIN app.area g ON g.id = a.area_id JOIN app.access_link_note n ON n.access_id = a.id
             WHERE h.role_id IN ({NamesOf(mine)}) AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND n.kind = N'claim' AND n.made_at > @from AND {Lives("a")}
             ORDER BY n.made_at DESC;
            """, connection);
        AddRoles(cmd, mine);
        cmd.Parameters.AddWithValue("@from", DateTimeOffset.UtcNow.AddDays(-LeaderLinkDays));
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) told.Add(new { seatId = Ids.ToText(reader.GetGuid(0)), areaName = reader.GetString(1), at = reader.GetDateTimeOffset(2) });
        return told;
    }

    /// <summary>
    /// For the start page: whoever leads made a link for a marked place that this account holds. Until the account has made a link of its own after it. A new
    /// link that somebody else gave it does not count: whoever opened the one that was handed over could silence this. Who it was stands at the place, by name.
    /// </summary>
    internal static async Task<List<object>> LeaderLinkDutiesAsync(SqlConnection connection, IReadOnlyList<Guid> mine, CancellationToken ct)
    {
        var told = new List<object>();
        if (mine.Count == 0 || !Schema.PersonalLinksKnown) return told;
        await using var cmd = new SqlCommand($"""
            SELECT a.id, g.name, MAX(n.made_at)
              FROM app.access_holder h JOIN app.access a ON a.id = h.access_id JOIN app.area g ON g.id = a.area_id JOIN app.access_link_note n ON n.access_id = a.id
             WHERE h.role_id IN ({NamesOf(mine)}) AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND a.claimed_at IS NOT NULL AND {Lives("a")}
               AND n.kind = N'leader' AND n.made_at > @from AND n.made_at > h.since
               AND NOT EXISTS (SELECT 1 FROM app.access_link_note o WHERE o.access_id = a.id AND o.by_role_id = h.role_id AND o.kind IN (N'account', N'back', N'person', N'first') AND o.made_at > n.made_at)
             GROUP BY a.id, g.name ORDER BY MAX(n.made_at) DESC;
            """, connection);
        AddRoles(cmd, mine);
        cmd.Parameters.AddWithValue("@from", DateTimeOffset.UtcNow.AddDays(-LeaderLinkDays));
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) told.Add(new { seatId = Ids.ToText(reader.GetGuid(0)), areaName = reader.GetString(1), at = reader.GetDateTimeOffset(2) });
        return told;
    }
}
