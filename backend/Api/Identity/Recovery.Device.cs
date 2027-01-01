using System.Collections.Concurrent;
using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0174 — the request itself: a helper asks, a second one agrees, the person can object, the new device finishes. See Recovery.cs.
///
/// <para>
/// WHAT GOES OUT WHEN. The box and the parts leave the service only for the device, only after the waiting time, only with two different helpers, only while
/// nobody objected, and only until it was used. Before that the answer says how far it is, and nothing else.
/// </para>
/// </summary>
public static partial class Auth
{
    private const int DeviceHours = 24;
    private const int DevicesFromOneAddress = 20;
    private const int DevicesAtMost = 20000;
    private static readonly ConcurrentDictionary<string, List<DateTimeOffset>> DevicesAsked = new();

    public sealed record NewDeviceRequest(string? Number, string? PublicKey, string? SecretSha256);
    public sealed record DeviceRequest(string? Number, string? Secret);
    public sealed record AskRequest(string? HelperId, string? Number, string? ForDevice, string? SignInKeyBase64Url);
    public sealed record AgreeRecoveryRequest(string? Number, string? ForDevice, string? SignInKeyBase64Url);
    public sealed record FinishRequest(string? Number, string? Secret, string? RequestId, string? OwnSaltBase64Url, string? SignInKeyBase64Url, string? OwnMasterSealedBase64Url, string? Signature);
    public sealed record ChangePasswordRequest(string? OldSignInKeyBase64Url, string? OldPasswordKeyBase64Url, string? OwnSaltBase64Url, string? SignInKeyBase64Url, string? OwnMasterSealedBase64Url);

    private static bool IsNumber(string? text) => text is { Length: 16 } && text.All(c => c is >= '0' and <= '9');

    /* -- The new device ---------------------------------------------------------------------------------------------------------- */

    /// <summary>One connection has a whole /64 of IPv6 addresses: counted as one.</summary>
    private static string NetOf(System.Net.IPAddress? from)
    {
        if (from is null) return "";
        if (from.IsIPv4MappedToIPv6) from = from.MapToIPv4();
        return from.AddressFamily == System.Net.Sockets.AddressFamily.InterNetworkV6 ? Convert.ToHexString(from.GetAddressBytes(), 0, 8) : from.ToString();
    }

    private static bool TooManyDevices(string from)
    {
        var now = DateTimeOffset.UtcNow;
        if (DevicesAsked.Count > 2000)
            foreach (var (key, had) in DevicesAsked) lock (had) if (had.Count == 0 || had[^1] < now.AddHours(-1)) DevicesAsked.TryRemove(key, out _);
        var times = DevicesAsked.GetOrAdd(from, _ => []);
        lock (times)
        {
            times.RemoveAll(t => t < now.AddHours(-1));
            if (times.Count >= DevicesFromOneAddress) return true;
            times.Add(now);
            return false;
        }
    }

    /// <summary>It names nobody: a stranger with a device has a number that leads nowhere until a helper types it.</summary>
    private static async Task NewDeviceAsync(HttpContext ctx, Db db, NewDeviceRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        if (!await RecoveryReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere); return; }
        if (!IsNumber(body.Number) || !TryP256(body.PublicKey, out var key) || !TryBytes(body.SecretSha256, 32, 32, out var secret))
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne dane urządzenia."); return; }
        if (TooManyDevices(NetOf(ctx.Connection.RemoteIpAddress))) { await Fail(ctx, StatusCodes.Status429TooManyRequests, "Za dużo prób. Spróbuj za godzinę."); return; }

