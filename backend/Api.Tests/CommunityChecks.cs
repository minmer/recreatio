using System.Text.Json;
using Api;
using Microsoft.Data.SqlClient;

/// <summary>
/// 2026-12-23 — PHASE 0, P0.4 und B8 (PEOPLE-AND-GROUPS.md §12.2): die Wurzel einer Wspólnota und das Umhängen.
/// Ohne Datenbank: was ein Browser von gestern schickt, und dass der Vergleich die Art „community-root" kennt. MIT
/// Datenbank (<c>PHASE0_DB</c>, nur LocalDB): eine als <b>kept</b> behaltene Fassung übersteht 25 weitere Speicherungen,
/// wer nicht führt, speichert nicht, und ein Umzug schreibt das Ende beim alten Vater und den Beginn beim neuen in
/// einem Schritt — dazu die Antwort „wer stand am Tag X gerade" vor und nach dem Umzug.
/// </summary>
internal static class CommunityChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        /* -- Ohne Datenbank ------------------------------------------------------------------------------------ */
        var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        var old = JsonSerializer.Deserialize<Area.SetupRequest>("""{"epoch":1,"sealed":"AAAA","version":3,"roleId":null}""", web)!;
        check(old.KeepPrevious is null && old.Version == 3, "community setup: a request of yesterday's browser has no keepPrevious — nothing is kept, nothing refused");
        var fresh = JsonSerializer.Deserialize<Area.SetupRequest>("""{"epoch":2,"sealed":"AAAA","version":3,"roleId":null,"keepPrevious":true}""", web)!;
        check(fresh.KeepPrevious == true && fresh.Epoch == 2, "community setup: keepPrevious reaches the service");
        check(Area.CheckMoveRequest(new("community-root", [new(Guid.NewGuid().ToString(), true, null)])) is null,
            "community root: the comparison of the root is a known kind");
        check(Area.CheckMoveRequest(new("community-root", [new("not-an-id", true, null)])) is not null,
            "community root: the comparison names the root by its id");

        var connection = Phase0Db.Connection("CommunityChecks");
        if (connection is null) return;
        var count = 0;
        await new Scenario(connection, (ok, what) => { check(ok, what); count++; }).RunAsync();
        Console.WriteLine($"CommunityChecks: {count} checks passed (with database).");
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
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
            var got = await cmd.ExecuteScalarAsync();
            return got is DBNull ? null : got;
        }

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args) => (int)(await ScalarAsync(sql, args))!;

        /* -- Bausteine (wie AreaDeletionChecks) ------------------------------------------------------------------- */

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task<(Guid Account, Guid Person)> AccountAsync(string login)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                """, ("@id", account), ("@login", login), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person));
            return (account, person);
        }

        private async Task<Guid> AreaAsync(string name, Guid? parent = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id) VALUES (@id, @name, 1, @now, @parent);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", name), ("@now", now), ("@parent", (object?)parent ?? DBNull.Value));
            return id;
        }

        private async Task MemberAsync(Guid role, Guid area, string capability) =>
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        /// <summary>Ein Datensatz (Administrator danych) mit Heimat <paramref name="home"/>, angeschlossen an <paramref name="area"/> seit zehn Tagen.</summary>
        private async Task<Guid> ControllerAsync(Guid home, Guid area, string name)
        {
            var id = Guid.NewGuid();
            var since = now.AddDays(-10);
            await ExecAsync("""
                INSERT INTO app.data_controller (id, home_area_id, current_version, created_at) VALUES (@id, @home, 1, @since);
                INSERT INTO app.data_controller_version (controller_id, version, name, written_at) VALUES (@id, 1, @name, @since);
                INSERT INTO app.controller_attachment (id, area_id, controller_id, state, live_from) VALUES (NEWID(), @area, @id, N'live', @since);
                """, ("@id", id), ("@home", home), ("@area", area), ("@name", name), ("@since", since));
            return id;
        }

        private Task<Area.SetupSaved> SaveAsync(Guid account, Guid area, int version, bool keep, byte marker)
        {
            var blob = new byte[] { 0x52, 0x43, marker, 9, 9, 9 };
            return WithAsync(c => Area.SaveSetupAsync(c, account, area, 1, blob, version, null, keep, CancellationToken.None));
        }

        private async Task<T> WithAsync<T>(Func<SqlConnection, Task<T>> run)
        {
            await using var c = await OpenAsync();
            return await run(c);
        }

        /* -- Der Ablauf ------------------------------------------------------------------------------------------ */

        public async Task RunAsync()
        {
            var leader = await AccountAsync($"zz-p0cm-l-{stamp}");
            var reader = await AccountAsync($"zz-p0cm-r-{stamp}");
            var root = await AreaAsync($"zz-p0cm Wspólnota {stamp}");
            await MemberAsync(leader.Person, root, "admin");
            await MemberAsync(reader.Person, root, "read");

            /* 1. Wer nicht führt, speichert nicht — weder neu noch mit „kept". */
            var first = await SaveAsync(leader.Account, root, 0, false, 1);
            check(first.Status == 200 && first.Version == 1 && !first.Kept, "community setup: the leader saves the first version");
            var refused = await SaveAsync(reader.Account, root, 1, false, 2);
            var refusedKeep = await SaveAsync(reader.Account, root, 1, true, 2);
            check(refused.Status == 403 && refusedKeep.Status == 403, "community setup: a reader of the root cannot save it (403)");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_setup WHERE area_id = @a AND version = 1;", ("@a", root)) == 1,
                "community setup: a refused save changes nothing");
            check((await SaveAsync(leader.Account, root, 0, false, 2)).Status == 409, "community setup: saving over a version one did not read is a conflict");

            /* 2. Die alte Form geht als „kept" in den Verlauf (die Umwandlung). */
            var converted = await SaveAsync(leader.Account, root, 1, true, 3);
            check(converted.Status == 200 && converted.Version == 2 && converted.Kept, "community setup: converting keeps the previous version");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_setup_history WHERE area_id = @a AND version = 1 AND kept = 1;", ("@a", root)) == 1,
                "community setup: the old version is in the history, marked kept");

            /* 3. 25 weitere Speicherungen: das Kürzen auf zwanzig lässt die behaltene stehen. */
            var version = converted.Version;
            for (var i = 0; i < 25; i++)
            {
                var next = await SaveAsync(leader.Account, root, version, false, (byte)(10 + i));
                if (next.Status != 200 || next.Kept) { check(false, $"community setup: later save {i} failed ({next.Status} {next.Error})"); return; }
                version = next.Version;
            }
            check(version == 27, "community setup: 25 later saves go through");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_setup_history WHERE area_id = @a AND kept = 0;", ("@a", root)) == 20,
                "community setup: the ordinary history is trimmed to 20");
            var keptBlob = (byte[]?)await ScalarAsync("SELECT sealed_blob FROM app.area_setup_history WHERE area_id = @a AND kept = 1 AND version = 1;", ("@a", root));
            check(keptBlob is { Length: 6 } && keptBlob[2] == 1, "community setup: the kept version survives 25 later saves, byte for byte");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_setup_history WHERE area_id = @a AND kept = 1;", ("@a", root)) == 1,
                "community setup: nothing else became kept");
            var noPrevious = await AreaAsync($"zz-p0cm Leer {stamp}");
            await MemberAsync(leader.Person, noPrevious, "admin");
            var firstKept = await SaveAsync(leader.Account, noPrevious, 0, true, 1);
            check(firstKept.Status == 200 && !firstKept.Kept && await CountAsync("SELECT COUNT(*) FROM app.area_setup_history WHERE area_id = @a;", ("@a", noPrevious)) == 0,
                "community setup: keepPrevious on a first save keeps nothing (there is nothing before)");

            /* 4. B8 — Umhängen mit Geschichte. */
            var p1 = await AreaAsync($"zz-p0cm P1 {stamp}");
            var p2 = await AreaAsync($"zz-p0cm P2 {stamp}");
            var c = await AreaAsync($"zz-p0cm C {stamp}", p1);
            var d = await AreaAsync($"zz-p0cm D {stamp}", c);
            foreach (var a in new[] { p1, p2, c, d }) await MemberAsync(leader.Person, a, "admin");
            await MemberAsync(reader.Person, c, "read");
            await MemberAsync(reader.Person, p2, "admin");
            var x = await ControllerAsync(p1, p1, $"zz-p0cm X {stamp}");
            var y = await ControllerAsync(p2, p2, $"zz-p0cm Y {stamp}");
            var before = now.AddDays(-1);
            await using (var conn = await OpenAsync())
                check((await Controllers.OfAreaAsync(conn, c, CancellationToken.None))?.Id == x, "parent history: before the move C stands under the controller of P1");

            var notLeader = await WithAsync(conn => Area.MoveAreaAsync(conn, reader.Account, c, p2, CancellationToken.None));
            check(notLeader.Status == 403, "parent history: who does not lead the area cannot move it");
            var cycle = await WithAsync(conn => Area.MoveAreaAsync(conn, leader.Account, c, d, CancellationToken.None));
            check(cycle.Status == 409, "parent history: no move under one's own child");
            check(await CountAsync("SELECT COUNT(*) FROM app.area_parent_ended WHERE area_id = @c;", ("@c", c)) == 0, "parent history: refused moves write nothing");

            var moved = await WithAsync(conn => Area.MoveAreaAsync(conn, leader.Account, c, p2, CancellationToken.None));
            check(moved is { Status: 200, Changed: true }, "parent history: the leader of both moves C from P1 to P2");
            var ended = await CountAsync("SELECT COUNT(*) FROM app.area_parent_ended WHERE area_id = @c AND parent_area_id = @p1;", ("@c", c), ("@p1", p1));
            var since = await ScalarAsync("SELECT parent_since FROM app.area WHERE id = @c AND parent_area_id = @p2;", ("@c", c), ("@p2", p2));
            var endedAt = await ScalarAsync("SELECT ended_at FROM app.area_parent_ended WHERE area_id = @c AND parent_area_id = @p1;", ("@c", c), ("@p1", p1));
            check(ended == 1 && since is DateTimeOffset s && endedAt is DateTimeOffset e && s == e,
                "parent history: one move writes the end under P1 and the start under P2, at the same instant");
            var same = await WithAsync(conn => Area.MoveAreaAsync(conn, leader.Account, c, p2, CancellationToken.None));
            check(same is { Status: 200, Changed: false } && await CountAsync("SELECT COUNT(*) FROM app.area_parent_ended WHERE area_id = @c;", ("@c", c)) == 1,
                "parent history: moving under the same parent writes nothing");

            /* Wer steht gerade — heute unter P2, gestern (vor dem Umzug) unter P1. */
            await using (var conn = await OpenAsync())
            {
                check((await Controllers.OfAreaAsync(conn, c, CancellationToken.None))?.Id == y, "parent history: after the move C stands under the controller of P2");
                check((await Controllers.OfAreaAsync(conn, d, CancellationToken.None))?.Id == y, "parent history: the area below C follows it");
                var proposed = await ProposedChainAsync(conn, c, before);
                check(proposed == x, "parent history: with parent_since the chain of yesterday leads to the controller of P1 (proposed Controllers.ChainSql)");
                var today = await ProposedChainAsync(conn, c, DateTimeOffset.UtcNow);
                check(today == y, "parent history: with parent_since the chain of today leads to the controller of P2 (proposed Controllers.ChainSql)");
                var current = (await Controllers.OfAreaAsync(conn, c, CancellationToken.None, before))?.Id;
                var nearest = await TodaysChainCandidatesAsync(conn, c, before);
                Console.WriteLine($"CommunityChecks: Controllers.OfAreaAsync for yesterday gives {(current == x ? "P1" : current == y ? "P2" : "nothing")}; "
                    + $"today's ChainSql finds {nearest} controllers at the nearest level ({(nearest > 1 ? "ambiguous: the current link has no time filter" : "unambiguous")}).");
            }

            /* Nach aussen und wieder hinein: jede Verbindung endet einmal. */
            var outside = await WithAsync(conn => Area.MoveAreaAsync(conn, leader.Account, c, null, CancellationToken.None));
            check(outside is { Status: 200, Changed: true } && await CountAsync("SELECT COUNT(*) FROM app.area_parent_ended WHERE area_id = @c AND parent_area_id = @p2;", ("@c", c), ("@p2", p2)) == 1
                && await ScalarAsync("SELECT parent_area_id FROM app.area WHERE id = @c;", ("@c", c)) is null,
                "parent history: moving to the top ends the link to P2");
        }

        /// <summary>Wie viele Datensätze die Kette von heute (Controllers.ChainSql, abgeschrieben) auf der nächsten Stufe findet — mehr als einer: zufällig, welcher gilt.</summary>
        private static async Task<int> TodaysChainCandidatesAsync(SqlConnection connection, Guid area, DateTimeOffset at)
        {
            await using var cmd = new SqlCommand("""
                WITH links AS (
                    SELECT a.id AS area_id, a.parent_area_id FROM app.area a WHERE a.parent_area_id IS NOT NULL
                    UNION ALL
                    SELECT p.area_id, p.parent_area_id FROM app.area_parent_ended p WHERE p.ended_at > @at
                ),
                chain AS (
                    SELECT CAST(@area AS uniqueidentifier) AS id, 0 AS depth
                    UNION ALL
                    SELECT l.parent_area_id, c.depth + 1 FROM chain c JOIN links l ON l.area_id = c.id WHERE c.depth < 16
                ),
                found AS (
                    SELECT ch.depth, x.controller_id FROM chain ch
                    JOIN app.controller_attachment x ON x.area_id = ch.id AND x.live_from <= @at
                         AND (x.state = N'live' OR (x.state = N'ended' AND x.ended_at > @at))
                )
                SELECT COUNT(DISTINCT controller_id) FROM found WHERE depth = (SELECT MIN(depth) FROM found)
                OPTION (MAXRECURSION 20);
                """, connection);
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@at", at);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        /// <summary>Die Kette von Controllers.cs mit dem Vorschlag dieses Pakets: die heutige Verbindung gilt erst seit parent_since, eine beendete nur bis zu ihrem Ende.</summary>
        private static async Task<Guid?> ProposedChainAsync(SqlConnection connection, Guid area, DateTimeOffset at)
        {
            await using var cmd = new SqlCommand("""
                WITH links AS (
                    SELECT a.id AS area_id, a.parent_area_id FROM app.area a
                     WHERE a.parent_area_id IS NOT NULL AND (a.parent_since IS NULL OR a.parent_since <= @at)
                    UNION ALL
                    SELECT p.area_id, p.parent_area_id FROM app.area_parent_ended p
                     WHERE p.ended_at > @at
                       AND NOT EXISTS (SELECT 1 FROM app.area_parent_ended q
                                        WHERE q.area_id = p.area_id AND q.ended_at > @at AND q.ended_at < p.ended_at)
                ),
                chain AS (
                    SELECT CAST(@area AS uniqueidentifier) AS id, 0 AS depth
                    UNION ALL
                    SELECT l.parent_area_id, c.depth + 1 FROM chain c JOIN links l ON l.area_id = c.id WHERE c.depth < 16
                )
                SELECT TOP 1 d.id
                FROM chain ch
                JOIN app.controller_attachment x ON x.area_id = ch.id AND x.live_from <= @at
                     AND (x.state = N'live' OR (x.state = N'ended' AND x.ended_at > @at))
                JOIN app.data_controller d ON d.id = x.controller_id
                ORDER BY ch.depth
                OPTION (MAXRECURSION 20);
                """, connection);
            cmd.Parameters.AddWithValue("@area", area);
            cmd.Parameters.AddWithValue("@at", at);
            return await cmd.ExecuteScalarAsync() is Guid g ? g : null;
        }
    }
}
