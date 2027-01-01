using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// Anmelden — zwei Arten.
///
/// <code>
///   ERSTE ART                                      Dienst
///   Passwort ─ Argon2id(password_salt) ─► PasswordKey ─────► Argon2id(login_salt) = login_verifier?
///                                         (master_key_sealed liegt unter dem PasswordKey)
///
///   EIGENE SCHLÜSSEL (0154, <c>Auth.Own.cs</c>)
///   Passwort ─ Argon2id(own_salt) ─► OwnKey ─┬ HKDF sign-in ─► SignInKey ──► Argon2id(own_login_salt) = own_login_verifier?
///                                             └ HKDF open    ─► OpenKey (bleibt im Browser; own_master_sealed liegt darunter)
/// </code>
///
/// <para>
/// Das Passwort selbst verlässt den Browser in keiner der beiden Arten. Bei der ersten Art bekommt der Dienst den
/// PasswordKey, unter dem auch der Hauptschlüssel liegt; bei den eigenen Schlüsseln nur den SignInKey, der nichts
/// öffnet. Welche Konten die eigenen Schlüssel bekommen, sagt der Schalter <see cref="OwnKeys.ConfigKey"/>. Gerechnet
/// wird im Kernel (<see cref="Password"/>, <see cref="AccountSecrets"/>, <see cref="Token"/>).
/// </para>
/// </summary>
public static partial class Auth
{
    /// <summary>
    /// Lang genug, dass niemand mitten in der Arbeit hinausfliegt; kurz genug,
    /// dass ein vergessener Rechner im Pfarrbüro nicht wochenlang offensteht.
    /// </summary>
    private static readonly TimeSpan SessionLife = TimeSpan.FromDays(14);

    public const string Cookie = "session";

    public static void Map(WebApplication app)
    {
        app.MapPost("/auth/register", RegisterAsync);
        app.MapGet("/auth/salt", SaltAsync);
        app.MapPost("/auth/login", LoginAsync);
        app.MapPost("/auth/own-keys", MoveAsync);
        app.MapPost("/auth/logout", LogoutAsync);
        app.MapGet("/session", SessionAsync);
    }

    /// <summary>Erste Art: Salz und PasswordKey. Eigene Schlüssel (0154): die Felder ab <c>AccountId</c>, ohne PasswordKey.</summary>
    public sealed record RegisterRequest(
        string LoginId, string? PasswordSaltBase64Url, string? PasswordKeyBase64Url,
        string? AccountId = null, string? OwnSaltBase64Url = null, string? SignInKeyBase64Url = null,
        string? OwnMasterSealedBase64Url = null, OwnRoot? Root = null);

    /// <summary>Genau eines von beiden: der PasswordKey (erste Art) oder der SignInKey (eigene Schlüssel).</summary>
    public sealed record LoginRequest(string LoginId, string? PasswordKeyBase64Url, string? SignInKeyBase64Url = null);

    /// <summary>
    /// Das Salz geht offen heraus: der Browser braucht es, bevor jemand
    /// angemeldet ist. Es ist kein Geheimnis, sondern das, was zwei gleiche
    /// Passwörter verschieden rechnen lässt.
    ///
    /// <para>
    /// Ein unbekannter Name bekommt ein festes, aus dem Namen abgeleitetes —
    /// sonst wäre diese Adresse eine Liste aller vorhandenen Konten.
    /// </para>
    /// </summary>
    private static async Task SaltAsync(HttpContext ctx, Db db, IConfiguration config, string loginId)
    {
        var name = Normalise(loginId);

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var ready = await OwnKeys.ReadyAsync(connection, ctx.RequestAborted);
        await using var cmd = new SqlCommand(ready
            ? "SELECT password_salt, own_salt FROM app.account WHERE login_id = @n;"
            : "SELECT password_salt, CAST(NULL AS varbinary(32)) FROM app.account WHERE login_id = @n;", connection);
        cmd.Parameters.AddWithValue("@n", name);

        byte[]? first = null, own = null;
        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        {
            if (await reader.ReadAsync(ctx.RequestAborted))
            {
                first = reader.IsDBNull(0) ? null : (byte[])reader[0];
                own = reader.IsDBNull(1) ? null : (byte[])reader[1];
            }
        }

        /*
         * 0154 — das Salz der eigenen Schlüssel, wenn es sie gibt, und ob der Schalter diesen Namen zulässt (zum Anlegen
         * und zum Umziehen). Ein Konto ohne erste Art bekommt dort das Scheinsalz, wie ein unbekannter Name.
         */
        await ctx.Response.WriteAsJsonAsync(new
        {
            passwordSaltBase64Url = Base64Url.Encode(first ?? DecoySalt(name)),
            ownSaltBase64Url = own is null ? null : Base64Url.Encode(own),
            ownAllowed = ready && OwnKeys.SwitchOf(config).Allows(name)
        });
    }

