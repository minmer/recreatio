using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

/// <summary>
/// 2026-12-30 (0170) — "NO NEW CONVERSATION WITH THIS PERSON" (Chat/ContactRules.cs) and reporting a person, through the real endpoints
/// over HTTP, with the middleware in front. Needs a LocalDB (<c>PHASE0_DB</c>).
///
/// <para>
/// Every way to a conversation is walked three times with fresh people: without a rule (it goes), with a rule of the other one (the one
/// neutral answer), with a rule of my own (told plainly) - and where it is refused, nothing may be left in the database. So a way that is
/// not guarded fails here. Without 0170 only the part "before the migration" runs.
/// </para>
/// </summary>
internal static class ContactRuleChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        check(ContactRules.Writes("POST", "/workspace/area/x/item") && ContactRules.Writes("PUT", "/workspace/library/x/file/y")
            && ContactRules.Writes("POST", "/workspace/library/x/voices") && ContactRules.Writes("POST", "/workspace/learn/library/x/report"), "contact rule: writing into an area is asked about");
        check(!ContactRules.Writes("GET", "/workspace/area/x/item") && !ContactRules.Writes("DELETE", "/workspace/item/x"), "contact rule: reading and taking away is not");
        check(new[] { "/workspace/item/x/delete", "/workspace/task/x/done", "/workspace/area/x/renew", "/workspace/learn/answers", "/workspace/contact-rules" }
            .All(p => !ContactRules.Writes("POST", p)), "contact rule: clearing up, renewing, learning and the rules themselves stay open");

        var connection = Phase0Db.Connection("ContactRuleChecks");
        if (connection is null) return;
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), "recreatio-contact-" + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            await using var scenario = new Scenario(connection, folder, check);
            await scenario.RunAsync();
        }
        finally
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
        }
    }

    private sealed record Key(Guid Id, RSA Rsa);
    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, Key Second, string Secret);
    private sealed record Seat(Guid Id, string Token, ECDsa Ecdsa);
    private sealed record Reply(int Status, string Body)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        /// <summary>Without the moments, which differ from one call to the next.</summary>
        public string Same => Status + " " + Regex.Replace(Body, "\"(asOf|now|at)\":\"[^\"]*\"", "");
    }

    /// <summary>A way: what has to stand before (with the rule still missing), the call, and what must not have changed when it is refused.</summary>
    private sealed record Way(string Name, Func<Actor, Actor, Task<Func<Task<Reply>>>> Prepare, string? Trace = null, int Free = 200);

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        /* Making RSA keys is what takes the time: a few are enough, the roles are what differs. */
        private readonly RSA[] keys = [.. Enumerable.Range(0, 4).Select(_ => RSA.Create(2048))];
        private int nextKey;
        private int people;
        private readonly Dictionary<string, string> settings = new();
        private WebApplication? app;
        private HttpClient http = null!;
        private Actor operatorOf = null!;

        /* -- Ground ------------------------------------------------------------------------------------------------ */

        private async Task StartAsync()
        {
            operatorOf = await PersonAsync("operator");
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Chat:AttachmentDirectory"] = folder, ["Cogita:FileDirectory"] = folder, [Changes.Switch] = "false", ["Operator:RoleId"] = operatorOf.Person.Id.ToString()
            });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton<Db>();
            builder.Services.AddSingleton<Push>();
            builder.Services.AddSingleton<ChatDelivery>();
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Roles.Map(app); Workspace.Map(app); Area.Map(app); Groups.Map(app); Calendar.Map(app); Agenda.Map(app); Tasks.Map(app);
            Api.Seat.Map(app); Form.Map(app); Chat.Map(app); Audience.Map(app); Library.Map(app); Cogita.Map(app); Reports.Map(app); Notify.Map(app); Where.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()) };
        }

        /// <summary>The roles with invented entries of <c>app.change</c>: nobody signed them, and the proof of the changes would find them.</summary>
        private readonly HashSet<Guid> invented = [];

        private async Task ForgetInventedAsync()
        {
            if (invented.Count == 0) return;
            var these = $"thing_kind = N'role' AND thing_id IN ({string.Join(", ", invented.Select(id => $"'{id:D}'"))})";
            await ExecAsync($"""
                BEGIN TRANSACTION;
                ALTER TABLE app.change DISABLE TRIGGER tr_change_append_only;
                DELETE FROM app.change WHERE {these};
                ALTER TABLE app.change ENABLE TRIGGER tr_change_append_only;
                COMMIT;
                """);
            check(await CountAsync($"SELECT COUNT(*) FROM app.change WHERE {these};") == 0
                && await CountAsync("SELECT COUNT(*) FROM sys.triggers WHERE name = N'tr_change_append_only' AND is_disabled = 0;") == 1, "contact rule: (the invented entries of this check are gone, and the log only grows again)");
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
            foreach (var key in keys) key.Dispose();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, HttpContent? content = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = content };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            using var response = await http.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who) => SendAsync(HttpMethod.Get, path, who);
        private Task<Reply> PostAsync(string path, Actor? who, object body) => SendAsync(HttpMethod.Post, path, who, JsonContent.Create(body));
        private Task<Reply> PutAsync(string path, Actor? who, object body) => SendAsync(HttpMethod.Put, path, who, JsonContent.Create(body));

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
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }

        private static string T(Guid id) => Ids.ToText(id);
        private static string B(byte[] bytes) => Base64Url.Encode(bytes);
        private static string Sealed(int size = 64) => B(RandomNumberGenerator.GetBytes(size));

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), keys[nextKey++ % keys.Length]);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @spki, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private Task HoldsAsync(Guid from, Guid to) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        /// <summary>An account with two persons and a session.</summary>
        private async Task<Actor> PersonAsync(string name)
        {
            var (root, person, second) = (await RoleAsync("account"), await RoleAsync("person"), await RoleAsync("person"));
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-rule-{name}-{++people}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            await HoldsAsync(root.Id, second.Id);
            return new Actor(name, account, root, person, second, secret);
        }

        private async Task<Guid> AreaAsync(params (Guid Role, string Capability)[] members)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-rule {stamp}"), ("@now", now));
            foreach (var (role, capability) in members) await MemberAsync(role, id, capability);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            SELECT NEWID(), @role, N'epoch', @area, 1, @b, @role, @now
             WHERE NOT EXISTS (SELECT 1 FROM app.key_grant WHERE role_id = @role AND key_kind = N'epoch' AND key_ref = @area);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private Task ControllerAsync(Guid area) => ExecAsync("""
            DECLARE @id uniqueidentifier = NEWID();
            INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
            INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'Verein Beispiel', @since);
            INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
            """, ("@area", area), ("@since", now.AddDays(-1)));

        private async Task<Guid> ChatAsync(Guid area, string kind, Guid by, string? pair = null, Guid? seat = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, pair_key, created_by_role_id, created_at, posting_policy, seat_id)
                VALUES (@id, @area, @kind, @pair, @by, @now, N'members', @seat);
                """, ("@id", id), ("@area", area), ("@kind", kind), ("@pair", (object?)pair ?? DBNull.Value), ("@by", by), ("@now", now), ("@seat", (object?)seat ?? DBNull.Value));
            return id;
        }

        private static string PairOf(Guid a, Guid b) => string.CompareOrdinal(T(a), T(b)) < 0 ? $"{T(a)}|{T(b)}" : $"{T(b)}|{T(a)}";

        /// <summary>A conversation between two people, as the browser makes it: its own small area, both leading it.</summary>
        private async Task<(Guid Chat, Guid Area)> DirectAsync(Actor a, Actor b)
        {
            var area = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "admin"));
            return (await ChatAsync(area, "direct", a.Person.Id, PairOf(a.Person.Id, b.Person.Id)), area);
        }

        private async Task<Seat> SeatAsync(Guid area)
        {
            var id = Guid.NewGuid();
            var token = B(RandomNumberGenerator.GetBytes(32));
            var ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @area, @tok, @b, 1, @now, @b);
                INSERT INTO app.seat_identity (access_id, wrap_public_key, sign_public_key, private_sealed, created_at) VALUES (@id, @b, @spki, @b, @now);
                """, ("@id", id), ("@area", area), ("@tok", Token.HashSecret(token)), ("@b", Blob), ("@now", now), ("@spki", ecdsa.ExportSubjectPublicKeyInfo()));
            return new Seat(id, token, ecdsa);
        }

        private Task BindAsync(Seat seat, Actor who) => ExecAsync(
            "INSERT INTO app.access_holder (access_id, role_id, since) VALUES (@s, @r, @now);", ("@s", seat.Id), ("@r", who.Person.Id), ("@now", now));

        private async Task<Guid> FormAsync(Guid area, params (Guid? Seat, Guid? Role)[] entries)
        {
            var form = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @g);", ("@m", form), ("@g", area), ("@now", now));
            foreach (var (seat, role) in entries)
                await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id, role_id) VALUES (NEWID(), @m, @now, @s, @r);",
                    ("@m", form), ("@now", now), ("@s", (object?)seat ?? DBNull.Value), ("@r", (object?)role ?? DBNull.Value));
            return form;
        }

        /* -- What a browser sends ---------------------------------------------------------------------------------- */

        private static object Message(Guid id, Key author, RSA? signer = null, int? recordV = null, DateTimeOffset? sendAt = null, bool whenOnline = false, int version = 1)
        {
            var body = RandomNumberGenerator.GetBytes(80);
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var record = new MessageVersionRecord
            {
                Id = id, MessageId = id, Version = version, AuthorRoleId = author.Id, BodyHash = SHA256.HashData(body), CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(at),
                RecordVersion = recordV ?? 1, AuthorPersonId = recordV == 2 ? author.Id : null
            };
            var signature = B(record.Sign(signer ?? author.Rsa));
            if (version > 1) return new { version, epoch = 1, bodySealed = B(body), signature, signedAt = at };
            /* Without the newer fields: exactly what an app from before sends. */
            if (recordV is null && sendAt is null && !whenOnline) return new { messageId = T(id), authorRoleId = T(author.Id), epoch = 1, bodySealed = B(body), signature, signedAt = at };
            return new { messageId = T(id), authorRoleId = T(author.Id), epoch = 1, bodySealed = B(body), signature, signedAt = at, sendAt, whenOnline, recordV, personId = T(author.Id) };
        }

        private static object SeatMessage(Guid id, Seat seat, int version = 1)
        {
            var body = RandomNumberGenerator.GetBytes(80);
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var record = new MessageVersionRecord { Id = id, MessageId = id, Version = version, AuthorRoleId = seat.Id, BodyHash = SHA256.HashData(body), CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(at) };
            var signature = B(seat.Ecdsa.SignHash(record.Hash()));
            return version > 1 ? new { version, epoch = 1, bodySealed = B(body), signature, signedAt = at }
                : new { messageId = T(id), epoch = 1, bodySealed = B(body), signature, signedAt = at };
        }

        private Task<Reply> WriteAsync(Actor who, Guid chat, Key? author = null) => PostAsync($"/workspace/chat/{chat}/messages", who, Message(Guid.NewGuid(), author ?? who.Person));
        private Task<Reply> SeatWriteAsync(Seat seat, Guid chat, Actor? signedIn = null) => PostAsync($"/seat/{seat.Token}/chat/{chat}/messages", signedIn, SeatMessage(Guid.NewGuid(), seat));

        private static object Grant(Guid area, Key issuer, Guid subject, string word, int epoch = 1)
        {
            var at = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            Capabilities.TryParse(word, out var capability);
            var made = new CertificateRecord
            {
                Id = Guid.NewGuid(), SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability,
                IssuedByRoleId = issuer.Id, IssuedUtc = at, ExpiresUtc = at.AddDays(30)
            };
            return new
            {
                roleId = T(subject), epoch, wrappedKey = Sealed(384), issuerRoleId = T(issuer.Id),
                certificate = new { id = T(made.Id), capability = word, issuedAt = at.ToUnixTimeSeconds(), expiresAt = made.ExpiresUtc.ToUnixTimeSeconds(), signature = B(made.Sign(issuer.Rsa)) }
            };
        }

        private static object NewChat(Guid area, string kind, Guid asRole, Guid? with = null, Guid? seat = null) => new
        {
            chatId = T(Guid.NewGuid()), areaId = T(area), kind, asRoleId = T(asRole), withRoleId = with is { } w ? T(w) : null, postingPolicy = "members", seatId = seat is { } s ? T(s) : null
        };

        private static object Item(Guid area, Guid owner) => new
        {
            ownerRoleId = T(owner), visibilityAreaId = T(area), kind = "appointment", date = DateTime.UtcNow.AddDays(3).ToString("yyyy-MM-dd"), time = "10:00", minutes = 60,
            itemId = T(Guid.NewGuid()), timeZone = "Europe/Warsaw", fields = Array.Empty<object>()
        };

        private static object NewTask(Guid area, Guid owner) => new
        {
            taskId = T(Guid.NewGuid()), areaId = T(area), ownerRoleId = T(owner), kind = "window", date = DateTime.UtcNow.AddDays(3).ToString("yyyy-MM-dd"), time = "10:00",
            windowMinutes = 60, repeat = "none", epoch = 1, titleSealed = Sealed(), timeZone = "Europe/Warsaw"
        };

        /* -- Rules ------------------------------------------------------------------------------------------------- */

        private Task RuleAsync(Actor by, Guid against, bool seat = false) => ExecAsync($"""
            INSERT INTO app.contact_rule (id, account_id, {(seat ? "against_access_id" : "against_account_id")}, created_at) VALUES (NEWID(), @by, @against, SYSDATETIMEOFFSET());
            """, ("@by", by.Account), ("@against", against));

        private static bool Neutral(Reply r)
        {
            if (r.Status != 409) return false;
            var said = r.Json;
            return said.GetProperty("error").GetString() == ContactRules.Undelivered && said.GetProperty("code").GetString() == "undelivered" && said.EnumerateObject().Count() == 2;
        }

        private static bool Told(Reply r) => r.Status == 409 && r.Json.TryGetProperty("code", out var code) && code.GetString() == "contact-rule";

        private static string Got(Reply r) => $"(got {r.Status}: {(r.Body.Length > 160 ? r.Body[..160] : r.Body)})";

        public async Task RunAsync()
        {
            await StartAsync();
            await BeforeAsync();
            if (await CountAsync("SELECT CASE WHEN OBJECT_ID(N'app.contact_rule', N'U') IS NULL THEN 0 ELSE 1 END;") == 0)
            {
                Console.WriteLine("ContactRuleChecks: without 0170 in this database only the part before the migration runs.");
                return;
            }
            await WaysAsync();
            await SeatsAsync();
            await HandsAsync();
            await GoesOnAsync();
            await GroupsAsync();
            await NothingShowsAsync();
            await DeliveryAsync();
            await ListAsync();
            await RacesAsync();
            await CleaningAsync();
            await ReportsAsync();
            await ForgetInventedAsync();
        }

        /* -- Before the migration ---------------------------------------------------------------------------------- */

        private async Task BeforeAsync()
        {
            var there = await CountAsync("SELECT CASE WHEN OBJECT_ID(N'app.contact_rule', N'U') IS NULL THEN 0 ELSE 1 END;") == 1;
            if (there) await ExecAsync("EXEC sp_rename 'app.contact_rule', 'contact_rule_away';");
            Schema.ForgetContactRules();
            try
            {
                var (a, b) = (await PersonAsync("before-a"), await PersonAsync("before-b"));
                var (chat, area) = await DirectAsync(a, b);
                var list = await GetAsync("/workspace/contact-rules", a);
                check(list.Status == 200 && !list.Json.GetProperty("ready").GetBoolean() && list.Json.GetProperty("rules").GetArrayLength() == 0, $"before 0170: the list says it is not ready {Got(list)}");
                var made = await PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), remove = "mine" });
                check(made.Status == 503 && await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @c;", ("@c", chat)) == 1, $"before 0170: no rule can be made, and nothing is deleted {Got(made)}");
                check((await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{Guid.NewGuid()}", a)).Status == 503, "before 0170: nor lifted");
                var wrote = await WriteAsync(a, chat);
                check(wrote.Status == 200, $"before 0170: writing goes on {Got(wrote)}");
                check((await GetAsync("/workspace/chats", a)).Body.Contains(T(chat)) && (await GetAsync($"/workspace/chat/{chat}/features", a)).Status == 200, "before 0170: the list and the conversation too");
                check((await PostAsync($"/workspace/area/{area}/item", a, Item(area, a.Person.Id))).Status == 200, "before 0170: an appointment in what they share too");
                var c = await PersonAsync("before-c");
                var mine = await AreaAsync((a.Person.Id, "admin"));
                check((await PostAsync($"/workspace/area/{mine}/grant", a, Grant(mine, a.Person, c.Person.Id, "read"))).Status == 200, "before 0170: letting somebody in too");
                check((await GetAsync("/workspace/notifications", a)).Status == 200, "before 0170: the bell too");
                var key = await GetAsync("/report/operator", a);
                check(key.Status == 200 && !key.Json.GetProperty("persons").GetBoolean(), $"before 0170: a person cannot be reported yet {Got(key)}");
                check((await ReportAsync(a, "person", b.Person.Id, "other")).Reply.Status == 400 && (await ReportAsync(a, "person", b.Person.Id, "danger")).Reply.Status == 400, "before 0170: and is refused as an unknown thing");
                var removed = await SendAsync(HttpMethod.Delete, $"/workspace/chat/{chat}?expect=mine", a);
                check(removed.Status == 200, $"before 0170: deleting a conversation as before {Got(removed)}");
            }
            finally
            {
                if (there) await ExecAsync("EXEC sp_rename 'app.contact_rule_away', 'contact_rule';");
                Schema.ForgetContactRules();
            }
        }

        /* -- Every way ---------------------------------------------------------------------------------------------- */

        private async Task WaysAsync()
        {
            foreach (var way in Ways())
            {
                foreach (var rule in new[] { "none", "theirs", "mine" })
                {
                    var (me, other) = (await PersonAsync("me"), await PersonAsync("other"));
                    var call = await way.Prepare(me, other);
                    if (rule != "none") await RuleAsync(rule == "mine" ? me : other, rule == "mine" ? other.Account : me.Account);
                    var before = way.Trace is null ? 0 : await CountAsync(way.Trace);
                    var reply = await call();
                    if (rule == "none") { check(reply.Status == way.Free && !Neutral(reply), $"contact rule, {way.Name}: goes without a rule {Got(reply)}"); continue; }
                    check(rule == "theirs" ? Neutral(reply) : Told(reply), $"contact rule, {way.Name}: refused, {(rule == "theirs" ? "the other one made it" : "I made it")} {Got(reply)}");
                    if (way.Trace is not null) check(await CountAsync(way.Trace) == before, $"contact rule, {way.Name}: and nothing is left of it ({rule})");
                }
            }
        }

        private const string Messages = "SELECT COUNT(*) + (SELECT COUNT(*) FROM app.chat_message_version) FROM app.chat_message;";

        private IEnumerable<Way> Ways()
        {
            Way In(string name, Func<Actor, Actor, Guid, Guid, Task<Func<Task<Reply>>>> prepare, string? trace = null) =>
                new(name, async (me, other) => { var (chat, area) = await DirectAsync(me, other); return await prepare(me, other, chat, area); }, trace);
            Way Now(string name, Func<Actor, Actor, Guid, Guid, Task<Reply>> call, string? trace = null) =>
                In(name, (me, other, chat, area) => Task.FromResult<Func<Task<Reply>>>(() => call(me, other, chat, area)), trace);

            /* Into the conversation there is. */
            yield return Now("a message, as an older app sends it", (me, _, chat, _) => WriteAsync(me, chat), Messages);
            yield return Now("a message, as the app sends it now", (me, _, chat, _) => PostAsync($"/workspace/chat/{chat}/messages", me, Message(Guid.NewGuid(), me.Person, recordV: 2)), Messages);
            yield return In("a message as my other person", async (me, _, chat, area) =>
            {
                await MemberAsync(me.Second.Id, area, "write");
                return () => WriteAsync(me, chat, me.Second);
            }, Messages);
            yield return Now("a message for later", (me, _, chat, _) => PostAsync($"/workspace/chat/{chat}/messages", me, Message(Guid.NewGuid(), me.Person, sendAt: DateTimeOffset.UtcNow.AddDays(1))), Messages);
            yield return Now("a message for when they are online", (me, _, chat, _) => PostAsync($"/workspace/chat/{chat}/messages", me, Message(Guid.NewGuid(), me.Person, whenOnline: true)), Messages);
            yield return In("changing an old message", async (me, _, chat, _) =>
            {
                var id = Guid.NewGuid();
                await PostAsync($"/workspace/chat/{chat}/messages", me, Message(id, me.Person));
                return () => PostAsync($"/workspace/chat/message/{id}/edit", me, Message(id, me.Person, version: 2));
            }, Messages);
            yield return In("bringing back a deleted message", async (me, _, chat, _) =>
            {
                var id = Guid.NewGuid();
                await PostAsync($"/workspace/chat/{chat}/messages", me, Message(id, me.Person));
                await PostAsync($"/workspace/chat/message/{id}/delete", me, new { });
                return () => PostAsync($"/workspace/chat/message/{id}/restore", me, new { });
            }, "SELECT COUNT(*) FROM app.chat_message WHERE deleted_at IS NOT NULL;");
            yield return Now("a new topic", (me, _, chat, _) => PostAsync($"/workspace/chat/{chat}/topics", me, new { topicId = T(Guid.NewGuid()), titleSealed = Sealed(), epoch = 1, byRoleId = T(me.Person.Id) }), "SELECT COUNT(*) FROM app.topic;");
            yield return In("another title for a topic", async (me, _, chat, _) =>
            {
                var id = Guid.NewGuid();
                await PostAsync($"/workspace/chat/{chat}/topics", me, new { topicId = T(id), titleSealed = Sealed(), epoch = 1, byRoleId = T(me.Person.Id) });
                return () => PostAsync($"/workspace/chat/topic/{id}", me, new { titleSealed = Sealed(), epoch = 1 });
            });
            yield return In("a reaction", async (me, other, chat, _) =>
            {
                var id = Guid.NewGuid();
                await PostAsync($"/workspace/chat/{chat}/messages", other, Message(id, other.Person));
                return () => PostAsync($"/workspace/chat/{chat}/marks", me, new { messageId = id, kind = "reaction", value = "👍" });
            }, "SELECT COUNT(*) FROM app.chat_mark;");
            yield return Now("a file", (me, _, chat, _) => SendAsync(HttpMethod.Post, $"/workspace/chat/{chat}/attachments", me, File(200)), "SELECT COUNT(*) FROM app.chat_attachment;");

            /* Into the area of this conversation. */
            yield return Now("my name in what they share", (me, _, _, area) => PostAsync($"/workspace/area/{area}/names", me,
                new { roleId = T(me.Person.Id), nameSealed = Sealed(), epoch = 1, byRoleId = T(me.Person.Id) }), "SELECT COUNT(*) FROM app.area_member_name;");
            yield return Now("an appointment in what they share", (me, _, _, area) => PostAsync($"/workspace/area/{area}/item", me, Item(area, me.Person.Id)), "SELECT COUNT(*) FROM app.calendar_item;");
            yield return Now("a task in what they share", (me, _, _, area) => PostAsync("/workspace/tasks", me, NewTask(area, me.Person.Id)), "SELECT COUNT(*) FROM app.task;");
            yield return Now("a collection in what they share", (me, _, _, area) => PostAsync("/workspace/libraries", me,
                new { libraryId = T(Guid.NewGuid()), areaId = T(area), epoch = 1, nameSealed = Sealed(), kind = "books" }), "SELECT COUNT(*) FROM app.library;");
            yield return In("an entry in a collection they share", async (me, _, _, area) =>
            {
                var id = Guid.NewGuid();
                await PostAsync("/workspace/libraries", me, new { libraryId = T(id), areaId = T(area), epoch = 1, nameSealed = Sealed(), kind = "books" });
                return () => PostAsync($"/workspace/library/{id}/entries/save", me, new { entries = new[] { new { entryId = T(Guid.NewGuid()), kind = "note", epoch = 1, @sealed = Sealed(), version = 0 } } });
            }, "SELECT COUNT(*) FROM app.library_entry;");
            yield return Now("another name for what they share", (me, _, _, area) => PostAsync($"/workspace/area/{area}/name", me, new { name = "zz-rule a sentence for you" }),
                "SELECT COUNT(*) FROM app.area WHERE name = N'zz-rule a sentence for you';");
            yield return In("a task in what is left after both deleted the conversation", async (me, other, chat, area) =>
            {
                await RemoveBothAsync(me, other, chat, area);
                return () => PostAsync("/workspace/tasks", me, NewTask(area, me.Person.Id));
            }, "SELECT COUNT(*) FROM app.task;");
            yield return In("a group in what is left after both deleted the conversation", async (me, other, chat, area) =>
            {
                await RemoveBothAsync(me, other, chat, area);
                return () => PostAsync("/workspace/chats", me, NewChat(area, "group", me.Person.Id));
            }, "SELECT COUNT(*) FROM app.chat;");

            /* A new conversation. */
            yield return new("a new conversation between two", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"), (other.Person.Id, "admin"));
                return () => PostAsync("/workspace/chats", me, NewChat(area, "direct", me.Person.Id, other.Person.Id));
            }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("a new conversation with their other person, as my other person", async (me, other) =>
            {
                await DirectAsync(me, other);
                var area = await AreaAsync((me.Second.Id, "admin"), (other.Second.Id, "admin"));
                return () => PostAsync("/workspace/chats", me, NewChat(area, "direct", me.Second.Id, other.Second.Id));
            }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("a conversation there is already", async (me, other) =>
            {
                await DirectAsync(me, other);
                var area = await AreaAsync((me.Person.Id, "admin"), (other.Person.Id, "admin"));
                return () => PostAsync("/workspace/chats", me, NewChat(area, "direct", me.Person.Id, other.Person.Id));
            }, "SELECT COUNT(*) FROM app.chat;", Free: 409);
            yield return new("a group of two", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"), (other.Person.Id, "write"));
                return () => PostAsync("/workspace/chats", me, NewChat(area, "group", me.Person.Id));
            }, "SELECT COUNT(*) FROM app.chat;");
            foreach (var kind in new[] { "area", "channel" })
                yield return new($"the {kind} conversation of a group of two", async (me, other) =>
                {
                    var area = await AreaAsync((me.Person.Id, "admin"), (other.Person.Id, "read"));
                    await ControllerAsync(area);
                    return () => PostAsync("/workspace/chats", me, NewChat(area, kind, me.Person.Id));
                }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("the conversation of a group with one person by link", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                await ControllerAsync(area);
                await BindAsync(await SeatAsync(area), other);
                return () => PostAsync("/workspace/chats", me, NewChat(area, "area", me.Person.Id));
            }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("a form that brings one person into a conversation", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                await ControllerAsync(area);
                var chat = await ChatAsync(area, "area", me.Person.Id);
                var office = await AreaAsync((me.Person.Id, "admin"));
                var seat = await SeatAsync(office);
                await BindAsync(seat, other);
                var form = await FormAsync(office, (seat.Id, null));
                return () => PostAsync($"/workspace/audience/chat/{chat}/forms", me, new { moduleId = T(form), linked = true });
            }, "SELECT COUNT(*) FROM app.audience_form;");

            /* Being let in. */
            const string rights = "SELECT COUNT(*) + (SELECT COUNT(*) FROM app.key_grant) FROM app.certificate;";
            yield return new("letting somebody into my group", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                return () => PostAsync($"/workspace/area/{area}/grant", me, Grant(area, me.Person, other.Person.Id, "read"));
            }, rights);
            yield return new("letting them in with a third one there", async (me, other) =>
            {
                var third = await PersonAsync("third");
                var area = await AreaAsync((me.Person.Id, "admin"), (third.Person.Id, "write"));
                return () => PostAsync($"/workspace/area/{area}/grant", me, Grant(area, me.Person, other.Second.Id, "write"));
            }, rights);
            yield return new("letting in a role only they hold", async (me, other) =>
            {
                var role = await RoleAsync("group");
                await HoldsAsync(other.Person.Id, role.Id);
                var area = await AreaAsync((me.Person.Id, "admin"));
                return () => PostAsync($"/workspace/area/{area}/grant", me, Grant(area, me.Person, role.Id, "read"));
            }, rights);
            const string joined = "SELECT COUNT(*) + (SELECT COUNT(*) FROM app.role_edge) + (SELECT SUM(used_count) FROM app.invitation) FROM app.invitation_redemption;";
            yield return new("a link I take from them", async (me, other) => await LinkOfAsync(me, other.Person.Id, null), joined);
            yield return new("a link made by them in the name of an office", async (me, other) =>
            {
                var office = await RoleAsync("group");
                await HoldsAsync(other.Person.Id, office.Id);
                await HoldsAsync((await PersonAsync("colleague")).Person.Id, office.Id);
                return await LinkOfAsync(me, office.Id, other.Root.Id);
            }, joined);

            /* People with a personal link. */
            yield return new("a conversation with somebody by link", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                var seat = await SeatAsync(area);
                await BindAsync(seat, other);
                return () => PostAsync("/workspace/chats", me, NewChat(area, "seat", me.Person.Id, seat: seat.Id));
            }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("a conversation by link there is already", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                var seat = await SeatAsync(area);
                await BindAsync(seat, other);
                await ChatAsync(area, "seat", me.Person.Id, seat: seat.Id);
                return () => PostAsync("/workspace/chats", me, NewChat(area, "seat", me.Person.Id, seat: seat.Id));
            }, "SELECT COUNT(*) FROM app.chat;", Free: 409);
            yield return new("a message to somebody by link", async (me, other) =>
            {
                var area = await AreaAsync((me.Person.Id, "admin"));
                var seat = await SeatAsync(area);
                await BindAsync(seat, other);
                var chat = await ChatAsync(area, "seat", me.Person.Id, seat: seat.Id);
                return () => WriteAsync(me, chat);
            }, Messages);
            yield return new("a message through my own personal link, signed in", async (me, other) =>
            {
                var (seat, chat, _) = await SeatChatAsync(other, me);
                return () => SeatWriteAsync(seat, chat, me);
            }, Messages);
            yield return new("a changed message through my own personal link, signed in", async (me, other) =>
            {
                var (seat, chat, _) = await SeatChatAsync(other, me);
                var id = Guid.NewGuid();
                await PostAsync($"/seat/{seat.Token}/chat/{chat}/messages", me, SeatMessage(id, seat));
                return () => PostAsync($"/seat/{seat.Token}/chat/message/{id}/edit", me, SeatMessage(id, seat, 2));
            }, Messages);
            yield return new("a file through my own personal link, signed in", async (me, other) =>
            {
                var (seat, chat, _) = await SeatChatAsync(other, me);
                return () => SendAsync(HttpMethod.Post, $"/seat/{seat.Token}/chat/{chat}/attachments", me, File(200));
            }, "SELECT COUNT(*) FROM app.chat_attachment;");
            yield return new("'write to us' through my own personal link, signed in", async (me, other) =>
            {
                var area = await AreaAsync((other.Person.Id, "admin"));
                var seat = await SeatAsync(area);
                await BindAsync(seat, me);
                var ask = Guid.NewGuid();
                await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'seat-ask', @now, @g);", ("@m", ask), ("@g", area), ("@now", now));
                return () => PostAsync($"/seat/{seat.Token}/ask/{ask}", me, new { areaId = T(area) });
            }, "SELECT COUNT(*) FROM app.chat;");
            yield return new("asking to be let into a group only they lead", async (me, other) =>
            {
                var area = await AreaAsync((other.Person.Id, "admin"));
                var name = await AskFormAsync(area, other.Person.Id);
                return () => AskAsync(me, area, name);
            }, "SELECT COUNT(*) FROM app.registration;");
        }

        /// <summary>Everything about being there is shown.</summary>
        private static readonly object Open = new { settings = new { timeZone = "Europe/Warsaw", windows = Array.Empty<object>(), useAvailability = false, readReceipts = true, shareAvailability = true, shareOnline = true } };

        private static ByteArrayContent File(int size)
        {
            var content = new ByteArrayContent(RandomNumberGenerator.GetBytes(size));
            content.Headers.ContentType = new("application/octet-stream");
            return content;
        }

        private async Task RemoveBothAsync(Actor me, Actor other, Guid chat, Guid area)
        {
            await SendAsync(HttpMethod.Delete, $"/workspace/chat/{chat}?expect=mine", me);
            await SendAsync(HttpMethod.Delete, $"/workspace/chat/{chat}?expect=mine", other);
            if (await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @c;", ("@c", chat)) != 0) throw new InvalidOperationException("setup: the conversation is still there");
            _ = area;
        }

        /// <summary>A link of <paramref name="maker"/> into a group; <paramref name="signedBy"/>: the root that stands in the signed record of making it.</summary>
        private async Task<Func<Task<Reply>>> LinkOfAsync(Actor me, Guid maker, Guid? signedBy, Key? onto = null)
        {
            var role = onto ?? await RoleAsync("role");
            if (onto is null) await AreaAsync((maker, "admin"), (role.Id, "read"));
            var proof = RandomNumberGenerator.GetBytes(32);
            var invitation = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, max_uses, used_count, created_by_role_id, created_at, expires_at, edge_kind, capability, purpose)
                VALUES (@id, @l, @tok, @b, 10, 0, @by, @now, DATEADD(day, 30, @now), N'holds', N'read', N'area-link');
                """, ("@id", invitation), ("@l", role.Id), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@by", maker), ("@now", now));
            if (signedBy is { } root)
            {
                var record = new RoleActRecord { Act = "make-link", RoleId = role.Id, Subject = Roles.ActSubject.Invite(invitation), At = now.ToUnixTimeSeconds(), SignerRoleId = role.Id, ByRoleId = root };
                invented.Add(role.Id);
                await ExecAsync("""
                    INSERT INTO app.change (id, thing_kind, thing_id, seq, act, role_id, by_role_id, record, record_sha256, role_signature, by_signature, chain_sha256, at)
                    SELECT NEWID(), N'role', @l, COALESCE(MAX(seq), 0) + 1, N'make-link', @l, @root, @r, @h, @b, @b, @h, @now FROM app.change WHERE thing_kind = N'role' AND thing_id = @l;
                    """, ("@l", role.Id), ("@root", root), ("@b", Blob), ("@r", record.Bytes()), ("@h", record.Hash()), ("@now", now));
            }
            var at = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            var edge = new RoleEdgeRecord { Id = Guid.NewGuid(), FromRoleId = me.Person.Id, ToRoleId = role.Id, EdgeKind = "holds", SignerRoleId = me.Person.Id, CreatedUtc = at };
            return () => PostAsync("/workspace/invite/redeem", me, new
            {
                proof = B(proof), holderRoleId = T(me.Person.Id), grantSealedBlob = Sealed(200),
                edge = new { id = T(edge.Id), createdAt = at.ToUnixTimeSeconds(), signature = B(edge.Sign(me.Person.Rsa)) }
            });
        }

        /// <summary>A leader and somebody with a personal link of their group, who holds it with an account (or nobody does).</summary>
        private async Task<(Seat Seat, Guid Chat, Guid Area)> SeatChatAsync(Actor leader, Actor? holder, params Actor[] alsoLeading)
        {
            var area = await AreaAsync([(leader.Person.Id, "admin"), .. alsoLeading.Select(a => (a.Person.Id, "admin"))]);
            var seat = await SeatAsync(area);
            if (holder is not null) await BindAsync(seat, holder);
            var chat = await ChatAsync(area, "seat", leader.Person.Id, seat: seat.Id);
            await ExecAsync("INSERT INTO app.chat_seat_key (chat_id, access_id, epoch, key_wrapped, granted_by_role_id, granted_at) VALUES (@c, @s, 1, @b, @by, @now);",
                ("@c", chat), ("@s", seat.Id), ("@b", Blob), ("@by", leader.Person.Id), ("@now", now));
            return (seat, chat, area);
        }

        private async Task<Guid> AskFormAsync(Guid area, Guid by)
        {
            var (form, name) = (Guid.NewGuid(), Guid.NewGuid());
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @g);
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id, is_required) VALUES (@n, @m, N'line', 0, @b, 1, @now, @g, 1);
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@g, @b, @b, @by, @now);
                INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, updated_at) VALUES (@g, N'form', @k, @m, @now);
                """, ("@m", form), ("@g", area), ("@n", name), ("@b", Blob), ("@by", by), ("@now", now), ("@k", Form.AskKey));
            await ControllerAsync(area);
            return name;
        }

        private Task<Reply> AskAsync(Actor who, Guid area, Guid name) => PostAsync($"/area/{area}/ask", who,
            new { roleId = T(who.Person.Id), values = new[] { new { fieldId = T(name), @sealed = B(new byte[40]), wrappedKey = B(new byte[40]) } } });

        /* -- Personal links ------------------------------------------------------------------------------------------ */

        private async Task SeatsAsync()
        {
            /* The link alone, without anybody signed in: never "you made a rule". */
            var (leader, holder) = (await PersonAsync("leader"), await PersonAsync("holder"));
            var (seat, chat, area) = await SeatChatAsync(leader, holder);
            check((await SeatWriteAsync(seat, chat)).Status == 200, "contact rule, link: a message goes without a rule");
            await RuleAsync(holder, leader.Account);
            var alone = await SeatWriteAsync(seat, chat);
            check(Neutral(alone), $"contact rule, link: the account behind it made one - the link itself hears only that it was not delivered {Got(alone)}");
            check(Told(await SeatWriteAsync(seat, chat, holder)), "contact rule, link: signed in I hear that it is mine");

            /* Nobody holds the link yet: the rule stands on it, and follows. */
            var late = await PersonAsync("late");
            var (open, openChat, openArea) = await SeatChatAsync(leader, null);
            var made = await PostAsync("/workspace/contact-rules", leader, new { chatId = T(openChat), labelSealed = Sealed() });
            check(made.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE against_access_id = @s;", ("@s", open.Id)) == 1, $"contact rule, link: a rule against a link nobody holds stands on the link {Got(made)}");
            check(Neutral(await SeatWriteAsync(open, openChat)) && Told(await WriteAsync(leader, openChat)), "contact rule, link: and is held in both directions");
            var pair = await AreaAsync((leader.Person.Id, "admin"), (late.Person.Id, "admin"));
            var free = await AreaAsync((late.Person.Id, "admin"));
            check((await PostAsync($"/workspace/area/{free}/grant", late, Grant(free, late.Person, leader.Person.Id, "read"))).Status == 200, "contact rule, link: an account that has nothing to do with it is free");
            await BindAsync(open, late);
            var followed = await AreaAsync((late.Person.Id, "admin"));
            check(Neutral(await PostAsync($"/workspace/area/{followed}/grant", late, Grant(followed, late.Person, leader.Person.Id, "read"))), "contact rule, link: once an account holds it the rule stands for the account");
            check(Told(await PostAsync("/workspace/chats", leader, NewChat(pair, "direct", leader.Person.Id, late.Person.Id))), "contact rule, link: and for me, towards that account");
            var second = await SeatAsync(openArea);
            await BindAsync(second, late);
            check(Told(await PostAsync("/workspace/chats", leader, NewChat(openArea, "seat", leader.Person.Id, seat: second.Id))), "contact rule, link: and for a second link of the same person");

            /* A form filled in with an account binds as well. */
            var byForm = await PersonAsync("by-form");
            var formSeat = await SeatAsync(area);
            await FormAsync(area, (formSeat.Id, byForm.Second.Id));
            await RuleAsync(leader, byForm.Account);
            check(Told(await PostAsync("/workspace/chats", leader, NewChat(area, "seat", leader.Person.Id, seat: formSeat.Id))), "contact rule, link: a link an account filled in a form with belongs to it too");

            /* Several leaders: it goes out, only hidden from the one who made the rule. */
            var (one, two, writer) = (await PersonAsync("one"), await PersonAsync("two"), await PersonAsync("writer"));
            var (their, shared, _) = await SeatChatAsync(one, writer, two);
            await RuleAsync(one, writer.Account);
            var both = await SeatWriteAsync(their, shared, writer);
            check(both.Status == 200, $"contact rule, several leaders: a message of the person goes out {Got(both)}");
            check(!(await GetAsync("/workspace/chats", one)).Body.Contains(T(shared)) && (await GetAsync("/workspace/chats", two)).Body.Contains(T(shared)), "contact rule, several leaders: not in the list of the one who made the rule, still in the other's");
            check(!(await GetAsync("/workspace/chats/latest", one)).Body.Contains(T(shared)) && (await GetAsync("/workspace/chats/latest", two)).Body.Contains(T(shared)), "contact rule, several leaders: nor among the latest");
            check(!(await GetAsync("/workspace/notifications", one)).Body.Contains(T(shared)) && (await GetAsync("/workspace/notifications", two)).Body.Contains(T(shared)), "contact rule, several leaders: nor in the bell");
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                var quiet = await ContactRules.QuietForAsync(c, their.Id, default);
                check(quiet.Count == 1 && quiet.Contains(one.Account), "contact rule, several leaders: only their devices are not woken");
            }
            check(Told(await WriteAsync(one, shared)) && (await WriteAsync(two, shared)).Status == 200, "contact rule, several leaders: the one with the rule cannot write there, the other can");
            await RuleAsync(writer, two.Account);
            check(Neutral(await WriteAsync(two, shared)), "contact rule, several leaders: nor one whom the person refused");
            check(!(await SeatWriteAsync(their, shared)).Body.Contains("messageId"), "contact rule, several leaders: when every reader has a rule with them, it is refused");

            /* Areas of single submissions, in a batch: only that one is left out. */
            await BatchAsync();
        }

        private async Task BatchAsync()
        {
            var (leader, refused, fine) = (await PersonAsync("batch"), await PersonAsync("refused"), await PersonAsync("fine"));
            var home = await AreaAsync((leader.Person.Id, "admin"));
            var rule = await RoleAsync("group");
            await HoldsAsync(leader.Person.Id, rule.Id);
            var (s1, s2) = (await SeatAsync(home), await SeatAsync(home));
            await BindAsync(s1, refused);
            await BindAsync(s2, fine);
            var form = await FormAsync(home);
            var collected = await AreaAsync((leader.Person.Id, "admin"), (rule.Id, "write"));
            var (r1, r2) = (Guid.NewGuid(), Guid.NewGuid());
            await ExecAsync("""
                INSERT INTO app.virtual_area (area_id, module_id, submitter_level, position, created_by_role_id, created_at) VALUES (@v, @m, N'write', 0, @l, @now);
                INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (@r1, @m, @now, @s1), (@r2, @m, @now, @s2);
                """, ("@v", collected), ("@m", form), ("@l", leader.Person.Id), ("@now", now), ("@r1", r1), ("@r2", r2), ("@s1", s1.Id), ("@s2", s2.Id));
            object One(Guid registration, Guid area)
            {
                var at = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                object Proof(Guid subject, string word)
                {
                    Capabilities.TryParse(word, out var capability);
                    var made = new CertificateRecord { Id = Guid.NewGuid(), SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability, IssuedByRoleId = leader.Person.Id, IssuedUtc = at, ExpiresUtc = at.AddDays(30) };
                    return new { id = T(made.Id), subjectRoleId = T(subject), capability = word, issuedAt = at.ToUnixTimeSeconds(), expiresAt = made.ExpiresUtc.ToUnixTimeSeconds(), signature = B(made.Sign(leader.Person.Rsa)) };
                }
                return new { registrationId = T(registration), areaId = T(area), grants = Array.Empty<object>(), certificates = new[] { Proof(leader.Person.Id, "admin"), Proof(rule.Id, "write") }, seatKeySealed = Sealed(60) };
            }
            await RuleAsync(refused, leader.Account);
            var (a1, a2) = (Guid.NewGuid(), Guid.NewGuid());
            var reply = await PostAsync($"/workspace/virtual/{collected}/instances", leader, new { issuerRoleId = T(leader.Person.Id), items = new[] { One(r1, a1), One(r2, a2) } });
            check(reply.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @a;", ("@a", a2)) == 1, $"contact rule, own groups of people: the others are made {Got(reply)}");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @a;", ("@a", a1)) == 0 && reply.Body.Contains("\"undelivered\""), "contact rule, own groups of people: the one is left out, with the neutral word");
        }

        /* -- Who holds what: two parents, an office, one person in two accounts --------------------------------------------- */

        private async Task HandsAsync()
        {
            /* The other side comes to have a second account: nothing changes between the two. */
            var (a, b, c) = (await PersonAsync("hands-a"), await PersonAsync("hands-b"), await PersonAsync("hands-c"));
            var (chat, area) = await DirectAsync(a, b);
            var waiting = Guid.NewGuid();
            await PostAsync($"/workspace/chat/{chat}/messages", b, Message(waiting, b.Person, sendAt: DateTimeOffset.UtcNow.AddDays(1)));
            await RuleAsync(a, b.Account);
            await HoldsAsync(c.Person.Id, b.Person.Id);
            check(Neutral(await WriteAsync(b, chat)) && Told(await WriteAsync(a, chat)), "contact rule, a second account on the other side: it stands in both directions");
            check(Neutral(await PostAsync($"/workspace/area/{area}/item", b, Item(area, b.Person.Id))), "contact rule, a second account on the other side: also in what they share");
            var fresh = await AreaAsync((a.Person.Id, "admin"));
            check(Told(await PostAsync($"/workspace/area/{fresh}/grant", a, Grant(fresh, a.Person, b.Person.Id, "read"))), "contact rule, a second account on the other side: also when they are let in");
            await ExecAsync("UPDATE app.chat_message SET scheduled_at = DATEADD(second, -1, SYSDATETIMEOFFSET()) WHERE id = @m;", ("@m", waiting));
            await new ChatDelivery(app!.Services.GetRequiredService<Db>(), app.Services.GetRequiredService<Push>(), NullLogger<ChatDelivery>.Instance).DeliverAsync(default);
            check(await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE id = @m AND schedule_state = N'failed';", ("@m", waiting)) == 1, "contact rule, a second account on the other side: also for what was to go out later");
            check((await WriteAsync(c, chat, b.Person)).Status == 200, "contact rule, a second account on the other side: whoever has no rule with me writes");

            /* And on mine. */
            var (x, y, z) = (await PersonAsync("hands-x"), await PersonAsync("hands-y"), await PersonAsync("hands-z"));
            var (mine, _) = await DirectAsync(x, y);
            await HoldsAsync(z.Person.Id, x.Person.Id);
            var made = await PostAsync("/workspace/contact-rules", x, new { chatId = T(mine) });
            check(made.Status == 200 && Neutral(await WriteAsync(y, mine)) && Told(await WriteAsync(x, mine)), $"contact rule, a second account on my side: I can make a rule, and it stands {Got(made)}");

            /* A role that exactly the two hold: it lets the other one in. */
            (x, y, z) = (await PersonAsync("two-x"), await PersonAsync("two-y"), await PersonAsync("two-z"));
            await RuleAsync(x, y.Account);
            var both = await RoleAsync("group");
            await HoldsAsync(x.Person.Id, both.Id);
            await HoldsAsync(y.Person.Id, both.Id);
            var own = await AreaAsync((x.Person.Id, "admin"));
            check(Told(await PostAsync($"/workspace/area/{own}/grant", x, Grant(own, x.Person, both.Id, "read"))), "contact rule, a role only the two hold: it does not let the other one in");
            var theirs = await AreaAsync((y.Person.Id, "admin"));
            check(Neutral(await PostAsync($"/workspace/area/{theirs}/grant", y, Grant(theirs, y.Person, both.Id, "read"))), "contact rule, a role only the two hold: nor me, from their side");
            check(await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id = @r AND key_ref IN (@o, @t);", ("@r", both.Id), ("@o", own), ("@t", theirs)) == 0, "contact rule, a role only the two hold: nothing of it is left");
            await HoldsAsync(z.Person.Id, both.Id);
            check((await PostAsync($"/workspace/area/{own}/grant", x, Grant(own, x.Person, both.Id, "read"))).Status == 200, "contact rule, a role a third one holds too: an office is let in");

            /* The link of an office: a rule against one of its members does not refuse the office. */
            var (leader, member, colleague) = (await PersonAsync("office-leader"), await PersonAsync("office-member"), await PersonAsync("office-colleague"));
            var office = await RoleAsync("group");
            await HoldsAsync(member.Person.Id, office.Id);
            await HoldsAsync(colleague.Person.Id, office.Id);
            var (seat, seatChat, _) = await SeatChatAsync(leader, null);
            await ExecAsync("INSERT INTO app.access_holder (access_id, role_id, since) VALUES (@s, @r, @now);", ("@s", seat.Id), ("@r", office.Id), ("@now", now));
            await RuleAsync(leader, member.Account);
            check((await SeatWriteAsync(seat, seatChat)).Status == 200 && (await SeatWriteAsync(seat, seatChat, colleague)).Status == 200 && (await WriteAsync(leader, seatChat)).Status == 200, "contact rule, link of an office: a rule against one member refuses nobody there");
            check((await GetAsync("/workspace/chats", leader)).Body.Contains(T(seatChat)), "contact rule, link of an office: and hides nothing");
            var against = await PostAsync("/workspace/contact-rules", leader, new { chatId = T(seatChat), labelSealed = Sealed() });
            check(against.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE against_access_id = @s;", ("@s", seat.Id)) == 1 && Neutral(await SeatWriteAsync(seat, seatChat)), $"contact rule, link of an office: against the link itself it stands {Got(against)}");
            var (alone, _) = await DirectAsync(leader, colleague);
            check((await WriteAsync(colleague, alone)).Status == 200 && (await WriteAsync(leader, alone)).Status == 200, "contact rule, link of an office: and does not reach its members");

            /* Two parents with one link: the rule stands against the link and meets both. */
            var (teacher, one, two) = (await PersonAsync("parents-teacher"), await PersonAsync("parents-one"), await PersonAsync("parents-two"));
            var (shared, sharedChat, _) = await SeatChatAsync(teacher, one);
            await BindAsync(shared, two);
            var stands = await PostAsync("/workspace/contact-rules", teacher, new { chatId = T(sharedChat), labelSealed = Sealed() });
            check(stands.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @t AND against_access_id = @s;", ("@t", teacher.Account), ("@s", shared.Id)) == 1, $"contact rule, one link of two parents: it stands against the link {Got(stands)}");
            check(Neutral(await SeatWriteAsync(shared, sharedChat, one)) && Neutral(await SeatWriteAsync(shared, sharedChat, two)) && Told(await WriteAsync(teacher, sharedChat)), "contact rule, one link of two parents: and meets both");
            var to = await AreaAsync((teacher.Person.Id, "admin"));
            check(Told(await PostAsync($"/workspace/area/{to}/grant", teacher, Grant(to, teacher.Person, one.Person.Id, "read"))) && Told(await PostAsync($"/workspace/area/{to}/grant", teacher, Grant(to, teacher.Person, two.Person.Id, "read"))), "contact rule, one link of two parents: also with their accounts");

            /* Two people made links of one role: each stands for the own one. */
            var (taker, maker, other) = (await PersonAsync("taker"), await PersonAsync("maker"), await PersonAsync("other-maker"));
            var leaders = await RoleAsync("group");
            await HoldsAsync(maker.Person.Id, leaders.Id);
            await HoldsAsync(other.Person.Id, leaders.Id);
            var link = await RoleAsync("role");
            await AreaAsync((leaders.Id, "admin"), (link.Id, "read"));
            var first = await LinkOfAsync(taker, leaders.Id, maker.Root.Id, link);
            var second = await LinkOfAsync(taker, leaders.Id, other.Root.Id, link);
            await RuleAsync(maker, taker.Account);
            var refused = await first();
            check(Neutral(refused), $"contact rule, two makers of links: the link of the one with the rule is refused {Got(refused)}");
            var taken = await second();
            check(taken.Status == 200, $"contact rule, two makers of links: the link of the other one goes on {Got(taken)}");
        }

        /// <summary>A whole group in one request, and what a pair shares besides conversations: notes about questions, voices.</summary>
        private async Task GroupsAsync()
        {
            var (a, b) = (await PersonAsync("group-a"), await PersonAsync("group-b"));
            var (_, pair) = await DirectAsync(a, b);
            var home = await AreaAsync((b.Person.Id, "admin"));
            var seat = await SeatAsync(home);
            await BindAsync(seat, b);

            object Group(Guid id, object? chat, bool letIn = false)
            {
                var at = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                var made = new CertificateRecord { Id = Guid.NewGuid(), SubjectRoleId = a.Person.Id, ScopeKind = ScopeKind.Area, ScopeId = id, Capability = Capability.Admin, IssuedByRoleId = a.Person.Id, IssuedUtc = at, ExpiresUtc = at.AddDays(30) };
                return new
                {
                    area = new
                    {
                        areaId = T(id), name = $"zz-rule {stamp}", roleId = T(a.Person.Id), wrappedKey = Sealed(384),
                        certificates = new[] { new { id = T(made.Id), capability = "admin", issuedAt = at.ToUnixTimeSeconds(), expiresAt = made.ExpiresUtc.ToUnixTimeSeconds(), signature = B(made.Sign(a.Person.Rsa)) } }
                    },
                    grants = letIn ? new[] { Grant(id, a.Person, b.Person.Id, "read") } : [],
                    chats = chat is null ? Array.Empty<object>() : [chat]
                };
            }
            async Task<(Reply Alone, Reply LetIn, Reply Direct, Reply Seat, int Left)> TryAsync()
            {
                var ids = Enumerable.Range(0, 4).Select(_ => Guid.NewGuid()).ToArray();
                var alone = await PostAsync("/workspace/groups", a, Group(ids[0], null));
                var letIn = await PostAsync("/workspace/groups", a, Group(ids[1], NewChat(ids[1], "direct", a.Person.Id, b.Person.Id), true));
                var direct = await PostAsync("/workspace/groups", a, Group(ids[2], NewChat(ids[2], "direct", a.Person.Id, b.Person.Id)));
                var bySeat = await PostAsync("/workspace/groups", a, Group(ids[3], NewChat(ids[3], "seat", a.Person.Id, seat: seat.Id)));
                return (alone, letIn, direct, bySeat, await CountAsync($"SELECT COUNT(*) FROM app.area WHERE id IN ('{ids[1]}', '{ids[2]}', '{ids[3]}');"));
            }
            var before = await TryAsync();
            await RuleAsync(b, a.Account);
            var after = await TryAsync();
            check(before.Alone.Status == 200 && after.Alone.Status == 200, $"contact rule, a group in one request: my own group is made, with a rule or without {Got(before.Alone)} {Got(after.Alone)}");
            check(new[] { after.LetIn, after.Direct, after.Seat }.All(r => r.Status is 400 or 404 or 409) && after.Left == 0, $"contact rule, a group in one request: it is no way to the other one, and nothing is left {Got(after.LetIn)} {Got(after.Direct)} {Got(after.Seat)}");
            check((before.LetIn.Status, before.Direct.Status, before.Seat.Status) == (after.LetIn.Status, after.Direct.Status, after.Seat.Status), "contact rule, a group in one request: and it says the same as without a rule");

            /* What is written into the library of the two. */
            var library = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, N'knowledge');", ("@id", library), ("@area", pair), ("@b", Blob), ("@now", now));
            Task<Reply> NoteAsync() => PostAsync($"/workspace/learn/library/{library}/report", a, new { batchId = T(Guid.NewGuid()), kind = "flags", @sealed = Sealed(200), keyForArea = Sealed(200) });
            Task<Reply> VoicesAsync() => PostAsync($"/workspace/library/{library}/voices", a, new { singer = Sealed(32), agreed = true, files = new[] { T(Guid.NewGuid()) } });
            check(Neutral(await NoteAsync()) && Neutral(await VoicesAsync()), "contact rule, library of the two: neither a note about a question nor a voice goes in");
            await ExecAsync("DELETE FROM app.contact_rule WHERE account_id = @b;", ("@b", b.Account));
            await ExecAsync("INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@g, @b, @b, @by, @now);", ("@g", pair), ("@b", Blob), ("@by", a.Person.Id), ("@now", now));
            var (note, voices) = (await NoteAsync(), await VoicesAsync());
            check(note.Status == 200 && voices.Status == 404 && voices.Body.Contains("pliku"), $"contact rule, library of the two: (without a rule they do) {Got(note)} {Got(voices)}");
        }

        /* -- What goes on ---------------------------------------------------------------------------------------------- */

        private async Task GoesOnAsync()
        {
            var (a, b, c) = (await PersonAsync("a"), await PersonAsync("b"), await PersonAsync("c"));
            var team = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "write"), (c.Person.Id, "read"));
            await ControllerAsync(team);
            var chat = await ChatAsync(team, "group", a.Person.Id);
            var small = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "write"));
            var smallChat = await ChatAsync(small, "group", a.Person.Id);
            var (direct, _) = await DirectAsync(a, c);
            await RuleAsync(a, b.Account);

            check((await WriteAsync(a, chat)).Status == 200 && (await WriteAsync(b, chat)).Status == 200, "contact rule: in a group both are in, both go on writing");
            check((await WriteAsync(b, smallChat)).Status == 200, "contact rule: also in a group that has only the two of them by now");
            check((await GetAsync("/workspace/chats", a)).Body.Contains(T(chat)) && (await GetAsync($"/workspace/chat/{chat}/messages", b)).Json.GetProperty("messages").GetArrayLength() == 2, "contact rule: and both read everything there");
            var three = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "write"), (c.Person.Id, "read"));
            check((await PostAsync("/workspace/chats", a, NewChat(three, "group", a.Person.Id))).Status == 200, "contact rule: a further conversation of a group of three is made");
            check((await PostAsync($"/workspace/area/{team}/item", b, Item(team, b.Person.Id))).Status == 200, "contact rule: appointments of a group go on");
            check((await WriteAsync(a, direct)).Status == 200 && (await WriteAsync(c, direct)).Status == 200, "contact rule: a third person is not touched");
            check((await PostAsync($"/workspace/area/{team}/grant", a, Grant(team, a.Person, b.Person.Id, "read"))).Status == 409, "contact rule: (a key somebody has is not given twice)");
            await ExecAsync("UPDATE app.area SET current_epoch = 2 WHERE id = @g; INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@g, 2, N'initial', @now);", ("@g", team), ("@now", now));
            var next = await PostAsync($"/workspace/area/{team}/grant", a, Grant(team, a.Person, b.Person.Id, "write", 2));
            check(next.Status == 200, $"contact rule: a member gets the next key and a renewed right {Got(next)}");

            /* An office is nobody in particular. */
            var office = await RoleAsync("group");
            await HoldsAsync(b.Person.Id, office.Id);
            await HoldsAsync(c.Person.Id, office.Id);
            var own = await AreaAsync((a.Person.Id, "admin"));
            check((await PostAsync($"/workspace/area/{own}/grant", a, Grant(own, a.Person, office.Id, "read"))).Status == 200, "contact rule: a role that several people hold is let in");
            var officeArea = await AreaAsync((a.Person.Id, "admin"), (office.Id, "admin"));
            var withOffice = await PostAsync("/workspace/chats", a, NewChat(officeArea, "direct", a.Person.Id, office.Id));
            check(withOffice.Status == 200, $"contact rule: a conversation with such a role is made {Got(withOffice)}");

            /* Asking to be let in: somebody else is left to read it. */
            var asked = await AreaAsync((a.Person.Id, "admin"), (c.Person.Id, "admin"));
            var name = await AskFormAsync(asked, a.Person.Id);
            var request = await AskAsync(b, asked, name);
            check(request.Status == 200, $"contact rule: a request to a group that somebody else reads too arrives {Got(request)}");

            /* Clearing up in what the two share stays possible. */
            var (x, y) = (await PersonAsync("x"), await PersonAsync("y"));
            var (between, shared) = await DirectAsync(x, y);
            var id = Guid.NewGuid();
            await PostAsync($"/workspace/chat/{between}/messages", x, Message(id, x.Person));
            await RuleAsync(y, x.Account);
            check((await PostAsync($"/workspace/chat/message/{id}/delete", x, new { })).Status == 200, "contact rule: taking back an own message stays possible");
            check((await PostAsync($"/workspace/chat/{between}/read", x, new { })).Status == 200 && (await GetAsync($"/workspace/chat/{between}/messages", x)).Status == 200, "contact rule: and reading what there is");
            check((await PostAsync($"/workspace/chat/{between}/marks", y, new { messageId = id, kind = "star", value = "1" })).Status == 200, "contact rule: and a star of my own");
            check((await SendAsync(HttpMethod.Delete, $"/workspace/chat/{between}?expect=mine", x)).Status == 200, "contact rule: and deleting the conversation");
            _ = shared;

            /* Two accounts that hold one person between them are not refused by themselves. */
            await RuleAsync(a, a.Account);
            check((await WriteAsync(a, direct)).Status == 200, "contact rule: a rule that would mean myself does nothing");
        }

        /* -- Nothing shows ----------------------------------------------------------------------------------------------- */

        private async Task NothingShowsAsync()
        {
            /* The same questions of the other one, before and after the rule. */
            var (a, b, stranger) = (await PersonAsync("quiet-a"), await PersonAsync("quiet-b"), await PersonAsync("stranger"));
            var (chat, area) = await DirectAsync(a, b);
            var team = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "write"));
            await PostAsync($"/workspace/chat/{chat}/messages", a, Message(Guid.NewGuid(), a.Person));
            foreach (var who in new[] { a, b })
            {
                await PutAsync("/workspace/chat-preferences", who, Open);
                await PostAsync("/workspace/online", who, new { });
                await PostAsync($"/workspace/chat/{chat}/seen", who, new { through = DateTimeOffset.UtcNow });
            }
            var asked = new[]
            {
                $"/workspace/chat/{chat}", $"/workspace/chat/{chat}/messages", "/workspace/chats", "/workspace/chats/latest", $"/workspace/chat/{chat}/removal", $"/workspace/chat/{chat}/topics",
                $"/workspace/area/{area}/members", $"/workspace/area/{area}/names", $"/workspace/area/{team}/members", $"/workspace/role/{a.Person.Id}/card", $"/workspace/where/role/{a.Person.Id}",
                $"/workspace/chat/{chat}/features", "/workspace/areas", "/workspace/contact-rules"
            };
            var before = new List<Reply>();
            foreach (var path in asked) before.Add(await GetAsync(path, b));
            check(before.All(r => r.Status == 200), "contact rule, quiet: (the questions are answered)");
            await RuleAsync(a, b.Account);
            for (var i = 0; i < asked.Length; i++)
            {
                var after = await GetAsync(asked[i], b);
                check(after.Same == before[i].Same, $"contact rule, quiet: {Regex.Replace(asked[i], "[0-9a-f-]{36}", "…")} answers the other one word for word as before {(after.Same == before[i].Same ? "" : $"\n  {before[i].Same}\n  {after.Same}")}");
            }

            /* The order of the answers: whoever may not, or signs wrongly, hears that - not the rule. */
            var (p, q) = (await PersonAsync("p"), await PersonAsync("q"));
            var (open, openArea) = await DirectAsync(p, q);
            async Task<List<Reply>> WrongAsync(Actor by, Guid where, Guid whereArea, Actor other) =>
            [
                await PostAsync($"/workspace/chat/{where}/messages", by, Message(Guid.Parse("11111111-1111-4111-8111-111111111111"), by.Person, signer: keys[(Array.IndexOf(keys, by.Person.Rsa) + 1) % keys.Length])),
                await PostAsync($"/workspace/chat/{where}/messages", by, Message(Guid.NewGuid(), other.Person)),
                await PostAsync($"/workspace/chat/{where}/messages", stranger, Message(Guid.NewGuid(), stranger.Person)),
                await PostAsync($"/workspace/chat/{where}/messages", null, Message(Guid.NewGuid(), by.Person)),
                await PostAsync($"/workspace/chat/{where}/messages", by, new { messageId = "x", authorRoleId = T(by.Person.Id), epoch = 1, bodySealed = "", signature = "", signedAt = 0 }),
                await SendAsync(HttpMethod.Post, $"/workspace/chat/{where}/attachments", by, File(10)),
                await PostAsync($"/workspace/chat/{where}/marks", by, new { messageId = Guid.NewGuid(), kind = "nothing", value = "1" }),
                await PostAsync($"/workspace/chat/{where}/typing", by, new { }),
                await PostAsync("/workspace/chats", by, NewChat(whereArea, "direct", by.Person.Id, stranger.Person.Id)),
                await PostAsync("/workspace/tasks", by, new { areaId = T(whereArea), ownerRoleId = T(by.Person.Id), kind = "nothing" })
            ];
            var without = await WrongAsync(q, open, openArea, p);
            var with = await WrongAsync(b, chat, area, a);
            for (var i = 0; i < without.Count; i++)
                check(with[i].Same == without[i].Same, $"contact rule, quiet: a wrong request nr {i + 1} hears the same with and without a rule {(with[i].Same == without[i].Same ? "" : $"{with[i].Same} / {without[i].Same}")}");

            /* A reaction to a message that is not there says the same with and without. */
            var none = new { messageId = Guid.NewGuid(), kind = "reaction", value = "👍" };
            check((await PostAsync($"/workspace/chat/{chat}/marks", b, none)).Same == (await PostAsync($"/workspace/chat/{open}/marks", q, none)).Same, "contact rule, quiet: a reaction to a message that is not there says the same");

            /* Presence stops, in both directions, and looks like being away. */
            await ExecAsync("UPDATE app.contact_rule SET created_at = DATEADD(minute, -30, SYSDATETIMEOFFSET()) WHERE account_id = @a;", ("@a", a.Account));
            foreach (var (seer, seen) in new[] { (a, b), (b, a) })
            {
                await PostAsync("/workspace/online", seen, new { });
                await PostAsync($"/workspace/chat/{chat}/typing", seen, new { });
                await PostAsync($"/workspace/chat/{chat}/seen", seen, new { through = DateTimeOffset.UtcNow });
                var features = (await GetAsync($"/workspace/chat/{chat}/features", seer)).Json;
                var receipt = features.GetProperty("receipts").EnumerateArray().Single();
                check(features.GetProperty("typing").GetInt32() == 0, $"contact rule, presence: {seer.Name} does not see the other one typing");
                check(!receipt.GetProperty("online").GetBoolean() && receipt.GetProperty("onlineAt").GetDateTimeOffset() < DateTimeOffset.UtcNow.AddMinutes(-29)
                    && receipt.GetProperty("readAt").GetDateTimeOffset() < DateTimeOffset.UtcNow.AddMinutes(-29), $"contact rule, presence: for {seer.Name} it stopped when the rule began, as if they were away");
            }
            await PostAsync("/workspace/online", p, new { });
            await PostAsync($"/workspace/chat/{open}/typing", p, new { });
            check((await GetAsync($"/workspace/chat/{open}/features", q)).Json.GetProperty("typing").GetInt32() == 1, "contact rule, presence: (without a rule it is seen)");
        }

        /* -- What was already on its way ----------------------------------------------------------------------------------- */

        private async Task DeliveryAsync()
        {
            var delivery = new ChatDelivery(app!.Services.GetRequiredService<Db>(), app.Services.GetRequiredService<Push>(), NullLogger<ChatDelivery>.Instance);
            var (a, b, c) = (await PersonAsync("due-a"), await PersonAsync("due-b"), await PersonAsync("due-c"));
            var (chat, _) = await DirectAsync(a, b);
            var (other, _) = await DirectAsync(a, c);
            async Task<Guid> LaterAsync(Actor who, Guid where, bool whenOnline = false)
            {
                var id = Guid.NewGuid();
                var reply = await PostAsync($"/workspace/chat/{where}/messages", who, Message(id, who.Person, sendAt: whenOnline ? null : DateTimeOffset.UtcNow.AddDays(1), whenOnline: whenOnline));
                if (reply.Status != 200) throw new InvalidOperationException($"setup: {Got(reply)}");
                return id;
            }
            Task DueAsync(Guid id) => ExecAsync("UPDATE app.chat_message SET scheduled_at = DATEADD(second, -1, SYSDATETIMEOFFSET()) WHERE id = @m;", ("@m", id));
            async Task<string> StateAsync(Guid id)
            {
                await using var db = new SqlConnection(connectionString);
                await db.OpenAsync();
                await using var cmd = new SqlCommand("SELECT schedule_state FROM app.chat_message WHERE id = @m;", db);
                cmd.Parameters.AddWithValue("@m", id);
                return (string)(await cmd.ExecuteScalarAsync())!;
            }
            var (mine, theirs, free) = (await LaterAsync(a, chat), await LaterAsync(b, chat), await LaterAsync(a, other));
            var (online, onlineFree) = (await LaterAsync(b, chat, true), await LaterAsync(c, other, true));
            var (seat, seatChat, seatArea) = await SeatChatAsync(a, b);
            var bySeat = Guid.NewGuid();
            await PostAsync($"/seat/{seat.Token}/chat/{seatChat}/messages", null, SeatMessage(bySeat, seat));
            await ExecAsync("UPDATE app.chat_message SET schedule_state = N'pending', scheduled_at = DATEADD(second, -1, SYSDATETIMEOFFSET()) WHERE id = @m;", ("@m", bySeat));
            var pressed = await LaterAsync(b, chat);
            await RuleAsync(a, b.Account);
            foreach (var id in new[] { mine, theirs, free }) await DueAsync(id);
            await PutAsync("/workspace/chat-preferences", a, Open);
            await PostAsync("/workspace/online", a, new { });
            foreach (var where in new[] { chat, other }) await PostAsync($"/workspace/chat/{where}/seen", a, new { through = DateTimeOffset.UtcNow });
            await delivery.DeliverAsync(default);
            check(await StateAsync(mine) == "failed" && await StateAsync(theirs) == "failed", "contact rule, delivery: what was written before the rule and is due after it is not sent, in both directions");
            check(await StateAsync(free) == "sent", "contact rule, delivery: to somebody else it is");
            check(await StateAsync(online) == "pending" && await StateAsync(onlineFree) == "sent", "contact rule, delivery: 'when online' waits on, as if they were away; to somebody else it goes");
            check(await StateAsync(bySeat) == "failed", "contact rule, delivery: nor what somebody with a link wrote");
            var moved = await PutAsync($"/workspace/chat/{chat}/scheduled/{pressed}", b, new { sendAt = DateTimeOffset.UtcNow.AddDays(2) });
            check(await StateAsync(pressed) == "pending" || moved.Status == 409, "contact rule, delivery: another moment for it does not send it");
            await PostAsync($"/workspace/chat/{chat}/scheduled/{pressed}/now", b, new { });
            check(await StateAsync(pressed) == "failed", "contact rule, delivery: nor does 'send it now'");
            await DueAsync(online);
            await delivery.DeliverAsync(default);
            check(await StateAsync(online) == "failed", "contact rule, delivery: when its last day comes it is not sent");
            check(!(await GetAsync($"/workspace/chat/{chat}/messages", b)).Body.Contains(T(mine)), "contact rule, delivery: and nobody else reads it");
            _ = seatArea;

            /* What falls due while the round is running is asked about too, not only sent. */
            var (d, e) = (await PersonAsync("round-d"), await PersonAsync("round-e"));
            var (round, _) = await DirectAsync(d, e);
            for (var i = 0; i < 60; i++) await LaterAsync(e, round);
            await RuleAsync(d, e.Account);
            await ExecAsync("""
                WITH m AS (SELECT scheduled_at, ROW_NUMBER() OVER (ORDER BY id) AS n FROM app.chat_message WHERE chat_id = @c)
                UPDATE m SET scheduled_at = DATEADD(millisecond, 100 + 25 * n, SYSDATETIMEOFFSET());
                """, ("@c", round));
            for (var until = DateTime.UtcNow.AddSeconds(2.2); DateTime.UtcNow < until;) await delivery.DeliverAsync(default);
            var out_ = await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @c AND schedule_state = N'sent';", ("@c", round));
            check(out_ == 0 && await CountAsync("SELECT COUNT(*) FROM app.chat_message WHERE chat_id = @c AND schedule_state = N'failed';", ("@c", round)) == 60, $"contact rule, delivery: none that falls due in the middle of a round slips through ({out_} of 60 sent)");
        }

        /* -- Making, listing, lifting ------------------------------------------------------------------------------------------ */

        private async Task ListAsync()
        {
            var (a, b, c) = (await PersonAsync("list-a"), await PersonAsync("list-b"), await PersonAsync("list-c"));
            var (chat, _) = await DirectAsync(a, b);
            await WriteAsync(b, chat);
            check((await GetAsync("/workspace/contact-rules", null)).Status == 401 && (await PostAsync("/workspace/contact-rules", null, new { chatId = T(chat) })).Status == 401, "contact rule, making: only with an account");
            check((await PostAsync("/workspace/contact-rules", a, new { })).Status == 400 && (await PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), roleId = T(b.Person.Id) })).Status == 400, "contact rule, making: exactly one is named");
            check((await PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), labelSealed = Sealed(2000) })).Status == 400, "contact rule, making: the name has a limit");
            check((await PostAsync("/workspace/contact-rules", c, new { chatId = T(chat) })).Status is 403 or 404, "contact rule, making: not out of somebody else's conversation");
            var unseen = await PostAsync("/workspace/contact-rules", c, new { roleId = T(b.Person.Id) });
            check(unseen.Status == 404 && unseen.Same == (await PostAsync("/workspace/contact-rules", c, new { roleId = T(Guid.NewGuid()) })).Same, "contact rule, making: somebody I do not see answers like somebody who does not exist");
            check((await PostAsync("/workspace/contact-rules", a, new { roleId = T(a.Person.Id) })).Status == 409, "contact rule, making: not against myself");
            var wrong = await PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), remove = "all" });
            check(wrong.Status == 409 && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @a;", ("@a", a.Account)) == 0, "contact rule, making: when the deletion does not fit, neither happens");

            var label = Sealed();
            var made = await PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), labelSealed = label, remove = "mine" });
            check(made.Status == 200 && made.Json.GetProperty("removed").GetBoolean(), $"contact rule, making: with deleting the conversation in one request {Got(made)}");
            check(!(await GetAsync("/workspace/chats", a)).Body.Contains(T(chat)) && (await GetAsync("/workspace/chats", b)).Body.Contains(T(chat)), "contact rule, making: it is gone for me and stays for the other one");
            var list = (await GetAsync("/workspace/contact-rules", a)).Json;
            check(list.GetProperty("ready").GetBoolean() && list.GetProperty("rules").GetArrayLength() == 1 && list.GetProperty("rules")[0].GetProperty("labelSealed").GetString() == label, "contact rule, list: it stands there, under the name only I can read");
            check(!list.GetRawText().Contains(T(b.Account)) && !list.GetRawText().Contains(T(b.Person.Id)), "contact rule, list: the service names nobody in the clear");
            check((await GetAsync("/workspace/contact-rules", b)).Json.GetProperty("rules").GetArrayLength() == 0, "contact rule, list: the other one's list is empty");

            /* The same person seen elsewhere gets a row of its own: neither the answer nor the list says that they are one. */
            await AreaAsync((a.Person.Id, "admin"), (b.Second.Id, "read"), (c.Person.Id, "read"));
            var again = await PostAsync("/workspace/contact-rules", a, new { roleId = T(b.Second.Id), labelSealed = Sealed() });
            var otherOne = await PostAsync("/workspace/contact-rules", a, new { roleId = T(c.Person.Id), labelSealed = Sealed() });
            var three = (await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules");
            check(again.Status == 200 && again.Same == otherOne.Same && three.GetArrayLength() == 3, $"contact rule, making: their other person and a stranger are answered alike, each with an entry {Got(again)}");
            foreach (var at in new[] { 0, 1 }) await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{three[at].GetProperty("id").GetString()}", a);
            check((await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules") is var left && left.GetArrayLength() == 1 && left[0].GetProperty("labelSealed").GetString() == label && Neutral(await WriteAsync(b, chat)), "contact rule, lifting: only this entry goes, the older one of the same person stands on");

            var rule = list.GetProperty("rules")[0].GetProperty("id").GetString();
            check((await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{rule}", b)).Status == 404 && Neutral(await WriteAsync(b, chat)), "contact rule, lifting: nobody else can, not even the one it is against");
            check((await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{rule}", a)).Status == 200, "contact rule, lifting: I can");
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @a;", ("@a", a.Account)) == 0, "contact rule, lifting: nothing of it is left");
            check((await WriteAsync(b, chat)).Status == 200 && (await WriteAsync(a, chat)).Status == 200, "contact rule, lifting: and both can write again");

            /* An office cannot be refused as a whole; a leader can refuse one person by link out of the window. */
            var office = await RoleAsync("group");
            await HoldsAsync(b.Person.Id, office.Id);
            await HoldsAsync(c.Person.Id, office.Id);
            var area = await AreaAsync((a.Person.Id, "admin"), (office.Id, "read"));
            check((await PostAsync("/workspace/contact-rules", a, new { roleId = T(office.Id) })).Status == 409, "contact rule, making: not against a role several people hold");
            var seat = await SeatAsync(area);
            check((await PostAsync("/workspace/contact-rules", a, new { seatId = T(seat.Id), labelSealed = Sealed() })).Status == 200, "contact rule, making: against somebody by link, out of their window");
            await BindAsync(seat, c);
            await RuleAsync(a, c.Account);
            var two = (await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules");
            var lifted = await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{two[0].GetProperty("id").GetString()}", a);
            check(two.GetArrayLength() == 2 && lifted.Status == 200 && (await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules").GetArrayLength() == 1, "contact rule, lifting: a link and the account it was bound to later are two entries");
            var last = await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{two[1].GetProperty("id").GetString()}", a);
            check(last.Same == lifted.Same && (await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules").GetArrayLength() == 0, "contact rule, lifting: and the answer does not say that there was another one");

            /* Both made one: lifting mine leaves theirs. */
            await RuleAsync(a, b.Account);
            await RuleAsync(b, a.Account);
            check(Told(await WriteAsync(a, chat)) && Told(await WriteAsync(b, chat)), "contact rule: with a rule on both sides each hears of the own one");
            var mine = (await GetAsync("/workspace/contact-rules", a)).Json.GetProperty("rules")[0].GetProperty("id").GetString();
            await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{mine}", a);
            check(Neutral(await WriteAsync(a, chat)) && Told(await WriteAsync(b, chat)), "contact rule: and after lifting it only the other one stands");
        }

        /* -- At the same moment -------------------------------------------------------------------------------------------------- */

        private async Task RacesAsync()
        {
            var (statuses, leaked) = (new List<int>(), 0);
            for (var round = 0; round < 12; round++)
            {
                var (a, b) = (await PersonAsync("race-a"), await PersonAsync("race-b"));
                var (chat, _) = await DirectAsync(a, b);
                await WriteAsync(b, chat);
                var writing = Enumerable.Range(0, 6).Select(_ => Task.Run(() => WriteAsync(b, chat))).ToList();
                var ruling = Task.Run(() => PostAsync("/workspace/contact-rules", a, new { chatId = T(chat), labelSealed = Sealed(), remove = "mine" }));
                var replies = await Task.WhenAll([.. writing, ruling]);
                statuses.Add((await ruling).Status == 200 ? 200 : 599);
                statuses.AddRange(replies.Select(r => r.Status == 409 && !Neutral(r) ? 599 : r.Status));
                if ((await GetAsync("/workspace/chats", a)).Body.Contains(T(chat))) leaked++;
            }
            check(statuses.All(s => s is 200 or 409), $"contact rule, same moment: every message is either written or refused, no failure (got {string.Join(", ", statuses.Distinct())})");
            check(leaked == 0, $"contact rule, same moment: none of them arrives after the rule and the deletion ({leaked} of 12)");
        }

        /* -- When somebody goes ---------------------------------------------------------------------------------------------------- */

        private async Task LinksGoAsync(Guid area)
        {
            await using var con = new SqlConnection(connectionString);
            await con.OpenAsync();
            await using var tx = (SqlTransaction)await con.BeginTransactionAsync();
            /* The table has to outlive this command: written without parameters. */
            await using (var dead = new SqlCommand($"CREATE TABLE #dead (id uniqueidentifier PRIMARY KEY); INSERT INTO #dead VALUES ('{area:D}');", con, tx)) await dead.ExecuteNonQueryAsync();
            await ContactRules.LinksGoAsync(con, tx, default);
            await tx.CommitAsync();
        }

        private async Task CleaningAsync()
        {
            var (a, b, c) = (await PersonAsync("goes-a"), await PersonAsync("goes-b"), await PersonAsync("goes-c"));
            await RuleAsync(a, b.Account);
            await RuleAsync(b, a.Account);
            await RuleAsync(c, a.Account);
            await RuleAsync(c, b.Account);
            await using (var going = await app!.Services.GetRequiredService<Db>().OpenAsync()) await AccountDeletion.PurgeAsync(going, a.Account, new AreaPurge.Leftovers(), default);
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @a OR against_account_id = @a;", ("@a", a.Account)) == 0, "contact rule, deleted account: its rules and those against it are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @c;", ("@c", c.Account)) == 1, "contact rule, deleted account: the others stay");

            /* A group goes with its links: the rule moves on to whoever holds the link. */
            var (leader, holder) = (await PersonAsync("group-leader"), await PersonAsync("group-holder"));
            var area = await AreaAsync((leader.Person.Id, "admin"));
            var (bound, unbound) = (await SeatAsync(area), await SeatAsync(area));
            await RuleAsync(leader, bound.Id, seat: true);
            await RuleAsync(leader, unbound.Id, seat: true);
            await BindAsync(bound, holder);
            await LinksGoAsync(area);
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE against_access_id IS NOT NULL AND account_id = @l;", ("@l", leader.Account)) == 0
                && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE against_account_id = @h AND account_id = @l;", ("@h", holder.Account), ("@l", leader.Account)) == 1,
                "contact rule, deleted group: a rule against a link of it goes on for the account that held it, and one against nobody goes");

            /* A link of two that goes: two rows, still one entry, lifted together. */
            var (owner, hers, his) = (await PersonAsync("goes-owner"), await PersonAsync("goes-left"), await PersonAsync("goes-right"));
            var ending = await AreaAsync((owner.Person.Id, "admin"));
            var held = await SeatAsync(ending);
            await BindAsync(held, hers);
            await BindAsync(held, his);
            await RuleAsync(owner, hers.Account);
            await RuleAsync(owner, held.Id, seat: true);
            await LinksGoAsync(ending);
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @o;", ("@o", owner.Account)) == 3, "contact rule, deleted group: a rule against a link of two goes on for both, beside the one there was");
            var entries = (await GetAsync("/workspace/contact-rules", owner)).Json.GetProperty("rules");
            check(entries.GetArrayLength() == 2, $"contact rule, deleted group: the list still shows it as one {entries.GetRawText()}");
            await SendAsync(HttpMethod.Delete, $"/workspace/contact-rules/{entries[0].GetProperty("id").GetString()}", owner);
            check(await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @o AND against_account_id = @l;", ("@o", owner.Account), ("@l", hers.Account)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.contact_rule WHERE account_id = @o;", ("@o", owner.Account)) == 1, "contact rule, deleted group: lifted, it goes for both, and the older one stays");

            /* An older service knows nothing of the table and must be able to delete accounts and links all the same. */
            var (old, against) = (await PersonAsync("old"), await PersonAsync("old-against"));
            var left = await AreaAsync((old.Person.Id, "admin"));
            var link = await SeatAsync(left);
            await RuleAsync(old, against.Account);
            await RuleAsync(against, old.Account);
            await RuleAsync(against, link.Id, seat: true);
            await ExecAsync("DELETE FROM app.seat_identity WHERE access_id = @s; DELETE FROM app.access WHERE id = @s;", ("@s", link.Id));
            await ExecAsync("DELETE FROM app.session WHERE account_id = @a; DELETE FROM app.account WHERE id = @a;", ("@a", old.Account));
            check(await CountAsync("SELECT COUNT(*) FROM app.account WHERE id = @a;", ("@a", old.Account)) == 0, "contact rule, older service: rules do not stand in the way of deleting an account or a link");
            check((await PostAsync($"/workspace/area/{await AreaAsync((against.Person.Id, "admin"))}/grant", against, new { })).Status == 400, "contact rule, older service: and what is left of them harms nobody");
        }

        /* -- Reporting a person ------------------------------------------------------------------------------------------------------- */

        private async Task<(Reply Reply, Guid Id, byte[] Secret)> ReportAsync(Actor? who, string kind, Guid item, string reason)
        {
            var (id, secret) = (Guid.NewGuid(), RandomNumberGenerator.GetBytes(32));
            var reply = await PostAsync("/report", who, new
            {
                id = T(id), itemKind = kind, itemId = T(item), reason, path = "/a/path/that/would/name/a/group", operatorRoleId = T(operatorOf.Person.Id),
                @sealed = Sealed(200), sealedKey = Sealed(200), decisionSha256 = B(SHA256.HashData(secret)), receiptSha256 = B(RandomNumberGenerator.GetBytes(32))
            });
            return (reply, id, secret);
        }

        private async Task ReportsAsync()
        {
            var (a, b, c) = (await PersonAsync("reports-a"), await PersonAsync("reports-b"), await PersonAsync("reports-c"));
            var area = await AreaAsync((a.Person.Id, "admin"), (b.Person.Id, "read"));
            var seat = await SeatAsync(area);
            check((await GetAsync("/report/operator", a)).Json.GetProperty("persons").GetBoolean(), "report: a person can be reported");
            var person = await ReportAsync(a, "person", b.Person.Id, "illegal");
            check(person.Reply.Status == 200, $"report: a person I share a group with {Got(person.Reply)}");
            check(await CountAsync("SELECT COUNT(*) FROM app.report WHERE id = @r AND area_id IS NULL AND controller_id IS NULL AND item_path IS NULL;", ("@r", person.Id)) == 1, "report: no shared group is named to the operator");
            var unseen = await ReportAsync(c, "person", b.Person.Id, "illegal");
            check(unseen.Reply.Status == 404 && unseen.Reply.Same == (await ReportAsync(c, "person", Guid.NewGuid(), "illegal")).Reply.Same, "report: somebody I do not see answers like somebody who does not exist");
            check((await ReportAsync(null, "person", b.Person.Id, "illegal")).Reply.Status == 404, "report: a person is reported with an account");
            var danger = await ReportAsync(a, "seat", seat.Id, "danger");
            check(danger.Reply.Status == 200, $"report: somebody by link, a child may be in danger {Got(danger.Reply)}");
            var later = await ReportAsync(a, "person", b.Person.Id, "other");
            check(later.Reply.Status == 200, "report: (and one more after it)");

            var queue = (await GetAsync("/workspace/reports", operatorOf)).Json.GetProperty("reports").EnumerateArray().Select(r => (Id: r.GetProperty("id").GetString(), Reason: r.GetProperty("reason").GetString())).ToList();
            var calm = queue.FindIndex(r => r.Reason != "danger");
            check(queue.FindIndex(r => r.Id == T(danger.Id)) is >= 0 and var at && at < queue.FindIndex(r => r.Id == T(later.Id)) && queue.Take(calm).All(r => r.Reason == "danger"), "report: danger stands first in the operator's list, although it came before the other");
            var bell = (await GetAsync("/workspace/notifications", operatorOf)).Body;
            check(Regex.IsMatch(bell, "\"danger\":[1-9]"), "report: and in the bell");
            check(!(await GetAsync("/workspace/notifications", b)).Body.Contains(T(person.Id)) && !(await GetAsync("/workspace/takedowns", b)).Body.Contains(T(person.Id)), "report: the person hears nothing of it");

            foreach (var action in new[] { "block", "delete", "restore" })
            {
                var reply = await PostAsync($"/workspace/report/{person.Id}/decide", operatorOf, new
                {
                    action, secret = B(person.Secret), reasonCode = "other",
                    entry = new { entryId = T(Guid.NewGuid()), sequence = 1, previousHash = new string('0', 64), signedAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), signature = Sealed() }
                });
                check(reply.Status is 400 or 409 && await CountAsync("SELECT COUNT(*) FROM app.takedown WHERE item_id = @p;", ("@p", b.Person.Id)) == 0, $"report: a person cannot be put to '{action}' {Got(reply)}");
            }
            check((await WriteAsync(b, (await DirectAsync(a, b)).Chat)).Status == 200, "report: reporting makes no rule by itself");

            /* Everybody here comes from one address. Its allowance for the hour is used up - a child in danger can still be reported. */
            var last = 0;
            for (var i = 0; i < 12 && last != 429; i++) last = (await ReportAsync(c, "person", Guid.NewGuid(), "other")).Reply.Status;
            check(last == 429 && (await ReportAsync(a, "person", b.Person.Id, "illegal")).Reply.Status == 429, "report: (the address has used up its reports for this hour)");
            for (var i = 0; i < 12; i++) last = (await ReportAsync(c, "person", Guid.NewGuid(), "danger")).Reply.Status;
            check(last == 429, "report: danger has an end too, for each account");
            var still = await ReportAsync(b, "person", a.Person.Id, "danger");
            check(still.Reply.Status == 200, $"report: but nobody uses it up for another one of the same address {Got(still.Reply)}");
            var without = new List<int>();
            for (var i = 0; i < 31; i++) without.Add((await ReportAsync(null, "page", Guid.NewGuid(), "danger")).Reply.Status);
            check(without.Take(30).All(s => s != 429) && without[30] == 429, $"report: without an account it is counted by address, apart from the rest ({string.Join(", ", without.Distinct())})");
        }
    }
}
