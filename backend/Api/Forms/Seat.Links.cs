using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0171 (documentation/recreatio/DECISIONS.md R30 and following) — THE PERSONAL LINK BELONGS TO THE PERSON.
///
/// <para>
/// <b>Whoever leads does not see it.</b> The service neither takes nor gives out the link sealed for the office (<c>link_sealed</c>) any more. If
/// somebody lost their link, whoever leads makes a new one (<c>RelinkAsync</c>, signed): a link to HAND OVER. It stands in columns of its own, so no
/// query that looks for a place by its link finds it; it can only be taken over.
/// </para>
///
/// <para>
/// <b>The first who opens it takes it over</b> (<see cref="TakeAsync"/>) and gets a link that only this browser knows; what was handed over ends in the
/// same statement. Whoever comes second stands before a closed door and is told when it was opened. Nothing happens by looking: a message that
/// previews its links uses nothing up.
/// </para>
///
/// <para>
/// <b>Whoever connected the place with an account makes a new link themselves</b> (<see cref="OwnLinkAsync"/>, signed). Nobody else can, not even
/// whoever leads. In exchange the account keeps the link in use, sealed for the person alone (<c>access_holder.link_sealed</c>): the place opens on
/// each of their devices. Which accounts hold a place, and how one lets it go or is taken away: <c>Seat.Holders.cs</c>; how one that was taken away
/// comes back: <c>Seat.Back.cs</c>; the one place where whoever leads can help all the same: <c>Seat.Claimed.cs</c>.
/// </para>
///
/// <para>
/// <b>What happened stands in <c>app.access_link_note</c></b>, readable with the link: who holds one has no account and cannot read
/// <c>app.change</c>, where the signed steps are.
/// </para>
/// </summary>
public static partial class Seat
{
    /// <summary>The act of whoever leads: a new link to hand over.</summary>
    internal const string LinkNewAct = "link-new";

    /// <summary>The act of the person themselves, with their account.</summary>
    internal const string LinkOwnAct = "link-own";

    internal const string LinkIsTheirs = "Ta osoba połączyła swoje miejsce z kontem. Nowy link może zrobić tylko ona sama.";
    internal const string LinkNeedsNewer = "Ta wersja aplikacji nie umie już robić nowych linków. Odśwież stronę (albo zaktualizuj aplikację) i spróbuj jeszcze raz.";
    private const string LinkHandedWords = "Ten link czeka na pierwsze otwarcie. Odśwież stronę (albo zaktualizuj aplikację) i otwórz go jeszcze raz.";
    private const string LinkEndedWords = "Ten link już nie działa — został zastąpiony nowym.";

    private static void MapLinks(WebApplication app)
    {
        /* Without an account, with the link: what kind it is, take it over or replace it, keep it with the account. */
        app.MapGet("/seat/{token}/link", LinkStateAsync);
        app.MapPost("/seat/{token}/take", TakeAsync);
        app.MapPost("/seat/{token}/claim", SayClaimAsync);
        app.MapPost("/seat/{token}/holder-link", HolderLinkAsync);

        /* With the account that holds the place, without the link. */
        app.MapPost("/workspace/seat/{id:guid}/own-link", OwnLinkAsync);
        app.MapGet("/workspace/seat/{id:guid}/link", HolderStateAsync);
        app.MapPost("/workspace/seat/{id:guid}/let-go", LetGoAsync);

        /* With an account that somebody else took away (Seat.Back.cs). */
        app.MapGet("/workspace/seat/{id:guid}/back", WayBackAsync);
        app.MapPost("/workspace/seat/{id:guid}/back", BackAsync);
    }

    internal static string SeatThing(Guid id) => "seat:" + Ids.ToText(id);

    private static byte[] Fingerprint(string? token) => SHA256.HashData(Encoding.UTF8.GetBytes((token ?? string.Empty).Trim()));

    /* -- Words of the queries ------------------------------------------------------------------------------------------- */

    /// <summary>SQL: the place <paramref name="a"/> lives. Needs <c>@now</c>.</summary>
    private static string Lives(string a) => $"{a}.revoked_at IS NULL AND {a}.status = N'active' AND ({a}.expires_at IS NULL OR {a}.expires_at > @now)";

    /// <summary>SQL: the page the place <paramref name="a"/> belongs to: the one of its form, or the one its link was aimed at (a class). NULL: none.</summary>
    internal static string PageOf(string a) => $"""
        COALESCE((SELECT TOP 1 s.path FROM app.access_slug g JOIN app.slug s ON s.id = g.slug_id
                   WHERE g.access_id = {a}.id AND NOT {PageBin.Out("s.id")} ORDER BY LEN(s.path)),
                 (SELECT pv.aim FROM app.invitation pv WHERE pv.id = {a}.invitation_id AND pv.aim <> N'' AND pv.aim NOT LIKE N'%[?#]%'))
        """;

