using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0174 — GETTING BACK INTO AN ACCOUNT WITH THE HELP OF CHOSEN PEOPLE. CLAUDE.md: nobody stands above an account.
///
/// <para>
/// The service keeps sealed things and a clock; it knows no key. It never hears a part of the key in the open, never puts parts together, and there is
/// no right of a leader, an administrator or the operator anywhere in here: whoever asks is the person (their session), one of their helpers (their own
/// session), or the new device (the secret only it has).
/// </para>
///
/// <para>
/// Every step that writes first takes the row of the person's account (<see cref="LockAsync"/>), so that an objection, an agreement and the end can never
/// happen at the same moment. The time is the clock of the database.
/// </para>
/// </summary>
public static partial class Auth
{
    public const int HelpersNeeded = 2;
    public const int HelpersAtLeast = 3;
    private const int HelpersAtMost = 10;
    private const int WaitAtLeast = 7;
    private const int WaitAtMost = 30;
    private const int InviteDays = 30;
    /// <summary>A request nobody joins must not block the next one for ever, and neither must one whose device was lost.</summary>
    private const int JoinDays = 7;
    private const int UseDays = 30;
    private const int AskAgainDays = 14;
    /// <summary>Of <c>app.recovery_request r</c>: still open, by the clock of the database.</summary>
    private static readonly string StillOpen = $"""
        (r.ended_at IS NULL AND r.effective_at > DATEADD(day, -{UseDays}, SYSDATETIMEOFFSET())
         AND (r.asked_at > DATEADD(day, -{JoinDays}, SYSDATETIMEOFFSET()) OR (SELECT COUNT(*) FROM app.recovery_consent k WHERE k.request_id = r.id AND k.for_device IS NOT NULL) >= {HelpersNeeded}))
        """;

    private const string RecoveryNotHere = "To nie jest jeszcze dostępne.";
    private const string RecoveryGone = "Tego już nie ma albo nie dotyczy Twojego konta.";
    private const string RecoveryOver = "Ta prośba jest już zakończona.";
    private const string WrongPassword = "Hasło się nie zgadza.";

    public static void MapRecovery(WebApplication app)
    {
        app.MapPost("/auth/password", ChangePasswordAsync);

        app.MapGet("/recovery", RecoveryAsync);
        app.MapGet("/recovery/open", RecoveryOpenAsync);
        app.MapPost("/recovery/helper", InviteHelperAsync);
        app.MapPost("/recovery/helper/{id:guid}/drop", DropHelperAsync);
        app.MapPost("/recovery/set", SetHelpersAsync);
        app.MapPost("/recovery/end", EndHelpersAsync);

        app.MapPost("/recovery/invite", ShowHelperInviteAsync);
        app.MapPost("/recovery/invite/accept", AcceptHelperAsync);
        app.MapPost("/recovery/helping/{id:guid}/leave", LeaveHelpingAsync);

        app.MapGet("/recovery/device/{number}", DeviceKeyAsync);
        app.MapPost("/recovery/request", AskAsync);
        app.MapPost("/recovery/request/{id:guid}/agree", AgreeRecoveryAsync);
        app.MapPost("/recovery/request/{id:guid}/object", ObjectRecoveryAsync);
        app.MapPost("/recovery/request/{id:guid}/withdraw", WithdrawRecoveryAsync);

        app.MapPost("/recovery/device", NewDeviceAsync);
        app.MapPost("/recovery/device/state", DeviceStateAsync);
        app.MapPost("/recovery/device/finish", FinishAsync);
        app.MapPost("/recovery/device/cancel", CancelDeviceAsync);
    }

    /* -- The migration, the lock, the record ------------------------------------------------------------------------------- */

    private static bool recoveryReady;

    private static async Task<bool> RecoveryReadyAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (recoveryReady) return true;
        await using var cmd = new SqlCommand(
            "SELECT CASE WHEN OBJECT_ID(N'app.recovery_record', N'U') IS NULL OR COL_LENGTH(N'app.account', N'own_login_verifier') IS NULL THEN 0 ELSE 1 END;",
            connection, tx);
        return recoveryReady = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    private static SqlCommand Cmd(SqlConnection connection, SqlTransaction? tx, string sql, params (string Name, object? Value)[] args)
    {
        var cmd = new SqlCommand(sql, connection, tx);
        foreach (var (name, value) in args)
        {
            if (value is byte[] bytes) cmd.Parameters.Add(name, System.Data.SqlDbType.VarBinary, -1).Value = bytes;
            else cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
        }
        return cmd;
    }

