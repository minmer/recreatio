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

/// <summary>
/// 2026-12-30 (0170) — HOW ONE ENTERS A GROUP, part 1: the description, who sees what, and the protected parts (<see cref="Entry"/>).
/// <list type="number">
/// <item>reading a description, and when a new one would lead answers to more people — without a database;</item>
/// <item>nothing of it shows while it is off, and nobody without a way in learns that a group exists;</item>
/// <item>publishing: only what is true at that moment, every reason to refuse one by one;</item>
/// <item>who sees what: single odd cases with their numbers, then forty worlds thrown together at random, each counted a second time in
///   another way (from the people down, the service counts from the group up);</item>
/// <item>what a protected part refuses, and what goes with it when a group or an account ends.</item>
/// </list>
/// On a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-entry</c>.
/// </summary>
internal static class GroupEntryChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Words(check);

        var connection = Phase0Db.Connection("GroupEntryChecks");
        if (connection is null) { Console.WriteLine($"GroupEntryChecks: {count} checks passed (without database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await new Scenario(connection, check).RunAsync(); }
        finally
        {
            Entry.Live = true;
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
        Console.WriteLine($"GroupEntryChecks: {count} checks passed (with database).");
    }

    /* -- Descriptions as they are sent ------------------------------------------------------------------------------- */

    private sealed record P(Guid Area, string Part, string Key, Guid[] Readers);

    private sealed record E(Guid Id, string Label, Guid Kept, bool Required = false, bool Shown = false, string Purpose = "so that we can call",
        string? Help = null, string[]? Options = null, object? Until = null, Guid? Replaces = null, string? When = null);

    private static JsonElement Doc(IEnumerable<P> parts, IEnumerable<E> entries, Guid[]? roles = null, string who = "persons", int v = 1, Guid[]? members = null) =>
        JsonSerializer.SerializeToElement(new
        {
            v, who,
            roles = (roles ?? []).Select(Ids.ToText),
            parts = parts.Select(p => new { areaId = Ids.ToText(p.Area), part = p.Part, key = p.Key, readers = p.Readers.Select(Ids.ToText) }),
            entries = entries.Select(e => new
            {
                id = Ids.ToText(e.Id), label = e.Label, help = e.Help, options = e.Options, purpose = e.Purpose, required = e.Required, when = e.When,
                kept = Ids.ToText(e.Kept), shown = e.Shown, until = e.Until, replaces = e.Replaces is { } r ? Ids.ToText(r) : null
            }),
            members = members?.Select(Ids.ToText)
        });

    private static void Words(Action<bool, string> check)
    {
        Guid person = Guid.NewGuid(), leaders = Guid.NewGuid(), extra = Guid.NewGuid(), a = Guid.NewGuid(), b = Guid.NewGuid(), name = Guid.NewGuid(), birth = Guid.NewGuid();
        P[] parts = [new(person, "person", "person", [a]), new(leaders, "leaders", "leaders", [a, b])];
        E[] entries = [new(name, "Name", leaders, true, true), new(birth, "Birthday", person)];
        string? Wrong(JsonElement json) => Entry.Read(json, out _);
        Entry.Doc Of(JsonElement json) => Entry.Read(json, out var doc) is null ? doc! : throw new InvalidOperationException("unreadable");

        check(Wrong(Doc(parts, entries)) is null, "description: an ordinary one is read");
        var text = Entry.Text(Of(Doc(parts, entries)));
        check(Entry.Text(Entry.Stored(text)) == text, "description: stored and read again it is word for word the same");
        check(Wrong(Doc(parts, entries, v: 2)) is not null, "description: a newer form is refused, not guessed");
        check(Wrong(Doc(parts, entries, who: "everybody")) is not null, "description: who enters is one of three words");
        check(Wrong(Doc([parts[1]], [entries[0]])) is not null, "description: no person part, no description");
        check(Wrong(Doc(parts, [entries[0], entries[1] with { Kept = extra }])) is not null, "description: an answer lies in a part of this group, nowhere else");
        check(Wrong(Doc(parts, [entries[0] with { Purpose = " " }])) is not null, "description: every question says what for");
        check(Wrong(Doc(parts, [entries[0], entries[0]])) is not null, "description: a question once");
        check(Wrong(Doc(parts, Enumerable.Range(0, Entry.MaxEntries + 1).Select(_ => entries[1] with { Id = Guid.NewGuid() }))) is not null, "description: at most forty questions");
        check(Wrong(Doc(parts, Enumerable.Range(0, 20).Select(_ => entries[1] with { Id = Guid.NewGuid(), Help = new string('ż', 700) }))) is not null, "description: it has a measure (20 KB)");
        check(Wrong(Doc(parts, [entries[1] with { Until = "2027-02-30" }])) is not null && Wrong(Doc(parts, [entries[1] with { Until = "2027-02-28" }])) is null, "description: a day is a day");
        check(Wrong(Doc(parts, [entries[1] with { When = "rich" }])) is not null && Wrong(Doc(parts, [entries[1] with { When = "minor" }])) is null, "description: one condition is known");
        check(Wrong(Doc([.. parts, new(extra, "extra", "leaders", [a])], entries)) is not null, "description: a part of its own has a key of its own");
        check(Wrong(Doc(parts, entries, members: [extra])) is not null && Wrong(Doc(parts, entries, members: [birth])) is null, "description: what a group says about its members is one of the questions");
        check(!Entry.Text(Of(Doc(parts, entries))).Contains("\"kind\":\"date\""), "description: the kind of a question is not taken from the browser");

        /* More people than before. */
        var first = Of(Doc(parts, entries));
        check(Entry.WiderThan(first, []) is null && Entry.WiderThan(first, [first]) is null, "wider: the first one and the same one are not");
        P[] more = [parts[0] with { Readers = [a, b] }, parts[1]];
        check(Entry.WiderThan(Of(Doc(more, entries)), [first]) is not null, "wider: one more reader of a part");
        P[] fewer = [parts[0], parts[1] with { Readers = [a] }];
        check(Entry.WiderThan(Of(Doc(fewer, entries)), [first]) is null, "wider: one reader less is not");
        check(Entry.WiderThan(first, [first, Of(Doc(fewer, entries))]) is not null, "wider: nobody comes back into a part they left");
        check(Entry.WiderThan(Of(Doc(parts, [entries[0], entries[1] with { Kept = leaders }])), [first]) is not null, "wider: a question moved to the leaders");
        check(Entry.WiderThan(Of(Doc(parts, [entries[0], entries[1] with { Kept = leaders }])), [first, Of(Doc(parts, [entries[0]]))]) is not null,
            "wider: also when the question was left out in between");
        P[] three = [.. parts, new(extra, "extra", "camp", [b])];
        check(Entry.WiderThan(Of(Doc(three, [.. entries, new(Guid.NewGuid(), "Birthday", extra, Replaces: birth)])), [first]) is null, "wider: a new question in a new part is the way");
    }

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    /// <summary>A group with its three places, two roles and a form with three questions.</summary>
    private sealed record World(Guid Group, Guid Person, Guid Leaders, Guid Admins, Guid Team, Guid Member, Guid Form, Guid Name, Guid Birth, Guid Food, Actor Leader)
    {
        public Guid[] Areas => [Group, Person, Leaders];
        public P[] Parts => [new(Person, "person", "person", [Admins, Leader.Person]), new(Leaders, "leaders", "leaders", [Admins, Team, Leader.Person])];
        public E[] Entries => [new(Name, "First name and surname", Leaders, true, true), new(Birth, "Birthday", Person), new(Food, "Food", Leaders)];
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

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

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        private async Task<Guid> RoleAsync(string kind = "role")
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private Task HoldsAsync(Guid from, Guid to, int days = 700) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind, expires_at)
            VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds', DATEADD(day, @days, @now));
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now), ("@days", days));

        private async Task<Actor> AccountAsync(string name)
        {
            Guid root = await RoleAsync("account"), person = await RoleAsync("person"), account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-entry-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root, person);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? parent = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id) VALUES (@id, @name, 1, @now, @parent);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-entry {stamp} {name}"), ("@now", now), ("@parent", (object?)parent ?? DBNull.Value));
            return id;
        }

        private Task CertAsync(Guid role, Guid area, string capability, int days = 700) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, DATEADD(day, -2, @now), DATEADD(day, @days, @now));
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now), ("@days", days));

        private Task KeyAsync(Guid role, Guid area) => ExecAsync("""
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            SELECT NEWID(), @role, N'epoch', @area, 1, @b, @role, @now
             WHERE NOT EXISTS (SELECT 1 FROM app.key_grant WHERE role_id = @role AND key_kind = N'epoch' AND key_ref = @area AND key_epoch = 1);
            """, ("@role", role), ("@area", area), ("@b", Blob), ("@now", now));

        private async Task MemberAsync(Guid role, Guid area, string capability) { await CertAsync(role, area, capability); await KeyAsync(role, area); }

        private Task ControllerAsync(Guid area) => ExecAsync("""
            DECLARE @id uniqueidentifier = NEWID();
            INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @area, 1, @since);
            INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, N'Verein Beispiel', @since);
            INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
            """, ("@area", area), ("@since", now.AddDays(-1)));

        private Task ProfileAsync(Guid area, string kind, Guid by) => ExecAsync(
            "INSERT INTO app.area_profile (area_id, kind, archive_mode, created_by_role_id, created_at, updated_at) VALUES (@g, @kind, N'auto', @r, @now, @now);",
            ("@g", area), ("@kind", kind), ("@r", by), ("@now", now));

        private async Task<Guid> LinkAsync(Guid role, byte[] proof, bool asks = false)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, asks_at)
                VALUES (@id, @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', @asks);
                """, ("@id", id), ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now), ("@asks", asks ? now : DBNull.Value));
            return id;
        }

        private async Task<Guid> SeatAsync(Guid area, byte[]? token = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area)
                VALUES (@id, @area, @tok, @b, 1, @now, @b);
                """, ("@id", id), ("@area", area), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(Base64Url.Encode(token ?? RandomNumberGenerator.GetBytes(32))))), ("@b", Blob), ("@now", now));
            return id;
        }

        private Task SeatRoleAsync(Guid seat, Guid role, Guid? form = null) => ExecAsync(
            "INSERT INTO app.access_role (access_id, role_id, module_id, granted_at) VALUES (@s, @r, @m, @now);",
            ("@s", seat), ("@r", role), ("@m", (object?)form ?? DBNull.Value), ("@now", now));

        private Task SeatHolderAsync(Guid seat, Guid role, bool ended = false) => ExecAsync(
            "INSERT INTO app.access_holder (access_id, role_id, since, until) VALUES (@s, @r, DATEADD(day, -3, @now), @until);",
            ("@s", seat), ("@r", role), ("@now", now), ("@until", ended ? now.AddDays(-1) : DBNull.Value));

        private Task PartAsync(Guid part, Guid group, string kind) => ExecAsync(
            "INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES (@a, @g, @p, @now);", ("@a", part), ("@g", group), ("@p", kind), ("@now", now));

        private Task IntakeAsync(Guid area, Guid role, params Guid[] holders) => ExecAsync($"""
            INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@a, @b, @b, @r, @now);
            {string.Concat(holders.Select(h => $"INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at) VALUES (@a, '{h}', @b, @now);\n"))}
            """, ("@a", area), ("@r", role), ("@b", Blob), ("@now", now));

        private async Task<Guid> QuestionAsync(Guid form, Guid area, string kind, int position, bool required = false, string identity = "none")
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id, is_required, identity_role)
                VALUES (@id, @form, @kind, @pos, @b, 1, @now, @area, @req, @who);
                """, ("@id", id), ("@form", form), ("@kind", kind), ("@pos", position), ("@b", Blob), ("@now", now), ("@area", area), ("@req", required), ("@who", identity));
            return id;
        }

        private async Task<World> WorldAsync(string name, bool controller = true)
        {
            var leader = await AccountAsync(name + "-leader");
            var g = await AreaAsync(name);
            Guid person = await AreaAsync(name + " · personal data", g), leaders = await AreaAsync(name + " · leaders", g);
            Guid admins = await RoleAsync(), team = await RoleAsync(), member = await RoleAsync();
            foreach (var role in new[] { admins, team, member }) await HoldsAsync(leader.Person, role);
            foreach (var area in new[] { g, person, leaders })
            {
                await MemberAsync(leader.Person, area, "admin");
                await MemberAsync(admins, area, "admin");
            }
            await MemberAsync(team, g, "write");
            await MemberAsync(team, leaders, "write");
            await MemberAsync(member, g, "read");
            await PartAsync(person, g, "person");
            await PartAsync(leaders, g, "leaders");
            await IntakeAsync(person, leader.Person, admins);
            await IntakeAsync(leaders, leader.Person, admins, team);
            var form = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @a);
                INSERT INTO app.group_entry (area_id, form_id, created_at, created_by_role_id) VALUES (@g, @m, @now, @by);
                """, ("@m", form), ("@a", person), ("@g", g), ("@now", now), ("@by", leader.Person));
            var asked = await QuestionAsync(form, leaders, "line", 0, true, "given_name");
            var birth = await QuestionAsync(form, person, "date", 1);
            var food = await QuestionAsync(form, leaders, "text", 2);
            if (controller) await ControllerAsync(g);
            return new World(g, person, leaders, admins, team, member, form, asked, birth, food, leader);
        }

        /* -- Calls ----------------------------------------------------------------------------------------------------- */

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

        private Task<(int Status, string Body)> LookAsync(Guid group, Actor? who = null, string? proof = null) => CallAsync(typeof(Entry), "OverviewAsync", [group], who, proof);

        private Task<(int Status, string Body)> PublishAsync(World w, Actor? who = null, int from = 0, P[]? parts = null, E[]? entries = null, Guid[]? roles = null) =>
            CallAsync(typeof(Entry), "PublishAsync", [w.Group, new Entry.PublishRequest(from, Doc(parts ?? w.Parts, entries ?? w.Entries, roles ?? [w.Member]))], who ?? w.Leader);

        private static string? Code((int Status, string Body) reply)
        {
            using var json = JsonDocument.Parse(reply.Body.Length > 0 ? reply.Body : "{}");
            return json.RootElement.TryGetProperty("code", out var code) && code.ValueKind == JsonValueKind.String ? code.GetString() : null;
        }

        private async Task<List<Entry.Seen>> SeenAsync(params Guid[] areas)
        {
            await using var c = await OpenAsync();
            var parts = await Entry.PartsAsync(c, areas[0], default);
            return await Entry.SeenAsync(c, areas[0], parts, DateTimeOffset.UtcNow, default);
        }

        /* -- The course ------------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            await using (var c = await OpenAsync())
            {
                if (!await Schema.EntriesAsync(c, default)) { await BeforeTheStepAsync(); return; }
            }
            check(Entry.Live, "entry: on, since somebody can also enter");
            Entry.Live = false;
            await HiddenAsync();
            Entry.Live = true;
            var w = await WorldAsync("oasis");
            await PublishingAsync(w);
            await WhoIsToldAsync(w);
            await OddOnesAsync();
            await WideAsync();
            await AtRandomAsync();
            await RefusalsAsync(w);
            await EndingAsync();
            await TakenBackAsync();
        }

        /// <summary>The new service on a database without the step: everything as before, and the new things are not there.</summary>
        private async Task BeforeTheStepAsync()
        {
            Entry.Live = true;
            var leader = await AccountAsync("before");
            var g = await AreaAsync("before");
            await MemberAsync(leader.Person, g, "admin");
            var features = await CallAsync(typeof(Entry), "FeaturesAsync", []);
            check(features.Body.Contains("\"describe\":false") && features.Body.Contains("\"enter\":false"), "before 0170: offered to nobody, even when it is on");
            check((await LookAsync(g, leader)).Status == 404 && (await CallAsync(typeof(Entry), "SettingsAsync", [g], leader)).Status == 404, "before 0170: no description anywhere");
            check((await CallAsync(typeof(Entry), "DraftAsync", [g, new Entry.DraftRequest(Asking: "ask")], leader)).Status == 404, "before 0170: and none can be begun");
            var listed = await CallAsync(typeof(Area), "ListAsync", [], leader);
            check(listed.Status == 200 && listed.Body.Contains(Ids.ToText(g)) && listed.Body.Contains("\"partOf\":null"), $"before 0170: the groups are listed as ever ({listed.Status})");
            check((await CallAsync(typeof(Area), "SetSeatLevelAsync", [g, new Area.SeatLevelRequest("read")], leader)).Status == 200, "before 0170: a group is set as ever");
            await ProfileAsync(g, "group", leader.Person);
            check((await CallAsync(typeof(Profiles), "ArchiveAsync", [g, new Profiles.ArchiveRequest(true)], leader)).Status == 200, "before 0170: and closed as ever");
            await using (var c = await OpenAsync())
                check((await AreaDeletion.DeleteOfAsync(c, [leader.Root, leader.Person], g, $"zz-entry {stamp} before", false, default)).Code is null, "before 0170: and deleted as ever");
            await using (var c = await OpenAsync())
                check((await AccountDeletion.PurgeAsync(c, leader.Account, new AreaPurge.Leftovers(), default))["roles"] == 2, "before 0170: an account goes as ever");
        }

        /* -- Off, and to whom it is told ------------------------------------------------------------------------------- */

        private async Task HiddenAsync()
        {
            var w = await WorldAsync("hidden");
            await ExecAsync("INSERT INTO app.group_entry_version (area_id, version, doc, made_at, made_by_role_id) VALUES (@g, 1, @d, @now, @r); UPDATE app.group_entry SET version = 1, asking = N'open' WHERE area_id = @g;",
                ("@g", w.Group), ("@d", StoredText(w)), ("@now", now), ("@r", w.Leader.Person));
            var nothing = await LookAsync(Guid.NewGuid(), w.Leader);
            check(await LookAsync(w.Group, w.Leader) == nothing && nothing.Status == 404, "off: even whoever leads the group gets the answer of a group that does not exist");
            check((await CallAsync(typeof(Entry), "SettingsAsync", [w.Group], w.Leader)).Status == 404 && (await PublishAsync(w, from: 1)).Status == 404
                  && (await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "ask")], w.Leader)).Status == 404, "off: neither settings nor publishing");
            var features = await CallAsync(typeof(Entry), "FeaturesAsync", []);
            check(features.Body.Contains("\"describe\":false") && features.Body.Contains("\"enter\":false"), "off: the service says so");
            check((await CallAsync(typeof(Area), "SetPublicAsync", [w.Person, new Area.PublicRequest("read", Base64Url.Encode(new byte[32]))], w.Leader)).Status == 409,
                "off: a protected part stays protected all the same");
        }

        private static string StoredText(World w)
        {
            Entry.Read(Doc(w.Parts, w.Entries, [w.Member]), out var doc);
            return Entry.Text(doc! with { Entries = [.. doc!.Entries.Select(e => e with { Kind = "line", Identity = "none" })] });
        }

        private async Task WhoIsToldAsync(World w)
        {
            var stranger = await AccountAsync("stranger");
            var nothing = await LookAsync(Guid.NewGuid(), stranger);
            check(await LookAsync(w.Group, stranger) == nothing && await LookAsync(w.Group) == nothing, "told: a stranger, signed in or not, gets exactly the answer of a group that does not exist");
            check(await LookAsync(w.Person, w.Leader) == nothing, "told: a protected part is no group with a description, for nobody");
            var plain = await AreaAsync("plain");
            await MemberAsync(w.Leader.Person, plain, "admin");
            check(await LookAsync(plain, w.Leader) == nothing, "told: a group without a description has none");

            var byLink = RandomNumberGenerator.GetBytes(32);
            await LinkAsync(w.Member, byLink, asks: true);
            var seen = await LookAsync(w.Group, proof: Base64Url.Encode(byLink));
            check(seen.Status == 200 && seen.Body.Contains("oasis") && seen.Body.Contains("First name and surname"), $"told: whoever has a link reads it, with the name of the group ({seen.Status} {seen.Body})");
            check((await LookAsync(w.Group, stranger, Base64Url.Encode(byLink))).Status == 200, "told: also signed in with an account that does not belong");
            check(await LookAsync(w.Group, proof: Base64Url.Encode(RandomNumberGenerator.GetBytes(32))) == nothing, "told: not with an invented link");
            check(!w.Parts.Any(p => seen.Body.Contains(Ids.ToText(p.Area))) && !seen.Body.Contains(Ids.ToText(w.Admins)) && !seen.Body.Contains(Ids.ToText(w.Leader.Person)),
                "told: no id of a protected part, nor who reads it");
            check(seen.Body.Contains("Verein Beispiel"), "told: who is responsible");
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE token_sha256 = @t;", ("@now", now), ("@t", SHA256.HashData(byLink)));
            check(await LookAsync(w.Group, proof: Base64Url.Encode(byLink)) == nothing, "told: a link taken back leads nowhere");

            var member = await AccountAsync("member");
            await HoldsAsync(member.Person, w.Member);
            check((await LookAsync(w.Group, member)).Status == 200, "told: whoever belongs reads it at any time");

            /* A personal link made by entering lies in the person part; one from elsewhere says nothing. */
            byte[] own = RandomNumberGenerator.GetBytes(32), foreign = RandomNumberGenerator.GetBytes(32);
            await SeatAsync(w.Person, own);
            await SeatAsync(plain, foreign);
            Task<(int, string)> BySeat(byte[] t, Guid g) => CallAsync(typeof(Entry), "SeatOverviewAsync", [Base64Url.Encode(t), g]);
            check((await BySeat(own, w.Group)).Item1 == 200, $"told: whoever entered, with their personal link ({await BySeat(own, w.Group)})");
            check(await BySeat(foreign, w.Group) == nothing && await BySeat(own, plain) == nothing && await BySeat(RandomNumberGenerator.GetBytes(32), w.Group) == nothing,
                "told: not with the personal link of another group, nor of another person's making");

            /* At the bare address, once the group takes requests: what is asked, not who asks. */
            check((await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "ask")], w.Leader)).Status == 200, "asking: whoever leads the group opens it");
            var open = await LookAsync(w.Group);
            using (var json = JsonDocument.Parse(open.Body))
            {
                check(open.Status == 200 && json.RootElement.GetProperty("name").ValueKind == JsonValueKind.Null && !open.Body.Contains("oasis"), "told: at the bare address without the name of the group");
                check(json.RootElement.GetProperty("places").EnumerateArray().All(p => p.EnumerateObject().Count() == 2) && json.RootElement.GetProperty("roles").ValueKind == JsonValueKind.Null,
                    "told: … without a number, and without the role one would get");
                check(open.Body.Contains("Verein Beispiel"), "told: … and who answers for the data, because the page says it before the first answer");
            }
            check((await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "ask")], stranger)).Status == 404
                  && (await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "ask")], member)).Status == 404, "asking: nobody else sets it");
            await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "no")], w.Leader);
            check(await LookAsync(w.Group) == nothing, "asking: closed again, the group is gone from outside");
        }

        /* -- Publishing ------------------------------------------------------------------------------------------------- */

        private async Task PublishingAsync(World w)
        {
            async Task Refused(string code, string what, int from = 0, P[]? parts = null, E[]? entries = null, Guid[]? roles = null, World? world = null, int status = 409)
            {
                var g = world ?? w;
                var before = await CountAsync("SELECT COUNT(*) FROM app.group_entry_version WHERE area_id = @g;", ("@g", g.Group));
                var reply = await PublishAsync(g, null, from, parts, entries, roles);
                check(reply.Status == status && (Code(reply) ?? "") == code, $"publish: {what} — {status} {code} (got {reply.Status}: {reply.Body})");
                check(await CountAsync("SELECT COUNT(*) FROM app.group_entry_version WHERE area_id = @g;", ("@g", g.Group)) == before, $"publish: {what} — nothing written");
            }

            var stranger = await AccountAsync("publisher");
            check((await CallAsync(typeof(Entry), "PublishAsync", [w.Group, new Entry.PublishRequest(0, Doc(w.Parts, w.Entries))])).Status == 401, "publish: not without an account");
            var no = await PublishAsync(w, stranger);
            check(no.Status == 404 && no == await PublishAsync(w with { Group = Guid.NewGuid() }), "publish: a stranger learns nothing");
            var helper = await AccountAsync("helper");
            await HoldsAsync(helper.Person, w.Team);
            check((await PublishAsync(w, helper)).Status == 404, "publish: whoever helps to lead does not publish");
            var half = await AccountAsync("half");
            await MemberAsync(half.Person, w.Group, "admin");
            check((await PublishAsync(w, half)).Status == 403, "publish: nor somebody who leads the group but not its parts");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @r; UPDATE app.key_grant SET destroyed_at = @now WHERE role_id = @r;", ("@now", now), ("@r", half.Person));

            await Refused("controller", "nobody is responsible", world: await WorldAsync("nobody", controller: false));
            var other = await RoleAsync();
            await Refused("role", "a role that leads elsewhere", roles: [other]);
            await Refused("parts", "a part left out", parts: [w.Parts[0]], entries: [w.Entries[1]]);
            await Refused("parts", "a part of another group", parts: [.. w.Parts, new(await AreaAsync("else"), "extra", "camp", [w.Admins])]);
            await Refused("readers", "a reader kept quiet", parts: [w.Parts[0], w.Parts[1] with { Readers = [w.Admins, w.Leader.Person] }]);
            await Refused("readers", "a reader invented", parts: [w.Parts[0] with { Readers = [w.Admins, w.Leader.Person, w.Team] }, w.Parts[1]]);
            await Refused("fields", "a question kept quiet", entries: [w.Entries[0], w.Entries[1]]);
            await Refused("fields", "a question nobody asks", entries: [.. w.Entries, new(Guid.NewGuid(), "Shoe size", w.Person)]);
            await Refused("fields", "said to be voluntary, but it is not", entries: [w.Entries[0] with { Required = false }, .. w.Entries[1..]]);
            await Refused("fields", "said to lie elsewhere than it does", entries: [w.Entries[0], w.Entries[1], w.Entries[2] with { Kept = w.Person }]);
            await Refused("fields", "in place of a question that never was", entries: [w.Entries[0], w.Entries[1] with { Replaces = Guid.NewGuid() }, w.Entries[2]]);
            await Refused("", "a question without a purpose", entries: [w.Entries[0] with { Purpose = "" }, .. w.Entries[1..]], status: 400);
            await Refused("changed", "from a version that is not the newest", from: 3);
            await ExecAsync("UPDATE app.area SET seat_level = N'read' WHERE id = @g;", ("@g", w.Group));
            await Refused("seats", "while a form of the group lets in past it");
            await ExecAsync("UPDATE app.area SET seat_level = N'own' WHERE id = @g;", ("@g", w.Group));

            var choice = await QuestionAsync(w.Form, w.Person, "choice", 5);
            var consent = await QuestionAsync(w.Form, w.Person, "consent", 6);
            E size = new(choice, "T-shirt", w.Person), photo = new(consent, "Pictures", w.Person);
            await Refused("fields", "a choice without its answers", entries: [.. w.Entries, size, photo with { Help = "We take pictures." }]);
            await Refused("fields", "a consent without its words", entries: [.. w.Entries, size with { Options = ["S", "M"] }, photo]);
            E[] all = [.. w.Entries, size with { Options = ["S", "M"] }, photo with { Help = "We take pictures." }];

            var done = await PublishAsync(w, entries: all);
            check(done.Status == 200 && done.Body.Contains("\"version\":1") && done.Body.Contains("\"changed\":true"), $"publish: the true one goes out (got {done.Status}: {done.Body})");
            await using (var c = await OpenAsync())
            {
                var doc = await Entry.DocAsync(c, w.Group, 1, default);
                check(doc!.Entries.Single(e => e.Id == w.Birth).Kind == "date" && doc.Entries.Single(e => e.Id == w.Name).Identity == "given_name", "publish: what kind a question is comes from the question");
            }
            var again = await PublishAsync(w, from: 1, entries: all);
            check(again.Status == 200 && again.Body.Contains("\"changed\":false") && await CountAsync("SELECT COUNT(*) FROM app.group_entry_version WHERE area_id = @g;", ("@g", w.Group)) == 1,
                "publish: the same words are no new version — nobody is asked twice");

            /* Two at once from the same version: one of them is told. */
            var both = await Task.WhenAll(
                PublishAsync(w, from: 1, entries: [all[0] with { Purpose = "one" }, .. all[1..]]), PublishAsync(w, from: 1, entries: [all[0] with { Purpose = "two" }, .. all[1..]]));
            check(both.Count(r => r.Status == 200) == 1 && both.Count(r => Code(r) == "changed") == 1, $"publish: of two at once one goes out and the other is told ({both[0].Status}, {both[1].Status})");

            /* A part got a reader that no description names: neither publishing without nor with it. */
            await CertAsync(other, w.Person, "read");
            await Refused("readers", "somebody came into a part", from: 2, entries: all);
            await Refused("wider", "and may not be written in afterwards", from: 2, entries: all, parts: [w.Parts[0] with { Readers = [.. w.Parts[0].Readers, other] }, w.Parts[1]]);
            await ExecAsync("DELETE FROM app.certificate WHERE subject_role_id = @o;", ("@o", other));

            var settings = await CallAsync(typeof(Entry), "SettingsAsync", [w.Group], w.Leader);
            check(settings.Status == 200 && settings.Body.Contains("\"described\":true") && settings.Body.Contains(Ids.ToText(w.Form)), $"settings: whoever leads the group works on it ({settings.Status})");
            check((await CallAsync(typeof(Entry), "SettingsAsync", [w.Group], helper)).Status == 404, "settings: nobody else");
            await MemberAsync(half.Person, w.Group, "admin");
            var partly = await CallAsync(typeof(Entry), "SettingsAsync", [w.Group], half);
            check(partly.Status == 200 && !w.Parts.Any(p => partly.Body.Contains(Ids.ToText(p.Area))) && partly.Body.Contains("\"doc\":null"),
                "settings: whoever leads the group but no part gets no id of a part");
            await ExecAsync("DELETE FROM app.certificate WHERE subject_role_id = @r; DELETE FROM app.key_grant WHERE role_id = @r;", ("@r", half.Person));

            /* The form is chosen before the first description, and lies in the person part. */
            var fresh = await WorldAsync("choosing");
            var outside = Guid.NewGuid();
            var second = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@o, N'form', @now, @g), (@s, N'form', @now, @p);", ("@o", outside), ("@s", second), ("@g", fresh.Group), ("@p", fresh.Person), ("@now", now));
            Task<(int, string)> Choose(World g, Guid form) => CallAsync(typeof(Entry), "DraftAsync", [g.Group, new Entry.DraftRequest(Ids.ToText(form))], g.Leader);
            check(Code(await Choose(fresh, outside)) == "form" && (await Choose(fresh, second)).Item1 == 200, "form: only one of the person part");
            check(Code(await Choose(w, second)) == "form", "form: after the first description it stays the same");

            /* A class asks what it asks today. */
            var school = await WorldAsync("class");
            await ProfileAsync(school.Group, "class", school.Leader.Person);
            await Refused("class", "a class has no description", world: school);
            check(Code(await CallAsync(typeof(Entry), "PublishAsync", [w.Person, new Entry.PublishRequest(0, Doc(w.Parts, w.Entries))], w.Leader)) == "part", "publish: a part has no description of its own");
        }

        /* -- Who sees what ------------------------------------------------------------------------------------------------ */

        private async Task OddOnesAsync()
        {
            var w = await WorldAsync("numbers");
            async Task Shows(string what, (int A, int L, int M, int O) group, (int A, int L, int M, int O) person, (int A, int L, int M, int O) leaders)
            {
                var seen = await SeenAsync(w.Areas);
                (int, int, int, int) Of(int i) => (seen[i].Administrators, seen[i].Leaders, seen[i].Members, seen[i].Others);
                check(seen.Count == 3 && Of(0) == group && Of(1) == person && Of(2) == leaders, $"who sees: {what} — group {Of(0)}, person part {Of(1)}, leaders {Of(2)}");
                var counted = await CountedAsync(w.Areas);
                check(seen.SequenceEqual(counted), $"who sees: {what} — the same when it is counted from the people down\n   service {string.Join(" ", seen)}\n   counted {string.Join(" ", counted)}");
            }

            await Shows("one leader through four ways is one person", (1, 0, 0, 0), (1, 0, 0, 0), (1, 0, 0, 0));
            var helper = await AccountAsync("co");
            await HoldsAsync(helper.Person, w.Team);
            await Shows("one who helps to lead", (1, 1, 0, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            var member = await AccountAsync("mem");
            await HoldsAsync(member.Person, w.Member);
            await Shows("one member", (1, 1, 1, 0), (1, 0, 0, 0), (1, 1, 0, 0));

            /* A second person of the same account (a child): the same human being reads. */
            var child = await RoleAsync("person");
            await HoldsAsync(member.Root, child);
            await HoldsAsync(child, w.Member);
            await Shows("two persons of one account are one reader", (1, 1, 1, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            var alone = await RoleAsync("person");
            await HoldsAsync(alone, w.Member);
            await Shows("a person without an account counts", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));

            /* What only looks like an end: a key without a certificate, and a certificate without a key. */
            var keeper = await AccountAsync("keeper");
            await KeyAsync(keeper.Person, w.Person);
            await Shows("a key left behind without a right is a reader, and stands outside", (1, 1, 2, 0), (1, 0, 0, 1), (1, 1, 0, 0));
            await ExecAsync("UPDATE app.key_grant SET destroyed_at = @now WHERE role_id = @r;", ("@now", now), ("@r", keeper.Person));
            await CertAsync(keeper.Person, w.Leaders, "read", days: -1);
            await Shows("a certificate that ran out and a key taken back are none", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            await ExecAsync("INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at) VALUES (@a, @r, @b, @now);", ("@a", w.Person), ("@r", member.Person), ("@b", Blob), ("@now", now));
            await Shows("an envelope of the intake alone opens every answer", (1, 1, 2, 0), (1, 0, 1, 0), (1, 1, 0, 0));
            await ExecAsync("DELETE FROM app.intake_holder WHERE role_id = @r;", ("@r", member.Person));

            /* A ring of roles ends, and a tie that ran out does not lead on. No ring stays behind: other checks walk through all roles. */
            Guid ring1 = await RoleAsync(), ring2 = await RoleAsync();
            var far = await AccountAsync("far");
            try
            {
                await HoldsAsync(ring1, ring2);
                await HoldsAsync(ring2, ring1);
                await HoldsAsync(ring2, w.Team);
                await HoldsAsync(far.Person, ring1);
                await Shows("through a ring of roles", (1, 2, 2, 0), (1, 0, 0, 0), (1, 2, 0, 0));
            }
            finally { await ExecAsync("DELETE FROM app.role_edge WHERE from_role_id = @f AND to_role_id = @t;", ("@f", ring2), ("@t", ring1)); }
            await ExecAsync("UPDATE app.role_edge SET expires_at = DATEADD(hour, -1, @now) WHERE from_role_id = @f AND to_role_id = @t;", ("@now", now), ("@f", far.Person), ("@t", ring1));
            await Shows("a tie that ran out", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));

            /* Personal links: made by entering, they read the group through a role; bound to an account they are the same person. */
            var seat = await SeatAsync(w.Person);
            await SeatRoleAsync(seat, w.Member);
            await Shows("one who entered with a personal link", (1, 1, 3, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            await SeatHolderAsync(seat, member.Person);
            await Shows("the personal link of somebody already counted", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            await ExecAsync("UPDATE app.access_holder SET until = @now WHERE access_id = @s;", ("@now", now.AddMinutes(-1)), ("@s", seat));
            await Shows("no longer bound, it is somebody of its own", (1, 1, 3, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            await ExecAsync("UPDATE app.access SET verify_hash = @b WHERE id = @s;", ("@b", Blob), ("@s", seat));
            await Shows("not confirmed yet, it opens nothing", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));
            await ExecAsync("UPDATE app.access SET verify_hash = NULL WHERE id = @s; INSERT INTO app.access_grant (access_id, area_id, epoch, sealed_blob, created_at) VALUES (@s, @l, 1, @b, @now);",
                ("@s", seat), ("@l", w.Leaders), ("@b", Blob), ("@now", now));
            await Shows("a personal link with a key of the leaders' part reads there and does not lead", (1, 1, 3, 0), (1, 0, 0, 0), (1, 1, 1, 0));
            await ExecAsync("UPDATE app.access SET revoked_at = @now WHERE id = @s;", ("@now", now), ("@s", seat));
            await Shows("taken back", (1, 1, 2, 0), (1, 0, 0, 0), (1, 1, 0, 0));

            /* Links are doors, not people; one that asks first is no door. */
            byte[] a = RandomNumberGenerator.GetBytes(32), b = RandomNumberGenerator.GetBytes(32);
            await LinkAsync(w.Member, a);
            await LinkAsync(w.Member, b, asks: true);
            await LinkAsync(w.Team, RandomNumberGenerator.GetBytes(32));
            var doors = await SeenAsync(w.Areas);
            check((doors[0].Links, doors[1].Links, doors[2].Links) == (2, 0, 1), $"who sees: links that ask nothing are named, one that asks first is not ({doors[0].Links}, {doors[1].Links}, {doors[2].Links})");
            check(doors.SequenceEqual(await CountedAsync(w.Areas)), "who sees: links — the same when counted");

            await ExecAsync("INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, key_wrapped, key_sealed, token_sealed, key_id, epoch, created_at, expires_at) VALUES (NEWID(), @a, @c, @t, @b, @b, @b, @i, 1, @now, DATEADD(day, 5, @now));",
                ("@i", new byte[16]), ("@a", w.Leaders), ("@c", w.Leader.Account), ("@t", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));
            check((await SeenAsync(w.Areas)) is [{ Ai: false }, { Ai: false }, { Ai: true }], "who sees: an assistant of somebody is named, where it reads");
            await ExecAsync("UPDATE app.area_epoch SET key_public = @k WHERE area_id = @a;", ("@k", new byte[32]), ("@a", w.Group));
            check((await SeenAsync(w.Areas)) is [{ Everybody: true }, { Everybody: false }, { Everybody: false }], "who sees: a group whose key was once given to everybody is open to everybody");
        }

        /// <summary>
        /// PEOPLE WHO TAKE PART COME INTO THE PART OF THE LEADERS — by a right that their role gets there, or because their role is put into the
        /// one of the helpers. In both ways they are named as people of the group who read there too; nobody becomes a leader by it. And the
        /// bare address says that there is somebody more, and nothing else.
        /// </summary>
        private async Task WideAsync()
        {
            async Task Named(string what, World w, Actor who, int part, (int A, int L, int M, int O) there, bool wide)
            {
                var seen = await SeenAsync(w.Areas);
                var here = (seen[part].Administrators, seen[part].Leaders, seen[part].Members, seen[part].Others);
                check(here == there && seen[0].Administrators == 1 && seen[0].Leaders == 1 && seen[0].Members == 1, $"wide: {what} — {here} there, {seen[0]} in the group");
                check(seen.SequenceEqual(await CountedAsync(w.Areas)), $"wide: {what} — the same when it is counted from the people down");
                /* What the browser is told: inside with the numbers, at the bare address only that there is somebody more. */
                if (who.Account == w.Leader.Account) return;
                using var inside = JsonDocument.Parse((await LookAsync(w.Group, who)).Body);
                var place = inside.RootElement.GetProperty("places")[part];
                check(place.GetProperty("wide").GetBoolean() == wide && place.GetProperty("more").GetBoolean() == wide && place.GetProperty("members").GetInt32() == there.M, $"wide: {what} — said to whoever belongs ({place})");
                await OutsideAsync(what, w, part, wide);
            }

            async Task OutsideAsync(string what, World w, int part, bool more)
            {
                using var outside = JsonDocument.Parse((await LookAsync(w.Group)).Body);
                var places = outside.RootElement.GetProperty("places").EnumerateArray().ToList();
                check(places[part].GetProperty("more").GetBoolean() == more, $"outside: {what} — somebody more: {more} ({places[part]})");
                check(places.All(p => p.EnumerateObject().Select(x => x.Name).SequenceEqual(["key", "more"])), $"outside: {what} — neither who nor how many ({places[part]})");
            }

            foreach (var described in new[] { false, true })
            {
                var w = await WorldAsync(described ? "wide" : "wide-draft");
                Actor helper = await AccountAsync(described ? "wh" : "wh-draft"), member = await AccountAsync(described ? "wm" : "wm-draft");
                await HoldsAsync(helper.Person, w.Team);
                await HoldsAsync(member.Person, w.Member);
                if (described)
                {
                    check((await PublishAsync(w)).Status == 200, "wide: described");
                    await CallAsync(typeof(Entry), "DraftAsync", [w.Group, new Entry.DraftRequest(Asking: "ask")], w.Leader);
                }
                var (who, when) = (described ? member : w.Leader, described ? "described" : "before the description");
                await Named($"as it was made, {when}", w, who, 2, (1, 1, 0, 0), wide: false);

                await MemberAsync(w.Member, w.Leaders, "read");
                await Named($"the role of the members reads the leaders' part, {when}", w, who, 2, (1, 1, 1, 0), wide: true);
                await ExecAsync("DELETE FROM app.certificate WHERE subject_role_id = @r AND scope_id = @a; DELETE FROM app.key_grant WHERE role_id = @r AND key_ref = @a;", ("@r", w.Member), ("@a", w.Leaders));

                await HoldsAsync(w.Member, w.Team);
                await Named($"the role of the members holds the one of the helpers, {when}", w, who, 2, (1, 1, 1, 0), wide: true);
                await HoldsAsync(w.Member, w.Admins);
                await Named($"… and the one of the administrators, {when}", w, who, 1, (1, 0, 1, 0), wide: true);
                await ExecAsync("DELETE FROM app.role_edge WHERE from_role_id = @r;", ("@r", w.Member));

                /* In a group from before the role itself may change everything: the description says that one gets it by entering. */
                if (!described) continue;
                await CertAsync(w.Member, w.Group, "write");
                await Named("the role one gets may change everything", w, who, 2, (1, 1, 0, 0), wide: false);

                /* A door into a part, without a number and without its kind. */
                await LinkAsync(w.Team, RandomNumberGenerator.GetBytes(32), asks: true);
                await OutsideAsync("a link that asks first", w, 2, more: false);
                await LinkAsync(w.Team, RandomNumberGenerator.GetBytes(32));
                await OutsideAsync("a link into the leaders' part", w, 2, more: true);
                await OutsideAsync("not into the person part", w, 1, more: false);
                var none = await StampAsync(null);
                await KeyAsync((await AccountAsync("wo")).Person, w.Person);
                await OutsideAsync("somebody from outside", w, 1, more: true);
                /* The stamp of the page says no more than the page, and changes when the page does. */
                var (bare, within) = (await StampAsync(null), await StampAsync(w.Leader));
                check(bare != none, "outside: somebody more reads it now — another stamp");
                await KeyAsync((await AccountAsync("wo2")).Person, w.Person);
                check(await StampAsync(null) == bare && await StampAsync(w.Leader) != within, "outside: one more of them changes the stamp only for whoever is told how many");

                async Task<string?> StampAsync(Actor? who)
                {
                    using var seen = JsonDocument.Parse((await LookAsync(w.Group, who)).Body);
                    return seen.RootElement.GetProperty("stamp").GetString();
                }
            }
        }

        /// <summary>
        /// Forty worlds of people, roles, keys and links thrown together; what the service says must be what is counted. No rings of roles here,
        /// and every tie goes again at the end, however it ends: other checks walk through all roles there are.
        /// </summary>
        private async Task AtRandomAsync()
        {
            var seed = Environment.GetEnvironmentVariable("GROUP_ENTRY_SEED") is { } given ? int.Parse(given) : Random.Shared.Next();
            var dice = new Random(seed);
            var equal = 0;
            var people = 0;
            var kinds = new int[4];
            const int Worlds = 40;
            for (var n = 0; n < Worlds; n++)
            {
                var sql = new StringBuilder("SET QUOTED_IDENTIFIER ON; SET XACT_ABORT ON; BEGIN TRAN;\n");
                bool One(int of) => dice.Next(of) == 0;
                T Any<T>(IReadOnlyList<T> of) => of[dice.Next(of.Count)];
                string When(int of) => One(of) ? "DATEADD(hour, -1, @now)" : "NULL";

                Guid Role(string kind)
                {
                    var id = Guid.NewGuid();
                    sql.AppendLine($"INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed, revoked_at) VALUES ('{id}', N'{kind}', @b, @b, @now, @b, @b, @b, {(kind == "role" ? When(9) : "NULL")});");
                    return id;
                }
                var tied = new HashSet<(Guid, Guid)>();
                void Tie(Guid from, Guid to, int broken = 7)
                {
                    if (from == to || !tied.Add((from, to))) return;
                    sql.AppendLine($"INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind, revoked_at, expires_at) VALUES (NEWID(), '{from}', '{to}', '{from}', @b, DATEADD(day, -2, @now), N'holds', {When(broken)}, {(One(2) ? "NULL" : One(broken) ? "DATEADD(hour, -1, @now)" : "DATEADD(day, 9, @now)")});");
                }

                var areas = Enumerable.Range(0, 4).Select(_ => Guid.NewGuid()).ToArray();
                for (var i = 0; i < 4; i++)
                {
                    sql.AppendLine($"INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id) VALUES ('{areas[i]}', N'zz-entry {stamp} random', 1, @now, {(i == 0 ? "NULL" : $"'{areas[0]}'")});");
                    sql.AppendLine($"INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES ('{areas[i]}', 1, N'initial', @now);");
                    if (i > 0) sql.AppendLine($"INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES ('{areas[i]}', '{areas[0]}', N'{(i == 1 ? "person" : i == 2 ? "leaders" : "extra")}', DATEADD(second, {i}, @now));");
                }

                var accounts = Enumerable.Range(0, 7).Select(_ => Role("account")).ToList();
                var persons = Enumerable.Range(0, 10).Select(_ => Role("person")).ToList();
                for (var i = 0; i < accounts.Count; i++) Tie(accounts[i], persons[i], broken: 12);
                Tie(accounts[0], persons[7]);
                var roles = Enumerable.Range(0, 9).Select(_ => Role("role")).ToList();
                for (var i = 0; i < 16; i++) Tie(Any(persons), Any(roles));
                for (var i = 0; i < 9; i++)
                {
                    int one = dice.Next(roles.Count), other = dice.Next(roles.Count);
                    Tie(roles[Math.Min(one, other)], roles[Math.Max(one, other)]);
                }

                List<Guid> subjects = [.. roles, .. roles, .. persons];
                for (var i = 0; i < 12; i++)
                {
                    var capability = Any(new[] { "read", "read", "write", "admin", "certify" });
                    sql.AppendLine($"INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at, revoked_at) VALUES (NEWID(), '{Any(subjects)}', N'area', '{Any(areas)}', N'{capability}', '{persons[0]}', @b, DATEADD(day, -3, @now), DATEADD(day, {(One(7) ? -1 : 50)}, @now), {When(7)});");
                }
                var keys = new HashSet<(Guid, Guid)>();
                for (var i = 0; i < 6; i++)
                {
                    var (r, a) = (Any(subjects), Any(areas));
                    if (keys.Add((r, a))) sql.AppendLine($"INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at, destroyed_at) VALUES (NEWID(), '{r}', N'epoch', '{a}', 1, @b, '{r}', @now, {When(4)});");
                }
                foreach (var area in areas[1..])
                {
                    var first = Any(subjects);
                    sql.AppendLine($"INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES ('{area}', @b, @b, '{first}', @now);");
                    if (Any(subjects) is var more && more != first) sql.AppendLine($"INSERT INTO app.intake_holder (area_id, role_id, private_key_sealed, made_at) VALUES ('{area}', '{more}', @b, @now);");
                }
                for (var i = 0; i < 6; i++)
                {
                    var seat = Guid.NewGuid();
                    sql.AppendLine($"INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, revoked_at, expires_at, verify_hash, verified_at) VALUES ('{seat}', '{areas[1]}', CRYPT_GEN_RANDOM(32), @b, 1, @now, @b, {When(6)}, {When(6)}, {(One(4) ? "@b" : "NULL")}, {(One(2) ? "@now" : "NULL")});");
                    if (!One(3)) sql.AppendLine($"INSERT INTO app.access_role (access_id, role_id, granted_at) VALUES ('{seat}', '{Any(roles)}', @now);");
                    if (One(3)) sql.AppendLine($"INSERT INTO app.access_grant (access_id, area_id, epoch, sealed_blob, created_at) VALUES ('{seat}', '{Any(areas)}', 1, @b, @now);");
                    if (One(2)) sql.AppendLine($"INSERT INTO app.access_holder (access_id, role_id, since, until) VALUES ('{seat}', '{Any(persons)}', DATEADD(day, -3, @now), {When(4)});");
                }
                for (var i = 0; i < 4; i++)
                    sql.AppendLine($"INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, asks_at, revoked_at) VALUES (NEWID(), '{Any(roles)}', CRYPT_GEN_RANDOM(32), @b, '{persons[0]}', DATEADD(day, -3, @now), DATEADD(day, {(One(5) ? -1 : 30)}, @now), N'area-link', {(One(3) ? "@now" : "NULL")}, {When(5)});");
                /* Two of three describe how one enters, once or twice, and give one or two of the roles. */
                var versions = dice.Next(3);
                for (var version = 1; version <= versions; version++)
                {
                    var doc = Doc([new(areas[1], "person", "person", [roles[0]])], [new(Guid.NewGuid(), "Name", areas[1])], [.. new[] { Any(roles), Any(roles) }.Distinct()]);
                    sql.AppendLine($"INSERT INTO app.group_entry_version (area_id, version, doc, made_at, made_by_role_id) VALUES ('{areas[0]}', {version}, N'{doc.GetRawText()}', @now, '{persons[0]}');");
                }
                sql.AppendLine("COMMIT;");

                List<Entry.Seen> seen;
                try
                {
                    await ExecAsync(sql.ToString(), ("@b", Blob), ("@now", now));
                    seen = await SeenAsync(areas);
                    var counted = await CountedAsync(areas);
                    if (seen.SequenceEqual(counted)) equal++;
                    else Console.WriteLine($"   world {n} (GROUP_ENTRY_SEED={seed}):\n   service {string.Join(" ", seen)}\n   counted {string.Join(" ", counted)}");
                }
                finally
                {
                    await ExecAsync($"DELETE FROM app.role_edge WHERE from_role_id IN ({string.Join(", ", tied.Select(t => t.Item1).Distinct().Select(id => $"'{id}'"))});");
                }
                people += seen.Sum(s => s.People);
                kinds[0] += seen.Sum(s => s.Administrators); kinds[1] += seen.Sum(s => s.Leaders); kinds[2] += seen.Sum(s => s.Members); kinds[3] += seen.Sum(s => s.Others);
            }
            check(equal == Worlds, $"who sees: {Worlds} worlds at random, counted a second time from the people down — {equal} alike (GROUP_ENTRY_SEED={seed})");
            check(kinds.All(k => k > 0), $"who sees: and every kind of reader occurred ({people} in all: {string.Join(", ", kinds)})");
        }

        /// <summary>
        /// THE SECOND COUNT: all rows are read, and each human being is asked what they can reach — downwards through what they hold. Nothing of
        /// the service's own SQL is used here on purpose.
        /// </summary>
        private async Task<List<Entry.Seen>> CountedAsync(Guid[] given)
        {
            await using var c = await OpenAsync();
            async Task<List<object?[]>> Rows(string sql)
            {
                await using var cmd = new SqlCommand(sql, c);
                var rows = new List<object?[]>();
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    var row = new object?[reader.FieldCount];
                    for (var i = 0; i < row.Length; i++) row[i] = reader.IsDBNull(i) ? null : reader.GetValue(i);
                    rows.Add(row);
                }
                return rows;
            }

            var at = DateTimeOffset.UtcNow;
            bool Past(object? when) => when is DateTimeOffset t && t <= at;
            var partRows = await Rows($"SELECT area_id, part, created_at FROM app.group_part WHERE group_id = '{given[0]}'");
            var parts = partRows.OrderBy(p => (string)p[1]! == "person" ? 0 : (string)p[1]! == "leaders" ? 1 : 2).ToList();
            var areas = parts.Select(p => (Guid)p[0]!).Prepend(given[0]).ToList();

            var role = (await Rows("SELECT id, kind, revoked_at FROM app.role")).Where(r => r[2] is null).ToDictionary(r => (Guid)r[0]!, r => (string)r[1]!);
            var down = (await Rows("SELECT from_role_id, to_role_id, revoked_at, expires_at FROM app.role_edge WHERE edge_kind = N'holds'"))
                .Where(e => e[2] is null && !Past(e[3]) && role.ContainsKey((Guid)e[0]!) && role.ContainsKey((Guid)e[1]!)).ToLookup(e => (Guid)e[0]!, e => (Guid)e[1]!);
            /* For personal links the rule of their view: a tie counts until it is taken back. */
            var downSeat = (await Rows("SELECT from_role_id, to_role_id, revoked_at FROM app.role_edge WHERE edge_kind = N'holds'"))
                .Where(e => e[2] is null && role.ContainsKey((Guid)e[0]!) && role.ContainsKey((Guid)e[1]!)).ToLookup(e => (Guid)e[0]!, e => (Guid)e[1]!);
            HashSet<Guid> Walk(IEnumerable<Guid> from, ILookup<Guid, Guid> ties, HashSet<Guid> not)
            {
                var all = new HashSet<Guid>(from.Where(r => role.ContainsKey(r) && !not.Contains(r)));
                var next = new Stack<Guid>(all);
                while (next.TryPop(out var one)) foreach (var held in ties[one]) if (!not.Contains(held) && all.Add(held)) next.Push(held);
                return all;
            }
            HashSet<Guid> Below(IEnumerable<Guid> from) => Walk(from, down, []);

            var owned = role.Where(r => r.Value == "account").SelectMany(r => down[r.Key]).ToHashSet();
            var humans = role.Where(r => r.Value == "account" || (r.Value == "person" && !owned.Contains(r.Key))).ToDictionary(r => r.Key, r => Below([r.Key]));

            var opens = new HashSet<(Guid Area, Guid Role)>();
            HashSet<Guid> leads = [], changes = [], reads = [];
            foreach (var x in await Rows("SELECT scope_id, subject_role_id, capability, revoked_at, expires_at FROM app.certificate WHERE scope_kind = N'area'"))
            {
                if (x[3] is not null || Past(x[4]) || (string)x[2]! is not ("read" or "write" or "admin")) continue;
                opens.Add(((Guid)x[0]!, (Guid)x[1]!));
                if ((Guid)x[0]! == given[0]) ((string)x[2]! switch { "admin" => leads, "write" => changes, _ => reads }).Add((Guid)x[1]!);
            }
            /* What one gets by entering makes nobody a leader: what any description gave, and every role that only reads the group. */
            var byEntering = reads.Where(r => role.GetValueOrDefault(r) is not ("account" or "person") && !changes.Contains(r) && !leads.Contains(r)).ToHashSet();
            foreach (var version in await Rows($"SELECT doc FROM app.group_entry_version WHERE area_id = '{given[0]}'"))
            {
                using var doc = JsonDocument.Parse((string)version[0]!);
                byEntering.UnionWith(doc.RootElement.GetProperty("roles").EnumerateArray().Select(r => Guid.Parse(r.GetString()!)));
            }
            (bool Leads, bool Changes) Own(IEnumerable<Guid> from, ILookup<Guid, Guid> ties)
            {
                var own = Walk(from, ties, byEntering);
                return (own.Overlaps(leads), own.Overlaps(changes));
            }
            foreach (var x in await Rows("SELECT key_ref, role_id FROM app.key_grant WHERE key_kind = N'epoch' AND destroyed_at IS NULL")) opens.Add(((Guid)x[0]!, (Guid)x[1]!));
            foreach (var x in await Rows("SELECT area_id, sealed_for_role_id FROM app.intake UNION ALL SELECT area_id, role_id FROM app.intake_holder")) opens.Add(((Guid)x[0]!, (Guid)x[1]!));

            /* What each human being can do: with their roles, and with the personal links that are theirs. */
            var can = humans.ToDictionary(h => h.Key, h => (Areas: areas.Where(a => h.Value.Any(r => opens.Contains((a, r)))).ToHashSet(), Can: Own([h.Key], down)));
            var seatRoles = (await Rows("SELECT access_id, role_id FROM app.access_role WHERE module_id IS NULL")).ToLookup(x => (Guid)x[0]!, x => (Guid)x[1]!);
            var seatKeys = (await Rows("SELECT access_id, area_id FROM app.access_grant")).ToLookup(x => (Guid)x[0]!, x => (Guid)x[1]!);
            /* What a personal link may do is said by one view, and every door asks it. Its word counts here too, beside the own walk. */
            var seatMay = (await Rows("SELECT access_id, area_id, capability FROM app.access_role_area")).ToLookup(x => (Guid)x[0]!, x => ((Guid)x[1]!, (string)x[2]!));
            var seatOf = (await Rows("SELECT access_id, role_id FROM app.access_holder WHERE until IS NULL")).ToLookup(x => (Guid)x[0]!, x => (Guid)x[1]!);
            foreach (var x in await Rows("SELECT id, status, revoked_at, expires_at, verify_hash, verified_at FROM app.access"))
            {
                if ((string)x[1]! != "active" || x[2] is not null || Past(x[3]) || (x[4] is not null && x[5] is null)) continue;
                var id = (Guid)x[0]!;
                var reach = Below(seatRoles[id]);
                var there = areas.Where(a => seatKeys[id].Contains(a) || seatMay[id].Any(m => m.Item1 == a) || reach.Any(r => opens.Contains((a, r)))).ToHashSet();
                var (now1, now2) = (Own(seatRoles[id], down), Own(seatRoles[id], downSeat));
                if (there.Count == 0) continue;
                var whose = humans.Where(h => seatOf[id].Any(h.Value.Contains)).Select(h => h.Key).ToList();
                if (whose.Count == 0) whose.Add(id);
                foreach (var human in whose)
                {
                    var had = can.GetValueOrDefault(human, ([], default));
                    had.Areas.UnionWith(there);
                    can[human] = (had.Areas, (had.Can.Leads || now1.Leads || now2.Leads, had.Can.Changes || now1.Changes || now2.Changes));
                }
            }

            var links = (await Rows("SELECT role_id, revoked_at, expires_at, used_count, max_uses, asks_at FROM app.invitation WHERE purpose = N'area-link'"))
                .Where(i => i[1] is null && !Past(i[2]) && (int)i[3]! < (int)i[4]! && i[5] is null).Select(i => Below([(Guid)i[0]!])).ToList();
            return areas.Select(a =>
            {
                var here = can.Values.Where(h => h.Areas.Contains(a)).ToList();
                var admins = here.Count(h => h.Can.Leads);
                var helpers = here.Count(h => !h.Can.Leads && h.Can.Changes);
                var members = here.Count(h => h.Can == default && h.Areas.Contains(given[0]));
                return new Entry.Seen(a, admins, helpers, members, here.Count - admins - helpers - members, links.Count(l => l.Any(r => opens.Contains((a, r)))), false, false);
            }).ToList();
        }

        /* -- What a part refuses ------------------------------------------------------------------------------------------- */

        private async Task RefusalsAsync(World w)
        {
            var key = Base64Url.Encode(new byte[32]);
            var leader = w.Leader;
            check(Code(await CallAsync(typeof(Area), "SetPublicAsync", [w.Person, new Area.PublicRequest("read", key)], leader)) == "part", "part: never open to everybody");
            check((await CallAsync(typeof(Area), "SetPublicAsync", [w.Person, new Area.PublicRequest("none", null)], leader)).Status == 200, "part: closing what is closed is no matter");
            check(Code(await CallAsync(typeof(Area), "SetSeatLevelAsync", [w.Person, new Area.SeatLevelRequest("read")], leader)) == "part", "part: one who entered does not read the others");
            check(Code(await CallAsync(typeof(Area), "SetSeatLevelAsync", [w.Group, new Area.SeatLevelRequest("read")], leader)) == "described", "described: nobody is let in past the description");
            check(Code(await CallAsync(typeof(Profiles), "ArchiveAsync", [w.Leaders, new Profiles.ArchiveRequest(true)], leader)) == "part", "part: ends only with its group");
            check(Code(await CallAsync(typeof(Profiles), "SetAsync", [w.Group, new Profiles.SetRequest("class", null, null, null, null, null, null, null, null, null)], leader)) == "described", "described: does not become a class");
            Chat.CreateRequest Talk(Guid area, string kind) => new(Ids.ToText(Guid.NewGuid()), Ids.ToText(area), kind, Ids.ToText(leader.Person), null, "members");
            check(Code(await CallAsync(typeof(Chat), "CreateAsync", [Talk(w.Person, "area")], leader)) == "part" && Code(await CallAsync(typeof(Chat), "CreateAsync", [Talk(w.Person, "channel")], leader)) == "part",
                "part: no conversation of everybody where the personal links lie");
            var office = await CallAsync(typeof(Chat), "CreateAsync", [Talk(w.Leaders, "group")], leader);
            check(office.Status == 200, $"part: the leaders may talk among themselves ({office.Status} {office.Body})");
            await using (var c = await OpenAsync())
            {
                var elsewhere = await AreaAsync("elsewhere");
                await MemberAsync(leader.Person, elsewhere, "admin");
                check((await Area.MoveAreaAsync(c, leader.Account, w.Person, elsewhere, default)).Status == 409, "part: does not leave its group");
            }

            /* A key of a part only for whom the description names; before the first description nobody was promised anything. */
            async Task<string?> Give(World g, Guid area, Guid role)
            {
                await using var c = await OpenAsync();
                await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
                return (await Entry.GrantRefusalAsync(c, tx, area, role, default))?.Code;
            }
            var young = await WorldAsync("young");
            check(await Give(w, w.Person, w.Team) == "reader" && await Give(w, w.Person, w.Admins) is null && await Give(w, w.Leaders, w.Team) is null, "key: of a part only for whom the description names");
            check(await Give(w, w.Group, w.Team) is null && await Give(young, young.Person, young.Team) is null, "key: of the group as ever, and of a part before anything was promised");

            /* While somebody publishes, nobody slips in. */
            await using (var c = await OpenAsync())
            {
                await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
                await Entry.StateAsync(c, w.Group, default, tx, alone: true);
                var give = Give(w, w.Person, w.Team);
                check(await Task.WhenAny(give, Task.Delay(700)) != give, "key: waits for a description that is just being published");
                await tx.RollbackAsync();
                check(await give == "reader", "key: and then asks the newest one");
            }

            await using (var c = await OpenAsync())
            {
                check(await Entry.FormStaysAsync(c, w.Form, default) is not null && await Entry.FormStaysAsync(c, young.Form, default) is null, "form: a published one stays, an unpublished one does not have to");
            }
            check(Code(await CallAsync(typeof(global::Api.Module), "RemoveAsync", [w.Form, false], leader)) == "described", "form: it cannot be removed under a description");

            /* Whoever is taken out of a part is out: the second envelope goes too. */
            var gone = await WorldAsync("leaving");
            await using (var c = await OpenAsync())
                await Area.DropOfAsync(c, gone.Leader.Account, gone.Leaders, gone.Team, default);
            check((await SeenAsync(gone.Areas))[2].Leaders == 0 && await CountAsync("SELECT COUNT(*) FROM app.intake_holder WHERE area_id = @a AND role_id = @r;", ("@a", gone.Leaders), ("@r", gone.Team)) == 0,
                "leaving: whoever leaves a part keeps no envelope of it");

            /* Somebody agreed to show their name to the others in the group: not to everybody. */
            await ExecAsync("""
                INSERT INTO app.group_person (registration_id, area_id, access_id, version, asked_version, agreed_version, created_at) VALUES (@r, @g, NEWID(), 1, 1, 1, @now);
                """, ("@r", Guid.NewGuid()), ("@g", young.Group), ("@now", now));
            check(Code(await CallAsync(typeof(Area), "SetPublicAsync", [young.Group, new Area.PublicRequest("read", key)], young.Leader)) == "agreed", "agreed: a group in which somebody shows their name does not open to everybody");

            /* Older groups notice nothing. */
            var plain = await AreaAsync("old");
            await MemberAsync(leader.Person, plain, "admin");
            await ProfileAsync(plain, "group", leader.Person);
            check((await CallAsync(typeof(Area), "SetSeatLevelAsync", [plain, new Area.SeatLevelRequest("read")], leader)).Status == 200
                  && (await CallAsync(typeof(Profiles), "ArchiveAsync", [plain, new Profiles.ArchiveRequest(true)], leader)).Status == 200, "old: an ordinary group is set and closed as ever");
            var listed = await CallAsync(typeof(Area), "ListAsync", [], leader);
            using var json = JsonDocument.Parse(listed.Body);
            var rows = json.RootElement.ValueKind == JsonValueKind.Array ? json.RootElement : json.RootElement.GetProperty("areas");
            JsonElement Row(Guid id) => rows.EnumerateArray().First(r => r.EnumerateObject().Any(p => p.Value.ValueKind == JsonValueKind.String && p.Name is "id" or "areaId" && p.Value.GetString() == Ids.ToText(id)));
            check(Row(w.Person).GetProperty("partOf").GetString() == Ids.ToText(w.Group) && Row(w.Person).GetProperty("part").GetString() == "person" && Row(plain).GetProperty("partOf").ValueKind == JsonValueKind.Null,
                "list: a part says whose it is, an ordinary group says nothing");

            /* Closed with its group, and open again with it. */
            await ProfileAsync(w.Group, "group", leader.Person);
            await CallAsync(typeof(Profiles), "ArchiveAsync", [w.Group, new Profiles.ArchiveRequest(true)], leader);
            check(await CountAsync("SELECT COUNT(*) FROM app.module WHERE id = @m AND closed_at IS NOT NULL;", ("@m", w.Form)) == 1, "closing: with the group its questions close");
            await CallAsync(typeof(Profiles), "ArchiveAsync", [w.Group, new Profiles.ArchiveRequest(false)], leader);
            check(await CountAsync("SELECT COUNT(*) FROM app.module WHERE id = @m AND closed_at IS NULL;", ("@m", w.Form)) == 1, "closing: and open again with it");
        }

        /* -- The end -------------------------------------------------------------------------------------------------------- */

        /// <summary>
        /// THE STEP IS TAKEN BACK (`Sql/down/0170…`), in a transaction that never ends: one reason to stop, in whichever block, leaves all of it as
        /// it was; without one, everything of the step is gone and it can run once more.
        /// </summary>
        private async Task TakenBackAsync()
        {
            var folder = AppContext.BaseDirectory;
            while (!File.Exists(Path.Combine(folder, "Api", "Sql", "0170_rules_agreements_entry.sql")))
                folder = Path.GetDirectoryName(folder) ?? throw new InvalidOperationException("Run the checks inside the repository.");
            string[] Batches(string path) => System.Text.RegularExpressions.Regex.Split(File.ReadAllText(Path.Combine(folder, "Api", "Sql", path)), @"(?m)^GO\s*$").Where(b => b.Trim().Length > 0).ToArray();

            await using var c = await OpenAsync();
            await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
            async Task<string> RunAsync(string sql)
            {
                await using var cmd = new SqlCommand(sql, c, tx) { CommandTimeout = 120 };
                cmd.Parameters.AddWithValue("@now", now);
                try { await cmd.ExecuteNonQueryAsync(); return ""; } catch (SqlException e) { return e.Message; }
            }
            async Task<string> ScriptAsync(string path)
            {
                var said = "";
                foreach (var batch in Batches(path))
                {
                    await using var cmd = new SqlCommand(batch, c, tx) { CommandTimeout = 120 };
                    try { await cmd.ExecuteNonQueryAsync(); } catch (SqlException e) { said += e.Message; }
                }
                return said;
            }
            /* Everything the step made: tables, their columns and indexes, the two lists of words, the column at the links. */
            async Task<string> StateAsync()
            {
                await using var cmd = new SqlCommand("""
                    SELECT t.name + N'.' + x.name FROM sys.tables t JOIN sys.columns x ON x.object_id = t.object_id
                     WHERE t.name IN (N'contact_rule', N'pair_area', N'agreement', N'group_entry', N'group_part', N'group_entry_version', N'group_person', N'group_agreement', N'group_cleared', N'page_file_place')
                        OR (t.name = N'invitation' AND x.name = N'asks_at')
                    UNION ALL SELECT name FROM sys.indexes WHERE name = N'ix_registration_role'
                    UNION ALL SELECT name FROM sys.check_constraints WHERE (name = N'ck_report_kind' AND definition LIKE N'%person%') OR (name = N'ck_report_reason' AND definition LIKE N'%danger%')
                    ORDER BY 1;
                    """, c, tx);
                var all = new List<string>();
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync()) all.Add(reader.GetString(0));
                return string.Join(" ", all);
            }

            const string Down = "down/0170_rules_agreements_entry_down.sql";
            var full = await StateAsync();
            check(full.Contains("page_file_place.") && full.Contains("ck_report_reason") && full.Contains("invitation.asks_at"), "taken back: the step is there");
            await RunAsync("DELETE FROM app.contact_rule; DELETE FROM app.group_entry; DELETE FROM app.group_part; DELETE FROM app.report WHERE item_kind IN (N'person', N'seat') OR reason = N'danger';");
            /* Whole groups that another check left inside another group stop it as well. */
            await RunAsync("UPDATE app.group_person SET ended_at = @now WHERE group_id IS NOT NULL AND ended_at IS NULL;");
            foreach (var (what, make, undo) in new[]
                     {
                         ("a rule between two people", "INSERT INTO app.contact_rule (id, account_id, against_account_id, created_at) SELECT TOP 1 NEWID(), id, NEWID(), @now FROM app.account;", "DELETE FROM app.contact_rule;"),
                         ("a group that is described", "INSERT INTO app.group_entry (area_id, created_at, created_by_role_id) VALUES (NEWID(), @now, NEWID());", "DELETE FROM app.group_entry;"),
                         ("a protected part", "INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES (NEWID(), NEWID(), N'person', @now);", "DELETE FROM app.group_part;")
                     })
            {
                check(await RunAsync(make) is "", $"taken back: {what} is there");
                var said = await ScriptAsync(Down);
                check(said.Contains("0170 down: 1 ") && await StateAsync() == full, $"taken back: {what} stops all of it, and nothing is changed ({said})");
                check(await RunAsync(undo) is "", $"taken back: without {what}");
            }
            check(await ScriptAsync(Down) is "" && await StateAsync() is "", "taken back: with nothing to lose, everything of the step goes");
            check(await ScriptAsync(Down) is "" && await StateAsync() is "", "taken back: a second time changes nothing");
            check(await ScriptAsync("0170_rules_agreements_entry.sql") is "" && await StateAsync() == full, "taken back: and the step can run once more");
            await tx.RollbackAsync();
        }

        private const string Rows = """
            SELECT (SELECT COUNT(*) FROM app.area WHERE id IN (@g, @p, @l)) + (SELECT COUNT(*) FROM app.group_entry WHERE area_id = @g)
                 + (SELECT COUNT(*) FROM app.group_part WHERE group_id = @g) + (SELECT COUNT(*) FROM app.group_entry_version WHERE area_id = @g)
                 + (SELECT COUNT(*) FROM app.group_person WHERE area_id = @g) + (SELECT COUNT(*) FROM app.group_agreement WHERE registration_id = @r)
                 + (SELECT COUNT(*) FROM app.group_cleared WHERE registration_id = @r);
            """;

        private async Task<(World World, Guid Registration)> LivedInAsync(string name)
        {
            var w = await WorldAsync(name);
            var made = await PublishAsync(w);
            check(made.Status == 200, $"end: {name} is described ({made.Status} {made.Body})");
            var (seat, registration, person) = (await SeatAsync(w.Person), Guid.NewGuid(), await RoleAsync("person"));
            await ExecAsync("""
                INSERT INTO app.registration (id, part_id, access_id, submitted_at) VALUES (@r, @m, @s, @now);
                INSERT INTO app.group_person (registration_id, area_id, access_id, role_id, version, asked_version, agreed_version, name_sealed, shown_epoch, created_at) VALUES (@r, @g, @s, @p, 1, 1, 1, @b, 1, @now);
                INSERT INTO app.group_agreement (id, registration_id, version, agreed, at) VALUES (NEWID(), @r, 1, 1, @now);
                INSERT INTO app.group_cleared (registration_id, field_id, cleared_at) VALUES (@r, @f, @now);
                """, ("@r", registration), ("@m", w.Form), ("@s", seat), ("@g", w.Group), ("@p", person), ("@b", Blob), ("@f", w.Food), ("@now", now));
            return (w, registration);
        }

        private Task<int> LeftAsync((World World, Guid Registration) x) =>
            CountAsync(Rows, ("@g", x.World.Group), ("@p", x.World.Person), ("@l", x.World.Leaders), ("@r", x.Registration));

        private async Task EndingAsync()
        {
            var one = await LivedInAsync("ending");
            var w = one.World;
            List<Guid> mine = [w.Leader.Root, w.Leader.Person, w.Admins, w.Team, w.Member];
            check(await LeftAsync(one) == 10, "end: all rows are there first");
            await using (var c = await OpenAsync())
            {
                var part = await AreaDeletion.PreviewOfAsync(c, mine, w.Person, default);
                check(part is { Blocked: true } && part.Blockers.Any(b => b.Code == "part"), "end: a protected part is not deleted alone");
                check((await AreaDeletion.DeleteOfAsync(c, mine, w.Person, $"zz-entry {stamp} ending · personal data", false, default)).Code == "blocked" && await LeftAsync(one) == 10, "end: … whatever is sent");
            }
            await using (var c = await OpenAsync())
            {
                var plan = await AreaDeletion.PreviewOfAsync(c, mine, w.Group, default);
                check(plan is not null && plan.Blockers.All(b => b.Code is not ("children" or "othersInside")) && plan.Counts["instances"] == 0,
                    $"end: a group is not held back by its own parts ({string.Join(", ", plan?.Blockers.Select(b => b.Code) ?? [])})");
                var outcome = await AreaDeletion.DeleteOfAsync(c, mine, w.Group, $"zz-entry {stamp} ending", false, default, letGoLinks: true);
                check(outcome.Code is null, $"end: a group is deleted ({outcome.Code})");
            }
            check(await LeftAsync(one) == 0, "end: and its parts, description, agreements and people with it");

            /* The only one who led it goes: a group and its parts are one thing. */
            var two = await LivedInAsync("account");
            await using (var c = await OpenAsync()) await AccountDeletion.PurgeAsync(c, two.World.Leader.Account, new AreaPurge.Leftovers(), default);
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@g, @p, @l);", ("@g", two.World.Group), ("@p", two.World.Person), ("@l", two.World.Leaders)) == 3,
                "end: people entered it — the whole group stays, with all its parts");
            var empty = await WorldAsync("empty");
            await PublishAsync(empty);
            await using (var c = await OpenAsync()) await AccountDeletion.PurgeAsync(c, empty.Leader.Account, new AreaPurge.Leftovers(), default);
            check(await LeftAsync((empty, Guid.NewGuid())) == 0, "end: nobody but the account that goes — the group goes, and its description");

            /* Somebody who entered deletes their account: what the group shows of them goes, what they answered stays with the group. */
            var three = await LivedInAsync("person");
            var member = await AccountAsync("goes");
            await ExecAsync("UPDATE app.group_person SET role_id = @p WHERE registration_id = @r;", ("@p", member.Person), ("@r", three.Registration));
            await using (var c = await OpenAsync()) await AccountDeletion.PurgeAsync(c, member.Account, new AreaPurge.Leftovers(), default);
            check(await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @r AND role_id IS NULL AND name_sealed IS NULL AND shown_sealed IS NULL;", ("@r", three.Registration)) == 1,
                "end: of somebody who deletes their account the group shows no name any more");
        }
    }
}
