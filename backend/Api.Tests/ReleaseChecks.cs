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
/// 2026-12-23 — PHASE 0, S4 und §14.3 A9 (PEOPLE-AND-GROUPS.md §12.2): DIE ANGABEN EINES MENSCHEN GEHEN NICHT UNTER
/// EINEN JAWNEN SCHLÜSSEL, und die einer GETEILTEN Rolle gibt nur frei, löscht oder zieht zurück, wer sie führt.
///
/// <para>
/// <b>Ohne Datenbank:</b> die Gegenstände der Handlungen (dieselben Zeichenketten baut <c>account/person.ts</c>), was
/// zu einer Freigabe passt, und wer als „eigene Person" gilt (<see cref="Person.IsOwnPerson"/>).
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte von <see cref="Person"/>
/// (über Reflexion, mit einem Keks wie im Browser, echten RSA-Schlüsseln und unterschriebenen Handlungen). Die eigene
/// Person gibt ohne Handlung frei; eine geteilte Rolle (eine Gruppe, eine Person unter einer Rolle, eine Person, die
/// zwei Konten selbst halten) nur mit der
/// Unterschrift dessen, der sie führt — die eigene des Mitglieds wird abgelehnt (403), die des Führenden steht danach
/// in <c>app.change</c>. Eine Epoche mit jawnem Schlüssel und eine unbekannte Epoche: 409, nichts geschrieben.
/// <c>underPublicKey</c> für eine alte Freigabe darunter, und dass der Mensch sie zurückziehen kann. Zeilen mit dem
/// Präfix <c>zz-p0rel</c>.
/// </para>
/// </summary>
internal static class ReleaseChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        Pure(check);

        var connection = Phase0Db.Connection("ReleaseChecks");
        if (connection is null) return;

        /* Db liest API_CONNECTION zuerst — für diesen Lauf ist es die geprüfte LocalDB, nie etwas anderes. */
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
    }

    /* -- Ohne Datenbank ----------------------------------------------------------------------------------------- */

    private static void Pure(Action<bool, string> check)
    {
        /* Großgeschrieben hineingegeben: der Dienst schreibt die Kennung klein, wie `to.areaId.toLowerCase()` im Browser. */
        var area = Guid.Parse("0A1B2C3D-0000-4000-8000-00000000000A");
        var other = Guid.Parse("0a1b2c3d-0000-4000-8000-00000000000b");

        check(Roles.ActSubject.PersonForget("phone") == "forget:phone", "person subjects: forget is \"forget:<field>\" as person.ts builds it");
        check(Roles.ActSubject.PersonRelease("phone", area, 3) == "release:phone:0a1b2c3d-0000-4000-8000-00000000000a:3",
            "person subjects: release is \"release:<field>:<area, lower case>:<epoch>\" as person.ts builds it");
        check(Roles.ActSubject.PersonWithdraw("address", area) == "withdraw:address:0a1b2c3d-0000-4000-8000-00000000000a",
            "person subjects: withdraw is \"withdraw:<field>:<area, lower case>\" as person.ts builds it");
        check(new[] { "person-forget", "person-release", "person-withdraw" }.All(k => Roles.ActKinds.Contains(k)),
            "person acts: the three acts are known to the service");

        var release = Roles.ActSubject.PersonRelease("phone", area, 1);
        check(release != Roles.ActSubject.PersonRelease("phone", area, 2) && release != Roles.ActSubject.PersonRelease("email", area, 1)
              && release != Roles.ActSubject.PersonRelease("phone", other, 1),
            "person subjects: a signature for one release covers no other epoch, field or area");

        var role = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var sig = Base64Url.Encode(new byte[256]);
        Roles.RoleActProof Proof(string act, string subject) =>
            new(act, Ids.ToText(role), subject, now.ToUnixTimeSeconds(), Ids.ToText(Guid.NewGuid()), sig, Ids.ToText(Guid.NewGuid()), sig);
        string? Check(Roles.RoleActProof? proof, string act, string subject) => Roles.CheckAct(proof, act, role, subject, now, out _, out _, out _);

        check(Check(Proof("person-release", release), "person-release", release) is null, "person act: the right release act passes the request check");
        check(Check(Proof("person-withdraw", Roles.ActSubject.PersonWithdraw("phone", area)), "person-release", release) is not null,
            "person act: a withdraw signature is no release");
        check(Check(Proof("person-release", Roles.ActSubject.PersonRelease("phone", area, 2)), "person-release", release) is not null,
            "person act: signed for epoch 2, it does not release under epoch 1");
        check(Check(null, "person-forget", Roles.ActSubject.PersonForget("phone")) == Roles.ActMissing,
            "person act: an old browser that signs nothing hears the clear message");

        /* Wer als „eigene Person" gilt — sie braucht keine Handlung. */
        Guid root = Guid.NewGuid(), self = Guid.NewGuid(), group = Guid.NewGuid(), under = Guid.NewGuid(), office = Guid.NewGuid();
        var mine = new List<Workspace.RoleRow>
        {
            new(root, "account", true, 0), new(self, "person", false, 1), new(office, "role", false, 1),
            new(group, "group", false, 2), new(under, "person", false, 3)
        };
        check(Person.IsOwnPerson(mine, self), "own person: a person the account holds itself");
        check(!Person.IsOwnPerson(mine, under), "own person: a person under a role is shared");
        check(!Person.IsOwnPerson(mine, group) && !Person.IsOwnPerson(mine, office), "own person: a group or a role never");
        check(!Person.IsOwnPerson(mine, root), "own person: never the account root (it holds no data)");
        check(!Person.IsOwnPerson(mine, Guid.NewGuid()), "own person: never a role the account does not hold");
        check(!Person.IsOwnPerson(mine, self, heldByAnotherAccount: true),
            "own person: a person another account holds itself as well is shared");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------------------------ */

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(string Name, Guid Account, Key Root, Key Self, string Secret);

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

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

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        /* -- Bausteine --------------------------------------------------------------------------------------- */

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private async Task HoldsAsync(Guid from, Guid to)
        {
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));
        }

        /// <summary>Ein Konto (Wurzel kind account → Person) mit einer Sitzung — der Keks, den der Browser hätte.</summary>
        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var self = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-p0rel-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, self.Id);
            return new Actor(name, account, root, self, secret);
        }

        /// <summary>Ein Bereich mit Epoche 1 — mit jawnem Schlüssel (wie ein öffentlicher Bereich ihn hat) oder ohne.</summary>
        private async Task<Guid> AreaAsync(string name, bool publicKey)
        {
            var id = Guid.NewGuid();
            await ExecAsync($"""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at, key_public) VALUES (@id, 1, N'initial', @now, {(publicKey ? "@pub" : "NULL")});
                """, ("@id", id), ("@name", $"zz-p0rel {name} {stamp}"), ("@now", now), ("@pub", RandomNumberGenerator.GetBytes(32)));
            return id;
        }

        private Task ValueAsync(Guid role, string field) =>
            ExecAsync("INSERT INTO app.person_value (role_id, field, value_sealed, updated_at) VALUES (@r, @f, @b, @now);",
                ("@r", role), ("@f", field), ("@b", Blob), ("@now", now));

        /// <summary>Eine Freigabe von VORHER, direkt geschrieben — so, wie sie vor S4 unter einen jawnen Schlüssel kam.</summary>
        private Task OldReleaseAsync(Guid role, string field, Guid area, int epoch) =>
            ExecAsync("""
                INSERT INTO app.person_release (role_id, field, area_id, epoch, sealed_blob, released_at)
                VALUES (@r, @f, @a, @e, @b, @now);
                """, ("@r", role), ("@f", field), ("@a", area), ("@e", epoch), ("@b", Blob), ("@now", now));

        private Task<int> ReleasesAsync(Guid role, string field, Guid area) =>
            CountAsync("SELECT COUNT(*) FROM app.person_release WHERE role_id = @r AND field = @f AND area_id = @a;",
                ("@r", role), ("@f", field), ("@a", area));

        private Task<int> ValuesCountAsync(Guid role, string field) =>
            CountAsync("SELECT COUNT(*) FROM app.person_value WHERE role_id = @r AND field = @f;", ("@r", role), ("@f", field));

        private Task<int> ChangesAsync(Guid thing) =>
            CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_kind = N'role' AND thing_id = @t;", ("@t", thing));

        /// <summary>Eine Handlung, unterschrieben mit <paramref name="signer"/> und <paramref name="by"/> — wie <c>signAct</c>.</summary>
        private static Roles.RoleActProof Act(string act, Guid roleId, string subject, Key signer, Key by, Guid? claimSigner = null)
        {
            var record = new RoleActRecord
            {
                Act = act, RoleId = roleId, Subject = subject, At = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                SignerRoleId = claimSigner ?? signer.Id, ByRoleId = by.Id
            };
            return new Roles.RoleActProof(act, Ids.ToText(roleId), subject, record.At, Ids.ToText(record.SignerRoleId),
                Base64Url.Encode(record.Sign(signer.Rsa)), Ids.ToText(record.ByRoleId), Base64Url.Encode(record.Sign(by.Rsa)));
        }

        private static Roles.RoleActProof ReleaseAct(Guid role, string field, Guid area, int epoch, Key signer, Actor by) =>
            Act("person-release", role, Roles.ActSubject.PersonRelease(field, area, epoch), signer, by.Root);

        private static Roles.RoleActProof WithdrawAct(Guid role, string field, Guid area, Key signer, Actor by) =>
            Act("person-withdraw", role, Roles.ActSubject.PersonWithdraw(field, area), signer, by.Root);

        private static Roles.RoleActProof ForgetAct(Guid role, string field, Key signer, Actor by) =>
            Act("person-forget", role, Roles.ActSubject.PersonForget(field), signer, by.Root);

        /// <summary>Der Endpunkt selbst (private Methode von <see cref="Person"/>), mit Keks wie im Browser.</summary>
        private async Task<(int Status, string Body)> CallAsync(string method, Actor who, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var body = new MemoryStream();
            ctx.Response.Body = body;

            var m = typeof(Person).GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(nameof(Person), method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(body.ToArray()));
        }

        private Task<(int Status, string Body)> ReleaseAsync(Actor who, Guid role, string field, Guid area, int epoch, Roles.RoleActProof? act) =>
            CallAsync("ReleaseAsync", who, role, new Person.ReleaseRequest(field, Ids.ToText(area), epoch, Base64Url.Encode(Blob), act));

        private Task<(int Status, string Body)> WithdrawAsync(Actor who, Guid role, string field, Guid area, Roles.RoleActProof? act) =>
            CallAsync("WithdrawAsync", who, role, new Person.WithdrawRequest(field, Ids.ToText(area), act));

        private Task<(int Status, string Body)> ForgetAsync(Actor who, Guid role, string field, Roles.RoleActProof? act) =>
            CallAsync("ForgetAsync", who, role, new Person.ForgetRequest(field, act));

        private Task<(int Status, string Body)> ValuesAsync(Actor who, Guid role) => CallAsync("ValuesAsync", who, role);

        /// <summary><c>underPublicKey</c> der Freigabe von <paramref name="field"/> an <paramref name="area"/> — <c>null</c>: keine solche.</summary>
        private static bool? UnderPublic(string body, Guid area, string field)
        {
            using var doc = JsonDocument.Parse(body);
            foreach (var r in doc.RootElement.GetProperty("releases").EnumerateArray())
            {
                if (r.GetProperty("areaId").GetString() == Ids.ToText(area) && r.GetProperty("field").GetString() == field)
                    return r.GetProperty("underPublicKey").GetBoolean();
            }
            return null;
        }

        private static bool Withdrawn(string body)
        {
            using var doc = JsonDocument.Parse(body);
            return doc.RootElement.GetProperty("withdrawn").GetBoolean();
        }

        /* -- Der Ablauf -------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            /*
             *   A: eigene Person Pa; FÜHRT die Gruppe G (Pa → G, unterschreibt mit G's Schlüssel) und die Person U unter G.
             *   B: eigene Person Pb; Mitglied von G (Pb → G) — erreicht G und U, hat aber keine ihrer Unterschriften.
             *   Bereiche: „closed" (Epoche 1 ohne jawnen Schlüssel), „open" (Epoche 1 mit jawnem Schlüssel).
             */
            var a = await AccountAsync("leader");
            var b = await AccountAsync("member");
            var g = await RoleAsync("group");
            var u = await RoleAsync("person");
            await HoldsAsync(a.Self.Id, g.Id);
            await HoldsAsync(b.Self.Id, g.Id);
            await HoldsAsync(g.Id, u.Id);
            var closed = await AreaAsync("closed", false);
            var open = await AreaAsync("open", true);

            await OwnPersonAsync(a, b, closed, open);
            await SharedGroupAsync(a, b, g, closed, open);
            await PersonUnderRoleAsync(a, b, g, u, closed);
            await UnderPublicKeyAsync(a, b, g, closed, open);
            await PersonOfTwoAccountsAsync(a, b, closed);
        }

        /// <summary>Die eigene Person: ohne Handlung — aber nie unter einen jawnen Schlüssel und nie unter eine unbekannte Epoche.</summary>
        private async Task OwnPersonAsync(Actor a, Actor b, Guid closed, Guid open)
        {
            var pa = a.Self.Id;
            await ValueAsync(pa, "phone");
            await ValueAsync(pa, "address");
            var changes = await ChangesAsync(pa);

            check((await ReleaseAsync(a, pa, "phone", closed, 1, null)).Status == 200 && await ReleasesAsync(pa, "phone", closed) == 1,
                "own person: releases without a signed act");
            check(await ChangesAsync(pa) == changes, "own person: no act needed, none recorded");
            check((await ReleaseAsync(b, pa, "phone", open, 1, null)).Status == 403, "own person: another account cannot release it (not its role)");

            var s4 = await ReleaseAsync(a, pa, "phone", open, 1, null);
            check(s4.Status == 409 && s4.Body.Contains("jawny klucz"), "S4: a release under an epoch with a public key is refused (409)");
            check(await ReleasesAsync(pa, "phone", open) == 0, "S4: nothing is written under the public key");

            check((await ReleaseAsync(a, pa, "phone", closed, 7, null)).Status == 409
                  && await CountAsync("SELECT COUNT(*) FROM app.person_release WHERE role_id = @r AND area_id = @a AND epoch = 1;", ("@r", pa), ("@a", closed)) == 1,
                "unknown epoch: 409, and the release stays under its epoch");
            check((await ReleaseAsync(a, pa, "address", Guid.NewGuid(), 1, null)).Status == 409
                  && await CountAsync("SELECT COUNT(*) FROM app.person_release WHERE role_id = @r AND field = N'address';", ("@r", pa)) == 0,
                "an area that does not exist has no epoch: 409, nothing written");
            check(await ChangesAsync(pa) == changes, "own person: refused releases write no record either");
        }

        /// <summary>§14.3 A9 — eine Gruppe: nur wer sie führt, mit ihrer Unterschrift; die Handlung steht in <c>app.change</c>.</summary>
        private async Task SharedGroupAsync(Actor a, Actor b, Key g, Guid closed, Guid open)
        {
            await ValueAsync(g.Id, "phone");
            var changes = await ChangesAsync(g.Id);
            var subject = Roles.ActSubject.PersonRelease("phone", closed, 1);

            check((await ReleaseAsync(b, g.Id, "phone", closed, 1, null)).Status == 400, "shared role: a member without an act (an old browser) is refused");
            check((await ReleaseAsync(b, g.Id, "phone", closed, 1, ReleaseAct(g.Id, "phone", closed, 1, b.Self, b))).Status == 403,
                "shared role: a member's own signature is refused (403)");
            check((await ReleaseAsync(b, g.Id, "phone", closed, 1, ReleaseAct(g.Id, "phone", closed, 1, b.Root, b))).Status == 403,
                "shared role: nor the member's account root");
            check((await ReleaseAsync(b, g.Id, "phone", closed, 1, Act("person-release", g.Id, subject, b.Self, b.Root, claimSigner: g.Id))).Status == 400,
                "shared role: a member claiming the role's signature with their own key is refused");
            check((await ReleaseAsync(a, g.Id, "phone", closed, 1, ReleaseAct(g.Id, "phone", closed, 1, g, b))).Status == 403,
                "shared role: the person signature of another account is refused");
            check((await ReleaseAsync(a, g.Id, "phone", closed, 1, ReleaseAct(g.Id, "phone", closed, 2, g, a))).Status == 400,
                "shared role: the leader's signature for another epoch does not cover this release");
            check(await ReleasesAsync(g.Id, "phone", closed) == 0 && await ChangesAsync(g.Id) == changes,
                "shared role: refused acts write nothing — no release, no record");

            var good = ReleaseAct(g.Id, "phone", closed, 1, g, a);
            check((await ReleaseAsync(a, g.Id, "phone", closed, 1, good)).Status == 200 && await ReleasesAsync(g.Id, "phone", closed) == 1,
                "shared role: the leader's signed act releases");
            check(await ChangesAsync(g.Id) == changes + 1
                  && await CountAsync("""
                      SELECT COUNT(*) FROM app.change
                      WHERE thing_kind = N'role' AND thing_id = @g AND act = N'person-release' AND role_id = @g AND by_role_id = @by
                        AND role_signature IS NOT NULL AND by_signature IS NOT NULL;
                      """, ("@g", g.Id), ("@by", a.Root.Id)) == 1,
                "shared role: the release is recorded in app.change with the role's and the account's signature");
            check((await ReleaseAsync(a, g.Id, "phone", closed, 1, good)).Status == 409 && await ChangesAsync(g.Id) == changes + 1,
                "shared role: the same signature a second time is a replay (409)");

            check((await ReleaseAsync(a, g.Id, "phone", open, 1, ReleaseAct(g.Id, "phone", open, 1, g, a))).Status == 409
                  && await ReleasesAsync(g.Id, "phone", open) == 0 && await ChangesAsync(g.Id) == changes + 1,
                "S4: not even the leader's signed act releases under a public key — nothing written, nothing recorded");
            check((await ReleaseAsync(a, g.Id, "email", closed, 1, ReleaseAct(g.Id, "email", closed, 1, g, a))).Status == 409
                  && await ChangesAsync(g.Id) == changes + 1,
                "shared role: a field the role does not have is 409, and the act's record goes back with the transaction");

            /* Zurückziehen und löschen: dasselbe. */
            check((await WithdrawAsync(b, g.Id, "phone", closed, null)).Status == 400, "withdraw, shared role: a member without an act is refused");
            check((await WithdrawAsync(b, g.Id, "phone", closed, WithdrawAct(g.Id, "phone", closed, b.Self, b))).Status == 403
                  && await ReleasesAsync(g.Id, "phone", closed) == 1,
                "withdraw, shared role: a member's own signature is refused (403) — the release stays");
            var withdrawn = await WithdrawAsync(a, g.Id, "phone", closed, WithdrawAct(g.Id, "phone", closed, g, a));
            check(withdrawn.Status == 200 && Withdrawn(withdrawn.Body) && await ReleasesAsync(g.Id, "phone", closed) == 0
                  && await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @g AND act = N'person-withdraw';", ("@g", g.Id)) == 1,
                "withdraw, shared role: the leader withdraws, and it is recorded");

            check((await ForgetAsync(b, g.Id, "phone", ForgetAct(g.Id, "phone", b.Self, b))).Status == 403 && await ValuesCountAsync(g.Id, "phone") == 1,
                "forget, shared role: a member's own signature is refused (403) — the value stays");
            check((await ForgetAsync(a, g.Id, "phone", ForgetAct(g.Id, "phone", g, a))).Status == 200 && await ValuesCountAsync(g.Id, "phone") == 0
                  && await CountAsync("SELECT COUNT(*) FROM app.change WHERE thing_id = @g AND act = N'person-forget';", ("@g", g.Id)) == 1,
                "forget, shared role: the leader forgets, and it is recorded");
        }

        /// <summary>Eine Person UNTER einer Rolle ist geteilt: unterschreiben kann nur, wer sie führt (sie selbst).</summary>
        private async Task PersonUnderRoleAsync(Actor a, Actor b, Key g, Key u, Guid closed)
        {
            await ValueAsync(u.Id, "phone");
            check((await ReleaseAsync(b, u.Id, "phone", closed, 1, ReleaseAct(u.Id, "phone", closed, 1, b.Self, b))).Status == 403,
                "person under a role: a member's own signature is refused (403)");
            check((await ReleaseAsync(a, u.Id, "phone", closed, 1, ReleaseAct(u.Id, "phone", closed, 1, g, a))).Status == 403,
                "person under a role: the signature of the role above it does not count — only the person's own");
            check((await ReleaseAsync(a, u.Id, "phone", closed, 1, ReleaseAct(u.Id, "phone", closed, 1, u, a))).Status == 200
                  && await ReleasesAsync(u.Id, "phone", closed) == 1 && await ChangesAsync(u.Id) == 1,
                "person under a role: who signs as the person releases, and it is recorded");
        }

        /// <summary>S4 — was VORHER unter einen jawnen Schlüssel kam: der Mensch sieht es und kann es zurückziehen.</summary>
        private async Task UnderPublicKeyAsync(Actor a, Actor b, Key g, Guid closed, Guid open)
        {
            var pa = a.Self.Id;
            await OldReleaseAsync(pa, "address", open, 1);
            var changes = await ChangesAsync(pa);

            var values = await ValuesAsync(a, pa);
            check(values.Status == 200 && UnderPublic(values.Body, open, "address") == true && UnderPublic(values.Body, closed, "phone") == false,
                "underPublicKey: true for the old release under a public epoch, false for the one under a closed epoch");
            check((await ValuesAsync(b, pa)).Status == 403, "underPublicKey: another account does not see the person's releases");

            var withdrawn = await WithdrawAsync(a, pa, "address", open, null);
            check(withdrawn.Status == 200 && Withdrawn(withdrawn.Body) && await ReleasesAsync(pa, "address", open) == 0 && await ChangesAsync(pa) == changes,
                "withdraw: the person takes the release under the public key back, without an act");
            values = await ValuesAsync(a, pa);
            check(values.Status == 200 && UnderPublic(values.Body, open, "address") is null && UnderPublic(values.Body, closed, "phone") == false,
                "withdraw: afterwards nothing of the person lies under a public key; the other release stays");

            /* Dasselbe für eine geteilte Rolle: das Mitglied sieht es, zurückziehen kann der Führende. */
            await ValueAsync(g.Id, "address");
            await OldReleaseAsync(g.Id, "address", open, 1);
            var seen = await ValuesAsync(b, g.Id);
            check(seen.Status == 200 && UnderPublic(seen.Body, open, "address") == true, "underPublicKey: a member of a shared role sees it too");
            check((await WithdrawAsync(b, g.Id, "address", open, null)).Status == 400 && await ReleasesAsync(g.Id, "address", open) == 1,
                "underPublicKey, shared role: a member cannot withdraw it");
            check((await WithdrawAsync(a, g.Id, "address", open, WithdrawAct(g.Id, "address", open, g, a))).Status == 200
                  && await ReleasesAsync(g.Id, "address", open) == 0,
                "underPublicKey, shared role: the leader withdraws it");
        }

        /// <summary>
        /// Eine Person, die ZWEI Konten selbst halten (Tiefe 1 bei beiden): geteilt — für keines die eigene. Wer sie
        /// nicht führt, kann nur mit den eigenen Schlüsseln unterschreiben (403); wer sie führt, unterschreibt als sie,
        /// und das steht in <c>app.change</c>. Endet die Kante des zweiten Kontos, ist sie wieder die eigene des ersten.
        /// </summary>
        private async Task PersonOfTwoAccountsAsync(Actor a, Actor b, Guid closed)
        {
            var twin = await RoleAsync("person");
            await HoldsAsync(a.Root.Id, twin.Id);
            await HoldsAsync(b.Root.Id, twin.Id);
            await ValueAsync(twin.Id, "phone");
            await ValueAsync(twin.Id, "email");

            check((await ReleaseAsync(b, twin.Id, "phone", closed, 1, null)).Status == 400 && await ReleasesAsync(twin.Id, "phone", closed) == 0,
                "person of two accounts: shared — the second account without an act is refused");
            check((await ReleaseAsync(b, twin.Id, "phone", closed, 1, ReleaseAct(twin.Id, "phone", closed, 1, b.Self, b))).Status == 403
                  && (await ReleaseAsync(b, twin.Id, "phone", closed, 1, ReleaseAct(twin.Id, "phone", closed, 1, b.Root, b))).Status == 403,
                "person of two accounts: without the person's sign key, the second account's own signatures are refused (403)");
            check((await ReleaseAsync(a, twin.Id, "phone", closed, 1, null)).Status == 400,
                "person of two accounts: not the first account's own person either — it needs the act too");
            check((await ForgetAsync(b, twin.Id, "phone", null)).Status == 400 && await ValuesCountAsync(twin.Id, "phone") == 1,
                "person of two accounts: forgetting without the act is refused as well");
            check(await ReleasesAsync(twin.Id, "phone", closed) == 0 && await ChangesAsync(twin.Id) == 0,
                "person of two accounts: refused acts write nothing");

            /* Wer die Person führt (ihren Signierschlüssel hat), unterschreibt als sie — hier das zweite Konto. */
            check((await ReleaseAsync(b, twin.Id, "phone", closed, 1, ReleaseAct(twin.Id, "phone", closed, 1, twin, b))).Status == 200
                  && await ReleasesAsync(twin.Id, "phone", closed) == 1
                  && await CountAsync("""
                      SELECT COUNT(*) FROM app.change
                      WHERE thing_kind = N'role' AND thing_id = @t AND act = N'person-release' AND role_id = @t AND by_role_id = @by;
                      """, ("@t", twin.Id), ("@by", b.Root.Id)) == 1,
                "person of two accounts: with the person's sign key (leading) the release works, and the act is in app.change");

            /* Die Kante des zweiten Kontos endet: wieder EIN Halter — die eigene Person des ersten, ohne Handlung. */
            await ExecAsync("UPDATE app.role_edge SET revoked_at = @now WHERE from_role_id = @b AND to_role_id = @t;",
                ("@now", DateTimeOffset.UtcNow), ("@b", b.Root.Id), ("@t", twin.Id));
            var changes = await ChangesAsync(twin.Id);
            check((await ReleaseAsync(a, twin.Id, "email", closed, 1, null)).Status == 200 && await ReleasesAsync(twin.Id, "email", closed) == 1
                  && await ChangesAsync(twin.Id) == changes,
                "person of two accounts: once the other account's edge has ended, the single holder releases without an act");
        }
    }
}