    private static async Task<int> RunAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct, string sql, params (string Name, object? Value)[] args)
    {
        await using var cmd = Cmd(connection, tx, sql, args);
        return await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<List<object?[]>> RowsAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct, string sql, params (string Name, object? Value)[] args)
    {
        await using var cmd = Cmd(connection, tx, sql, args);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        var rows = new List<object?[]>();
        while (await reader.ReadAsync(ct))
        {
            var row = new object?[reader.FieldCount];
            for (var i = 0; i < row.Length; i++) row[i] = await reader.IsDBNullAsync(i, ct) ? null : reader.GetValue(i);
            rows.Add(row);
        }
        return rows;
    }

    /// <summary>One thing at a time for the account of a person. False: there is no such account (any more), or it is blocked.</summary>
    private static async Task<bool> LockAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, CancellationToken ct) =>
        (await RowsAsync(connection, tx, ct, "SELECT id FROM app.account WITH (UPDLOCK, HOLDLOCK, ROWLOCK) WHERE id = @id AND disabled_at IS NULL;", ("@id", accountId))).Count == 1;

    /// <summary>A line of the record. It carries the hash of the line before, so that a missing or changed one shows.</summary>
    private static async Task NoteAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, string kind, Guid? byHelper, Guid? request, CancellationToken ct)
    {
        var last = await RowsAsync(connection, tx, ct,
            "SELECT TOP 1 sequence, entry_hash FROM app.recovery_record WITH (UPDLOCK, HOLDLOCK) WHERE account_id = @id ORDER BY sequence DESC;", ("@id", accountId));
        var sequence = last.Count == 0 ? 1 : (int)last[0][0]! + 1;
        var previous = last.Count == 0 ? new byte[32] : (byte[])last[0][1]!;
        var at = ((DateTimeOffset)(await RowsAsync(connection, tx, ct, "SELECT SYSDATETIMEOFFSET();"))[0][0]!).ToUnixTimeMilliseconds();
        await RunAsync(connection, tx, ct, """
            INSERT INTO app.recovery_record (account_id, sequence, kind, by_helper_id, request_id, at_ms, previous_hash, entry_hash)
            VALUES (@id, @seq, @kind, @by, @req, @at, @prev, @hash);
            """, ("@id", accountId), ("@seq", sequence), ("@kind", kind), ("@by", byHelper), ("@req", request), ("@at", at), ("@prev", previous),
            ("@hash", RecordHash(accountId, sequence, kind, byHelper, request, at, previous)));
    }

    /// <summary>The same bytes as <c>recordHash</c> in <c>frontend/src/app/recovery/record.ts</c>.</summary>
    internal static byte[] RecordHash(Guid accountId, int sequence, string kind, Guid? byHelper, Guid? request, long at, byte[] previous) =>
        SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('|', "recreatio:recovery:1", Ids.ToText(accountId), sequence, kind,
            byHelper is { } b ? Ids.ToText(b) : "", request is { } r ? Ids.ToText(r) : "", at, Crypto.ToHex(previous))));

    /// <summary>The operator blocks the account: whoever cannot object must not be waited out. Called in the transaction that blocks.</summary>
    internal static async Task RecoveryBlockedAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, CancellationToken ct)
    {
        if (!await RecoveryReadyAsync(connection, ct, tx)) return;
        foreach (var row in await RowsAsync(connection, tx, ct, "SELECT id FROM app.recovery_request WHERE account_id = @a AND ended_at IS NULL;", ("@a", accountId)))
        {
            await EndRequestAsync(connection, tx, (Guid)row[0]!, ct);
            await NoteAsync(connection, tx, accountId, "blocked", null, (Guid)row[0]!, ct);
        }
    }

    private static bool TryBytes(string? text, int least, int most, out byte[] bytes)
    {
        bytes = [];
        return !string.IsNullOrWhiteSpace(text) && text.Length <= most * 2 && Base64Url.TryDecode(text, out bytes) && bytes.Length >= least && bytes.Length <= most;
    }

    /// <summary>A public P-256 key (SPKI), whole and on the curve.</summary>
    private static bool TryP256(string? text, out byte[] spki)
    {
        if (!TryBytes(text, 60, 200, out spki)) return false;
        try
        {
            using var ec = ECDiffieHellman.Create();
            ec.ImportSubjectPublicKeyInfo(spki, out var read);
            return read == spki.Length && ec.KeySize == 256;
        }
        catch (CryptographicException) { return false; }
    }

    /// <summary>Session and migration. The connection is open when this gives somebody.</summary>
    private static async Task<(Guid AccountId, SqlConnection Connection)?> EnterAsync(HttpContext ctx, Db db)
    {
        var who = await WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return null; }
        var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await RecoveryReadyAsync(connection, ctx.RequestAborted)) return (who.Value.AccountId, connection);
        await connection.DisposeAsync();
        await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere);
        return null;
    }

    /// <summary>Is this the password of the account? Asked again for everything that changes who can get in: a session alone is not enough.</summary>
    private static async Task<bool> PasswordIsAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, string? signInKey, string? passwordKey, CancellationToken ct)
    {
        var row = (await RowsAsync(connection, tx, ct, "SELECT own_login_salt, own_login_verifier, login_salt, login_verifier FROM app.account WHERE id = @id;", ("@id", accountId))).SingleOrDefault();
        if (row is null) return false;
        var own = row[0] is not null && row[1] is not null;
        /* An account with its own keys answers only to them: the key of the first way is never taken there. */
        if (!TryDecode(own ? signInKey : passwordKey, Password.OutputBytes, out var key)) return false;
        try
        {
            var (salt, verifier) = own ? ((byte[]?)row[0], (byte[]?)row[1]) : ((byte[]?)row[2], (byte[]?)row[3]);
            return salt is not null && verifier is not null && Password.VerifyLogin(key, salt, verifier);
        }
        finally { CryptographicOperations.ZeroMemory(key); }
    }

    /* -- What the person and the helpers see ---------------------------------------------------------------------------------- */

    private static string? B(object? bytes) => bytes is byte[] b ? Base64Url.Encode(b) : null;
    private static string? Id(object? id) => id is Guid g ? Ids.ToText(g) : null;

    private static async Task<object?> RequestOfAsync(SqlConnection connection, Guid accountId, CancellationToken ct)
    {
        var row = (await RowsAsync(connection, null, ct, $"""
            SELECT r.id, r.by_helper_id, r.asked_at, r.effective_at, r.device_number FROM app.recovery_request r WHERE r.account_id = @id AND {StillOpen};
            """, ("@id", accountId))).SingleOrDefault();
        if (row is null) return null;
        var agreed = await RowsAsync(connection, null, ct, "SELECT helper_id FROM app.recovery_consent WHERE request_id = @r AND for_device IS NOT NULL ORDER BY at;", ("@r", row[0]));
        return new { id = Id(row[0]), byHelperId = Id(row[1]), askedAt = row[2], effectiveAt = row[3], agreed = agreed.Select(a => Id(a[0])).ToArray(), needed = HelpersNeeded };
    }

    private static async Task<object[]> RecordOfAsync(SqlConnection connection, Guid accountId, CancellationToken ct) =>
        (await RowsAsync(connection, null, ct, """
            SELECT sequence, kind, by_helper_id, request_id, at_ms, previous_hash, entry_hash FROM app.recovery_record WHERE account_id = @id ORDER BY sequence;
            """, ("@id", accountId)))
        .Select(r => (object)new { sequence = r[0], kind = r[1], byHelperId = Id(r[2]), requestId = Id(r[3]), atMs = r[4], previousHash = B(r[5]), hash = B(r[6]) }).ToArray();

    /// <summary>The whole page of the person: their helpers, an open request, whom they help themselves.</summary>
    private static async Task RecoveryAsync(HttpContext ctx, Db db)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;

        var set = (await RowsAsync(connection, null, ct, "SELECT id, wait_days, created_at FROM app.recovery_set WHERE account_id = @id AND ended_at IS NULL;", ("@id", me.AccountId))).SingleOrDefault();
        var helpers = await RowsAsync(connection, null, ct, """
            SELECT h.id, h.label_sealed, h.created_at, h.accepted_at, h.public_key, h.public_key_mac, h.set_id, h.helper_account_id,
                   CASE WHEN h.helper_account_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app.account a WHERE a.id = h.helper_account_id AND a.disabled_at IS NULL) THEN 1 ELSE 0 END
            FROM app.recovery_helper h WHERE h.account_id = @id AND h.ended_at IS NULL ORDER BY h.created_at, h.id;
            """, ("@id", me.AccountId));

        /* Which two of them lead the same group: only that, never which group. */
        var leads = new Dictionary<Guid, HashSet<Guid>>();
        foreach (var h in helpers)
        {
            if (h[7] is not Guid account) continue;
            var areas = new HashSet<Guid>();
            foreach (var role in (await Workspace.RolesOfAsync(connection, account, ct)).Select(r => r.Id).Distinct())
                foreach (var row in await RowsAsync(connection, null, ct, """
                    SELECT scope_id FROM app.certificate WHERE subject_role_id = @r AND scope_kind = N'area' AND capability = N'admin'
                      AND revoked_at IS NULL AND expires_at > SYSDATETIMEOFFSET();
                    """, ("@r", role))) areas.Add((Guid)row[0]!);
            leads[(Guid)h[0]!] = areas;
        }
        var together = leads.Keys.SelectMany(a => leads.Keys.Where(b => a.CompareTo(b) < 0 && leads[a].Overlaps(leads[b])).Select(b => new[] { Ids.ToText(a), Ids.ToText(b) })).ToArray();

        var helping = new List<object>();
        foreach (var h in await RowsAsync(connection, null, ct, """
            SELECT h.id, h.account_id, h.set_id, h.private_sealed, h.share_sealed, h.card_sealed, h.accepted_at, s.wait_days
            FROM app.recovery_helper h LEFT JOIN app.recovery_set s ON s.id = h.set_id AND s.ended_at IS NULL
            WHERE h.helper_account_id = @id AND h.ended_at IS NULL ORDER BY h.accepted_at, h.id;
            """, ("@id", me.AccountId)))
        {
            var active = h[7] is not null;
            helping.Add(new
            {
                helperId = Id(h[0]), personId = Id(h[1]), setId = active ? Id(h[2]) : null, active, acceptedAt = h[6], waitDays = h[7], privateSealed = B(h[3]), shareSealed = B(h[4]), cardSealed = B(h[5]),
                request = active ? await RequestOfAsync(connection, (Guid)h[1]!, ct) : null,
                record = active ? await RecordOfAsync(connection, (Guid)h[1]!, ct) : []
            });
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            personId = Ids.ToText(me.AccountId),
            set = set is null ? null : new { id = Id(set[0]), waitDays = set[1], createdAt = set[2] },
            helpers = helpers.Select(h => new
            {
                id = Id(h[0]), labelSealed = B(h[1]), invitedAt = h[2], acceptedAt = h[3], publicKey = B(h[4]), mac = B(h[5]),
                active = set is not null && h[6] is Guid s && s == (Guid)set[0]!, gone = (int)h[8]! == 1
            }).ToArray(),
            sameGroup = together,
            request = await RequestOfAsync(connection, me.AccountId, ct),
            record = await RecordOfAsync(connection, me.AccountId, ct),
            helping
        });
    }

    /// <summary>Asked by every signed-in tab again and again: is somebody trying to get into this account, or does somebody I help need me?</summary>
    private static async Task RecoveryOpenAsync(HttpContext ctx, Db db)
    {
        var who = await WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await RecoveryReadyAsync(connection, ctx.RequestAborted)) { await ctx.Response.WriteAsJsonAsync(new { here = false, request = (object?)null, helping = 0 }); return; }
        var helping = await RowsAsync(connection, null, ctx.RequestAborted, $"""
            SELECT COUNT(*) FROM app.recovery_request r JOIN app.recovery_helper h ON h.set_id = r.set_id AND h.ended_at IS NULL
            WHERE h.helper_account_id = @id AND {StillOpen};
            """, ("@id", who.Value.AccountId));
        await ctx.Response.WriteAsJsonAsync(new { here = true, request = await RequestOfAsync(connection, who.Value.AccountId, ctx.RequestAborted), helping = helping[0][0] });
    }

    /* -- Choosing helpers -------------------------------------------------------------------------------------------------- */

    public sealed record InviteHelperRequest(string? Id, string? TokenSha256, string? LabelSealed, string? FromSealed);
    public sealed record TokenRequest(string? Token);
    public sealed record AcceptHelperRequest(string? Token, string? PublicKey, string? Mac, string? PrivateSealed);
    public sealed record HelperPart(string? Id, int Place, string? ShareSealed, string? CardSealed);
    public sealed record SetHelpersRequest(string? Id, int WaitDays, string? BoxSealed, HelperPart[]? Helpers, string? SignInKeyBase64Url, string? PasswordKeyBase64Url);
    public sealed record ProofRequest(string? SignInKeyBase64Url, string? PasswordKeyBase64Url);

    private static async Task InviteHelperAsync(HttpContext ctx, Db db, InviteHelperRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        if (!TryId(body.Id, out var id) || !TryBytes(body.TokenSha256, 32, 32, out var token) || !TryBytes(body.LabelSealed, 48, 1024, out var label) || !TryBytes(body.FromSealed, 48, 1024, out var from))
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne zaproszenie."); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, me.AccountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var open = await RowsAsync(connection, tx, ct, "SELECT COUNT(*) FROM app.recovery_helper WHERE account_id = @a AND ended_at IS NULL;", ("@a", me.AccountId));
        if ((int)open[0][0]! >= HelpersAtMost * 2) { await Fail(ctx, StatusCodes.Status409Conflict, "To już bardzo dużo zaproszeń. Najpierw usuń któreś."); return; }
        try
        {
            await RunAsync(connection, tx, ct, """
                INSERT INTO app.recovery_helper (id, account_id, token_sha256, label_sealed, from_sealed, created_at) VALUES (@id, @a, @t, @l, @f, SYSDATETIMEOFFSET());
                """, ("@id", id), ("@a", me.AccountId), ("@t", token), ("@l", label), ("@f", from));
        }
        catch (SqlException e) when (e.Number is 2601 or 2627) { await Fail(ctx, StatusCodes.Status409Conflict, "Spróbuj jeszcze raz."); return; }
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>Taking back an invitation, or somebody who accepted but is not one of the helpers yet. Whoever holds a part goes only with a new choice.</summary>
    private static async Task DropHelperAsync(HttpContext ctx, Db db, Guid id)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, me.AccountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var done = await RunAsync(connection, tx, ct, """
            UPDATE app.recovery_helper SET ended_at = SYSDATETIMEOFFSET(), private_sealed = NULL WHERE id = @id AND account_id = @a AND ended_at IS NULL AND share_sealed IS NULL;
            """, ("@id", id), ("@a", me.AccountId));
        if (done == 0) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryGone); return; }
        await NoteAsync(connection, tx, me.AccountId, "dropped", id, null, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>The set that stands, its parts, and a request that was made with it: all of it ends, and the box and the parts are emptied.</summary>
    private static async Task EndSetAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, bool keepHelpers, CancellationToken ct)
    {
        await RunAsync(connection, tx, ct, $"""
            UPDATE c SET for_device = NULL FROM app.recovery_consent c JOIN app.recovery_request r ON r.id = c.request_id WHERE r.account_id = @a AND c.for_device IS NOT NULL;
            UPDATE app.recovery_request SET ended_at = SYSDATETIMEOFFSET() WHERE account_id = @a AND ended_at IS NULL;
            UPDATE app.recovery_set SET ended_at = SYSDATETIMEOFFSET(), box_sealed = NULL WHERE account_id = @a AND ended_at IS NULL;
            UPDATE app.recovery_helper SET share_sealed = NULL, card_sealed = NULL{(keepHelpers ? "" : ", private_sealed = NULL, ended_at = SYSDATETIMEOFFSET()")}
             WHERE account_id = @a AND ended_at IS NULL{(keepHelpers ? "" : " AND share_sealed IS NOT NULL")};
            """, ("@a", accountId));
    }

    private static async Task SetHelpersAsync(HttpContext ctx, Db db, SetHelpersRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        var parts = new List<(Guid Id, int Place, byte[] Share, byte[] Card)>();
        var clean = TryId(body.Id, out var setId) && TryDecode(body.BoxSealed, SealedKeyBytes, out _) && body.WaitDays is >= WaitAtLeast and <= WaitAtMost
            && body.Helpers is { Length: >= HelpersAtLeast and <= HelpersAtMost };
        foreach (var h in clean ? body.Helpers! : [])
        {
            if (!TryId(h.Id, out var id) || h.Place is < 1 or > 255 || !TryBytes(h.ShareSealed, 64, 512, out var share) || !TryBytes(h.CardSealed, 64, 16384, out var card)) { clean = false; break; }
            parts.Add((id, h.Place, share, card));
        }
        if (!clean || parts.Select(p => p.Id).Distinct().Count() != parts.Count || parts.Select(p => p.Place).Distinct().Count() != parts.Count)
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Potrzeba co najmniej trzech różnych pomocników i od 7 do 30 dni czekania."); return; }
        TryDecode(body.BoxSealed, SealedKeyBytes, out var box);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, me.AccountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!await PasswordIsAsync(connection, tx, me.AccountId, body.SignInKeyBase64Url, body.PasswordKeyBase64Url, ct)) { await Fail(ctx, StatusCodes.Status403Forbidden, WrongPassword); return; }

        /* An account of the first way gives the service its key at every sign-in: whoever could ask for that needs no helpers. */
        if ((await RowsAsync(connection, tx, ct, "SELECT id FROM app.account WHERE id = @id AND own_login_verifier IS NOT NULL;", ("@id", me.AccountId))).Count == 0)
        { await Fail(ctx, StatusCodes.Status409Conflict, "Najpierw zmień swoje hasło: wtedy Twoje konto dostanie własne klucze."); return; }

        var accounts = new HashSet<Guid>();
        foreach (var part in parts)
        {
            var row = (await RowsAsync(connection, tx, ct, """
                SELECT h.helper_account_id FROM app.recovery_helper h JOIN app.account a ON a.id = h.helper_account_id AND a.disabled_at IS NULL AND a.own_login_verifier IS NOT NULL
                WHERE h.id = @id AND h.account_id = @a AND h.ended_at IS NULL AND h.accepted_at IS NOT NULL;
                """, ("@id", part.Id), ("@a", me.AccountId))).SingleOrDefault();
            if (row?[0] is not Guid account || account == me.AccountId || !accounts.Add(account))
            { await Fail(ctx, StatusCodes.Status409Conflict, "Ktoś z wybranych jeszcze się nie zgodził albo nie może pomagać. Wczytaj stronę jeszcze raz."); return; }
        }

        await EndSetAsync(connection, tx, me.AccountId, keepHelpers: true, ct);
        await RunAsync(connection, tx, ct, "INSERT INTO app.recovery_set (id, account_id, wait_days, box_sealed, created_at) VALUES (@id, @a, @w, @b, SYSDATETIMEOFFSET());",
            ("@id", setId), ("@a", me.AccountId), ("@w", body.WaitDays), ("@b", box));
        foreach (var part in parts)
            await RunAsync(connection, tx, ct, "UPDATE app.recovery_helper SET set_id = @s, place = @p, share_sealed = @sh, card_sealed = @c WHERE id = @id;",
                ("@s", setId), ("@p", part.Place), ("@sh", part.Share), ("@c", part.Card), ("@id", part.Id));
        /* Whoever was a helper and was not chosen again is none any more. An invitation that is still open stays. */
        await RunAsync(connection, tx, ct, """
            UPDATE app.recovery_helper SET ended_at = SYSDATETIMEOFFSET(), private_sealed = NULL
            WHERE account_id = @a AND ended_at IS NULL AND accepted_at IS NOT NULL AND (set_id IS NULL OR set_id <> @s);
            """, ("@a", me.AccountId), ("@s", setId));
        await NoteAsync(connection, tx, me.AccountId, "set", null, null, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    private static async Task EndHelpersAsync(HttpContext ctx, Db db, ProofRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, me.AccountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!await PasswordIsAsync(connection, tx, me.AccountId, body.SignInKeyBase64Url, body.PasswordKeyBase64Url, ct)) { await Fail(ctx, StatusCodes.Status403Forbidden, WrongPassword); return; }
        await EndSetAsync(connection, tx, me.AccountId, keepHelpers: false, ct);
        await NoteAsync(connection, tx, me.AccountId, "set-ended", null, null, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /* -- Being a helper ------------------------------------------------------------------------------------------------------- */

    private static async Task<(Guid Id, Guid Person, byte[] From)?> InviteOfAsync(SqlConnection connection, SqlTransaction? tx, string? token, CancellationToken ct)
    {
        if (!TryDecode(token, 32, out var secret)) return null;
        var row = (await RowsAsync(connection, tx, ct, $"""
            SELECT id, account_id, from_sealed FROM app.recovery_helper
            WHERE token_sha256 = @t AND ended_at IS NULL AND accepted_at IS NULL AND created_at > DATEADD(day, -{InviteDays}, SYSDATETIMEOFFSET());
            """, ("@t", SHA256.HashData(secret)))).SingleOrDefault();
        return row is null ? null : ((Guid)row[0]!, (Guid)row[1]!, (byte[])row[2]!);
    }

    /// <summary>
    /// <c>token</c> is not the secret of the link but a proof made from it in the browser (HKDF): what the secret itself seals and vouches for the service
    /// can neither open nor forge.
    /// </summary>
    private static async Task ShowHelperInviteAsync(HttpContext ctx, Db db, TokenRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        if (await InviteOfAsync(connection, null, body.Token, ctx.RequestAborted) is not { } invite) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        var own = (await RowsAsync(connection, null, ctx.RequestAborted, "SELECT CASE WHEN own_login_verifier IS NULL THEN 0 ELSE 1 END FROM app.account WHERE id = @id;", ("@id", me.AccountId)))[0][0];
        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(invite.Id), fromSealed = Base64Url.Encode(invite.From), mine = invite.Person == me.AccountId, ownKeys = (int)own! == 1 });
    }

    private static async Task AcceptHelperAsync(HttpContext ctx, Db db, AcceptHelperRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        if (!TryP256(body.PublicKey, out var key) || !TryBytes(body.Mac, 32, 32, out var mac) || !TryBytes(body.PrivateSealed, 100, 1024, out var priv))
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna zgoda."); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (await InviteOfAsync(connection, tx, body.Token, ct) is not { } invite) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        if (!await LockAsync(connection, tx, invite.Person, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        if (invite.Person == me.AccountId) { await Fail(ctx, StatusCodes.Status409Conflict, "Sobie samemu nie można pomagać."); return; }
        /* Whoever signs in the first way gives the service their key at every sign-in, and with it their part. */
        if ((await RowsAsync(connection, tx, ct, "SELECT id FROM app.account WHERE id = @id AND own_login_verifier IS NOT NULL;", ("@id", me.AccountId))).Count == 0) { await Fail(ctx, StatusCodes.Status409Conflict, "Najpierw zmień swoje hasło: wtedy Twoje konto dostanie własne klucze i będzie mogło pomagać."); return; }
        try
        {
            var done = await RunAsync(connection, tx, ct, """
                UPDATE app.recovery_helper SET helper_account_id = @me, accepted_at = SYSDATETIMEOFFSET(), public_key = @k, public_key_mac = @m, private_sealed = @p
                WHERE id = @id AND accepted_at IS NULL AND ended_at IS NULL;
                """, ("@me", me.AccountId), ("@k", key), ("@m", mac), ("@p", priv), ("@id", invite.Id));
            if (done == 0) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        }
        catch (SqlException e) when (e.Number is 2601 or 2627) { await Fail(ctx, StatusCodes.Status409Conflict, "Twoje konto już pomaga tej osobie."); return; }
        await NoteAsync(connection, tx, invite.Person, "accepted", invite.Id, null, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>A helper stops helping. The person sees that one is missing; the parts of the others stay good.</summary>
    private static async Task LeaveHelpingAsync(HttpContext ctx, Db db, Guid id)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        var person = (await RowsAsync(connection, null, ct, "SELECT account_id FROM app.recovery_helper WHERE id = @id AND helper_account_id = @me AND ended_at IS NULL;", ("@id", id), ("@me", me.AccountId))).SingleOrDefault();
        if (person?[0] is not Guid account) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryGone); return; }
        var done = await RunAsync(connection, tx, ct, """
            UPDATE app.recovery_helper SET ended_at = SYSDATETIMEOFFSET(), share_sealed = NULL, card_sealed = NULL, private_sealed = NULL
            WHERE id = @id AND helper_account_id = @me AND ended_at IS NULL;
            """, ("@id", id), ("@me", me.AccountId));
        if (done == 0) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        /* What this helper agreed to goes with them; a request nobody else agreed to is over. */
        await RunAsync(connection, tx, ct, "UPDATE app.recovery_consent SET for_device = NULL WHERE helper_id = @id;", ("@id", id));
        await RunAsync(connection, tx, ct, """
            UPDATE r SET ended_at = SYSDATETIMEOFFSET() FROM app.recovery_request r
            WHERE r.account_id = @a AND r.ended_at IS NULL AND NOT EXISTS (SELECT 1 FROM app.recovery_consent c WHERE c.request_id = r.id AND c.for_device IS NOT NULL);
            """, ("@a", account));
        await NoteAsync(connection, tx, account, "left", id, null, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }
}