    /// <summary>
    /// SQL: entered by whoever leads, and nobody ever had a link to it: never opened, not made by the person, none waits, no account holds it. Whoever filled
    /// in the form themselves has their link from there, opened or not.
    /// </summary>
    internal static string NeverLinked(string a) => $"""
        {a}.view_count = 0 AND {a}.verified_at IS NULL AND {OwnSince(a)} IS NULL AND {WaitsSince(a)} IS NULL AND NOT ({PersonHolds(a)})
        AND NOT EXISTS (SELECT 1 FROM app.access_link_note nl WHERE nl.access_id = {a}.id)
        AND NOT EXISTS (SELECT 1 FROM app.registration nr WHERE nr.access_id = {a}.id AND nr.by_office = 0)
        AND EXISTS (SELECT 1 FROM app.registration nr WHERE nr.access_id = {a}.id AND nr.by_office = 1)
        """;

    /// <summary>
    /// SQL: a living person holds the place <paramref name="a"/> with their account. An account that was deleted left a revoked role behind
    /// (AccountDeletion.cs): then nobody holds it any more, and whoever leads can help again.
    /// </summary>
    internal static string PersonHolds(string a) => $"""
        EXISTS (SELECT 1 FROM app.access_holder ph JOIN app.role pr ON pr.id = ph.role_id
                 WHERE ph.access_id = {a}.id AND ph.until IS NULL AND ph.seat_key_sealed IS NOT NULL AND pr.kind = N'person' AND pr.revoked_at IS NULL)
        """;

    /// <summary>
    /// SQL: what 0171 wrote about the link of the place <paramref name="a"/> is about the link in force. A service from before (after going back to
    /// it) changes the link without knowing these columns; what they say then is about a link that ended long ago.
    /// </summary>
    private static string Fits(string a) => $"{a}.link_mark = {a}.token_sha256";

    /// <summary>SQL: since when only the person has the link in force. NULL: from before, or somebody else has seen it.</summary>
    internal static string OwnSince(string a) => $"CASE WHEN {Fits(a)} THEN {a}.link_own_at END";

    /// <summary>
    /// SQL: the link that waits at the place <paramref name="a"/> still asks its first questions. Beside it an account that came back may have a link that
    /// asks nothing (Seat.Back.cs); so <c>verified_at</c> alone does not say it.
    /// </summary>
    private static string HandedAsks(string a) => $"({a}.verify_hash IS NOT NULL AND ({a}.verified_at IS NULL OR {a}.handed_asks = 1))";

    /// <summary>SQL: since when a link that whoever leads made waits for its first opening. NULL: none does.</summary>
    internal static string WaitsSince(string a) => $"CASE WHEN {Fits(a)} THEN {a}.handed_at END";

    /// <summary>SQL: a link waits at the place <paramref name="a"/>, and what the columns say about it is not out of date.</summary>
    private static string Waiting(string a) => $"({Fits(a)} AND {a}.handed_token_sha256 IS NOT NULL)";

    /// <summary>SQL: the link that ends when a new one is made: the one that waits, otherwise the one in force …</summary>
    private static string Ended(string a) => $"CASE WHEN {Waiting(a)} THEN {a}.handed_token_sha256 ELSE {a}.token_sha256 END";

    /// <summary>SQL: … and the one that an account has beside it, if it came back while the other one waited.</summary>
    private static string EndedBeside(string a) => $"CASE WHEN {Waiting(a)} AND {a}.link_own_at IS NOT NULL THEN {a}.token_sha256 END";

