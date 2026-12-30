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
/// 2026-12-24 — PHASE 1, Teil 2 (PEOPLE-AND-GROUPS.md §10.1 BB3, §17): WO EIN EINTRAG VORKOMMT —
/// <c>/workspace/where/seat/{id}</c> und <c>/workspace/where/role/{id}</c> unter R1–R7, auf einer LocalDB
/// (<see cref="Phase0Db"/>, nie die Produktion). Zeilen mit dem Präfix <c>zz-where</c>.
/// </summary>
internal static class WhereChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var connection = Phase0Db.Connection("WhereChecks");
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
        Console.WriteLine($"WhereChecks: {count} checks passed (with database).");
    }

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Item(string Thing, string? Id, string? AreaId, string? ModuleId, string? Origin, bool Locked);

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

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            using var rsa = RSA.Create(2048);
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@spki", rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return id;
        }

        private Task HoldsAsync(Guid from, Guid to) => ExecAsync("""
            INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
            VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
            """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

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
                """, ("@id", account), ("@login", $"zz-where-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root, person);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-where {stamp} {name}"), ("@now", now));
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability, bool revoked = false) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at, revoked_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now), CASE WHEN @revoked = 1 THEN @now END);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now), ("@revoked", revoked ? 1 : 0));

        private async Task<Guid> SeatAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin)
                VALUES (@id, @area, @tok, @b, 1, @now, @b, N'link');
                """, ("@id", id), ("@area", area), ("@tok", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task<Guid> FormAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @a);", ("@m", id), ("@now", now), ("@a", area));
            return id;
        }

        private async Task<Guid> EntryAsync(Guid form, Guid? seat = null, Guid? role = null, bool withdrawn = false)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.registration (id, part_id, submitted_at, access_id, role_id, withdrawn_at)
                VALUES (@id, @m, @now, @seat, @role, CASE WHEN @w = 1 THEN @now END);
                """, ("@id", id), ("@m", form), ("@now", now), ("@seat", (object?)seat ?? DBNull.Value), ("@role", (object?)role ?? DBNull.Value),
                ("@w", withdrawn ? 1 : 0));
            return id;
        }

        private async Task<Guid> ChatAsync(Guid area, string kind, Guid by)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.chat (id, area_id, kind, pair_key, created_at, posting_policy, created_by_role_id)
                VALUES (@id, @area, @kind, NULL, @now, N'members', @by);
                """, ("@id", id), ("@area", area), ("@kind", kind), ("@now", now), ("@by", by));
            return id;
        }

        private Task MessageAsync(Guid chat, Guid author, Guid person, string state = "sent") => ExecAsync("""
            INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, author_person_id, body_sealed, schedule_state, scheduled_at)
            VALUES (NEWID(), @chat, 1, @b, @b, @now, @now, @author, @person, @b, @state, CASE WHEN @state = N'pending' THEN DATEADD(day, 1, @now) END);
            """, ("@chat", chat), ("@b", Blob), ("@now", now), ("@author", author), ("@person", person), ("@state", state));

        private async Task<Guid> LibraryAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, N'knowledge');",
                ("@id", id), ("@area", area), ("@b", Blob), ("@now", now));
            return id;
        }

        private Task BatchAsync(Guid library, Guid area, Guid? role = null, Guid? seat = null, bool forArea = true) => ExecAsync("""
            INSERT INTO app.learn_batch (id, library_id, area_id, holder_role_id, holder_access_id, kind, sealed, key_for_holder, key_for_area, area_epoch, created_at)
            VALUES (NEWID(), @lib, @area, @role, @seat, N'answers', @b, @b, CONVERT(varbinary(max), @forArea), @epoch, @now);
            """, ("@lib", library), ("@area", area), ("@role", (object?)role ?? DBNull.Value), ("@seat", (object?)seat ?? DBNull.Value),
            ("@b", Blob), ("@forArea", forArea ? Blob : (object)DBNull.Value), ("@epoch", forArea ? 1 : (object)DBNull.Value), ("@now", now));

        private async Task<Guid> ResourceAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.resource (id, area_id, name, kind, mode, created_at, updated_at)
                VALUES (@id, @area, @name, N'room', N'open', @now, @now);
                """, ("@id", id), ("@area", area), ("@name", $"zz-where {stamp} room"), ("@now", now));
            return id;
        }

        private async Task<Guid> BookingAsync(Guid resource, Guid? seat = null, Guid? role = null, string status = "confirmed", int days = 3)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.claim (id, resource_id, starts_at, ends_at, access_id, role_id, group_id, status, awaits, by_office, holder_name_sealed, holder_name_epoch, created_at)
                VALUES (@id, @r, DATEADD(day, @days, @now), DATEADD(hour, 1, DATEADD(day, @days, @now)), @seat, @role, @id, @status, CASE WHEN @status = N'pending' THEN N'office' END,
                        CASE WHEN @seat IS NULL AND @role IS NULL THEN 1 ELSE 0 END, CASE WHEN @seat IS NULL AND @role IS NULL THEN @b END,
                        CASE WHEN @seat IS NULL AND @role IS NULL THEN 1 END, @now);
                """, ("@id", id), ("@r", resource), ("@days", days), ("@seat", (object?)seat?.ToString() ?? DBNull.Value), ("@role", (object?)role?.ToString() ?? DBNull.Value),
                ("@status", status), ("@b", Blob), ("@now", now));
            return id;
        }

        /// <summary>The office says whose a booking with only a name is.</summary>
        private async Task<int> NoteAsync(Actor who, Guid claim, Guid? seat = null, Guid? role = null)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            ctx.Response.Body = new MemoryStream();
            var m = typeof(Bookings).GetMethod("NoteAsync", BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(nameof(Bookings), "NoteAsync");
            await (Task)m.Invoke(null, [ctx, db, claim, new Bookings.NoteRequest(seat?.ToString(), role?.ToString())])!;
            return ctx.Response.StatusCode;
        }

        private async Task<(int Status, string Body, List<Item> Items)> CallAsync(string method, Actor? who, Guid id)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = typeof(Where).GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(nameof(Where), method);
            await (Task)m.Invoke(null, [ctx, db, id])!;
            var body = Encoding.UTF8.GetString(response.ToArray());
            var items = new List<Item>();
            if (ctx.Response.StatusCode == 200)
            {
                using var doc = JsonDocument.Parse(body);
                foreach (var i in doc.RootElement.GetProperty("items").EnumerateArray())
                {
                    string? S(string name) => i.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
                    items.Add(new Item(S("thing")!, S("id"), S("areaId"), S("moduleId"), S("origin"), i.GetProperty("locked").GetBoolean()));
                }
            }
            return (ctx.Response.StatusCode, body, items);
        }

        private static bool Has(List<Item> items, string thing, Guid? id = null, Guid? area = null) =>
            items.Any(i => i.Thing == thing && !i.Locked && (id is null || i.Id == Ids.ToText(id.Value)) && (area is null || i.AreaId == Ids.ToText(area.Value)));

        private static bool Mentions(List<Item> items, Guid id) =>
            items.Any(i => i.Id == Ids.ToText(id) || i.AreaId == Ids.ToText(id) || i.ModuleId == Ids.ToText(id));

        public async Task RunAsync()
        {
            var leader = await AccountAsync("leader");
            var stranger = await AccountAsync("stranger");
            var them = await AccountAsync("them");

            var a = await AreaAsync("a");          // the leader writes here; the person and the seat are in it
            var b = await AreaAsync("b");          // only the person; the leader does not read it
            var c = await AreaAsync("c");          // a group role of the person is a member; the leader reads it
            var d = await AreaAsync("d");          // the leader reads it, but does not tend the form in it
            var e = await AreaAsync("e");          // the leader reads it; the person only planned a message there
            await MemberAsync(leader.Person, a, "write");
            await MemberAsync(leader.Person, c, "read");
            await MemberAsync(leader.Person, d, "read");
            await MemberAsync(leader.Person, e, "read");
            await MemberAsync(them.Person, a, "write");
            await MemberAsync(them.Person, b, "read");
            var gone = await AreaAsync("gone");
            await MemberAsync(leader.Person, gone, "read");
            await MemberAsync(them.Person, gone, "read", revoked: true);

            /* R2: eine Gruppenrolle, die die Person hält — ihr Bereich gehört der Gruppe, nicht der Person. */
            var group = await RoleAsync("group");
            await HoldsAsync(them.Person, group);
            await MemberAsync(group, c, "read");

            /* Der Platz in a; die Person hält ihn (access_holder) — R2: das bleibt verborgen. */
            var seat = await SeatAsync(a);
            await ExecAsync("INSERT INTO app.access_holder (access_id, role_id, added_by_role_id, since) VALUES (@s, @r, @r, @now);",
                ("@s", seat), ("@r", them.Person), ("@now", now));

            var form = await FormAsync(a);
            var bySeat = await EntryAsync(form, seat: seat);
            var byPerson = await EntryAsync(form, role: them.Person);
            var withdrawn = await EntryAsync(form, role: them.Person, withdrawn: true);
            var foreignForm = await FormAsync(d);
            var lockedEntry = await EntryAsync(foreignForm, seat: seat);

            var areaChat = await ChatAsync(a, "area", leader.Person);
            /* Eine Rozmowa an einem eigenen Bereich (eine je Bereich), in dem die Person nicht Mitglied ist, aber über ihre Gruppe schrieb. */
            var f = await AreaAsync("f");
            await MemberAsync(leader.Person, f, "read");
            var groupChat = await ChatAsync(f, "group", leader.Person);
            await MessageAsync(groupChat, group, them.Person);
            var hiddenChat = await ChatAsync(b, "group", them.Person);
            await MessageAsync(hiddenChat, them.Person, them.Person);
            var plannedChat = await ChatAsync(e, "group", leader.Person);
            await MessageAsync(plannedChat, them.Person, them.Person, "pending");

            var library = await LibraryAsync(a);
            await BatchAsync(library, a, seat: seat);
            await BatchAsync(library, b, seat: seat);
            await BatchAsync(library, a, seat: seat, forArea: false);

            /* -- Ein Platz ----------------------------------------------------------------------------------- */
            var s = await CallAsync("SeatAsync", leader, seat);
            check(s.Status == 200 && Has(s.Items, "seat", seat, a) && s.Items.First(i => i.Thing == "seat").Origin == "link",
                "where seat: the leader of its area sees the seat, with how it came in");
            check(Has(s.Items, "entry", bySeat) && !Mentions(s.Items, lockedEntry) && !Mentions(s.Items, byPerson),
                "where seat: its own form entries the leader tends — not the person's account entry (R2), not entries of a form the leader does not tend");
            check(s.Items.Any(i => i.Thing == "entry" && i.Locked && i.Id is null && i.AreaId is null),
                "where seat: an entry in a form whose area the leader reads but does not tend — only „something is here”, no id, no place (R5)");
            check(Has(s.Items, "chat", areaChat, a), "where seat: the area's Rozmowa, in which the seat takes part (SeatOfChat)");
            check(Has(s.Items, "learn", library, a) && !Mentions(s.Items, b),
                "where seat: Cogita progress the leader's area holds; the other area is not named");
            check(s.Items.Any(i => i.Thing == "learn" && i.Locked), "where seat: progress held by an area the leader does not read — „something is here” (R5)");
            check(s.Items.Count(i => i.Locked) == 2, "where seat: one marker per kind, never a count");

            var strangerSeat = await CallAsync("SeatAsync", stranger, seat);
            var unknown = await CallAsync("SeatAsync", stranger, Guid.NewGuid());
            check(strangerSeat.Status == 200 && strangerSeat.Items.Count == 0 && strangerSeat.Body == unknown.Body,
                "where seat: someone who sees nothing of it gets the same answer as for an unknown id (R6), without any marker (R5)");
            check((await CallAsync("SeatAsync", null, seat)).Status == 401, "where seat: no account — 401 (R1)");

            /* -- Eine Person ----------------------------------------------------------------------------------- */
            var p = await CallAsync("RoleAsync", leader, them.Person);
            check(p.Status == 200 && Has(p.Items, "member", area: a) && !Mentions(p.Items, b),
                "where role: memberships in areas the leader reads; an area the leader does not read is not named, not even as a marker");
            check(!p.Items.Any(i => i.Thing == "member" && i.AreaId == Ids.ToText(c)),
                "where role: the area of a group role the person holds is not hers (R2: no walk through role_edge)");
            check(!Mentions(p.Items, gone), "where role: a revoked membership is gone (R4)");
            check(!Mentions(p.Items, seat) && !p.Items.Any(i => i.Thing == "seat"),
                "where role: the seat the person holds stays hidden (R2: no walk through access_holder)");
            check(Has(p.Items, "entry", byPerson) && !Mentions(p.Items, withdrawn) && !Mentions(p.Items, bySeat),
                "where role: the entries she sent herself; a withdrawn one is gone (R4)");
            check(Has(p.Items, "chat", groupChat) && Has(p.Items, "chat", areaChat),
                "where role: Rozmowy she wrote in and those of an area she belongs to");
            check(!Mentions(p.Items, hiddenChat) && !Mentions(p.Items, plannedChat),
                "where role: not a Rozmowa the leader does not read (R3), not one with only a planned message (R4)");
            check(!p.Items.Any(i => i.Locked), "where role: places stay unnamed — no marker for memberships or Rozmowy");

            var g = await CallAsync("RoleAsync", leader, group);
            check(g.Status == 200 && Has(g.Items, "member", area: c) && !Mentions(g.Items, them.Person),
                "where role: a group role's own membership — and nothing about who holds it");

            var strangerRole = await CallAsync("RoleAsync", stranger, them.Person);
            var unknownRole = await CallAsync("RoleAsync", stranger, Guid.NewGuid());
            check(strangerRole.Items.Count == 0 && strangerRole.Body == unknownRole.Body,
                "where role: nothing visible and an unknown id answer the same (R6)");
            check((await CallAsync("RoleAsync", null, them.Person)).Status == 401, "where role: no account — 401 (R1)");

            /* -- Bookings ------------------------------------------------------------------------------------- */
            var room = await ResourceAsync(a);          // the leader writes in this area
            var readRoom = await ResourceAsync(d);      // the leader only reads this one
            var foreignRoom = await ResourceAsync(b);   // the leader does not read this one
            var byLink = await BookingAsync(room, seat: seat);
            var byAccount = await BookingAsync(room, role: them.Person, status: "pending");
            var declined = await BookingAsync(room, role: them.Person, status: "declined");
            var longAgo = await BookingAsync(room, role: them.Person, days: -400);
            var elsewhere = await BookingAsync(foreignRoom, role: them.Person);
            var onlyRead = await BookingAsync(readRoom, role: them.Person);
            var named = await BookingAsync(room);
            var namedElsewhere = await BookingAsync(foreignRoom);
            var namedReadOnly = await BookingAsync(readRoom);

            s = await CallAsync("SeatAsync", leader, seat);
            check(Has(s.Items, "booking", byLink, a) && s.Items.First(i => i.Thing == "booking").Origin == "link" && !Mentions(s.Items, byAccount),
                "where seat: a booking taken with this link — not what the person behind it booked with the account (R2)");
            p = await CallAsync("RoleAsync", leader, them.Person);
            check(Has(p.Items, "booking", byAccount, a) && Has(p.Items, "booking", onlyRead, d) && !Mentions(p.Items, byLink),
                "where role: bookings taken with the account, in every group the leader reads");
            check(!Mentions(p.Items, elsewhere) && !p.Items.Any(i => i.Thing == "booking" && i.Locked), "where role: a booking in a group the leader does not read is not hinted at");
            check(!Mentions(p.Items, declined) && !Mentions(p.Items, longAgo), "where role: what was declined, or is over a year old, is not there");
            check(!Mentions(p.Items, named) && !Mentions(s.Items, named), "where: a booking with only a name belongs to nobody until the office says so");

            /* Noting whose a booking is needs step 0169; a database without it says so, and everything else is as before. */
            bool notes;
            await using (var c0 = new SqlConnection(connectionString))
            {
                await c0.OpenAsync();
                await using var look = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.claim', 'noted_at') IS NULL THEN 0 ELSE 1 END;", c0);
                notes = (int)(await look.ExecuteScalarAsync())! == 1;
            }
            if (!notes) check(await NoteAsync(leader, named, role: them.Person) == 409, "booking note: without step 0169 it is not there");
            else
            {
                check(await NoteAsync(stranger, named, role: them.Person) == 404 && await NoteAsync(leader, namedElsewhere, role: them.Person) == 404
                      && await NoteAsync(leader, namedReadOnly, role: them.Person) == 404, "booking note: only who writes in the group of the booking");
                check(await NoteAsync(leader, named, role: stranger.Person) == 404 && await NoteAsync(leader, named, role: Guid.NewGuid()) == 404,
                    "booking note: only somebody this account sees; an unknown id gets the same answer");
                check(await NoteAsync(leader, byAccount, seat: seat) == 409, "booking note: a booking that has its person keeps it");
                check(await NoteAsync(leader, named, seat: seat, role: them.Person) == 400, "booking note: one of the two, never both");
                check(await NoteAsync(leader, named, role: them.Person) == 200, "booking note: the office says whose it is");
                p = await CallAsync("RoleAsync", leader, them.Person);
                check(p.Items.Any(i => i.Id == Ids.ToText(named) && i.Origin == "hand"), "booking note: then it stands at the person, and says that it was noted by hand");
                check((await CallAsync("RoleAsync", stranger, them.Person)).Body == unknownRole.Body, "booking note: it opens nothing for anybody else");
                await using (var c0 = new SqlConnection(connectionString))
                {
                    await c0.OpenAsync();
                    await using var look = new SqlCommand("SELECT COUNT(*) FROM app.claim WHERE id = @id AND access_id IS NULL AND role_id IS NULL AND status = N'confirmed';", c0);
                    look.Parameters.AddWithValue("@id", named);
                    check((int)(await look.ExecuteScalarAsync())! == 1, "booking note: a note only — the person holds nothing, the booking itself is as it was");
                }
                check(await NoteAsync(leader, named, seat: seat) == 200 && !Mentions((await CallAsync("RoleAsync", leader, them.Person)).Items, named)
                      && Mentions((await CallAsync("SeatAsync", leader, seat)).Items, named), "booking note: another choice replaces the first");
                check(await NoteAsync(leader, named) == 200 && !Mentions((await CallAsync("SeatAsync", leader, seat)).Items, named), "booking note: taken away again");
            }
            await ExecAsync("DELETE FROM app.claim WHERE resource_id IN (@r1, @r2, @r3); DELETE FROM app.resource WHERE id IN (@r1, @r2, @r3);",
                ("@r1", room), ("@r2", readRoom), ("@r3", foreignRoom));

            await ExecAsync("""
                DELETE FROM app.chat_message WHERE chat_id IN (@c1, @c2, @c3, @c4);
                DELETE FROM app.chat WHERE id IN (@c1, @c2, @c3, @c4);
                """, ("@c1", areaChat), ("@c2", groupChat), ("@c3", hiddenChat), ("@c4", plannedChat));
        }
    }
}
