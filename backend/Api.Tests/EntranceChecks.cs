using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;

/// <summary>
/// 2026-12-29 — THE ENTRANCE OF A GROUP, what the service adds for it:
/// <list type="number">
/// <item><c>GET /area/{id}/ask</c> and <c>POST</c>: a group that does not take requests answers like one that does not
///   exist; an open one never names itself; one request per person at a time; a request gives no right whatever.</item>
/// <item><c>GET /workspace/tasks</c> for a link: the tasks of the areas it reads, of no other, none without a valid link.</item>
/// <item><c>GET /seat/{token}/libraries</c>: the collections of the areas the seat reads, never notes, nothing to write.</item>
/// </list>
/// On a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-entrance</c>.
/// </summary>
internal static class EntranceChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var a = Guid.NewGuid();
        check(Form.Askable([("line", true, a), ("text", false, a)]), "ask: a name and a message can be asked");
        check(!Form.Askable([("line", true, a), ("text", true, a)]), "ask: a second required question cannot be answered there");
        check(!Form.Askable([("line", true, a), ("consent", true, a)]), "ask: a consent the page cannot show is not sent past");
        check(!Form.Askable([("text", false, a)]) && !Form.Askable([]), "ask: without a line for the name there is no asking");
        check(!Form.Askable([("line", true, a), ("text", false, Guid.NewGuid())]), "ask: the answers go to one intake");

        var id = Ids.ToText(a);
        Form.ValueIn Value(string field, int size, string? seat = null) => new(field, new string('A', size), "AAAA", seat);
        check(Form.AskValues([Value(id, 20, "AAAA")]) is [{ SeatKeySealed: null }], "ask: no key for a seat is kept with a request");
        check(Form.AskValues([Value(id, 20), Value(id.ToUpperInvariant(), 20)]) is null, "ask: each question once");
        check(Form.AskValues([Value(id, 20), Value(a.ToString("N"), 20)]) is null && Form.AskValues([Value(id, 20), Value(a.ToString("B"), 20)]) is null, "ask: however its id is spelled");
        check(Form.AskValues([Value(id, Form.MaxAskValue)]) is not null && Form.AskValues([Value(id, Form.MaxAskValue + 1)]) is null, "ask: a message has a measure");
        check(Form.AskValues([new Form.ValueIn(id, "AAAA", new string('A', Form.MaxAskKey + 1), null)]) is null, "ask: and so has its key");

        var connection = Phase0Db.Connection("EntranceChecks");
        if (connection is null) { Console.WriteLine($"EntranceChecks: {count} checks passed (without database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await new Scenario(connection, check).RunAsync(); }
        finally { Environment.SetEnvironmentVariable("API_CONNECTION", before); }
        Console.WriteLine($"EntranceChecks: {count} checks passed (with database).");
    }

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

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
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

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
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-entrance-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root),
                ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-entrance {stamp} {name}"), ("@now", now));
            return id;
        }

        /// <summary>A certificate and the key of the epoch: what <c>Area.GrantAsync</c> writes for a member.</summary>
        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            SELECT NEWID(), @role, N'epoch', @area, 1, @b, @role, @now
             WHERE NOT EXISTS (SELECT 1 FROM app.key_grant WHERE role_id = @role AND key_kind = N'epoch' AND key_ref = @area AND key_epoch = 1);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private Task ControllerAsync(Guid area, string name) => ExecAsync("""
            DECLARE @id uniqueidentifier = NEWID();
            INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
            INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, @name, @since);
            INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
            """, ("@area", area), ("@name", name), ("@since", now.AddDays(-1)));

        private async Task<(int Status, string Body)> CallAsync(Type type, string method, object?[] rest, Actor? who = null, string? proof = null)
        {
            var ctx = new DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            if (proof is not null) ctx.Request.Headers[Callers.Header] = proof;
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        private Task<(int Status, string Body)> AskAsync(Guid area, Actor? who = null) => CallAsync(typeof(Form), "AskAsync", [area], who);

        private Task<(int Status, string Body)> SendAsync(Guid area, Actor? who, Guid person, params Guid[] fields)
        {
            var push = new Push(db, new ConfigurationBuilder().Build(), new Host(), NullLogger<Push>.Instance);
            var sealedValue = Base64Url.Encode(new byte[40]);
            return CallAsync(typeof(Form), "SendAskAsync",
                [push, area, new Form.AskRequest(Ids.ToText(person), fields.Select(f => new Form.ValueIn(Ids.ToText(f), sealedValue, sealedValue, null)).ToList())], who);
        }

        public async Task RunAsync()
        {
            await AskingAsync();
            await AskKeyAsync();
            await BackAgainAsync();
            await TasksAsync();
            await SeatAsync();
        }

        /* -- Asking ---------------------------------------------------------------------------------------------- */

        private async Task AskingAsync()
        {
            var leader = await AccountAsync("leader");
            var stranger = await AccountAsync("stranger");
            var other = await AccountAsync("other");
            var g = await AreaAsync("secret-name");
            await MemberAsync(leader.Person, g, "admin");

            var nothing = await AskAsync(Guid.NewGuid(), stranger);
            check(nothing.Status == 404, "ask: a group that does not exist — 404");
            async Task SameAsNothing(string what)
            {
                var here = await AskAsync(g, stranger);
                check(here.Status == 404 && here.Body == nothing.Body, $"ask: {what} answers exactly like nothing");
                check((await SendAsync(g, stranger, stranger.Person)).Body == nothing.Body, $"ask: {what} — and takes no request");
            }
            await SameAsNothing("a group that never opened the asking");

            var form = Guid.NewGuid();
            var name = Guid.NewGuid();
            var message = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @g);
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id, is_required) VALUES (@n, @m, N'line', 0, @b, 1, @now, @g, 1);
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id, is_required) VALUES (@t, @m, N'text', 1, @b, 1, @now, @g, 0);
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@g, @b, @b, @by, @now);
                """, ("@m", form), ("@g", g), ("@n", name), ("@t", message), ("@b", Blob), ("@by", leader.Person), ("@now", now));
            await ControllerAsync(g, "Verein Beispiel");
            await SameAsNothing("a form nobody marked for asking");

            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@g, N'form', @k, @m, @now);",
                ("@g", g), ("@k", Form.AskKey), ("@m", form), ("@now", now));
            var open = await AskAsync(g, stranger);
            check(open.Status == 200, $"ask: open (got {open.Status}: {open.Body})");
            check(!open.Body.Contains("secret-name") && !open.Body.Contains("zz-entrance"), "ask: the name of the group does not go out");
            check(!open.Body.Contains(Ids.ToText(form)) && !open.Body.Contains("label", StringComparison.OrdinalIgnoreCase), "ask: neither which form it is nor its sealed questions");
            check(!open.Body.Contains("intakeAreaId"), "ask: nor where the answers go");
            check(!open.Body.Contains(Ids.ToText(leader.Person)) && !open.Body.Contains(Ids.ToText(leader.Account)), "ask: nor who leads the group");
            check(open.Body.Contains("Verein Beispiel"), "ask: who is responsible for the data stands there");
            check(Mine(open.Body) is null && Mine((await AskAsync(g)).Body) is null, "ask: nobody has asked yet, and a guest hears nothing of requests");

            /* A form of another group under this group's key asks for nobody. */
            var elsewhere = await AreaAsync("elsewhere");
            await ExecAsync("INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@g, N'form', @k, @m, @now);",
                ("@g", elsewhere), ("@k", Form.AskKey), ("@m", form), ("@now", now));
            check((await AskAsync(elsewhere, stranger)).Status == 404, "ask: the form of another group does not count");

            check((await SendAsync(g, null, stranger.Person, name)).Status == 401, "ask: without an account nobody asks");
            check((await SendAsync(g, stranger, other.Person, name)).Status == 403, "ask: not in the name of somebody else");
            check((await SendAsync(g, stranger, stranger.Root, name)).Status == 403, "ask: not as the account itself");
            check((await SendAsync(g, stranger, stranger.Person)).Status == 400, "ask: not without a name");
            var member = await SendAsync(g, leader, leader.Person, name);
            check(member.Status == 409 && member.Body.Contains("\"member\""), "ask: who belongs does not ask");

            /* Through a role (a link joined to the account): reads, cannot sign for the role, may ask to be let in by name. */
            var byLink = await AccountAsync("by-link");
            var position = await RoleAsync("role");
            await MemberAsync(position, g, "write");
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @p, @r, @p, @b, @now, N'holds');
                """, ("@p", byLink.Person), ("@r", position), ("@b", Blob), ("@now", now));
            var named = await SendAsync(g, byLink, byLink.Person, name);
            check(named.Status == 200, $"ask: who is here only through a link may ask to be let in by name (got {named.Status}: {named.Body})");

            var sent = await SendAsync(g, stranger, stranger.Person, name, message);
            check(sent.Status == 200, $"ask: sent (got {sent.Status}: {sent.Body})");
            check(await CountAsync("SELECT COUNT(*) FROM app.registration WHERE part_id = @m AND role_id = @p AND access_id IS NULL AND claim_sha256 IS NULL;",
                ("@m", form), ("@p", stranger.Person)) == 1, "ask: the request hangs on the person, without a seat");
            check(Mine((await AskAsync(g, stranger)).Body) == "waiting" && Mine((await AskAsync(g, other)).Body) is null, "ask: the person sees it is waiting, nobody else does");
            var twice = await SendAsync(g, stranger, stranger.Person, name);
            check(twice.Status == 409 && twice.Body.Contains("\"waiting\""), "ask: one request at a time");

            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                check(!await Area.MayAsync(c, stranger.Account, g, Capability.Read, default), "ask: asking gives no right");
                check(!(await Agenda.HeldAreasAsync(c, stranger.Account, default)).Contains(g), "ask: and no key");
            }

            for (var i = 0; i < Form.MaxAsks; i++)
            {
                await ExecAsync("UPDATE app.registration SET is_hidden = 1 WHERE part_id = @m AND role_id = @p;", ("@m", form), ("@p", stranger.Person));
                if (i == 0) check(Mine((await AskAsync(g, stranger)).Body) == "closed", "ask: put aside is said, not shown as waiting");
                var again = await SendAsync(g, stranger, stranger.Person, name);
                if (i == 0) check(again.Status == 200, "ask: after that one may ask once more");
                if (i == Form.MaxAsks - 1) check(again.Status == 409 && again.Body.Contains("\"enough\""), "ask: but not for ever");
            }

            /* Two at the same moment are one request. */
            var hasty = await AccountAsync("hasty");
            var both = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Task.Run(() => SendAsync(g, hasty, hasty.Person, name))));
            check(both.Count(x => x.Status == 200) == 1 && both.Count(x => x.Status == 409) == 5, $"ask: six at once are one request (got {string.Join(", ", both.Select(x => x.Status))})");

            /* An account that makes itself one person after the other. */
            var second = await RoleAsync("person");
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @r, @p, @r, @b, @now, N'holds');
                """, ("@r", other.Root), ("@p", second), ("@b", Blob), ("@now", now));
            for (var i = 0; i < Form.MaxAsksOfAccount; i++)
                await ExecAsync("INSERT INTO app.registration (id, part_id, role_id, submitted_at, is_hidden, round_key) VALUES (NEWID(), @m, @p, @now, 1, N'');", ("@m", form), ("@p", second), ("@now", now));
            var many = await SendAsync(g, other, other.Person, name);
            check(many.Status == 409 && many.Body.Contains("\"enough\""), "ask: a new person does not begin from nothing");

            /* Being let in and taken out again: the certificate ends, and one stands outside like anybody. */
            var let = await AccountAsync("let-in");
            await MemberAsync(let.Person, g, "read");
            check((await SendAsync(g, let, let.Person, name)).Body.Contains("\"member\""), "ask: whoever was let in is a member");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @p;", ("@p", let.Person), ("@now", now));
            check((await SendAsync(g, let, let.Person, name)).Status == 200, "ask: whoever was taken out may ask again");

            await ExecAsync("UPDATE app.module SET closed_at = @now WHERE id = @m;", ("@m", form), ("@now", now));
            await SameAsNothing("a closed form");
            await ExecAsync("UPDATE app.module SET closed_at = NULL WHERE id = @m; UPDATE app.controller_attachment SET state = N'ended', ended_at = DATEADD(minute, -1, @now) WHERE area_id = @g;",
                ("@m", form), ("@g", g), ("@now", now));
            await SameAsNothing("a group nobody answers for");
        }

        /* -- Which form asks: only who lets people in decides ---------------------------------------------------------- */

        private async Task AskKeyAsync()
        {
            var leader = await AccountAsync("key-leader");
            var writer = await AccountAsync("key-writer");
            var g = await AreaAsync("key");
            await MemberAsync(leader.Person, g, "certify");
            await MemberAsync(leader.Person, g, "write");
            await MemberAsync(writer.Person, g, "write");
            var real = Guid.NewGuid();
            var other = Guid.NewGuid();
            Task<(int Status, string Body)> Set(Actor who, params Profiles.KeyRow[] rows) => CallAsync(typeof(Profiles), "SetKeysAsync", [g, new Profiles.KeysRequest([.. rows])], who);
            Profiles.KeyRow Row(string key, Guid form, bool? remove = null, string kind = "form") => new(kind, key, remove == true ? null : Ids.ToText(form), null, remove);
            Task<int> Points(Guid form) => CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @g AND item_kind = N'form' AND item_key = @k AND ref_id = @m;", ("@g", g), ("@k", Form.AskKey), ("@m", form));

            check((await Set(writer, Row(Form.AskKey, other))).Status == 403 && await Points(other) == 0, "ask key: who only writes does not make a form ask");
            check((await Set(leader, Row(Form.AskKey, real))).Status == 200 && await Points(real) == 1, "ask key: who lets people in does");
            foreach (var spelling in new[] { Form.AskKey, Form.AskKey.ToUpperInvariant(), $"  {Form.AskKey} " })
                check((await Set(writer, Row(spelling, other))).Status == 403 && await Points(real) == 1, $"ask key: nor point it elsewhere as '{spelling}'");
            check((await Set(writer, Row(Form.AskKey, real, true))).Status == 403 && await Points(real) == 1, "ask key: nor take it away");
            var mixed = await Set(writer, Row("one", other), Row(Form.AskKey, other));
            check(mixed.Status == 403 && await CountAsync("SELECT COUNT(*) FROM app.area_import_key WHERE area_id = @g AND item_key = N'one';", ("@g", g)) == 0, "ask key: refused as a whole, nothing half saved");
            check((await Set(writer, Row("one", other), Row(Form.AskKey, other, kind: "page"))).Status == 200, "ask key: everything else an import remembers as before");
        }

        /* -- Taken out and let in again (2026-12-29) ------------------------------------------------------------------ */

        /// <summary>Removing destroys the keys as well as the right, so that letting in again gives both, for every epoch, and no more than chosen.</summary>
        private async Task BackAgainAsync()
        {
            var leader = await AccountAsync("back-leader");
            var person = await AccountAsync("back-person");
            var g = await AreaAsync("back");
            await MemberAsync(leader.Person, g, "admin");
            using var rsa = RSA.Create(3072);
            await ExecAsync("UPDATE app.role SET sign_public_key = @k WHERE id = @r;", ("@k", rsa.ExportSubjectPublicKeyInfo()), ("@r", leader.Person));

            Task<(int Status, string Body)> Grant(int epoch, Capability capability, string word)
            {
                var from = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                var made = new CertificateRecord
                {
                    Id = Guid.NewGuid(), SubjectRoleId = person.Person, ScopeKind = ScopeKind.Area, ScopeId = g, Capability = capability,
                    IssuedByRoleId = leader.Person, IssuedUtc = from, ExpiresUtc = from.AddDays(30)
                };
                return CallAsync(typeof(Area), "GrantAsync", [g, new Area.GrantRequest(Ids.ToText(person.Person), epoch, Base64Url.Encode(new byte[384]), Ids.ToText(leader.Person),
                    new Area.Proof(Ids.ToText(made.Id), word, from.ToUnixTimeSeconds(), from.AddDays(30).ToUnixTimeSeconds(), Base64Url.Encode(made.Sign(rsa))))], leader);
            }
            Task<int> Keys() => CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'epoch' AND key_ref = @g AND role_id = @r AND destroyed_at IS NULL;", ("@g", g), ("@r", person.Person));
            Task<int> Rights(string word) => CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id = @g AND subject_role_id = @r AND capability = @c AND revoked_at IS NULL;", ("@g", g), ("@r", person.Person), ("@c", word));

            var first = await Grant(1, Capability.Write, "write");
            check(first.Status == 200 && await Keys() == 1, $"back: let in (got {first.Status}: {first.Body})");
            check((await Grant(1, Capability.Write, "write")).Status == 409 && await Rights("write") == 1, "back: twice is refused as a whole, no second right");
            check((await CallAsync(typeof(Area), "DropAsync", [g, new Area.DropRequest(Ids.ToText(person.Person))], leader)).Status == 200, "back: taken out");
            check(await Keys() == 0 && await Rights("write") == 0, "back: neither key nor right is left");
            await ExecAsync("UPDATE app.area SET current_epoch = 2 WHERE id = @g; INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@g, 2, N'initial', @now);", ("@g", g), ("@now", now));
            check((await Grant(1, Capability.Read, "read")).Status == 200 && (await Grant(2, Capability.Read, "read")).Status == 200, "back: let in again, the old key is no hindrance");
            check(await Keys() == 2 && await Rights("write") == 0 && await Rights("admin") == 0 && await Rights("read") == 2, "back: the older and the newer key, and only the right chosen now");
        }

        private static string? Mine(string body)
        {
            using var doc = JsonDocument.Parse(body);
            return doc.RootElement.GetProperty("mine").GetString();
        }

        /* -- Tasks through a link ---------------------------------------------------------------------------------- */

        private async Task<Guid> TaskAsync(Guid area, Guid owner)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.task (id, area_id, owner_role_id, kind, time_zone, starts_at, window_minutes, repeat_kind, repeat_every, epoch, title_sealed, created_at, updated_at)
                VALUES (@id, @area, @owner, N'window', N'Europe/Berlin', DATEADD(day, 1, @now), 60, N'none', 1, 1, @b, @now, @now);
                """, ("@id", id), ("@area", area), ("@owner", owner), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task TasksAsync()
        {
            var leader = await AccountAsync("tasks");
            var g = await AreaAsync("tasks");
            var closed = await AreaAsync("tasks-closed");
            await MemberAsync(leader.Person, g, "admin");
            await MemberAsync(leader.Person, closed, "admin");
            var mine = await TaskAsync(g, leader.Person);
            var hidden = await TaskAsync(closed, leader.Person);

            var linkRole = await RoleAsync("role");
            await MemberAsync(linkRole, g, "read");
            var proof = RandomNumberGenerator.GetBytes(32);
            var invitation = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@id, @l, @tok, @b, @by, @now, DATEADD(day, 30, @now), N'area-link');
                """, ("@id", invitation), ("@l", linkRole), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@by", leader.Person), ("@now", now));

            var from = now.ToString("yyyy-MM-dd");
            var to = now.AddDays(7).ToString("yyyy-MM-dd");
            Task<(int Status, string Body)> List(Actor? who, string? p) => CallAsync(typeof(Tasks), "ListAsync", [from, to, null], who, p);

            var account = await List(leader, null);
            check(account.Status == 200 && account.Body.Contains(Ids.ToText(mine)) && account.Body.Contains(Ids.ToText(hidden)), $"tasks: an account as before (got {account.Status}: {account.Body})");
            var link = await List(null, Base64Url.Encode(proof));
            check(link.Status == 200 && link.Body.Contains(Ids.ToText(mine)), $"tasks: a link sees the tasks of its area (got {link.Status}: {link.Body})");
            check(!link.Body.Contains(Ids.ToText(hidden)), "tasks: and of no other");
            check((await List(null, null)).Status == 401 && (await List(null, Base64Url.Encode(RandomNumberGenerator.GetBytes(32)))).Status == 401, "tasks: no link, or an unknown one — 401");
            /* A task made out of the conversation with one person: whoever reads the area with an account sees it as before, a link does not. */
            var seat = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @area, @tok, @b, 1, @now, @b);",
                ("@id", seat), ("@area", g), ("@tok", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));
            async Task<Guid> OfChatAsync(string kind, object who)
            {
                var chat = Guid.NewGuid();
                await ExecAsync("INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id, seat_id) VALUES (@id, @area, @kind, @now, N'members', @by, @who);",
                    ("@id", chat), ("@area", g), ("@kind", kind), ("@now", now), ("@by", leader.Person), ("@who", who));
                var task = await TaskAsync(g, leader.Person);
                await ExecAsync("UPDATE app.task SET chat_id = @c WHERE id = @t;", ("@c", chat), ("@t", task));
                return task;
            }
            var ofGroup = await OfChatAsync("area", DBNull.Value);
            var ofOne = await OfChatAsync("seat", seat);
            var accountSees = (await List(leader, null)).Body;
            var linkSees = (await List(null, Base64Url.Encode(proof))).Body;
            check(accountSees.Contains(Ids.ToText(ofGroup)) && accountSees.Contains(Ids.ToText(ofOne)), "tasks: an account sees those of every conversation of the group, as before");
            check(linkSees.Contains(Ids.ToText(ofGroup)) && !linkSees.Contains(Ids.ToText(ofOne)), "tasks: a link sees none out of the conversation with one person, as it does not read that conversation");

            var stranger = await AccountAsync("tasks-stranger");
            check(!(await List(stranger, Base64Url.Encode(proof))).Body.Contains(Ids.ToText(mine)), "tasks: signed in, only the account counts");

            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @l;", ("@l", linkRole), ("@now", now));
            check(!(await List(null, Base64Url.Encode(proof))).Body.Contains(Ids.ToText(mine)), "tasks: a link whose certificate was taken back reads nothing, though its key lies there");
            /* A link that gives a role of the group: what the role reads, as long as the certificate runs. */
            var held = await RoleAsync("role");
            await MemberAsync(held, g, "read");
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @l, @h, @l, @b, @now, N'holds');
                """, ("@l", linkRole), ("@h", held), ("@b", Blob), ("@now", now));
            check((await List(null, Base64Url.Encode(proof))).Body.Contains(Ids.ToText(mine)), "tasks: a link reads through the role it gives");
            await ExecAsync("UPDATE app.certificate SET expires_at = DATEADD(minute, -1, @now), issued_at = DATEADD(day, -1, @now) WHERE subject_role_id = @h;", ("@h", held), ("@now", now));
            check(!(await List(null, Base64Url.Encode(proof))).Body.Contains(Ids.ToText(mine)), "tasks: not through a certificate that has run out");
            foreach (var (end, what) in new[] { ("expires_at = DATEADD(minute, -1, @now)", "a link past its day"), ("used_count = max_uses", "a link used up") })
            {
                await ExecAsync($"UPDATE app.invitation SET max_uses = 3, used_count = 0, expires_at = DATEADD(day, 30, @now) WHERE id = @id; UPDATE app.invitation SET {end} WHERE id = @id;", ("@id", invitation), ("@now", now));
                check((await List(null, Base64Url.Encode(proof))).Status == 401, $"tasks: {what} — 401");
            }
            await ExecAsync("UPDATE app.invitation SET used_count = 0, expires_at = DATEADD(day, 30, @now) WHERE id = @id;", ("@id", invitation), ("@now", now));

            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @id;", ("@id", invitation), ("@now", now));
            check((await List(null, Base64Url.Encode(proof))).Status == 401, "tasks: a revoked link — 401");
        }

        /* -- Collections of a seat ---------------------------------------------------------------------------------- */

        private async Task<Guid> LibraryAsync(Guid area, string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, @kind);",
                ("@id", id), ("@area", area), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task SeatAsync()
        {
            var forms = await AreaAsync("forms");
            var shared = await AreaAsync("shared");
            var byRole = await AreaAsync("by-role");
            var foreign = await AreaAsync("foreign");
            var group = await RoleAsync("group");
            await MemberAsync(group, byRole, "read");
            var one = await LibraryAsync(shared, "knowledge");
            var two = await LibraryAsync(byRole, "orbis");
            var notes = await LibraryAsync(byRole, "notes");
            var closed = await LibraryAsync(foreign, "knowledge");
            var own = await LibraryAsync(forms, "books");

            var token = Token.NewSecret();
            var seat = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @area, @tok, @b, 1, @now, @b);
                INSERT INTO app.access_grant (access_id, area_id, epoch, sealed_blob, created_at) VALUES (@id, @shared, 1, @b, @now);
                INSERT INTO app.access_role (access_id, role_id, module_id, granted_at) VALUES (@id, @group, NULL, @now);
                """, ("@id", seat), ("@area", forms), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now),
                ("@shared", shared), ("@group", group));

            var list = await CallAsync(typeof(Library), "SeatLibrariesAsync", [token]);
            check(list.Status == 200 && list.Body.Contains(Ids.ToText(one)) && list.Body.Contains(Ids.ToText(two)), $"seat: the collections of its grant and of its role (got {list.Status}: {list.Body})");
            check(!list.Body.Contains(Ids.ToText(notes)), "seat: never notes");
            check(!list.Body.Contains(Ids.ToText(closed)) && !list.Body.Contains(Ids.ToText(own)), "seat: neither a foreign area nor the one its form lies in");
            check(!list.Body.Contains("\"writes\":true"), "seat: nothing to write");
            check((await CallAsync(typeof(Library), "SeatLibrariesAsync", [Token.NewSecret()])).Status == 404, "seat: an unknown link — 404");
            /* Taken back one by one: the role's certificate, the grant; then a seat past its day. */
            async Task<string> BodyAsync() => (await CallAsync(typeof(Library), "SeatLibrariesAsync", [token])).Body;
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @g;", ("@g", group), ("@now", now));
            var without = await BodyAsync();
            check(!without.Contains(Ids.ToText(two)) && without.Contains(Ids.ToText(one)), "seat: a role that reads no more gives no collection");
            await ExecAsync("DELETE FROM app.access_grant WHERE access_id = @id;", ("@id", seat));
            check(!(await BodyAsync()).Contains(Ids.ToText(one)), "seat: nor does a grant that was taken back");
            await ExecAsync("UPDATE app.access SET expires_at = DATEADD(minute, -1, @now) WHERE id = @id;", ("@id", seat), ("@now", now));
            check((await CallAsync(typeof(Library), "SeatLibrariesAsync", [token])).Status == 404, "seat: past its day — 404");
            await ExecAsync("UPDATE app.access SET expires_at = NULL, verify_hash = @b, verified_at = NULL WHERE id = @id;", ("@id", seat), ("@b", Blob));
            check((await CallAsync(typeof(Library), "SeatLibrariesAsync", [token])).Status == 404, "seat: waiting for its first question — 404");
            await ExecAsync("UPDATE app.access SET verify_hash = NULL WHERE id = @id;", ("@id", seat));
            check((await CallAsync(typeof(Library), "SeatLibrariesAsync", [token])).Status == 200, "seat: open again");

            await ExecAsync("UPDATE app.access SET revoked_at = @now WHERE id = @id;", ("@id", seat), ("@now", now));
            check((await CallAsync(typeof(Library), "SeatLibrariesAsync", [token])).Status == 404, "seat: a revoked link — 404");
        }
    }
}