    /// <summary>
    /// Aus dem Namen abgeleitet und nicht zufällig: zufällig wäre es bei jedem
    /// Aufruf ein anderes, und genau daran liesse sich ablesen, dass kein Konto
    /// dahintersteht.
    /// </summary>
    private static byte[] DecoySalt(string name) =>
        SHA256.HashData(Encoding.UTF8.GetBytes("api:decoy-salt:" + name))
              .AsSpan(0, Password.SaltBytes).ToArray();

    private static async Task RegisterAsync(HttpContext ctx, Db db, IConfiguration config, RegisterRequest body)
    {
        var name = Normalise(body.LoginId);

        if (name.Length is < 3 or > 64)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nazwa konta: od 3 do 64 znaków.");
            return;
        }

        if (body.SignInKeyBase64Url is not null)
        {
            await RegisterOwnAsync(ctx, db, config, name, body);
            return;
        }

        /*
         * Das Salz kommt vom Browser, weil er damit gerechnet hat. Ein hier
         * gewürfeltes wäre ein anderes — die nächste Anmeldung rechnete mit dem
         * gespeicherten und scheiterte, immer.
         */
        if (!TryDecode(body.PasswordSaltBase64Url, Password.SaltBytes, out var passwordSalt))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna sól hasła.");
            return;
        }

        if (!TryDecode(body.PasswordKeyBase64Url, Password.OutputBytes, out var passwordKey))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz hasła.");
            return;
        }

        try
        {
            var accountId = Ids.NewId();

            // Zufällig, nicht abgeleitet: beim Passwortwechsel wird dadurch
            // genau eine Hülle neu versiegelt statt alles darunter.
            var masterKey = Crypto.NewSymmetricKey();
            try
            {
                var secrets = AccountSecrets.Create(accountId, passwordKey, masterKey, passwordSalt);

                /*
                 * DIE WURZELROLLE ENTSTEHT HIER (erste Art).
                 *
                 * Ihr Schlüssel wird aus dem Hauptschlüssel abgeleitet, den der
                 * Dienst bei der ersten Art hier macht und danach unter dem
                 * PasswordKey ablegt. Nachgeholt wäre die Rolle eine Zeile, die
                 * niemand mehr öffnen kann. Bei eigenen Schlüsseln macht der
                 * Browser beides (Auth.Own.cs).
                 *
                 * Gerechnet wird VOR der Transaktion. Zwei RSA-4096-Paare
                 * dauern Sekunden; in der Transaktion wären das Sekunden mit
                 * gehaltenen Sperren.
                 */
                var (personRoleId, person) = MakePersonRole(masterKey);

                var now = DateTimeOffset.UtcNow;

                await using var connection = await db.OpenAsync(ctx.RequestAborted);

                /*
                 * Konto und Rolle entstehen zusammen oder gar nicht. Ein Konto
                 * ohne Rolle wäre ein Mensch, der sich anmelden kann und nichts
                 * halten kann — und niemandem fiele es auf, bis er das erste
                 * Mal etwas übernehmen will.
                 */
                await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

                await using (var insert = new SqlCommand("""
                    INSERT INTO app.account
                        (id, login_id, password_salt, login_salt, login_verifier,
                         master_key_sealed, created_at)
                    VALUES (@id, @name, @psalt, @lsalt, @verifier, @master, @now);
                    """, connection, tx))
                {
                    insert.Parameters.AddWithValue("@id", accountId);
                    insert.Parameters.AddWithValue("@name", name);
                    insert.Parameters.AddWithValue("@psalt", secrets.PasswordSalt);
                    insert.Parameters.AddWithValue("@lsalt", secrets.LoginSalt);
                    insert.Parameters.AddWithValue("@verifier", secrets.LoginVerifier);
                    insert.Parameters.AddWithValue("@master", secrets.MasterKeySealed);
                    insert.Parameters.AddWithValue("@now", now);

                    try
                    {
                        await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
                    }
                    catch (SqlException e) when (e.Number is 2601 or 2627)
                    {
                        await tx.RollbackAsync(ctx.RequestAborted);

                        // Beim Anlegen ist die Auskunft unvermeidlich; beim
                        // Anmelden wird sie nicht gegeben.
                        await Fail(ctx, StatusCodes.Status409Conflict, "Ta nazwa konta jest już zajęta.");
                        return;
                    }
                }

                await InsertPersonRoleAsync(
                    connection, tx, accountId, personRoleId, person.WrapPublicKey, person.SignPublicKey,
                    person.WrapPrivateSealed, person.SignPrivateSealed, now, ctx.RequestAborted);

                await StartSessionAsync(ctx, connection, accountId, tx);
                await tx.CommitAsync(ctx.RequestAborted);

                await ctx.Response.WriteAsJsonAsync(new
                {
                    accountId = Ids.ToText(accountId),
                    loginId = name,
                    masterKeySealed = Base64Url.Encode(secrets.MasterKeySealed),

                    // Ein neues Konto bekommt die Vorgabe (0021). Sie steht hier
                    // und nicht im Browser: sonst haette jede Oberflaeche ihre
                    // eigene Meinung darueber, was voreingestellt ist.
                    keyKeeping = Keeping.Kept
                });
            }
            finally
            {
                CryptographicOperations.ZeroMemory(masterKey);
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordKey);
        }
    }

    private static async Task LoginAsync(HttpContext ctx, Db db, IConfiguration config, LoginRequest body)
    {
        var name = Normalise(body.LoginId);

        if (body.SignInKeyBase64Url is not null)
        {
            await LoginOwnAsync(ctx, db, name, body.SignInKeyBase64Url);
            return;
        }

        if (!TryDecode(body.PasswordKeyBase64Url, Password.OutputBytes, out var passwordKey))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz hasła.");
            return;
        }

        try
        {
            await using var connection = await db.OpenAsync(ctx.RequestAborted);
            await using var cmd = new SqlCommand("""
                SELECT id, login_salt, login_verifier, master_key_sealed, disabled_at, key_keeping
                FROM app.account WHERE login_id = @n;
                """, connection);
            cmd.Parameters.AddWithValue("@n", name);

            var accountId = Guid.Empty;
            byte[]? loginSalt = null, verifier = null, masterSealed = null;
            var disabled = false;
            var keeping = Keeping.Kept;

            await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
            {
                if (await reader.ReadAsync(ctx.RequestAborted))
                {
                    accountId = reader.GetGuid(0);
                    /* 0154 — die erste Art darf fehlen (eigene Schlüssel von Anfang an, oder geschlossen): dann wie ein unbekannter Name. */
                    loginSalt = reader.IsDBNull(1) ? null : (byte[])reader[1];
                    verifier = reader.IsDBNull(2) ? null : (byte[])reader[2];
                    masterSealed = reader.IsDBNull(3) ? null : (byte[])reader[3];
                    disabled = !reader.IsDBNull(4);
                    keeping = reader.GetString(5);
                }
            }

            /*
             * Eine Antwort für „kein Konto" und „falsches Passwort" — zwei
             * unterscheidbare wären eine Auskunft darüber, welche Namen
             * vergeben sind.
             *
             * Auch der Aufwand bleibt gleich: bei unbekanntem Namen wird gegen
             * einen Scheinwert gerechnet. Sonst verriete die Antwortzeit, was
             * die Antwort verschweigt.
             */
            var ok = loginSalt is not null && verifier is not null
                ? Password.VerifyLogin(passwordKey, loginSalt, verifier)
                : Decoy(passwordKey, name);

            /* 2026-12-30 — blocked by the operator: said only to somebody who knows the password. */
            if (ok && disabled) { await Reports.AccountBlockedAsync(ctx); return; }
            if (!ok || disabled)
            {
                await Fail(ctx, StatusCodes.Status401Unauthorized, "Nazwa konta albo hasło się nie zgadza.");
                return;
            }

            if (!await StartCheckedSessionAsync(ctx, connection, accountId, "login_verifier", verifier!)) return;
            var own = await OwnStateAsync(connection, accountId, ctx.RequestAborted);
            await ctx.Response.WriteAsJsonAsync(WhoReply(accountId, name, masterSealed, own,
                mayMove: own.Ready && own.Master is null && OwnKeys.SwitchOf(config).Allows(name), keeping));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(passwordKey);
        }
    }

    /// <summary>
    /// Die persönliche Rolle — gerechnet, noch nichts geschrieben.
    ///
    /// <para>
    /// Getrennt vom Schreiben, weil zwei RSA-4096-Paare Sekunden dauern; auf
    /// dem Mietserver sind es fünfzehn. In einer offenen Transaktion wären das
    /// fünfzehn Sekunden mit gehaltenen Sperren.
    /// </para>
    /// </summary>
    private static (Guid Id, RoleIdentity Keys) MakePersonRole(byte[] masterKey)
    {
        var roleId = Ids.NewId();
        var roleKey = RoleKeys.PersonalRoleKey(masterKey, roleId);

        try { return (roleId, RoleKeys.Create(roleId, roleKey)); }
        finally { CryptographicOperations.ZeroMemory(roleKey); }
    }

    /// <summary>
    /// Rolle eintragen und das Konto darauf zeigen lassen — beides oder keines.
    ///
    /// <para>
    /// <b>Art `account`, nicht `person`</b> (0040). Die Rolle ist der
    /// Schluesselbund des Kontos; der erste Mensch darunter entsteht gleich
    /// danach im Browser (`SignIn.tsx`), weil dessen Name versiegelt wird und
    /// der Dienst ihn nicht sehen soll.
    /// </para>
    ///
    /// <para>
    /// Die Schlüssel macht bei der ersten Art der Dienst (<see cref="MakePersonRole"/>), bei eigenen Schlüsseln der
    /// Browser (<c>Auth.Own.cs</c>).
    /// </para>
    /// </summary>
    private static async Task InsertPersonRoleAsync(
        SqlConnection connection, SqlTransaction? tx, Guid accountId, Guid roleId,
        byte[] wrapPublic, byte[] signPublic, byte[] wrapSealed, byte[] signSealed, DateTimeOffset now, CancellationToken ct)
    {
        await using var insert = new SqlCommand("""
            INSERT INTO app.role
                (id, kind, wrap_public_key, sign_public_key,
                 wrap_private_sealed, sign_private_sealed, created_at)
            VALUES (@role, N'account', @wrap, @sign, @wrapSealed, @signSealed, @now);

            UPDATE app.account SET person_role_id = @role WHERE id = @account;
            """, connection, tx);

        insert.Parameters.AddWithValue("@role", roleId);
        insert.Parameters.AddWithValue("@wrap", wrapPublic);
        insert.Parameters.AddWithValue("@sign", signPublic);
        insert.Parameters.AddWithValue("@wrapSealed", wrapSealed);
        insert.Parameters.AddWithValue("@signSealed", signSealed);
        insert.Parameters.AddWithValue("@now", now);
        insert.Parameters.AddWithValue("@account", accountId);

        await insert.ExecuteNonQueryAsync(ct);
    }

    /// <summary>Derselbe Rechenaufwand für einen Namen, den es nicht gibt. Immer <c>false</c>.</summary>
    private static bool Decoy(byte[] passwordKey, string name)
    {
        var made = Password.DeriveLoginVerifier(passwordKey, DecoySalt(name));
        return CryptographicOperations.FixedTimeEquals(made, new byte[made.Length]);
    }

    /// <summary>
    /// Das Geheimnis entsteht im Kernel und wird nur gehasht gespeichert — der
    /// Klartext existiert im Keks des Browsers und sonst nirgends.
    /// </summary>
    /// <summary>
    /// Signing in takes long (the password is computed), and the password may change meanwhile. So the session starts only if the verifier that was just
    /// checked is still the one of the account, with the row of the account held: a session of the old password can never outlive the change.
    /// </summary>
    private static async Task<bool> StartCheckedSessionAsync(HttpContext ctx, SqlConnection connection, Guid accountId, string column, byte[] verifier)
    {
        var ct = ctx.RequestAborted;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await using (var still = new SqlCommand($"SELECT COUNT(*) FROM app.account WITH (UPDLOCK, HOLDLOCK, ROWLOCK) WHERE id = @id AND disabled_at IS NULL AND {column} = @v;", connection, tx))
        {
            still.Parameters.AddWithValue("@id", accountId);
            still.Parameters.Add("@v", System.Data.SqlDbType.VarBinary, -1).Value = verifier;
            if ((int)(await still.ExecuteScalarAsync(ct))! != 1)
            {
                await Fail(ctx, StatusCodes.Status401Unauthorized, "Nazwa konta albo hasło się nie zgadza.");
                return false;
            }
        }
        await StartSessionAsync(ctx, connection, accountId, tx);
        await tx.CommitAsync(ct);
        return true;
    }

    private static async Task StartSessionAsync(
        HttpContext ctx, SqlConnection connection, Guid accountId, SqlTransaction? tx = null)
    {
        var secret = Token.NewSecret();
        var now = DateTimeOffset.UtcNow;

        await using var insert = new SqlCommand("""
            INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
            VALUES (@id, @account, @hash, @now, @until);
            """, connection, tx);

        insert.Parameters.AddWithValue("@id", Ids.NewId(now));
        insert.Parameters.AddWithValue("@account", accountId);
        insert.Parameters.AddWithValue("@hash", Token.HashSecret(secret));
        insert.Parameters.AddWithValue("@now", now);
        insert.Parameters.AddWithValue("@until", now + SessionLife);

        await insert.ExecuteNonQueryAsync(ctx.RequestAborted);

        ctx.Response.Cookies.Append(Cookie, secret, new CookieOptions
        {
            // Kein Zugriff aus JavaScript; `None`, weil Browser und Dienst auf
            // verschiedenen Herkünften liegen.
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.None,
            Expires = now + SessionLife,
            Path = "/"
        });
    }

    private static async Task SessionAsync(HttpContext ctx, Db db, IConfiguration config)
    {
        var who = await WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var own = await OwnStateAsync(connection, who.Value.AccountId, ctx.RequestAborted);

        /*
         * Die Betriebsart kommt MIT. Der Browser muss vor dem ersten
         * Handgriff wissen, ob er den Schluessel aufbewahren darf — holte er
         * sie in einem zweiten Aufruf nach, gaebe es einen Augenblick, in
         * dem er es nicht weiss, und genau dann faellt die Entscheidung.
         * 0154: ebenso die Hülle unter dem OpenKey, und ob dieses Konto beim nächsten Passwort umzieht.
         */
        await ctx.Response.WriteAsJsonAsync(WhoReply(
            who.Value.AccountId, who.Value.LoginId, who.Value.MasterKeySealed.Length == 0 ? null : who.Value.MasterKeySealed, own,
            mayMove: own.Ready && own.Master is null && who.Value.MasterKeySealed.Length > 0 && OwnKeys.SwitchOf(config).Allows(who.Value.LoginId),
            await Keeping.ModeOfAsync(connection, who.Value.AccountId, ctx.RequestAborted)));
    }

    private static async Task LogoutAsync(HttpContext ctx, Db db)
    {
        var secret = ctx.Request.Cookies[Cookie];

        if (!string.IsNullOrEmpty(secret))
        {
            await using var connection = await db.OpenAsync(ctx.RequestAborted);
            await using var cmd = new SqlCommand(
                "UPDATE app.session SET revoked_at = @now WHERE token_sha256 = @hash AND revoked_at IS NULL;",
                connection);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.AddWithValue("@hash", Token.HashSecret(secret));
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        ctx.Response.Cookies.Delete(Cookie, new CookieOptions
        {
            HttpOnly = true, Secure = true, SameSite = SameSiteMode.None, Path = "/"
        });

        await ctx.Response.WriteAsJsonAsync(new { ok = true });
    }

    /// <summary>
    /// Wer gerade angemeldet ist — oder <c>null</c>.
    ///
    /// <para>
    /// Die Hülle des Hauptschlüssels der ersten Art kommt mit (leer, wenn das Konto keine erste Art hat). Sie liegt
    /// unter dem PasswordKey; für den Browser ist sie der Anfang der Kette, an deren Ende ein lesbarer Rollenname steht.
    /// Sie geht nur an eine gültige Sitzung.
    /// </para>
    /// </summary>
    public static async Task<(Guid AccountId, string LoginId, byte[] MasterKeySealed)?> WhoAsync(
        HttpContext ctx, Db db)
    {
        var secret = ctx.Request.Cookies[Cookie];
        if (string.IsNullOrEmpty(secret)) return null;

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await using var cmd = new SqlCommand("""
            SELECT a.id, a.login_id, a.master_key_sealed
            FROM app.session s
            JOIN app.account a ON a.id = s.account_id
            WHERE s.token_sha256 = @hash
              AND s.revoked_at IS NULL
              AND s.expires_at > @now
              AND a.disabled_at IS NULL;
            """, connection);

        cmd.Parameters.AddWithValue("@hash", Token.HashSecret(secret));
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        if (!await reader.ReadAsync(ctx.RequestAborted)) return null;

        return (reader.GetGuid(0), reader.GetString(1), reader.IsDBNull(2) ? [] : (byte[])reader[2]);
    }

    /// <summary>Gross und klein sind derselbe Name — sonst legt jemand versehentlich ein zweites Konto an.</summary>
    private static string Normalise(string? loginId) =>
        (loginId ?? string.Empty).Trim().ToLowerInvariant();

    private static bool TryDecode(string? encoded, int length, out byte[] bytes)
    {
        bytes = [];
        if (string.IsNullOrWhiteSpace(encoded)) return false;

        try
        {
            var decoded = Base64Url.Decode(encoded);
            if (decoded.Length != length) return false;

            bytes = decoded;
            return true;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
