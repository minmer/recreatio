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
/// 2026-12-30 — WHO MAY DO WHAT IN A GROUP (GROUP-RULES.md; Chat.Speakers.cs, Area.Level.cs).
/// <list type="number">
/// <item>a person writes as themselves in the conversation of a described group: whoever came through a link, with their own key — and
///   not in a group without a description, a channel, an own conversation, a protected part; not after leaving; not for somebody else;</item>
/// <item>the same for messages sent later;</item>
/// <item>another level in one move: keys stay, no moment without access, the last one who leads stays, nobody without the lead changes
///   anything, a renewal brings nothing back;</item>
/// <item>the table and the count of wide groups.</item>
/// </list>
/// On a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-rights</c>.
/// </summary>
internal static class GroupRightsChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        foreach (var kind in new[] { "area", "channel", "group", "direct", "seat", "self" })
            foreach (var policy in new[] { "members", "writers" })
                check(ChatRules.PersonsSpeak(kind, policy) == (kind == "area" && policy == "members"), $"as themselves: {kind}/{policy}");

        var connection = Phase0Db.Connection("GroupRightsChecks");
        if (connection is null) { Console.WriteLine($"GroupRightsChecks: {count} checks passed (without database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await new Scenario(connection, check).RunAsync(); }
        finally { Environment.SetEnvironmentVariable("API_CONNECTION", before); }
        Console.WriteLine($"GroupRightsChecks: {count} checks passed (with database).");
    }

    private sealed record Key(Guid Id, RSA Rsa);

    private sealed record Actor(Guid Account, Guid Root, Key Person, string Secret);

    private sealed class Host : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "Api.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    /// <summary>A group with who leads it, a role that leads, one that helps, and the participants, whom somebody joins through a link.</summary>
    private sealed record World(Guid Area, Actor Leader, Key Admins, Key Team, Guid Members, Guid Link, Actor Guest, Guid Together, Guid Channel);

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private static readonly byte[] Body = [9, 8, 7, 6, 5, 4, 3, 2];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private Push Push => new(db, new ConfigurationBuilder().Build(), new Host(), NullLogger<Push>.Instance);

        /* -- Rows ---------------------------------------------------------------------------------------------------- */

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

        private async Task<string> TextAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            var all = new List<string>();
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync()) all.Add(string.Join(":", Enumerable.Range(0, reader.FieldCount).Select(i => reader.IsDBNull(i) ? "-" : $"{reader.GetValue(i)}")));
            return string.Join(",", all);
        }

        private async Task<Key> RoleAsync(string kind = "role")
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private Task HoldsAsync(Guid from, Guid to, int days = 700) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind, expires_at)
            VALUES (NEWID(), @from, @to, @from, @b, DATEADD(day, -30, @now), N'holds', DATEADD(day, @days, @now));
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now), ("@days", days));

        private Task LeavesAsync(Guid from, Guid to) => ExecAsync(
            "UPDATE app.role_edge SET revoked_at = @now WHERE from_role_id = @from AND to_role_id = @to AND revoked_at IS NULL;", ("@from", from), ("@to", to), ("@now", now));

        private async Task<Actor> AccountAsync(string name)
        {
            Key root = await RoleAsync("account"), person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-rights-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(account, root.Id, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @me);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-rights {stamp} {name}"), ("@now", now), ("@me", (object?)personal ?? DBNull.Value));
            return id;
        }

        private Task CertAsync(Guid role, Guid area, string capability, int days = 700) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, DATEADD(day, -2, @now), DATEADD(day, @days, @now));
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now), ("@days", days));

        private async Task MemberAsync(Guid role, Guid area, string capability)
        {
            await CertAsync(role, area, capability);
            await ExecAsync("""
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
                """, ("@role", role), ("@area", area), ("@b", Blob), ("@now", now));
        }

        private Task DescribedAsync(Guid area, int version) => ExecAsync(
            "INSERT INTO app.group_entry (area_id, version, created_at, created_by_role_id) VALUES (@a, @v, @now, @a);", ("@a", area), ("@v", version), ("@now", now));

        private async Task<Guid> ChatAsync(Guid area, string kind, Guid by, string policy = "members")
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@id, @area, @kind, @now, @policy, @by);",
                ("@id", id), ("@area", area), ("@kind", kind), ("@policy", policy), ("@now", now), ("@by", by));
            return id;
        }

        private async Task<World> WorldAsync(string name, int? version)
        {
            Actor leader = await AccountAsync(name + "-leader"), guest = await AccountAsync(name + "-guest");
            var area = await AreaAsync(name);
            Key admins = await RoleAsync(), team = await RoleAsync(), members = await RoleAsync(), link = await RoleAsync();
            foreach (var role in new[] { admins, team, members }) await HoldsAsync(leader.Person.Id, role.Id);
            await HoldsAsync(link.Id, members.Id);
            await HoldsAsync(guest.Person.Id, link.Id);
            await MemberAsync(admins.Id, area, "admin");
            await MemberAsync(team.Id, area, "write");
            await MemberAsync(members.Id, area, "read");
            if (version is { } v) await DescribedAsync(area, v);
            await ExecAsync("""
                DECLARE @id uniqueidentifier = NEWID();
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'Verein Beispiel', @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@area", area), ("@since", now.AddDays(-1)));
            return new World(area, leader, admins, team, members.Id, link.Id, guest, await ChatAsync(area, "area", admins.Id), await ChatAsync(area, "channel", admins.Id));
        }

        /* -- Calls ----------------------------------------------------------------------------------------------------- */

        private async Task<(int Status, string Body)> CallAsync(Type type, string method, Actor? who, params object?[] rest)
        {
            var ctx = new DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        private static JsonElement Parse(string body) => JsonDocument.Parse(body).RootElement;

        private static byte[] Signed(Guid id, int version, Guid author, RSA key, long at) => new MessageVersionRecord
        {
            Id = id, MessageId = id, Version = version, AuthorRoleId = author, BodyHash = SHA256.HashData(Body),
            CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(at), RecordVersion = 1
        }.Sign(key);

        /// <summary>A message as the browser sends it, by <paramref name="author"/>, signed with <paramref name="key"/>.</summary>
        private async Task<(int Status, Guid Id)> PostAsync(Actor who, Guid chat, Guid author, RSA key, DateTimeOffset? sendAt = null)
        {
            var id = Guid.NewGuid();
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var reply = await CallAsync(typeof(Chat), "PostAsync", who, Push, chat,
                new Chat.PostRequest(Ids.ToText(id), Ids.ToText(author), 1, Base64Url.Encode(Body), Base64Url.Encode(Signed(id, 1, author, key, at)), at, sendAt, Silent: true));
            return (reply.Status, id);
        }

        private Task<(int Status, Guid Id)> SelfAsync(Actor who, Guid chat, DateTimeOffset? sendAt = null) => PostAsync(who, chat, who.Person.Id, who.Person.Rsa, sendAt);

        private async Task<int> EditAsync(Actor who, Guid message, int version)
        {
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            return (await CallAsync(typeof(Chat), "EditAsync", who, message, new Chat.EditRequest(version, 1, Base64Url.Encode(Body),
                Base64Url.Encode(Signed(message, version, who.Person.Id, who.Person.Rsa, at)), at))).Status;
        }

        private async Task<List<string>> WritersAsync(Actor who, Guid chat)
        {
            var reply = await CallAsync(typeof(Chat), "ShowAsync", who, chat);
            return reply.Status == 200 ? [.. Parse(reply.Body).GetProperty("writers").EnumerateArray().Select(w => w.GetString()!)] : [$"{reply.Status}"];
        }

        private async Task<Area.LevelOutcome> LevelAsync(
            Actor who, Guid area, Guid subject, string level, Key issuer, RSA? key = null, Guid? signedFor = null, int days = 700)
        {
            Capabilities.TryParse(level, out var capability);
            var issued = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            var record = new CertificateRecord
            {
                Id = Guid.NewGuid(), SubjectRoleId = signedFor ?? subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability,
                IssuedByRoleId = issuer.Id, IssuedUtc = issued, ExpiresUtc = issued.AddDays(days)
            };
            var proof = new Area.Proof(Ids.ToText(record.Id), level, issued.ToUnixTimeSeconds(), record.ExpiresUtc.ToUnixTimeSeconds(), Base64Url.Encode(record.Sign(key ?? issuer.Rsa)));
            await using var c = await OpenAsync();
            return await Area.LevelOfAsync(c, who.Account, area, new Area.LevelRequest(Ids.ToText(subject), Ids.ToText(issuer.Id), proof), default);
        }

        /// <summary>The levels a role holds now, and its keys: both have to be right after a change.</summary>
        private Task<string> HeldAsync(Guid role, Guid area) => TextAsync("""
            SELECT x.capability FROM (SELECT DISTINCT capability FROM app.certificate WHERE scope_id = @a AND subject_role_id = @r AND revoked_at IS NULL AND expires_at > @now) x
            ORDER BY x.capability;
            """, ("@a", area), ("@r", role), ("@now", now));

        private Task<string> KeysAsync(Guid area) => TextAsync(
            "SELECT id, CASE WHEN destroyed_at IS NULL THEN 1 ELSE 0 END FROM app.key_grant WHERE key_ref = @a ORDER BY id;", ("@a", area));

        /* -- The course ------------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            bool ready;
            await using (var c = await OpenAsync()) ready = await Schema.EntriesAsync(c, default);
            if (ready)
            {
                await SpeakingAsync();
                await LaterAsync();
                await PartsAsync();
            }
            else await BeforeTheStepAsync();
            await LevelsAsync(ready);
            await TableAsync(ready);
        }

        private async Task SpeakingAsync()
        {
            var w = await WorldAsync("described", 1);
            var g = w.Guest;
            check((await WritersAsync(g, w.Together)).SequenceEqual([Ids.ToText(w.Members), Ids.ToText(g.Person.Id)]), "as themselves: the service names the person after the role they came through (whose key they do not have), so older apps offer it by themselves");
            var said = await SelfAsync(g, w.Together);
            check(said.Status == 200, $"as themselves: whoever came through a link writes, with their own key ({said.Status})");
            check(await TextAsync("SELECT author_role_id, author_person_id FROM app.chat_message WHERE id = @id;", ("@id", said.Id)) == $"{g.Person.Id}:{g.Person.Id}", "as themselves: the message is theirs, in both places");
            check((await PostAsync(g, w.Together, g.Person.Id, w.Admins.Rsa)).Status == 400, "as themselves: not with another key");
            check((await PostAsync(g, w.Together, w.Leader.Person.Id, g.Person.Rsa)).Status == 403, "as themselves: not in the name of somebody else");
            check((await PostAsync(g, w.Together, w.Link, g.Person.Rsa)).Status == 403, "as themselves: not in the name of the link");
            check(await EditAsync(g, said.Id, 2) == 200, "as themselves: and changes what they wrote");
            check((await CallAsync(typeof(Chat), "DeleteAsync", g, said.Id)).Status == 200 && (await CallAsync(typeof(Chat), "RestoreAsync", g, said.Id)).Status == 200,
                "as themselves: takes it back and restores it");
            check(await EditAsync(w.Leader, said.Id, 3) == 403, "as themselves: nobody changes it for them");

            var order = await WritersAsync(w.Leader, w.Together);
            check(order.Count == 4 && order[^1] == Ids.ToText(w.Leader.Person.Id), "as themselves: roles that stand in the group come first (the browser signs with the first), the person last");
            check((await WritersAsync(g, w.Channel)).Count == 0 && (await SelfAsync(g, w.Channel)).Status == 403, "channel: whoever reads it still only reads");
            check((await WritersAsync(w.Leader, w.Channel)).Count == 2, "channel: and whoever writes there writes through their role");

            /* A second person of the same account who is not in the group. */
            var other = await RoleAsync("person");
            await HoldsAsync(g.Root, other.Id);
            check((await PostAsync(g, w.Together, other.Id, other.Rsa)).Status == 403, "as themselves: another person of the same account is not in the group");
            /* A person the account reaches only through an office: entered by it, not one of the account's own. */
            Key office = await RoleAsync(), entered = await RoleAsync("person");
            await HoldsAsync(g.Person.Id, office.Id);
            await HoldsAsync(office.Id, entered.Id);
            await HoldsAsync(entered.Id, w.Members);
            check((await PostAsync(g, w.Together, entered.Id, entered.Rsa)).Status == 403, "as themselves: not for a person one only looks after");
            await LeavesAsync(g.Person.Id, office.Id);

            await ExecAsync("UPDATE app.chat SET posting_policy = N'writers' WHERE id = @c;", ("@c", w.Together));
            check((await SelfAsync(g, w.Together)).Status == 403, "as themselves: not while only the leaders write");
            await ExecAsync("UPDATE app.chat SET posting_policy = N'members' WHERE id = @c;", ("@c", w.Together));

            await ExecAsync("UPDATE app.role_edge SET expires_at = DATEADD(day, -1, @now) WHERE from_role_id = @f AND to_role_id = @t;", ("@now", now), ("@f", g.Person.Id), ("@t", w.Link));
            await using (var c = await OpenAsync())
                check((await PersonsAsync(c, g.Person.Id, w.Area)).Count == 0, "left: a way in that has run out counts no more");
            await ExecAsync("UPDATE app.role_edge SET expires_at = DATEADD(day, 9, @now) WHERE from_role_id = @f AND to_role_id = @t;", ("@now", now), ("@f", g.Person.Id), ("@t", w.Link));
            check((await SelfAsync(g, w.Together)).Status == 200, "left: with the way in again they write");
            await LeavesAsync(g.Person.Id, w.Link);
            check((await SelfAsync(g, w.Together)).Status is 403 or 404, "left: whoever is no longer in the group writes no more, in the same moment");
            check(await EditAsync(g, said.Id, 3) is 403 or 404, "left: nor changes an old message");

            /* Everything from before stays. */
            foreach (var (name, version) in new (string, int?)[] { ("older", null), ("begun", 0) })
            {
                var o = await WorldAsync(name, version);
                check((await WritersAsync(o.Guest, o.Together)).SequenceEqual([Ids.ToText(o.Members)]) && (await SelfAsync(o.Guest, o.Together)).Status == 403, $"{name}: in a group without a published description it stays as it was");
                check((await PostAsync(o.Leader, o.Together, o.Team.Id, o.Team.Rsa)).Status == 200, $"{name}: and a role writes as before");
            }
            var own = await AreaAsync("own");
            await DescribedAsync(own, 1);
            await MemberAsync(w.Members, own, "read");
            var two = await WorldAsync("own", null);
            await HoldsAsync(two.Guest.Person.Id, w.Members);
            check((await SelfAsync(two.Guest, await ChatAsync(own, "group", w.Admins.Id))).Status == 403, "own conversation: it keeps its own rules");
        }

        private static async Task<List<Guid>> PersonsAsync(SqlConnection c, Guid person, Guid area)
        {
            await using var cmd = new SqlCommand(Chat.PersonsReaching("@p", "c.scope_id = @a"), c);
            cmd.Parameters.AddWithValue("@p", person);
            cmd.Parameters.AddWithValue("@a", area);
            var found = new List<Guid>();
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync()) found.Add(reader.GetGuid(0));
            return found;
        }

        private Task<string> StateAsync(Guid message) => TextAsync("SELECT schedule_state FROM app.chat_message WHERE id = @id;", ("@id", message));

        private Task DueAsync(params Guid[] messages) => ExecAsync(
            $"UPDATE app.chat_message SET scheduled_at = DATEADD(minute, -1, SYSDATETIMEOFFSET()) WHERE id IN ({string.Join(",", messages.Select(m => $"'{m}'"))});");

        private Task DeliverAsync() => new ChatDelivery(db, Push, NullLogger<ChatDelivery>.Instance).DeliverAsync(default);

        private async Task LaterAsync()
        {
            var w = await WorldAsync("later", 1);
            var later = DateTimeOffset.UtcNow.AddHours(3);
            Guid first = (await SelfAsync(w.Guest, w.Together, later)).Id, second = (await SelfAsync(w.Guest, w.Together, later)).Id, third = (await SelfAsync(w.Guest, w.Together, later)).Id;
            var byRole = (await PostAsync(w.Leader, w.Together, w.Team.Id, w.Team.Rsa, later)).Id;
            await DueAsync(first, byRole);
            await DeliverAsync();
            check(await StateAsync(first) == "sent" && await StateAsync(byRole) == "sent" && await StateAsync(second) == "pending", "later: what a person wrote as themselves goes out when it is due, like that of a role");

            await ExecAsync("UPDATE app.chat SET posting_policy = N'writers' WHERE id = @c;", ("@c", w.Together));
            await DueAsync(second);
            await DeliverAsync();
            check(await StateAsync(second) == "failed", "later: not if by then only the leaders write");
            await ExecAsync("UPDATE app.chat SET posting_policy = N'members' WHERE id = @c;", ("@c", w.Together));
            await LeavesAsync(w.Guest.Person.Id, w.Link);
            await DueAsync(third);
            await DeliverAsync();
            check(await StateAsync(third) == "failed", "later: not from somebody who has left the group since");

            /* A person of a personal link (no account) writes as before; and one in a group without a description never could. */
            var older = await WorldAsync("later-older", null);
            Guid seat = Guid.NewGuid(), fromSeat = Guid.NewGuid(), smuggled = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@s, @a, @tok, @b, 1, @now, @b);
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_access_id, body_sealed, schedule_state, scheduled_at)
                VALUES (@m, @c, 1, @b, @b, @now, @now, @s, @b, N'pending', DATEADD(minute, -1, @now));
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, author_person_id, body_sealed, schedule_state, scheduled_at)
                VALUES (@x, @c, 1, @b, @b, @now, @now, @p, @p, @b, N'pending', DATEADD(minute, -1, @now));
                """, ("@s", seat), ("@a", older.Area), ("@tok", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now), ("@m", fromSeat), ("@c", older.Together), ("@x", smuggled), ("@p", older.Guest.Person.Id));
            await DeliverAsync();
            check(await StateAsync(fromSeat) == "sent", "later: somebody with a personal link and no account, as before");
            check(await StateAsync(smuggled) == "failed", "later: in a group without a description a person still does not write as themselves");
        }

        private async Task PartsAsync()
        {
            var w = await WorldAsync("parts", 1);
            Guid person = await AreaAsync("parts person"), leaders = await AreaAsync("parts leaders");
            foreach (var (area, kind) in new[] { (person, "person"), (leaders, "leaders") })
            {
                await ExecAsync("INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES (@a, @g, @p, @now);", ("@a", area), ("@g", w.Area), ("@p", kind), ("@now", now));
                await MemberAsync(w.Admins.Id, area, "admin");
            }
            await MemberAsync(w.Team.Id, leaders, "write");
            await MemberAsync(w.Leader.Person.Id, person, "admin");
            var talk = await ChatAsync(leaders, "area", w.Admins.Id);
            check((await WritersAsync(w.Leader, talk)).All(x => x != Ids.ToText(w.Leader.Person.Id)), "parts: in the conversation of a part roles write, as ever");

            check(await LevelAsync(w.Leader, leaders, w.Team.Id, "read", w.Admins) is { Status: 200, Changed: true } && await HeldAsync(w.Team.Id, leaders) == "read", "parts: the leaders may read only");
            check(await HeldAsync(w.Team.Id, w.Area) == "write", "parts: the level in the group stays its own");
            check(await LevelAsync(w.Leader, person, w.Leader.Person.Id, "write", w.Admins) is { Status: 409, Code: "part" }, "parts: where only the administrators look there is no other level");
            check(await LevelAsync(w.Leader, person, w.Team.Id, "admin", w.Admins) is { Status: 409, Code: "outside" }, "parts: and a level lets nobody in");

            var table = Parse((await CallAsync(typeof(Area), "RightsAsync", w.Leader, w.Area)).Body);
            var columns = table.GetProperty("columns").EnumerateArray().Select(c => $"{c.GetProperty("part").GetString()}:{c.GetProperty("mayChange").GetBoolean()}");
            check(table.GetProperty("described").GetBoolean(), "table: a group with a description says so");
            check(string.Join(",", columns) == "group:True,person:False,leaders:True", $"table: the group first, then its parts ({string.Join(",", columns)})");
            check(Level(table, w.Team.Id, w.Area) == "write" && Level(table, w.Team.Id, leaders) == "read" && Level(table, w.Team.Id, person) == "", "table: per part its level, or nothing");
            /* Somebody leads the group but was never let into the person part: they do not learn that it is there. */
            var second = await AccountAsync("parts-second");
            await MemberAsync(second.Person.Id, w.Area, "admin");
            check(!(await CallAsync(typeof(Area), "RightsAsync", second, w.Area)).Body.Contains(Ids.ToText(person)), "table: a part one cannot open is not listed");
            check(!(await CallAsync(typeof(Area), "WideAsync", w.Leader)).Body.Contains(Ids.ToText(leaders)), "count: a part is not a group");
        }

        private static string Level(JsonElement table, Guid role, Guid area)
        {
            var row = table.GetProperty("rows").EnumerateArray().Single(r => r.GetProperty("roleId").GetString() == Ids.ToText(role));
            return row.GetProperty("levels").TryGetProperty(Ids.ToText(area), out var list) ? string.Join("+", list.EnumerateArray().Select(x => x.GetString()).Order()) : "";
        }

        private async Task BeforeTheStepAsync()
        {
            var w = await WorldAsync("before", null);
            check((await WritersAsync(w.Guest, w.Together)).SequenceEqual([Ids.ToText(w.Members)]) && (await SelfAsync(w.Guest, w.Together)).Status == 403, "before 0170: who writes is as it was");
            var byRole = (await PostAsync(w.Leader, w.Together, w.Team.Id, w.Team.Rsa, DateTimeOffset.UtcNow.AddHours(3))).Id;
            await DueAsync(byRole);
            await DeliverAsync();
            check(await StateAsync(byRole) == "sent", "before 0170: messages sent later go out as ever");
        }

        private async Task LevelsAsync(bool ready)
        {
            var w = await WorldAsync("levels", ready ? 1 : null);
            /* As in every published description: the role of whoever takes part is named in it (0170, EntryGate). */
            if (ready)
                await ExecAsync("INSERT INTO app.group_entry_version (area_id, version, doc, made_at, made_by_role_id) VALUES (@a, 1, @d, @now, @r);", ("@a", w.Area), ("@now", now), ("@r", w.Admins.Id),
                    ("@d", $$"""{"v":1,"who":"persons","roles":["{{w.Members}}"],"parts":[{"areaId":"{{Guid.NewGuid()}}","part":"person","key":"person","readers":["{{w.Admins.Id}}"]}],"entries":[]}"""));
            var keys = await KeysAsync(w.Area);
            check(await LevelAsync(w.Leader, w.Area, w.Members, "write", w.Admins) is { Status: 200, Changed: true } && await HeldAsync(w.Members, w.Area) == "write", "level: up");
            check(await LevelAsync(w.Leader, w.Area, w.Members, "read", w.Admins) is { Status: 200, Changed: true } && await HeldAsync(w.Members, w.Area) == "read", "level: and down again");
            check(await LevelAsync(w.Leader, w.Area, w.Members, "read", w.Admins) is { Status: 200, Changed: false }, "level: the same one again changes nothing");
            check(await KeysAsync(w.Area) == keys, "level: no key was made, none destroyed");
            check(await TextAsync("SELECT TOP 1 issued_by_role_id FROM app.certificate WHERE scope_id = @a AND subject_role_id = @r AND revoked_at IS NULL;", ("@a", w.Area), ("@r", w.Members)) == $"{w.Admins.Id}",
                "level: the certificate names who gave it");
            await CertAsync(w.Members, w.Area, "certify");
            check(await LevelAsync(w.Leader, w.Area, w.Members, "read", w.Admins) is { Changed: true } && await HeldAsync(w.Members, w.Area) == "read", "level: letting others in goes with the old level");

            /* No moment without access: from outside, at any time, the role has at least one living certificate. */
            using (var stop = new CancellationTokenSource())
            {
                var gaps = 0; var looks = 0;
                var watch = Task.Run(async () =>
                {
                    while (!stop.IsCancellationRequested)
                    {
                        /* A look that the database gave up in favour of the change has seen nothing, neither access nor a gap. */
                        try { if (await HeldAsync(w.Members, w.Area) == "") gaps++; looks++; } catch (SqlException e) when (e.Number == 1205) { }
                    }
                });
                for (var i = 0; i < 12; i++) await LevelAsync(w.Leader, w.Area, w.Members, i % 2 == 0 ? "write" : "read", w.Admins);
                stop.Cancel();
                await watch;
                check(gaps == 0 && looks > 0, $"level: twelve changes, and no moment without access ({looks} looks, {gaps} gaps)");
            }

            /* Who may. */
            var stranger = await AccountAsync("levels-stranger");
            async Task No(string what, Task<Area.LevelOutcome> call, int status) { var r = await call; check(r.Status == status && !r.Changed, $"level: {what} ({r.Status})"); }
            var state = await HeldAsync(w.Team.Id, w.Area) + await HeldAsync(w.Members, w.Area) + await HeldAsync(w.Admins.Id, w.Area);
            await No("not by a role that only writes", LevelAsync(w.Leader, w.Area, w.Team.Id, "admin", w.Team), 403);
            await CertAsync(w.Team.Id, w.Area, "certify");
            await No("nor by one that lets people in", LevelAsync(w.Leader, w.Area, w.Team.Id, "admin", w.Team), 403);
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE scope_id = @a AND capability = N'certify';", ("@now", now), ("@a", w.Area));
            await No("not by somebody who came through the link", LevelAsync(w.Guest, w.Area, w.Members, "admin", w.Admins), 403);
            await No("not by a stranger with a role of their own", LevelAsync(stranger, w.Area, w.Members, "admin", stranger.Person), 403);
            await No("a group that does not exist gets the same answer", LevelAsync(stranger, Guid.NewGuid(), w.Members, "admin", stranger.Person), 403);
            await No("not with a signature of another role", LevelAsync(w.Leader, w.Area, w.Members, "write", w.Admins, w.Team.Rsa), 400);
            await No("not with a certificate for somebody else", LevelAsync(w.Leader, w.Area, w.Members, "write", w.Admins, signedFor: w.Team.Id), 400);
            await No("not for longer than two years", LevelAsync(w.Leader, w.Area, w.Members, "write", w.Admins, days: 900), 400);
            await No("letting people in is not a level", LevelAsync(w.Leader, w.Area, w.Members, "certify", w.Admins), 400);
            await No("nobody comes in by a level", LevelAsync(w.Leader, w.Area, stranger.Person.Id, "read", w.Admins), 409);
            check(await HeldAsync(w.Team.Id, w.Area) + await HeldAsync(w.Members, w.Area) + await HeldAsync(w.Admins.Id, w.Area) == state, "level: and after all of that nothing has changed");

            /* The last one who leads. */
            await No("the last one who leads keeps the lead", LevelAsync(w.Leader, w.Area, w.Admins.Id, "read", w.Admins), 409);
            var empty = await RoleAsync();
            await MemberAsync(empty.Id, w.Area, "admin");
            await No("a leading role that nobody holds does not count", LevelAsync(w.Leader, w.Area, w.Admins.Id, "read", w.Admins), 409);
            var written = await RoleAsync("person");
            await HoldsAsync(written.Id, empty.Id);
            await No("nor one held by a person without an account", LevelAsync(w.Leader, w.Area, w.Admins.Id, "read", w.Admins), 409);
            await HoldsAsync(stranger.Person.Id, empty.Id);
            check(await LevelAsync(w.Leader, w.Area, w.Admins.Id, "write", w.Admins) is { Status: 200, Changed: true }, "level: with somebody else who leads, one may step back");
            await No("and then leads no more", LevelAsync(w.Leader, w.Area, w.Admins.Id, "admin", w.Admins), 403);

            /* Two who lead take each other's lead at the same moment. */
            var both = await WorldAsync("both", null);
            var other = await AccountAsync("both-other");
            await MemberAsync(other.Person.Id, both.Area, "admin");
            var results = await Task.WhenAll(LevelAsync(both.Leader, both.Area, other.Person.Id, "read", both.Admins), LevelAsync(other, both.Area, both.Admins.Id, "read", other.Person));
            check(results.Count(r => r.Changed) == 1 && (await HeldAsync(other.Person.Id, both.Area) == "admin" || await HeldAsync(both.Admins.Id, both.Area) == "admin"),
                "level: two who lead cannot take it from each other at the same moment");

            await RenewalAsync();

            var alone = await AccountAsync("only-me");
            var mine = await AreaAsync("only me", alone.Person.Id);
            await MemberAsync(alone.Person.Id, mine, "admin");
            await No("what is only mine has no levels", LevelAsync(alone, mine, alone.Person.Id, "read", alone.Person), 409);
            var pair = await AreaAsync("talk");
            await MemberAsync(alone.Person.Id, pair, "admin");
            await MemberAsync(stranger.Person.Id, pair, "write");
            await ChatAsync(pair, "group", alone.Person.Id);
            await No("an own conversation keeps its own rules", LevelAsync(alone, pair, stranger.Person.Id, "read", alone.Person), 409);
        }

        /// <summary>A browser renews the old level while a leader takes it away: it waits, and brings nothing back.</summary>
        private async Task RenewalAsync()
        {
            var w = await WorldAsync("renewal", null);
            await ExecAsync("UPDATE app.certificate SET expires_at = DATEADD(day, 90, @now) WHERE scope_id = @a AND subject_role_id = @r;", ("@now", now), ("@a", w.Area), ("@r", w.Team.Id));
            var issued = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            Area.RenewItem Item()
            {
                var record = new CertificateRecord
                {
                    Id = Guid.NewGuid(), SubjectRoleId = w.Team.Id, ScopeKind = ScopeKind.Area, ScopeId = w.Area, Capability = Capability.Write,
                    IssuedByRoleId = w.Admins.Id, IssuedUtc = issued, ExpiresUtc = issued.AddDays(700)
                };
                return new(Ids.ToText(w.Team.Id), new Area.Proof(Ids.ToText(record.Id), "write", issued.ToUnixTimeSeconds(), record.ExpiresUtc.ToUnixTimeSeconds(), Base64Url.Encode(record.Sign(w.Admins.Rsa))));
            }

            await using var hold = await OpenAsync();
            await using var tx = (SqlTransaction)await hold.BeginTransactionAsync();
            await using (var cmd = new SqlCommand("SELECT id FROM app.area WITH (UPDLOCK, ROWLOCK) WHERE id = @a;", hold, tx)) { cmd.Parameters.AddWithValue("@a", w.Area); await cmd.ExecuteScalarAsync(); }
            await using var c = await OpenAsync();
            var renewing = Area.RenewOfAsync(c, w.Leader.Account, w.Area, w.Admins.Id, [Item()], default);
            await Task.Delay(700);
            check(!renewing.IsCompleted, "renewal: it waits for whoever is just changing the rights");
            await using (var cmd = new SqlCommand("UPDATE app.certificate SET revoked_at = @now WHERE scope_id = @a AND subject_role_id = @r;", hold, tx))
            {
                cmd.Parameters.AddWithValue("@now", now); cmd.Parameters.AddWithValue("@a", w.Area); cmd.Parameters.AddWithValue("@r", w.Team.Id);
                await cmd.ExecuteNonQueryAsync();
            }
            await tx.CommitAsync();
            check((await renewing).Status == 409 && await HeldAsync(w.Team.Id, w.Area) == "", "renewal: a level taken away in between does not come back");
        }

        private async Task TableAsync(bool ready)
        {
            var w = await WorldAsync("table", ready ? 1 : null);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (NEWID(), @l, @t, @b, @l, @now, DATEADD(day, 30, @now), N'area-link');
                """, ("@l", w.Link), ("@t", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));
            var reply = await CallAsync(typeof(Area), "RightsAsync", w.Leader, w.Area);
            var table = Parse(reply.Body);
            var older = await WorldAsync("table-older", null);
            check(table.GetProperty("described").GetBoolean() == ready && !Parse((await CallAsync(typeof(Area), "RightsAsync", older.Leader, older.Area)).Body).GetProperty("described").GetBoolean(),
                "table: it says whether the group describes how one enters; without that the words promise no talking");
            check(reply.Status == 200 && Level(table, w.Admins.Id, w.Area) == "admin" && Level(table, w.Members, w.Area) == "read", "table: every role with its level");
            var row = table.GetProperty("rows").EnumerateArray().Single(r => r.GetProperty("roleId").GetString() == Ids.ToText(w.Members));
            check((row.GetProperty("persons").GetInt32(), row.GetProperty("links").GetInt32(), row.GetProperty("places").GetInt32()) == (1, 1, 0), "table: how many hold it, how many links lead to it");
            var nothing = await CallAsync(typeof(Area), "RightsAsync", w.Guest, Guid.NewGuid());
            check(await CallAsync(typeof(Area), "RightsAsync", w.Guest, w.Area) == nothing && nothing.Status == 404, "table: only for whoever leads the group");
            check((await CallAsync(typeof(Area), "RightsAsync", null, w.Area)).Status == 401, "table: not without an account");

            async Task<string> Wide(Actor who) => string.Join(",", Parse((await CallAsync(typeof(Area), "WideAsync", who)).Body).GetProperty("groups").EnumerateArray()
                .Select(g => $"{g.GetProperty("areaId").GetString()}:{g.GetProperty("roles").GetInt32()}"));
            check(await Wide(w.Leader) == $"{Ids.ToText(w.Area)}:1", "count: a group in which a role that does not lead may add and change");
            check(await Wide(w.Guest) == "", "count: only the groups one leads");
            await LevelAsync(w.Leader, w.Area, w.Team.Id, "read", w.Admins);
            check(await Wide(w.Leader) == "", "count: gone, once it only reads and talks");
            await CertAsync(w.Members, w.Area, "certify");
            check(await Wide(w.Leader) == $"{Ids.ToText(w.Area)}:1", "count: letting others in counts too");
        }
    }
}
