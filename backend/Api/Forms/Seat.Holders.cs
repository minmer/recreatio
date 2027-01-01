using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0171 (documentation/recreatio/DECISIONS.md R36) — WHICH ACCOUNTS HOLD A PLACE.
///
/// <para>
/// An account that holds a place opens it on every device, makes new links for it, and whoever leads cannot make one any more. So connecting is never
/// hidden and never for good:
/// </para>
/// <list type="bullet">
/// <item>whoever has the link, and every account that holds the place, sees each of them: since when, by name, and whether they lead the group;</item>
/// <item>connecting, letting go and taking away each write a note (<c>app.access_link_note</c>) that names who did it;</item>
/// <item>an account lets the place go itself (<see cref="LetGoAsync"/>), but not while it is the last way in;</item>
/// <item>it is taken away together with a new link (<see cref="TakeAsync"/>, <see cref="OwnLinkAsync"/>): it knows the old one. For 30 days it can come
/// back, unless it leads the group (Seat.Back.cs).</item>
/// </list>
///
/// <para><b>The answers stay with the place</b>, whoever holds it. Nothing here touches them.</para>
/// </summary>
public static partial class Seat
{
    /// <summary>The act of an account that lets a place go.</summary>
    internal const string LetGoAct = "link-letgo";

    private const string LastWay = "Bez tego konta nikt już nie wejdzie na to miejsce. Najpierw zapisz jego link.";

    /// <summary>As large as a name may be, sealed.</summary>
    private const int MaxNameSealed = 1024;

    /// <summary>So many accounts are named in one step; nobody has more than a few at a place.</summary>
    private const int MaxAccounts = 50;

    /// <summary>How long an account that was taken away is told so in its list of places.</summary>
    private const int GoneDays = 60;

    /// <summary>A name sealed under the key of the place. Nothing is fine; something unreadable or too long is not.</summary>
    private static bool NameIn(string? text, out byte[]? name)
    {
        name = null;
        return string.IsNullOrWhiteSpace(text) || ((name = Envelope(text)) is not null && name.Length <= MaxNameSealed);
    }

    /// <summary>
    /// SQL: a place whose link is written about for the first time, or whose link a service from before has changed, gets its mark; what no longer fits
    /// is emptied and not believed again. Needs <c>@seat</c> and <c>@token</c>.
    /// </summary>
    private static readonly string Settle = $"""
        UPDATE a SET link_own_at = {OwnSince("a")}, handed_at = {WaitsSince("a")},
                     handed_token_sha256 = CASE WHEN {Fits("a")} THEN a.handed_token_sha256 END, handed_key_sealed = CASE WHEN {Fits("a")} THEN a.handed_key_sealed END,
                     link_mark = a.token_sha256
          FROM app.access a WHERE a.id = @seat AND a.token_sha256 = @token AND (a.link_mark IS NULL OR a.link_mark <> a.token_sha256);
        """;

    /* -- Which of them stay when a new link is made --------------------------------------------------------------------------- */

    /// <summary>The new link, sealed for another account that stays.</summary>
    public sealed record CopyIn(string? RoleId, string? LinkSealed);

    /// <summary>
    /// Which accounts go with the old link, and what those that stay get of the new one. <c>ByName</c>: the name of whoever does it, sealed under the key
    /// of the place, where no row of the place has it.
    /// </summary>
    internal sealed record Accounts(IReadOnlyList<Guid> Away, IReadOnlyList<(Guid Role, byte[] Link)> Copies, byte[]? ByName = null)
    {
        /// <summary>Everybody stays; they get the new link when they come the next time.</summary>
        public static readonly Accounts All = new([], []);

        /// <summary><c>null</c>: unreadable.</summary>
        public static Accounts? Of(IReadOnlyList<string>? away, IReadOnlyList<CopyIn>? copies)
        {
            if ((away?.Count ?? 0) > MaxAccounts || (copies?.Count ?? 0) > MaxAccounts) return null;
            var go = new List<Guid>();
            foreach (var one in away ?? []) { if (!Guid.TryParse(one, out var role)) return null; if (!go.Contains(role)) go.Add(role); }
            var keep = new List<(Guid, byte[])>();
            foreach (var one in copies ?? [])
            {
                if (one is null || !Guid.TryParse(one.RoleId, out var role) || Envelope(one.LinkSealed) is not { } link) return null;
                if (!go.Contains(role)) keep.Add((role, link));
            }
            return new Accounts(go, keep);
        }