        await RunAsync(connection, null, ct, """
            DELETE d FROM app.recovery_device d WHERE d.expires_at < SYSDATETIMEOFFSET() AND NOT EXISTS (SELECT 1 FROM app.recovery_request r WHERE r.device_number = d.number);
            """);
        var open = await RowsAsync(connection, null, ct, "SELECT COUNT(*) FROM app.recovery_device d WHERE NOT EXISTS (SELECT 1 FROM app.recovery_request r WHERE r.device_number = d.number);");
        /* Full: the oldest ones nobody typed go. Refusing would let strangers stop everybody. */
        if ((int)open[0][0]! >= DevicesAtMost)
            await RunAsync(connection, null, ct, """
                DELETE FROM app.recovery_device WHERE number IN (SELECT TOP 200 d.number FROM app.recovery_device d
                 WHERE NOT EXISTS (SELECT 1 FROM app.recovery_request r WHERE r.device_number = d.number) ORDER BY d.created_at);
                """);
        try
        {
            await RunAsync(connection, null, ct, $"""
                INSERT INTO app.recovery_device (number, public_key, secret_sha256, created_at, expires_at)
                VALUES (@n, @k, @s, SYSDATETIMEOFFSET(), DATEADD(hour, {DeviceHours}, SYSDATETIMEOFFSET()));
                """, ("@n", body.Number), ("@k", key), ("@s", secret));
        }
        catch (SqlException e) when (e.Number is 2601 or 2627) { await Fail(ctx, StatusCodes.Status409Conflict, "Spróbuj jeszcze raz."); return; }
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    private sealed record Waiting(Guid Request, Guid Account, Guid Set, byte[] DeviceKey, bool Objected, bool Finished, bool Ended, bool Due, DateTimeOffset Effective, int Agreed);

    /// <summary>The request of a device that knows its secret. <c>Known</c> false: no such device. The time is compared by the database.</summary>
    private static async Task<(bool Known, bool Expired, Waiting? Request)> DeviceAsync(SqlConnection connection, SqlTransaction? tx, string? number, string? secret, CancellationToken ct)
    {
        if (!IsNumber(number) || !TryDecode(secret, 32, out var bytes)) return (false, false, null);
        var device = (await RowsAsync(connection, tx, ct, "SELECT secret_sha256, public_key, CASE WHEN expires_at < SYSDATETIMEOFFSET() THEN 1 ELSE 0 END FROM app.recovery_device WHERE number = @n;", ("@n", number))).SingleOrDefault();
        if (device is null || !CryptographicOperations.FixedTimeEquals(SHA256.HashData(bytes), (byte[])device[0]!)) return (false, false, null);
        /* Only helpers who are still helpers of this very set count. */
        var r = (await RowsAsync(connection, tx, ct, $"""
            SELECT r.id, r.account_id, r.set_id, r.objected_at, r.finished_at, CASE WHEN {StillOpen} THEN NULL ELSE 1 END, r.effective_at, CASE WHEN r.effective_at <= SYSDATETIMEOFFSET() THEN 1 ELSE 0 END,
                   (SELECT COUNT(DISTINCT h.helper_account_id) FROM app.recovery_consent c JOIN app.recovery_helper h ON h.id = c.helper_id
                      JOIN app.account ha ON ha.id = h.helper_account_id AND ha.disabled_at IS NULL
                     WHERE c.request_id = r.id AND c.for_device IS NOT NULL AND h.ended_at IS NULL AND h.set_id = r.set_id AND h.helper_account_id <> r.account_id)
            FROM app.recovery_request r WHERE r.device_number = @n;
            """, ("@n", number))).SingleOrDefault();
        return (true, (int)device[2]! == 1, r is null ? null : new Waiting((Guid)r[0]!, (Guid)r[1]!, (Guid)r[2]!, (byte[])device[1]!, r[3] is not null, r[4] is not null, r[5] is not null,
            (int)r[7]! == 1, (DateTimeOffset)r[6]!, (int)r[8]!));
    }

    private static string StateOf(Waiting r) =>
        r.Objected ? "objected" : r.Finished ? "used" : r.Ended ? "ended" : r.Agreed < HelpersNeeded ? "asked" : r.Due ? "ready" : "waiting";

    private static async Task DeviceStateAsync(HttpContext ctx, Db db, DeviceRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        if (!await RecoveryReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere); return; }
        var (known, expired, request) = await DeviceAsync(connection, null, body.Number, body.Secret, ct);
        if (!known) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        if (request is null) { await ctx.Response.WriteAsJsonAsync(new { state = expired ? "expired" : "new" }); return; }

