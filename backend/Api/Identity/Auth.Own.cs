using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// EIGENE SCHLÜSSEL (0154) — anmelden, anlegen und umziehen, ohne dass der Dienst den Schlüssel zum Hauptschlüssel sieht.
///
/// <code>
///   OwnKey    = Argon2id(Passwort, own_salt)            (im Browser)
///   SignInKey = HKDF(OwnKey, "recreatio:v1:sign-in")    → kommt hierher, wird gegen own_login_verifier geprüft
///   OpenKey   = HKDF(OwnKey, "recreatio:v1:open")       → bleibt im Browser; own_master_sealed liegt darunter
/// </code>
///
/// <para>
/// <b>Derselbe Hauptschlüssel, dieselbe Wurzelrolle.</b> Die zweite Hülle enthält denselben Hauptschlüssel wie
/// <c>master_key_sealed</c>; alles darunter bleibt, wie es ist. Solange die erste Art eines Kontos offen ist, meldet es
/// sich auch dort an (ältere Fassungen von Seite und App).
/// </para>
///
/// <para>
/// <b>Der Umzug</b> (<c>POST /auth/own-keys</c>) braucht eine Sitzung, den PasswordKey als Nachweis und den Schalter
/// <see cref="OwnKeys.ConfigKey"/>. Geschrieben wird in EINEM <c>UPDATE … WHERE own_login_verifier IS NULL</c>: zwei
/// Geräte zugleich — das erste gewinnt, das zweite bekommt 409 mit dem, was steht, und übernimmt es.
/// </para>
/// </summary>
public static partial class Auth
{
    /// <summary>Die Wurzelrolle, im Browser gemacht: zwei RSA-4096-Paare, die privaten Hälften unter dem Wurzelschlüssel.</summary>
    public sealed record OwnRoot(
        string RoleId, string WrapPublicKeyBase64Url, string SignPublicKeyBase64Url,
        string WrapPrivateSealedBase64Url, string SignPrivateSealedBase64Url);

    public sealed record MoveRequest(
        string? PasswordKeyBase64Url, string? OwnSaltBase64Url, string? SignInKeyBase64Url, string? OwnMasterSealedBase64Url);

    /// <summary>Was der Browser über die eigenen Schlüssel eines Kontos wissen muss.</summary>
    private readonly record struct OwnState(bool Ready, byte[]? Master);

    /// <summary>Header 20 + Nonce 12 + 32 Byte + Tag 16.</summary>
    private const int SealedKeyBytes = 80;

    private static async Task<OwnState> OwnStateAsync(SqlConnection connection, Guid accountId, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (!await OwnKeys.ReadyAsync(connection, ct, tx)) return new(false, null);
        await using var cmd = new SqlCommand("SELECT own_master_sealed FROM app.account WHERE id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", accountId);
        return new(true, await cmd.ExecuteScalarAsync(ct) is byte[] master ? master : null);
    }

    /// <summary>
    /// Die eine Antwort von Anmelden, Anlegen, Umziehen und <c>/session</c>.
    /// <c>masterKeySealed</c> fehlt (null), wenn das Konto keine erste Art hat; <c>ownMasterSealed</c>, wenn es keine
    /// eigenen Schlüssel hat. <c>mayMove</c>: der Browser zieht das Konto um, solange er das Passwort hält.
    /// </summary>
    private static object WhoReply(Guid accountId, string loginId, byte[]? masterSealed, OwnState own, bool mayMove, string keeping) => new
    {
        accountId = Ids.ToText(accountId),
        loginId,
        masterKeySealed = masterSealed is null || masterSealed.Length == 0 ? null : Base64Url.Encode(masterSealed),
        ownMasterSealed = own.Master is null ? null : Base64Url.Encode(own.Master),
        ownKeys = own.Master is not null,
        mayMove,
        keyKeeping = keeping
    };

    /* -- Anmelden mit dem SignInKey ------------------------------------------------- */

    private static async Task LoginOwnAsync(HttpContext ctx, Db db, string name, string signInKeyText)
    {
        if (!TryDecode(signInKeyText, Password.OutputBytes, out var signInKey))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz logowania.");
            return;
        }

