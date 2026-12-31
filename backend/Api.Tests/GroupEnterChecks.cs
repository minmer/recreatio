using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Routing;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 2026-12-31 (0170) — ENTERING A DESCRIBED GROUP (Entry.Enter.cs, Entry.People.cs) and nobody gets in past it (EntryGate.cs), through the real
/// endpoints of a service of its own.
/// <list type="number">
/// <item>every door that gives access, once at a group without a description (it opens) and once at a described one (it does not, and
///   nothing is written); doors in two moves; pairs of moves at the same moment;</item>
/// <item>the matrix: five kinds of groups, everybody who is not in, every reading address of the service with every id of the group — the
///   answer is the one for an id that does not exist; and what whoever is in still does not read;</item>
/// <item>every way of entering, and everything that stops it, each time with nothing half written;</item>
/// <item>the name before and after agreeing, leaving, being taken out;</item>
/// <item>nobody gives a higher right than their own; a class goes on as before.</item>
/// </list>
/// On a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-enter</c>.
/// </summary>
internal static partial class GroupEnterChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        foreach (var (own, cap, may) in new[]
        {
            ("read", "read", false), ("certify", "read", true), ("certify", "write", false), ("certify", "admin", false), ("certify", "certify", true),
            ("certify write", "write", true), ("certify write", "admin", false), ("write", "write", false), ("admin", "read", true), ("admin", "admin", true), ("admin", "certify", true)
        })
            check(Area.MayRenew(own.Split(' ').ToHashSet(), cap) == may, $"renewing: whoever has {own} carries {cap} on: {may}");

        var connection = Phase0Db.Connection("GroupEnterChecks");
        if (connection is null) { Console.WriteLine($"GroupEnterChecks: {count} checks passed (without database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), "recreatio-enter-" + Guid.NewGuid().ToString("N")[..8]);
        var live = Entry.Live;
        Entry.Live = true;
        try
        {
            await using var scenario = new Scenario(connection, folder, check);
            await scenario.RunAsync();
        }
        finally
        {
            Entry.Live = live;
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
        }
        Console.WriteLine($"GroupEnterChecks: {count} checks passed (with database).");
    }

    private sealed record Key(Guid Id, RSA Rsa);
    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, Key Second, string Secret);
    private sealed record Link(Guid Id, Key Role, byte[] Proof) { public string Header => Base64Url.Encode(Proof); }
    private sealed record Reply(int Status, string Body)
    {
        public JsonElement Json => JsonDocument.Parse(Body.Length == 0 ? "{}" : Body).RootElement;
        public string? Code => Body.StartsWith('{') && Json.TryGetProperty("code", out var c) ? c.GetString() : null;
        public override string ToString() => $"{Status} {Body[..Math.Min(Body.Length, 160)]}";
    }

    /// <summary>What kind of group: what whoever enters gets, whether there is a second role to enter as, whether one may ask at the bare address.</summary>
    private sealed record Kind(string Name, string Gets = "read", bool Parents = false, string Asking = "no");

    private static readonly Kind[] Kinds =
        [new("weekly"), new("candidates", Parents: true), new("trip", Asking: "ask"), new("parish", Gets: "write"), new("retreat", Asking: "ask")];

    private sealed record World(Kind Kind, Guid Group, Guid Person, Guid Leaders, Key Admins, Key Animators, Key Member, Key Parent, Guid Form, Guid Name, Guid Birth, Guid Food,
        Guid Chat, Guid Calendar, Actor Leader, Actor Animator, bool Described);

    /// <summary>What a browser that enters has made: its place, and what it sends.</summary>
    private sealed record Coming(string Token, Guid Seat, object Body);

    private sealed partial class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly RSA[] keys = [.. Enumerable.Range(0, 4).Select(_ => RSA.Create(2048))];
        private int nextKey, people;
        private WebApplication app = null!;
        private HttpClient http = null!;

        /* -- Ground ------------------------------------------------------------------------------------------------ */

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Chat:AttachmentDirectory"] = folder, ["Cogita:FileDirectory"] = folder, [Changes.Switch] = "false", ["Operator:RoleId"] = Guid.NewGuid().ToString()
            });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton<Db>();
            builder.Services.AddSingleton<Push>();
            builder.Services.AddSingleton<ChatDelivery>();
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Roles.Map(app); Workspace.Map(app); Area.Map(app); Entry.Map(app); Groups.Map(app); Calendar.Map(app); Agenda.Map(app); Tasks.Map(app); Controllers.Map(app);
            Profiles.Map(app); Seat.Map(app); Form.Map(app); Chat.Map(app); Audience.Map(app); Library.Map(app); Cogita.Map(app); Reports.Map(app); Notify.Map(app); Where.Map(app);
            Intake.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()), Timeout = TimeSpan.FromSeconds(120) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
            foreach (var key in keys) key.Dispose();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, object? body = null, string? link = null, object? act = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = body is null ? null : JsonContent.Create(body) };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (link is not null) request.Headers.Add(Callers.Header, link);
            if (act is not null) request.Headers.Add(Roles.ActHeader, B(JsonSerializer.SerializeToUtf8Bytes(act)));
            using var response = await http.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who, string? link = null) => SendAsync(HttpMethod.Get, path, who, link: link);
        private Task<Reply> PostAsync(string path, Actor? who, object body, string? link = null) => SendAsync(HttpMethod.Post, path, who, body, link);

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
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }

        private static string T(Guid id) => Ids.ToText(id);
        private static string B(byte[] bytes) => Base64Url.Encode(bytes);
        private static string Sealed(int size = 64) => B(RandomNumberGenerator.GetBytes(size));

        private async Task<Key> RoleAsync(string kind = "role")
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

        private async Task<Actor> ActorAsync(string name)
        {
            var (root, person, second) = (await RoleAsync("account"), await RoleAsync("person"), await RoleAsync("person"));
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 3, @now));
                """, ("@id", account), ("@login", $"zz-enter-{name}-{++people}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id), ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            await HoldsAsync(root.Id, second.Id);
            return new Actor(name, account, root, person, second, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? parent, params (Guid Role, string Capability)[] members)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id) VALUES (@id, @name, 1, @now, @parent);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-enter {stamp} {name}"), ("@now", now), ("@parent", (object?)parent ?? DBNull.Value));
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

        private async Task<Guid> QuestionAsync(Guid form, Guid area, string kind, int position, bool required, string identity)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id, is_required, identity_role)
                VALUES (@id, @form, @kind, @pos, @b, 1, @now, @area, @req, @who);
                """, ("@id", id), ("@form", form), ("@kind", kind), ("@pos", position), ("@b", Blob), ("@now", now), ("@area", area), ("@req", required), ("@who", identity));
            return id;
        }

        /// <summary>
        /// A group with its protected parts, a leader, an animator (reads, lets people in), the role one enters as, a conversation, a calendar — and,
        /// if <paramref name="described"/>, its published description.
        /// </summary>
        private async Task<World> WorldAsync(Kind kind, bool described = true)
        {
            var (leader, animator) = (await ActorAsync("leader"), await ActorAsync("animator"));
            var g = await AreaAsync(kind.Name, null);
            Guid person = await AreaAsync(kind.Name + " person", g), leaders = await AreaAsync(kind.Name + " leaders", g);
            Key admins = await RoleAsync(), animators = await RoleAsync(), member = await RoleAsync(), parent = await RoleAsync();
            foreach (var role in new[] { admins, animators, member, parent }) await HoldsAsync(leader.Person.Id, role.Id);
            await HoldsAsync(animator.Person.Id, animators.Id);
            foreach (var area in new[] { g, person, leaders })
            {
                await MemberAsync(leader.Person.Id, area, "admin");
                await MemberAsync(admins.Id, area, "admin");
            }
            await MemberAsync(animators.Id, g, "read");
            await MemberAsync(animators.Id, g, "certify");
            await MemberAsync(member.Id, g, kind.Gets);
            if (kind.Parents) await MemberAsync(parent.Id, g, "read");
            var form = Guid.NewGuid();
            var (chat, calendar) = (Guid.NewGuid(), Guid.NewGuid());
            await ExecAsync("""
                INSERT INTO app.group_part (area_id, group_id, part, created_at) VALUES (@p, @g, N'person', @now), (@l, @g, N'leaders', @now);
                INSERT INTO app.intake (area_id, public_key, private_key_sealed, sealed_for_role_id, created_at) VALUES (@p, @b, @b, @by, @now), (@l, @b, @b, @by, @now);
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @p);
                INSERT INTO app.group_entry (area_id, form_id, asking, created_at, created_by_role_id) VALUES (@g, @m, @asking, @now, @by);
                INSERT INTO app.chat (id, area_id, kind, created_by_role_id, created_at, posting_policy) VALUES (@chat, @g, N'area', @by, @now, N'members');
                INSERT INTO app.calendar (id, area_id, title, time_zone, is_default, created_at) VALUES (@cal, @g, N'zz', N'Europe/Warsaw', 1, @now);
                """, ("@p", person), ("@l", leaders), ("@g", g), ("@b", Blob), ("@by", leader.Person.Id), ("@now", now), ("@m", form), ("@asking", kind.Asking), ("@chat", chat), ("@cal", calendar));
            var name = await QuestionAsync(form, leaders, "line", 0, true, "given_name");
            var birth = await QuestionAsync(form, person, "date", 1, true, "none");
            var food = await QuestionAsync(form, leaders, "text", 2, false, "none");
            await ControllerAsync(g);
            var w = new World(kind, g, person, leaders, admins, animators, member, parent, form, name, birth, food, chat, calendar, leader, animator, described);
            if (described) await PublishAsync(w);
            return w;
        }

        private async Task<int> PublishAsync(World w, string purpose = "so that we can call", Guid[]? shown = null)
        {
            await using var c = await OpenAsync();
            var from = (await Entry.StateAsync(c, w.Group, default))!.Version;
            var readers = new[] { w.Admins.Id, w.Leader.Person.Id }.Select(T);
            object Ask(Guid id, string label, Guid kept, bool required) => new { id = T(id), label, purpose, required, kept = T(kept), shown = (shown ?? [w.Name]).Contains(id) };
            var doc = JsonSerializer.SerializeToElement(new
            {
                v = 1, who = "persons", roles = new[] { w.Member.Id }.Concat(w.Kind.Parents ? [w.Parent.Id] : []).Select(T),
                parts = new[] { new { areaId = T(w.Person), part = "person", key = "person", readers }, new { areaId = T(w.Leaders), part = "leaders", key = "leaders", readers } },
                entries = new[] { Ask(w.Name, "First name and surname", w.Leaders, true), Ask(w.Birth, "Birthday", w.Person, true), Ask(w.Food, "Food", w.Leaders, false) }
            });
            var done = await Entry.PublishOfAsync(c, w.Leader.Account, w.Group, new Entry.PublishRequest(from, doc), default);
            if (done.Error is not null) throw new InvalidOperationException($"setup: publishing: {done.Error}");
            return done.Version;
        }

        /// <summary>A link: its own role holds what it gives, and the leader's person holds the link. Made past the service, so it can be an old one.</summary>
        private async Task<Link> LinkAsync(World w, Key to, bool asks, int max = 100, int days = 30)
        {
            var role = await RoleAsync();
            await HoldsAsync(role.Id, to.Id);
            await HoldsAsync(w.Leader.Person.Id, role.Id);
            var link = new Link(Guid.NewGuid(), role, RandomNumberGenerator.GetBytes(32));
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, max_uses, used_count, created_by_role_id, created_at, expires_at, edge_kind, capability, purpose, asks_at)
                VALUES (@id, @l, @tok, @b, @max, 0, @by, @now, DATEADD(day, @days, @now), N'holds', N'read', N'area-link', @asks);
                """, ("@id", link.Id), ("@l", role.Id), ("@tok", SHA256.HashData(link.Proof)), ("@b", Blob), ("@by", w.Leader.Person.Id), ("@now", now), ("@max", max), ("@days", days),
                ("@asks", asks ? now : DBNull.Value));
            return link;
        }

        /* -- What a browser sends ---------------------------------------------------------------------------------- */

        private static (long At, DateTimeOffset Moment) Second()
        {
            var at = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            return (at, DateTimeOffset.FromUnixTimeSeconds(at));
        }

        private static object Edge(Key from, Guid to, RSA? signer = null)
        {
            var (at, moment) = Second();
            var edge = new RoleEdgeRecord { Id = Guid.NewGuid(), FromRoleId = from.Id, ToRoleId = to, EdgeKind = "holds", SignerRoleId = from.Id, CreatedUtc = moment };
            return new { id = T(edge.Id), createdAt = at, signature = B(edge.Sign(signer ?? from.Rsa)) };
        }

        private static object Act(Actor who, Key signer, string act, Guid role, string subject)
        {
            var (at, _) = Second();
            var record = new RoleActRecord { Act = act, RoleId = role, Subject = subject, At = at, SignerRoleId = signer.Id, ByRoleId = who.Root.Id };
            return new
            {
                act, roleId = T(role), subject, at, signerRoleId = T(signer.Id), signature = B(record.Sign(signer.Rsa)), byRoleId = T(who.Root.Id), bySignature = B(record.Sign(who.Root.Rsa))
            };
        }

        private static object Grant(Guid area, Key issuer, Guid subject, string word, bool key = true)
        {
            var (at, moment) = Second();
            Capabilities.TryParse(word, out var capability);
            var made = new CertificateRecord
            {
                Id = Guid.NewGuid(), SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability,
                IssuedByRoleId = issuer.Id, IssuedUtc = moment, ExpiresUtc = moment.AddDays(300)
            };
            var certificate = new { id = T(made.Id), capability = word, issuedAt = at, expiresAt = made.ExpiresUtc.ToUnixTimeSeconds(), signature = B(made.Sign(issuer.Rsa)) };
            return key ? new { roleId = T(subject), epoch = 1, wrappedKey = Sealed(384), issuerRoleId = T(issuer.Id), certificate } : new { roleId = T(subject), issuerRoleId = T(issuer.Id), certificate };
        }

        private Task<Reply> GrantAsync(World w, Guid subject, string word = "read", Actor? by = null, Key? issuer = null) =>
            PostAsync($"/workspace/area/{w.Group}/grant", by ?? w.Leader, Grant(w.Group, issuer ?? (by ?? w.Leader).Person, subject, word));

        private Task<Reply> RedeemAsync(Actor who, Link link, Key? person = null) => PostAsync("/workspace/invite/redeem", who, new
        {
            proof = B(link.Proof), holderRoleId = T((person ?? who.Person).Id), grantSealedBlob = Sealed(200), edge = Edge(person ?? who.Person, link.Role.Id)
        });

        private Task<Reply> AddHolderAsync(Actor who, Key holder, Key role)
        {
            var edge = Edge(holder, role.Id);
            var id = Guid.Parse(JsonSerializer.SerializeToElement(edge).GetProperty("id").GetString()!);
            return PostAsync($"/workspace/roles/{role.Id}/holders", who, new
            {
                holderRoleId = T(holder.Id), grantSealedBlob = Sealed(200), edge, edgeKind = "holds", act = Act(who, role, "add-holder", role.Id, Roles.ActSubject.Add(holder.Id, "holds", id))
            });
        }

        private Task<Reply> IntroduceAsync(World w, Link link, Actor? signedIn = null)
        {
            var token = B(RandomNumberGenerator.GetBytes(32));
            return PostAsync("/links/person", signedIn, new
            {
                proof = B(link.Proof), areaId = T(w.Group), epoch = 1, seatId = T(Guid.NewGuid()), tokenSha256 = B(Token.HashSecret(token)), seatKeySealed = Sealed(), seatKeyForArea = Sealed(),
                roleKeySealed = Sealed(), nameSealed = Sealed(), nameEpoch = 1, ownNameSealed = Sealed()
            });
        }

        private async Task<(int Version, string Stamp)> LookAsync(World w, Actor? who = null, Link? link = null)
        {
            var seen = await GetAsync($"/area/{w.Group}/entry", who, link?.Header);
            if (seen.Status != 200) throw new InvalidOperationException($"setup: the overview: {seen}");
            return (seen.Json.GetProperty("version").GetInt32(), seen.Json.GetProperty("stamp").GetString()!);
        }

        /// <summary>Everything a browser puts together when somebody enters; the arguments leave something out or spoil it.</summary>
        private async Task<Coming> ComingAsync(World w, Actor? who = null, Link? link = null, Key? person = null, bool agreed = true, Guid[]? without = null, int? version = null,
            string? stamped = null, RSA? edgeSigner = null, object? office = null, Guid? extra = null, bool noKey = false)
        {
            var look = version is { } v && stamped is not null ? (v, stamped) : await LookAsync(w, who ?? (office is null ? null : w.Leader), link);
            var token = B(RandomNumberGenerator.GetBytes(32));
            var seat = Guid.NewGuid();
            var me = who is null ? null : person ?? who.Person;
            var answers = new List<Guid> { w.Name, w.Birth, w.Food }.Where(f => without?.Contains(f) != true).ToList();
            if (extra is { } more) answers.Add(more);
            return new Coming(token, seat, new
            {
                version = version ?? look.Item1, stamp = stamped ?? look.Item2, agreed,
                values = answers.Select(f => new { fieldId = T(f), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() }),
                seat = new { seatId = T(seat), tokenSha256 = B(Token.HashSecret(token)), seatKeySealed = Sealed(), seatKeyForIntake = Sealed(384), ownNameSealed = Sealed() },
                holder = me is null ? null : new { roleId = T(me.Id), seatKeySealed = Sealed() },
                link = link is null ? null : new
                {
                    proof = B(link.Proof), roleKeySealed = me is null && !noKey ? Sealed() : null, edge = me is null ? null : Edge(me, link.Role.Id, edgeSigner), grantSealedBlob = me is null ? null : Sealed(200)
                },
                office
            });
        }

        private async Task<Reply> EnterAsync(World w, Actor? who = null, Link? link = null, Coming? coming = null) =>
            await PostAsync($"/area/{w.Group}/entry", who, (coming ?? await ComingAsync(w, who, link)).Body);

        /* -- What stands afterwards -------------------------------------------------------------------------------- */

        private async Task<HashSet<(string Kind, Guid Id)>> TakingPartAsync(World w)
        {
            await using var c = await OpenAsync();
            return await EntryGate.TakingPartAsync(c, null, w.Group, null, default);
        }

        private Task<int> RowsAsync() => CountAsync("""
            SELECT (SELECT COUNT(*) FROM app.access) + (SELECT COUNT(*) FROM app.registration) + (SELECT COUNT(*) FROM app.registration_value) + (SELECT COUNT(*) FROM app.group_person)
                 + (SELECT COUNT(*) FROM app.group_agreement) + (SELECT COUNT(*) FROM app.role_edge WHERE revoked_at IS NULL) + (SELECT COUNT(*) FROM app.key_grant WHERE destroyed_at IS NULL)
                 + (SELECT COUNT(*) FROM app.access_role) + (SELECT COUNT(*) FROM app.access_holder) + (SELECT COUNT(*) FROM app.invitation_redemption)
                 + (SELECT COUNT(*) FROM app.certificate WHERE revoked_at IS NULL) + (SELECT COALESCE(SUM(used_count), 0) FROM app.invitation) + (SELECT COUNT(*) FROM app.area_member_name) + (SELECT COUNT(*) FROM app.group_through);
            """);

        private async Task<bool> ReadsAsync(Actor who, Guid area)
        {
            await using var c = await OpenAsync();
            return await Area.MayAsync(c, who.Account, area, Capability.Read, default);
        }

        private Task<int> PlaceReadsAsync(Guid seat, Guid area) =>
            CountAsync("SELECT COUNT(*) FROM app.access_role_area v JOIN app.access s ON s.id = v.access_id AND s.revoked_at IS NULL WHERE v.access_id = @s AND v.area_id = @a;", ("@s", seat), ("@a", area));

        /// <summary>Refused with this code or status, and not one row more or less.</summary>
        private async Task RefusedAsync(string what, Func<Task<Reply>> step, string? code, int status = 409)
        {
            var before = await RowsAsync();
            var reply = await step();
            check(reply.Status == status && (code is null || reply.Code == code) && await RowsAsync() == before, $"{what}: refused, nothing written ({reply})");
        }

        /* -- The course -------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            await using (var c = await OpenAsync())
                if (!await Schema.EntriesAsync(c, default)) { check(true, "entering: before 0170 there is nothing to enter"); return; }
            await StartAsync();
            /* CHECKS_ONLY=groups: only a whole group that enters another one (GroupEnterChecks.Groups.cs); kept: only GroupEnterChecks.Kept.cs. */
            if (Environment.GetEnvironmentVariable("CHECKS_ONLY") == "groups") { await GroupsAsync(); return; }
            if (Environment.GetEnvironmentVariable("CHECKS_ONLY") == "kept") { await KeptAsync(); return; }
            await DoorsAsync();
            await TwoMovesAsync();
            await AtTheSameMomentAsync();
            foreach (var kind in Kinds) await MatrixAsync(kind);
            await EnteringAsync();
            await StoppedAsync();
            await NamesAsync();
            await InsideAsync();
            await KeptAsync();
            await LeavingAsync();
            await RightsAsync();
            await ClassAsync();
            await DraftAsync();
            await LinkWordAsync();
            await GroupsAsync();
        }

        /* -- 1. The doors ------------------------------------------------------------------------------------------ */

        /// <summary>One way of giving somebody access. It returns the answer; it must work where nothing is described, or it proves nothing.</summary>
        private async Task DoorsAsync()
        {
            var doors = new (string Name, Func<World, Task<Func<Task<Reply>>>> Make, string Code)[]
            {
                ("a certificate for a person", async w => { var x = await ActorAsync("x"); return () => GrantAsync(w, x.Person.Id); }, "needsEntry"),
                ("a certificate for a person, by the animator", async w => { var x = await ActorAsync("x"); return () => GrantAsync(w, x.Person.Id, by: w.Animator, issuer: w.Animators); }, "needsEntry"),
                ("a certificate for a role somebody holds", async w =>
                {
                    var (x, role) = (await ActorAsync("x"), await RoleAsync());
                    await HoldsAsync(x.Person.Id, role.Id);
                    return () => GrantAsync(w, role.Id);
                }, "needsEntry"),
                ("a certificate for a role an open link leads to", async w =>
                {
                    var role = await RoleAsync();
                    await LinkAsync(w, role, asks: false);
                    return () => GrantAsync(w, role.Id);
                }, "oldLink"),
                ("a further holder of the members", async w =>
                {
                    var person = w.Leader.Second;
                    return () => AddHolderAsync(w.Leader, person, w.Member);
                }, "needsEntry"),
                ("an older link, put into an account", async w => { var (x, link) = (await ActorAsync("x"), await LinkAsync(w, w.Member, asks: false)); return () => RedeemAsync(x, link); }, "needsEntry"),
                ("introducing oneself through an older link", async w => { var link = await LinkAsync(w, w.Member, asks: false); return () => IntroduceAsync(w, link); }, "needsEntry"),
                ("introducing oneself through an older link, signed in", async w => { var (x, link) = (await ActorAsync("x"), await LinkAsync(w, w.Member, asks: false)); return () => IntroduceAsync(w, link, x); }, "needsEntry"),
                ("a role of a form", async w =>
                {
                    var form = await OtherFormAsync(w);
                    return () => PostAsync($"/workspace/part/{form}/members/role", w.Leader, new { roleIds = new[] { T(w.Member.Id) } });
                }, "needsEntry"),
                ("taking the present submissions along", async w =>
                {
                    var form = await OtherFormAsync(w, w.Member, await PlaceAsync(w.Group));
                    return () => PostAsync($"/workspace/part/{form}/members/enroll", w.Leader, new { });
                }, "needsEntry"),
                ("bringing a submission back", async w =>
                {
                    var seat = await PlaceAsync(w.Group);
                    var form = await OtherFormAsync(w, null, seat);
                    await ExecAsync("INSERT INTO app.access_role (access_id, role_id, module_id, granted_at) VALUES (@s, @r, @m, @now); UPDATE app.registration SET is_hidden = 1 WHERE access_id = @s;",
                        ("@s", seat), ("@r", w.Member.Id), ("@m", form), ("@now", now));
                    var id = await IdAsync("SELECT id FROM app.registration WHERE access_id = @s;", ("@s", seat));
                    return () => PostAsync($"/workspace/registration/{id}/hide", w.Leader, new { hidden = false });
                }, "needsEntry"),
                ("from leading to taking part", async w =>
                {
                    var x = await ActorAsync("x");
                    await MemberAsync(x.Person.Id, w.Group, "admin");
                    return () => PostAsync($"/workspace/area/{w.Group}/level", w.Leader, Grant(w.Group, w.Leader.Person, x.Person.Id, "read", key: false));
                }, "needsEntry")
            };

            var (open, closed) = (await WorldAsync(Kinds[0], described: false), await WorldAsync(Kinds[0]));
            foreach (var (name, make, code) in doors)
            {
                var way = await make(open);
                var free = await way();
                check(free.Status == 200, $"door: {name}: opens a group that describes nothing ({free})");

                way = await make(closed);
                var before = await TakingPartAsync(closed);
                await RefusedAsync($"door: {name}, described", way, code);
                check((await TakingPartAsync(closed)).SetEquals(before), $"door: {name}, described: nobody is in who was not");
            }

            /* The links the service makes from now on ask by themselves, and open nothing before that. */
            foreach (var w in new[] { open, closed })
            {
                var role = await RoleAsync();
                await HoldsAsync(role.Id, w.Member.Id);
                await HoldsAsync(w.Leader.Person.Id, role.Id);
                var made = new Link(Guid.NewGuid(), role, RandomNumberGenerator.GetBytes(32));
                var reply = await PostAsync("/workspace/invites", w.Leader, new
                {
                    invitationId = T(made.Id), roleId = T(role.Id), tokenSha256 = B(SHA256.HashData(made.Proof)), sealedRoleKey = Sealed(), capability = "read",
                    act = Act(w.Leader, role, "make-link", role.Id, Roles.ActSubject.Invite(made.Id))
                });
                check(reply.Status == 200 && reply.Json.GetProperty("asks").GetBoolean(), $"door: a new link into a group with parts leads to the questions, described or not yet ({reply})");
                var x = await ActorAsync("x");
                await RefusedAsync("door: such a link put into an account", () => RedeemAsync(x, made), "needsEntry");
                await RefusedAsync("door: such a link to introduce oneself", () => IntroduceAsync(w, made), null, 404);
                var held = await PostAsync("/links/keys", null, new { proofs = new[] { made.Header } });
                check(held.Status == 200 && held.Json.GetProperty("links").GetArrayLength() == 0, "door: such a link hands out no key");
                check(held.Json.GetProperty("asking").EnumerateArray().Single().GetProperty("areaId").GetString() == T(w.Group), "door: it only says which group it leads to");
                var shown = await GetAsync($"/invite/{B(SHA256.HashData(made.Proof))}", null);
                check(shown.Json.GetProperty("entry").GetProperty("areaId").GetString() == T(w.Group) && shown.Json.GetProperty("entry").GetProperty("described").GetBoolean() == w.Described
                    && shown.Json.GetProperty("entry").GetProperty("first").GetBoolean(), "door: such a link says which group asks, and whether it is ready");
            }

            /* A form whose role was set before: the answers arrive, the role does not. */
            {
                var form = await OtherFormAsync(closed, closed.Member);
                await using var c = await OpenAsync();
                await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
                var seat = await PlaceAsync(closed.Group);
                await Form.JoinMemberRoleAsync(c, tx, form, seat, await Form.GivenRolesAsync(c, tx, form, default), now, default);
                await tx.CommitAsync();
                check(await CountAsync("SELECT COUNT(*) FROM app.access_role WHERE access_id = @s;", ("@s", seat)) == 0, "door: another form that gives the role of a described group gives it no more");
            }
            await RefusedAsync("door: the questions answered as an ordinary form", () => PostAsync($"/form/{closed.Form}/submit", null, new
            {
                values = new[] { new { fieldId = T(closed.Name), @sealed = Sealed(), wrappedKey = Sealed(384) } }, claimSha256 = B(RandomNumberGenerator.GetBytes(32))
            }), "needsEntry");
            await RefusedAsync("door: the questions answered by the office without access", () => PostAsync($"/workspace/part/{closed.Form}/entry", closed.Leader, new
            {
                values = new[] { new { fieldId = T(closed.Name), @sealed = Sealed(), wrappedKey = Sealed(384) } }
            }), "needsEntry");

            /* Whoever leads or helps to lead is not asked. */
            var helper = await ActorAsync("helper");
            var given = await GrantAsync(closed, helper.Person.Id, "write");
            check(given.Status == 200, $"door: whoever shall help to lead is let in as before ({given})");
            var (chief, admins) = (await ActorAsync("chief"), await LinkAsync(closed, closed.Admins, asks: false));
            var led = await RedeemAsync(chief, admins);
            check(led.Status == 200, $"door: a link that leads opens as before ({led})");

            /* An older link goes on reading for whoever has it in the browser, until somebody decides otherwise. */
            var old = await LinkAsync(closed, closed.Member, asks: false);
            check((await PostAsync("/links/keys", null, new { proofs = new[] { old.Header } })).Json.GetProperty("links").GetArrayLength() == 1, "older link: opens what it opened");
            var list = await GetAsync("/workspace/invites", closed.Leader);
            bool? Asks(Link l) => list.Json.GetProperty("invites").EnumerateArray().Single(i => i.GetProperty("invitationId").GetString() == T(l.Id)).GetProperty("asks") is { ValueKind: not JsonValueKind.Null } a ? a.GetBoolean() : null;
            check(Asks(old) == false && Asks(admins) is null, "older link: the leader sees that it does not ask; one that leads has nothing to ask");
            check((await PostAsync($"/workspace/invite/{old.Id}/asks", helper, new { })).Status == 404, "older link: not everybody decides about it");
            var asked = await PostAsync($"/workspace/invite/{old.Id}/asks", closed.Leader, new { });
            check(asked.Status == 200 && (await PostAsync("/links/keys", null, new { proofs = new[] { old.Header } })).Json.GetProperty("links").GetArrayLength() == 0, $"older link: made to ask, it opens nothing any more ({asked})");
            var enter = await EnterAsync(closed, null, old);
            check(enter.Status == 200, $"older link: made to ask, one enters with it ({enter})");
        }

        private async Task<Guid> IdAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (Guid)(await cmd.ExecuteScalarAsync())!;
        }

        private async Task<Guid> PlaceAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (@id, @area, @tok, @b, 1, @now, @b);",
                ("@id", id), ("@area", area), ("@tok", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));
            return id;
        }

        /// <summary>An ordinary form of the group, not the one of its entry.</summary>
        private async Task<Guid> OtherFormAsync(World w, Key? role = null, Guid? seat = null)
        {
            var form = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id, member_role_id) VALUES (@m, N'form', @now, @g, @r);",
                ("@m", form), ("@g", w.Group), ("@now", now), ("@r", (object?)role?.Id ?? DBNull.Value));
            await QuestionAsync(form, w.Group, "line", 0, false, "none");
            if (role is not null) await ExecAsync("INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @r, 0, @now);", ("@m", form), ("@r", role.Id), ("@now", now));
            if (seat is { } s) await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, access_id) VALUES (NEWID(), @m, @now, @s);", ("@m", form), ("@now", now), ("@s", s));
            return form;
        }

        /// <summary>The way in two moves: neither of them alone lets anybody in, whichever comes last is refused.</summary>
        private async Task TwoMovesAsync()
        {
            var w = await WorldAsync(Kinds[0]);
            var x = await ActorAsync("x");
            var between = await RoleAsync();
            await HoldsAsync(w.Leader.Person.Id, between.Id);
            var link = await LinkAsync(w, between, asks: false);
            check((await RedeemAsync(x, link)).Status == 200, "two moves: a role that leads nowhere yet is given freely");
            await RefusedAsync("two moves: then the group for that role", () => GrantAsync(w, between.Id), "needsEntry");
            await RefusedAsync("two moves: then the members for that role", () => AddHolderAsync(w.Leader, between, w.Member), "needsEntry");

            var other = await RoleAsync();
            await HoldsAsync(w.Leader.Person.Id, other.Id);
            check((await GrantAsync(w, other.Id)).Status == 200, "two moves: the group for a role nobody else holds");
            var second = await LinkAsync(w, other, asks: false);
            await RefusedAsync("two moves: then a person into that role", () => RedeemAsync(x, second), "needsEntry");
            /* Somebody who is in with an entry gets a second way without being asked again. */
            var asking = await LinkAsync(w, w.Member, asks: true);
            check((await EnterAsync(w, x, asking)).Status == 200 && (await RedeemAsync(x, second)).Status == 200, "two moves: whoever entered is asked nothing for a further role of the same group");
        }

        /// <summary>Two halves of one way at the same moment, many times: never are both through.</summary>
        private async Task AtTheSameMomentAsync()
        {
            var w = await WorldAsync(Kinds[0]);
            var (both, neither) = (0, 0);
            for (var i = 0; i < 12; i++)
            {
                var (x, between) = (await ActorAsync("race"), await RoleAsync());
                await HoldsAsync(w.Leader.Person.Id, between.Id);
                var link = await LinkAsync(w, between, asks: false);
                var replies = await Task.WhenAll(RedeemAsync(x, link), i % 2 == 0 ? GrantAsync(w, between.Id) : AddHolderAsync(w.Leader, between, w.Member));
                var through = replies.Count(r => r.Status == 200);
                if (through == 2) both++;
                if (through == 0) neither++;
                if (await ReadsAsync(x, w.Group)) both++;
            }
            check(both == 0 && neither == 0, $"at the same moment: of two halves of a way exactly one goes through ({both} times both, {neither} times none)");

            /* Publishing and coming in at the same moment: in before it, or asked. */
            var late = 0;
            for (var i = 0; i < 8; i++)
            {
                var v = await WorldAsync(Kinds[0], described: false);
                var (x, link) = (await ActorAsync("race"), await LinkAsync(v, v.Member, asks: false));
                var redeem = RedeemAsync(x, link);
                await Task.WhenAll(PublishAsync(v), redeem);
                var got = (await redeem).Status;
                if (got is not (200 or 409) || (got == 200) != await ReadsAsync(x, v.Group)) late++;
                var y = await ActorAsync("after");
                if ((await RedeemAsync(y, link)).Code != "needsEntry") late++;
            }
            check(late == 0, $"at the same moment: publishing and coming in ({late} odd)");

            /* A link for one person, used by two at once; one person entering twice at once. */
            var odd = 0;
            for (var i = 0; i < 6; i++)
            {
                var (a, b, once) = (await ActorAsync("a"), await ActorAsync("b"), await LinkAsync(w, w.Member, asks: true, max: 1));
                Coming first = await ComingAsync(w, a, once), second = i % 2 == 0 ? await ComingAsync(w, b, once) : await ComingAsync(w, null, once);
                var replies = await Task.WhenAll(EnterAsync(w, a, once, first), EnterAsync(w, i % 2 == 0 ? b : null, once, second));
                if (replies.Count(r => r.Status == 200) != 1 || replies.Count(r => r.Status == 410) != 1) odd++;

                var (c, many) = (await ActorAsync("c"), await LinkAsync(w, w.Member, asks: true));
                Coming one = await ComingAsync(w, c, many), two = await ComingAsync(w, c, many);
                replies = await Task.WhenAll(EnterAsync(w, c, many, one), EnterAsync(w, c, many, two));
                if (replies.Count(r => r.Status == 200) != 1 || await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE role_id = @r AND ended_at IS NULL;", ("@r", c.Person.Id)) != 1) odd++;
            }
            check(odd == 0, $"at the same moment: a link for one lets one in, one person has one entry ({odd} odd)");
        }

        /* -- 2. The matrix ----------------------------------------------------------------------------------------- */

        private int cells;

        /// <summary>Every GET address of the service with one id in it.</summary>
        private List<string> Addresses() => app.Services.GetServices<EndpointDataSource>().Concat(((IEndpointRouteBuilder)app).DataSources).SelectMany(d => d.Endpoints).OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods.Contains("GET") == true && e.RoutePattern.Parameters.Count == 1
                && e.RoutePattern.RawText!.Contains(":guid}"))
            .Select(e => Regex.Replace(e.RoutePattern.RawText!, "\\{[^}]*\\}", "{0}")).Distinct().OrderBy(r => r).ToList();

        /// <summary>
        /// Everybody who is not in, every reading address, every id of the group and its parts: the answer is the one for an id that belongs to
        /// nothing. Said out loud is only what is meant to be: the overview (asked for itself), who answers for the data, and whether one may ask.
        /// </summary>
        private async Task MatrixAsync(Kind kind)
        {
            var w = await WorldAsync(kind);
            var addresses = Addresses();
            check(addresses.Count > 40, $"matrix: the reading addresses are found ({addresses.Count})");
            var (outsider, asks, asks2) = (await ActorAsync("outsider"), await LinkAsync(w, w.Member, asks: true), await LinkAsync(w, w.Member, asks: true));
            var elsewhere = await WorldAsync(Kinds[0]);
            var stranger = await ComingAsync(elsewhere, null, await LinkAsync(elsewhere, elsewhere.Member, asks: true));
            check((await PostAsync($"/area/{elsewhere.Group}/entry", null, stranger.Body)).Status == 200, "matrix: somebody is in another group");

            /* Who is in: an account and a place, and as a parent where there is such a role. */
            var member = await ActorAsync("member");
            var entered = await EnterAsync(w, member, asks);
            var coming = await ComingAsync(w, null, asks);
            var place = await EnterAsync(w, null, asks, coming);
            check(entered.Status == 200 && place.Status == 200, $"matrix {kind.Name}: an account and a place enter ({entered}, {place})");
            var inside = new List<(string, Actor?, string?, bool)> { ("a participant", member, null, true), ("a participant with a link beside it", member, asks2.Header, true) };
            if (kind.Parents)
            {
                var parent = await ActorAsync("parent");
                check((await EnterAsync(w, parent, await LinkAsync(w, w.Parent, asks: true))).Status == 200, "matrix: a parent enters by their own role");
                inside.Add(("a parent", parent, null, true));
            }
            var mine = Guid.Parse(entered.Json.GetProperty("registrationId").GetString()!);
            var placeOf = Guid.Parse(place.Json.GetProperty("registrationId").GetString()!);

            var things = new (string Name, Guid Id, bool Part)[]
            {
                ("group", w.Group, false), ("personal data", w.Person, true), ("the leaders' part", w.Leaders, true), ("conversation", w.Chat, false), ("calendar", w.Calendar, false),
                ("form", w.Form, true), ("answers of somebody else", placeOf, true), ("place of somebody else", coming.Seat, true), ("role", w.Member.Id, false)
            };
            var outside = new (string Name, Actor? Who, string? Link, bool In)[] { ("nobody", null, null, false), ("a link that asks", null, asks2.Header, false), ("another account", outsider, null, false), ("another account with the link", outsider, asks2.Header, false) };
            var secret = $"zz-secret-{Guid.NewGuid():N}";
            await ExecAsync("""
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, title_public, visibility_area_id, created_at, updated_at)
                VALUES (NEWID(), @cal, @by, DATEADD(day, 1, @now), DATEADD(hour, 26, @now), @s, @g, @now, @now);
                """, ("@by", w.Leader.Person.Id), ("@now", now), ("@s", secret), ("@g", w.Group), ("@cal", w.Calendar));
            check((await GetAsync($"/workspace/calendar/{w.Calendar}/items", member)).Body.Contains(secret), $"matrix {kind.Name}: whoever is in reads the appointments");
            var told = new List<(string Where, string Who, Reply Said)>();
            foreach (var (name, who, link, isIn) in outside.Concat(inside))
            {
                /* For whoever is in, only what they must still not see: the protected parts and what is in them. */
                await Parallel.ForEachAsync(addresses.Where(a => !Open.Contains(a)), new ParallelOptions { MaxDegreeOfParallelism = 8 }, async (address, _) =>
                {
                    var unknown = Same(await GetAsync(string.Format(address, Guid.NewGuid()), who, link), null);
                    foreach (var thing in things.Where(t => !isIn || t.Part))
                    {
                        var reply = await GetAsync(string.Format(address, thing.Id), who, link);
                        /* An answer may name the id it was asked for; anything else has to be the same. */
                        lock (told)
                        {
                            cells++;
                            if (reply.Body.Contains(secret) || reply.Body.Contains($"zz-enter {stamp}") || (!Known.Contains(address) && Same(reply, thing.Id) != unknown)) told.Add(($"{address} with {thing.Name}", name, reply));
                        }
                    }
                });
            }
            check(told.Count == 0, $"matrix {kind.Name}: {told.Count} answers tell somebody who is not in more than about an unknown id:{string.Concat(told.GroupBy(x => x.Where).Select(g => $"\n    {g.Key}: {string.Join(", ", g.Select(x => x.Who).Distinct())}: {g.First().Said}"))}");

            /* The places: what the personal link reads is the group and nothing of its parts. */
            foreach (var (seat, name) in new[] { (coming.Seat, "the place that entered"), (stranger.Seat, "a place of another group"), (Guid.Parse(entered.Json.GetProperty("seatId").GetString()!), "the place beside an account") })
            {
                foreach (var (area, what, reads) in new[] { (w.Group, "the group", seat == coming.Seat), (w.Person, "personal data", false), (w.Leaders, "the leaders' part", false) })
                {
                    cells++;
                    check(await PlaceReadsAsync(seat, area) > 0 == reads, $"matrix {kind.Name}: {name} reads {what}: {reads}");
                }
            }
            /* And the certificates: every participant against every part and level. */
            foreach (var (_, who, _, _) in inside)
            {
                await using var c = await OpenAsync();
                foreach (var area in new[] { w.Group, w.Person, w.Leaders })
                    foreach (var needed in Enum.GetValues<Capability>())
                    {
                        cells++;
                        var may = await Area.MayAsync(c, who!.Account, area, needed, default);
                        var should = area == w.Group && (needed == Capability.Read || (needed == Capability.Write && kind.Gets == "write" && who == member));
                        check(may == should, $"matrix {kind.Name}: a participant has {needed} in {(area == w.Group ? "the group" : "a part")}: {should}");
                    }
            }
            /* The animator lets people in and still reads no answers. */
            var list = await GetAsync($"/workspace/area/{w.Group}/entry/people", w.Animator);
            check(list.Status == 200 && list.Json.GetProperty("formId").ValueKind == JsonValueKind.Null && list.Json.GetProperty("people").GetArrayLength() >= 2, $"matrix {kind.Name}: the animator sees that people are in, not where their answers lie");
            foreach (var path in new[] { $"/workspace/part/{w.Form}/registrations", $"/workspace/area/{w.Person}/members", $"/workspace/area/{w.Leaders}/members" })
                check((await GetAsync(path, w.Animator)).Status is 403 or 404, $"matrix {kind.Name}: the animator does not open {path[..18]}…");
            foreach (var who in new[] { member, outsider })
                check((await GetAsync($"/workspace/area/{w.Group}/entry/people", who)).Status == 404, "matrix: who is in with an entry is a matter of whoever lets people in");
            check(mine != Guid.Empty, "matrix: (an entry has a number)");
            if (kind == Kinds[^1]) Console.WriteLine($"GroupEnterChecks: the matrix has {cells} cells ({addresses.Count} reading addresses, {Kinds.Length} groups).");
        }

        /* Meant for everybody: who answers for the data; the overview is checked for itself (WhoIsTold in GroupEntryChecks). */
        private static readonly string[] Open = ["/area/{0}/controller", "/area/{0}/entry", "/area/{0}/ask"];
        /* Whoever has the number of one of these is told that it is one, as anywhere: a calendar its title, an intake and a role their public
           keys, a form its sealed questions, a place whose conversation one is in. What stands in them is looked for by its words. */
        private static readonly string[] Known =
            ["/calendar/{0}/public", "/workspace/calendar/{0}/items", "/workspace/calendar/{0}/docs", "/intake/{0}", "/form/{0}", "/workspace/role/{0}/card", "/workspace/where/seat/{0}"];

        private static string Same(Reply reply, Guid? asked)
        {
            var body = Regex.Replace(reply.Body, "\"(asOf|now|at|until|from)\":\"[^\"]*\"", "");
            body = Regex.Replace(body, "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", m => asked is { } a && m.Value != Ids.ToText(a) ? m.Value : "id");
            /* "Not yours" and "there is none" are both a no. */
            return reply.Status is 403 or 404 ? "no" : reply.Status + " " + body;
        }

        /* -- 3. Entering ------------------------------------------------------------------------------------------- */

        private async Task EnteringAsync()
        {
            var w = await WorldAsync(new Kind("ways", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);

            /* The overview gives what the page needs. */
            var seen = (await GetAsync($"/area/{w.Group}/entry", null, link.Header)).Json;
            check(seen.GetProperty("open").GetBoolean() && seen.GetProperty("keys").GetProperty("person").GetString() == B(Blob) && seen.GetProperty("keys").GetProperty("leaders").GetString() == B(Blob),
                "entering: the overview hands out the public keys of the parts");

            /* 1. A link and an account. */
            var a = await ActorAsync("a");
            var reply = await EnterAsync(w, a, link);
            var registration = Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!);
            check(reply.Status == 200 && reply.Json.GetProperty("letIn").GetBoolean() && await ReadsAsync(a, w.Group) && !await ReadsAsync(a, w.Person), $"entering: link with account: in at once ({reply})");
            check(await CountAsync("""
                SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id AND r.access_id = p.access_id AND r.role_id = p.role_id
                  JOIN app.access s ON s.id = p.access_id AND s.area_id = @person AND s.name_sealed IS NULL
                  JOIN app.access_holder h ON h.access_id = s.id AND h.role_id = p.role_id AND h.seat_key_sealed IS NOT NULL
                 WHERE p.registration_id = @r AND p.agreed_version = 1 AND p.let_in_at IS NOT NULL AND (SELECT COUNT(*) FROM app.registration_value v WHERE v.registration_id = r.id) = 3
                   AND (SELECT COUNT(*) FROM app.group_agreement g WHERE g.registration_id = r.id AND g.agreed = 1 AND g.version = 1) = 1
                   AND NOT EXISTS (SELECT 1 FROM app.access_role x WHERE x.access_id = s.id);
                """, ("@r", registration), ("@person", w.Person)) == 1, "entering: link with account: place, answers, entry and the yes lie there, the name nowhere yet");
            var own = (await GetAsync($"/area/{w.Group}/entry", a)).Json.GetProperty("mine").EnumerateArray().Single();
            check(own.GetProperty("letIn").GetBoolean() && own.GetProperty("agreed").GetBoolean() && !own.GetProperty("named").GetBoolean(), "entering: whoever entered finds their entry in the overview");
            check((await GetAsync($"/area/{w.Group}/entry", w.Leader)).Json.GetProperty("mine").GetArrayLength() == 0, "entering: and nobody else's");
            await RefusedAsync("entering: a second time", async () => await EnterAsync(w, a, link), "already");

            /* 2. A link without an account. */
            var coming = await ComingAsync(w, null, link, agreed: false);
            reply = await EnterAsync(w, null, link, coming);
            check(reply.Status == 200 && await PlaceReadsAsync(coming.Seat, w.Group) == 1 && await PlaceReadsAsync(coming.Seat, w.Person) == 0, $"entering: link without account: the place opens the group at once ({reply})");
            var portal = await GetAsync($"/seat/{coming.Token}", null);
            check(portal.Status == 200 && portal.Body.Contains(T(link.Role.Id)), $"entering: link without account: its page has the role with its key ({portal.Status})");
            check(await CountAsync("SELECT used_count FROM app.invitation WHERE id = @i;", ("@i", link.Id)) == 2, "entering: both count as a use of the link");
            var talks = await GetAsync($"/seat/{coming.Token}/chats", null);
            check(await CountAsync("SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id WHERE p.access_id = @s AND p.let_in_at IS NOT NULL AND r.confirmed_at IS NOT NULL;", ("@s", coming.Seat)) == 1,
                "entering: link without account: the entry says that it is let in, and nobody has to confirm what they have just typed");
            check(talks.Status == 200 && talks.Json.GetProperty("chats").EnumerateArray().Where(c => c.GetProperty("chatId").GetString() == T(w.Chat)).All(c => c.GetProperty("unnamed").GetBoolean()),
                $"entering: link without account: the conversation of the group says that this place writes without a name ({talks})");
            var seat = await GetAsync($"/seat/{coming.Token}/entry/{w.Group}", null);
            check(seat.Status == 200 && !seat.Json.GetProperty("mine")[0].GetProperty("agreed").GetBoolean(), "entering: the place finds its entry too");

            /* The answer never arrived and the same is sent again: a link for one person is used up by then, and the description may have changed. */
            var once = await LinkAsync(w, w.Member, asks: true, max: 1);
            var twice = await ComingAsync(w, null, once);
            var first = await PostAsync($"/area/{w.Group}/entry", null, twice.Body);
            await RefusedAsync("entering: the same once more, because the answer got lost", () => PostAsync($"/area/{w.Group}/entry", null, twice.Body), "already");
            check(first.Status == 200 && await PlaceReadsAsync(twice.Seat, w.Group) == 1 && await CountAsync("SELECT used_count FROM app.invitation WHERE id = @i;", ("@i", once.Id)) == 1, $"entering: … and the person is in, once ({first})");

            /* 3. Asking without a link: with an account, and let in by a certificate. */
            var b = await ActorAsync("b");
            reply = await EnterAsync(w, b);
            check(reply.Status == 200 && !reply.Json.GetProperty("letIn").GetBoolean() && !await ReadsAsync(b, w.Group), $"entering: asking: the answers are there, the group is not open ({reply})");
            await RefusedAsync("entering: asking a second time while it waits", async () => await EnterAsync(w, b), "waiting");
            var let = await GrantAsync(w, b.Person.Id, by: w.Animator, issuer: w.Animators);
            check(let.Status == 200 && await ReadsAsync(b, w.Group) && (await GetAsync($"/area/{w.Group}/entry", b)).Json.GetProperty("mine")[0].GetProperty("letIn").GetBoolean(),
                $"entering: asking: whoever lets people in opens it, and the entry knows ({let})");

            /* A place without a link. */
            coming = await ComingAsync(w);
            reply = await EnterAsync(w, null, null, coming);
            registration = Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!);
            check(reply.Status == 200 && await PlaceReadsAsync(coming.Seat, w.Group) == 0, $"entering: asking without an account: waits ({reply})");
            async Task<string?> SeatKey(Actor who) => (await GetAsync($"/workspace/area/{w.Group}/entry/people", who)).Json.GetProperty("people").EnumerateArray()
                .First(p => p.GetProperty("registrationId").GetString() == T(registration)).GetProperty("seatKeyForIntake").GetString();
            check(await SeatKey(w.Leader) is { Length: > 0 } && await SeatKey(w.Animator) is null, "entering: the key of a place that waits goes to whoever reads the answers, not to everybody who lets people in");
            object LetIn(Key role, Key by) => new { registrationId = T(registration), byRoleId = T(by.Id), roleId = T(role.Id), roleKeySealed = Sealed() };
            check((await PostAsync($"/workspace/area/{w.Group}/entry/let-in", a, LetIn(w.Member, a.Person))).Status == 404, "entering: a participant lets nobody in");
            await RefusedAsync("entering: a role the animator does not have", () => PostAsync($"/workspace/area/{w.Group}/entry/let-in", w.Animator, LetIn(w.Member, w.Animators)), null, 403);
            await RefusedAsync("entering: a role the description does not name", () => PostAsync($"/workspace/area/{w.Group}/entry/let-in", w.Leader, LetIn(w.Admins, w.Leader.Person)), "role");
            let = await PostAsync($"/workspace/area/{w.Group}/entry/let-in", w.Leader, LetIn(w.Member, w.Leader.Person));
            check(let.Status == 200 && await PlaceReadsAsync(coming.Seat, w.Group) == 1, $"entering: a place is let in by the leader ({let})");
            await RefusedAsync("entering: letting in twice", () => PostAsync($"/workspace/area/{w.Group}/entry/let-in", w.Leader, LetIn(w.Member, w.Leader.Person)), "gone");

            /* 4. By hand. */
            object Office(Key by, Key role) => new { byRoleId = T(by.Id), roleId = T(role.Id), roleKeySealed = Sealed() };
            coming = await ComingAsync(w, office: Office(w.Leader.Person, w.Member));
            reply = await EnterAsync(w, w.Leader, null, coming);
            registration = reply.Status == 200 ? Guid.Parse(reply.Json.GetProperty("registrationId").GetString()!) : default;
            check(reply.Status == 200 && await PlaceReadsAsync(coming.Seat, w.Group) == 1 && await CountAsync("""
                SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id AND r.by_office = 1
                 WHERE p.registration_id = @r AND p.agreed_version IS NULL AND p.asked_version = 0 AND p.by_role_id = @by AND NOT EXISTS (SELECT 1 FROM app.group_agreement g WHERE g.registration_id = @r);
                """, ("@r", registration), ("@by", w.Leader.Person.Id)) == 1, $"entering: by hand: in, and nobody agreed for that person ({reply})");
            coming = await ComingAsync(w, office: Office(a.Person, w.Member));
            await RefusedAsync("entering: by hand is for whoever lets people in", () => EnterAsync(w, a, null, coming), null, 403);
            coming = await ComingAsync(w, office: Office(w.Leader.Person, w.Admins));
            await RefusedAsync("entering: by hand only as one of the roles of the description", () => EnterAsync(w, w.Leader, null, coming), "role");

            /* 5. Somebody who was in before the first description. */
            var v = await WorldAsync(new Kind("before"), described: false);
            var early = await ActorAsync("early");
            await MemberAsync(early.Person.Id, v.Group, "read");
            await PublishAsync(v);
            check(await ReadsAsync(early, v.Group), "entering: whoever was in before stays in");
            reply = await EnterAsync(v, early);
            check(reply.Status == 200 && reply.Json.GetProperty("letIn").GetBoolean(), $"entering: and may still answer the questions ({reply})");

            /* 6. Coming back after leaving. */
            var mineNow = (await GetAsync($"/area/{w.Group}/entry", a)).Json.GetProperty("mine")[0].GetProperty("registrationId").GetString();
            check((await PostAsync($"/area/{w.Group}/entry/leave", a, new { registrationId = mineNow })).Status == 200, "entering: somebody leaves");
            reply = await EnterAsync(w, a, link);
            check(reply.Status == 200 && await ReadsAsync(a, w.Group), $"entering: and comes back by entering again ({reply})");
        }

        private async Task StoppedAsync()
        {
            var w = await WorldAsync(new Kind("stops"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var a = await ActorAsync("a");
            foreach (var (who, name) in new[] { ((Actor?)a, "with an account"), (null, "without one") })
            {
                async Task Stop(string what, Func<Task<Coming>> make, string? code, int status = 409)
                {
                    var coming = await make();
                    await RefusedAsync($"stopped {name}: {what}", () => EnterAsync(w, who, link, coming), code, status);
                }
                await Stop("a needed answer is missing", () => ComingAsync(w, who, link, without: [w.Birth]), "missing", 400);
                await Stop("an answer to a question nobody asked", () => ComingAsync(w, who, link, extra: Guid.NewGuid()), null, 400);
                await Stop("an older description", () => ComingAsync(w, who, link, version: 7, stamped: "x"), "changed");
                await Stop("another stamp", () => ComingAsync(w, who, link, version: 1, stamped: "x"), "changed");
                if (who is not null) await Stop("a signature of somebody else", () => ComingAsync(w, who, link, edgeSigner: keys.First(k => k != a.Person.Rsa)), null, 400);
                else await Stop("no key for the place", () => ComingAsync(w, who, link, noKey: true), null, 400);

                /* Something about who sees what is different by the time the button is pressed. */
                var look = await ComingAsync(w, who, link);
                var more = await ActorAsync("new admin");
                await HoldsAsync(more.Person.Id, w.Admins.Id);
                await RefusedAsync($"stopped {name}: one more administrator since the page was read", () => EnterAsync(w, who, link, look), "changed");
                look = await ComingAsync(w, who, link);
                await PublishAsync(w, "so that we can call " + name);
                await RefusedAsync($"stopped {name}: a new description since the page was read", () => EnterAsync(w, who, link, look), "changed");
                look = await ComingAsync(w, who, link);
                await ExecAsync("UPDATE v SET version = version + 1 FROM app.data_controller_version v JOIN app.controller_attachment x ON x.controller_id = v.controller_id WHERE x.area_id = @g;", ("@g", w.Group));
                await RefusedAsync($"stopped {name}: somebody else answers for the data now", () => EnterAsync(w, who, link, look), "changed");
            }

            /* A form that is closed or blocked stops entering, and does not let anybody in without questions. */
            var before = await ComingAsync(w, a, link);
            await ExecAsync("UPDATE app.module SET closed_at = @now WHERE id = @f;", ("@now", now), ("@f", w.Form));
            await RefusedAsync("stopped: closed", () => EnterAsync(w, a, link, before), "closed");
            check(!(await GetAsync($"/area/{w.Group}/entry", null, link.Header)).Json.GetProperty("open").GetBoolean(), "stopped: closed: the overview says so");
            await RefusedAsync("stopped: closed: no way past the questions either", () => RedeemAsync(a, link), "needsEntry");
            var old = await LinkAsync(w, w.Member, asks: false);
            await RefusedAsync("stopped: closed: nor by an older link", () => RedeemAsync(a, old), "needsEntry");
            await ExecAsync("UPDATE app.module SET closed_at = NULL WHERE id = @f;", ("@f", w.Form));

            /* Links that are over. */
            var gone = await LinkAsync(w, w.Member, asks: true);
            var with = await ComingAsync(w, a, gone);
            await ExecAsync("UPDATE app.invitation SET revoked_at = @now WHERE id = @i;", ("@now", now), ("@i", gone.Id));
            await RefusedAsync("stopped: a link taken back", () => EnterAsync(w, a, gone, with), null, 410);
            var once = await LinkAsync(w, w.Member, asks: true, max: 1);
            with = await ComingAsync(w, a, once);
            check((await EnterAsync(w, null, once)).Status == 200, "stopped: a link for one person, used without an account");
            await RefusedAsync("stopped: … is used up for the next one", () => EnterAsync(w, a, once, with), null, 410);
            var stranger = await ComingAsync(w, a, link, person: w.Leader.Person);
            await RefusedAsync("stopped: in the name of somebody else's person", () => EnterAsync(w, a, link, stranger), null, 403);
            var elsewhere = await WorldAsync(Kinds[0]);
            var foreign = await ComingAsync(w, a, await LinkAsync(elsewhere, elsewhere.Member, asks: true), version: 1, stamped: "x");
            await RefusedAsync("stopped: with the link of another group", () => EnterAsync(w, a, null, foreign), null, 404);
            var bare = await ComingAsync(w, a, version: 1, stamped: "x");
            await RefusedAsync("stopped: at a group that takes no requests there is no such group", () => EnterAsync(w, a, null, bare), null, 404);

            /* One role into two groups that ask: said, not half done. */
            var other = await WorldAsync(Kinds[0]);
            var both = await LinkAsync(w, w.Member, asks: true);
            await HoldsAsync(both.Role.Id, other.Member.Id);
            await RefusedAsync("stopped: a link into two groups that ask", async () => await EnterAsync(w, a, both), "other");

            /* A rule between two people counts here as at every other way in. */
            await ExecAsync("INSERT INTO app.contact_rule (id, account_id, against_account_id, created_at) VALUES (NEWID(), @by, @me, @now);", ("@by", w.Leader.Account), ("@me", a.Account), ("@now", now));
            var root = w.Leader.Root.Id;
            var ruled = await LinkAsync(w, w.Member, asks: true);
            var record = new RoleActRecord { Act = "make-link", RoleId = ruled.Role.Id, Subject = Roles.ActSubject.Invite(ruled.Id), At = now.ToUnixTimeSeconds(), SignerRoleId = ruled.Role.Id, ByRoleId = root };
            await RefusedAsync("stopped: the link of somebody a rule stands with", async () => await EnterAsync(w, a, ruled), null);
            _ = record;
            await ExecAsync("DELETE FROM app.contact_rule WHERE account_id = @by;", ("@by", w.Leader.Account));

            /* Without 0170's rows being touched by hand, an ask that was put aside often enough stays aside. */
            var asked = await WorldAsync(new Kind("often", Asking: "ask"));
            var b = await ActorAsync("b");
            for (var i = 0; i < Form.MaxAsks; i++)
            {
                var sent = await EnterAsync(asked, b);
                if (sent.Status != 200) { check(false, $"stopped: asking {i + 1} ({sent})"); break; }
                var id = sent.Json.GetProperty("registrationId").GetString();
                var hidden = await PostAsync($"/workspace/registration/{id}/hide", asked.Leader, new { hidden = true });
                if (hidden.Status != 200) check(false, $"stopped: putting a request aside ({hidden})");
            }
            await RefusedAsync("stopped: asking again after five times no", async () => await EnterAsync(asked, b), "enough");
        }

        /* -- 4. Names, leaving ------------------------------------------------------------------------------------- */

        private Task<Reply> NameAsync(World w, Actor who, Key by, Guid role) =>
            PostAsync($"/workspace/area/{w.Group}/names", who, new { roleId = T(role), nameSealed = Sealed(), epoch = 1, byRoleId = T(by.Id) });

        private async Task NamesAsync()
        {
            var w = await WorldAsync(new Kind("names", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            Actor yes = await ActorAsync("yes"), no = await ActorAsync("no");
            await PostAsync($"/area/{w.Group}/entry", yes, (await ComingAsync(w, yes, link)).Body);
            await PostAsync($"/area/{w.Group}/entry", no, (await ComingAsync(w, no, link, agreed: false)).Body);

            async Task<string?> Mine(Actor who) => (await GetAsync($"/area/{w.Group}/entry", who)).Json.GetProperty("mine")[0].GetProperty("registrationId").GetString();
            Task<int> Named(Actor who) => CountAsync("SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @g AND role_id = @r;", ("@g", w.Group), ("@r", who.Person.Id));

            var said = await NameAsync(w, yes, yes.Person, yes.Person.Id);
            check(said.Status == 200 && await Named(yes) == 1, $"names: whoever agreed writes their name down ({said})");
            async Task<string> Unnamed(Actor who) => (await GetAsync($"/workspace/chat/{w.Chat}", who)).Json.GetProperty("unnamed").ToString();
            check(await Unnamed(yes) == "[]" && (await Unnamed(no)).Contains(T(no.Person.Id)) && await Unnamed(w.Leader) == "[]", "names: the conversation tells only whoever did not agree that they write without a name");
            await RefusedAsync("names: whoever did not agree does not, not even themselves", () => NameAsync(w, no, no.Person, no.Person.Id), "agree");
            await RefusedAsync("names: and not the leader for them", () => NameAsync(w, w.Leader, w.Leader.Person, no.Person.Id), "agree");
            await RefusedAsync("names: nor the animator", () => NameAsync(w, w.Animator, w.Animators, no.Person.Id), "agree");
            check((await NameAsync(w, w.Leader, w.Leader.Person, yes.Person.Id)).Status == 200, "names: for somebody who agreed the leader may");
            check((await NameAsync(w, w.Leader, w.Leader.Person, w.Leader.Person.Id)).Status == 200, "names: whoever leads puts their own name there");
            var second = await ActorAsync("co-leader");
            await HoldsAsync(second.Person.Id, w.Admins.Id);
            await RefusedAsync("names: but nobody the name of another one who leads", () => NameAsync(w, w.Leader, w.Leader.Person, second.Person.Id), "agree");
            check((await NameAsync(w, w.Leader, w.Leader.Person, w.Member.Id)).Status == 200, "names: the name of a role is nobody's name");

            /* Yes and no, back and forth. */
            Task<Reply> Agree(Actor who, string? id, bool agreed, int version = 1) => PostAsync($"/area/{w.Group}/entry/agree", who, new { registrationId = id, version, agreed });
            string? idYes = await Mine(yes), idNo = await Mine(no);
            check((await Agree(yes, idYes, false)).Status == 200 && await Named(yes) == 0, "names: taking it back removes the name at the same moment");
            await RefusedAsync("names: and it cannot be written again", () => NameAsync(w, yes, yes.Person, yes.Person.Id), "agree");
            check((await Agree(no, idNo, true)).Status == 200 && (await NameAsync(w, no, no.Person, no.Person.Id)).Status == 200, "names: a later yes counts as well");
            check((await Agree(yes, idNo, false)).Status == 404 && await Named(no) == 1, "names: nobody answers for somebody else");
            check((await Agree(yes, idYes, true, 9)).Code == "changed", "names: a yes to a description that is not the newest does not count");
            check(await CountAsync("SELECT COUNT(*) FROM app.group_agreement WHERE registration_id = @r;", ("@r", Guid.Parse(idYes!))) == 2, "names: yes and no both stand in the log");

            /* Whoever only reads sees who agreed; the others are a number. (Persons that stand there by name: let in by a certificate.) */
            Actor shy = await ActorAsync("shy"), bold = await ActorAsync("bold");
            await PostAsync($"/area/{w.Group}/entry", shy, (await ComingAsync(w, shy, agreed: false)).Body);
            await PostAsync($"/area/{w.Group}/entry", bold, (await ComingAsync(w, bold)).Body);
            check((await GrantAsync(w, shy.Person.Id)).Status == 200 && (await GrantAsync(w, bold.Person.Id)).Status == 200, "names: two are let in by name");
            var members = await GetAsync($"/workspace/area/{w.Group}/members", bold);
            check(members.Body.Contains(T(bold.Person.Id)) && !members.Body.Contains(T(shy.Person.Id)) && members.Json.GetProperty("unnamed").GetInt32() == 1, $"names: a participant's list names who agreed, and counts who did not ({members.Status})");
            check((await GetAsync($"/workspace/area/{w.Group}/members", w.Leader)).Body.Contains(T(shy.Person.Id)), "names: whoever leads has the whole list");

            /* A place. */
            var coming = await ComingAsync(w, null, link);
            var id = (await PostAsync($"/area/{w.Group}/entry", null, coming.Body)).Json.GetProperty("registrationId").GetString();
            var quiet = await ComingAsync(w, null, link, agreed: false);
            var quietId = (await PostAsync($"/area/{w.Group}/entry", null, quiet.Body)).Json.GetProperty("registrationId").GetString();
            Task<Reply> Shown(Coming who, string? registration) => PostAsync($"/seat/{who.Token}/entry/{w.Group}/shown", null, new { registrationId = registration, nameSealed = Sealed(), epoch = 1 });
            check((await Shown(coming, id)).Status == 200, "names: a personal link writes its name for the group");
            check((await Shown(quiet, quietId)).Code == "agree" && (await Shown(quiet, id)).Status == 404, "names: only after agreeing, and only its own");
            var chat = await GetAsync($"/workspace/chat/{w.Chat}", bold);
            var seats = chat.Status == 200 && chat.Json.TryGetProperty("seats", out var s) ? s.EnumerateArray().ToList() : [];
            var named = seats.FirstOrDefault(x => x.GetProperty("seatId").GetString() == T(coming.Seat));
            var unnamed = seats.FirstOrDefault(x => x.GetProperty("seatId").GetString() == T(quiet.Seat));
            check(named.ValueKind == JsonValueKind.Object && named.GetProperty("areaId").GetString() == T(w.Group) && named.GetProperty("nameSealed").ValueKind == JsonValueKind.String
                && unnamed.ValueKind == JsonValueKind.Object && unnamed.GetProperty("nameSealed").ValueKind == JsonValueKind.Null, $"names: in the conversation the others get the name of the one and not of the other ({chat})");
            check((await PostAsync($"/seat/{coming.Token}/entry/{w.Group}/agree", null, new { registrationId = id, version = 1, agreed = false })).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @r AND name_sealed IS NULL AND shown_epoch IS NULL;", ("@r", Guid.Parse(id!))) == 1, "names: a personal link takes it back too");
        }

        private async Task LeavingAsync()
        {
            var w = await WorldAsync(new Kind("leaving"));
            var link = await LinkAsync(w, w.Member, asks: true);
            async Task<(Actor Who, string Id)> In(string name, bool agreed = true)
            {
                var who = await ActorAsync(name);
                var reply = await PostAsync($"/area/{w.Group}/entry", who, (await ComingAsync(w, who, link, agreed: agreed)).Body);
                await NameAsync(w, who, who.Person, who.Person.Id);
                return (who, reply.Json.GetProperty("registrationId").GetString()!);
            }
            Task<int> Over(string id) => CountAsync("""
                SELECT COUNT(*) FROM app.group_person p JOIN app.registration r ON r.id = p.registration_id AND r.withdrawn_at IS NOT NULL
                 WHERE p.registration_id = @r AND p.ended_at IS NOT NULL AND p.agreed_version IS NULL AND NOT EXISTS (SELECT 1 FROM app.area_member_name n WHERE n.area_id = p.area_id AND n.role_id = p.role_id)
                   AND EXISTS (SELECT 1 FROM app.registration_value v WHERE v.registration_id = r.id);
                """, ("@r", Guid.Parse(id)));

            var (a, idA) = await In("a");
            var (b, idB) = await In("b");
            check((await PostAsync($"/area/{w.Group}/entry/leave", b, new { registrationId = idA })).Status == 404 && await ReadsAsync(a, w.Group), "leaving: nobody leaves for somebody else");
            var left = await PostAsync($"/area/{w.Group}/entry/leave", a, new { registrationId = idA });
            check(left.Status == 200 && !await ReadsAsync(a, w.Group) && await Over(idA) == 1, $"leaving: gone, the name too, the answers wait for the administrators ({left})");
            check(await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id = @r AND key_ref = @l AND destroyed_at IS NULL;", ("@r", a.Person.Id), ("@l", link.Role.Id)) == 0, "leaving: the key of the link's role is taken back");
            await RefusedAsync("leaving: the way back is through the questions", () => RedeemAsync(a, link), "needsEntry");

            /* The office puts an entry aside, deletes one, takes a person out, takes a link back with everybody. */
            check((await PostAsync($"/workspace/registration/{idB}/hide", w.Leader, new { hidden = true })).Status == 200 && !await ReadsAsync(b, w.Group) && await Over(idB) == 1, "leaving: an entry put aside is over, and the access with it");
            check((await PostAsync($"/workspace/registration/{idB}/hide", w.Leader, new { hidden = false })).Status == 200 && !await ReadsAsync(b, w.Group), "leaving: brought back it is to be read, and lets nobody in");
            var (c, idC) = await In("c");
            var removed = await SendAsync(HttpMethod.Delete, $"/workspace/registration/{idC}", w.Leader);
            if (removed.Status is 404 or 405) removed = await PostAsync($"/workspace/registration/{idC}/remove", w.Leader, new { });
            check(removed.Status == 200 && !await ReadsAsync(c, w.Group) && await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @r;", ("@r", Guid.Parse(idC))) == 0, $"leaving: deleted answers, and nobody inside without any ({removed})");
            var (d, idD) = await In("d");
            var place = await ComingAsync(w, null, link);
            var placeId = (await PostAsync($"/area/{w.Group}/entry", null, place.Body)).Json.GetProperty("registrationId").GetString()!;
            var back = await PostAsync($"/workspace/invite/{link.Id}/revoke", w.Leader, new { dropMembers = true, act = Act(w.Leader, w.Leader.Person, "revoke-link", link.Role.Id, Roles.ActSubject.RevokeInvite(link.Id, true)) });
            check(back.Status == 200 && !await ReadsAsync(d, w.Group) && await Over(idD) == 1 && await Over(placeId) == 1 && await PlaceReadsAsync(place.Seat, w.Group) == 0, $"leaving: a link taken back with everybody ends their entries ({back})");

            /* Whoever is in through more than this group is not taken out of the other in passing. */
            var asking = await LinkAsync(w, w.Member, asks: true);
            var e = await ActorAsync("e");
            var sent = await PostAsync($"/area/{w.Group}/entry", e, (await ComingAsync(w, e, asking)).Body);
            var choir = await AreaAsync("choir", null, (w.Member.Id, "read"));
            var idE = sent.Json.GetProperty("registrationId").GetString();
            await RefusedAsync("leaving: a role that leads elsewhere too is not taken away in passing", () => PostAsync($"/area/{w.Group}/entry/leave", e, new { registrationId = idE }), "elsewhere");
            check(await ReadsAsync(e, choir) && await ReadsAsync(e, w.Group), "leaving: … everything stays as it was");

            /* The role itself is taken away: everybody who was in through it is out, with their name. */
            var ended = await SendAsync(HttpMethod.Delete, $"/workspace/roles/{asking.Role.Id}", w.Leader, act: Act(w.Leader, w.Leader.Person, "revoke", asking.Role.Id, Roles.ActSubject.Revoke));
            check(ended.Status == 200 && !await ReadsAsync(e, w.Group) && await CountAsync("SELECT COUNT(*) FROM app.group_person WHERE registration_id = @r AND ended_at IS NULL;", ("@r", Guid.Parse(idE!))) == 0,
                $"leaving: a role that is taken away ends the entries that came through it ({ended})");
        }

        /* -- 5. Rights, classes ------------------------------------------------------------------------------------- */

        /// <summary>Whoever gives, with what they have, against everything they could give.</summary>
        private async Task RightsAsync()
        {
            var leader = await ActorAsync("rights");
            foreach (var (own, may) in new (string[], string[])[]
            {
                (["read"], []), (["read", "write"], []), (["read", "certify"], ["read"]), (["write", "certify"], ["read", "write"]), (["certify"], ["read"]), (["admin"], ["read", "write", "admin", "certify"])
            })
            {
                var giver = await ActorAsync("giver");
                var area = await AreaAsync("rights", null, [(leader.Person.Id, "admin"), .. own.Select(o => (giver.Person.Id, o))]);
                foreach (var word in new[] { "read", "write", "admin", "certify" })
                {
                    var x = await RoleAsync();
                    var reply = await PostAsync($"/workspace/area/{area}/grant", giver, Grant(area, giver.Person, x.Id, word));
                    check((reply.Status == 200) == may.Contains(word) && (reply.Status is 200 or 403), $"rights: with {string.Join("+", own)} one gives {word}: {may.Contains(word)} ({reply.Status})");
                }
                /* Renewing carries on what is there, never what the one who renews does not have. */
                var due = await RoleAsync();
                foreach (var word in new[] { "read", "write", "admin" })
                    await ExecAsync("""
                        INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                        VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, DATEADD(day, -600, @now), DATEADD(day, 60, @now));
                        INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                        SELECT NEWID(), @role, N'epoch', @area, 1, @b, @role, @now WHERE NOT EXISTS (SELECT 1 FROM app.key_grant WHERE role_id = @role AND key_ref = @area);
                        """, ("@role", due.Id), ("@area", area), ("@cap", word), ("@b", Blob), ("@now", now));
                var list = await GetAsync($"/workspace/area/{area}/renewals", giver);
                if (!own.Contains("certify") && !own.Contains("admin")) { check(list.Status == 404, $"rights: with {string.Join("+", own)} nothing to renew"); continue; }
                var offered = list.Json.GetProperty("due").EnumerateArray().Where(d => d.GetProperty("roleId").GetString() == T(due.Id)).Select(d => d.GetProperty("capability").GetString()!).ToHashSet();
                var should = new[] { "read", "write", "admin" }.Where(w => own.Contains("admin") || w == "read" || own.Contains(w)).ToHashSet();
                check(offered.SetEquals(should), $"rights: with {string.Join("+", own)} one is asked to renew {string.Join("+", should)} ({string.Join("+", offered)})");
                foreach (var word in new[] { "read", "write", "admin" })
                {
                    var item = JsonSerializer.SerializeToElement(Grant(area, giver.Person, due.Id, word));
                    var reply = await PostAsync($"/workspace/area/{area}/renew", giver, new { issuerRoleId = T(giver.Person.Id), renewals = new[] { new { roleId = T(due.Id), certificate = item.GetProperty("certificate") } } });
                    check(reply.Status == (should.Contains(word) ? 200 : 403), $"rights: with {string.Join("+", own)} one renews {word}: {should.Contains(word)} ({reply})");
                }
            }
        }

        /* -- 6. What is published, and what is being changed ----------------------------------------------------------- */

        /// <summary>The form after publishing is work on the next version: whoever enters is asked, may answer and gets exactly what is published.</summary>
        private async Task DraftAsync()
        {
            var w = await WorldAsync(new Kind("draft", Asking: "ask"));
            var link = await LinkAsync(w, w.Member, asks: true);
            var before = await ComingAsync(w, null, link);
            var stamp = (await LookAsync(w, null, link)).Stamp;

            /* A question more, kept where everybody in the group reads. */
            var more = await QuestionAsync(w.Form, w.Group, "line", 9, true, "none");
            check((await LookAsync(w, null, link)).Stamp == stamp, "draft: a new question of the form changes nothing in the description somebody is looking at");
            await RefusedAsync("draft: an answer to a question that is not published", async () => await EnterAsync(w, null, link, await ComingAsync(w, null, link, extra: more)), null, 400);
            var entered = await EnterAsync(w, null, link, before);
            check(entered.Status == 200, $"draft: and nobody misses it when they enter ({entered})");
            var registration = Guid.Parse(entered.Json.GetProperty("registrationId").GetString()!);
            object Value(Guid field) => new { fieldId = T(field), @sealed = Sealed(), wrappedKey = Sealed(384), seatKeySealed = Sealed() };
            Task<Reply> Own(Guid field) => PostAsync($"/seat/{before.Token}/submission", null, new { registrationId = T(registration), values = new[] { Value(field) } });
            Task<Reply> Office(Guid field) => PostAsync($"/workspace/registration/{registration}/values", w.Leader, new { values = new[] { Value(field) } });
            await ExecAsync("UPDATE app.slug_field SET self_edit = 1 WHERE part_id = @f;", ("@f", w.Form));
            await RefusedAsync("draft: nor is it answered on the own page", () => Own(more), null);
            await RefusedAsync("draft: nor written in by the leader", () => Office(more), null);
            check((await Own(w.Food)).Status == 200 && (await Office(w.Food)).Status == 200, "draft: what the description asks is corrected as before");
            var open = await GetAsync($"/form/{w.Form}", null);
            check(!open.Body.Contains(T(more)), $"draft: the form itself does not show it either ({open.Status})");

            /* A question less: it is asked until the next description says otherwise, also when nobody has answered it yet. */
            var fresh = await WorldAsync(new Kind("draft less", Asking: "ask"));
            var way = await LinkAsync(fresh, fresh.Member, asks: true);
            var held = (await LookAsync(fresh, null, way)).Stamp;
            var gone = await PostAsync($"/workspace/field/{fresh.Birth}/remove", fresh.Leader, new { });
            check(gone.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.slug_field WHERE id = @f AND removed_at IS NOT NULL;", ("@f", fresh.Birth)) == 1, $"draft: a published question is taken out of the form, never deleted ({gone})");
            check((await LookAsync(fresh, null, way)).Stamp == held, "draft: … and the description somebody is looking at stands");
            await RefusedAsync("draft: … it is still needed", async () => await EnterAsync(fresh, null, way, await ComingAsync(fresh, null, way, without: [fresh.Birth])), null, 400);
            check((await EnterAsync(fresh, null, way)).Status == 200, "draft: … and still answered");
            var never = await QuestionAsync(fresh.Form, fresh.Person, "line", 9, false, "none");
            await PostAsync($"/workspace/field/{never}/remove", fresh.Leader, new { });
            check(await CountAsync("SELECT COUNT(*) FROM app.slug_field WHERE id = @f;", ("@f", never)) == 0, "draft: a question nobody was ever asked is deleted as before");

            /* The form gives nothing: no role, no small groups. */
            await RefusedAsync("draft: a role given by the form", () => PostAsync($"/workspace/part/{w.Form}/members/role", w.Leader, new { roleIds = new[] { T(w.Parent.Id) } }), "gives");
            check((await PostAsync($"/workspace/part/{w.Form}/members/role", w.Leader, new { roleIds = Array.Empty<string>() })).Status == 200, "draft: taking a role off the form always works");
            var other = await RoleAsync();
            await HoldsAsync(w.Leader.Person.Id, other.Id);
            await ExecAsync("INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @r, 0, @now);", ("@m", w.Form), ("@r", other.Id), ("@now", now));
            var second = await ComingAsync(w, null, link);
            check((await EnterAsync(w, null, link, second)).Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.access_role WHERE access_id = @s AND role_id = @r;", ("@s", second.Seat), ("@r", other.Id)) == 0,
                "draft: a role that stands on the form all the same is given to nobody who enters");
            await RefusedAsync("draft: … nor to those who are in", () => PostAsync($"/workspace/part/{w.Form}/members/enroll", w.Leader, new { }), "gives");
            var small = await AreaAsync("small", w.Person, (w.Leader.Person.Id, "admin"));
            await RefusedAsync("draft: small groups for each person", () => PostAsync($"/workspace/part/{w.Form}/virtual", w.Leader, new { areaId = T(small), submitterLevel = "read" }), "gives");
            await ExecAsync("INSERT INTO app.virtual_area (area_id, module_id, submitter_level, position, created_by_role_id, created_at) VALUES (@a, @m, N'read', 0, @r, @now);", ("@r", w.Leader.Person.Id), ("@a", small), ("@m", w.Form), ("@now", now));
            await RefusedAsync("draft: … made for somebody who is in", () => PostAsync($"/workspace/virtual/{small}/instances", w.Leader, new
            {
                issuerRoleId = T(w.Leader.Person.Id), items = new[] { new { registrationId = T(registration), areaId = T(Guid.NewGuid()) } }
            }), "gives");
            await RefusedAsync("draft: … or filled up", () => PostAsync($"/workspace/virtual/{small}/mirror", w.Leader, new
            {
                issuerRoleId = T(w.Leader.Person.Id), items = new[] { new { areaId = T(small), roleId = T(w.Leader.Person.Id) } }
            }), "gives");

            /* And a description of a form that gives something is not published in the first place. */
            var first = await WorldAsync(new Kind("draft first"), described: false);
            await ExecAsync("INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @r, 0, @now);", ("@m", first.Form), ("@r", other.Id), ("@now", now));
            var said = "";
            try { await PublishAsync(first); } catch (InvalidOperationException e) { said = e.Message; }
            check(said.Contains("daje też rolę"), $"draft: a form that gives a role does not become a description ({said})");
            await ExecAsync("DELETE FROM app.module_role WHERE module_id = @m;", ("@m", first.Form));
            check(await PublishAsync(first) == 1, "draft: without it, it does");
        }

        /// <summary>A link is called one that leads only if its role leads something: the word alone hands nothing on.</summary>
        private async Task LinkWordAsync()
        {
            var giver = await ActorAsync("word");
            var leader = await ActorAsync("word leader");
            var area = await AreaAsync("word", null, (leader.Person.Id, "admin"), (giver.Person.Id, "certify"), (giver.Person.Id, "read"));
            async Task<(Key Role, byte[] Proof, Func<Task<Reply>> Make)> New(Actor maker, string word)
            {
                var role = await RoleAsync();
                await HoldsAsync(maker.Person.Id, role.Id);
                var (id, proof) = (Guid.NewGuid(), RandomNumberGenerator.GetBytes(32));
                return (role, proof, () => PostAsync("/workspace/invites", maker, new
                {
                    invitationId = T(id), roleId = T(role.Id), tokenSha256 = B(SHA256.HashData(proof)), sealedRoleKey = Sealed(), label = "Link", expiresDays = 30, capability = word,
                    act = Act(maker, role, "make-link", role.Id, Roles.ActSubject.Invite(id))
                }));
            }
            async Task<int> SignKeys(Actor who, Key role) => await CountAsync("SELECT COUNT(*) FROM app.key_grant WHERE role_id = @p AND key_kind = N'role_sign' AND key_ref = @r AND destroyed_at IS NULL;", ("@p", who.Person.Id), ("@r", role.Id));
            Task<Reply> Take(Actor who, Key role, byte[] proof) => PostAsync("/workspace/invite/redeem", who, new
            {
                proof = B(proof), holderRoleId = T(who.Person.Id), grantSealedBlob = Sealed(200), signGrantSealedBlob = Sealed(200), edge = Edge(who.Person, role.Id)
            });

            var plain = await New(giver, "read");
            check((await PostAsync($"/workspace/area/{area}/grant", giver, Grant(area, giver.Person, plain.Role.Id, "read"))).Status == 200 && (await plain.Make()).Status == 200, "links: whoever lets people in makes a link for reading");
            var guest = await ActorAsync("word guest");
            check((await Take(guest, plain.Role, plain.Proof)).Status == 200 && await SignKeys(guest, plain.Role) == 0, "links: such a link hands on no signing key");

            var word = await New(giver, "admin");
            await PostAsync($"/workspace/area/{area}/grant", giver, Grant(area, giver.Person, word.Role.Id, "read"));
            await RefusedAsync("links: the word \"admin\" on a link that only reads", word.Make, null, 403);

            var real = await New(leader, "admin");
            await PostAsync($"/workspace/area/{area}/grant", leader, Grant(area, leader.Person, real.Role.Id, "admin"));
            var (one, two) = (await ActorAsync("word one"), await ActorAsync("word two"));
            check((await real.Make()).Status == 200 && (await Take(one, real.Role, real.Proof)).Status == 200 && await SignKeys(one, real.Role) == 1, "links: whoever leads makes one that leads, as before");
            await ExecAsync("UPDATE app.certificate SET revoked_at = @now WHERE subject_role_id = @r;", ("@r", real.Role.Id), ("@now", now));
            check((await Take(two, real.Role, real.Proof)).Status == 200 && await SignKeys(two, real.Role) == 0, "links: … and once its role leads nothing any more, it hands no signing key on");
        }

        /// <summary>A class asks what it asks today: no description, no question more, every way as before (GROUP-RULES.md, "What we leave out").</summary>
        private async Task ClassAsync()
        {
            var w = await WorldAsync(Kinds[0], described: false);
            await ExecAsync("""
                DELETE FROM app.group_part WHERE group_id = @g; DELETE FROM app.group_entry WHERE area_id = @g;
                INSERT INTO app.area_profile (area_id, kind, archive_mode, created_by_role_id, created_at, updated_at) VALUES (@g, N'class', N'auto', @r, @now, @now);
                """, ("@g", w.Group), ("@r", w.Leader.Person.Id), ("@now", now));
            var link = await LinkAsync(w, w.Member, asks: false);
            var shown = await GetAsync($"/invite/{B(SHA256.HashData(link.Proof))}", null);
            check(shown.Json.GetProperty("entry").ValueKind == JsonValueKind.Null, "class: its link asks nothing first");
            check((await PostAsync("/links/keys", null, new { proofs = new[] { link.Header } })).Json.GetProperty("links").GetArrayLength() == 1, "class: its link opens as before");
            var pupil = await ActorAsync("pupil");
            check((await RedeemAsync(pupil, link)).Status == 200 && (await IntroduceAsync(w, link)).Status == 200, "class: with an account and without one, as before");
            check((await NameAsync(w, w.Leader, w.Leader.Person, pupil.Person.Id)).Status == 200, "class: names as before");
            check((await GetAsync($"/area/{w.Group}/entry", pupil)).Status == 404, "class: there is no description");
        }
    }
}
