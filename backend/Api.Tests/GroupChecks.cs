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
/// 2026-12-24 — PHASE 1, Teil 3 (PEOPLE-AND-GROUPS.md §9, §17.3): DAS FENSTER EINER GRUPPE, was der Dienst dazu gibt.
/// <list type="number">
/// <item><c>GET /workspace/area/{id}/history</c>: nur wer die Gruppe führt; wer kam und ging; die Handlungen an ihren
///   Rollen und an ihr selbst, ohne ihren Gegenstand; nichts von Rollen, die hier nie Mitglied waren; ein Leser bekommt
///   403 <c>history-leaders</c>, ein Fremder dasselbe wie für einen Bereich, den es nicht gibt.</item>
/// <item>2026-12-25 (Paket 6): „joined" nennt, wer hineinliess (<c>byRoleId</c>, der Aussteller des ersten Zertifikats);
///   <c>GET /workspace/registers</c> nennt nur gelesene Bereiche mit einer Adresse oder einem Haushalt.</item>
/// <item><c>LiveRoom.ByLink</c>: wer allein mit dem Link da ist, zählt — Gastgeber und Mitglieder nicht, und nach
///   <c>PresentFor</c> niemand mehr.</item>
/// <item>Teil 4 (§17.4): die eigenen Notizen über Menschen liegen im eigenen Bereich als dessen Dokument — nur der
///   Eigentümer schreibt und liest es; wer zur Gruppe gehört, auch wer sie führt, kommt nicht heran.</item>
/// </list>
/// Auf einer LocalDB (<see cref="Phase0Db"/>, nie die Produktion). Zeilen mit dem Präfix <c>zz-group</c>.
/// </summary>
internal static class GroupChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        ByLink(check);

        var connection = Phase0Db.Connection("GroupChecks");
        if (connection is null)
        {
            Console.WriteLine($"GroupChecks: {count} checks passed (without database).");
            return;
        }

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
        Console.WriteLine($"GroupChecks: {count} checks passed (with database).");
    }

    /* -- Wer über den Link da ist ------------------------------------------------------------------------------ */

    private static void ByLink(Action<bool, string> check)
    {
        var session = Guid.NewGuid();
        check(LiveRoom.ByLink(session) == 0, "by link: an empty room counts nobody");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, null, [], null, true), "guest-1");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, null, [], null, true), "guest-2");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, null, [], null, true), "guest-2");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, Guid.NewGuid(), [Guid.NewGuid()], null, false), "member");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, null, [], Guid.NewGuid(), false), "seat");
        LiveRoom.Mark(session, new Cogita.Presence(null!, true, Guid.NewGuid(), [Guid.NewGuid()], null, false), "host");
        LiveRoom.Mark(session, new Cogita.Presence(null!, false, null, [], null, true), null);
        check(LiveRoom.ByLink(session) == 2, "by link: two guests by link — not the member, the seat, the host, nor one without a name");
        LiveRoom.Close(session);
        check(LiveRoom.ByLink(session) == 0, "by link: a closed session counts nobody");
    }

    /* -- Der Verlauf ------------------------------------------------------------------------------------------- */

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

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
                """, ("@id", account), ("@login", $"zz-group-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root),
                ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-group {stamp} {name}"), ("@now", now));
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability, bool revoked = false, Guid? by = null) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at, revoked_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, DATEADD(day, -3, @now), DATEADD(day, 700, @now), CASE WHEN @revoked = 1 THEN DATEADD(day, -1, @now) END);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now), ("@revoked", revoked ? 1 : 0), ("@by", by ?? role));

        private async Task<(int Status, string Body)> RegistersAsync(Actor? who)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = typeof(Postal).GetMethod("RegistersAsync", BindingFlags.NonPublic | BindingFlags.Static)
                ?? throw new MissingMethodException(nameof(Postal), "RegistersAsync");
            await (Task)m.Invoke(null, [ctx, db])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        /// <summary>Eine Zeile in <c>app.change</c>, wie sie eine Handlung schriebe — mit ihrem Gegenstand in den Bytes.</summary>
        private Task ChangeAsync(string kind, Guid thing, string act, Guid role, Guid by, string subject) =>
            ExecAsync("""
                DECLARE @seq int = ISNULL((SELECT MAX(seq) FROM app.change WHERE thing_kind = @kind AND thing_id = @thing), 0) + 1;
                INSERT INTO app.change (id, thing_kind, thing_id, seq, act, role_id, by_role_id, by_seat_id, area_id,
                                        record, record_sha256, role_signature, by_signature, prev_sha256, chain_sha256, at)
                VALUES (NEWID(), @kind, @thing, @seq, @act, @role, @by, NULL, NULL, @record, @sha, @b, @b, NULL, @chain, @now);
                """, ("@kind", kind), ("@thing", thing), ("@act", act), ("@role", role), ("@by", by),
                ("@record", Encoding.UTF8.GetBytes($$"""{"act":"{{act}}","subject":"{{subject}}"}""")),
                ("@sha", RandomNumberGenerator.GetBytes(32)), ("@chain", RandomNumberGenerator.GetBytes(32)), ("@b", Blob), ("@now", now));

        private async Task<(int Status, string Body)> HistoryAsync(Actor? who, Guid area)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = typeof(Area).GetMethod("HistoryAsync", BindingFlags.NonPublic | BindingFlags.Static)
                ?? throw new MissingMethodException(nameof(Area), "HistoryAsync");
            await (Task)m.Invoke(null, [ctx, db, area])!;
            return (ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        public async Task RunAsync()
        {
            var leader = await AccountAsync("leader");
            var reader = await AccountAsync("reader");
            var stranger = await AccountAsync("stranger");
            var them = await AccountAsync("them");
            var gone = await AccountAsync("gone");

            var g = await AreaAsync("g");
            var elsewhere = await AreaAsync("elsewhere");
            await MemberAsync(leader.Person, g, "admin");
            await MemberAsync(reader.Person, g, "read");
            await MemberAsync(them.Person, g, "write", by: leader.Person);
            await MemberAsync(gone.Person, g, "read", revoked: true);
            await MemberAsync(stranger.Person, elsewhere, "admin");

            var secretHolder = Guid.NewGuid();
            await ChangeAsync("role", them.Person, "add-holder", leader.Person, leader.Root, $"holder:{secretHolder:D}:holds:{Guid.NewGuid():D}");
            await ChangeAsync("area", g, "area-rename", leader.Person, leader.Root, "name:abc");
            await ChangeAsync("role", stranger.Person, "rename", stranger.Person, stranger.Root, "name:elsewhere");

            var h = await HistoryAsync(leader, g);
            check(h.Status == 200, $"history: who leads the group reads it (got {h.Status}: {h.Body})");
            using (var doc = JsonDocument.Parse(h.Body))
            {
                var items = doc.RootElement.GetProperty("items").EnumerateArray().ToList();
                string? S(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
                bool Has(string kind, Guid role, string? act = null) => items.Any(i => S(i, "kind") == kind
                    && (S(i, "roleId") == Ids.ToText(role) || S(i, "thingId") == Ids.ToText(role)) && (act is null || S(i, "act") == act));

                check(Has("joined", them.Person) && Has("joined", reader.Person) && Has("joined", leader.Person), "history: every member came in, with the date of the first certificate");
                check(Has("joined", gone.Person) && Has("left", gone.Person), "history: who left, came and went");
                check(!Has("left", them.Person), "history: who is still here did not leave");
                check(items.Any(i => S(i, "kind") == "joined" && S(i, "roleId") == Ids.ToText(them.Person) && S(i, "byRoleId") == Ids.ToText(leader.Person)),
                    "history: joined says who let the role in (the issuer of its first certificate)");
                check(Has("change", them.Person, "add-holder"), "history: an act on a role of the group");
                check(items.Any(i => S(i, "kind") == "change" && S(i, "thing") == "area" && S(i, "act") == "area-rename"), "history: an act on the group itself (rename, Phase 3)");
                check(!Has("change", stranger.Person) && !h.Body.Contains(Ids.ToText(stranger.Person)), "history: nothing of a role that was never a member here");
                check(!h.Body.Contains(Ids.ToText(secretHolder)) && !h.Body.Contains("holder:"), "history: the subject of an act (who holds the role) does not go out");
                var ats = items.Select(i => i.GetProperty("at").GetDateTimeOffset()).ToList();
                check(ats.SequenceEqual(ats.OrderByDescending(a => a)), "history: newest first");
                check(doc.RootElement.TryGetProperty("before", out var b) && b.ValueKind is JsonValueKind.True or JsonValueKind.False, "history: says whether the group is older than the record");
            }

            var r = await HistoryAsync(reader, g);
            check(r.Status == 403 && r.Body.Contains("history-leaders"), $"history: a reader gets 403 history-leaders (got {r.Status})");
            var s = await HistoryAsync(stranger, g);
            var u = await HistoryAsync(stranger, Guid.NewGuid());
            check(s.Status == 404 && u.Status == 404 && s.Body == u.Body, "history: a stranger gets the answer of a group that does not exist");
            check((await HistoryAsync(null, g)).Status == 401, "history: no account — 401");

            /* Paket 6: wo eine Kartoteka liegt — für das Menü, nur gelesene Bereiche. */
            var gone2 = await AreaAsync("register-gone");
            await MemberAsync(leader.Person, gone2, "admin");
            await ExecAsync("""
                INSERT INTO app.address_place (id, area_id, norm_key, created_at, updated_at) VALUES (NEWID(), @g, @k1, @now, @now);
                INSERT INTO app.address_place (id, area_id, norm_key, created_at, updated_at, deleted_at) VALUES (NEWID(), @x, @k2, @now, @now, @now);
                INSERT INTO app.address_place (id, area_id, norm_key, created_at, updated_at) VALUES (NEWID(), @e, @k3, @now, @now);
                """, ("@g", g), ("@x", gone2), ("@e", elsewhere), ("@k1", $"zz-group-{stamp}-1"), ("@k2", $"zz-group-{stamp}-2"), ("@k3", $"zz-group-{stamp}-3"), ("@now", now));
            var lr = await RegistersAsync(leader);
            var rr = await RegistersAsync(reader);
            var sr = await RegistersAsync(stranger);
            check(lr.Status == 200 && lr.Body.Contains(Ids.ToText(g)) && !lr.Body.Contains(Ids.ToText(gone2)) && !lr.Body.Contains(Ids.ToText(elsewhere)),
                $"registers: the leader's areas with a place, not one whose places are deleted, not a foreign one (got {lr.Body})");
            check(rr.Body.Contains(Ids.ToText(g)), "registers: a reader of the area is told too (the register's own rights decide what opens)");
            check(sr.Body.Contains(Ids.ToText(elsewhere)) && !sr.Body.Contains(Ids.ToText(g)), "registers: a stranger hears only of his own");
            check((await RegistersAsync(null)).Status == 401, "registers: no account — 401");

            /* Teil 4: die Notizen über Menschen, im eigenen Bereich dessen, der sie schreibt. */
            var personal = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @owner);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", personal), ("@name", $"zz-group {stamp} personal"), ("@now", now), ("@owner", leader.Person));
            await MemberAsync(leader.Person, personal, "admin");
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                var mine = await Area.SaveSetupAsync(c, leader.Account, personal, 1, Blob, 0, null, false, default);
                check(mine.Status == 200 && mine.Version == 1, $"notes: the owner keeps them in the own area (got {mine.Status} {mine.Error})");
                var stale = await Area.SaveSetupAsync(c, leader.Account, personal, 1, Blob, 0, null, false, default);
                check(stale.Status == 409, "notes: a second tab on the old version gets 409 and reads again");
                var other = await Area.SaveSetupAsync(c, reader.Account, personal, 1, Blob, 1, null, false, default);
                check(other.Status == 403, "notes: nobody else writes there");
                check(!await Area.MayAsync(c, reader.Account, personal, Capability.Read, default)
                      && !await Area.MayAsync(c, them.Account, personal, Capability.Read, default),
                    "notes: nobody else reads there — not the people of the group the owner leads");
                var back = await Area.SaveSetupAsync(c, leader.Account, personal, 1, Blob, 1, null, false, default);
                check(back.Status == 200 && back.Version == 2, "notes: the next save on the current version");
            }
        }
    }
}