        try
        {
            await using var connection = await db.OpenAsync(ctx.RequestAborted);

            var accountId = Guid.Empty;
            byte[]? loginSalt = null, verifier = null, masterSealed = null, ownMaster = null;
            var disabled = false;
            var keeping = Keeping.Kept;

            if (await OwnKeys.ReadyAsync(connection, ctx.RequestAborted))
            {
                await using var cmd = new SqlCommand("""
                    SELECT id, own_login_salt, own_login_verifier, master_key_sealed, own_master_sealed, disabled_at, key_keeping
                    FROM app.account WHERE login_id = @n;
                    """, connection);
                cmd.Parameters.AddWithValue("@n", name);

                await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
                if (await reader.ReadAsync(ctx.RequestAborted))
                {
                    accountId = reader.GetGuid(0);
                    loginSalt = reader.IsDBNull(1) ? null : (byte[])reader[1];
                    verifier = reader.IsDBNull(2) ? null : (byte[])reader[2];
                    masterSealed = reader.IsDBNull(3) ? null : (byte[])reader[3];
                    ownMaster = reader.IsDBNull(4) ? null : (byte[])reader[4];
                    disabled = !reader.IsDBNull(5);
                    keeping = reader.GetString(6);
                }
            }

            // Dieselbe Antwort und derselbe Aufwand wie bei der ersten Art, wenn es den Namen (so) nicht gibt.
            var ok = loginSalt is not null && verifier is not null && ownMaster is not null
                ? Password.VerifyLogin(signInKey, loginSalt, verifier)
                : Decoy(signInKey, name);

            /* 2026-12-30 — blocked by the operator: said only to somebody who knows the password. */
            if (ok && disabled) { await Reports.AccountBlockedAsync(ctx); return; }
            if (!ok || disabled)
            {
                await Fail(ctx, StatusCodes.Status401Unauthorized, "Nazwa konta albo hasło się nie zgadza.");
                return;
            }

            if (!await StartCheckedSessionAsync(ctx, connection, accountId, "own_login_verifier", verifier!)) return;
            await ctx.Response.WriteAsJsonAsync(WhoReply(accountId, name, masterSealed, new OwnState(true, ownMaster), false, keeping));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(signInKey);
        }
    }

    /* -- Anlegen mit eigenen Schlüsseln ------------------------------------------------ */

    /// <summary>
    /// Der Browser hat alles gemacht: die Kontokennung, den Hauptschlüssel (nur seine Hülle kommt), die Wurzelrolle.
    /// Der Dienst prüft die Form, schreibt Konto und Rolle zusammen und hat danach nichts, was sie öffnet.
    /// </summary>
    private static async Task RegisterOwnAsync(HttpContext ctx, Db db, IConfiguration config, string name, RegisterRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OwnKeys.ReadyAsync(connection, ctx.RequestAborted) || !OwnKeys.SwitchOf(config).Allows(name))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Zakładanie konta z własnymi kluczami nie jest tu włączone.");
            return;
        }

        if (!TryId(body.AccountId, out var accountId) || body.Root is null || !TryId(body.Root.RoleId, out var rootId) || rootId == accountId
            || !TryDecode(body.OwnSaltBase64Url, Password.SaltBytes, out var ownSalt)
            || !TryDecode(body.SignInKeyBase64Url, Password.OutputBytes, out var signInKey)
            || !TryDecode(body.OwnMasterSealedBase64Url, SealedKeyBytes, out var ownMaster)
            || !TryRsa(body.Root.WrapPublicKeyBase64Url, out var wrapPublic)
            || !TryRsa(body.Root.SignPublicKeyBase64Url, out var signPublic)
            || !TryBlob(body.Root.WrapPrivateSealedBase64Url, out var wrapSealed)
            || !TryBlob(body.Root.SignPrivateSealedBase64Url, out var signSealed))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne dane nowego konta.");
            return;
        }

        try
        {
            var loginSalt = Password.NewSalt();
            var verifier = Password.DeriveLoginVerifier(signInKey, loginSalt);
            var now = DateTimeOffset.UtcNow;

            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
            await using (var insert = new SqlCommand("""
                INSERT INTO app.account
                    (id, login_id, own_salt, own_login_salt, own_login_verifier, own_master_sealed, own_since, created_at)
                VALUES (@id, @name, @osalt, @lsalt, @verifier, @master, @now, @now);
                """, connection, tx))
            {
                insert.Parameters.AddWithValue("@id", accountId);
                insert.Parameters.AddWithValue("@name", name);
                insert.Parameters.AddWithValue("@osalt", ownSalt);
                insert.Parameters.AddWithValue("@lsalt", loginSalt);
                insert.Parameters.AddWithValue("@verifier", verifier);
                insert.Parameters.AddWithValue("@master", ownMaster);
                insert.Parameters.AddWithValue("@now", now);

                try
                {
                    await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
                }
                catch (SqlException e) when (e.Number is 2601 or 2627)
                {
                    await tx.RollbackAsync(ctx.RequestAborted);
                    await Fail(ctx, StatusCodes.Status409Conflict, "Ta nazwa konta jest już zajęta.");
                    return;
                }
            }

            try
            {
                await InsertPersonRoleAsync(connection, tx, accountId, rootId, wrapPublic, signPublic, wrapSealed, signSealed, now, ctx.RequestAborted);
            }
            catch (SqlException e) when (e.Number is 2601 or 2627)
            {
                await tx.RollbackAsync(ctx.RequestAborted);
                await Fail(ctx, StatusCodes.Status409Conflict, "Spróbuj jeszcze raz.");
                return;
            }

            await StartSessionAsync(ctx, connection, accountId, tx);
            await tx.CommitAsync(ctx.RequestAborted);

            await ctx.Response.WriteAsJsonAsync(WhoReply(accountId, name, null, new OwnState(true, ownMaster), false, Keeping.Kept));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(signInKey);
        }
    }

    /* -- Umziehen ------------------------------------------------------------------------ */

    private static async Task MoveAsync(HttpContext ctx, Db db, IConfiguration config, MoveRequest body)
    {
        var who = await WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await OwnKeys.ReadyAsync(connection, ctx.RequestAborted) || !OwnKeys.SwitchOf(config).Allows(who.Value.LoginId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Własne klucze nie są tu jeszcze włączone.");
            return;
        }

        if (!TryDecode(body.PasswordKeyBase64Url, Password.OutputBytes, out var passwordKey)
            || !TryDecode(body.OwnSaltBase64Url, Password.SaltBytes, out var ownSalt)
            || !TryDecode(body.SignInKeyBase64Url, Password.OutputBytes, out var signInKey)
            || !TryDecode(body.OwnMasterSealedBase64Url, SealedKeyBytes, out var ownMaster))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelne dane przeprowadzki.");
            return;
        }

        try
        {
            var accountId = who.Value.AccountId;
            byte[]? loginSalt = null, verifier = null;
            await using (var read = new SqlCommand(
                "SELECT login_salt, login_verifier FROM app.account WHERE id = @id;", connection))
            {
                read.Parameters.AddWithValue("@id", accountId);
                await using var reader = await read.ExecuteReaderAsync(ctx.RequestAborted);
                if (await reader.ReadAsync(ctx.RequestAborted))
                {
                    loginSalt = reader.IsDBNull(0) ? null : (byte[])reader[0];
                    verifier = reader.IsDBNull(1) ? null : (byte[])reader[1];
                }
            }

            // Der Nachweis: wer nur die Sitzung hat (ein fremder Keks), zieht kein Konto um.
            if (loginSalt is null || verifier is null || !Password.VerifyLogin(passwordKey, loginSalt, verifier))
            {
                if (await MovedAlreadyAsync(ctx, connection, accountId)) return;
                await Fail(ctx, StatusCodes.Status401Unauthorized, "Hasło się nie zgadza.");
                return;
            }

            var ownLoginSalt = Password.NewSalt();
            var ownVerifier = Password.DeriveLoginVerifier(signInKey, ownLoginSalt);

            await using (var update = new SqlCommand("""
                UPDATE app.account
                SET own_salt = @osalt, own_login_salt = @lsalt, own_login_verifier = @verifier,
                    own_master_sealed = @master, own_since = @now
                WHERE id = @id AND own_login_verifier IS NULL;
                """, connection))
            {
                update.Parameters.AddWithValue("@osalt", ownSalt);
                update.Parameters.AddWithValue("@lsalt", ownLoginSalt);
                update.Parameters.AddWithValue("@verifier", ownVerifier);
                update.Parameters.AddWithValue("@master", ownMaster);
                update.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                update.Parameters.AddWithValue("@id", accountId);

                if (await update.ExecuteNonQueryAsync(ctx.RequestAborted) == 0)
                {
                    if (await MovedAlreadyAsync(ctx, connection, accountId)) return;
                    await Fail(ctx, StatusCodes.Status409Conflict, "Spróbuj jeszcze raz.");
                    return;
                }
            }

            await ctx.Response.WriteAsJsonAsync(WhoReply(accountId, who.Value.LoginId,
                who.Value.MasterKeySealed, new OwnState(true, ownMaster), false,
                await Keeping.ModeOfAsync(connection, accountId, ctx.RequestAborted)));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordKey);
            CryptographicOperations.ZeroMemory(signInKey);
        }
    }

    /// <summary>Schon umgezogen (ein anderes Gerät war schneller): 409 mit dem, was steht — der Browser übernimmt es.</summary>
    private static async Task<bool> MovedAlreadyAsync(HttpContext ctx, SqlConnection connection, Guid accountId)
    {
        await using var cmd = new SqlCommand(
            "SELECT own_salt, own_master_sealed FROM app.account WHERE id = @id AND own_login_verifier IS NOT NULL;", connection);
        cmd.Parameters.AddWithValue("@id", accountId);
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        if (!await reader.ReadAsync(ctx.RequestAborted)) return false;

        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        await ctx.Response.WriteAsJsonAsync(new
        {
            error = "moved",
            ownSaltBase64Url = Base64Url.Encode((byte[])reader[0]),
            ownMasterSealed = Base64Url.Encode((byte[])reader[1])
        });
        return true;
    }

    /* -- Formprüfungen ---------------------------------------------------------------- */

    /// <summary>Eine Kennung in der Schreibweise der AAD (klein, mit Bindestrichen), Version 7.</summary>
    private static bool TryId(string? text, out Guid id)
    {
        id = Guid.Empty;
        try
        {
            if (text is null) return false;
            id = Ids.Parse(text);
            return Ids.IsVersion7(id);
        }
        catch (FormatException) { return false; }
    }

    /// <summary>Ein öffentlicher RSA-4096-Schlüssel als SPKI, ohne Rest.</summary>
    private static bool TryRsa(string? text, out byte[] spki)
    {
        spki = [];
        if (string.IsNullOrWhiteSpace(text) || text.Length > 2048) return false;
        try
        {
            var bytes = Base64Url.Decode(text);
            using var rsa = RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(bytes, out var read);
            if (read != bytes.Length || rsa.KeySize != RoleKeys.RsaKeySizeBits) return false;
            spki = bytes;
            return true;
        }
        catch (Exception e) when (e is FormatException or CryptographicException) { return false; }
    }

    /// <summary>Eine versiegelte private Hälfte: eine PKCS#8-Form von RSA-4096 plus 48 Byte.</summary>
    private static bool TryBlob(string? text, out byte[] blob)
    {
        blob = [];
        if (string.IsNullOrWhiteSpace(text) || text.Length > 8192) return false;
        try
        {
            var bytes = Base64Url.Decode(text);
            if (bytes.Length is < 1024 or > 4096 || bytes[0] != (byte)'R' || bytes[1] != (byte)'C') return false;
            blob = bytes;
            return true;
        }
        catch (FormatException) { return false; }
    }
}
