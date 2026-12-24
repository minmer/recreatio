using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;

/// <summary>
/// 2026-12-24 — PHASE 1, Teil 1 (PEOPLE-AND-GROUPS.md §15, §17): DER UNTERSCHRIEBENE VERLAUF von Seiten, Bausteinen und
/// Menüs, und die Fassung 2 des Datensatzes einer Nachricht (mit der Person darin).
///
/// <para>
/// <b>Ohne Datenbank:</b> die Bytes (dieselben Vektoren wie <c>app-change-check.mjs</c>), was zu einer Anfrage passt
/// (<see cref="Changes.Check"/>), Unterschreiben und Prüfen, welche Fassung eine Nachricht nennt.
/// </para>
///
/// <para>
/// <b>Mit Datenbank</b> (<see cref="Phase0Db"/>, nie die Produktion): die echten Endpunkte über Reflexion, mit Keks,
/// Kopf <c>X-Change</c> und genau den Bytes des Körpers — Seite (Aussehen, Karte), Menü, Baustein (anlegen mit und
/// ohne Bereich, ändern, entfernen); fehlende, fremde, gefälschte, alte, wiederholte Unterschrift, falsche Rolle,
/// falsches Ding, falscher Inhalt, fremde Person; die Kette; der Verlauf nur für wen ändern darf; der Schalter aus;
/// eine Nachricht in Fassung 1 und 2 und ihre Bearbeitung. Zeilen mit dem Präfix <c>zz-chg</c>.
/// </para>
/// </summary>
internal static class ChangeChecks
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Vectors(check);
        Pure(check);

        var connection = Phase0Db.Connection("ChangeChecks");
        if (connection is null) { Console.WriteLine($"ChangeChecks: {count} checks passed (no database)."); return; }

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
        Console.WriteLine($"ChangeChecks: {count} checks passed (with database).");
    }

    /* -- Dieselben Bytes wie der Browser ------------------------------------------------------------------------ */

    private static void Vectors(Action<bool, string> check)
    {
        using var file = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "change-vectors.json")));
        var n = 0;
        foreach (var c in file.RootElement.GetProperty("changes").EnumerateArray())
        {
            var person = c.GetProperty("personId");
            var record = new ChangeRecord
            {
                Act = c.GetProperty("act").GetString()!,
                Thing = c.GetProperty("thing").GetString()!,
                RoleId = Guid.Parse(c.GetProperty("roleId").GetString()!),
                ByRoleId = Guid.Parse(c.GetProperty("byRoleId").GetString()!),
                PersonId = person.ValueKind == JsonValueKind.String ? Guid.Parse(person.GetString()!) : null,
                Body = c.GetProperty("body").GetString()!,
                At = c.GetProperty("at").GetInt64()
            };
            check(Encoding.UTF8.GetString(record.Bytes()) == c.GetProperty("canonical").GetString(),
                $"change vectors: {record.Act} — the Kernel bytes are the browser's bytes");
            check(ChangeRecord.BodyOf(Encoding.UTF8.GetBytes(c.GetProperty("bodyText").GetString()!)) == record.Body,
                $"change vectors: {record.Act} — the body print is SHA-256 of the request bytes, lower hex");
            n++;
        }
        check(n >= 2, "change vectors: the file has changes");

        var m = 0;
        foreach (var r in file.RootElement.GetProperty("messages").EnumerateArray())
        {
            var person = r.GetProperty("personId");
            var id = Guid.Parse(r.GetProperty("messageId").GetString()!);
            var record = new MessageVersionRecord
            {
                Id = id,
                MessageId = id,
                Version = r.GetProperty("version").GetInt32(),
                AuthorRoleId = Guid.Parse(r.GetProperty("authorRoleId").GetString()!),
                BodyHash = SHA256.HashData(Base64Url.Decode(r.GetProperty("sealedBody").GetString()!)),
                CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(r.GetProperty("createdAt").GetInt64()),
                RecordVersion = person.ValueKind == JsonValueKind.String ? 2 : 1,
                AuthorPersonId = person.ValueKind == JsonValueKind.String ? Guid.Parse(person.GetString()!) : null
            };
            check(Encoding.UTF8.GetString(Canonical.SerializeToUtf8(record.ToCanonicalValue())) == r.GetProperty("canonical").GetString(),
                $"message vectors: version {record.RecordVersion} — the Kernel bytes are the browser's bytes");
            m++;
        }
        check(m >= 2, "message vectors: the file has a version 1 and a version 2 record");
    }

    /* -- Ohne Datenbank ----------------------------------------------------------------------------------------- */

    private static void Pure(Action<bool, string> check)
    {
        var now = DateTimeOffset.UtcNow;
        var role = Guid.NewGuid();
        var root = Guid.NewGuid();
        var person = Guid.NewGuid();
        var thing = "page:zz-pure/strona";
        var body = ChangeRecord.BodyOf("{}"u8);
        var target = new Changes.Target("page", Guid.NewGuid(), thing, role);
        var sig = Base64Url.Encode(new byte[256]);

        Changes.Proof Proof(string act = "page-look", string? thingSaid = null, Guid? roleId = null, string? personId = "",
            string? bodySaid = null, long? at = null, Guid? by = null, string? signature = null) =>
            new(act, thingSaid ?? thing, Ids.ToText(roleId ?? role), personId == "" ? Ids.ToText(person) : personId,
                bodySaid ?? body, at ?? now.ToUnixTimeSeconds(), Ids.ToText(by ?? root), signature ?? sig);

        Changes.Refusal? Check(Changes.Proof? p, string act = "page-look") =>
            Changes.Check(p, act, target, root, body, now, out _, out _);

        check(Check(null) is { Status: 400, Code: "change-missing" }, "check change: none sent — 400 change-missing (the old-app message)");
        check(Check(Proof()) is null, "check change: the right act, thing, role, account, time and body pass");
        check(Check(Proof(act: "page-text")) is { Status: 400 }, "check change: a signature for another act is refused");
        check(Check(Proof(act: "page-frobnicate"), act: "page-frobnicate") is { Status: 400 }, "check change: an act that does not exist is refused");
        check(Check(Proof(thingSaid: "page:zz-pure/inna")) is { Status: 400 }, "check change: a signature for another thing is refused");
        var other = Guid.NewGuid();
        check(Check(Proof(roleId: other)) is { Status: 409, Code: "change-role" } wrong && wrong.RoleId == role,
            "check change: another role — 409 change-role, naming the role that allows it now");
        check(Check(Proof(by: Guid.NewGuid())) is { Status: 403 }, "check change: signed by the root of another account — 403");
        check(Check(Proof(personId: "not-a-guid")) is { Status: 400 }, "check change: an unreadable person is refused");
        check(Check(Proof(signature: Base64Url.Encode(new byte[16]))) is { Status: 400 }, "check change: a too short signature is refused");
        check(Check(Proof(at: now.AddMinutes(-11).ToUnixTimeSeconds())) is { Status: 400 }, "check change: older than ten minutes is refused");
        check(Check(Proof(at: now.AddMinutes(11).ToUnixTimeSeconds())) is { Status: 400 }, "check change: more than ten minutes ahead is refused");
        check(Check(Proof(at: now.AddMinutes(-9).ToUnixTimeSeconds())) is null, "check change: nine minutes old still passes");
        check(Check(Proof(bodySaid: ChangeRecord.BodyOf("{\"x\":1}"u8))) is { Status: 400 }, "check change: a signature over other content is refused");

        Changes.Check(Proof(), "page-look", target, root, body, now, out var record, out var signature);
        check(record is { Act: "page-look", Thing: "page:zz-pure/strona" } && record.RoleId == role && record.ByRoleId == root
              && record.PersonId == person && record.Body == body && signature.Length == 256,
            "check change: the record is rebuilt from the request; the person from the proof");
        Changes.Check(Proof(personId: null), "page-look", target, root, body, now, out var nobody, out _);
        check(nobody is { PersonId: null }, "check change: an account without a person signs with personId null");

        var header = Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(Proof(), Json));
        check(Changes.ProofOfText(header) == Proof() && Changes.ProofOfText("not json") is null
              && Changes.ProofOfText(Base64Url.Encode("{x"u8)) is null && Changes.ProofOfText(null) is null,
            "header: base64url JSON reads back; anything else is no proof");
        check(Changes.PageThing("a/b") == "page:a/b" && Changes.MenuThing("a/b") == "menu:a/b"
              && Changes.ModuleThing(role) == "module:" + Ids.ToText(role),
            "things: page:<path>, menu:<path>, module:<id> — as roles/change.ts names them");

        using var key = RSA.Create(2048);
        using var wrongKey = RSA.Create(2048);
        var signed = record!.Sign(key);
        check(record.Verify(key, signed), "change record: a signature verifies");
        check(!(record with { Body = ChangeRecord.BodyOf("x"u8) }).Verify(key, signed) && !(record with { At = record.At + 1 }).Verify(key, signed)
              && !(record with { RoleId = Guid.NewGuid() }).Verify(key, signed) && !(record with { PersonId = null }).Verify(key, signed)
              && !(record with { Thing = "page:x" }).Verify(key, signed),
            "change record: every field is part of the signature");
        check(!record.Verify(wrongKey, signed), "change record: another key does not verify it");

        check(Chat.RecordVOf(2) == 2 && Chat.RecordVOf(1) == 1 && Chat.RecordVOf(null) == 1 && Chat.RecordVOf(3) == 1,
            "message record: 2 when the browser says 2, otherwise version 1 as before");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------------------------ */

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, string Secret);

    private sealed class Host : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "Api.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();

        /// <summary>Der Schalter aus (<see cref="Changes.Switch"/> = false) — wie eine appsettings.json, die ihn abschaltet.</summary>
        private static readonly IServiceProvider SwitchedOff = new ServiceCollection().AddLogging()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?> { [Changes.Switch] = "false" }).Build())
            .BuildServiceProvider();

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

        private async Task<object?> ScalarAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            var v = await cmd.ExecuteScalarAsync();
            return v is DBNull ? null : v;
        }

        private async Task<int> FailsWith(string sql, params (string Name, object Value)[] args)
        {
            try { await ExecAsync(sql, args); return 0; }
            catch (SqlException e) { return e.Number; }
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

        private async Task HoldsAsync(Guid from, Guid to) =>
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        /// <summary>Ein Konto (Wurzel kind account → Person) mit einer Sitzung — der Keks, den der Browser hätte.</summary>
        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-chg-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(name, account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-chg {stamp} {name}"), ("@now", now));
            return id;
        }

        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by) =>
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at, revoked_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now), NULL);
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now));

        /// <summary>Eine Unterschrift wie <c>signChange</c> im Browser — mit <paramref name="key"/> (sonst die eigene Wurzel).</summary>
        private static Changes.Proof Sign(
            Actor who, string act, string thing, Guid roleId, Guid? person, string bodyText,
            long? at = null, Guid? by = null, RSA? key = null)
        {
            var record = new ChangeRecord
            {
                Act = act, Thing = thing, RoleId = roleId, ByRoleId = by ?? who.Root.Id, PersonId = person,
                Body = ChangeRecord.BodyOf(Encoding.UTF8.GetBytes(bodyText)), At = at ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            };
            return new Changes.Proof(act, thing, Ids.ToText(roleId), person is { } p ? Ids.ToText(p) : null, record.Body, record.At,
                Ids.ToText(record.ByRoleId), Base64Url.Encode(record.Sign(key ?? who.Root.Rsa)));
        }

        /// <summary>Der Endpunkt selbst (private Methode), mit Keks, Kopf und genau diesen Bytes im Körper — wie im Browser.</summary>
        private async Task<(int Status, string Body)> CallAsync(
            Type type, string method, Actor who, Changes.Proof? proof, string bodyText, IServiceProvider? services, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = services ?? Services };
            ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            if (proof is not null) ctx.Request.Headers[Changes.Header] = Base64Url.Encode(JsonSerializer.SerializeToUtf8Bytes(proof, Json));
            ctx.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(bodyText));
            var response = new MemoryStream();
            ctx.Response.Body = response;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        private const string LookText = "{\"mode\":\"page\",\"theme\":null}";

        private Task<(int Status, string Body)> LookAsync(Actor who, string path, Changes.Proof? proof, string? sent = null, IServiceProvider? services = null) =>
            CallAsync(typeof(Page), "SaveLookAsync", who, proof, sent ?? LookText, services, path,
                JsonSerializer.Deserialize<Page.LookRequest>(sent ?? LookText, Json));

        private Task<(int Status, string Body)> ListAsync(Actor who, string thing) =>
            CallAsync(typeof(Changes), "ListAsync", who, null, "", null, thing);

        private sealed record Row(int Seq, string Act, Guid Role, Guid By, Guid? Area, byte[] Record, byte[] Hash, byte[] Signature,
            byte[]? Prev, byte[] Chain);

        private async Task<List<Row>> RowsAsync(string kind, Guid thing)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("""
                SELECT seq, act, role_id, by_role_id, area_id, record, record_sha256, by_signature, prev_sha256, chain_sha256
                FROM app.change WHERE thing_kind = @k AND thing_id = @t ORDER BY seq;
                """, c);
            cmd.Parameters.AddWithValue("@k", kind);
            cmd.Parameters.AddWithValue("@t", thing);
            var rows = new List<Row>();
            await using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                rows.Add(new Row(r.GetInt32(0), r.GetString(1), r.GetGuid(2), r.GetGuid(3), r.IsDBNull(4) ? null : r.GetGuid(4),
                    (byte[])r[5], (byte[])r[6], (byte[])r[7], r.IsDBNull(8) ? null : (byte[])r[8], (byte[])r[9]));
            }
            return rows;
        }

        private static bool Verifies(Key key, Row row)
        {
            using var rsa = RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(key.Rsa.ExportSubjectPublicKeyInfo(), out _);
            return LedgerEntry.Verify(rsa, SHA256.HashData(row.Record), row.Signature);
        }

        private static JsonElement Parse(string body) => JsonDocument.Parse(body.Length == 0 ? "{}" : body).RootElement.Clone();

        private static string? Field(string body, string name) =>
            Parse(body).TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

        /* -- Der Ablauf -------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            var a = await AccountAsync("a");
            var b = await AccountAsync("b");
            var withPerson = await ScalarAsync("SELECT COL_LENGTH('app.change', 'person_role_id');") is not null;
            check(withPerson, "0150: app.change.person_role_id exists on the test database");

            /* Eine Gruppe R, die A's Person hält; R führt die Adresse — wie eine Pfarrei ihre Seite. */
            var r = await RoleAsync("group");
            await HoldsAsync(a.Person.Id, r.Id);
            var path = $"zz-chg-{stamp}";
            var slug = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@id, @p, @old, @r, @old);
                """, ("@id", slug), ("@p", path), ("@old", new DateTimeOffset(2020, 1, 1, 0, 0, 0, TimeSpan.Zero)), ("@r", r.Id));
            var thing = Changes.PageThing(path);

            await PageAsync(a, b, r, slug, path, thing, withPerson);
            await MenuAsync(a, r, path);
            await ModuleAsync(a, b, r);
            await MessagesAsync(a);
        }

        private async Task PageAsync(Actor a, Actor b, Key r, Guid slug, string path, string thing, bool withPerson)
        {
            var none = await LookAsync(a, path, null);
            check(none.Status == 400 && Field(none.Body, "code") == "change-missing" && (await RowsAsync("page", slug)).Count == 0,
                "page: a save without a signature is refused (400 change-missing) and nothing is written");

            var first = Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText);
            var saved = await LookAsync(a, path, first);
            var rows = await RowsAsync("page", slug);
            check(saved.Status == 200 && rows.Count == 1, "page: a signed save goes through and leaves one record");
            var one = rows[0];
            var expected = new ChangeRecord
            {
                Act = "page-look", Thing = thing, RoleId = r.Id, ByRoleId = a.Root.Id, PersonId = a.Person.Id,
                Body = ChangeRecord.BodyOf(Encoding.UTF8.GetBytes(LookText)), At = first.At
            };
            check(one is { Seq: 1, Act: "page-look", Prev: null } && one.Role == r.Id && one.By == a.Root.Id && one.Area is null
                  && one.Record.SequenceEqual(expected.Bytes()) && one.Hash.SequenceEqual(SHA256.HashData(one.Record))
                  && one.Chain.SequenceEqual(Roles.ChainOf(null, one.Hash)),
                "page: the record names the role that leads the address, the account root and the person; the first link of the chain");
            check(Verifies(a.Root, one), "page: the stored signature verifies against the root's public key");
            if (withPerson)
            {
                check(await ScalarAsync("SELECT person_role_id FROM app.change WHERE thing_kind = N'page' AND thing_id = @t;", ("@t", slug)) is Guid p
                      && p == a.Person.Id,
                    "page: 0150 — the person also stands in its own column");
            }
            check(await ScalarAsync("SELECT page_mode FROM app.slug WHERE id = @id;", ("@id", slug)) as string == "page",
                "page: the change itself is saved");

            check((await LookAsync(a, path, first)).Status == 409 && (await RowsAsync("page", slug)).Count == 1,
                "page: the same signature a second time is refused (409) — no second record");

            var foreignRoot = Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText, by: b.Root.Id, key: b.Root.Rsa);
            check((await LookAsync(a, path, foreignRoot)).Status == 403, "page: signed by another account's root — 403");

            using var forger = RSA.Create(2048);
            check((await LookAsync(a, path, Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText, key: forger))).Status == 400,
                "page: a forged signature (wrong key, own root named) — 400");

            const string other = "{\"mode\":\"slides\",\"theme\":null}";
            check((await LookAsync(a, path, Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText), sent: other)).Status == 400
                  && await ScalarAsync("SELECT page_mode FROM app.slug WHERE id = @id;", ("@id", slug)) as string == "page",
                "page: a signature over other content than what arrived — 400, nothing changes");

            var wrongRole = await LookAsync(a, path, Sign(a, "page-look", thing, a.Root.Id, a.Person.Id, LookText));
            check(wrongRole.Status == 409 && Field(wrongRole.Body, "code") == "change-role" && Field(wrongRole.Body, "roleId") == Ids.ToText(r.Id),
                "page: signed for another role — 409 change-role with the role that leads the address (the browser signs again)");

            check((await LookAsync(a, path, Sign(a, "page-look", "page:zz-chg-elsewhere", r.Id, a.Person.Id, LookText))).Status == 400,
                "page: a signature for another page — 400");
            check((await LookAsync(a, path, Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText,
                    at: DateTimeOffset.UtcNow.AddMinutes(-11).ToUnixTimeSeconds()))).Status == 400,
                "page: a signature older than ten minutes — 400");
            check((await LookAsync(a, path, Sign(a, "page-look", thing, r.Id, b.Person.Id, LookText))).Status == 403,
                "page: a person of another account — 403");
            check((await RowsAsync("page", slug)).Count == 1, "page: none of the refused saves left a record");

            /* Die zweite Änderung, ohne Person (ein Konto, das noch keine hat, unterschreibt mit null). */
            const string logic = "{\"logic\":\"{\\\"nodes\\\":[]}\"}";
            var second = await CallAsync(typeof(Page), "SaveLogicAsync", a, Sign(a, "page-logic", thing, r.Id, null, logic), logic, null,
                path, JsonSerializer.Deserialize<Page.LogicRequest>(logic, Json));
            rows = await RowsAsync("page", slug);
            check(second.Status == 200 && rows.Count == 2 && rows[1] is { Seq: 2, Act: "page-logic" }
                  && rows[1].Prev is { } prev && prev.SequenceEqual(rows[0].Chain)
                  && rows[1].Chain.SequenceEqual(Roles.ChainOf(rows[0].Chain, rows[1].Hash)),
                "page: a second change is link 2 of the same chain (prev = the first link)");

            check(await FailsWith("UPDATE app.change SET act = N'page-text' WHERE thing_kind = N'page' AND thing_id = @t;", ("@t", slug)) == 51480,
                "append only: a record cannot be changed (51480)");

            /* Der Verlauf: wer ändern darf, sieht ihn; sonst niemand. */
            var list = await ListAsync(a, thing);
            var doc = Parse(list.Body);
            var changes = doc.TryGetProperty("changes", out var cs) ? cs.EnumerateArray().ToList() : [];
            check(list.Status == 200 && changes.Count == 2 && changes[0].GetProperty("seq").GetInt32() == 2
                  && changes[1].GetProperty("personId").GetString() == Ids.ToText(a.Person.Id)
                  && changes[0].GetProperty("personId").ValueKind == JsonValueKind.Null
                  && changes[1].GetProperty("roleId").GetString() == Ids.ToText(r.Id),
                "history: who may edit reads role · person · time, the newest first");
            check(doc.TryGetProperty("before", out var before) && before.GetBoolean(),
                "history: a page older than the record says „before the record began”");
            check((await ListAsync(b, thing)).Status == 403, "history: someone who may not edit the page does not see it (403)");

            var role = await CallAsync(typeof(Changes), "RoleEndpointAsync", a, null, "", null, thing, null);
            var persons = Parse(role.Body).TryGetProperty("persons", out var ps) ? ps.EnumerateArray().Select(x => x.GetString()).ToList() : [];
            check(role.Status == 200 && Field(role.Body, "roleId") == Ids.ToText(r.Id) && persons.FirstOrDefault() == Ids.ToText(a.Person.Id),
                "role: the browser learns the role that allows it and the person that holds it");

            /* Der Schalter aus: ohne Kopf wie vorher; eine mitgeschickte Unterschrift wird trotzdem geprüft. */
            const string slides = "{\"mode\":\"slides\",\"theme\":null}";
            var off = await LookAsync(a, path, null, sent: slides, services: SwitchedOff);
            check(off.Status == 200 && (await RowsAsync("page", slug)).Count == 2
                  && await ScalarAsync("SELECT page_mode FROM app.slug WHERE id = @id;", ("@id", slug)) as string == "slides",
                "switch off: an unsigned save goes through as before, with no record");
            check((await LookAsync(a, path, Sign(a, "page-look", thing, r.Id, a.Person.Id, LookText, key: forger), services: SwitchedOff)).Status == 400,
                "switch off: a signature that is sent is still checked");
        }

        private async Task MenuAsync(Actor a, Key r, string path)
        {
            var body = $"{{\"path\":\"{path}\",\"items\":[],\"uses\":null}}";
            var thing = Changes.MenuThing(path);
            var saved = await CallAsync(typeof(Menu), "SaveAsync", a, Sign(a, "menu-save", thing, r.Id, a.Person.Id, body), body, null,
                JsonSerializer.Deserialize<Menu.SaveRequest>(body, Json));
            var slug = (Guid)(await ScalarAsync("SELECT id FROM app.slug WHERE path = @p;", ("@p", path)))!;
            var rows = await RowsAsync("menu", slug);
            check(saved.Status == 200 && rows.Count == 1 && rows[0] is { Seq: 1, Act: "menu-save" } && rows[0].Role == r.Id,
                "menu: a signed save has its own chain beside the page's");
            check((await CallAsync(typeof(Menu), "SaveAsync", a, null, body, null, JsonSerializer.Deserialize<Menu.SaveRequest>(body, Json))).Status == 400,
                "menu: unsigned — 400");
        }

        private async Task ModuleAsync(Actor a, Actor b, Key r)
        {
            var area = await AreaAsync("modules");
            await MemberAsync(r.Id, area, "write", a.Person.Id);

            var id = Guid.NewGuid();
            var thing = Changes.ModuleThing(id);
            var create = $"{{\"moduleId\":\"{Ids.ToText(id)}\",\"kind\":\"text\",\"name\":\"zz-chg {stamp}\",\"areaId\":\"{Ids.ToText(area)}\",\"config\":null}}";
            var made = await CallAsync(typeof(Api.Module), "CreateAsync", a, Sign(a, "module-create", thing, r.Id, a.Person.Id, create), create, null,
                JsonSerializer.Deserialize<Api.Module.CreateRequest>(create, Json));
            var rows = await RowsAsync("module", id);
            check(made.Status == 200 && rows.Count == 1 && rows[0] is { Seq: 1, Act: "module-create" } && rows[0].Role == r.Id && rows[0].Area == area,
                "module: created in an area — recorded with the role that writes there and the area");

            var wrong = await CallAsync(typeof(Api.Module), "CreateAsync", a, Sign(a, "module-create", Changes.ModuleThing(Guid.NewGuid()), r.Id, a.Person.Id, create),
                create, null, JsonSerializer.Deserialize<Api.Module.CreateRequest>(create, Json));
            check(wrong.Status == 400, "module: a signature for another module id — 400");

            var update = $"{{\"name\":\"zz-chg {stamp} 2\",\"areaId\":\"{Ids.ToText(area)}\"}}";
            var saved = await CallAsync(typeof(Api.Module), "UpdateAsync", a, Sign(a, "module-save", thing, r.Id, a.Person.Id, update), update, null,
                id, JsonSerializer.Deserialize<Api.Module.UpdateRequest>(update, Json));
            rows = await RowsAsync("module", id);
            check(saved.Status == 200 && rows.Count == 2 && rows[1] is { Seq: 2, Act: "module-save" } && rows[1].Prev is not null,
                "module: a save is the next link");

            var listed = await ListAsync(a, thing);
            check(listed.Status == 200 && Parse(listed.Body).GetProperty("changes").GetArrayLength() == 2,
                "module: who tends it reads its history");
            check((await ListAsync(b, thing)).Status == 403, "module: someone without the area does not (403)");

            var removed = await CallAsync(typeof(Api.Module), "RemoveAsync", a, Sign(a, "module-remove", thing, r.Id, a.Person.Id, ""), "", null,
                id, null);
            rows = await RowsAsync("module", id);
            check(removed.Status == 200 && rows.Count == 3 && rows[2].Act == "module-remove"
                  && await ScalarAsync("SELECT COUNT(*) FROM app.module WHERE id = @id;", ("@id", id)) is 0,
                "module: removing is the last link, and the module is gone");
            check((await ListAsync(a, thing)).Status == 404,
                "module: the history of a module that is gone is read by nobody (no account gets it by the id alone)");

            /* Ohne Bereich: noch auf keiner Seite — das Konto selbst erlaubt es. */
            var loose = Guid.NewGuid();
            var looseBody = $"{{\"moduleId\":\"{Ids.ToText(loose)}\",\"kind\":\"text\",\"name\":\"zz-chg {stamp} loose\",\"areaId\":null,\"config\":null}}";
            var role = await CallAsync(typeof(Changes), "RoleEndpointAsync", a, null, "", null, Changes.ModuleThing(loose), null);
            check(Field(role.Body, "roleId") == Ids.ToText(a.Root.Id), "module: without an area the browser is told to sign for the account itself");
            var looseMade = await CallAsync(typeof(Api.Module), "CreateAsync", a, Sign(a, "module-create", Changes.ModuleThing(loose), a.Root.Id, a.Person.Id, looseBody),
                looseBody, null, JsonSerializer.Deserialize<Api.Module.CreateRequest>(looseBody, Json));
            var looseRows = await RowsAsync("module", loose);
            check(looseMade.Status == 200 && looseRows.Count == 1 && looseRows[0].Role == a.Root.Id && looseRows[0].Area is null,
                "module: created without an area — recorded with the account root as the role");
        }

        /* -- Nachrichten: Fassung 1 und 2 ----------------------------------------------------------------------- */

        private async Task<(int Status, string Body)> PostAsync(Actor a, Guid chat, Guid message, byte[] sealedBody, long at, int? recordV, int signV)
        {
            var record = new MessageVersionRecord
            {
                Id = message, MessageId = message, Version = 1, AuthorRoleId = a.Person.Id, BodyHash = SHA256.HashData(sealedBody),
                CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(at), RecordVersion = signV, AuthorPersonId = signV == 2 ? a.Person.Id : null
            };
            var body = new Chat.PostRequest(Ids.ToText(message), Ids.ToText(a.Person.Id), 1, Base64Url.Encode(sealedBody),
                Base64Url.Encode(record.Sign(a.Person.Rsa)), at, Silent: true, RecordV: recordV);
            var push = new Push(db, new ConfigurationBuilder().Build(), new Host(), NullLogger<Push>.Instance);
            return await CallAsync(typeof(Chat), "PostAsync", a, null, "", null, push, chat, body);
        }

        private async Task MessagesAsync(Actor a)
        {
            var area = await AreaAsync("chat");
            await MemberAsync(a.Person.Id, area, "write", a.Person.Id);
            var chat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, pair_key, created_at, posting_policy, created_by_role_id)
                VALUES (@id, @area, N'group', NULL, @now, N'members', @by);
                """, ("@id", chat), ("@area", area), ("@now", now), ("@by", a.Person.Id));
            var withV = await ScalarAsync("SELECT COL_LENGTH('app.chat_message', 'record_v');") is not null;

            byte[] sealedBody = [9, 8, 7, 6, 5, 4, 3, 2];
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

            var v1 = Guid.NewGuid();
            check((await PostAsync(a, chat, v1, sealedBody, at, null, 1)).Status == 200, "message: version 1 (an app from before) is still accepted");
            var v2 = Guid.NewGuid();
            check((await PostAsync(a, chat, v2, sealedBody, at, 2, 2)).Status == 200, "message: version 2, with the person inside, is accepted");
            if (withV)
            {
                check(await ScalarAsync("SELECT record_v FROM app.chat_message WHERE id = @id;", ("@id", v1)) is null
                      && await ScalarAsync("SELECT record_v FROM app.chat_message WHERE id = @id;", ("@id", v2)) is byte two && two == 2,
                    "message: 0150 — record_v says which version was signed (NULL = 1)");
            }
            check((await PostAsync(a, chat, Guid.NewGuid(), sealedBody, at, null, 2)).Status == 400,
                "message: signed as version 2 but sent as version 1 — the signature does not fit (400)");
            check((await PostAsync(a, chat, Guid.NewGuid(), sealedBody, at, 2, 1)).Status == 400,
                "message: signed as version 1 but sent as version 2 — 400");

            /* Bearbeiten in Fassung 2: die Person der Nachricht ist mit unterschrieben. */
            byte[] edited = [1, 1, 2, 3, 5, 8, 13, 21];
            var editAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var version = new MessageVersionRecord
            {
                Id = v2, MessageId = v2, Version = 2, AuthorRoleId = a.Person.Id, BodyHash = SHA256.HashData(edited),
                CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(editAt), RecordVersion = 2, AuthorPersonId = a.Person.Id
            };
            var edit = await CallAsync(typeof(Chat), "EditAsync", a, null, "", null, v2,
                new Chat.EditRequest(2, 1, Base64Url.Encode(edited), Base64Url.Encode(version.Sign(a.Person.Rsa)), editAt, RecordV: 2));
            check(edit.Status == 200, "message: an edit signed as version 2 is accepted");
            if (withV)
            {
                check(await ScalarAsync("SELECT record_v FROM app.chat_message_version WHERE message_id = @id AND version = 2;", ("@id", v2)) is byte e && e == 2,
                    "message: the version row says it was signed as version 2");
            }

            await ExecAsync("""
                DELETE FROM app.chat_read WHERE chat_id = @c;
                DELETE FROM app.chat_message_version WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id = @c);
                DELETE FROM app.chat_message WHERE chat_id = @c;
                DELETE FROM app.chat WHERE id = @c;
                """, ("@c", chat));
        }
    }
}