    /// <summary>
    /// Every link in use changes through here: the one it was ends, copies of it are emptied, and a note says what happened. Whatever is not kept in
    /// this one transaction did not happen. <c>null</c>: the link it starts from is not in force (any more), nothing was changed.
    /// </summary>
    /// <param name="from">SQL: which place, over the alias <c>a</c>.</param>
    /// <param name="by">The person whose account does it, as far as the service knows.</param>
    /// <param name="kind"><c>back</c>: a link that waits for its first opening goes on waiting. Whoever leads made it to help somebody, and an account that
    /// comes back does not take that help away; every other new link ends it.</param>
    /// <param name="old">The link it is done with, if it is done with one.</param>
    private static async Task<(Guid Seat, bool First)?> ReplaceAsync(SqlConnection connection, SqlTransaction tx, string from, Action<SqlCommand> bind,
        byte[] token, byte[] forLink, string kind, Guid? by, int? changeSeq, Accounts accounts, CancellationToken ct, byte[]? old = null)
    {
        (Guid Seat, bool First) done;
        await using (var cmd = ReplaceCommand(connection, tx, from, bind, token, forLink, kind, by, changeSeq, accounts.ByName, old))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;
            done = (reader.GetGuid(0), reader.GetBoolean(1));
        }
        await StayOrGoAsync(connection, tx, done.Seat, accounts, by, changeSeq, ct);
        return done;
    }

    private static SqlCommand ReplaceCommand(SqlConnection connection, SqlTransaction tx, string from, Action<SqlCommand> bind,
        byte[] token, byte[] forLink, string kind, Guid? by, int? changeSeq, byte[]? byName, byte[]? old)
    {
        var waits = kind == "back";
        var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            DECLARE @was TABLE (id uniqueidentifier, ended varbinary(32), beside varbinary(32), handed bit);
            UPDATE a
               SET token_sha256 = @token, seat_key_sealed = @forLink, view_count = 0, link_sealed = NULL,
                   link_own_at = @now, link_mark = @token, link_renewed_at = @now,
                   verified_at = CASE WHEN a.verify_hash IS NULL THEN a.verified_at ELSE COALESCE(a.verified_at, @now) END,
                   {(waits
                        /* The mark of before may be older than the link: then what waits is out of date. */
                        ? $"""
                            handed_asks = CASE WHEN {Waiting("a")} AND {HandedAsks("a")} THEN 1 ELSE 0 END, verify_failures = CASE WHEN {Waiting("a")} THEN a.verify_failures ELSE 0 END,
                            handed_token_sha256 = CASE WHEN {Waiting("a")} THEN a.handed_token_sha256 END, handed_key_sealed = CASE WHEN {Waiting("a")} THEN a.handed_key_sealed END,
                            handed_at = CASE WHEN {Waiting("a")} THEN a.handed_at END
                            """
                        : "handed_asks = 0, verify_failures = 0, handed_token_sha256 = NULL, handed_key_sealed = NULL, handed_at = NULL")}
            OUTPUT deleted.id, {(waits ? "deleted.token_sha256" : Ended("deleted"))}, {(waits ? "NULL" : EndedBeside("deleted"))},
                   CASE WHEN {Fits("deleted")} AND deleted.handed_token_sha256 = @old THEN 1 ELSE 0 END INTO @was
              FROM app.access a
             WHERE {from} AND {Lives("a")};

            UPDATE app.access_holder SET link_sealed = NULL WHERE access_id IN (SELECT id FROM @was) AND link_sealed IS NOT NULL;

            INSERT INTO app.access_link_note (id, access_id, kind, made_at, by_role_id, by_sealed, ended_sha256, ended_beside_sha256, change_seq)
            SELECT @note, id, CASE WHEN @kind = N'person' AND handed = 1 THEN N'first' ELSE @kind END, @now, @by,
                   COALESCE((SELECT h.name_sealed FROM app.access_holder h WHERE h.access_id = id AND h.role_id = @by), @byName), ended, beside, @seq FROM @was;
            SELECT id, handed FROM @was;
            """, connection, tx);
        bind(cmd);
        cmd.Parameters.Add("@old", System.Data.SqlDbType.VarBinary, 32).Value = (object?)old ?? DBNull.Value;
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
        cmd.Parameters.AddBlob("@forLink", forLink);
        cmd.Parameters.AddWithValue("@kind", kind);
        cmd.Parameters.AddBlob("@byName", byName);
        cmd.Parameters.AddWithValue("@note", Ids.NewId());
        cmd.Parameters.Add("@by", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)by ?? DBNull.Value;
        cmd.Parameters.Add("@seq", System.Data.SqlDbType.Int).Value = (object?)changeSeq ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return cmd;
    }

    /// <summary>What a request for a new link has to bring. <c>null</c>: the answer is written.</summary>
    private static async Task<(byte[] Token, byte[] ForLink)?> NewLinkOfAsync(HttpContext ctx, string? tokenSha256, string? seatKeySealed)
    {
        if (Blob(tokenSha256, out var token) && token.Length == 32 && Envelope(seatKeySealed) is { } forLink) return (token, forLink);
        await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny nowy link.");
        return null;
    }

    /* -- What kind of link is this? --------------------------------------------------------------------------------------- */

    /// <summary>A link that waits to be taken over, of a place that lives.</summary>
    private static async Task<(Guid Id, Guid AreaId)?> HandedAsync(SqlConnection connection, string token, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(token) || !Schema.PersonalLinksKnown) return null;
        await using var cmd = new SqlCommand($"SELECT a.id, a.area_id FROM app.access a WHERE a.handed_token_sha256 = @token AND {Fits("a")} AND {Lives("a")};", connection);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = Fingerprint(token);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? (reader.GetGuid(0), reader.GetGuid(1)) : null;
    }

    /// <summary>
    /// Why a link does not open: it waits for its first opening, or another one took its place. <c>null</c>: there is nothing to say. <c>Held</c>: a
    /// person holds the place with an account, so whoever leads cannot simply make another link; <c>Claimed</c>: here they can (Seat.Claimed.cs).
    /// </summary>
    private static async Task<(string Code, string Kind, DateTimeOffset At, bool Held, bool Claimed)?> WhyNotAsync(SqlConnection connection, string token, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(token) || !Schema.PersonalLinksKnown) return null;
        await using var cmd = new SqlCommand($"""
            SELECT 0 AS o, N'handed', N'leader', a.handed_at, CAST(CASE WHEN {PersonHolds("a")} THEN 1 ELSE 0 END AS bit), CAST(CASE WHEN a.claimed_at IS NULL THEN 0 ELSE 1 END AS bit) FROM app.access a
             WHERE a.handed_token_sha256 = @token AND {Fits("a")} AND {Lives("a")}
            UNION ALL
            SELECT 1, N'link-ended', n.kind, n.made_at, CAST(CASE WHEN {PersonHolds("a")} THEN 1 ELSE 0 END AS bit), CAST(CASE WHEN a.claimed_at IS NULL THEN 0 ELSE 1 END AS bit) FROM app.access_link_note n JOIN app.access a ON a.id = n.access_id
             WHERE (n.ended_sha256 = @token OR n.ended_beside_sha256 = @token) AND {Lives("a")}
            ORDER BY o, 4 DESC;
            """, connection);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = Fingerprint(token);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? (reader.GetString(1), reader.GetString(2), reader.GetDateTimeOffset(3), reader.GetBoolean(4), reader.GetBoolean(5)) : null;
    }

    /// <summary>The answer to a link that opens nothing: that there is no such place, or why this one does not open.</summary>
    private static async Task RefuseLinkAsync(HttpContext ctx, SqlConnection connection, string token)
    {
        var why = await WhyNotAsync(connection, token, ctx.RequestAborted);
        ctx.Response.StatusCode = why is { Code: "handed" } ? StatusCodes.Status409Conflict : StatusCodes.Status404NotFound;
        await ctx.Response.WriteAsJsonAsync(new
        {
            error = why is null ? "Tego miejsca nie ma." : why.Value.Code == "handed" ? LinkHandedWords : LinkEndedWords,
            code = why?.Code, kind = why?.Kind, at = why?.At, held = why?.Held
        }, ctx.RequestAborted);
    }

    /// <summary>
    /// WHAT KIND OF LINK IS THIS? Looks and changes nothing, not even the counter. <c>state</c>: <c>own</c> (only the person has it), <c>known</c>
    /// (from before, or somebody else has seen it), <c>asks</c> (its first questions are not answered), <c>handed</c> (waits to be taken over, with
    /// what is needed for that), <c>ended</c>. <c>ready</c> false: before 0171, everything as it was.
    /// </summary>
    private static async Task LinkStateAsync(HttpContext ctx, Db db, string token)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await ctx.Response.WriteAsJsonAsync(new { ready = false }, ct); return; }

        (Guid Id, Guid Area, bool Handed, byte[]? Key, bool Asks, string? Fields, int Failures, DateTimeOffset? OwnAt, bool Exposed, bool Learn, DateTimeOffset? Claimed, bool Waits)? row = null;
        await using (var cmd = new SqlCommand($"""
            SELECT a.id, CAST(CASE WHEN a.token_sha256 = @token THEN 0 ELSE 1 END AS bit), a.handed_key_sealed,
                   CAST(CASE WHEN a.token_sha256 = @token AND a.verify_hash IS NOT NULL AND a.verified_at IS NULL OR a.token_sha256 <> @token AND {HandedAsks("a")} THEN 1 ELSE 0 END AS bit), a.verify_fields, a.verify_failures,
                   {OwnSince("a")}, CAST(CASE WHEN {ExposedSeat("a")} THEN 1 ELSE 0 END AS bit), a.learn_only, a.area_id, a.claimed_at, CAST(CASE WHEN {Waiting("a")} THEN 1 ELSE 0 END AS bit)
              FROM app.access a
             WHERE (a.token_sha256 = @token OR (a.handed_token_sha256 = @token AND {Fits("a")})) AND {Lives("a")};
            """, connection))
        {
            cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = Fingerprint(token);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
                row = (reader.GetGuid(0), reader.GetGuid(9), reader.GetBoolean(1), reader.IsDBNull(2) ? null : (byte[])reader[2], reader.GetBoolean(3),
                    reader.IsDBNull(4) ? null : reader.GetString(4), reader.GetInt32(5), reader.IsDBNull(6) ? null : reader.GetDateTimeOffset(6),
                    reader.GetBoolean(7), reader.GetBoolean(8), reader.IsDBNull(10) ? null : reader.GetDateTimeOffset(10), reader.GetBoolean(11));
        }

        if (row is not { } r)
        {
            if (await WhyNotAsync(connection, token, ct) is not { } why) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }
            /*
             * Whether somebody opened it or it was replaced, when, and whether an account holds the place: whoever has this link had the place, and needs
             * to know who can help. By whom is sealed for the place, so not here.
             */
            var maySay = await ClaimableAsync(connection, null, Fingerprint(token), ct) is { Claimed: false };
            await ctx.Response.WriteAsJsonAsync(new { ready = true, state = "ended", kind = why.Kind, at = why.At, held = why.Held, claimed = why.Claimed, maySay }, ct);
            return;
        }

        /* Whoever has not shown yet that they are meant learns nothing but the questions, as at the first opening of a place. */
        var verify = !r.Asks ? null : (object)new
        {
            fields = await VerifyQuestionsAsync(connection, r.Fields, ct),
            attemptsLeft = Math.Max(0, MaxVerifyFailures - r.Failures)
        };
        var holders = r.Asks ? [] : await HoldersAsync(connection, r.Id, r.Area, ct);
        await ctx.Response.WriteAsJsonAsync(new
        {
            ready = true,
            seatId = Ids.ToText(r.Id),
            state = r.Handed ? "handed" : r.Asks ? "asks" : r.OwnAt is null ? "known" : "own",
            verify,
            seatKeySealed = r is { Handed: true, Asks: false, Key: { } key } ? Base64Url.Encode(key) : null,
            ownAt = r.OwnAt,
            exposed = r.Exposed,
            held = holders.Any(h => h.Person),
            holders = holders.Select(h => h.Said()),
            learnOnly = r.Learn,
            claimedAt = r.Asks ? null : r.Claimed,
            waits = r is { Handed: false, Waits: true },
            notes = r.Asks ? [] : await NotesAsync(connection, r.Id, ct)
        }, ct);
    }

    /// <summary>What happened to a place, the newest first: its links and its accounts. The names are sealed under the key of the place.</summary>
    private static async Task<List<object>> NotesAsync(SqlConnection connection, Guid seatId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT TOP 20 kind, made_at, by_sealed, change_seq, by_role_id, about_sealed, about_role_id FROM app.access_link_note WHERE access_id = @id ORDER BY made_at DESC;", connection);
        cmd.Parameters.AddWithValue("@id", seatId);
        var notes = new List<object>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            notes.Add(new
            {
                kind = reader.GetString(0),
                at = reader.GetDateTimeOffset(1),
                bySealed = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2]),
                byRoleId = reader.IsDBNull(4) ? null : Ids.ToText(reader.GetGuid(4)),
                aboutSealed = reader.IsDBNull(5) ? null : Base64Url.Encode((byte[])reader[5]),
                aboutRoleId = reader.IsDBNull(6) ? null : Ids.ToText(reader.GetGuid(6)),
                signed = !reader.IsDBNull(3)
            });
        return notes;
    }

    /* -- The person makes it theirs ----------------------------------------------------------------------------------------- */

    /// <param name="RoleId">Who takes an account away, if they are signed in: which person of theirs, and their name under the key of the place.</param>
    public sealed record TakeRequest(string? TokenSha256, string? SeatKeySealed, IReadOnlyList<string>? Away = null, IReadOnlyList<CopyIn>? Copies = null,
        string? RoleId = null, string? BySealed = null);

    /// <summary>
    /// A LINK THAT ONLY I HAVE — in place of the one in the address, whether that was handed over or in use.
    ///
    /// <para>
    /// The browser has kept the new link before it asks. If the answer is lost, it asks again with the same one: then it is in force already, and the
    /// answer is yes. The old one ends in the same statement that makes the new one count, so two who come at once cannot both have it.
    /// </para>
    ///
    /// <para>
    /// <b>Which accounts stay</b> is part of the same step: whoever has the link names the ones that go (<c>away</c>). Taking an account away without a
    /// new link would be an illusion, because it knows the link. It can come back for some time (Seat.Back.cs), and the note says who did it as far as the
    /// service knows: whoever is signed in is named, also if their account does not hold the place.
    /// </para>
    /// </summary>
    private static async Task TakeAsync(HttpContext ctx, Db db, string token, TakeRequest body)
    {
        var ct = ctx.RequestAborted;
        if (await NewLinkOfAsync(ctx, body.TokenSha256, body.SeatKeySealed) is not { } made) return;
        if (Accounts.Of(body.Away, body.Copies) is not { } accounts) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna lista kont."); return; }
        if (!NameIn(body.BySealed, out var name)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne imię."); return; }
        var who = await Auth.WhoAsync(ctx, db);
        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await Fail(ctx, StatusCodes.Status409Conflict, "Własny link zrobi usługa po migracji 0171."); return; }

        /* Nobody holds the place with this account, and it takes somebody away: then it is named as the person it says it is, or as its first one. */
        Guid? named = null;
        if (who is { } signedIn && accounts.Away.Count > 0)
        {
            var mine = await Workspace.RolesOfAsync(connection, signedIn.AccountId, ct);
            var said = Guid.TryParse(body.RoleId, out var wanted) && mine.Any(r => r.Id == wanted && r.Kind == "person");
            named = said ? wanted : mine.OrderBy(r => r.Kind == "person" ? 0 : 1).ThenBy(r => r.Depth).Select(r => (Guid?)r.Id).FirstOrDefault();
            if (said) accounts = accounts with { ByName = name };
        }
        if (await TakeOverAsync(connection, Fingerprint(token), made.Token, made.ForLink, ct, accounts, who?.AccountId, named) is not { } seat) { await RefuseLinkAsync(ctx, connection, token); return; }
        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(seat), taken = true }, ct);
    }

    /// <summary>The place whose link was replaced, or was replaced by this very link already. <c>null</c>: the old one is not in force.</summary>
    private static async Task<Guid?> TakeOverAsync(SqlConnection connection, byte[] old, byte[] token, byte[] forLink, CancellationToken ct,
        Accounts? accounts = null, Guid? accountId = null, Guid? named = null)
    {
        if (CryptographicOperations.FixedTimeEquals(old, token)) return null;
        /* Whoever is signed in and holds the place does it by name; with the link alone nobody can tell who it is. */
        var by = accountId is { } account && await SeatOfLinkAsync(connection, old, ct) is { } place ? await HoldingRoleAsync(connection, account, place, ct) ?? named : null;
        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            try
            {
                var done = await ReplaceAsync(connection, tx, $"(a.token_sha256 = @old AND (a.verify_hash IS NULL OR a.verified_at IS NOT NULL) OR a.handed_token_sha256 = @old AND {Fits("a")} AND NOT {HandedAsks("a")})",
                    _ => { }, token, forLink, "person", by, null, accounts ?? Accounts.All, ct, old);
                if (done is { } one) { await tx.CommitAsync(ct); return one.Seat; }
            }
            catch (SqlException e) when (e.Number is 2601 or 2627)
            {
                /* This link is somebody's already: below it counts only if it took the place of this very one. */
            }
            await tx.RollbackAsync(ct);
        }

        await using var again = new SqlCommand($"""
            SELECT a.id FROM app.access a
             WHERE a.token_sha256 = @token AND {Lives("a")}
               AND EXISTS (SELECT 1 FROM app.access_link_note n WHERE n.access_id = a.id AND (n.ended_sha256 = @old OR n.ended_beside_sha256 = @old));
            """, connection);
        again.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
        again.Parameters.Add("@old", System.Data.SqlDbType.VarBinary, 32).Value = old;
        again.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await again.ExecuteScalarAsync(ct) as Guid?;
    }

    /// <summary>The place of a link that is in force or waits.</summary>
    private static async Task<Guid?> SeatOfLinkAsync(SqlConnection connection, byte[] token, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT a.id FROM app.access a WHERE a.token_sha256 = @token OR (a.handed_token_sha256 = @token AND {Fits("a")});", connection);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    /* -- With the account ------------------------------------------------------------------------------------------------------ */

    /// <param name="Copies">The same link for the other accounts that hold the place, after a new one was made without them (Seat.Back.cs).</param>
    public sealed record HolderLinkRequest(string? RoleId, string? LinkSealed, string? NameSealed = null, IReadOnlyList<CopyIn>? Copies = null);

    /// <summary>
    /// The account that holds the place keeps the link in use, sealed for the person alone: so the place opens on every device of theirs. Only for
    /// somebody who holds it already; it connects nobody.
    /// </summary>
    private static async Task HolderLinkAsync(HttpContext ctx, Db db, string token, HolderLinkRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!Guid.TryParse(body.RoleId, out var role) || Envelope(body.LinkSealed) is not { } link || !NameIn(body.NameSealed, out var name) || Accounts.Of(null, body.Copies) is not { } others)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny link.");
            return;
        }

        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await ctx.Response.WriteAsJsonAsync(new { kept = false }, ct); return; }
        if (!(await Workspace.RolesOfAsync(connection, who.Value.AccountId, ct)).Any(r => r.Id == role))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "To nie jest Twoja rola.");
            return;
        }
        if (await LiveSeatAsync(connection, token, gated: true, ct, learning: true) is not { } seat) { await RefuseLinkAsync(ctx, connection, token); return; }

        /* The link once more in the condition: if it changed since the question above, an ended one would be kept here. */
        await using var cmd = new SqlCommand($"""
            SET NOCOUNT ON;
            {Settle}
            SET NOCOUNT OFF;
            UPDATE h SET link_sealed = @link, name_sealed = COALESCE(@name, h.name_sealed)
              FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
             WHERE h.access_id = @seat AND h.role_id = @role AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND a.token_sha256 = @token;
            """, connection);
        cmd.Parameters.AddBlob("@link", link);
        cmd.Parameters.AddBlob("@name", name);
        cmd.Parameters.AddWithValue("@seat", seat.Id);
        cmd.Parameters.AddWithValue("@role", role);
        cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = Fingerprint(token);
        var kept = await cmd.ExecuteNonQueryAsync(ct) == 1;
        /* Only where an account has none: nobody puts another one in the place of what somebody has. */
        foreach (var (other, copy) in kept ? others.Copies : [])
        {
            await using var give = new SqlCommand("""
                UPDATE h SET link_sealed = @link FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
                 WHERE h.access_id = @seat AND h.role_id = @role AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND h.link_sealed IS NULL AND a.token_sha256 = @token;
                """, connection);
            give.Parameters.AddBlob("@link", copy);
            give.Parameters.AddWithValue("@seat", seat.Id);
            give.Parameters.AddWithValue("@role", other);
            give.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = Fingerprint(token);
            await give.ExecuteNonQueryAsync(ct);
        }
        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(seat.Id), kept }, ct);
    }

    /// <summary>The link that an account has just made, for itself.</summary>
    private static async Task KeepLinkAsync(SqlConnection connection, SqlTransaction tx, Guid seat, Guid role, byte[]? link, CancellationToken ct)
    {
        await using var keep = new SqlCommand("UPDATE app.access_holder SET link_sealed = @link WHERE access_id = @id AND role_id = @role AND until IS NULL;", connection, tx);
        keep.Parameters.AddBlob("@link", link);
        keep.Parameters.AddWithValue("@id", seat);
        keep.Parameters.AddWithValue("@role", role);
        await keep.ExecuteNonQueryAsync(ct);
    }

    public sealed record OwnLinkRequest(string? TokenSha256, string? SeatKeySealed, string? RoleId, string? LinkSealed,
        IReadOnlyList<string>? Away = null, IReadOnlyList<CopyIn>? Copies = null);

    /// <summary>
    /// A NEW LINK FOR MY OWN PLACE, with the account and without the old link: it was lost, or somebody else has it. Signed (act <c>link-own</c>), and
    /// only by the person who holds the place. Whoever leads the group is not asked, and nobody but the person can do this.
    /// </summary>
    private static async Task OwnLinkAsync(HttpContext ctx, Db db, Guid id, OwnLinkRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await NewLinkOfAsync(ctx, body.TokenSha256, body.SeatKeySealed) is not { } made) return;
        if (!Guid.TryParse(body.RoleId, out var role)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator roli."); return; }
        if (Accounts.Of(body.Away, body.Copies) is not { } accounts) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna lista kont."); return; }

        await using var connection = await db.OpenAsync(ct);
        if (!Schema.PersonalLinksKnown) { await Fail(ctx, StatusCodes.Status409Conflict, "Własny link zrobi usługa po migracji 0171."); return; }

        var mine = await HoldingRoleAsync(connection, who.Value.AccountId, id, ct, role);
        var area = mine is null ? null : await AreaOfAsync(connection, id, ct);
        if (mine is null || area is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }

        var target = new Changes.Target("seat", id, SeatThing(id), mine.Value, area);
        if (await Changes.CheckAsync(ctx, connection, who.Value.AccountId, LinkOwnAct, target) is not { } signed) return;
        if (signed.Unsigned) { await Fail(ctx, StatusCodes.Status400BadRequest, LinkNeedsNewer); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            await LockSeatAsync(connection, tx, id, ct);
            if (!await Changes.RecordAsync(ctx, connection, tx, signed)) { await tx.RollbackAsync(ct); return; }
            var done = await ReplaceAsync(connection, tx, $"a.id = @id AND EXISTS (SELECT 1 FROM app.access_holder me WHERE me.access_id = a.id AND me.role_id = @me AND me.until IS NULL AND me.seat_key_sealed IS NOT NULL)",
                cmd => { cmd.Parameters.AddWithValue("@id", id); cmd.Parameters.AddWithValue("@me", mine.Value); },
                made.Token, made.ForLink, "account", mine, await ChangeSeqAsync(connection, tx, id, ct), accounts.Without(mine.Value), ct);
            if (done is null)
            {
                await tx.RollbackAsync(ct);
                await Fail(ctx, StatusCodes.Status409Conflict, "To miejsce jest wycofane — nowy link nic by nie otworzył.");
                return;
            }
            await KeepLinkAsync(connection, tx, id, mine.Value, Envelope(body.LinkSealed), ct);
            await tx.CommitAsync(ct);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await tx.RollbackAsync(ct);
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten link już jest.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), made = true }, ct);
    }

    /// <summary>
    /// The person of this account that holds the place, <paramref name="wanted"/> before the others. <c>null</c>: none does. With <paramref name="any"/>
    /// also another role of theirs that a place was connected with.
    /// </summary>
    internal static async Task<Guid?> HoldingRoleAsync(SqlConnection connection, Guid accountId, Guid seatId, CancellationToken ct, Guid? wanted = null, bool any = false)
    {
        var mine = (await Workspace.RolesOfAsync(connection, accountId, ct)).Where(r => any || r.Kind == "person").Select(r => r.Id).ToList();
        if (mine.Count == 0) return null;
        await using var cmd = new SqlCommand($"""
            SELECT h.role_id FROM app.access_holder h JOIN app.access a ON a.id = h.access_id
             WHERE h.access_id = @seat AND h.until IS NULL AND h.seat_key_sealed IS NOT NULL AND h.role_id IN ({string.Join(", ", mine.Select((_, i) => $"@r{i}"))});
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i]);
        var holding = new List<Guid>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) holding.Add(reader.GetGuid(0));
        return holding.Count == 0 ? null : wanted is { } one && holding.Contains(one) ? one : mine.First(holding.Contains);
    }

    /// <summary>
    /// Through which role this account may change the link of a place: the person that holds it, otherwise the role that leads its group. For the
    /// signature (<see cref="Changes"/>).
    /// </summary>
    internal static async Task<(Guid Role, Guid Area)?> LinkRoleAsync(SqlConnection connection, Guid accountId, Guid seatId, CancellationToken ct)
    {
        if (await AreaOfAsync(connection, seatId, ct) is not { } area) return null;
        if (await HoldingRoleAsync(connection, accountId, seatId, ct) is { } holder) return (holder, area);
        return await Changes.AreaRoleAsync(connection, accountId, area, Capability.Admin, ct) is { } leads ? (leads, area) : null;
    }

    private static async Task<int?> ChangeSeqAsync(SqlConnection connection, SqlTransaction tx, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT MAX(seq) FROM app.change WHERE thing_kind = N'seat' AND thing_id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) as int?;
    }

    /* -- Whoever leads hands one over -------------------------------------------------------------------------------------------- */

    /// <summary>
    /// A NEW LINK TO HAND OVER (<c>POST /workspace/seat/{id}/relink</c> since 0171). The link in use ends at once: <c>token_sha256</c> gets a value nobody
    /// knows. The new one opens nothing by itself; the first who opens it takes it over.
    ///
    /// <para>
    /// <b>Not without a signature</b>, whatever the switch says: an app from before would end a working link with every message it sends.
    /// <b>Not while the person holds the place with an account</b>: they make it themselves. Except where two say that the place is theirs (Seat.Claimed.cs).
    /// </para>
    /// </summary>
    private static async Task HandOverAsync(HttpContext ctx, SqlConnection connection, Guid accountId, Guid id, byte[] token, byte[] forLink, RelinkRequest body)
    {
        var ct = ctx.RequestAborted;
        var mine = (await Workspace.RolesOfAsync(connection, accountId, ct)).Select(r => r.Id).ToList();
        if (await WhyNoHandingAsync(connection, null, mine, id, ct) is { } not) { await FailHandingAsync(ctx, not); return; }

        if (!NameIn(body.BySealed, out var by))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne imię prowadzącego.");
            return;
        }

        if (await AreaOfAsync(connection, id, ct) is not { } area || await Changes.AreaRoleAsync(connection, accountId, area, Capability.Admin, ct) is not { } leads)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, LinkNeedsAdmin);
            return;
        }
        if (await Changes.CheckAsync(ctx, connection, accountId, LinkNewAct, new Changes.Target("seat", id, SeatThing(id), leads, area)) is not { } signed) return;
        if (signed.Unsigned) { await Fail(ctx, StatusCodes.Status400BadRequest, LinkNeedsNewer); return; }

        Blob(body.VerifySha256, out var verifyHash);
        var verifyFields = Form.VerifyFieldsText(body.VerifyFields);
        var asks = verifyHash.Length == 32 && verifyFields is not null;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        try
        {
            await LockSeatAsync(connection, tx, id, ct);
            /* Once more, now that nobody else changes the place: connected in this very moment, or by whoever leads themselves. */
            if (await WhyNoHandingAsync(connection, tx, mine, id, ct) is { } now) { await tx.RollbackAsync(ct); await FailHandingAsync(ctx, now); return; }
            if (!await Changes.RecordAsync(ctx, connection, tx, signed)) { await tx.RollbackAsync(ct); return; }
            await using var cmd = new SqlCommand($"""
                SET NOCOUNT ON;
                DECLARE @was TABLE (id uniqueidentifier, ended varbinary(32), beside varbinary(32));
                UPDATE a
                   SET token_sha256 = @nobody, seat_key_sealed = @forLink, view_count = 0, link_sealed = NULL, link_own_at = NULL, link_mark = @nobody, link_renewed_at = @now,
                       handed_token_sha256 = @token, handed_key_sealed = @forLink, handed_at = @now, handed_asks = 0,
                       verify_hash = @verifyHash, verify_fields = @verifyFields, verified_at = NULL, verify_failures = 0
                OUTPUT deleted.id, {Ended("deleted")}, {EndedBeside("deleted")} INTO @was
                  FROM app.access a
                 WHERE a.id = @id AND a.revoked_at IS NULL AND a.status = N'active' AND (a.claimed_at IS NOT NULL OR NOT {PersonHolds("a")});
                UPDATE app.access_holder SET link_sealed = NULL WHERE access_id IN (SELECT id FROM @was) AND link_sealed IS NOT NULL;
                INSERT INTO app.access_link_note (id, access_id, kind, made_at, by_role_id, by_sealed, ended_sha256, ended_beside_sha256, change_seq)
                SELECT @note, id, N'leader', @now, @byRole, @by, ended, beside, @seq FROM @was;
                SELECT COUNT(*) FROM @was;
                """, connection, tx);
            cmd.Parameters.Add("@nobody", System.Data.SqlDbType.VarBinary, 32).Value = RandomNumberGenerator.GetBytes(32);
            cmd.Parameters.Add("@token", System.Data.SqlDbType.VarBinary, 32).Value = token;
            cmd.Parameters.AddBlob("@forLink", forLink);
            cmd.Parameters.AddBlob("@verifyHash", asks ? verifyHash : null);
            cmd.Parameters.AddWithValue("@verifyFields", asks ? verifyFields! : DBNull.Value);
            cmd.Parameters.AddBlob("@by", by);
            /* Who signed it, not who the sealed name says it is: the reader compares the two (0171, by_sealed). */
            cmd.Parameters.AddWithValue("@byRole", signed.Record?.PersonId ?? leads);
            cmd.Parameters.AddWithValue("@note", Ids.NewId());
            cmd.Parameters.Add("@seq", System.Data.SqlDbType.Int).Value = (object?)await ChangeSeqAsync(connection, tx, id, ct) ?? DBNull.Value;
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            if ((int)(await cmd.ExecuteScalarAsync(ct))! == 0)
            {
                await tx.RollbackAsync(ct);
                await Fail(ctx, StatusCodes.Status409Conflict, "To miejsce jest wycofane — nowy link nic by nie otworzył.");
                return;
            }
            await tx.CommitAsync(ct);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await tx.RollbackAsync(ct);
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten link już jest.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { seatId = Ids.ToText(id), relinked = true, handed = true }, ct);
    }
}
