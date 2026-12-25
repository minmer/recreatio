using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 0154 — EIGENE SCHLÜSSEL (joint 5 of the common goal; People &amp; Groups package 4).
///
/// <para>
/// <b>Ohne Datenbank:</b> der Schalter (<c>SignIn:OwnKeys</c>: off, eine Liste, alle), die Etiketten, die der Browser
/// ebenso rechnet (derselbe Prüfwert wie in <c>app-signin-check</c>), und „niemand" hat keine eigenen Schlüssel.
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion; 0154 muss dort angewandt sein): die echten
/// Endpunkte über Reflexion. Zwei Konten der ersten Art ziehen um; beide Hüllen öffnen sich zum selben Hauptschlüssel,
/// und die erste Art meldet weiter an (die vorige Fassung von Seite und Dienst). Ein Konto ausserhalb des Schalters zieht
/// nicht um. Ein Konto entsteht mit eigenen Schlüsseln (keine erste Art) und wird mit dem SignInKey gelöscht. Die
/// zweiten Hüllen der Zuteilungen; der Betreiber zählt, schliesst die erste Art und leert die RSA-Umschläge. Zeilen mit
/// dem Präfix <c>zz-oksi</c>; danach wieder weg.
/// </para>
/// </summary>
internal static class OwnKeysChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        await Pure(check);

        var connection = Phase0Db.Connection("OwnKeysChecks");
        if (connection is null) { Console.WriteLine($"OwnKeysChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try
        {
            await new Scenario(connection, check).RunAsync();
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
        Console.WriteLine($"OwnKeysChecks: {count} checks passed (with database).");
    }

    private static async Task Pure(Action<bool, string> check)
    {
        await using var unopened = new SqlConnection();
        check(!await OwnKeys.HasOwnKeysAsync(unopened, Guid.Empty), "own keys: nobody has none");

        check(OwnKeys.Parse(null).Mode == "off" && OwnKeys.Parse("").Mode == "off" && OwnKeys.Parse(" Off ").Mode == "off",
            "own keys: the switch is off when missing, empty or off");
        check(OwnKeys.Parse("everyone").Allows("anyone") && OwnKeys.Parse("everyone").Mode == "everyone", "own keys: everyone");
        var list = OwnKeys.Parse(" Anna, ben ,, x ");
        check(list.Mode == "list" && list.Allows("anna") && list.Allows(" BEN ") && !list.Allows("carl") && !list.Allows("x"),
            "own keys: a list of names (case and spaces as in sign-in; too short a name is no name)");
        check(OwnKeys.Parse("off, everyone").Mode == "off", "own keys: the words off and everyone are never names");

        /* Derselbe Wert wie in frontend/scripts/app-signin-check.mjs: Browser und Kernel rechnen dieselbe Ableitung. */
        var signIn = Crypto.Derive(Enumerable.Repeat((byte)7, 32).ToArray(), "recreatio:v1:sign-in", 32);
        check(Base64Url.Encode(signIn) == "lXSzzsNTM3M7Nlm5nZ6QmYjy0Iwj0THponzaov64VFI", "own keys: the SignInKey label matches the browser");
        var id = Guid.Parse("0190a000-0000-7000-8000-000000000001");
        check(Aad.Create("kernel", "account", id, Field.AccountOwnMaster, 1).Text == $"kernel:account:{Ids.ToText(id)}:own_master:1"
              && Aad.Create("kernel", "role_grant", id, Field.RoleGrantHeld, 1).Text == $"kernel:role_grant:{Ids.ToText(id)}:grant_held:1"
              && Aad.Create("kernel", "role_grant", id, Field.RoleGrantSignHeld, 1).Text == $"kernel:role_grant:{Ids.ToText(id)}:grant_sign_held:1"
              && Aad.Create("keys", "area_epoch", id, Field.RoleGrantHeld, 3).Text == $"keys:area_epoch:{Ids.ToText(id)}:grant_held:3",
            "own keys: the labels of the new envelopes are those of the browser");
    }

    private sealed record Reply(int Status, string Body, string? Cookie)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Text(string name) => Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        public bool Flag(string name) => Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
    }

    /// <summary>Was der Browser von einem Konto weiss: der Name, das Passwort, der Keks, und was er gerechnet hat.</summary>
    private sealed class Person(string loginId)
    {
        public string LoginId { get; } = loginId;
        public string Password { get; } = "zz " + Convert.ToHexString(RandomNumberGenerator.GetBytes(8));
        public Guid AccountId { get; set; }
        public string? Cookie { get; set; }
        public byte[] PasswordSalt { get; set; } = [];
        public byte[] PasswordKey { get; set; } = [];
        public byte[] OwnSalt { get; set; } = [];
        public byte[] OwnKey { get; set; } = [];
        public byte[] SignInKey => Crypto.Derive(OwnKey, "recreatio:v1:sign-in", 32);
        public byte[] OpenKey => Crypto.Derive(OwnKey, "recreatio:v1:open", 32);
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> accounts = [];
        private readonly List<Guid> roles = [];
        private readonly List<Guid> areas = [];
        private IConfiguration config = new ConfigurationBuilder().Build();

        private string Name(string who) => $"zz-oksi-{who}-{stamp}";

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            var v = await cmd.ExecuteScalarAsync();
            return v is DBNull ? null : v;
        }

        private void Switch(params string[] who)
        {
            config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                [OwnKeys.ConfigKey] = string.Join(",", who.Select(Name)),
                ["Operator:RoleId"] = operatorRole?.ToString()
            }).Build();
        }

        private Guid? operatorRole;

        /// <summary>Ein Endpunkt (private Methode), mit Keks; nimmt den neuen Keks aus <c>Set-Cookie</c>.</summary>
        private async Task<Reply> CallAsync(Type type, string method, string? cookie, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (cookie is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={cookie}";
            ctx.Request.Body = new MemoryStream();
            var response = new MemoryStream();
            ctx.Response.Body = response;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, config, .. rest])!;

            string? set = null;
            foreach (var header in ctx.Response.Headers.SetCookie)
            {
                if (header is not null && header.StartsWith($"{Auth.Cookie}=", StringComparison.Ordinal))
                    set = header[(Auth.Cookie.Length + 1)..].Split(';')[0];
            }
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()), set);
        }

        private async Task<Reply> RegisterFirstAsync(Person p)
        {
            p.PasswordSalt = RandomNumberGenerator.GetBytes(Password.SaltBytes);
            p.PasswordKey = Password.DerivePasswordKey(p.Password, p.PasswordSalt);
            var r = await CallAsync(typeof(Auth), "RegisterAsync", null,
                new Auth.RegisterRequest(p.LoginId, Base64Url.Encode(p.PasswordSalt), Base64Url.Encode(p.PasswordKey)));
            if (r.Status == 200)
            {
                p.AccountId = Guid.Parse(r.Text("accountId")!);
                p.Cookie = r.Cookie;
                accounts.Add(p.AccountId);
                if (await ScalarAsync("SELECT person_role_id FROM app.account WHERE id = @id;", ("@id", p.AccountId)) is Guid root) roles.Add(root);
            }
            return r;
        }

        private Task<Reply> LoginFirstAsync(Person p, byte[]? key = null) =>
            CallAsync(typeof(Auth), "LoginAsync", null, new Auth.LoginRequest(p.LoginId, Base64Url.Encode(key ?? p.PasswordKey)));

        private Task<Reply> LoginOwnAsync(Person p, byte[]? key = null) =>
            CallAsync(typeof(Auth), "LoginAsync", null, new Auth.LoginRequest(p.LoginId, null, Base64Url.Encode(key ?? p.SignInKey)));

        private static byte[] MasterOf(Person p, string masterSealed) =>
            Crypto.Open(p.PasswordKey, Aad.Create("kernel", "account", p.AccountId, Field.AccountMasterKey, 1), Base64Url.Decode(masterSealed));

        /// <summary>Was der Browser beim Umzug rechnet und schickt.</summary>
        private Auth.MoveRequest Move(Person p, byte[] master, byte[]? proof = null)
        {
            p.OwnSalt = RandomNumberGenerator.GetBytes(Password.SaltBytes);
            p.OwnKey = Password.DerivePasswordKey(p.Password, p.OwnSalt);
            var sealedOwn = Crypto.Seal(p.OpenKey, Aad.Create("kernel", "account", p.AccountId, Field.AccountOwnMaster, 1), master);
            return new Auth.MoveRequest(Base64Url.Encode(proof ?? p.PasswordKey), Base64Url.Encode(p.OwnSalt),
                Base64Url.Encode(p.SignInKey), Base64Url.Encode(sealedOwn));
        }

        private async Task<string?> CleanupAsync()
        {
            static string In(IEnumerable<Guid> ids) => ids.Any() ? string.Join(", ", ids.Select((id) => $"'{id}'")) : "NULL";
            try
            {
                await ExecAsync($"""
                    DELETE FROM app.key_grant WHERE role_id IN ({In(roles)}) OR key_ref IN ({In(roles)});
                    DELETE FROM app.area_epoch WHERE area_id IN ({In(areas)});
                    DELETE FROM app.area WHERE id IN ({In(areas)});
                    DELETE FROM app.role_edge WHERE from_role_id IN ({In(roles)}) OR to_role_id IN ({In(roles)});
                    DELETE FROM app.session WHERE account_id IN ({In(accounts)});
                    DELETE FROM app.account_key WHERE account_id IN ({In(accounts)});
                    IF OBJECT_ID(N'app.account_state', N'U') IS NOT NULL
                        DELETE FROM app.account_state WHERE account_id IN ({In(accounts)});
                    DELETE FROM app.account WHERE id IN ({In(accounts)});
                    DELETE FROM app.role WHERE id IN ({In(roles)});
                    """);
                return null;
            }
            catch (SqlException e)
            {
                return e.Message;
            }
        }

        public async Task RunAsync()
        {
            string? cleanup;
            try
            {
                await StepsAsync();
            }
            finally
            {
                cleanup = await CleanupAsync();
            }
            check(cleanup is null, $"own keys: test rows removed{(cleanup is null ? "" : $" — {cleanup}")}");
        }

        private async Task StepsAsync()
        {
            await using (var c = await OpenAsync())
            {
                var ready = await OwnKeys.ReadyAsync(c);
                check(ready, "own keys: 0154 is applied on this database");
                if (!ready) return;
            }

            var a = new Person(Name("a"));
            var b = new Person(Name("b"));
            var cc = new Person(Name("c"));
            var d = new Person(Name("d"));
            var e = new Person(Name("e"));

            /* 1. Die erste Art, wie bisher: mit dem Schalter aus zieht niemand um. */
            Switch();
            var ra = await RegisterFirstAsync(a);
            check(ra.Status == 200 && !ra.Flag("ownKeys") && !ra.Flag("mayMove") && ra.Text("masterKeySealed") is not null,
                $"own keys: the first way registers as before, switch off: nobody moves ({ra.Status} {ra.Body})");
            var rb = await RegisterFirstAsync(b);
            var rc = await RegisterFirstAsync(cc);
            check(rb.Status == 200 && rc.Status == 200, "own keys: two more accounts the first way");

            Switch("a", "b", "d");
            var salt = await CallAsync(typeof(Auth), "SaltAsync", null, a.LoginId);
            check(salt.Text("ownSaltBase64Url") is null && salt.Flag("ownAllowed") && salt.Text("passwordSaltBase64Url") == Base64Url.Encode(a.PasswordSalt),
                "own keys: the salt reply says the switch allows a, and a has no own salt yet");
            var saltC = await CallAsync(typeof(Auth), "SaltAsync", null, cc.LoginId);
            check(!saltC.Flag("ownAllowed"), "own keys: … and not c");

            /* 2. Anmelden, erste Art: mayMove. */
            var la = await LoginFirstAsync(a);
            a.Cookie = la.Cookie;
            check(la.Status == 200 && la.Flag("mayMove") && !la.Flag("ownKeys"), "own keys: a first-way sign-in of a says mayMove");
            var master = MasterOf(a, la.Text("masterKeySealed")!);

            /* 3. Der Umzug. */
            var bad = await CallAsync(typeof(Auth), "MoveAsync", a.Cookie, Move(a, master, RandomNumberGenerator.GetBytes(32)));
            check(bad.Status == 401, "own keys: a move with a wrong PasswordKey proof is refused");
            var noSession = await CallAsync(typeof(Auth), "MoveAsync", null, Move(a, master));
            check(noSession.Status == 401, "own keys: a move without a session is refused");
            var move = Move(a, master);
            var moved = await CallAsync(typeof(Auth), "MoveAsync", a.Cookie, move);
            check(moved.Status == 200 && moved.Flag("ownKeys") && !moved.Flag("mayMove"), $"own keys: a moves ({moved.Status} {moved.Body})");
            var ownSaltA = a.OwnSalt;
            var ownKeyA = a.OwnKey;
            var twice = await CallAsync(typeof(Auth), "MoveAsync", a.Cookie, Move(a, master));
            check(twice.Status == 409 && twice.Text("ownSaltBase64Url") == Base64Url.Encode(ownSaltA) && twice.Text("ownMasterSealed") == move.OwnMasterSealedBase64Url,
                "own keys: a second move gets 409 with what stands (the first wins)");
            a.OwnSalt = ownSaltA;
            a.OwnKey = ownKeyA;

            /* 4. Beide Arten melden an; beide Hüllen öffnen sich zum selben Hauptschlüssel. */
            var own = await LoginOwnAsync(a);
            var openedOwn = Crypto.Open(a.OpenKey, Aad.Create("kernel", "account", a.AccountId, Field.AccountOwnMaster, 1), Base64Url.Decode(own.Text("ownMasterSealed")!));
            check(own.Status == 200 && own.Flag("ownKeys") && CryptographicOperations.FixedTimeEquals(openedOwn, master),
                "own keys: a signs in with the SignInKey; the own envelope opens to the same master key");
            var first = await LoginFirstAsync(a);
            check(first.Status == 200 && CryptographicOperations.FixedTimeEquals(MasterOf(a, first.Text("masterKeySealed")!), master),
                "own keys: a still signs in the first way (the previous site and service)");
            check((await LoginOwnAsync(a, RandomNumberGenerator.GetBytes(32))).Status == 401, "own keys: a wrong SignInKey is refused");
            check((await LoginOwnAsync(cc, RandomNumberGenerator.GetBytes(32))).Status == 401, "own keys: a SignInKey for an account without own keys is refused");
            check((await CallAsync(typeof(Auth), "SaltAsync", null, a.LoginId)).Text("ownSaltBase64Url") == Base64Url.Encode(a.OwnSalt),
                "own keys: the salt reply now carries the own salt");
            await using (var c = await OpenAsync())
            {
                check(await OwnKeys.HasOwnKeysAsync(c, a.AccountId) && !await OwnKeys.HasOwnKeysAsync(c, cc.AccountId),
                    "own keys: joint 5 says yes for a, no for c");
            }

            /* 5. Das zweite Konto zieht um; das dritte (nicht im Schalter) nicht. */
            var lb = await LoginFirstAsync(b);
            b.Cookie = lb.Cookie;
            var masterB = MasterOf(b, lb.Text("masterKeySealed")!);
            var movedB = await CallAsync(typeof(Auth), "MoveAsync", b.Cookie, Move(b, masterB));
            var ownB = await LoginOwnAsync(b);
            check(movedB.Status == 200 && ownB.Status == 200
                  && CryptographicOperations.FixedTimeEquals(Crypto.Open(b.OpenKey, Aad.Create("kernel", "account", b.AccountId, Field.AccountOwnMaster, 1),
                      Base64Url.Decode(ownB.Text("ownMasterSealed")!)), masterB),
                "own keys: b moves too, and its own envelope opens to its master key");
            var lc = await LoginFirstAsync(cc);
            cc.Cookie = lc.Cookie;
            var refusedC = await CallAsync(typeof(Auth), "MoveAsync", cc.Cookie, Move(cc, MasterOf(cc, lc.Text("masterKeySealed")!)));
            check(!lc.Flag("mayMove") && refusedC.Status == 403, "own keys: c is not in the switch: no mayMove, a move is refused");

            /* 6. Ein Konto mit eigenen Schlüsseln von Anfang an: alles aus dem Browser. */
            d.AccountId = Ids.NewId();
            var rootD = Ids.NewId();
            var masterD = Crypto.NewSymmetricKey();
            d.OwnSalt = RandomNumberGenerator.GetBytes(Password.SaltBytes);
            d.OwnKey = Password.DerivePasswordKey(d.Password, d.OwnSalt);
            var rootKey = RoleKeys.PersonalRoleKey(masterD, rootD);
            var rootRole = RoleKeys.Create(rootD, rootKey);
            Auth.RegisterRequest OwnRegister(Person p, Guid accountId, Guid root, RoleIdentity keys, byte[] m) => new(
                p.LoginId, null, null, Ids.ToText(accountId), Base64Url.Encode(p.OwnSalt), Base64Url.Encode(p.SignInKey),
                Base64Url.Encode(Crypto.Seal(p.OpenKey, Aad.Create("kernel", "account", accountId, Field.AccountOwnMaster, 1), m)),
                new Auth.OwnRoot(Ids.ToText(root), Base64Url.Encode(keys.WrapPublicKey), Base64Url.Encode(keys.SignPublicKey),
                    Base64Url.Encode(keys.WrapPrivateSealed), Base64Url.Encode(keys.SignPrivateSealed)));

            e.OwnSalt = RandomNumberGenerator.GetBytes(Password.SaltBytes);
            e.OwnKey = Password.DerivePasswordKey(e.Password, e.OwnSalt);
            var notAllowed = await CallAsync(typeof(Auth), "RegisterAsync", null, OwnRegister(e, Ids.NewId(), Ids.NewId(), rootRole, masterD));
            check(notAllowed.Status == 403, "own keys: registering with own keys outside the switch is refused");
            using (var weak = RSA.Create(2048))
            {
                var weakRoot = new Auth.OwnRoot(Ids.ToText(rootD), Base64Url.Encode(weak.ExportSubjectPublicKeyInfo()), Base64Url.Encode(rootRole.SignPublicKey),
                    Base64Url.Encode(rootRole.WrapPrivateSealed), Base64Url.Encode(rootRole.SignPrivateSealed));
                var weakReply = await CallAsync(typeof(Auth), "RegisterAsync", null, OwnRegister(d, d.AccountId, rootD, rootRole, masterD) with { Root = weakRoot });
                check(weakReply.Status == 400, "own keys: a root role with an RSA-2048 key is refused");
            }
            var upper = await CallAsync(typeof(Auth), "RegisterAsync", null,
                OwnRegister(d, d.AccountId, rootD, rootRole, masterD) with { AccountId = Ids.ToText(d.AccountId).ToUpperInvariant() });
            check(upper.Status == 400, "own keys: an account id not written as in the labels is refused");

            var rd = await CallAsync(typeof(Auth), "RegisterAsync", null, OwnRegister(d, d.AccountId, rootD, rootRole, masterD));
            if (rd.Status == 200) { accounts.Add(d.AccountId); roles.Add(rootD); d.Cookie = rd.Cookie; }
            check(rd.Status == 200 && rd.Flag("ownKeys") && rd.Text("masterKeySealed") is null && rd.Text("accountId") == Ids.ToText(d.AccountId),
                $"own keys: d registers with own keys, made in the browser ({rd.Status} {rd.Body})");
            var rowD = await ScalarAsync("""
                SELECT CONCAT(CASE WHEN password_salt IS NULL AND login_verifier IS NULL AND master_key_sealed IS NULL THEN 'none' ELSE 'first' END, '|',
                              LOWER(CONVERT(nvarchar(36), person_role_id)), '|', (SELECT kind FROM app.role WHERE id = a.person_role_id))
                FROM app.account a WHERE id = @id;
                """, ("@id", d.AccountId));
            check(rowD as string == $"none|{rootD}|account", $"own keys: d has no first way, and its root is the browser's role of kind account ({rowD})");
            var rootOpens = RoleKeys.OpenWrapKey(rootRole, RoleKeys.PersonalRoleKey(masterD, rootD));
            check(rootOpens.KeySize == 4096, "own keys: the root's private key opens from the master key, as for the first way");
            check((await LoginFirstAsync(d, RandomNumberGenerator.GetBytes(32))).Status == 401, "own keys: d has no first way to sign in with");
            var sessionD = await CallAsync(typeof(Auth), "SessionAsync", d.Cookie);
            check(sessionD.Status == 200 && sessionD.Text("masterKeySealed") is null && sessionD.Flag("ownKeys") && sessionD.Text("ownMasterSealed") is not null,
                "own keys: the session of d carries only the own envelope");
            var saltD = await CallAsync(typeof(Auth), "SaltAsync", null, d.LoginId);
            check(saltD.Text("ownSaltBase64Url") == Base64Url.Encode(d.OwnSalt) && saltD.Text("passwordSaltBase64Url") is not null,
                "own keys: the salt of d: its own salt, and a decoy for the first way");
            var dupe = await CallAsync(typeof(Auth), "RegisterAsync", null, OwnRegister(d, Ids.NewId(), Ids.NewId(), rootRole, masterD));
            check(dupe.Status == 409, "own keys: the same name twice is refused");

            /* 7. Die zweiten Hüllen der Zuteilungen. */
            var rootA = (Guid)(await ScalarAsync("SELECT person_role_id FROM app.account WHERE id = @id;", ("@id", a.AccountId)))!;
            var group = Guid.NewGuid();
            var stranger = Guid.NewGuid();
            var area = Guid.NewGuid();
            roles.AddRange([group, stranger]);
            areas.Add(area);
            var blob = RandomNumberGenerator.GetBytes(64);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@g, N'group', @b, @b, SYSDATETIMEOFFSET(), @b, @b, @b);
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@s, N'group', @b, @b, SYSDATETIMEOFFSET(), @b, @b, @b);
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@area, @name, 1, SYSDATETIMEOFFSET());
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@area, 1, N'initial', SYSDATETIMEOFFSET());
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @root, N'role', @g, @b, @root, SYSDATETIMEOFFSET());
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @g, N'epoch', @area, 1, @b, @root, SYSDATETIMEOFFSET());
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @s, N'role', @g, @b, @s, SYSDATETIMEOFFSET());
                """, ("@g", group), ("@s", stranger), ("@b", blob), ("@root", rootA), ("@area", area), ("@name", $"zz-oksi {stamp}"));

            byte[] Held() { var h = RandomNumberGenerator.GetBytes(80); h[0] = (byte)'R'; h[1] = (byte)'C'; return h; }
            var heldRole = Held();
            var heldEpoch = Held();
            HeldGrants.WriteRequest Items(params HeldGrants.Item[] items) => new([.. items]);
            var write = await CallAsync(typeof(HeldGrants), "WriteAsync", a.Cookie, Items(
                new HeldGrants.Item(Ids.ToText(rootA), "role", Ids.ToText(group), null, Base64Url.Encode(heldRole)),
                new HeldGrants.Item(Ids.ToText(group), "epoch", Ids.ToText(area), 1, Base64Url.Encode(heldEpoch)),
                new HeldGrants.Item(Ids.ToText(stranger), "role", Ids.ToText(group), null, Base64Url.Encode(Held()))));
            check(write.Status == 200 && write.Json.GetProperty("written").GetInt32() == 2 && write.Json.GetProperty("refused").GetInt32() == 1,
                $"own keys: second envelopes written beside RSA where the account reaches the holder, refused elsewhere ({write.Body})");
            var stored = await ScalarAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id IN (@root, @g) AND sealed_held IS NOT NULL AND sealed_blob IS NOT NULL;",
                ("@root", rootA), ("@g", group));
            check(stored is int two && two == 2, "own keys: … stored beside the RSA envelope, which stays");
            var again = await CallAsync(typeof(HeldGrants), "WriteAsync", a.Cookie, Items(
                new HeldGrants.Item(Ids.ToText(rootA), "role", Ids.ToText(group), null, Base64Url.Encode(heldRole))));
            check(again.Json.GetProperty("written").GetInt32() == 0, "own keys: the same second envelope again changes nothing");
            var fromC = await CallAsync(typeof(HeldGrants), "WriteAsync", cc.Cookie, Items(
                new HeldGrants.Item(Ids.ToText(rootA), "role", Ids.ToText(group), null, Base64Url.Encode(Held()))));
            check(fromC.Status == 403, "own keys: an account outside the switch writes no second envelopes");
            var wrongShape = await CallAsync(typeof(HeldGrants), "WriteAsync", a.Cookie, Items(
                new HeldGrants.Item(Ids.ToText(rootA), "role", Ids.ToText(group), null, Base64Url.Encode(RandomNumberGenerator.GetBytes(40)))));
            check(wrongShape.Status == 400, "own keys: a second envelope of the wrong shape is refused");

            /* 8. Der Betreiber: zählen, die erste Art schließen, die RSA-Umschläge leeren. */
            operatorRole = rootA;
            Switch("a", "b", "d");
            var notOperator = await CallAsync(typeof(SignInOperator), "OverviewAsync", cc.Cookie);
            check(notOperator.Status == 403, "own keys: only the operator sees the overview");
            var view = await CallAsync(typeof(SignInOperator), "OverviewAsync", a.Cookie);
            var open = view.Status == 200 ? view.Json.GetProperty("open").EnumerateArray().Select((x) => x.GetProperty("loginId").GetString()).ToList() : [];
            check(view.Status == 200 && view.Text("mode") == "list" && view.Json.GetProperty("own").GetInt32() >= 3
                  && open.Contains(a.LoginId) && open.Contains(b.LoginId) && !open.Contains(d.LoginId) && !open.Contains(cc.LoginId)
                  && view.Json.GetProperty("grants").GetProperty("heldWithRsa").GetInt32() >= 2,
                $"own keys: the operator sees N of M, the accounts with both ways, the second envelopes ({view.Status} {view.Body[..Math.Min(400, view.Body.Length)]})");
            var close = await CallAsync(typeof(SignInOperator), "CloseAsync", a.Cookie, new SignInOperator.CloseRequest([b.LoginId, cc.LoginId]));
            check(close.Status == 200 && close.Json.GetProperty("closed").GetInt32() == 1, "own keys: closing the first way of b (and c, which has no own keys: untouched)");
            check((await LoginFirstAsync(b)).Status == 401 && (await LoginOwnAsync(b)).Status == 200 && (await LoginFirstAsync(cc)).Status == 200,
                "own keys: b signs in only with own keys now; c as before");
            var sessionB = await CallAsync(typeof(Auth), "SessionAsync", (await LoginOwnAsync(b)).Cookie);
            check(sessionB.Text("masterKeySealed") is null && !sessionB.Flag("mayMove"), "own keys: b's session has no first envelope and no move");
            check((await CallAsync(typeof(Auth), "MoveAsync", sessionB.Cookie ?? (await LoginOwnAsync(b)).Cookie, Move(b, masterB))).Status is 401 or 409,
                "own keys: b cannot move again");

            var emptied = await CallAsync(typeof(SignInOperator), "EmptyAsync", a.Cookie, new SignInOperator.EmptyRequest("grants"));
            var left = await ScalarAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id IN (@root, @g) AND sealed_blob IS NULL AND sealed_held IS NOT NULL;",
                ("@root", rootA), ("@g", group));
            var kept = await ScalarAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id = @s AND sealed_blob IS NOT NULL;", ("@s", stranger));
            check(emptied.Status == 200 && emptied.Json.GetProperty("emptied").GetInt32() >= 2 && left is int l && l == 2 && kept is int k && k == 1,
                "own keys: emptying RSA only where the second envelope lies beside it");
            var frozen = await CallAsync(typeof(HeldGrants), "WriteAsync", a.Cookie, Items(
                new HeldGrants.Item(Ids.ToText(rootA), "role", Ids.ToText(group), null, Base64Url.Encode(Held()))));
            check(frozen.Json.GetProperty("written").GetInt32() == 0, "own keys: once RSA is gone, the second envelope is not replaced");
            var badWhat = await CallAsync(typeof(SignInOperator), "EmptyAsync", a.Cookie, new SignInOperator.EmptyRequest("everything"));
            check(badWhat.Status == 400, "own keys: emptying something else is refused");

            /* 9. Löschen mit dem SignInKey; mit einem PasswordKey nicht. */
            var wrongWay = await CallAsync(typeof(AccountDeletion), "DeleteAsync", d.Cookie, new AccountDeletion.DeleteRequest(d.LoginId, Base64Url.Encode(RandomNumberGenerator.GetBytes(32))));
            check(wrongWay.Status == 403, "own keys: d cannot be deleted with a PasswordKey");
            var deleted = await CallAsync(typeof(AccountDeletion), "DeleteAsync", d.Cookie, new AccountDeletion.DeleteRequest(d.LoginId, null, Base64Url.Encode(d.SignInKey)));
            var goneD = await ScalarAsync("SELECT COUNT(*) FROM app.account WHERE id = @id;", ("@id", d.AccountId));
            check(deleted.Status == 200 && goneD is int g0 && g0 == 0, $"own keys: d is deleted with its SignInKey ({deleted.Status})");
        }
    }
}