        /// <summary>Whoever makes the link with their account does not take themselves away in the same step (<see cref="LetGoAsync"/>).</summary>
        public Accounts Without(Guid me) => this with { Away = [.. Away.Where(r => r != me)] };
    }

    private static async Task StayOrGoAsync(SqlConnection connection, SqlTransaction tx, Guid seat, Accounts accounts, Guid? by, int? seq, CancellationToken ct)
    {
        foreach (var role in accounts.Away) await EndHoldingAsync(connection, tx, seat, role, "away", by, seq, ct, accounts.ByName, await BackUntilAsync(connection, tx, seat, role, ct));
        foreach (var (role, link) in accounts.Copies)
        {
            await using var keep = new SqlCommand("UPDATE app.access_holder SET link_sealed = @link WHERE access_id = @seat AND role_id = @role AND until IS NULL AND seat_key_sealed IS NOT NULL;", connection, tx);
            keep.Parameters.AddBlob("@link", link);
            keep.Parameters.AddWithValue("@seat", seat);
            keep.Parameters.AddWithValue("@role", role);
            await keep.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>
    /// One account holds the place no longer: without its copy of the key and of the link, and with a note. The row stays: they were there.
    /// <paramref name="back"/>: until when it can come back; so long its key waits where no query looks for it (Seat.Back.cs).
    /// </summary>
    private static async Task EndHoldingAsync(SqlConnection connection, SqlTransaction tx, Guid seat, Guid role, string kind, Guid? by, int? seq, CancellationToken ct,
        byte[]? byName = null, DateTimeOffset? back = null)
    {
        await using var cmd = new SqlCommand("""
            SET NOCOUNT ON;
            DECLARE @out TABLE (name varbinary(1024));
            DECLARE @byName varbinary(1024) = COALESCE((SELECT name_sealed FROM app.access_holder WHERE access_id = @seat AND role_id = @by), @named);
            UPDATE app.access_holder SET until = @now, away_key_sealed = CASE WHEN @back IS NOT NULL THEN seat_key_sealed END, back_until = @back,
                   seat_key_sealed = NULL, link_sealed = NULL, name_sealed = NULL
            OUTPUT deleted.name_sealed INTO @out
             WHERE access_id = @seat AND role_id = @role AND until IS NULL;
            INSERT INTO app.access_link_note (id, access_id, kind, made_at, by_role_id, by_sealed, about_role_id, about_sealed, change_seq)
            SELECT @note, @seat, @kind, @now, @by, @byName, CASE WHEN @kind = N'away' THEN @role END, CASE WHEN @kind = N'away' THEN name END, @seq FROM @out;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@seat", seat);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.AddWithValue("@kind", kind);
        cmd.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)by ?? DBNull.Value;
        cmd.Parameters.Add("@seq", System.Data.SqlDbType.Int).Value = (object?)seq ?? DBNull.Value;
        cmd.Parameters.AddBlob("@named", byName);
        cmd.Parameters.Add("@back", System.Data.SqlDbType.DateTimeOffset).Value = (object?)back ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@note", Ids.NewId());
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- Who they are --------------------------------------------------------------------------------------------------------- */

    internal sealed record Holder(Guid Role, bool Person, DateTimeOffset Since, byte[]? Name, byte[] WrapKey, bool Leads)
    {
        public object Said() => new
        {
            roleId = Ids.ToText(Role), person = Person, since = Since, nameSealed = Name is null ? null : Base64Url.Encode(Name), leads = Leads,
            /* So that whoever makes a new link can seal it for the accounts that stay. */
            wrapPublicKey = Base64Url.Encode(WrapKey)
        };
    }

    /// <summary>The accounts that hold a place now, the oldest first, each with whether it leads the group <paramref name="area"/> of the place.</summary>
    internal static async Task<List<Holder>> HoldersAsync(SqlConnection connection, Guid seat, Guid area, CancellationToken ct)
    {
        var found = new List<Holder>();
        await using (var cmd = new SqlCommand("""
            SELECT h.role_id, CAST(CASE WHEN r.kind = N'person' THEN 1 ELSE 0 END AS bit), h.since, h.name_sealed, r.wrap_public_key
              FROM app.access_holder h JOIN app.role r ON r.id = h.role_id
             WHERE h.access_id = @seat AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND r.revoked_at IS NULL
             ORDER BY h.since;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@seat", seat);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                found.Add(new Holder(reader.GetGuid(0), reader.GetBoolean(1), reader.GetDateTimeOffset(2), reader.IsDBNull(3) ? null : (byte[])reader[3], (byte[])reader[4], false));
        }
        for (var i = 0; i < found.Count; i++) found[i] = found[i] with { Leads = await LeadsAsync(connection, found[i].Role, area, ct) };
        return found;
    }

    /// <summary>Does an account behind this role lead the group, through whatever role of theirs?</summary>
    internal static Task<bool> LeadsAsync(SqlConnection connection, Guid role, Guid area, CancellationToken ct) => LedAsync(connection, null, role, area, DateTimeOffset.UtcNow, ct);

    /// <summary>
    /// The same as <c>GET /seat/{token}/link</c> for an account that holds the place: also when it does not know the link (any more). It holds the key
    /// of the place, so it reads the names.
    /// </summary>
    private static async Task HolderStateAsync(HttpContext ctx, Db db, Guid id)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await ctx.Response.WriteAsJsonAsync(new { ready = false }, ct); return; }
        if (await HoldingRoleAsync(connection, who.Value.AccountId, id, ct, any: true) is not { } mine) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }

        (Guid Area, DateTimeOffset? Own, DateTimeOffset? Waits, bool Exposed, bool Learn, bool Lives, DateTimeOffset? Claimed) row;
        await using (var cmd = new SqlCommand($"""
            SELECT a.area_id, {OwnSince("a")}, {WaitsSince("a")}, CAST(CASE WHEN {ExposedSeat("a")} THEN 1 ELSE 0 END AS bit), a.learn_only, CAST(CASE WHEN {Lives("a")} THEN 1 ELSE 0 END AS bit), a.claimed_at
              FROM app.access a WHERE a.id = @id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            await reader.ReadAsync(ct);
            row = (reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetDateTimeOffset(1), reader.IsDBNull(2) ? null : reader.GetDateTimeOffset(2), reader.GetBoolean(3), reader.GetBoolean(4), reader.GetBoolean(5), reader.IsDBNull(6) ? null : reader.GetDateTimeOffset(6));
        }
        var holders = await HoldersAsync(connection, id, row.Area, ct);
        await ctx.Response.WriteAsJsonAsync(new
        {
            ready = true, seatId = Ids.ToText(id), state = !row.Lives ? "over" : row.Own is null ? "known" : "own", ownAt = row.Own, waits = row.Waits is not null, exposed = row.Exposed,
            learnOnly = row.Learn, claimedAt = row.Claimed, held = holders.Any(h => h.Person), me = Ids.ToText(mine), holders = holders.Select(h => h.Said()), notes = await NotesAsync(connection, id, ct)
        }, ct);
    }

    /* -- Connecting --------------------------------------------------------------------------------------------------------------- */

    /// <summary>
    /// The place behind a link in force is held by <paramref name="role"/> from now on (<c>BindAsync</c>). The link is asked for once more in the same
    /// transaction: nobody connects with one that ends in this very moment. A note the first time, not when somebody connects once more.
    /// <c>null</c>: there is no such place.
    /// </summary>
    private static async Task<Guid?> ConnectAsync(SqlConnection connection, byte[] token, Guid role, byte[] key, byte[]? link, byte[]? name, CancellationToken ct)
    {
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        Guid seat;
        await using (var find = new SqlCommand($"SELECT a.id FROM app.access a WITH (UPDLOCK, HOLDLOCK) WHERE a.token_sha256 = @token AND {Lives("a")} AND (a.verify_hash IS NULL OR a.verified_at IS NOT NULL);", connection, tx))
        {
            find.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
            find.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            if (await find.ExecuteScalarAsync(ct) is not Guid found) { await tx.RollbackAsync(ct); return null; }
            seat = found;
        }

        var known = Schema.PersonalLinksKnown;
        await using (var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            DECLARE @held bit = CASE WHEN EXISTS (SELECT 1 FROM app.access_holder WHERE access_id = @seat AND role_id = @role AND until IS NULL AND seat_key_sealed IS NOT NULL) THEN 1 ELSE 0 END;
            UPDATE app.access_holder SET seat_key_sealed = @blob, until = NULL{(known ? ", away_key_sealed = NULL, back_until = NULL" : "")}, since = CASE WHEN @held = 1 THEN since ELSE @now END WHERE access_id = @seat AND role_id = @role;
            IF @@ROWCOUNT = 0
                INSERT INTO app.access_holder (access_id, role_id, added_by_role_id, since, seat_key_sealed) VALUES (@seat, @role, @role, @now, @blob);
            {(!known ? "" : $"""
                {Settle}
                UPDATE app.access_holder SET link_sealed = COALESCE(@link, link_sealed), name_sealed = COALESCE(@name, name_sealed) WHERE access_id = @seat AND role_id = @role;
                IF @held = 0
                    INSERT INTO app.access_link_note (id, access_id, kind, made_at, by_role_id, by_sealed) VALUES (@note, @seat, N'connect', @now, @role, @name);
                """)}
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@seat", seat);
            cmd.Parameters.AddWithValue("@role", role);
            cmd.Parameters.AddBlob("@blob", key);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            if (known)
            {
                cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
                cmd.Parameters.AddBlob("@link", link);
                cmd.Parameters.AddBlob("@name", name);
                cmd.Parameters.AddWithValue("@note", Ids.NewId());
            }
            await cmd.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return seat;
    }

    /* -- Letting go ----------------------------------------------------------------------------------------------------------------- */

    /// <param name="TokenSha256">The fingerprint of the link in force: whoever lets go as the last one shows that they have it.</param>
    public sealed record LetGoRequest(string? RoleId, string? TokenSha256 = null);

    /// <summary>
    /// MY ACCOUNT HOLDS THIS PLACE NO LONGER. Signed. The place, its answers and its other ways in stay as they are.
    ///
    /// <para>
    /// <b>Not while it is the last way in</b> (409 <c>last-way</c>). There is another one if somebody else holds the place, if a link waits for its first
    /// opening, if somebody made a link of their own that this account does not have, or if this account shows that it knows the link in force: the app
    /// has put that one, or a new one, before the person's eyes first. A place that has ended is let go without a question.
    /// </para>
    /// </summary>
    private static async Task LetGoAsync(HttpContext ctx, Db db, Guid id, LetGoRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!Guid.TryParse(body.RoleId, out var role)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator roli."); return; }
        byte[]? shown = null;
        if (!string.IsNullOrWhiteSpace(body.TokenSha256) && !(Blob(body.TokenSha256, out shown) && shown.Length == 32)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny link."); return; }

        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await Fail(ctx, StatusCodes.Status409Conflict, "Rozłączyć konto można dopiero po migracji 0171."); return; }
        var mine = await HoldingRoleAsync(connection, who.Value.AccountId, id, ct, role, any: true);
        var area = mine is null ? null : await AreaOfAsync(connection, id, ct);
        if (mine is null || area is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }

        if (await Changes.CheckAsync(ctx, connection, who.Value.AccountId, LetGoAct, new Changes.Target("seat", id, SeatThing(id), mine.Value, area)) is not { } signed) return;
        if (signed.Unsigned) { await Fail(ctx, StatusCodes.Status400BadRequest, LinkNeedsNewer); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        /* The place first, and held until the end: two accounts that let go at once cannot both count on the other one. */
        await using (var cmd = new SqlCommand($"""
            SELECT CAST(CASE WHEN NOT ({Lives("a")}) THEN 1
                             WHEN a.token_sha256 = @shown THEN 1
                             WHEN {WaitsSince("a")} IS NOT NULL THEN 1
                             WHEN EXISTS (SELECT 1 FROM app.access_holder o JOIN app.role r ON r.id = o.role_id
                                           WHERE o.access_id = a.id AND o.role_id <> @role AND o.until IS NULL AND o.seat_key_sealed IS NOT NULL AND r.kind = N'person' AND r.revoked_at IS NULL) THEN 1
                             WHEN {OwnSince("a")} IS NOT NULL AND EXISTS (SELECT 1 FROM app.access_holder m WHERE m.access_id = a.id AND m.role_id = @role AND m.link_sealed IS NULL) THEN 1
                             ELSE 0 END AS bit)
              FROM app.access a WITH (UPDLOCK, HOLDLOCK) WHERE a.id = @id;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@role", mine.Value);
            cmd.Parameters.Add("@shown", System.Data.SqlDbType.VarBinary, 32).Value = (object?)shown ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            if (await cmd.ExecuteScalarAsync(ct) is not true)
            {
                await tx.RollbackAsync(ct);
                ctx.Response.StatusCode = StatusCodes.Status409Conflict;
                await ctx.Response.WriteAsJsonAsync(new { error = LastWay, code = "last-way" }, ct);
                return;
            }
        }
        if (!await Changes.RecordAsync(ctx, connection, tx, signed)) { await tx.RollbackAsync(ct); return; }
        await EndHoldingAsync(connection, tx, id, mine.Value, "letgo", mine, await ChangeSeqAsync(connection, tx, id, ct), ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), left = true }, ct);
    }

    /// <summary>
    /// The places from which an account was taken away lately. It is told, with the group and the day: otherwise a place would simply be missing from the
    /// list, and nobody would know that somebody did that. <c>until</c>: so long it can come back (Seat.Back.cs); <c>leads</c>: it cannot, because it led the
    /// group when it was connected and leads it now.
    /// </summary>
    private static async Task<List<object>> GoneAsync(SqlConnection connection, IReadOnlyList<Guid> mine, CancellationToken ct)
    {
        var gone = new List<object>();
        if (mine.Count == 0 || !Schema.PersonalLinksKnown) return gone;
        var back = new Dictionary<Guid, Returning>();
        foreach (var way in await ReturningAsync(connection, mine, null, ct)) if (!back.TryGetValue(way.Seat, out var other) || other.Barred) back[way.Seat] = way;
        /* Who led already when they were taken away has no key waiting, so they are not among those above; why, is said all the same. */
        var led = new Dictionary<Guid, bool>();
        foreach (var (seat, role, area, since) in await AwayRowsAsync(connection, mine, ct)) led[seat] = led.GetValueOrDefault(seat) || await BarredAsync(connection, null, role, area, since, ct);
        await using var cmd = new SqlCommand($"""
            SELECT n.access_id, g.name, MAX(n.made_at) FROM app.access_link_note n
              JOIN app.access a ON a.id = n.access_id JOIN app.area g ON g.id = a.area_id
             WHERE n.kind = N'away' AND n.made_at > @from AND n.about_role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))}) AND {Lives("a")}
               AND NOT EXISTS (SELECT 1 FROM app.access_holder h WHERE h.access_id = n.access_id AND h.until IS NULL AND h.role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))}))
             GROUP BY n.access_id, g.name ORDER BY MAX(n.made_at) DESC;
            """, connection);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
        cmd.Parameters.AddWithValue("@from", DateTimeOffset.UtcNow.AddDays(-GoneDays));
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var way = back.GetValueOrDefault(reader.GetGuid(0));
            gone.Add(new
            {
                seatId = Ids.ToText(reader.GetGuid(0)), areaName = reader.GetString(1), at = reader.GetDateTimeOffset(2),
                until = way is { Barred: false } ? way.Until : (DateTimeOffset?)null, leads = way is null ? led.GetValueOrDefault(reader.GetGuid(0)) : way.Barred, under = way?.Page
            });
        }
        return gone;
    }

    /// <summary>The rows of these roles that somebody else ended lately and that have nothing waiting.</summary>
    private static async Task<List<(Guid Seat, Guid Role, Guid Area, DateTimeOffset Since)>> AwayRowsAsync(SqlConnection connection, IReadOnlyList<Guid> mine, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT h.access_id, h.role_id, a.area_id, h.since FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
             WHERE h.until > @from AND h.away_key_sealed IS NULL AND h.role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))});
            """, connection);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
        cmd.Parameters.AddWithValue("@from", DateTimeOffset.UtcNow.AddDays(-GoneDays));
        var rows = new List<(Guid, Guid, Guid, DateTimeOffset)>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetDateTimeOffset(3)));
        return rows;
    }
}
