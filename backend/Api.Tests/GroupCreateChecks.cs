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
/// EINE GRUPPE IN EINEM ZUG (<c>POST /workspace/groups</c>, <see cref="Groups"/>) — auf einer LocalDB
/// (<see cref="Phase0Db"/>, nie die Produktion), über die echten Endpunkte per Reflexion.
///
/// <para>
/// Ein echtes Konto (<c>Auth.RegisterAsync</c>), seine Person (<c>Roles.CreateAsync</c>), ein Bereich, den sie führt
/// (<c>Area.CreateAsync</c>). Darunter die ganze Gruppe mit echten Schlüsseln: Art, drei Rollen (verwalten, schreiben,
/// lesen), eine Linkrolle, die „lesen" hält, ihr Link, Zugänge der Epoche 1 mit Zertifikaten, ein Name, ein Kalender, eine
/// Rozmowa, das Dokument — 200, und jede Zeile steht. Dieselbe Gestalt mit EINEM schlechten Stück zuletzt: 4xx, und keine
/// einzige Zeile bleibt — auch wenn erst das Schreiben anschlägt (die Transaktion rollt zurück). Ohne Sitzung 401, mit
/// fremder Rolle 403, unter einem fremden Bereich 404 (wie <c>Area.CreateAsync</c>), eine Rolle an einem Halter ausserhalb
/// der Gruppe 400. Zeilen mit dem Präfix <c>zz-grp</c>; danach wieder weg (nur <c>app.change</c> bleibt, es wird nie
/// gelöscht).
/// </para>
/// </summary>
internal static class GroupCreateChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var connection = Phase0Db.Connection("GroupCreateChecks");
        if (connection is null) return;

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
        Console.WriteLine($"GroupCreateChecks: {count} checks passed (with database).");
    }

    private sealed record Reply(int Status, string Body, string? Cookie)
    {
        public JsonElement Json => JsonDocument.Parse(Body).RootElement;
        public string? Text(string name) => Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        public List<string?> List(string name) =>
            Json.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? [.. v.EnumerateArray().Select(x => x.GetString())] : [];
    }

    /// <summary>Eine Rolle, wie der Browser sie kennt: Kennung, Schlüssel, ihr RoleKey, der geöffnete Signierschlüssel.</summary>
    private sealed record Made(Guid Id, RoleIdentity Keys, byte[] RoleKey, RSA Sign);

    /// <summary>Was eine Gruppe an Kennungen braucht — je Versuch neu.</summary>
    private sealed record Shape(
        Guid Area, Made Admin, Made Write, Made Read, Made Link, Guid[] Edges, Guid HolderEdge, Guid[] Certificates,
        Guid Invite, byte[] Token, Guid Calendar, Guid Chat)
    {
        public Guid[] Roles => [Admin.Id, Write.Id, Read.Id, Link.Id];
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly IConfiguration config = new ConfigurationBuilder().Build();
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> accounts = [];
        private readonly List<Guid> roles = [];
        private readonly List<Guid> areas = [];

        private Guid root;
        private RSA rootSign = null!;
        private Made person = null!;
        private List<(RoleIdentity Keys, byte[] RoleKey, RSA Sign)> pool = [];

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

        private static string In(IEnumerable<Guid> ids) =>
            ids.Any() ? string.Join(", ", ids.Select(id => $"'{id}'")) : "NULL";

        /// <summary>Ein Endpunkt (private Methode), mit Keks; nimmt den neuen Keks aus <c>Set-Cookie</c>.</summary>
        private async Task<Reply> CallAsync(Type type, string method, string? cookie, params object?[] args)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (cookie is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={cookie}";
            ctx.Request.Body = new MemoryStream();
            var response = new MemoryStream();
            ctx.Response.Body = response;

            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)
                    ?? throw new MissingMethodException(type.Name, method);
            await (Task)m.Invoke(null, [ctx, .. args])!;

            string? set = null;
            foreach (var header in ctx.Response.Headers.SetCookie)
            {
                if (header is not null && header.StartsWith($"{Auth.Cookie}=", StringComparison.Ordinal))
                    set = header[(Auth.Cookie.Length + 1)..].Split(';')[0];
            }
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()), set);
        }

        private string? cookie;

        private Task<Reply> GroupAsync(Groups.CreateRequest body, string? with = "") =>
            CallAsync(typeof(Groups), "CreateAsync", with == "" ? cookie : with, db, body);

        /* -- Bausteine wie im Browser --------------------------------------------------------------------- */

        private static DateTimeOffset Now() => DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());

        private static string B(byte[] bytes) => Base64Url.Encode(bytes);

        private static byte[] WrapFor(byte[] wrapPublic, Guid area, byte[] epochKey)
        {
            using var rsa = RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(wrapPublic, out _);
            return Crypto.WrapKey(rsa, Aad.Create("kernel", "area", area, Field.AreaEpochKey, 1), epochKey);
        }

        private static Roles.EdgeProof Edge(Guid id, Guid from, Guid to, RSA signer, DateTimeOffset at, string kind = "holds")
        {
            var record = new RoleEdgeRecord { Id = id, FromRoleId = from, ToRoleId = to, EdgeKind = kind, SignerRoleId = from, CreatedUtc = at };
            return new Roles.EdgeProof(Ids.ToText(id), at.ToUnixTimeSeconds(), B(record.Sign(signer)));
        }

        private static Area.Proof Proof(Guid id, Guid area, Guid subject, Capability capability, Made issuer, DateTimeOffset at)
        {
            var record = new CertificateRecord
            {
                Id = id, SubjectRoleId = subject, ScopeKind = ScopeKind.Area, ScopeId = area, Capability = capability,
                IssuedByRoleId = issuer.Id, IssuedUtc = at, ExpiresUtc = at.AddDays(365)
            };
            return new Area.Proof(Ids.ToText(id), Capabilities.ToText(capability), at.ToUnixTimeSeconds(),
                at.AddDays(365).ToUnixTimeSeconds(), B(record.Sign(issuer.Sign)));
        }

        /// <summary>Eine Handlung, unterschrieben von der Rolle und von der Kontowurzel — wie <c>signAct</c>.</summary>
        private Roles.RoleActProof Act(string act, Guid roleId, string subject, Made signer, RSA? signWith = null)
        {
            var record = new RoleActRecord
            {
                Act = act, RoleId = roleId, Subject = subject, At = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                SignerRoleId = signer.Id, ByRoleId = root
            };
            return new Roles.RoleActProof(act, Ids.ToText(roleId), subject, record.At, Ids.ToText(signer.Id),
                B(record.Sign(signWith ?? signer.Sign)), Ids.ToText(root), B(record.Sign(rootSign)));
        }

        /// <summary>Eine neue Rolle aus dem Vorrat: neue Kennung, dieselben echten Schlüssel (RSA-4096 kostet Sekunden).</summary>
        private Made Fresh(int slot)
        {
            var (keys, roleKey, sign) = pool[slot];
            var id = Ids.NewId();
            roles.Add(id);
            return new Made(id, keys with { RoleId = id }, roleKey, sign);
        }

        private Shape NewShape()
        {
            var area = Ids.NewId();
            areas.Add(area);
            return new Shape(area, Fresh(0), Fresh(1), Fresh(2), Fresh(3),
                [Ids.NewId(), Ids.NewId(), Ids.NewId(), Ids.NewId()], Ids.NewId(),
                [Ids.NewId(), Ids.NewId(), Ids.NewId(), Ids.NewId()],
                Ids.NewId(), RandomNumberGenerator.GetBytes(32), Ids.NewId(), Ids.NewId());
        }

        private Roles.CreateRequest Role(Made role, Guid edge, DateTimeOffset at, bool separateSign = false) => new(
            Ids.ToText(role.Id), "role", Ids.ToText(person.Id),
            B(role.Keys.WrapPublicKey), B(role.Keys.SignPublicKey), B(role.Keys.WrapPrivateSealed), B(role.Keys.SignPrivateSealed),
            B(RandomNumberGenerator.GetBytes(48)), B(RoleKeys.GrantTo(person.Keys.WrapPublicKey, role.Id, role.RoleKey)),
            Edge(edge, person.Id, role.Id, person.Sign, at),
            separateSign ? B(RoleKeys.GrantTo(person.Keys.WrapPublicKey, role.Id, role.RoleKey)) : null);

        /// <summary>Die ganze Gruppe — so, wie die Oberfläche sie in einem Zug schickte.</summary>
        private Groups.CreateRequest Build(Shape s, Guid parent)
        {
            var at = Now();
            var epochKey = Crypto.NewSymmetricKey();
            var area = new Area.CreateRequest(Ids.ToText(s.Area), $"zz-grp {stamp} grupa", Ids.ToText(person.Id),
                B(WrapFor(person.Keys.WrapPublicKey, s.Area, epochKey)),
                [Proof(s.Certificates[0], s.Area, person.Id, Capability.Admin, person, at)], Ids.ToText(parent));

            Area.GrantRequest Grant(Made role, int i, Capability capability) => new(
                Ids.ToText(role.Id), 1, B(WrapFor(role.Keys.WrapPublicKey, s.Area, epochKey)), Ids.ToText(person.Id),
                Proof(s.Certificates[i], s.Area, role.Id, capability, person, at));

            var holder = new Groups.HolderItem(
                Ids.ToText(s.Read.Id), Ids.ToText(s.Link.Id), B(RoleKeys.GrantTo(s.Link.Keys.WrapPublicKey, s.Read.Id, s.Read.RoleKey)),
                Edge(s.HolderEdge, s.Link.Id, s.Read.Id, s.Link.Sign, at), "holds", null,
                Act("add-holder", s.Read.Id, Roles.ActSubject.Add(s.Link.Id, "holds", s.HolderEdge), s.Read));

            var invite = new Roles.InviteRequest(
                Ids.ToText(s.Invite), Ids.ToText(s.Link.Id), B(s.Token), B(RandomNumberGenerator.GetBytes(64)),
                $"zz-grp {stamp} link", null, 30, "read",
                Act: Act("make-link", s.Link.Id, Roles.ActSubject.Invite(s.Invite), s.Link));

            return new Groups.CreateRequest(
                area,
                Kind: "group",
                Roles:
                [
                    Role(s.Admin, s.Edges[0], at, separateSign: true), Role(s.Write, s.Edges[1], at),
                    Role(s.Read, s.Edges[2], at), Role(s.Link, s.Edges[3], at)
                ],
                Holders: [holder],
                Grants: [Grant(s.Admin, 1, Capability.Admin), Grant(s.Write, 2, Capability.Write), Grant(s.Read, 3, Capability.Read)],
                Names: [new Chat.NameRequest(Ids.ToText(person.Id), B(RandomNumberGenerator.GetBytes(48)), 1, Ids.ToText(person.Id))],
                Invites: [invite],
                Calendars:
                [
                    new Groups.CalendarItem(Ids.ToText(s.Calendar), Ids.ToText(s.Area), $"zz-grp {stamp} kalendarz", null, true,
                        "zz-grp", "appointment", null, 45, new Calendar.BookingRules("all", 3, "none", null, null))
                ],
                Chats: [new Chat.CreateRequest(Ids.ToText(s.Chat), Ids.ToText(s.Area), "group", Ids.ToText(person.Id), null, "members")],
                Setup: new Area.SetupRequest(1, B(RandomNumberGenerator.GetBytes(300)), 0, null));
        }

        /* -- 0170: a group with protected parts --------------------------------------------------------------------- */

        private sealed record PartIds(Guid Area, Guid[] Certificates);

        private PartIds NewPart()
        {
            var id = Ids.NewId();
            areas.Add(id);
            return new PartIds(id, [Ids.NewId(), Ids.NewId(), Ids.NewId()]);
        }

        /// <summary>One protected part as the browser makes it: its own key, whom it is given to, its intake and the document in it.</summary>
        private Groups.PartItem Part(Shape s, PartIds ids, string part, params (Made Role, Capability Capability)[] readers)
        {
            var at = Now();
            var key = Crypto.NewSymmetricKey();
            return new Groups.PartItem(part,
                new Area.CreateRequest(Ids.ToText(ids.Area), $"zz-grp {stamp} {part}", Ids.ToText(person.Id), B(WrapFor(person.Keys.WrapPublicKey, ids.Area, key)),
                    [Proof(ids.Certificates[0], ids.Area, person.Id, Capability.Admin, person, at)], Ids.ToText(s.Area)),
                [.. readers.Select((r, i) => new Area.GrantRequest(Ids.ToText(r.Role.Id), 1, B(WrapFor(r.Role.Keys.WrapPublicKey, ids.Area, key)), Ids.ToText(person.Id),
                    Proof(ids.Certificates[i + 1], ids.Area, r.Role.Id, r.Capability, person, at)))],
                new Groups.PartIntake(B(pool[0].Keys.WrapPublicKey), B(RandomNumberGenerator.GetBytes(600)), Ids.ToText(readers[0].Role.Id),
                    [.. readers.Skip(1).Select(r => new Groups.PartHolder(Ids.ToText(r.Role.Id), B(RandomNumberGenerator.GetBytes(600))))]),
                new Area.SetupRequest(1, B(RandomNumberGenerator.GetBytes(80)), 0, null));
        }

        private Task<int> PartRowsAsync(Shape s, params PartIds[] parts) => CountAsync($"""
            SELECT (SELECT COUNT(*) FROM app.area WHERE id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.area_epoch WHERE area_id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.certificate WHERE scope_id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.key_grant WHERE key_ref IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.intake WHERE area_id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.intake_holder WHERE area_id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.area_setup WHERE area_id IN ({In(parts.Select(p => p.Area))}))
                 + (SELECT COUNT(*) FROM app.group_part WHERE group_id = @a)
                 + (SELECT COUNT(*) FROM app.group_entry WHERE area_id = @a);
            """, ("@a", s.Area));

        private async Task PartsAsync(Guid parent)
        {
            var off = NewShape();
            Groups.CreateRequest With(Shape s, Groups.CreateRequest body, params Groups.PartItem[] parts) => body with { Parts = parts };
            Groups.PartItem PersonOf(Shape s, PartIds ids) => Part(s, ids, "person", (s.Admin, Capability.Admin));
            Groups.PartItem LeadersOf(Shape s, PartIds ids) => Part(s, ids, "leaders", (s.Admin, Capability.Admin), (s.Write, Capability.Write));
            await using (var c = await OpenAsync())
            {
                if (!await Schema.EntriesAsync(c, CancellationToken.None))
                {
                    Entry.Live = true;
                    var early = await GroupAsync(With(off, Build(off, parent), PersonOf(off, NewPart())));
                    check(early.Status == 503 && await RowsAsync(off) == 0, $"group with parts: before 0170 — 503, and not one row ({early.Status} {early.Body})");
                    return;
                }
            }

            Entry.Live = false;
            var (op, ol) = (NewPart(), NewPart());
            var closed = await GroupAsync(With(off, Build(off, parent), PersonOf(off, op), LeadersOf(off, ol)));
            check(closed.Status == 503 && await RowsAsync(off) + await PartRowsAsync(off, op, ol) == 0, $"group with parts: while it is not offered — 503, and not one row ({closed.Status})");
            Entry.Live = true;

            var s = NewShape();
            var (p, l) = (NewPart(), NewPart());
            var done = await GroupAsync(With(s, Build(s, parent), PersonOf(s, p), LeadersOf(s, l)));
            check(done.Status == 200 && done.List("partIds").SequenceEqual([Ids.ToText(p.Area), Ids.ToText(l.Area)]), $"group with parts: in one request, and the reply names them ({done.Status} {done.Body})");
            if (done.Status != 200) return;
            /* 2 areas, 2 epochs, 5 certificates, 5 keys, 2 intakes, 1 second envelope, 2 documents, 2 parts, 1 beginning of a description. */
            check(await PartRowsAsync(s, p, l) == 22, $"group with parts: every row stands ({await PartRowsAsync(s, p, l)})");
            check(await CountAsync("SELECT COUNT(*) FROM app.area WHERE id IN (@p, @l) AND parent_area_id = @a;", ("@p", p.Area), ("@l", l.Area), ("@a", s.Area)) == 2
                  && await CountAsync("SELECT COUNT(*) FROM app.group_entry WHERE area_id = @a AND version = 0 AND form_id IS NULL AND asking = N'no';", ("@a", s.Area)) == 1,
                "group with parts: they lie in the group; nothing is published and nobody may ask");
            check(await CountAsync("SELECT COUNT(*) FROM app.invitation WHERE id = @i AND asks_at IS NOT NULL;", ("@i", s.Invite)) == 1, "group with parts: the link it is made with asks first");
            await using (var c = await OpenAsync())
            {
                var seen = await Entry.SeenAsync(c, s.Area, await Entry.PartsAsync(c, s.Area, CancellationToken.None), DateTimeOffset.UtcNow, CancellationToken.None);
                check(seen.Count == 3 && seen.All(x => (x.Administrators, x.People, x.Links) == (1, 1, 0)), "group with parts: so far whoever made it sees all three, nobody else");
            }

            /* Every bad piece: nothing stays, neither of the group nor of a part. */
            async Task Refused(int status, string what, Func<Shape, Groups.CreateRequest, Groups.PartItem, Groups.PartItem, Groups.CreateRequest> bend)
            {
                var b = NewShape();
                var (bp, bl) = (NewPart(), NewPart());
                var reply = await GroupAsync(bend(b, Build(b, parent), PersonOf(b, bp), LeadersOf(b, bl)));
                check(reply.Status == status, $"group with parts: {what} — {status} ({reply.Status} {reply.Body})");
                check(await RowsAsync(b) + await PartRowsAsync(b, bp, bl) == 0, $"group with parts: {what} — not one row");
            }
            await Refused(409, "a class has none", (b, body, x, y) => With(b, body, x, y) with { Kind = "class" });
            await Refused(400, "without the person part", (b, body, x, y) => With(b, body, y));
            await Refused(400, "the person part twice", (b, body, x, y) => With(b, body, x, PersonOf(b, NewPart())));
            await Refused(400, "a part without an intake", (b, body, x, y) => With(b, body, x with { Intake = null }, y));
            await Refused(400, "a part that lies elsewhere", (b, body, x, y) => With(b, body, x with { Area = x.Area! with { ParentAreaId = Ids.ToText(parent) } }, y));
            await Refused(400, "the person part for a role that only reads the group", (b, body, x, y) => With(b, body, Part(b, NewPart(), "person", (b.Read, Capability.Read)), y));
            await Refused(400, "the leaders' part for a role that only reads the group", (b, body, x, y) => With(b, body, x, Part(b, NewPart(), "leaders", (b.Admin, Capability.Admin), (b.Read, Capability.Read))));
            await Refused(400, "an envelope for somebody who does not read the part", (b, body, x, y) =>
                With(b, body, x with { Intake = x.Intake! with { Holders = [new Groups.PartHolder(Ids.ToText(b.Write.Id), B(new byte[600]))] } }, y));
            await Refused(400, "a certificate of a part with a wrong signature, the very last piece", (b, body, x, y) =>
                With(b, body, x, y with { Grants = [y.Grants![0], y.Grants[1] with { Certificate = y.Grants[1].Certificate with { Signature = y.Grants[0].Certificate.Signature } }] }));
            /* Found only when writing, after everything else of the group is in the transaction. */
            await Refused(409, "a part whose id is taken", (b, body, x, y) => With(b, body, x, Part(b, l with { Certificates = [Ids.NewId(), Ids.NewId(), Ids.NewId()] }, "leaders", (b.Admin, Capability.Admin))));
            check(await PartRowsAsync(s, p, l) == 22, "group with parts: the group whose id was tried keeps every row");
        }

        /// <summary>Wie viele Zeilen eine Gruppe hinterlassen hat — über alle Tabellen, die sie beschreibt.</summary>
        private Task<int> RowsAsync(Shape s) => CountAsync($"""
            SELECT (SELECT COUNT(*) FROM app.area WHERE id = @a)
                 + (SELECT COUNT(*) FROM app.area_epoch WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a OR subject_role_id IN ({In(s.Roles)}))
                 + (SELECT COUNT(*) FROM app.key_grant WHERE key_ref = @a OR key_ref IN ({In(s.Roles)}) OR role_id IN ({In(s.Roles)}))
                 + (SELECT COUNT(*) FROM app.role WHERE id IN ({In(s.Roles)}))
                 + (SELECT COUNT(*) FROM app.role_edge WHERE from_role_id IN ({In(s.Roles)}) OR to_role_id IN ({In(s.Roles)}))
                 + (SELECT COUNT(*) FROM app.invitation WHERE id = @inv OR role_id IN ({In(s.Roles)}))
                 + (SELECT COUNT(*) FROM app.calendar WHERE id = @cal OR area_id = @a)
                 + (SELECT COUNT(*) FROM app.resource WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.chat WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.area_setup WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.area_profile WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.change WHERE thing_id IN ({In(s.Roles)}));
            """, ("@a", s.Area), ("@inv", s.Invite), ("@cal", s.Calendar));

        /* -- Aufräumen ------------------------------------------------------------------------------------ */

        private async Task<string?> CleanupAsync()
        {
            try
            {
                await ExecAsync($"""
                    IF OBJECT_ID(N'app.area_setup_history', N'U') IS NOT NULL
                        DELETE FROM app.area_setup_history WHERE area_id IN ({In(areas)});
                    IF OBJECT_ID(N'app.area_setup', N'U') IS NOT NULL
                        DELETE FROM app.area_setup WHERE area_id IN ({In(areas)});
                    IF OBJECT_ID(N'app.group_part', N'U') IS NOT NULL
                    BEGIN
                        DELETE FROM app.group_part WHERE group_id IN ({In(areas)});
                        DELETE FROM app.group_entry WHERE area_id IN ({In(areas)});
                    END
                    DELETE FROM app.intake_holder WHERE area_id IN ({In(areas)});
                    DELETE FROM app.intake WHERE area_id IN ({In(areas)});
                    DELETE FROM app.area_profile WHERE area_id IN ({In(areas)});
                    DELETE FROM app.area_member_name WHERE area_id IN ({In(areas)});
                    DELETE FROM app.chat WHERE area_id IN ({In(areas)});
                    DELETE FROM app.resource WHERE area_id IN ({In(areas)});
                    DELETE FROM app.calendar WHERE area_id IN ({In(areas)});
                    DELETE FROM app.invitation WHERE role_id IN ({In(roles)});
                    DELETE FROM app.key_grant WHERE role_id IN ({In(roles)}) OR key_ref IN ({In(roles)}) OR key_ref IN ({In(areas)});
                    DELETE FROM app.certificate WHERE scope_id IN ({In(areas)}) OR subject_role_id IN ({In(roles)});
                    DELETE FROM app.role_edge WHERE from_role_id IN ({In(roles)}) OR to_role_id IN ({In(roles)});
                    DELETE FROM app.area_epoch WHERE area_id IN ({In(areas)});
                    UPDATE app.area SET parent_area_id = NULL WHERE id IN ({In(areas)});
                    DELETE FROM app.area WHERE id IN ({In(areas)});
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
                Entry.Live = false;
                cleanup = await CleanupAsync();
            }
            check(cleanup is null, $"group in one go: test rows removed{(cleanup is null ? "" : $" — {cleanup}")}");
        }

        /* -- Der Ablauf ----------------------------------------------------------------------------------- */

        private async Task StepsAsync()
        {
            /* Die Schlüssel zuerst und nebeneinander: fünf Rollen, je zwei RSA-4096-Paare. */
            var personId = Ids.NewId();
            var personKey = RoleKeys.NewRoleKey();
            var making = Enumerable.Range(0, 5).Select(i => Task.Run(() =>
            {
                var roleKey = i == 0 ? personKey : RoleKeys.NewRoleKey();
                var keys = RoleKeys.Create(i == 0 ? personId : Ids.NewId(), roleKey);
                return (keys, roleKey, RoleKeys.OpenSignKey(keys, roleKey));
            })).ToList();

            /* 1. Ein echtes Konto, erste Art — der Dienst macht seine Wurzel. */
            var login = $"zz-grp-a-{stamp}";
            var password = "zz " + Convert.ToHexString(RandomNumberGenerator.GetBytes(8));
            var salt = RandomNumberGenerator.GetBytes(Password.SaltBytes);
            var passwordKey = Password.DerivePasswordKey(password, salt);
            var registered = await CallAsync(typeof(Auth), "RegisterAsync", null, db, config,
                new Auth.RegisterRequest(login, B(salt), B(passwordKey)));
            check(registered.Status == 200 && registered.Cookie is not null, $"group in one go: an account registers ({registered.Status} {registered.Body})");
            if (registered.Status != 200) return;

            var accountId = Guid.Parse(registered.Text("accountId")!);
            accounts.Add(accountId);
            cookie = registered.Cookie;
            var master = Crypto.Open(passwordKey, Aad.Create("kernel", "account", accountId, Field.AccountMasterKey, 1),
                Base64Url.Decode(registered.Text("masterKeySealed")!));

            RoleIdentity rootKeys;
            await using (var c = await OpenAsync())
            {
                await using var cmd = new SqlCommand("""
                    SELECT r.id, r.wrap_public_key, r.sign_public_key, r.wrap_private_sealed, r.sign_private_sealed
                    FROM app.account a JOIN app.role r ON r.id = a.person_role_id WHERE a.id = @id;
                    """, c);
                cmd.Parameters.AddWithValue("@id", accountId);
                await using var reader = await cmd.ExecuteReaderAsync();
                await reader.ReadAsync();
                root = reader.GetGuid(0);
                rootKeys = new RoleIdentity
                {
                    RoleId = root, WrapPublicKey = (byte[])reader[1], SignPublicKey = (byte[])reader[2],
                    WrapPrivateSealed = (byte[])reader[3], SignPrivateSealed = (byte[])reader[4],
                    Fingerprint = Crypto.KeyIdFromPublicKey((byte[])reader[2]), KeyVersion = 1
                };
            }
            roles.Add(root);
            rootSign = RoleKeys.OpenSignKey(rootKeys, RoleKeys.PersonalRoleKey(master, root));

            var made = await Task.WhenAll(making);
            person = new Made(personId, made[0].keys, made[0].roleKey, made[0].Item3);
            pool = [.. made.Skip(1).Select(m => (m.keys, m.roleKey, m.Item3))];

            /* 2. Die Person unter dem Konto (wie SignIn.tsx) und ein Bereich, den sie führt. */
            roles.Add(person.Id);
            var at = Now();
            var personMade = await CallAsync(typeof(Roles), "CreateAsync", cookie, db, new Roles.CreateRequest(
                Ids.ToText(person.Id), "person", Ids.ToText(root),
                B(person.Keys.WrapPublicKey), B(person.Keys.SignPublicKey), B(person.Keys.WrapPrivateSealed), B(person.Keys.SignPrivateSealed),
                B(RandomNumberGenerator.GetBytes(48)), B(RoleKeys.GrantTo(rootKeys.WrapPublicKey, person.Id, person.RoleKey)),
                Edge(Ids.NewId(), root, person.Id, rootSign, at)));
            check(personMade.Status == 200, $"group in one go: the person under the account ({personMade.Status} {personMade.Body})");

            var parent = Ids.NewId();
            areas.Add(parent);
            var parentKey = Crypto.NewSymmetricKey();
            var parentMade = await CallAsync(typeof(Area), "CreateAsync", cookie, db, new Area.CreateRequest(
                Ids.ToText(parent), $"zz-grp {stamp} parafia", Ids.ToText(person.Id), B(WrapFor(person.Keys.WrapPublicKey, parent, parentKey)),
                [Proof(Ids.NewId(), parent, person.Id, Capability.Admin, person, at)]));
            check(parentMade.Status == 200, $"group in one go: the area the person leads ({parentMade.Status} {parentMade.Body})");

            /* Fremdes zum Ablehnen: eine Rolle und ein Bereich, die diesem Konto nicht gehören. */
            var foreignRole = Ids.NewId();
            var foreignArea = Ids.NewId();
            roles.Add(foreignRole);
            areas.Add(foreignArea);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@r, N'role', @w, @s, SYSDATETIMEOFFSET(), @b, @b, @b);
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@a, @name, 1, SYSDATETIMEOFFSET());
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@a, 1, N'initial', SYSDATETIMEOFFSET());
                """, ("@r", foreignRole), ("@w", pool[0].Keys.WrapPublicKey), ("@s", pool[0].Keys.SignPublicKey),
                ("@b", RandomNumberGenerator.GetBytes(48)), ("@a", foreignArea), ("@name", $"zz-grp {stamp} obca"));

            /* 3. Die ganze Gruppe in einem Zug. */
            var s = NewShape();
            var body = Build(s, parent);
            var done = await GroupAsync(body);
            check(done.Status == 200, $"group in one go: the whole group in one request ({done.Status} {done.Body})");
            if (done.Status != 200) return;

            check(done.Text("areaId") == Ids.ToText(s.Area)
                  && done.List("roleIds").SequenceEqual(s.Roles.Select(id => (string?)Ids.ToText(id)))
                  && done.List("inviteIds").SequenceEqual([Ids.ToText(s.Invite)])
                  && done.List("calendarIds").SequenceEqual([Ids.ToText(s.Calendar)])
                  && done.List("chatIds").SequenceEqual([Ids.ToText(s.Chat)]),
                $"group in one go: the reply names the area, roles, link, calendar and chat ({done.Body})");

            var rows = await CountAsync($"""
                SELECT CASE WHEN
                    (SELECT COUNT(*) FROM app.area WHERE id = @a AND parent_area_id = @p AND personal_role_id IS NULL AND current_epoch = 1) = 1
                AND (SELECT COUNT(*) FROM app.area_epoch WHERE area_id = @a AND epoch = 1) = 1
                AND (SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a AND issued_by_role_id = @pe) = 4
                AND (SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a AND subject_role_id = @admin AND capability = N'admin') = 1
                AND (SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a AND subject_role_id = @write AND capability = N'write') = 1
                AND (SELECT COUNT(*) FROM app.certificate WHERE scope_id = @a AND subject_role_id = @read AND capability = N'read') = 1
                AND (SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'epoch' AND key_ref = @a AND key_epoch = 1) = 4
                AND (SELECT COUNT(*) FROM app.role WHERE id IN ({In(s.Roles)}) AND kind = N'role') = 4
                AND (SELECT key_layout FROM app.role WHERE id = @admin) = 1
                AND (SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @pe AND to_role_id IN ({In(s.Roles)}) AND edge_kind = N'holds') = 4
                AND (SELECT COUNT(*) FROM app.role_edge WHERE from_role_id = @link AND to_role_id = @read AND edge_kind = N'holds') = 1
                AND (SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'role' AND key_ref IN ({In(s.Roles)})) = 5
                AND (SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'role_sign' AND key_ref = @admin AND role_id = @pe) = 1
                AND (SELECT COUNT(*) FROM app.area_profile WHERE area_id = @a AND kind = N'group' AND created_by_role_id = @pe) = 1
                AND (SELECT COUNT(*) FROM app.area_member_name WHERE area_id = @a AND role_id = @pe AND set_by_role_id = @pe) = 1
                AND (SELECT COUNT(*) FROM app.invitation WHERE id = @inv AND role_id = @link AND created_by_role_id = @pe AND capability = N'read') = 1
                AND (SELECT COUNT(*) FROM app.calendar WHERE id = @cal AND area_id = @a AND is_default = 1 AND duration_minutes = 45) = 1
                AND (SELECT COUNT(*) FROM app.resource WHERE calendar_id = @cal AND area_id = @a AND capacity = 3) = 1
                AND (SELECT COUNT(*) FROM app.chat WHERE id = @chat AND area_id = @a AND kind = N'group' AND created_by_role_id = @pe) = 1
                AND (SELECT COUNT(*) FROM app.area_setup WHERE area_id = @a AND version = 1 AND epoch = 1) = 1
                AND (SELECT COUNT(*) FROM app.change WHERE thing_kind = N'role' AND thing_id = @read AND act = N'add-holder' AND by_role_id = @root) = 1
                AND (SELECT COUNT(*) FROM app.change WHERE thing_kind = N'role' AND thing_id = @link AND act = N'make-link' AND role_id = @link) = 1
                THEN 1 ELSE 0 END;
                """, ("@a", s.Area), ("@p", parent), ("@pe", person.Id), ("@admin", s.Admin.Id), ("@write", s.Write.Id),
                ("@read", s.Read.Id), ("@link", s.Link.Id), ("@inv", s.Invite), ("@cal", s.Calendar), ("@chat", s.Chat), ("@root", root));
            check(rows == 1, "group in one go: every row stands — area, epoch, 4 certificates, 4 epoch keys, 4 roles (one in the separate form), "
                             + "5 edges and role keys, kind, name, link, calendar with its booking, chat, setup, both acts");

            var listed = await CallAsync(typeof(Roles), "ListAsync", cookie, db);
            check(listed.Status == 200 && s.Roles.All(id => listed.Body.Contains(Ids.ToText(id), StringComparison.Ordinal)),
                "group in one go: the caller reaches the new roles (the role graph shows all four)");
            await using (var c = await OpenAsync())
            {
                check(await Area.MayAsync(c, accountId, s.Area, Capability.Admin, CancellationToken.None),
                    "group in one go: … and leads the new area");
            }
            var shown = await CallAsync(typeof(Roles), "ShowInviteAsync", null, db, B(s.Token));
            check(shown.Status == 200 && shown.Body.Contains(Ids.ToText(s.Area), StringComparison.Ordinal),
                $"group in one go: the link opens and leads into the new area through the role it holds ({shown.Status})");

            /* 4. Dieselbe Gestalt, EIN schlechtes Stück zuletzt — und nichts bleibt. */
            var f1 = NewShape();
            var b1 = Build(f1, parent);
            var r1 = await GroupAsync(b1 with { Calendars = [b1.Calendars![0] with { AreaId = Ids.ToText(parent) }] });
            check(r1.Status == 400 && (r1.Text("error") ?? "").StartsWith("Kalendarz zakładany z grupą", StringComparison.Ordinal) && await RowsAsync(f1) == 0,
                $"group in one go: a calendar for another area — 400, and not one row ({r1.Status} {r1.Body})");

            var f2 = NewShape();
            var b2 = Build(f2, parent);
            var badAct = Act("make-link", f2.Link.Id, Roles.ActSubject.Invite(f2.Invite), f2.Link, signWith: f2.Admin.Sign);
            var r2 = await GroupAsync(b2 with { Invites = [b2.Invites![0] with { Act = badAct }] });
            check(r2.Status == 400 && r2.Text("error") == "Podpis zmiany się nie zgadza." && await RowsAsync(f2) == 0,
                $"group in one go: a link whose act carries a wrong signature — 400, and not one row ({r2.Status} {r2.Body})");

            /* Erst beim Schreiben: alles davor ist schon in der Transaktion geschrieben und rollt zurück. */
            var f3 = NewShape();
            var b3 = Build(f3, parent);
            var r3 = await GroupAsync(b3 with { Invites = [b3.Invites![0] with { TokenSha256 = B(s.Token) }] });
            check(r3.Status == 409 && r3.Text("error") == Roles.InviteExists && await RowsAsync(f3) == 0,
                $"group in one go: a link already taken (found only when writing) — 409, and not one row ({r3.Status} {r3.Body})");

            var f4 = NewShape();
            var b4 = Build(f4, parent);
            var r4 = await GroupAsync(b4 with { Chats = [b4.Chats![0] with { ChatId = Ids.ToText(s.Chat) }] });
            var firstChat = await CountAsync("SELECT COUNT(*) FROM app.chat WHERE id = @id AND area_id = @a;", ("@id", s.Chat), ("@a", s.Area));
            check(r4.Status == 409 && r4.Text("error") == Chat.ChatExists && await RowsAsync(f4) == 0 && firstChat == 1,
                $"group in one go: a chat id already taken (the second-last write) — 409, not one row, the first chat untouched ({r4.Status} {r4.Body})");

            /* 5. Wer, wo, woran. */
            var f5 = NewShape();
            var b5 = Build(f5, parent);
            var r5 = await GroupAsync(b5, null);
            check(r5.Status == 401, $"group in one go: without a session — 401 ({r5.Status})");

            var r6 = await GroupAsync(b5 with { Area = b5.Area! with { RoleId = Ids.ToText(foreignRole) } });
            check(r6.Status == 403 && r6.Text("error") == "To nie jest Twoja rola.", $"group in one go: the issuer is not the caller's role — 403 ({r6.Status} {r6.Body})");

            var r7 = await GroupAsync(b5 with { Area = b5.Area! with { RoleId = Ids.ToText(root) } });
            check(r7.Status == 409 && r7.Text("error") == Workspace.AccountTakesNothing, $"group in one go: the account itself takes nothing — 409 ({r7.Status} {r7.Body})");

            var r8 = await GroupAsync(b5 with { Area = b5.Area! with { ParentAreaId = Ids.ToText(foreignArea) } });
            check(r8.Status == 404 && r8.Text("error") == "Takiej grupy wyżej nie ma.", $"group in one go: under an area the caller does not lead — 404 as in Area.CreateAsync ({r8.Status} {r8.Body})");

            var outside = b5.Roles![1] with { HolderRoleId = Ids.ToText(root) };
            var r9 = await GroupAsync(b5 with { Roles = [b5.Roles[0], outside, b5.Roles[2], b5.Roles[3]] });
            check(r9.Status == 400 && (r9.Text("error") ?? "").StartsWith("Rolę w grupie", StringComparison.Ordinal), $"group in one go: a role held outside the group, not by the issuer — 400 ({r9.Status} {r9.Body})");

            var r10 = await GroupAsync(b5 with { Area = b5.Area! with { Personal = true, ParentAreaId = null } });
            check(r10.Status == 400, $"group in one go: a group is never a personal area — 400 ({r10.Status})");

            var r11 = await GroupAsync(b5 with { Roles = [.. Enumerable.Repeat(b5.Roles[0], 65)] });
            check(r11.Status == 400 && (r11.Text("error") ?? "").StartsWith("Za dużo", StringComparison.Ordinal), $"group in one go: at most 64 roles — 400 ({r11.Status})");

            var r12 = await GroupAsync(b5 with { Grants = [b5.Grants![0] with { RoleId = Ids.ToText(person.Id) }] });
            check(r12.Status == 400 && (r12.Text("error") ?? "").StartsWith("Klucz grupy", StringComparison.Ordinal), $"group in one go: a key of the area only for roles of the group — 400 ({r12.Status} {r12.Body})");

            var r13 = await GroupAsync(b5 with { Chats = [b5.Chats![0] with { ChatId = Ids.ToText(f5.Chat).ToUpperInvariant() }] });
            check(r13.Status == 400 && r13.Text("error") == "Nieczytelny identyfikator rozmowy.", $"group in one go: ids written as in the labels only (lower case) — 400 ({r13.Status})");

            check(await RowsAsync(f5) == 0, "group in one go: none of the refused requests left a row");

            await PartsAsync(parent);
        }
    }
}