        var state = StateOf(request);
        if (state != "ready")
        {
            await ctx.Response.WriteAsJsonAsync(new { state, effectiveAt = request.Effective, agreed = request.Agreed, needed = HelpersNeeded });
            return;
        }

        /* From here on the device can open the key. So it happens under the lock, after looking once more, and the record says when it was first. */
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, request.Account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        request = (await DeviceAsync(connection, tx, body.Number, body.Secret, ct)).Request;
        if (request is null || StateOf(request) != "ready") { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        if ((await RowsAsync(connection, tx, ct, "SELECT sequence FROM app.recovery_record WHERE account_id = @a AND request_id = @r AND kind = N'opened';", ("@a", request.Account), ("@r", request.Request))).Count == 0)
            await NoteAsync(connection, tx, request.Account, "opened", null, request.Request, ct);

        var box = (await RowsAsync(connection, tx, ct, """
            SELECT s.box_sealed, a.login_id, a.person_role_id, r.sign_private_sealed FROM app.recovery_set s JOIN app.account a ON a.id = s.account_id AND a.disabled_at IS NULL
            JOIN app.role r ON r.id = a.person_role_id WHERE s.id = @s AND s.ended_at IS NULL;
            """, ("@s", request.Set))).SingleOrDefault();
        if (box is null) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        var parts = await RowsAsync(connection, tx, ct, """
            SELECT c.helper_id, h.place, c.for_device FROM app.recovery_consent c JOIN app.recovery_helper h ON h.id = c.helper_id AND h.ended_at IS NULL AND h.set_id = @s
            WHERE c.request_id = @r AND c.for_device IS NOT NULL ORDER BY c.at;
            """, ("@r", request.Request), ("@s", request.Set));
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new
        {
            state, effectiveAt = request.Effective, agreed = request.Agreed, needed = HelpersNeeded,
            requestId = Ids.ToText(request.Request), setId = Ids.ToText(request.Set), accountId = Ids.ToText(request.Account),
            loginId = box[1], rootRoleId = Id(box[2]), signPrivateSealed = B(box[3]), boxSealed = B(box[0]),
            parts = parts.Select(p => new { helperId = Id(p[0]), place = p[1], forDevice = B(p[2]) }).ToArray()
        });
    }

    /// <summary>What the new device signs with the key of the account: it has really opened the master key, and it means exactly this new password.</summary>
    internal static CanonicalJson FinishStatement(Guid request, Guid account, byte[] deviceKey, byte[] ownSalt, byte[] signInKey, byte[] ownMaster) => CanonicalJson.O(
        ("accountId", CanonicalJson.G(account)),
        ("device", CanonicalJson.Hex(SHA256.HashData(deviceKey))),
        ("kind", CanonicalJson.S("recovery-finish")),
        ("master", CanonicalJson.Hex(SHA256.HashData(ownMaster))),
        ("requestId", CanonicalJson.G(request)),
        ("salt", CanonicalJson.Hex(ownSalt)),
        ("signIn", CanonicalJson.Hex(SHA256.HashData(signInKey))),
        ("v", CanonicalJson.I(1)));

    private static async Task FinishAsync(HttpContext ctx, Db db, FinishRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        if (!await RecoveryReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere); return; }
        if (!TryId(body.RequestId, out var requestId) || !TryDecode(body.OwnSaltBase64Url, Password.SaltBytes, out var salt) || !TryDecode(body.SignInKeyBase64Url, Password.OutputBytes, out var key)
            || !TryDecode(body.OwnMasterSealedBase64Url, SealedKeyBytes, out var master) || !TryBytes(body.Signature, 256, 1024, out var signature))
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne dane."); return; }
        try
        {
            var (_, _, first) = await DeviceAsync(connection, null, body.Number, body.Secret, ct);
            if (first is null || first.Request != requestId) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }

            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            if (!await LockAsync(connection, tx, first.Account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
            /* Everything once more, now that nobody else can change it. */
            var (_, _, request) = await DeviceAsync(connection, tx, body.Number, body.Secret, ct);
            if (request is null || StateOf(request) != "ready")
            { await Fail(ctx, StatusCodes.Status409Conflict, request is { Ended: false } ? "Jeszcze nie można. Trzeba poczekać." : RecoveryOver); return; }

            var account = (await RowsAsync(connection, tx, ct, "SELECT a.login_id, r.sign_public_key FROM app.account a JOIN app.role r ON r.id = a.person_role_id WHERE a.id = @id;", ("@id", request.Account))).SingleOrDefault();
            if (account?[1] is not byte[] spki || !SignedBy(spki, Canonical.Hash(FinishStatement(request.Request, request.Account, request.DeviceKey, salt, key, master)), signature))
            { await Fail(ctx, StatusCodes.Status403Forbidden, "To nie otwiera tego konta."); return; }

            await NewPasswordAsync(connection, tx, request.Account, salt, key, master, ct);
            await EndEverythingAsync(connection, tx, request.Account, ct);
            await RunAsync(connection, tx, ct, "UPDATE app.recovery_request SET finished_at = SYSDATETIMEOFFSET(), ended_at = SYSDATETIMEOFFSET() WHERE id = @r;", ("@r", request.Request));
            await EndSetAsync(connection, tx, request.Account, keepHelpers: false, ct);
            await NoteAsync(connection, tx, request.Account, "finished", null, request.Request, ct);
            await StartSessionAsync(ctx, connection, request.Account, tx);
            await tx.CommitAsync(ct);
            await ctx.Response.WriteAsJsonAsync(WhoReply(request.Account, (string)account[0]!, null, new OwnState(true, master), false, Keeping.Kept));
        }
        finally { CryptographicOperations.ZeroMemory(key); }
    }

    private static bool SignedBy(byte[] spki, byte[] hash, byte[] signature)
    {
        try
        {
            using var rsa = RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(spki, out _);
            return LedgerEntry.Verify(rsa, hash, signature);
        }
        catch (CryptographicException) { return false; }
    }

    /// <summary>The new password, always with own keys; the first way of signing in ends with it, or the old password would still open it.</summary>
    private static async Task NewPasswordAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, byte[] salt, byte[] signInKey, byte[] master, CancellationToken ct)
    {
        var loginSalt = Password.NewSalt();
        var done = await RunAsync(connection, tx, ct, """
            UPDATE app.account SET own_salt = @salt, own_login_salt = @ls, own_login_verifier = @v, own_master_sealed = @m, own_since = ISNULL(own_since, SYSDATETIMEOFFSET()),
                   password_salt = NULL, login_salt = NULL, login_verifier = NULL, master_key_sealed = NULL
            WHERE id = @id;
            """, ("@salt", salt), ("@ls", loginSalt), ("@v", Password.DeriveLoginVerifier(signInKey, loginSalt)), ("@m", master), ("@id", accountId));
        if (done != 1) throw new InvalidOperationException("The account is gone.");
    }

    /// <summary>All sessions and all kept keys. Only together with <see cref="EndEverythingAsync"/>.</summary>
    private static Task EndSessionsAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, CancellationToken ct) =>
        RunAsync(connection, tx, ct, """
            UPDATE app.session SET revoked_at = SYSDATETIMEOFFSET() WHERE account_id = @id AND revoked_at IS NULL;
            DELETE FROM app.account_key WHERE account_id = @id;
            """, ("@id", accountId));

    /// <summary>After getting back in and after a new password: also what was connected to the account and could go on reading without a password.</summary>
    private static async Task EndEverythingAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, CancellationToken ct)
    {
        await EndSessionsAsync(connection, tx, accountId, ct);
        await RunAsync(connection, tx, ct, """
            DELETE FROM app.notify_device WHERE account_id = @id;
            IF OBJECT_ID(N'app.phone_share_device', N'U') IS NOT NULL
                EXEC sp_executesql N'UPDATE app.phone_share SET device_id = NULL WHERE device_id IN (SELECT id FROM app.phone_share_device WHERE account_id = @id);
                                     DELETE FROM app.phone_share_device WHERE account_id = @id;', N'@id uniqueidentifier', @id = @id;
            IF OBJECT_ID(N'app.ai_oauth_grant', N'U') IS NOT NULL
                EXEC sp_executesql N'DELETE FROM app.ai_oauth_grant WHERE account_id = @id;', N'@id uniqueidentifier', @id = @id;
            IF OBJECT_ID(N'app.ai_mcp_connection', N'U') IS NOT NULL
                EXEC sp_executesql N'DELETE FROM app.ai_mcp_connection WHERE account_id = @id;', N'@id uniqueidentifier', @id = @id;
            IF OBJECT_ID(N'app.ai_access', N'U') IS NOT NULL
                EXEC sp_executesql N'DELETE FROM app.ai_access WHERE account_id = @id;', N'@id uniqueidentifier', @id = @id;
            """, ("@id", accountId));
    }

    /* -- The helpers ------------------------------------------------------------------------------------------------------------- */

    /// <summary>The public key behind sixteen digits. The browser of the helper computes the digits again and refuses a key that does not belong to them.</summary>
    private static async Task DeviceKeyAsync(HttpContext ctx, Db db, string number)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var helps = await RowsAsync(connection, null, ctx.RequestAborted, "SELECT COUNT(*) FROM app.recovery_helper WHERE helper_account_id = @me AND share_sealed IS NOT NULL AND ended_at IS NULL;", ("@me", me.AccountId));
        var key = IsNumber(number) && (int)helps[0][0]! > 0
            ? await RowsAsync(connection, null, ctx.RequestAborted, $"""
                SELECT d.public_key FROM app.recovery_device d WHERE d.number = @n
                 AND (d.expires_at > SYSDATETIMEOFFSET() OR EXISTS (SELECT 1 FROM app.recovery_request r WHERE r.device_number = d.number AND {StillOpen}));
                """, ("@n", number)) : [];
        if (key.Count == 0) { await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma takiego numeru. Sprawdź cyfry na nowym urządzeniu."); return; }
        await ctx.Response.WriteAsJsonAsync(new { publicKey = B(key[0][0]) });
    }

    /// <summary>A helper begins. They have typed the digits of the new device, so this is their agreement too.</summary>
    private static async Task AskAsync(HttpContext ctx, Db db, AskRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        if (!TryId(body.HelperId, out var helperId) || !IsNumber(body.Number) || !TryBytes(body.ForDevice, 64, 512, out var part)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna prośba."); return; }
        var person = (await RowsAsync(connection, null, ct, "SELECT account_id FROM app.recovery_helper WHERE id = @h AND helper_account_id = @me AND ended_at IS NULL AND share_sealed IS NOT NULL;",
            ("@h", helperId), ("@me", me.AccountId))).SingleOrDefault();
        if (person?[0] is not Guid account) { await Fail(ctx, StatusCodes.Status403Forbidden, RecoveryGone); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryGone); return; }
        var set = (await RowsAsync(connection, tx, ct, """
            SELECT s.id, s.wait_days FROM app.recovery_set s JOIN app.recovery_helper h ON h.set_id = s.id
            WHERE h.id = @h AND h.helper_account_id = @me AND h.ended_at IS NULL AND h.share_sealed IS NOT NULL AND s.account_id = @a AND s.ended_at IS NULL;
            """, ("@h", helperId), ("@me", me.AccountId), ("@a", account))).SingleOrDefault();
        if (set is null) { await Fail(ctx, StatusCodes.Status403Forbidden, RecoveryGone); return; }
        if (!await PasswordIsAsync(connection, tx, me.AccountId, body.SignInKeyBase64Url, null, ct)) { await Fail(ctx, StatusCodes.Status403Forbidden, WrongPassword); return; }
        await ExpireAsync(connection, tx, account, ct);
        /* One helper alone can neither flood the person nor keep the place taken: after a request that led nowhere somebody else begins. */
        if ((await RowsAsync(connection, tx, ct, $"SELECT id FROM app.recovery_request WHERE account_id = @a AND by_helper_id = @h AND finished_at IS NULL AND ended_at > DATEADD(day, -{AskAgainDays}, SYSDATETIMEOFFSET());", ("@a", account), ("@h", helperId))).Count > 0)
        { await tx.CommitAsync(ct); await Fail(ctx, StatusCodes.Status409Conflict, "Twoja ostatnia prośba skończyła się niedawno. Teraz musi zacząć inny pomocnik."); return; }
        if ((await RowsAsync(connection, tx, ct, "SELECT id FROM app.recovery_request WHERE account_id = @a AND ended_at IS NULL;", ("@a", account))).Count > 0)
        { await Fail(ctx, StatusCodes.Status409Conflict, "Dla tej osoby jest już otwarta prośba."); return; }
        if ((await RowsAsync(connection, tx, ct, "SELECT number FROM app.recovery_device WHERE number = @n AND expires_at > SYSDATETIMEOFFSET();", ("@n", body.Number))).Count == 0)
        { await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma takiego numeru. Sprawdź cyfry na nowym urządzeniu."); return; }

        var id = Ids.NewId();
        try
        {
            await RunAsync(connection, tx, ct, """
                DECLARE @now datetimeoffset(7) = SYSDATETIMEOFFSET();
                INSERT INTO app.recovery_request (id, account_id, set_id, by_helper_id, device_number, asked_at, effective_at) VALUES (@id, @a, @s, @h, @n, @now, DATEADD(day, @w, @now));
                INSERT INTO app.recovery_consent (request_id, helper_id, for_device, at) VALUES (@id, @h, @p, @now);
                """, ("@id", id), ("@a", account), ("@s", set[0]), ("@h", helperId), ("@n", body.Number), ("@w", set[1]), ("@p", part));
        }
        catch (SqlException e) when (e.Number is 2601 or 2627) { await Fail(ctx, StatusCodes.Status409Conflict, "Ten numer był już użyty. Zacznij na nowym urządzeniu od początku."); return; }
        await NoteAsync(connection, tx, account, "asked", helperId, id, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id) });
    }

    private static async Task AgreeRecoveryAsync(HttpContext ctx, Db db, Guid id, AgreeRecoveryRequest body)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        if (!IsNumber(body.Number) || !TryBytes(body.ForDevice, 64, 512, out var part)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna zgoda."); return; }
        var found = (await RowsAsync(connection, null, ct, "SELECT account_id FROM app.recovery_request WHERE id = @r;", ("@r", id))).SingleOrDefault();
        if (found?[0] is not Guid account) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        var mine = (await RowsAsync(connection, tx, ct, $"""
            SELECT h.id, r.device_number, CASE WHEN {StillOpen} THEN NULL ELSE 1 END FROM app.recovery_request r JOIN app.recovery_helper h ON h.set_id = r.set_id
            WHERE r.id = @r AND h.helper_account_id = @me AND h.ended_at IS NULL AND h.share_sealed IS NOT NULL;
            """, ("@r", id), ("@me", me.AccountId))).SingleOrDefault();
        if (mine is null) { await Fail(ctx, StatusCodes.Status403Forbidden, RecoveryGone); return; }
        if (!await PasswordIsAsync(connection, tx, me.AccountId, body.SignInKeyBase64Url, null, ct)) { await Fail(ctx, StatusCodes.Status403Forbidden, WrongPassword); return; }
        if (mine[2] is not null) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        if ((string)mine[1]! != body.Number) { await Fail(ctx, StatusCodes.Status409Conflict, "Te cyfry nie należą do tej prośby. Porównaj je jeszcze raz z tą osobą."); return; }
        try
        {
            await RunAsync(connection, tx, ct, "INSERT INTO app.recovery_consent (request_id, helper_id, for_device, at) VALUES (@r, @h, @p, SYSDATETIMEOFFSET());", ("@r", id), ("@h", mine[0]), ("@p", part));
        }
        catch (SqlException e) when (e.Number is 2601 or 2627) { await Fail(ctx, StatusCodes.Status409Conflict, "Twoja zgoda już tu jest. Liczy się raz."); return; }
        await NoteAsync(connection, tx, account, "agreed", (Guid)mine[0]!, id, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>One press of the person, on any device that is signed in: the request is over for good, and the parts that lay ready are gone.</summary>
    private static async Task ObjectRecoveryAsync(HttpContext ctx, Db db, Guid id)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, me.AccountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var done = await RunAsync(connection, tx, ct, "UPDATE app.recovery_request SET objected_at = SYSDATETIMEOFFSET(), ended_at = SYSDATETIMEOFFSET() WHERE id = @r AND account_id = @me AND ended_at IS NULL;",
            ("@r", id), ("@me", me.AccountId));
        if (done == 0) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        await RunAsync(connection, tx, ct, "UPDATE app.recovery_consent SET for_device = NULL WHERE request_id = @r;", ("@r", id));
        await NoteAsync(connection, tx, me.AccountId, "objected", null, id, ct);
        var opened = await RowsAsync(connection, tx, ct, "SELECT sequence FROM app.recovery_record WHERE account_id = @a AND request_id = @r AND kind = N'opened';", ("@a", me.AccountId), ("@r", id));
        await tx.CommitAsync(ct);
        /* late: the waiting time was over and the other device had already been given what opens the key. It never gets in with it, but the person must know. */
        await ctx.Response.WriteAsJsonAsync(new { ok = true, late = opened.Count > 0 });
    }

    /// <summary>Requests the clock has ended get their end written down.</summary>
    private static async Task ExpireAsync(SqlConnection connection, SqlTransaction tx, Guid accountId, CancellationToken ct)
    {
        foreach (var row in await RowsAsync(connection, tx, ct, $"SELECT r.id FROM app.recovery_request r WHERE r.account_id = @a AND r.ended_at IS NULL AND NOT {StillOpen};", ("@a", accountId)))
        {
            await EndRequestAsync(connection, tx, (Guid)row[0]!, ct);
            await NoteAsync(connection, tx, accountId, "expired", null, (Guid)row[0]!, ct);
        }
    }

    private static Task EndRequestAsync(SqlConnection connection, SqlTransaction tx, Guid request, CancellationToken ct) => RunAsync(connection, tx, ct, """
        UPDATE app.recovery_request SET ended_at = SYSDATETIMEOFFSET() WHERE id = @r AND ended_at IS NULL;
        UPDATE app.recovery_consent SET for_device = NULL WHERE request_id = @r;
        """, ("@r", request));

    /// <summary>A helper takes the agreement back (the new device was lost, or there is a doubt). Without any agreement left the request is over. Agreeing again is not possible.</summary>
    private static async Task WithdrawRecoveryAsync(HttpContext ctx, Db db, Guid id)
    {
        if (await EnterAsync(ctx, db) is not { } me) return;
        await using var connection = me.Connection;
        var ct = ctx.RequestAborted;
        var found = (await RowsAsync(connection, null, ct, "SELECT account_id FROM app.recovery_request WHERE id = @r;", ("@r", id))).SingleOrDefault();
        if (found?[0] is not Guid account) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        if (!await LockAsync(connection, tx, account, ct)) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        var mine = (await RowsAsync(connection, tx, ct, """
            SELECT c.helper_id FROM app.recovery_consent c JOIN app.recovery_helper h ON h.id = c.helper_id JOIN app.recovery_request r ON r.id = c.request_id
            WHERE c.request_id = @r AND h.helper_account_id = @me AND c.for_device IS NOT NULL AND r.ended_at IS NULL;
            """, ("@r", id), ("@me", me.AccountId))).SingleOrDefault();
        if (mine is null) { await Fail(ctx, StatusCodes.Status409Conflict, RecoveryOver); return; }
        await RunAsync(connection, tx, ct, "UPDATE app.recovery_consent SET for_device = NULL WHERE request_id = @r AND helper_id = @h;", ("@r", id), ("@h", mine[0]));
        await NoteAsync(connection, tx, account, "withdrawn", (Guid)mine[0]!, id, ct);
        if ((await RowsAsync(connection, tx, ct, "SELECT helper_id FROM app.recovery_consent WHERE request_id = @r AND for_device IS NOT NULL;", ("@r", id))).Count == 0) await EndRequestAsync(connection, tx, id, ct);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>The new device itself gives up ("Start again"): its own request ends, so that another device can begin.</summary>
    private static async Task CancelDeviceAsync(HttpContext ctx, Db db, DeviceRequest body)
    {
        var ct = ctx.RequestAborted;
        await using var connection = await db.OpenAsync(ct);
        if (!await RecoveryReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere); return; }
        var (known, _, first) = await DeviceAsync(connection, null, body.Number, body.Secret, ct);
        if (!known) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryGone); return; }
        if (first is null)
            await RunAsync(connection, null, ct, "DELETE d FROM app.recovery_device d WHERE d.number = @n AND NOT EXISTS (SELECT 1 FROM app.recovery_request r WHERE r.device_number = d.number);", ("@n", body.Number));
        else
        {
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            if (await LockAsync(connection, tx, first.Account, ct)
                && (await RowsAsync(connection, tx, ct, "SELECT id FROM app.recovery_request WHERE id = @r AND ended_at IS NULL;", ("@r", first.Request))).Count == 1)
            {
                await EndRequestAsync(connection, tx, first.Request, ct);
                await NoteAsync(connection, tx, first.Account, "withdrawn", null, first.Request, ct);
            }
            await tx.CommitAsync(ct);
        }
        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /* -- A new password with the old one -------------------------------------------------------------------------------------------- */

    /// <summary>Works without 0174 too (then without a line in the record). The new password always gets own keys; every other session ends.</summary>
    private static async Task ChangePasswordAsync(HttpContext ctx, Db db, ChangePasswordRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ct);
        if (!await OwnKeys.ReadyAsync(connection, ct)) { await Fail(ctx, StatusCodes.Status404NotFound, RecoveryNotHere); return; }
        if (!TryDecode(body.OwnSaltBase64Url, Password.SaltBytes, out var salt) || !TryDecode(body.SignInKeyBase64Url, Password.OutputBytes, out var key) || !TryDecode(body.OwnMasterSealedBase64Url, SealedKeyBytes, out var master))
        { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne dane."); return; }
        try
        {
            var accountId = who.Value.AccountId;
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
            if (!await LockAsync(connection, tx, accountId, ct)) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
            if (!await PasswordIsAsync(connection, tx, accountId, body.OldSignInKeyBase64Url, body.OldPasswordKeyBase64Url, ct)) { await Fail(ctx, StatusCodes.Status403Forbidden, WrongPassword); return; }
            await NewPasswordAsync(connection, tx, accountId, salt, key, master, ct);
            await EndEverythingAsync(connection, tx, accountId, ct);
            if (await RecoveryReadyAsync(connection, ct, tx))
            {
                /* Whoever knows the password has not forgotten it: an open request is answered with that. */
                foreach (var row in await RowsAsync(connection, tx, ct, "SELECT id FROM app.recovery_request WHERE account_id = @a AND ended_at IS NULL;", ("@a", accountId)))
                {
                    await RunAsync(connection, tx, ct, "UPDATE app.recovery_request SET objected_at = SYSDATETIMEOFFSET(), ended_at = SYSDATETIMEOFFSET() WHERE id = @r; UPDATE app.recovery_consent SET for_device = NULL WHERE request_id = @r;", ("@r", row[0]));
                    await NoteAsync(connection, tx, accountId, "objected", null, (Guid)row[0]!, ct);
                }
                await NoteAsync(connection, tx, accountId, "password", null, null, ct);
            }
            await StartSessionAsync(ctx, connection, accountId, tx);
            await tx.CommitAsync(ct);
            await ctx.Response.WriteAsJsonAsync(WhoReply(accountId, who.Value.LoginId, null, new OwnState(true, master), false, await Keeping.ModeOfAsync(connection, accountId, ct)));
        }
        finally { CryptographicOperations.ZeroMemory(key); }
    }
}
